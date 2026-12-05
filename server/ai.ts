// The AI helper: Google Gemini (free tier, needs a key) or a local model through Ollama.
// The AI only fills in forms (JSON). Every answer is checked and repaired before use.
import {existsSync} from 'node:fs';
import path from 'node:path';
import {languageName, newScene} from '../src/project/catalog.ts';
import {ROOT} from './paths.ts';
import {countMarkers} from '../src/project/timing.ts';
import type {Language, Layout, Project, ProjectScene} from '../src/project/types.ts';
import {TEMPLATES, normalizeProps, templateById, templatesFor} from '../src/templates/specs.ts';
import {FITS_FULL, LAYOUTS} from '../src/talking/look.ts';
import type {JobContext} from './jobs.ts';
import {loadSettings, type Settings} from './settings.ts';

export type PlanScene = {template: string; narration: string; props: Record<string, unknown>; chapter?: string};
export type Plan = {title: string; scenes: PlanScene[]};

type Provider = 'puku' | 'gemini' | 'local';

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

const timeout = (ms: number, signal?: AbortSignal) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timed out')), ms);
  signal?.addEventListener('abort', () => controller.abort(signal.reason));
  return {signal: controller.signal, done: () => clearTimeout(timer)};
};

// ---------- providers ----------

const PUKU = 'https://api-cli.puku.sh/v1';

/** Puku AI: Anthropic Messages API format. Puku caps every model at 8192 output tokens. */
const askPuku = async (s: Settings, system: string, user: string, ctx: Partial<JobContext>, temperature = 0.7) => {
  const model = s.ai.pukuModel || 'puku-ai-2.8';
  ctx.progress?.(0.15, `Asking Puku AI (${model})…`);
  const t = timeout(240_000, ctx.signal);
  try {
    const res = await fetch(`${PUKU}/messages`, {
      method: 'POST',
      signal: t.signal,
      headers: {'content-type': 'application/json', 'x-api-key': s.ai.pukuKey, 'anthropic-version': '2023-06-01'},
      body: JSON.stringify({model, max_tokens: 8192, temperature, system: `${system}\nReply with one JSON object only, no other text.`,
        messages: [{role: 'user', content: user}]}),
    });
    if (res.status === 401 || res.status === 403) throw new Error('Puku rejected the API key. Check it in Settings.');
    if (res.status === 429) throw new Error('Puku usage limit reached for now.');
    if (!res.ok) throw new Error(`Puku error ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = (await res.json()) as {content?: {type: string; text?: string}[]};
    return (body.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
  } finally {
    t.done();
  }
};

const pukuModels = async (s: Settings) => {
  if (!s.ai.pukuKey) return null;
  const t = timeout(8000);
  try {
    const res = await fetch(`${PUKU}/models`, {headers: {'x-api-key': s.ai.pukuKey, 'anthropic-version': '2023-06-01'}, signal: t.signal});
    if (!res.ok) return null;
    const body = (await res.json()) as {data?: {id: string}[]};
    return (body.data ?? []).map((m) => m.id);
  } catch {
    return null;
  } finally {
    t.done();
  }
};

let geminiModelCache: {key: string; model: string} | null = null;

/** Newest free "Flash" model this key can use (names change often, so ask the API). */
const pickGeminiModel = async (s: Settings) => {
  if (s.ai.geminiModel) return s.ai.geminiModel;
  if (geminiModelCache?.key === s.ai.geminiKey) return geminiModelCache.model;
  const res = await fetch(`${GEMINI}/models?pageSize=200`, {headers: {'x-goog-api-key': s.ai.geminiKey}});
  if (!res.ok) throw new Error(`Gemini rejected the key (${res.status}). Check it in Settings.`);
  const body = (await res.json()) as {models?: {name: string; supportedGenerationMethods?: string[]}[]};
  const usable = (body.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((n) => /flash/.test(n) && !/(image|tts|audio|live|embed|vision|exp)/.test(n));
  const score = (n: string) => {
    const version = Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
    return version * 100 - (/lite/.test(n) ? 30 : 0) - (/preview/.test(n) ? 5 : 0) - (/\d{3,}/.test(n.replace(/gemini-\d+(\.\d+)?/, '')) ? 1 : 0);
  };
  const model = usable.sort((a, b) => score(b) - score(a))[0];
  if (!model) throw new Error('No Gemini Flash model is available for this key');
  geminiModelCache = {key: s.ai.geminiKey, model};
  return model;
};

const askGemini = async (s: Settings, system: string, user: string, ctx: Partial<JobContext>, temperature = 0.7) => {
  const model = await pickGeminiModel(s);
  ctx.progress?.(0.15, `Asking Gemini (${model})…`);
  const t = timeout(120_000, ctx.signal);
  try {
    const res = await fetch(`${GEMINI}/models/${model}:generateContent`, {
      method: 'POST',
      signal: t.signal,
      headers: {'content-type': 'application/json', 'x-goog-api-key': s.ai.geminiKey},
      body: JSON.stringify({
        systemInstruction: {parts: [{text: system}]},
        contents: [{role: 'user', parts: [{text: user}]}],
        generationConfig: {responseMimeType: 'application/json', temperature},
      }),
    });
    const body = (await res.json()) as any;
    if (!res.ok) {
      const msg = body?.error?.message ?? res.statusText;
      throw new Error(res.status === 429 ? `Gemini's free limit is used up for now (${msg})` : `Gemini error: ${msg}`);
    }
    return (body.candidates?.[0]?.content?.parts ?? []).map((part: any) => part.text ?? '').join('');
  } finally {
    t.done();
  }
};

