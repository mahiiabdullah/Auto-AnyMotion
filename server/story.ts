// Story videos with AI: pitch ideas, plan a cast and a shot list, write each shot as a template scene, and a publish pack.
// Long stories are written in chunks so each AI answer stays short. Every answer is checked and repaired.
import {newScene} from '../src/project/catalog.ts';
import {countMarkers} from '../src/project/timing.ts';
import type {Aspect, CastMember, Genre, Language, Project, ProjectScene, Publish, StoryLook} from '../src/project/types.ts';
import {GENRES, PRESETS, castMember, storyOf} from '../src/story/options.ts';
import {voiceForCast} from '../src/story/voices.ts';
import {normalizeProps, templateById, templatesFor} from '../src/templates/specs.ts';
import {ask, autoMarkers, cleanNarration, languageRule} from './ai.ts';
import type {JobContext} from './jobs.ts';
import {actorEngine, indicInstalled} from './voice.ts';

const DOC: Genre[] = ['history', 'war', 'politics', 'economy', 'philosophy', 'science', 'biography'];
export const isDocumentary = (g: Genre) => DOC.includes(g);

/** The story templates, with the allowed values of every choice field, for the AI. */
const storyCatalog = () =>
  templatesFor('story').map((t) => {
    const choices = t.fields.flatMap((f) => [
      ...(f.type === 'select' && f.options ? [`${f.key}: ${f.options.map((o) => o.value).join('|')}`] : []),
      ...(f.type === 'rows' ? (f.columns ?? []).filter((c) => c.type === 'select' && c.options).map((c) => `${f.key}[].${c.key}: ${c.options!.map((o) => o.value).join('|')}`) : []),
    ]);
    return `- "${t.id}": ${t.description}\n  Reveal steps: ${t.stepNames(t.defaults).join(', ') || 'none'}.\n  Props example: ${JSON.stringify(t.defaults)}${choices.length ? `\n  Allowed values: ${choices.join('; ')}` : ''}`;
  }).join('\n');

const presetList = () => PRESETS.map((p) => `${p.id} (${p.name}, ${p.role})`).join(', ');

const genreName = (g: Genre) => GENRES.find((x) => x.id === g)?.name ?? g;

const STYLE: Record<'story' | 'doc', string> = {
  story: `Story craft (short-form family drama, horror, mystery and comedy, in the style of popular Bangladeshi animated story channels, but with ORIGINAL characters and plots):
- The first shot is the hook: one shocking or emotional line that makes people stay (often the story's title). Then setup, rising conflict, a twist, the resolution and a moral.
- The narrator is usually one of the characters telling their own story in first person, simply and emotionally.
- Dialogue: when a character speaks, set "speaker" to their cast id and make the narration exactly their spoken line; also show it as a short speech bubble ("bubble", "bubbleBy").
- Use phone screens (calls, chats, money sent), object close-ups (letters, receipts, photos) and stamps for key facts, and time/place labels for jumps in time.
- End with "st-end": the moral, and a question asking viewers to answer in the comments.
- Horror: night, rain, fog, flashlight, the "horror" color mood, slow pushes, a calm start and a scary turn. Keep it spooky, not gory.`,
  doc: `Documentary craft (history, war, politics, economy, philosophy, science, biography explained with drawn characters):
- Open with a hook: a surprising fact or question. Then context, the key events in order, causes and effects, and what it means today.
- Mix story shots of the people involved (leaders, soldiers, ordinary families) with graphics: maps for places, charts and big numbers for data, timelines for dates, quotes for famous words, two-sides for debates.
- Be accurate and balanced. Use only facts and numbers you are sure of; round them honestly. Numbers in props must match what the narration says.
- Real historical people are drawn as generic characters (cast presets), named by role or name; never mock them.
- End with "st-end": the lesson, and a question for the comments.`,
};

