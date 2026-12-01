// Talking videos: store the speaker's video, transcribe it, and split it into beats.
import {copyFileSync, createWriteStream, existsSync, linkSync, readdirSync, rmSync, statSync} from 'node:fs';
import path from 'node:path';
import {Readable} from 'node:stream';
import {pipeline as pump} from 'node:stream/promises';
import {newScene} from '../src/project/catalog.ts';
import {countMarkers} from '../src/project/timing.ts';
import {normalizeProps, templateById} from '../src/templates/specs.ts';
import type {Layout, Project, ProjectScene, Source, SourceWord} from '../src/project/types.ts';
import {matching} from './align.ts';
import {chooseProvider, findEnglishWords, type WordFix} from './ai.ts';
import type {JobContext} from './jobs.ts';
import {Canceled} from './jobs.ts';
import {ensureDir, p, paths, publicPath} from './paths.ts';
import {loadSettings} from './settings.ts';
import {loadProject, saveProject} from './store.ts';
import {voice} from './voice.ts';

export const VIDEO_TYPES = /\.(mp4|mov|m4v|webm|mkv)$/i;

const findOriginal = (slug: string) => {
  const dir = path.join(paths.video(slug), 'media');
  if (!existsSync(dir)) return null;
  const name = readdirSync(dir).find((f) => /^source\./.test(f) && VIDEO_TYPES.test(f));
  return name ? path.join(dir, name) : null;
};

/** The renderer reads from public/. Link the original there (no copy on the same drive). */
export const ensureSourceLinked = (slug: string) => {
  const original = findOriginal(slug);
  if (!original) return null;
  const ext = path.extname(original).toLowerCase();
  const target = paths.sourcePublic(slug, ext);
  if (existsSync(target) && statSync(target).size === statSync(original).size) return target;
  ensureDir(path.dirname(target));
  rmSync(target, {force: true});
  try {
    linkSync(original, target);
  } catch {
    copyFileSync(original, target);
  }
  return target;
};

/** Save an uploaded video as the project's source. */
export const saveSource = async (slug: string, fileName: string, body: ReadableStream<Uint8Array>) => {
  const ext = path.extname(fileName).toLowerCase();
  if (!VIDEO_TYPES.test(ext)) throw new Error('Use an MP4, MOV, M4V, WEBM or MKV video');
  const dir = ensureDir(path.join(paths.video(slug), 'media'));
  for (const old of readdirSync(dir)) if (/^source\./.test(old)) rmSync(path.join(dir, old), {force: true});
  rmSync(path.join(paths.media(slug)), {recursive: true, force: true});
  const target = paths.sourceOriginal(slug, ext);
  await pump(Readable.fromWeb(body as any), createWriteStream(target));
  ensureSourceLinked(slug);
  return target;
};

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Fix the transcript's spelling with the speaker's own script: keep the spoken timing, use the script's words. */
export const correctWithScript = (words: SourceWord[], script: string): SourceWord[] => {
  const scriptWords = script.split(/\s+/).filter(Boolean);
  if (!scriptWords.length || !words.length) return words;
  const raw = matching(words.map((w) => norm(w.text)), scriptWords.map(norm));
  // Neighbouring differences (extra heard words next to unheard script words) are one misheard phrase.
  const ops: typeof raw = [];
  for (const op of raw) {
    const last = ops[ops.length - 1];
    if (op.type !== 'equal' && last && last.type !== 'equal') {
      last.a1 = op.a1;
      last.b1 = op.b1;
      last.type = last.a1 > last.a0 && last.b1 > last.b0 ? 'replace' : last.a1 > last.a0 ? 'delete' : 'insert';
    } else ops.push({...op});
  }
  // A single matching word between two differences ("you you Thanks" vs "Thanks for watching") belongs to them.
  for (let i = 1; i < ops.length - 1; i++) {
    const [prev, mid, next] = [ops[i - 1], ops[i], ops[i + 1]];
    if (mid.type === 'equal' && mid.a1 - mid.a0 === 1 && prev.type !== 'equal' && next.type !== 'equal') {
      ops.splice(i - 1, 3, {type: 'replace', a0: prev.a0, a1: next.a1, b0: prev.b0, b1: next.b1});
      i--;
    }
  }
  const out: SourceWord[] = [];
  for (const op of ops) {
    if (op.type === 'equal') {
      for (let k = 0; k < op.a1 - op.a0; k++) out.push({...words[op.a0 + k], text: scriptWords[op.b0 + k]});
    } else if (op.type === 'replace') {
      const span = words.slice(op.a0, op.a1);
      const fix = scriptWords.slice(op.b0, op.b1);
      // Only trust small differences (misheard words); long ones mean the speaker went off script.
      if (fix.length <= span.length * 2 + 2) {
        const start = span[0].start;
        const end = span[span.length - 1].end;
        fix.forEach((text, k) => out.push({text, start: start + ((end - start) * k) / fix.length, end: start + ((end - start) * (k + 1)) / fix.length}));
      } else out.push(...span);
    } else if (op.type === 'delete') out.push(...words.slice(op.a0, op.a1));
  }
  return out;
};

