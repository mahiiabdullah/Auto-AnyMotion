import {useEffect, useRef, useState} from 'react';
import {Clapperboard, FileText, Lightbulb, Sparkles, Square, Upload, Video, Wand2} from 'lucide-react';
import {ACCENT_COLORS, BANGLABOX_NARRATOR, DEFAULT_VOICE, F5_NARRATOR, LANGUAGES, VOICES} from '../../../src/project/catalog';
import type {Aspect, DesignPreset, Genre, Language, StoryLook} from '../../../src/project/types';
import {GENRES} from '../../../src/story/options';
import {PRESETS} from '../../../src/talking/look';
import {api, type Job} from '../api';
import {navigate} from '../App';
import {toast, useApp, waitForJob} from '../state';
import {Field, Modal, Progress, Segmented, Spinner, ThemePicker, Toggle} from '../ui';
import {VoicePicker} from './VoicePicker';

type Mode = 'story' | 'talking' | 'ai-topic' | 'ai-script' | 'script' | 'blank';

const MODES: {id: Mode; icon: React.ReactNode; title: string; text: string; ai?: boolean}[] = [
  {id: 'ai-topic', icon: <Lightbulb size={20} />, title: 'From a topic', text: 'Describe the topic. AI writes the script and picks the visuals.', ai: true},
  {id: 'ai-script', icon: <Wand2 size={20} />, title: 'My script + AI visuals', text: 'Paste your script. AI splits it into scenes and picks visuals.', ai: true},
  {id: 'script', icon: <FileText size={20} />, title: 'My script', text: 'Paste your script. Each paragraph becomes a scene. No AI.'},
  {id: 'story', icon: <Clapperboard size={20} />, title: 'Story or documentary', text: 'Drawn characters act out a story: family drama, horror, or history, war, politics, economy, philosophy. Shorts or YouTube.'},
  {id: 'talking', icon: <Video size={20} />, title: 'From a talking video', text: 'Upload a video of someone talking. Get layouts, graphics and captions timed to their words.'},
  {id: 'blank', icon: <Square size={20} />, title: 'Blank video', text: 'Start empty and add scenes yourself.'},
];