const RULES = (genre: Genre, lang: Language, aspect: Aspect) => `You write and direct short animated story videos. Every scene is ONE shot of about 3 to 5 seconds.

Scene templates (use only these ids):
${storyCatalog()}

${isDocumentary(genre) ? STYLE.doc : STYLE.story}

Rules:
- Each scene's narration is 1 or 2 short spoken sentences (6 to 22 words). Fast cuts keep viewers watching.
- In "narration", put a "|" right before the words where each reveal step should appear (bubble, stamp, lines, countries). Use as many "|" as the template has reveal steps.
- Characters are referred to ONLY by their cast id in "who", "bubbleBy", "focus", "leftWho", "rightWho" and "speaker".
- Vary the camera: a wide shot to set a place, medium shots for talking, close-ups for strong emotion; use camera moves. ${aspect === '9:16' ? 'The video is vertical (9:16): at most 3 characters per shot.' : 'The video is wide (16:9): at most 5 characters per shot.'}
- Expressions and actions should show the feeling of the moment (crying, shocked, angry, hugging self in fear, praying...).
- "keywords": 1 to 3 important words of the narration, lit in the captions.
- Beats keep every second visual, like the best explainer channels: give most scenes 2 to 5 "beats". A beat appears when its word is spoken: "at" must be ONE word copied exactly from that scene's narration, in the order spoken. Kinds:
  "pill" who/what/where labels (e.g. "3 soldiers"); "gold" the key idea; "danger" attacks, deaths, enemies, lies (red tag);
  symbols for ideas: "star" (text = how many, for the dead or heroes), "cross" (strikes out the beat just before it: a wrong idea, something lost), "hourglass" (no time), "scale" (justice), "document" (a statement), "folder" (orders, files), "ribbon" (mourning), "flag", "target" (enemy), "heart" (people, love), "question" (a mystery), "money", "fire", "warning", "idea", "crown" (power), "house", "tent", "clock", "lock", "book", "rifle", "pin", "check";
  "big" the one word that turns the story ("Word | small line"); "count" a number the narration says (it counts up).
  Leave x and y at 0 (automatic) unless you place a symbol over something. Beat text: at most 4 words. Numbers in beats must match the narration.
- Make it interactive, about once every 30 seconds: a "quiz" before revealing a fact ("Question | option | *right option | option", the right one starts with *), a "think" question before its answer, a "poll" on an opinion ("Question | A | B"); in the last scene a "comment" beat that types a short reply viewers could post.
- "st-board" (tactical map) shows where things happened on the ground: borders, a pin for the place, roads and routes, advance arrows, zones, an encircling ring, crosses for losses, blocks for closed routes, a helicopter. Put each item on its word ("at"). Use it for battles, attacks, operations, borders and journeys; use "st-map" for countries.
- On-screen text is short (at most 8 words per item). Narration is spoken aloud: no emojis or symbols.
- Reply with JSON only.${languageRule(lang)}${lang === 'bn' && !isDocumentary(genre)
    ? ' For dialogue and first-person narration use natural spoken Bangladeshi Bengali (কথ্য ভাষা: কইলো, দিছি, গেছিলাম, করতেছি) the way real families talk; keep it easy to understand.'
    : ''}`;

// ---------- ideas ----------

export type StoryIdea = {title: string; hook: string; summary: string};

export const storyIdeas = async (genre: Genre, topic: string, lang: Language, ctx: Partial<JobContext>): Promise<StoryIdea[]> => {
  const raw = await ask(`You pitch ideas for short animated ${genreName(genre)} videos for YouTube and Facebook. Ideas must be original (never retell another channel's story), emotional or surprising, and fit 1 to 5 minutes.${
    isDocumentary(genre) ? ' Documentary ideas must be about real, well-documented events or ideas.' : ''} Reply with JSON only.${languageRule(lang)}`,
  `Give 8 ideas${topic ? ` about: ${topic}` : ''}. Each has a title (at most 8 words), a hook (the first line the viewer hears, shocking or emotional) and a 2-sentence summary with the twist or the key insight.
Reply in this shape: {"ideas": [{"title": "...", "hook": "...", "summary": "..."}]}`, ctx, 3000, 0.95);
  const ideas = (Array.isArray(raw?.ideas) ? raw.ideas : []).map((x: any) => ({
    title: String(x?.title ?? '').slice(0, 100), hook: String(x?.hook ?? '').slice(0, 240), summary: String(x?.summary ?? '').slice(0, 500),
  })).filter((x: StoryIdea) => x.title);
  if (!ideas.length) throw new Error('The AI returned no ideas. Try again.');
  return ideas;
};

// ---------- the plan ----------

type Outline = {title: string; cast: CastMember[]; beats: string[]; publish: Publish; narrator: string};