type OllamaModel = {name: string; size: number};

export const ollamaModels = async (s = loadSettings()): Promise<OllamaModel[] | null> => {
  const t = timeout(2000);
  try {
    const res = await fetch(`${s.ai.ollamaUrl}/api/tags`, {signal: t.signal});
    if (!res.ok) return null;
    const body = (await res.json()) as {models?: OllamaModel[]};
    return (body.models ?? []).filter((m) => !/embed/.test(m.name));
  } catch {
    return null;
  } finally {
    t.done();
  }
};

// Best model families first. Within a family the largest model that fits in memory wins (7B and up write better).
const PREFERRED = ['qwen3.5', 'qwen3', 'gemma4', 'qwen2.5', 'gemma3', 'llama3'];
/** Models above this size (bytes on disk) would not leave room for rendering on a 16 GB PC. */
const MAX_LOCAL_SIZE = 11e9;

export const pickLocalModel = (models: OllamaModel[], s = loadSettings()) => {
  if (s.ai.ollamaModel && models.some((m) => m.name === s.ai.ollamaModel)) return s.ai.ollamaModel;
  const fits = models.filter((m) => m.size < MAX_LOCAL_SIZE);
  for (const want of PREFERRED) {
    const hit = fits.filter((m) => m.name.startsWith(`${want}:`) || m.name === want).sort((a, b) => b.size - a.size)[0];
    if (hit) return hit.name;
  }
  return fits.sort((a, b) => b.size - a.size)[0]?.name ?? models[0]?.name ?? null;
};