/** Sentences rebuilt from the (corrected) words, keeping the transcriber's sentence breaks. */
const sentencesOf = (words: SourceWord[], segments: Source['segments']) =>
  segments.map((seg) => {
    const inside = words.filter((w) => w.start >= seg.start - 0.05 && w.start < seg.end + 0.05);
    return {start: seg.start, end: seg.end, text: inside.length ? inside.map((w) => w.text).join(' ') : seg.text};
  });

/** Beat boundaries: the start of each group of sentences; the first beat starts at 0. */
export const beatsFromGroups = (project: Project, groups: {from: number; to: number; layout: Layout; template: string; props: Record<string, unknown>; reveal?: string[]; chapter?: string}[]): ProjectScene[] => {
  const source = project.source!;
  const segs = source.segments;
  const pauses = (source.pauses ?? []).filter(([a, b]) => b - a >= 0.25);
  // Each beat starts inside the silence before its first word, so layout moves finish as the voice starts.
  const startOf = (g: (typeof groups)[number], i: number) => {
    if (i === 0) return 0;
    const speech = segs[g.from].start;
    // The transcriber's sentence break is not always where the speaker pauses: use the nearest real pause
    // (0.15 s or longer) within 0.6 s of it. Without one, the change happens just before the sentence.
    const near = (source.pauses ?? [])
      .filter(([ps, pe]) => pe - ps >= 0.15 && Math.abs(pe - speech) <= 0.6 && pe > (i > 1 ? segs[groups[i - 1].from].start + 0.5 : 0))
      .sort((a, b) => Math.abs(a[1] - speech) - Math.abs(b[1] - speech))[0];
    return Math.max(0, near ? Math.max(near[0] + 0.03, near[1] - 0.45) : speech - 0.12);
  };
  const starts = groups.map(startOf);
  // A graphic's items should appear when they are said. If some are only said after the beat ends, extend the beat
  // to the first pause after the last of them (keeping at least 3 s for the next beat).
  const wordsIn = (a: number, b: number) => source.words.filter((w) => (w.start + w.end) / 2 >= a && (w.start + w.end) / 2 < b);
  for (let i = 0; i + 1 < groups.length; i++) {
    const g = groups[i];
    const tpl = templateById(g.template);
    const labels = tpl.stepNames(normalizeProps(g.template, g.props));
    if (!labels.length) continue;
    const nextEnd = i + 2 < groups.length ? starts[i + 2] : source.duration;
    const later = wordsIn(starts[i + 1], nextEnd);
    const own = wordsIn(starts[i], starts[i + 1]);
    let lastSaid = -1;
    for (const label of labels) {
      const parts = distinctive(label);
      if (!parts.length) continue;
      const inOwn = own.some((w) => parts.includes(norm(w.text)));
      if (inOwn) continue;
      const hit = later.findIndex((w) => parts.includes(norm(w.text)));
      if (hit > lastSaid) lastSaid = hit;
    }
    if (lastSaid < 0) continue;
    const said = later[lastSaid];
    const pause = (source.pauses ?? []).find(([ps, pe]) => pe - ps >= 0.15 && ps >= said.end - 0.02);
    const boundary = pause ? Math.max(pause[0] + 0.03, pause[1] - 0.45) : said.end + 0.1;
    if (nextEnd - boundary >= 3) starts[i + 1] = boundary;
  }
  const scenes: ProjectScene[] = [];
  groups.forEach((g, i) => {
    const start = starts[i];
    // A beat ends exactly where the next one starts: no gaps, no overlaps.
    const end = i + 1 < groups.length ? Math.max(start + 0.5, starts[i + 1]) : source.duration;
    const spoken = source.words.filter((w) => (w.start + w.end) / 2 >= start && (w.start + w.end) / 2 < end);
    const narration = revealNarration(spoken, g, pauses);
    const scene = newScene(g.template, narration, g.props);
    scene.clip = {start: Math.round(start * 1000) / 1000, end: Math.round(end * 1000) / 1000};
    scene.layout = g.layout;
    scene.tail = 0;
    if (g.chapter) scene.chapter = g.chapter;
    scenes.push(scene);
  });
  return scenes;
};