const castFrom = (raw: any, lang: Language): CastMember[] => {
  const out: CastMember[] = [];
  for (const c of Array.isArray(raw) ? raw.slice(0, 8) : []) {
    const id = String(c?.id ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || `c${out.length + 1}`;
    if (out.some((x) => x.id === id)) continue;
    const preset = PRESETS.find((p) => p.id === c?.preset) ? String(c.preset) : PRESETS[out.length % PRESETS.length].id;
    const member = castMember(id, preset, {name: String(c?.name ?? '').slice(0, 30) || PRESETS.find((p) => p.id === preset)!.name, role: String(c?.role ?? '').slice(0, 60)});
    out.push(member);
  }
  const indic = indicInstalled();
  const actors = actorEngine();
  out.forEach((m, i) => { m.voice = voiceForCast(m, lang, i, out, indic, actors); });
  return out;
};

const publishFrom = (raw: any, title: string): Publish => ({
  titles: (Array.isArray(raw?.titles) ? raw.titles : [title]).map(String).slice(0, 5),
  description: String(raw?.description ?? '').slice(0, 3000),
  hashtags: (Array.isArray(raw?.hashtags) ? raw.hashtags : []).map((h: unknown) => String(h).replace(/\s+/g, '')).filter(Boolean).slice(0, 12),
  thumbText: String(raw?.thumbText ?? title).slice(0, 60),
});

const outline = async (idea: string, genre: Genre, lang: Language, minutes: number, aspect: Aspect, ctx: Partial<JobContext>): Promise<Outline> => {
  const shots = Math.max(10, Math.round((minutes * 60) / 4));
  const raw = await ask(RULES(genre, lang, aspect),
    `Plan a ${genreName(genre)} video of about ${minutes} minute(s) from this idea:\n"""${idea}"""\n
1. The cast: 1 to 6 characters. Each has a short lowercase id (letters only), a name, a role, and the closest look preset, one of: ${presetList()}.
   "narrator" is the cast id of the character who tells the story, or "" for an unseen narrator (usual for documentaries).
2. "beats": EXACTLY ${shots} shots in order, each one line in English describing the shot (template, who, what happens, what is said). Follow the story craft.
3. "publish": 5 title options (catchy, honest, at most 70 characters, in the video's language), a description (3 to 5 sentences plus a call to follow), 8 to 12 hashtags, and "thumbText" (2 to 5 bold words for the thumbnail).
Reply in this shape: {"title": "...", "narrator": "id", "cast": [{"id": "amma", "name": "...", "role": "...", "preset": "amma"}], "beats": ["..."], "publish": {"titles": ["..."], "description": "...", "hashtags": ["..."], "thumbText": "..."}}`,
    ctx, 2500 + shots * 140, 0.85);
  const cast = castFrom(raw?.cast, lang);
  const beats = (Array.isArray(raw?.beats) ? raw.beats : []).map(String).filter(Boolean).slice(0, 90);
  if (!beats.length) throw new Error('The AI returned no shot list. Try again.');
  const title = String(raw?.title || idea).slice(0, 100);
  const narrator = cast.some((c) => c.id === raw?.narrator) ? String(raw.narrator) : '';
  return {title, cast, beats, publish: publishFrom(raw?.publish, title), narrator};
};

const IDS = new Set(templatesFor('story').map((t) => t.id));

/** Turn the AI's scenes into valid story scenes. */
export const toStoryScenes = (raw: any, cast: CastMember[]): ProjectScene[] => {
  const ids = new Set(cast.map((c) => c.id));
  const fixWho = (v: unknown) => (ids.has(String(v)) ? String(v) : '');
  return (Array.isArray(raw?.scenes) ? raw.scenes : []).map((s: any) => {
    const narration = cleanNarration(s?.narration);
    if (!narration) return null;
    const tpl = IDS.has(s?.template) ? String(s.template) : 'st-shot';
    const p = s?.props && typeof s.props === 'object' ? {...s.props} : {};
    for (const key of ['bubbleBy', 'focus', 'who', 'leftWho', 'rightWho']) if (key in p) p[key] = fixWho(p[key]);
    if (Array.isArray(p.people)) p.people = p.people.slice(0, 5).map((r: any) => ({...r, who: fixWho(r?.who)}));
    // Bubbles hold short words; drop markers the AI copied in.
    if (typeof p.bubble === 'string') p.bubble = p.bubble.replace(/\|/g, '').trim();
    const props = normalizeProps(tpl, p);
    const scene = newScene(tpl, autoMarkers(narration, templateById(tpl).steps(props)), props);
    const speaker = fixWho(s?.speaker);
    if (speaker) scene.speaker = speaker;
    if (s?.chapter) scene.chapter = String(s.chapter).slice(0, 40);
    scene.tail = 0.25;
    return scene;
  }).filter(Boolean) as ProjectScene[];
};

const CHUNK = 12;

export type StoryPlan = {title: string; cast: CastMember[]; scenes: ProjectScene[]; publish: Publish; story: Project['story']; aspect: Aspect};

export const planStory = async (opts: {idea: string; genre: Genre; lang: Language; minutes: number; aspect: Aspect; look?: StoryLook; series?: string},
  ctx: Partial<JobContext>): Promise<StoryPlan> => {
  const {idea, genre, lang, aspect} = opts;
  const minutes = Math.max(0.5, Math.min(5, opts.minutes));
  ctx.progress?.(0.02, 'Writing the outline and cast');
  const o = await outline(idea, genre, lang, minutes, aspect, ctx);
  const castText = o.cast.map((c) => `${c.id} = ${c.name} (${c.role})`).join('; ');
  const scenes: ProjectScene[] = [];
  for (let i = 0; i < o.beats.length; i += CHUNK) {
    ctx.signal?.throwIfAborted();
    const part = o.beats.slice(i, i + CHUNK);
    ctx.progress?.(0.1 + (0.85 * i) / o.beats.length, `Writing shots ${i + 1}–${i + part.length} of ${o.beats.length}`);
    const before = scenes.slice(-3).map((s) => s.narration.replace(/\|/g, '')).join(' / ');
    const raw = await ask(RULES(genre, lang, aspect),
      `Video: "${o.title}" (${genreName(genre)}). Idea: ${idea}
Cast ids: ${castText}. Narrator: ${o.narrator || 'unseen narrator'}.
Full shot list (for context):\n${o.beats.map((b, k) => `${k + 1}. ${b}`).join('\n')}
${before ? `The last lines so far: ${before}\n` : ''}
Now write shots ${i + 1} to ${i + part.length} only, as scenes. Narration in the video's language.
Reply in this shape: {"scenes": [{"template": "st-shot", "speaker": "id or empty", "chapter": "", "narration": "...", "props": {...}}]}`,
      ctx, part.length * 1000, 0.75);
    const got = toStoryScenes(raw, o.cast);
    if (!got.length) throw new Error(`The AI returned no scenes for shots ${i + 1}–${i + part.length}. Try again.`);
    scenes.push(...got);
  }
  const g = GENRES.find((x) => x.id === genre);
  const story = {...storyOf({}), genre, look: opts.look ?? g?.look ?? 'flat',
    captions: (genre === 'drama' || genre === 'comedy' ? 'box' : 'plain') as 'box' | 'plain',
    series: (opts.series ?? '').slice(0, 40), accent: genre === 'horror' ? '#E5484D' : '#F5B82E'};
  ctx.progress?.(1, 'Done');
  return {title: o.title, cast: o.cast, scenes, publish: o.publish, story, aspect};
};

/** Rewrite the publish pack for an existing story (after edits). */
export const publishPack = async (project: Project, ctx: Partial<JobContext>): Promise<Publish> => {
  const text = project.scenes.map((s) => s.narration.replace(/\|/g, '')).join(' ').slice(0, 6000);
  const raw = await ask(`You write YouTube and Facebook publishing text for short animated videos. Honest, catchy, no clickbait lies. Reply with JSON only.${languageRule(project.language)}`,
    `Video title: ${project.title}\nNarration: ${text}\nWrite 5 title options (at most 70 characters), a description (3 to 5 sentences plus a call to follow), 8 to 12 hashtags and "thumbText" (2 to 5 bold words).
Reply in this shape: {"titles": ["..."], "description": "...", "hashtags": ["..."], "thumbText": "..."}`, ctx, 2000, 0.8);
  return publishFrom(raw, project.title);
};

/** How many reveal markers a scene is missing (for review). */
export const missingMarkers = (s: ProjectScene) => Math.max(0, templateById(s.template).steps(s.props) - countMarkers(s.narration));

/** The AI picks the template and props for one story scene (the editor's "AI" button). */
export const suggestStoryScene = async (project: Project, narration: string, instruction: string, ctx: Partial<JobContext>) => {
  const story = storyOf(project);
  const cast = project.cast ?? [];
  const raw = await ask(RULES(story.genre, project.language ?? 'en', project.aspect ?? '16:9'),
    `Cast ids: ${cast.map((c) => `${c.id} = ${c.name} (${c.role})`).join('; ') || 'none'}.
Choose the best template and props for this ONE shot. Keep the narration words the same, but place "|" markers for the reveal steps.
${instruction ? `Extra request: ${instruction}\n` : ''}Narration: "${narration.replace(/\|/g, '')}"
Reply in this shape: {"template": "st-shot", "speaker": "id or empty", "narration": "...", "props": {...}}`, ctx, 1500);
  const [scene] = toStoryScenes({scenes: [raw]}, cast);
  if (!scene) throw new Error('The AI returned nothing usable. Try again.');
  return {template: scene.template, props: scene.props, narration: scene.narration, speaker: scene.speaker ?? '',
    note: missingMarkers(scene) ? 'Some reveal steps have no marker; they will be spaced out automatically.' : ''};
};