const askLocal = async (s: Settings, system: string, user: string, ctx: Partial<JobContext>, expectedChars: number, temperature = 0.6) => {
  // About 2.5 characters per token covers English; Indic scripts use more tokens, so leave room.
  const needed = Math.ceil((system.length + user.length + expectedChars) / 2);
  const numCtx = Math.min(32768, Math.max(8192, Math.ceil(needed / 4096) * 4096));
  const models = await ollamaModels(s);
  if (!models) throw new Error('Ollama is not running. Start Ollama, or choose Gemini in Settings.');
  const model = pickLocalModel(models, s);
  if (!model) throw new Error('No local model is installed. Download one in Settings.');
  ctx.progress?.(0.05, `Loading ${model} (local)…`);
  const t = timeout(20 * 60_000, ctx.signal);
  const send = (think: boolean | undefined) =>
    fetch(`${s.ai.ollamaUrl}/api/chat`, {
      method: 'POST',
      signal: t.signal,
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        model,
        stream: true,
        format: 'json',
        ...(think === undefined ? {} : {think}),
        options: {temperature, num_ctx: numCtx},
        messages: [{role: 'system', content: system}, {role: 'user', content: user}],
      }),
    });
  try {
    let res = await send(false);
    if (res.status === 400) res = await send(undefined);
    if (!res.ok || !res.body) throw new Error(`Local model error: ${await res.text()}`);
    let text = '';
    let buffer = '';
    const decoder = new TextDecoder();
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(chunk, {stream: true});
      let nl: number;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.error) throw new Error(`Local model error: ${msg.error}`);
        text += msg.message?.content ?? '';
        ctx.progress?.(Math.min(0.95, 0.1 + (0.85 * text.length) / expectedChars), `Writing with ${model} (local)… ${text.length} characters`);
      }
    }
    return text;
  } finally {
    t.done();
  }
};

/** Which provider to use now, following the setting (auto = Gemini when a key is set, else local). */
export const chooseProvider = async (s = loadSettings()): Promise<Provider | null> => {
  const mode = s.ai.provider;
  if (mode === 'off') return null;
  if (mode === 'puku') return s.ai.pukuKey ? 'puku' : null;
  if (mode === 'gemini') return s.ai.geminiKey ? 'gemini' : null;
  if (mode === 'local') return (await ollamaModels(s))?.length ? 'local' : null;
  if (s.ai.pukuKey) return 'puku';
  if (s.ai.geminiKey) return 'gemini';
  return (await ollamaModels(s))?.length ? 'local' : null;
};

/** `temperature`: low for exact lookups (fixing transcripts), higher for writing. */
export const ask = async (system: string, user: string, ctx: Partial<JobContext>, expectedChars: number, temperature?: number) => {
  const s = loadSettings();
  const provider = await chooseProvider(s);
  if (!provider) throw new Error('No AI is available. Add a Puku or Gemini key, or install a local model, in Settings.');
  let text: string;
  if (provider === 'puku') {
    try {
      text = await askPuku(s, system, user, ctx, temperature);
    } catch (error) {
      // Auto mode falls back to Gemini, then the local model, when Puku is offline or over its limit.
      if (s.ai.provider !== 'auto' || ctx.signal?.aborted) throw error;
      ctx.progress?.(0.1, `Puku failed (${(error as Error).message}); trying another AI`);
      if (s.ai.geminiKey) text = await askGemini(s, system, user, ctx, temperature);
      else if ((await ollamaModels(s))?.length) text = await askLocal(s, system, user, ctx, expectedChars, temperature);
      else throw error;
    }
  } else if (provider === 'gemini') {
    try {
      text = await askGemini(s, system, user, ctx, temperature);
    } catch (error) {
      // Auto mode falls back to the local model when Gemini is offline or over its limit.
      if (s.ai.provider !== 'auto' || ctx.signal?.aborted || !(await ollamaModels(s))?.length) throw error;
      ctx.progress?.(0.1, `Gemini failed (${(error as Error).message}); using the local model`);
      text = await askLocal(s, system, user, ctx, expectedChars, temperature);
    }
  } else {
    text = await askLocal(s, system, user, ctx, expectedChars, temperature);
  }
  return parseJson(text);
};

const parseJson = (text: string) => {
  const cleaned = text.replace(/^```(?:json)?/m, '').replace(/```\s*$/m, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error('The AI did not return valid JSON. Try again.');
  }
};

// ---------- prompts ----------

const catalog = (kind: 'animated' | 'talking' = 'animated') =>
  templatesFor(kind)
    .map((t) => `- "${t.id}": ${t.description} Reveal steps: ${t.stepNames(t.defaults).join(', ') || 'none'}. Props example: ${JSON.stringify(t.defaults)}`)
    .join('\n');