/** PUT a file with upload progress (fetch cannot report it). */
const upload = (url: string, file: File, onProgress: (f: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('content-type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(JSON.parse(xhr.responseText || '{}').error ?? `Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error('Upload failed'));
    xhr.send(file);
  });

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes > 100 * 1024 * 1024 ? 0 : 1)} MB`;

export const NewVideo = ({onClose}: {onClose: () => void}) => {
  const settings = useApp((s) => s.settings);
  const ai = useApp((s) => s.ai);
  const aiReady = Boolean(ai?.active);
  const [mode, setMode] = useState<Mode>(aiReady ? 'ai-topic' : 'script');
  const [language, setLanguage] = useState<Language>('en');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [minutes, setMinutes] = useState(3);
  const [voice, setVoice] = useState(settings?.defaults.voice ?? 'am_michael');
  const [character, setCharacter] = useState<'human' | 'robot'>(settings?.defaults.character ?? 'human');
  const [theme, setTheme] = useState(settings?.defaults.theme ?? 'midnight');
  // Talking video options
  const [file, setFile] = useState<File | null>(null);
  const [context, setContext] = useState('');
  const [tag, setTag] = useState('');
  const [look, setLook] = useState<'light' | 'dark'>('light');
  const [preset, setPreset] = useState<DesignPreset>('clean');
  const [accent, setAccent] = useState(ACCENT_COLORS[0]);
  const [cutPauses, setCutPauses] = useState(true);
  const [useAi, setUseAi] = useState(aiReady);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Story options
  const [genre, setGenre] = useState<Genre>('drama');
  const [aspect, setAspect] = useState<Aspect>('9:16');
  const [storyLook, setStoryLook] = useState<StoryLook>('flat');
  const [series, setSeries] = useState('');
  const [storyMinutes, setStoryMinutes] = useState(1.5);
  const [ideas, setIdeas] = useState<{title: string; hook: string; summary: string}[] | null>(null);
  const [thinking, setThinking] = useState(false);

  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const live = useApp((s) => (job ? s.jobs[job.id] : null));

  useEffect(() => {
    if (!aiReady && (mode === 'ai-topic' || mode === 'ai-script')) setMode('script');
  }, [aiReady, mode]);

  // Bengali starts with a Bangladeshi actor voice when those voices are installed.
  const [actorVoices, setActorVoices] = useState<'f5' | 'bb' | false>(false);
  useEffect(() => {
    api.get<{actors?: 'f5' | 'bb' | false}>('/voice/status').then((s) => setActorVoices(s.actors ?? false)).catch(() => {});
  }, []);

  const pickLanguage = (lang: Language) => {
    setLanguage(lang);
    setVoice(lang === 'en' ? settings?.defaults.voice ?? 'am_michael' : lang === 'bn' && actorVoices ? (actorVoices === 'f5' ? F5_NARRATOR : BANGLABOX_NARRATOR) : DEFAULT_VOICE[lang]);
  };

  const open = async (slug: string, voiceIt = true) => {
    if (voiceIt) await api.post(`/projects/${slug}/voice`).catch(() => {});
    onClose();
    navigate(`#/video/${slug}`);
  };

  const follow = async (started: Job) => {
    useApp.setState((s) => (s.jobs[started.id] ? s : {jobs: {...s.jobs, [started.id]: started}}));
    setJob(started);
    return waitForJob(started.id);
  };

  const createTalking = async () => {
    if (!file) return;
    const {slug} = await api.post<{slug: string}>('/projects', {
      title: title.trim() || file.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' '), mode: 'talking', language, context, tag, look, accent, preset,
      cutPauses: cutPauses ? 0.6 : 0,
    });
    setUploading(0);
    await upload(`/api/projects/${slug}/source?name=${encodeURIComponent(file.name)}`, file, setUploading);
    setUploading(null);
    const {job: started} = await api.post<{job: Job}>(`/projects/${slug}/talking/build`, {script: text, useAi: useAi && aiReady});
    const result = await follow(started);
    if (result?.note) toast(result.note);
    toast(`Your talking video is ready: ${result?.beats ?? 0} beats`, 'success');
    await open(slug, false);
  };

  const create = async () => {
    setBusy(true);
    try {
      if (mode === 'talking') return void (await createTalking());
      if (mode === 'story') {
        const res = await api.post<{slug?: string; job?: Job}>('/projects', {title, mode, text: aiReady ? text : '', minutes: storyMinutes, voice, language,
          genre, aspect, storyLook, series});
        if (res.slug) return void (await open(res.slug, false));
        const result = await follow(res.job!);
        toast('Your story is written. Making the voices…', 'success');
        return void (await open(result.slug));
      }
      const res = await api.post<{slug?: string; job?: Job}>('/projects', {title, mode, text, minutes, voice, character, theme, language});
      if (res.slug) return void (await open(res.slug));
      if (res.job) {
        const result = await follow(res.job);
        toast('Your video plan is ready', 'success');
        await open(result.slug);
      }
    } catch (e) {
      if ((e as Error).message !== 'Canceled') toast((e as Error).message, 'error');
      setJob(null);
      setUploading(null);
    } finally {
      setBusy(false);
    }
  };

  const talking = mode === 'talking';
  const storyMode = mode === 'story';
  const needsText = mode !== 'blank' && !talking && !storyMode;
  const canCreate = !busy && (talking ? Boolean(file) : storyMode ? (aiReady ? text.trim().length > 3 : Boolean(title.trim()))
    : (!needsText || text.trim().length > 3) && (mode !== 'blank' || title.trim()));
  const pickGenre = (g: Genre) => {
    setGenre(g);
    const info = GENRES.find((x) => x.id === g)!;
    setAspect(info.vertical ? '9:16' : '16:9');
    setStoryLook(info.look);
    setIdeas(null);
  };
  const getIdeas = async () => {
    setThinking(true);
    try {
      const {job: started} = await api.post<{job: Job}>('/story/ideas', {genre, topic: text, language});
      useApp.setState((s) => (s.jobs[started.id] ? s : {jobs: {...s.jobs, [started.id]: started}}));
      const result = await waitForJob(started.id);
      setIdeas(result.ideas);
    } catch (e) {
      if ((e as Error).message !== 'Canceled') toast((e as Error).message, 'error');
    } finally {
      setThinking(false);
    }
  };
  const choose = (f: File | undefined) => {
    if (!f) return;
    if (!/\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name)) return toast('Choose an MP4, MOV, M4V, WEBM or MKV video', 'error');
    setFile(f);
  };

  return (
    <Modal title="New video" onClose={busy ? () => {} : onClose} wide
      footer={job ? (
        <button className="btn" onClick={() => void api.post(`/jobs/${job.id}/cancel`)}>Cancel</button>
      ) : (
        <>
          <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn primary" disabled={!canCreate} onClick={() => void create()}>
            {busy ? <Spinner /> : mode.startsWith('ai') || (talking && useAi && aiReady) || (storyMode && aiReady) ? <Sparkles size={16} /> : null}
            {mode === 'ai-topic' ? 'Write my video' : mode === 'ai-script' ? 'Plan my video' : talking ? 'Make my edit' : storyMode && aiReady ? 'Write my story' : 'Create video'}
          </button>
        </>
      )}>
      {job || uploading !== null ? (
        <div style={{padding: '40px 10px', textAlign: 'center'}}>
          {uploading !== null ? <Upload size={36} color="var(--accent)" /> : <Sparkles size={36} color="var(--accent)" />}
          <h3 style={{font: '800 20px var(--display)', margin: '12px 0 6px'}}>{uploading !== null ? 'Copying your video into the app…' : live?.title ?? 'Planning…'}</h3>
          <p className="muted" style={{minHeight: 20}}>{uploading !== null ? `${Math.round(uploading * 100)}%` : live?.message}</p>
          <div style={{maxWidth: 420, margin: '16px auto'}}><Progress value={uploading ?? live?.progress ?? 0} /></div>
          <p className="faint" style={{fontSize: 12.5}}>
            {talking ? 'Transcribing takes about a third of the video length on this PC (the first time also downloads the speech model). AI planning with a local model takes a few minutes.'
              : 'A local model on this PC can take a few minutes. Gemini usually takes under a minute.'}
          </p>
        </div>
      ) : (
        <>
          <div className="choices" style={{marginBottom: 20}}>
            {MODES.map((m) => {
              const disabled = m.ai && !aiReady;
              return (
                <button key={m.id} type="button" className={`choice${mode === m.id ? ' on' : ''}`} disabled={disabled}
                  style={disabled ? {opacity: 0.45, cursor: 'not-allowed'} : undefined} onClick={() => setMode(m.id)}>
                  {m.icon}
                  <div>
                    <div className="t">{m.title}</div>
                    <div className="d">{disabled ? 'Set up the AI helper in Settings to use this.' : m.text}</div>
                  </div>
                </button>
              );
            })}
          </div>
          <Field label="Language" help={talking ? 'The main language the speaker talks in. Bengali or Hindi with English words mixed in is fine: English terms are written in English letters.' : 'Narration, on-screen text and voice.'}>
            <Segmented value={language} onChange={pickLanguage} options={LANGUAGES.map((l) => ({value: l.id, label: l.id === 'en' ? l.name : `${l.native} · ${l.name}`}))} />
          </Field>
          {storyMode ? (
            <>
              <Field label="Kind of story">
                <div className="row" style={{gap: 6, flexWrap: 'wrap'}}>
                  {GENRES.map((g) => (
                    <button key={g.id} type="button" className={`btn small${genre === g.id ? ' primary' : ''}`} onClick={() => pickGenre(g.id)}>
                      {language === 'bn' ? g.native : g.name}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="row" style={{alignItems: 'flex-start', gap: 24, flexWrap: 'wrap'}}>
                <Field label="Format">
                  <Segmented<Aspect> value={aspect} onChange={setAspect} options={[{value: '9:16', label: '9:16 Shorts · Reels'}, {value: '16:9', label: '16:9 YouTube'}]} />
                </Field>
                <Field label="Drawing style">
                  <Segmented<StoryLook> value={storyLook} onChange={setStoryLook} options={[{value: 'flat', label: 'Flat 2D cartoon'}, {value: 'marker', label: 'Marker stickmen in 3D'}]} />
                </Field>
              </div>
              <Field label="Title" help={aiReady ? 'Optional: AI suggests one.' : undefined}>
                <input className="input" value={title} placeholder={GENRES.find((g) => g.id === genre)?.look === 'marker' ? 'e.g. How bread cost 100 billion dollars' : 'e.g. Why mother never called'}
                  onChange={(e) => setTitle(e.target.value)} />
              </Field>
              {aiReady ? (
                <>
                  <Field label="Your idea" help="A few sentences: who, what happens, the twist or the lesson. For documentaries: the event, country or idea. Or ask for ideas.">
                    <textarea className="textarea" rows={4} value={text} onChange={(e) => setText(e.target.value)}
                      placeholder={GENRES.find((g) => g.id === genre)?.look === 'marker'
                        ? 'Why Zimbabwe printed a 100 trillion dollar note, and what it did to ordinary families.'
                        : 'A daughter married in Dhaka thinks her mother never calls. After the mother dies she finds a letter: she had no money for calls.'} />
                  </Field>
                  <button className="btn small" disabled={thinking} onClick={() => void getIdeas()} style={{marginBottom: 12}}>
                    {thinking ? <Spinner size={13} /> : <Lightbulb size={14} />} {ideas ? 'More ideas' : 'Give me ideas'}{text.trim() ? ' about this' : ''}
                  </button>
                  {ideas ? (
                    <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14}}>
                      {ideas.map((idea, i) => (
                        <button key={i} type="button" className="choice" style={{textAlign: 'left', display: 'block'}}
                          onClick={() => { setTitle(idea.title); setText(`${idea.hook}\n${idea.summary}`); setIdeas(null); }}>
                          <div className="t">{idea.title}</div>
                          <div className="d" style={{fontStyle: 'italic'}}>“{idea.hook}”</div>
                          <div className="d">{idea.summary}</div>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <Field label={`Length: about ${storyMinutes} minute${storyMinutes === 1 ? '' : 's'}`} help="Each shot is 3 to 5 seconds, so a minute is about 15 shots.">
                    <input type="range" min={0.5} max={5} step={0.5} value={storyMinutes} onChange={(e) => setStoryMinutes(Number(e.target.value))} />
                  </Field>
                </>
              ) : <p className="help">Set up the AI helper in Settings to have stories written for you. Without it you get an empty story to build shot by shot.</p>}
              <div className="row" style={{alignItems: 'flex-start', gap: 24, flexWrap: 'wrap'}}>
                <Field label="Narrator voice" help="Characters get their own voices automatically."><VoicePicker value={voice} onChange={setVoice} language={language} /></Field>
                <Field label="Series name (optional)">
                  <input className="input" style={{width: 240}} value={series} onChange={(e) => setSeries(e.target.value)} placeholder="e.g. Family Stories" />
                </Field>
              </div>
            </>
          ) : talking ? (
            <>
              <div className={`drop${dragging ? ' on' : ''}`} onClick={() => fileInput.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files[0]); }}
                style={{border: `2px dashed ${dragging ? 'var(--accent)' : 'var(--line)'}`, borderRadius: 14, padding: '22px 18px', textAlign: 'center',
                  cursor: 'pointer', marginBottom: 16, background: dragging ? 'rgba(124,92,255,.08)' : 'transparent'}}>
                <Video size={28} color="var(--accent)" />
                {file ? (
                  <div style={{marginTop: 8}}><b>{file.name}</b> <span className="faint">· {mb(file.size)}</span><div className="help">Click to choose a different video</div></div>
                ) : (
                  <div style={{marginTop: 8}}><b>Drop your talking video here</b> or click to choose<div className="help">MP4, MOV, M4V, WEBM or MKV, up to 15 minutes. The original stays untouched.</div></div>
                )}
                <input ref={fileInput} type="file" accept="video/*,.mkv" hidden onChange={(e) => choose(e.target.files?.[0])} />
              </div>
              <Field label="Title" help="Optional: the file name is used otherwise.">
                <input className="input" value={title} placeholder="e.g. Agentic coding course: introduction" onChange={(e) => setTitle(e.target.value)} />
              </Field>
              <Field label="What is this video about? (context for the AI)" help="Topic, audience, key words to highlight, things to avoid. The more you say, the better the graphics.">
                <textarea className="textarea" rows={3} value={context} onChange={(e) => setContext(e.target.value)}
                  placeholder="Course intro for beginners. Highlight: Git, MCP, Skills, Projects. Keep it friendly; no prices on screen." />
              </Field>
              <Field label="Your script (optional)" help="If you read from a script, paste it: it fixes the spelling of captions and names.">
                <textarea className="textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the script you spoke from…" />
              </Field>
              <div className="row" style={{alignItems: 'flex-start', gap: 24, flexWrap: 'wrap'}}>
                <Field label="Top label" help="e.g. AGENTIC CODING / INTRO. Empty hides it.">
                  <input className="input" style={{width: 280}} value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Series / Episode" />
                </Field>
                <Field label="Design style">
                  <select className="select" style={{width: 220}} value={preset} onChange={(e) => {
                    const d = PRESETS.find((x) => x.id === e.target.value)!;
                    setPreset(d.id);
                    setAccent(d.accent);
                    setLook(['midnight', 'neon', 'blueprint'].includes(d.id) ? 'dark' : 'light');
                  }}>
                    {PRESETS.map((d) => <option key={d.id} value={d.id}>{d.name}: {d.help}</option>)}
                  </select>
                </Field>
                <Field label="Brand color">
                  <div className="row" style={{gap: 6}}>
                    {ACCENT_COLORS.map((c) => (
                      <button key={c} type="button" title={c} onClick={() => setAccent(c)}
                        style={{width: 28, height: 28, borderRadius: 14, background: c, cursor: 'pointer', border: accent === c ? '3px solid var(--text)' : '2px solid var(--line)'}} />
                    ))}
                  </div>
                </Field>
              </div>
              <div className="field col">
                <Toggle on={cutPauses} onChange={setCutPauses} label="Cut long pauses (over 0.6 s)" />
                <Toggle on={useAi && aiReady} onChange={setUseAi} label={aiReady ? 'AI plans layouts and graphics from what is said' : 'AI planning (set up the AI helper in Settings)'} />
              </div>
            </>
          ) : (
            <>
              <Field label="Title" help={mode === 'ai-topic' ? 'Optional: AI will suggest one.' : undefined}>
                <input className="input" value={title} autoFocus placeholder="e.g. How neural networks learn" onChange={(e) => setTitle(e.target.value)} />
              </Field>
              {mode === 'ai-topic' ? (
                <>
                  <Field label="Topic" help="Say who it is for and what to cover. The more specific, the better.">
                    <textarea className="textarea" rows={4} value={text} onChange={(e) => setText(e.target.value)}
                      placeholder="Explain gradient descent to beginners, using a ball rolling down a hill and a tiny numeric example." />
                  </Field>
                  <Field label={`Length: about ${minutes} minute${minutes === 1 ? '' : 's'}`}>
                    <input type="range" min={1} max={6} step={0.5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
                  </Field>
                </>
              ) : needsText ? (
                <Field label="Script" help={mode === 'script'
                  ? 'Leave an empty line between paragraphs: each paragraph becomes one scene. You can change visuals afterwards.'
                  : 'AI keeps your wording and adds visuals.'}>
                  <textarea className="textarea" rows={9} value={text} onChange={(e) => setText(e.target.value)}
                    placeholder={'Have you ever wondered how a computer adds numbers?\n\nEverything starts with bits…'} />
                </Field>
              ) : null}
              <div className="row" style={{alignItems: 'flex-start', gap: 24, flexWrap: 'wrap'}}>
                <Field label="Narrator voice"><VoicePicker value={voice} onChange={setVoice} language={language} /></Field>
                <Field label="Host">
                  <Segmented value={character} onChange={setCharacter} options={[{value: 'human', label: 'Cartoon person'}, {value: 'robot', label: 'Robot'}]} />
                </Field>
              </div>
              <Field label="Look"><ThemePicker value={theme} onChange={setTheme} /></Field>
              <p className="faint" style={{fontSize: 12.5}}>
                {VOICES.filter((v) => v.lang === language).length} {LANGUAGES.find((l) => l.id === language)!.name} voices available. Everything here can be changed later in the editor.
              </p>
            </>
          )}
        </>
      )}
    </Modal>
  );
};