/** Words too common to tell which item is being talked about. */
const COMMON = new Set(['করে', 'করা', 'করতে', 'করুন', 'হয়', 'হয়', 'হবে', 'এবং', 'আর', 'ও', 'এটি', 'একটি', 'যা', 'যে', 'এই', 'সে', 'তা', 'না', 'কি', 'কী',
  'আপনি', 'আপনার', 'আমরা', 'থেকে', 'দিয়ে', 'জন্য', 'সঙ্গে', 'সাথে', 'পারবেন', 'নিজের', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'a', 'an', 'is',
  'for', 'with', 'your', 'you'].map((w) => norm(w)));
const distinctive = (label: string) => label.replace(/[.,!?।:;()"*-]+/g, ' ').split(/\s+/).map(norm).filter((x) => x.length > 1 && !COMMON.has(x));

/**
 * Where each item of a beat's graphic appears, as word positions, in order:
 *  1. the word where the speaker says the item itself (its label, e.g. card "কোড রিভিউ" when "রিভিউ" is said,
 *     "GitHub" when "গিটাব" is said);
 *  2. otherwise the word the AI chose;
 *  3. otherwise the start of a phrase (the first word after a pause) between its neighbours.
 */
export const revealNarration = (spoken: SourceWord[], g: {template: string; props: Record<string, unknown>; reveal?: string[]},
  pauses: [number, number][]) => {
  const tokens = spoken.map((w) => w.text);
  const tpl = templateById(g.template);
  const props = normalizeProps(g.template, g.props);
  const n = tpl.steps(props);
  if (!n) return tokens.join(' ');
  const labels = tpl.stepNames(props);
  const generic = /^(Subtitle|Source|Label|Highlight|Caption|Left column|Right column|Left side|Right side|Press the button|Step \d+|Item \d+|Card \d+|Point \d+|Bar \d+|Keyword \d+|Tick: .*)$/;
  const plain = (t: string) => t.replace(/[.,!?।:;()"*]+/g, '').trim();
  // How well a spoken word matches a label: shared word, or the same word in other letters (sound-alike).
  const score = (k: number, label: string) => {
    const said = plain(tokens[k]);
    if (!said) return 0;
    let best = 0;
    if (COMMON.has(norm(said))) return 0;
    for (const part of plain(label).split(/\s+/).filter((x) => x.length > 1 && !COMMON.has(norm(x)))) {
      if (norm(part) === norm(said)) best = Math.max(best, 1);
      else if (norm(said).length > 2 && (norm(part).startsWith(norm(said)) || norm(said).startsWith(norm(part)))) best = Math.max(best, 0.8);
      else if (skeleton(said).length >= 2 && similarity(skeleton(said), skeleton(part)) >= 0.85 && similarity(reading(said), reading(part)) >= 0.6) best = Math.max(best, 0.75);
    }
    return best;
  };
  /** The best word for an item's label among the words said after `after` (items come in the order they are said). */
  const byLabel = (s: number, after: number): number | null => {
    const label = labels[s];
    if (!label || generic.test(label)) return null;
    let pick: number | null = null;
    let top = 0;
    for (let k = Math.max(1, after + 1); k < tokens.length; k++) {
      const v = score(k, label);
      if (v > top + 0.001) {
        top = v;
        pick = k;
      }
    }
    return top >= 0.75 ? pick : null;
  };
  // The AI's choice, as positions.
  const aiMarked = markReveal(tokens, g.reveal ?? []).split(' ');
  const byAi: number[] = [];
  aiMarked.forEach((t, k) => {
    if (t === '|') byAi.push(aiMarked.slice(0, k).filter((x) => x !== '|').length);
  });
  // Items appear in order: each one is matched among the words after the previous item.
  const pos: (number | null)[] = [];
  let last = 0;
  for (let s = 0; s < n; s++) {
    const options = [byLabel(s, last), byAi[s] ?? null].filter((x): x is number => x !== null && x > last);
    pos.push(options.length ? options[0] : null);
    if (options.length) last = options[0];
  }
  // Fill the gaps with phrase starts between the neighbouring items.
  const phraseStarts = spoken.map((w, k) => ({w, k}))
    .filter(({w, k}) => k > 0 && pauses.some(([, pe]) => Math.abs(pe - w.start) <= 0.03)).map(({k}) => k);
  for (let s = 0; s < n; s++) {
    if (pos[s] !== null) continue;
    const lo = s ? (pos.slice(0, s).filter((x): x is number => x !== null).pop() ?? 0) : 0;
    const hi = pos.slice(s + 1).find((x): x is number => x !== null) ?? tokens.length;
    const choice = phraseStarts.find((k) => k > lo && k < hi && !pos.includes(k));
    pos[s] = choice ?? null;
  }
  let narration = tokens.join(' ');
  for (const k of [...new Set(pos.filter((x): x is number => x !== null))].sort((a, b) => b - a)) narration = toggleMarkerAt(narration, k);
  return narration;
};

/** Add a reveal marker before word k (counting words only, not markers). */
const toggleMarkerAt = (narration: string, k: number) => {
  const tokens = narration.split(' ');
  let word = -1;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === '|') continue;
    word++;
    if (word === k) {
      if (tokens[i - 1] !== '|') tokens.splice(i, 0, '|');
      break;
    }
  }
  return tokens.join(' ');
};

/** Put a "|" before the first occurrence (in order) of each reveal phrase. */
export const markReveal = (tokens: string[], phrases: string[]) => {
  const marks = new Set<number>();
  let from = 0;
  for (const phrase of phrases) {
    const want = String(phrase).split(/\s+/).map(norm).filter(Boolean);
    if (!want.length) continue;
    for (let i = from; i <= tokens.length - want.length; i++) {
      if (want.every((w, k) => norm(tokens[i + k]).startsWith(w) || w.startsWith(norm(tokens[i + k])) && norm(tokens[i + k]).length > 1)) {
        if (i > 0) marks.add(i);
        from = i + 1;
        break;
      }
    }
  }
  return tokens.map((t, i) => (marks.has(i) ? `| ${t}` : t)).join(' ');
};

/** Without AI: beats of about 8 to 14 seconds, all full screen with a headline on the first. */
export const simpleBeats = (project: Project) => {
  const segs = project.source!.segments;
  const groups: Parameters<typeof beatsFromGroups>[1] = [];
  let from = 0;
  for (let i = 0; i < segs.length; i++) {
    const long = segs[i].end - segs[from].start;
    if (long >= 8 || i === segs.length - 1) {
      groups.push({from, to: i, layout: 'full', template: groups.length ? 'tv-none' : 'tv-headline',
        props: groups.length ? {} : {kicker: '', title: project.title, subtitle: ''}});
      from = i + 1;
    }
  }
  if (!groups.length) groups.push({from: 0, to: 0, layout: 'full', template: 'tv-headline', props: {title: project.title}});
  return beatsFromGroups(project, groups);
};

/** Probe, transcribe and (optionally) correct the speaker's video; store it in the project. */
// ---------- does an English word sound like the Bengali/Hindi letters it replaces? ----------

/** Rough Latin consonant sounds of Bengali letters (Devanagari maps onto Bengali: same layout, 0x80 apart). */
const BN: Record<string, string> = {
  'ক': 'k', 'খ': 'k', 'গ': 'g', 'ঘ': 'g', 'ঙ': 'n', 'চ': 'c', 'ছ': 'c', 'জ': 'j', 'ঝ': 'j', 'ঞ': 'n', 'ট': 't', 'ঠ': 't',
  'ড': 'd', 'ঢ': 'd', 'ণ': 'n', 'ত': 't', 'থ': 't', 'দ': 'd', 'ধ': 'd', 'ন': 'n', 'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'v',
  'ম': 'm', 'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 's', 'ষ': 's', 'স': 's', 'হ': 'h', 'ড়': 'r', 'ঢ়': 'r', 'য়': 'y', 'ৎ': 't',
  'ং': 'n', 'ঁ': '', 'ঃ': 'h',
};

/** Consonant skeleton with sound-alike letters merged, so "কোড ফোর্সেস" and "Codeforces" compare equal-ish. */
const skeleton = (text: string) => {
  const merge = (c: string) => ({c: 'k', q: 'k', x: 'ks', z: 's', w: 'b', v: 'b', y: '', h: ''} as Record<string, string>)[c] ?? c;
  let latin = '';
  for (const ch of text.normalize('NFC')) {
    const code = ch.codePointAt(0)!;
    const bengali = code >= 0x0900 && code <= 0x097f ? String.fromCodePoint(code + 0x80) : ch;
    if (BN[bengali] !== undefined) latin += BN[bengali];
    else if (/[a-z]/i.test(ch)) latin += ch.toLowerCase();
    else if (ch === '+') latin += 'plas';
    else if (ch === '#') latin += 'sarp';
  }
  // English spelling quirks: c before e/i/y sounds like s; ph like f; th like t; ck like k.
  latin = latin.replace(/c(?=[eiy])/g, 's').replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'k');
  return latin.replace(/[aeiou]/g, '').split('').map(merge).join('').replace(/(.)\1+/g, '$1');
};

const similarity = (a: string, b: string) => {
  if (!a || !b) return 0;
  const dp = Array.from({length: a.length + 1}, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return 1 - dp[a.length][b.length] / Math.max(a.length, b.length);
};

export const skeletonOf = (text: string) => skeleton(text);
export const similarityOf = (a: string, b: string) => similarity(a, b);

const VOWELS: Record<string, string> = {
  'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'i', 'উ': 'u', 'ঊ': 'u', 'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou', 'ঋ': 'ri',
  'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
};

/** Rough reading of a word in Latin letters, vowels included ("আপনি" -> "apni", "গিটাব" -> "gitab", "GitHub" -> "github"). */
export const reading = (text: string) => {
  let out = '';
  for (const ch of text.normalize('NFC').toLowerCase()) {
    const code = ch.codePointAt(0)!;
    const bengali = code >= 0x0900 && code <= 0x097f ? String.fromCodePoint(code + 0x80) : ch;
    if (VOWELS[bengali] !== undefined) out += VOWELS[bengali];
    else if (BN[bengali] !== undefined) out += BN[bengali];
    else if (/[a-z]/.test(ch)) out += ch;
    else if (ch === '+') out += 'plas';
  }
  return out.replace(/c(?=[eiy])/g, 's').replace(/ph/g, 'f').replace(/c/g, 'k').replace(/w/g, 'o').replace(/h/g, '').replace(/v/g, 'b');
};

/** Accept a fix only when it is the same words in English letters, never a translation. */
export const soundsAlike = (from: string, to: string) => {
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  if (words(to) > words(from) + 1) return false;
  // The replacement is English only: Bengali or Hindi words are never rewritten.
  if (/[ऀ-৿]/.test(to)) return false;
  return similarity(skeleton(from), skeleton(to)) >= 0.6;
};

/**
 * After the AI's fixes: every English term the video uses (from the transcript or the creator's notes) replaces
 * the sound-alike Bengali or Hindi spellings of it elsewhere, e.g. "গিটাব" becomes "GitHub" when "GitHub" is said.
 * Only terms the video itself contains are used, so ordinary words are never turned into English by accident.
 */
export const spellConsistently = (words: SourceWord[], context: string): SourceWord[] => {
  const latin = (t: string) => /^[A-Za-z][A-Za-z0-9+#.'-]*$/.test(t.replace(/[.,!?।]+$/, ''));
  const terms = new Map<string, string>();
  const add = (t: string) => {
    const clean = t.replace(/[.,!?।:;()"]+/g, '').trim();
    if (clean.length >= 2 && latin(clean.split(' ')[0])) terms.set(clean.toLowerCase(), clean);
  };
  for (let i = 0; i < words.length; i++) {
    if (!latin(words[i].text)) continue;
    add(words[i].text);
    if (i + 1 < words.length && latin(words[i + 1].text)) add(`${words[i].text} ${words[i + 1].text}`);
  }
  for (const m of context.matchAll(/[A-Za-z][A-Za-z0-9+#.'-]*(?:\s+[A-Za-z][A-Za-z0-9+#.'-]*)?/g)) {
    add(m[0]);
    for (const single of m[0].split(/\s+/)) add(single);
  }
  // Well-known tech names, used only when the video already mixes in English tech words (so "গীত", song, in a
  // non-tech video is never turned into "Git").
  if ([...terms.values()].length >= 2) {
    for (const t of ['Git', 'GitHub', 'GitLab', 'Python', 'JavaScript', 'TypeScript', 'Java', 'React', 'Node', 'Linux', 'Docker',
      'VS Code', 'Visual Studio', 'C++', 'API', 'LeetCode', 'Codeforces', 'HackerRank', 'AtCoder', 'Google', 'Meta', 'Microsoft',
      'ChatGPT', 'Claude', 'Kubernetes', 'MongoDB', 'MySQL', 'Firebase', 'Flutter', 'Django', 'Laravel', 'Tailwind', 'Next.js']) add(t);
  }
  // Short common English words would match too easily.
  const usable = [...terms.values()].filter((t) => !/^(and|the|or|of|to|in|on|so|it|is|a|an|for|with)$/i.test(t));
  const out: SourceWord[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (latin(w.text) || !/[ऀ-৿]/.test(w.text)) {
      out.push(w);
      continue;
    }
    // Try two-word spans first ("ভার্সন কন্ট্রোল" -> "version control"), then single words.
    let done = false;
    for (const span of [2, 1]) {
      if (done || i + span > words.length) continue;
      const parts = words.slice(i, i + span);
      if (parts.some((x) => latin(x.text))) continue;
      const said = parts.map((x) => x.text).join(' ');
      // Same consonants AND a similar reading with vowels: "গিট" = Git, but "আপনি" (apni) is not "open".
      const match = usable.find((t) => t.split(' ').length === span && skeletonOf(said).length >= 2
        && similarityOf(skeletonOf(said), skeletonOf(t)) >= 0.85 && similarityOf(reading(said), reading(t)) >= 0.6);
      if (match) {
        const tail = parts[parts.length - 1].text.match(/[.,!?।]+$/)?.[0] ?? '';
        const pieces = match.split(' ');
        const start = parts[0].start;
        const end = parts[parts.length - 1].end;
        pieces.forEach((text, k) => out.push({text: k === pieces.length - 1 ? text + tail : text,
          start: start + ((end - start) * k) / pieces.length, end: start + ((end - start) * (k + 1)) / pieces.length}));
        i += span - 1;
        done = true;
      }
    }
    if (!done) out.push(w);
  }
  return out;
};

/** Replace each fixed span in its line with the English word(s), spreading the span's time over them. */
export const applyWordFixes = (lines: SourceWord[][], fixes: WordFix[], all: SourceWord[]) => {
  const replaced = new Map<SourceWord, SourceWord[]>();
  const removed = new Set<SourceWord>();
  for (const fix of fixes) {
    if (!soundsAlike(fix.from, fix.to)) continue;
    const line = lines[fix.line] ?? [];
    const want = fix.from.split(/\s+/).map(norm).filter(Boolean);
    if (!want.length) continue;
    for (let i = 0; i <= line.length - want.length; i++) {
      const span = line.slice(i, i + want.length);
      if (span.some((w) => replaced.has(w) || removed.has(w)) || !want.every((w, k) => norm(span[k].text) === w)) continue;
      const parts = fix.to.split(/\s+/).filter(Boolean);
      const start = span[0].start;
      const end = span[span.length - 1].end;
      const tail = span[span.length - 1].text.match(/[.,!?।]+$/)?.[0] ?? '';
      replaced.set(span[0], parts.map((text, k) => ({
        text: k === parts.length - 1 ? text + tail : text,
        start: start + ((end - start) * k) / parts.length,
        end: start + ((end - start) * (k + 1)) / parts.length,
      })));
      for (const w of span.slice(1)) removed.add(w);
      break;
    }
  }
  return all.flatMap((w) => (removed.has(w) ? [] : replaced.get(w) ?? [w]));
};

export const transcribeSource = async (slug: string, options: {script?: string; mixed?: boolean}, ctx: Partial<JobContext>) => {
  const original = findOriginal(slug);
  if (!original) throw new Error('No video uploaded for this project');
  ensureSourceLinked(slug);
  ctx.progress?.(0.02, 'Checking the video');
  const info = await voice.probe(original);
  if (!info.audio) throw new Error('This video has no sound to transcribe');
  if (info.duration > 15 * 60) throw new Error('Use a video of 15 minutes or less');
  const project = loadProject(slug);
  const language = project.language ?? 'en';
  // Bengali: Bengali.AI's Whisper, fine-tuned on Bangladeshi speech (much more accurate than general Whisper).
  const model = language === 'bn' ? 'bengali' : loadSettings().voice.speechModel;
  ctx.progress?.(0.05, `Listening with ${model === 'bengali' ? 'the Bengali speech model' : `Whisper ${model}`} (the first time downloads the model)…`);
  const result = await voice.transcribe(original, {model, language, prompt: (options.script ?? '').slice(0, 600)}, (done, total) =>
    ctx.progress?.(0.05 + 0.85 * Math.min(1, done / Math.max(1, total)), `Transcribing: ${Math.round(done)} of ${Math.round(total)} seconds`));
  if (ctx.signal?.aborted) throw new Canceled();
  let words: SourceWord[] = result.words.map(({text, start, end}) => ({text, start, end}));
  if (options.script?.trim()) words = correctWithScript(words, options.script);
  else if (language !== 'en' && options.mixed !== false && await chooseProvider()) {
    // The speaker may mix English in: write those words in English letters, keeping their timing.
    try {
      const lines = result.segments.map((seg) => words.filter((w) => w.start >= seg.start - 0.05 && w.start < seg.end + 0.05));
      const texts = lines.map((l) => l.map((w) => w.text).join(' '));
      // Asked twice and combined: with the creator's notes the model tends to fix only the terms they mention,
      // without them it finds the rest. Every swap still has to pass soundsAlike().
      const fixes = [
        ...await findEnglishWords(texts, language, project.context ?? '', {signal: ctx.signal, progress: (f, m) => ctx.progress?.(0.9 + f * 0.025, m)}),
        ...project.context?.trim()
          ? await findEnglishWords(texts, language, '', {signal: ctx.signal, progress: (f, m) => ctx.progress?.(0.925 + f * 0.025, m)})
          : [],
      ];
      words = applyWordFixes(lines, fixes, words);
      // Same term, same spelling everywhere: once a term is in English letters, sound-alike spellings elsewhere follow.
      words = spellConsistently(words, project.context ?? '');
    } catch (error) {
      if (ctx.signal?.aborted) throw error;
      console.error('Could not restore English words:', (error as Error).message);
    }
  }
  const ext = path.extname(original).toLowerCase();
  const source: Source = {
    file: publicPath(paths.sourcePublic(slug, ext)),
    name: path.basename(original),
    duration: info.duration,
    width: info.width,
    height: info.height,
    words,
    segments: sentencesOf(words, result.segments),
  };
  const fresh = loadProject(slug);
  fresh.source = source;
  saveProject(slug, fresh);
  ctx.progress?.(0.95, `Heard ${words.length} words`);
  return fresh;
};

/** Face track (for automatic framing) and a cleaned-up voice track. Quick: seconds for a 5-minute video. */
export const analyzeSource = async (slug: string, ctx: Partial<JobContext>) => {
  const original = findOriginal(slug);
  if (!original) return;
  ctx.progress?.(0, 'Finding the speaker’s face');
  const {faces} = await voice.faces(original);
  ctx.progress?.(0.4, 'Cleaning up the voice');
  const clean = path.join(ensureDir(paths.media(slug)), 'voice-clean.wav');
  await voice.enhance(original, clean);
  ctx.progress?.(0.8, 'Finding where the voice starts and stops');
  const {pauses} = await voice.pauses(clean);
  const project = loadProject(slug);
  if (!project.source) return;
  project.source.faces = faces;
  project.source.cleanAudio = publicPath(clean);
  project.source.pauses = pauses;
  // Word times from speech recognition are often 0.1 to 0.3 s off; the silences in the audio are exact.
  // Each sentence keeps exactly its own words (found by position before snapping), then takes their new edges.
  const before = project.source.words;
  const ranges = project.source.segments.map((seg) => {
    const idx = before.map((w, i) => (w.start >= seg.start - 0.05 && w.start < seg.end + 0.05 ? i : -1)).filter((i) => i >= 0);
    return idx.length ? [idx[0], idx[idx.length - 1]] : null;
  });
  const snapped = snapToPauses(before, pauses);
  project.source.words = snapped;
  project.source.segments = project.source.segments.map((seg, k) => {
    const range = ranges[k];
    return range ? {...seg, start: snapped[range[0]].start, end: snapped[range[1]].end} : seg;
  });
  saveProject(slug, project);
};

/**
 * Line word edges up with the silences in the audio, which are exact (speech recognition is often 0.1 to 0.3 s off):
 * words never start or end inside a silence, and the word after a silence starts exactly where the voice comes back.
 */
export const snapToPauses = (words: SourceWord[], pauses: [number, number][]): SourceWord[] => {
  const out = words.map((w) => ({...w}));
  // Gaps under 0.25 s are often inside a word (the silence before sounds like ক or ট), so only real pauses count.
  for (const [ps, pe] of pauses.filter(([a, b]) => b - a >= 0.25)) {
    for (const w of out) {
      // Starts inside the silence: it really starts when the voice returns.
      if (w.start > ps + 0.02 && w.start < pe) {
        w.start = pe;
        if (w.end < w.start + 0.08) w.end = w.start + 0.08;
      }
      // Ends inside the silence: it really ended when the voice stopped.
      if (w.end > ps + 0.02 && w.end < pe - 0.02 && ps > w.start + 0.05) w.end = ps;
      // Starts right at the silence and runs into it: it was said just before the silence.
      else if (w.end > ps + 0.02 && w.end < pe - 0.02 && w.start >= ps - 0.05 && w.start <= ps + 0.02) {
        const length = Math.min(0.3, w.end - w.start);
        w.end = ps;
        w.start = ps - length;
      }
    }
    // A word that starts a little after the silence is pulled back to the exact moment the voice returns.
    const next = out.find((w) => w.start >= pe - 0.001);
    if (next && next.start - pe <= 0.45 && !out.some((w) => w !== next && w.start >= pe - 0.001 && w.start < next.start)) next.start = pe;
    // The word before it ends exactly where the voice stopped.
    const prev = [...out].reverse().find((w) => w.end <= ps + 0.001);
    if (prev && ps - prev.end <= 0.45) prev.end = ps;
  }
  // Keep words in order.
  for (let i = 1; i < out.length; i++) if (out[i].start < out[i - 1].start) out[i].start = out[i - 1].start + 0.01;
  return out;
};

/** True when the face track or clean voice is missing (older projects, or files removed). */
export const needsAnalysis = (project: Project) =>
  Boolean(project.source && (!project.source.faces || !project.source.pauses || !project.source.cleanAudio
    || !existsSync(p('public', project.source.cleanAudio))));

export const sourceInfo = (slug: string) => {
  const original = findOriginal(slug);
  return original ? {name: path.basename(original), size: statSync(original).size} : null;
};

export const hasOriginal = (slug: string) => Boolean(findOriginal(slug));