const RULES = `You plan short, clear, friendly animated explainer videos for beginners about math, science, AI, machine learning and programming. A cartoon host narrates.

Scene templates (use only these ids):
${'{CATALOG}'}

Rules:
- Each scene shows ONE idea in 3 to 5 short spoken sentences (35 to 60 words). Never write a scene with only one sentence.
- In "narration", put a "|" right before the words where each reveal step of the template should appear. Use as many "|" as the template has reveal steps, in order.
- "props" must have the same keys and value types as the template's example. Keep on-screen text short: at most 8 words per item.
- The app computes results itself (matrix products, softmax, bit operations, chart scaling), so give only inputs, and make the narration agree with what will be computed.
- Start with a "title" scene and end with an "outro" scene. Vary the templates.
- Narration is spoken aloud: no markdown, no emojis, no LaTeX, no code symbols. Say symbols in words.
- "chapter" is a 1 to 4 word chapter name for the scene.
- Reply with JSON only.`;

export const languageRule = (lang: Language | undefined) =>
  !lang || lang === 'en' ? '' : `\n- Write ALL narration and ALL on-screen text in ${languageName(lang)} (${lang === 'bn' ? 'বাংলা' : 'हिन्दी'}), in natural everyday language. Keep code and numbers as they are. JSON keys and template ids stay in English.${lang === 'bn'
    ? ' Use standard Bangladeshi Bengali (চলিত ভাষা as spoken in Bangladesh). In "narration" only, write English words in Bengali script (পাইথন, গিট, ভ্যারিয়েবল) so the voice can say them; short acronyms like AI or GPU may stay in Latin letters.'
    : ''}`;

const system = (lang?: Language) => RULES.replace('{CATALOG}', catalog()).replace('- Reply with JSON only.', `- Reply with JSON only.${languageRule(lang)}`);

const SHAPE = `{"title": "...", "scenes": [{"template": "title", "chapter": "Intro", "narration": "...", "props": {...}}]}`;

export const cleanNarration = (text: unknown) =>
  String(text ?? '')
    .replace(/[*_#`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * When the AI leaves out reveal markers, place them at sentence starts, then clause starts,
 * spread evenly, so each step appears as a new thought begins.
 */
export const autoMarkers = (narration: string, steps: number) => {
  if (steps <= 0 || countMarkers(narration) > 0) return narration;
  const sentences = [...narration.matchAll(/(?:^|[.!?।]\s+)(?=\S)/g)].map((m) => m.index + m[0].length);
  const clauses = [...narration.matchAll(/[,;:]\s+(?=\S)/g)].map((m) => m.index + m[0].length);
  let spots = sentences.length >= steps ? sentences : [...new Set([...sentences, ...clauses])].sort((a, b) => a - b);
  if (spots.length > steps) {
    spots = Array.from({length: steps}, (_, i) => spots[Math.round((i * (spots.length - 1)) / Math.max(1, steps - 1))]);
  }
  let out = narration;
  for (const at of [...new Set(spots)].sort((a, b) => b - a)) out = `${out.slice(0, at)}| ${out.slice(at)}`;
  return out;
};

/** Turn whatever the AI returned into valid scenes. */
const toScenes = (raw: any): ProjectScene[] =>
  (Array.isArray(raw?.scenes) ? raw.scenes : [])
    .map((s: any) => {
      let tpl = TEMPLATES.some((t) => t.id === s?.template && !t.hidden && !t.kind) ? s.template : 'talk';
      const narration = cleanNarration(s?.narration);
      if (!narration) return null;
      let raw = s?.props && typeof s.props === 'object' ? {...s.props} : {};
      // The AI cannot see the image library: an image it names usually does not exist.
      if (tpl === 'image' && !(typeof raw.src === 'string' && raw.src && existsSync(path.join(ROOT, 'public', raw.src)))) {
        tpl = 'talk';
        raw = {text: String(raw.caption ?? '') || narration.replace(/\|/g, '').split(/(?<=[.!?])\s/)[0], note: ''};
      }
      // Lists are numbered by the template already; drop "1." style prefixes.
      for (const key of ['items', 'leftItems', 'rightItems']) {
        if (Array.isArray(raw[key])) raw[key] = raw[key].map((x: unknown) => String(x).replace(/^\s*(\d+[.)]|[-•*])\s+/, ''));
      }
      const props = normalizeProps(tpl, raw);
      // A shift by zero changes nothing; just show the number.
      if (tpl === 'bits' && (props.op === 'shl' || props.op === 'shr') && !props.operand) props.op = 'show';
      const scene = newScene(tpl, autoMarkers(narration, templateById(tpl).steps(props)), props);
      if (s?.chapter) scene.chapter = String(s.chapter).slice(0, 40);
      return scene;
    })
    .filter(Boolean) as ProjectScene[];

export const planFromTopic = async (topic: string, minutes: number, ctx: Partial<JobContext>, lang: Language = 'en') => {
  const words = Math.round(minutes * 150);
  const scenes = Math.max(4, Math.round((minutes * 60) / 18));
  const raw = await ask(system(lang),
    `Write a complete video about: ${topic}\nLength: about ${minutes} minutes. Write EXACTLY ${scenes} scenes with about ${Math.round(words / scenes)} spoken words each (${words} words in total).\nBe accurate. Use a concrete example with small numbers where it helps.\nReply in this shape: ${SHAPE}`,
    ctx, words * 9);
  const result = toScenes(raw);
  if (!result.length) throw new Error('The AI returned no scenes. Try again.');
  return {title: String(raw.title || topic).slice(0, 80), scenes: result};
};

export const planFromScript = async (title: string, script: string, ctx: Partial<JobContext>, lang: Language = 'en') => {
  const words = script.split(/\s+/).length;
  const raw = await ask(system(lang),
    `Split this script into scenes and choose visuals. Keep the author's words for the narration; only remove stage directions. Add "|" markers.\nVideo title: ${title}\nScript:\n"""\n${script}\n"""\nReply in this shape: ${SHAPE}`,
    ctx, words * 10);
  const result = toScenes(raw);
  if (!result.length) throw new Error('The AI returned no scenes. Try again.');
  return {title: String(raw.title || title).slice(0, 80), scenes: result};
};

export const suggestScene = async (narration: string, instruction: string, ctx: Partial<JobContext>, lang: Language = 'en') => {
  const raw = await ask(system(lang),
    `Choose the best template and props for this ONE scene. Keep the narration words the same, but place "|" markers for the reveal steps.\n${instruction ? `Extra request: ${instruction}\n` : ''}Narration: "${narration.replace(/\|/g, '')}"\nReply in this shape: {"template": "...", "narration": "...", "props": {...}}`,
    ctx, 900);
  const [scene] = toScenes({scenes: [raw]});
  if (!scene) throw new Error('The AI returned nothing usable. Try again.');
  const spec = templateById(scene.template);
  return {template: scene.template, props: scene.props, narration: scene.narration,
    note: countMarkers(scene.narration) < spec.steps(scene.props) ? 'Some reveal steps have no marker; they will be spaced out automatically.' : ''};
};

// ---------- talking videos ----------

const TALK_RULES = `You are a video editor. A real person talks to the camera. You decide, beat by beat, where the speaker appears
and which flat motion graphic appears beside them, timed to their words, like a polished YouTube explainer.

Layouts (where the speaker is):
${'{LAYOUTS}'}

Graphics (use only these ids; props must match the example's keys and types):
${'{CATALOG}'}

Rules:
- Group consecutive transcript sentences into beats of about 5 to 20 seconds. Every sentence belongs to exactly one beat, in order.
- Start with a "full" beat (speaker full screen, usually with "tv-headline" naming the topic). Mix layouts; use "full" with "tv-none" for personal or emotional moments.
- With layout "full", use only these graphics: ${[...FITS_FULL].join(', ')}.
- Graphics must show what the speaker says at that moment: short labels (at most 6 words), concrete icons, no invented facts or numbers.
- Every item of a beat's graphic must be said DURING that beat's sentences; if the speaker lists more items later, end the beat after them (raise "to").
- "reveal": for each reveal step of the graphic, the exact word or two from the beat's own sentences where that step should appear, in order.
- Icons are lucide.dev names such as Bot, Code, Terminal, GitBranch, Database, Brain, Zap, Rocket, Shield, Globe, Layers, Workflow, Users, BookOpen, Wrench.
- Pick the graphic that fits what is said: "tv-terminal" for commands, "tv-checklist" for things to do, "tv-steps" for a roadmap,
  "tv-timeline" for history or versions, "tv-bars" only when the speaker says real numbers, "tv-versus" for A against B,
  "tv-browser" when a website is named, "tv-emoji" for a strong moment (surprise, tip, warning). Vary the graphics; never repeat one twice in a row.
- If the notes give the speaker's name, use "tv-name" on the first full-screen beat. If the speaker ends by thanking or asking to subscribe,
  end with "tv-endcard" in the "hidden" layout.
- "chapter": 1 to 4 words, only on beats that start a new section.
- Reply with JSON only.`;

export const talkingSystem = (lang?: Language) =>
  TALK_RULES.replace('{LAYOUTS}', LAYOUTS.map((l) => `- "${l.id}": ${l.help}`).join('\n')).replace('{CATALOG}', catalog('talking'))
  + (lang && lang !== 'en'
    ? `\n- The speaker talks ${languageName(lang)}. Write all on-screen text (headlines, labels, keywords) in ${languageName(lang)}, short and natural; keep technical names (Git, Python, MCP) in English. "reveal" words must be copied exactly from the transcript.`
    : '');

const TALK_SHAPE = `{"beats": [{"from": 1, "to": 2, "layout": "full", "template": "tv-headline", "props": {...}, "reveal": ["word"], "chapter": "Intro"}]}`;

export type TalkGroup = {from: number; to: number; layout: Layout; template: string; props: Record<string, unknown>; reveal: string[]; chapter?: string};

/** Clean the AI's beats: in order, covering every sentence, valid layouts and graphics. */
const toGroups = (raw: any, count: number): TalkGroup[] => {
  const layouts = new Set(LAYOUTS.map((l) => l.id));
  const ids = new Set(templatesFor('talking').map((t) => t.id));
  const beats = (Array.isArray(raw?.beats) ? raw.beats : [])
    .map((b: any) => ({...b, from: Math.round(Number(b?.from)) - 1, to: Math.round(Number(b?.to)) - 1}))
    .filter((b: any) => Number.isFinite(b.from) && b.from >= 0 && b.from < count)
    .sort((a: any, b: any) => a.from - b.from);
  const groups: TalkGroup[] = [];
  let next = 0;
  for (const b of beats) {
    if (b.from < next) continue;
    const from = groups.length ? b.from : 0;
    const layout: Layout = layouts.has(b.layout) ? b.layout : 'right';
    let template = ids.has(b.template) ? b.template : 'tv-none';
    if (layout === 'full' && !FITS_FULL.has(template)) template = 'tv-none';
    let props = b.props && typeof b.props === 'object' ? {...b.props} : {};
    for (const key of ['items', 'leftItems', 'rightItems']) {
      if (Array.isArray(props[key])) props[key] = props[key].map((x: unknown) => (typeof x === 'string' ? x.replace(/^\s*(\d+[.)]|[-•*])\s+/, '') : x));
    }
    props = normalizeProps(template, props);
    groups.push({from, to: Math.max(from, Math.min(count - 1, Number.isFinite(b.to) ? b.to : from)), layout, template, props,
      reveal: Array.isArray(b.reveal) ? b.reveal.map(String) : [], ...(b.chapter ? {chapter: String(b.chapter).slice(0, 40)} : {})});
    next = b.from + 1;
  }
  return groups;
};

/** Plan the beats of a talking video from its transcript. */
export const planTalking = async (project: Project, ctx: Partial<JobContext>) => {
  const segs = project.source?.segments ?? [];
  if (!segs.length) throw new Error('The video has no transcript yet');
  const lines = segs.map((s, i) => `[${i + 1}] ${s.start.toFixed(1)}s: ${s.text}`).join('\n');
  const notes = project.context?.trim() ? `\nNotes from the creator (follow them): ${project.context.trim()}` : '';
  const raw = await ask(talkingSystem(project.language),
    `Video title: ${project.title}${notes}\nTranscript, one numbered sentence per line (${segs.length} sentences, ${Math.round(project.source!.duration)} seconds):\n${lines}\n\nPlan every beat. "from" and "to" are sentence numbers.\nReply in this shape: ${TALK_SHAPE}`,
    ctx, 220 * Math.max(4, Math.round(segs.length / 2)));
  const groups = toGroups(raw, segs.length);
  if (!groups.length) throw new Error('The AI returned no usable beats. Try again, or edit the beats yourself.');
  return groups;
};

/** Pick a layout and graphic for one beat of a talking video. */
export const suggestBeat = async (narration: string, instruction: string, ctx: Partial<JobContext>, lang: Language = 'en') => {
  const raw = await ask(talkingSystem(lang),
    `Choose the layout and graphic for this ONE beat.\n${instruction ? `Extra request: ${instruction}\n` : ''}The speaker says: "${narration.replace(/\|/g, '')}"\nReply in this shape: {"layout": "right", "template": "...", "props": {...}, "reveal": ["word"]}`,
    ctx, 900);
  const [group] = toGroups({beats: [{...raw, from: 1, to: 1}]}, 1);
  if (!group) throw new Error('The AI returned nothing usable. Try again.');
  return group;
};

// ---------- mixed-language speech ----------

export type WordFix = {line: number; from: string; to: string};

/**
 * Speakers mix English into Bengali or Hindi ("আজকে Git repository create করব"). Speech recognition writes those
 * English words in Bengali or Devanagari letters. The AI points out each one (and obvious mishearings of technical
 * terms) as an exact span to replace, so the words keep their timing.
 */
export const findEnglishWords = async (lines: string[], lang: Language, context: string, ctx: Partial<JobContext>) => {
  const script = lang === 'bn' ? 'Bengali' : 'Devanagari';
  const system = `You fix speech-recognition transcripts of a ${languageName(lang)} speaker who mixes in English words, as people in ${lang === 'bn' ? 'Bangladesh' : 'India'} do in tech talks.
The transcript writes English words in ${script} letters. Find them and give their normal English spelling.
Rules:
- "from" must be copied EXACTLY from that line: one or more consecutive words.
- "to" is the English spelling (e.g. "সি প্লাস প্লাস" -> "C++", "কোড ফোর্সেস" -> "Codeforces", "লজিক্যাল থিঙ্কিং" -> "logical thinking", "গুগল" -> "Google").
- Also fix clear mishearings of technical terms when the context makes them obvious (e.g. "লিড কোড" -> "LeetCode").
- ALWAYS convert names of tools, products, companies, programming languages and technical terms (Git, GitHub, Python, React, API,
  version control, repository, commit, open source, framework). Everyday loanwords like কম্পিউটার, মোবাইল, ইন্টারনেট may stay.
- Do NOT translate ${languageName(lang)} words, and do not change anything else.
- Reply with JSON only: {"fixes": [{"line": 1, "from": "...", "to": "..."}]}`;
  const notes = context.trim() ? `Context from the creator: ${context.trim()}\n` : '';
  const out: WordFix[] = [];
  // Small batches keep each answer short and reliable.
  for (let i = 0; i < lines.length; i += 12) {
    const chunk = lines.slice(i, i + 12);
    ctx.progress?.(i / Math.max(1, lines.length), `Finding English words (${i + chunk.length} of ${lines.length} sentences)`);
    const prompt = `${notes}Transcript lines:\n${chunk.map((l, k) => `[${i + k + 1}] ${l}`).join('\n')}`;
    // An exact lookup, so almost no randomness; one retry if the answer is not usable JSON.
    const raw = await ask(system, prompt, ctx, 60 * chunk.length, 0.1).catch((error) => {
      console.error('English-word check failed once, retrying:', (error as Error).message);
      return ask(system, prompt, ctx, 60 * chunk.length, 0.1);
    });
    for (const f of Array.isArray(raw?.fixes) ? raw.fixes : []) {
      const line = Math.round(Number(f?.line)) - 1;
      const from = String(f?.from ?? '').trim();
      const to = String(f?.to ?? '').trim();
      if (line >= 0 && line < lines.length && from && to && from !== to && /[A-Za-z0-9+#]/.test(to)) out.push({line, from, to});
    }
  }
  return out;
};

/** Split a script by paragraphs, no AI. */
export const splitScript = (title: string, script: string): ProjectScene[] => {
  let paragraphs = script.split(/\n\s*\n/).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (paragraphs.length === 1) {
    const sentences = paragraphs[0].match(/[^.!?।]+[.!?।]+["')]?\s*|[^.!?।]+$/g) ?? [paragraphs[0]];
    paragraphs = [];
    for (let i = 0; i < sentences.length; i += 3) paragraphs.push(sentences.slice(i, i + 3).join(' ').trim());
  }
  return paragraphs.map((text, i) => {
    if (i === 0) return newScene('title', `${text}`, {title, subtitle: ''});
    const sentences = text.match(/[^.!?।]+[.!?।]+/g)?.map((s) => s.trim()) ?? [text];
    // The first sentence usually states the idea; show it as soon as the scene starts.
    const key = sentences.find((s) => s.length <= 110) ?? `${text.slice(0, 100).replace(/\s+\S*$/, '')}…`;
    return newScene('talk', `| ${text}`, {text: key.replace(/[.!।]$/, ''), note: ''});
  });
};

export const pullModel = async (model: string, ctx: JobContext) => {
  const s = loadSettings();
  const res = await fetch(`${s.ai.ollamaUrl}/api/pull`, {
    method: 'POST', signal: ctx.signal, headers: {'content-type': 'application/json'}, body: JSON.stringify({model, stream: true}),
  }).catch(() => {
    throw new Error('Ollama is not running. Install it from ollama.com and start it.');
  });
  if (!res.ok || !res.body) throw new Error(`Download failed: ${await res.text()}`);
  let buffer = '';
  const decoder = new TextDecoder();
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, {stream: true});
    let nl: number;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.error) throw new Error(msg.error.includes('lookup') ? `Can't reach the Ollama model library: ${msg.error}` : msg.error);
      const fraction = msg.total ? msg.completed / msg.total : 0;
      ctx.progress(fraction, msg.total ? `${msg.status} · ${(msg.completed / 1e9).toFixed(2)} of ${(msg.total / 1e9).toFixed(2)} GB` : msg.status);
    }
  }
  return {model};
};

export const aiStatus = async () => {
  const s = loadSettings();
  const models = await ollamaModels(s);
  return {
    provider: s.ai.provider,
    active: await chooseProvider(s),
    puku: {configured: Boolean(s.ai.pukuKey), model: s.ai.pukuModel || 'puku-ai-2.8', models: (await pukuModels(s)) ?? []},
    gemini: {configured: Boolean(s.ai.geminiKey), model: s.ai.geminiModel || geminiModelCache?.model || ''},
    local: {running: models !== null, models: models?.map((m) => ({name: m.name, gb: Math.round(m.size / 1e8) / 10})) ?? [],
      model: models ? pickLocalModel(models, s) : null},
  };
};
