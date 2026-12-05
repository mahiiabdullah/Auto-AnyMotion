// Editing a talking video: each beat's layout, camera, graphic and timing, and the whole video's look.
import {useEffect, useState} from 'react';
import {Combine, MoreHorizontal, Play, RefreshCw, Scissors, Sparkles, Trash2, Wand2} from 'lucide-react';
import {ACCENT_COLORS, DEFAULT_STYLE, languageName, newSceneId} from '../../../src/project/catalog';
import {countMarkers, formatTime, stepFrames, wordsInClip} from '../../../src/project/timing';
import type {Layout, Project, ProjectScene, TalkStyle} from '../../../src/project/types';
import {FITS_FULL, LAYOUTS, PRESETS} from '../../../src/talking/look';
import {normalizeProps, templateById} from '../../../src/templates/specs';
import {api, formatSeconds, type LibraryFile} from '../api';
import {navigate} from '../App';
import {markedWords, toggleMarker, tokenize, wordsOf} from '../narration';
import {startJob, toast, useApp, useEditor, waitForJob} from '../state';
import {Field, Icon, Menu, Segmented, Spinner, Toggle, confirmAction} from '../ui';
import {useCtx} from './context';
import {FieldInput} from './Fields';
import {TemplatePicker} from './TemplatePicker';

const useBeat = (id: string) => {
  const update = useEditor((s) => s.update);
  return (fn: (s: ProjectScene, p: Project) => void, group?: string) =>
    update((p) => {
      const scene = p.scenes.find((s) => s.id === id);
      if (scene) fn(scene, p);
      return p;
    }, group);
};

const round = (n: number) => Math.round(n * 100) / 100;

/** Split narration text (with markers) before word `index`. */
const splitText = (narration: string, index: number) => {
  let word = -1;
  for (const t of tokenize(narration)) {
    if (t.marker) continue;
    word++;
    if (word === index) return [narration.slice(0, t.start).trim(), narration.slice(t.start).trim()];
  }
  return [narration, ''];
};

const AiBeat = ({slug, scene}: {slug: string; scene: ProjectScene}) => {
  const ai = useApp((s) => s.ai);
  const change = useBeat(scene.id);
  const [busy, setBusy] = useState(false);
  const [wish, setWish] = useState('');
  const run = async (close: () => void) => {
    close();
    setBusy(true);
    try {
      const job = await startJob(`/projects/${slug}/ai/scene`, {narration: scene.narration, instruction: wish});
      const r = await waitForJob(job.id);
      change((s) => {
        s.layout = r.layout;
        s.template = r.template;
        s.props = r.props;
        if (r.narration) s.narration = r.narration;
      });
      toast(`AI chose “${templateById(r.template).name}”, ${LAYOUTS.find((l) => l.id === r.layout)?.name}. Ctrl+Z undoes it.`, 'success');
    } catch (e) {
      if ((e as Error).message !== 'Canceled') toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  if (!ai?.active) return <button className="btn icon small" title="Set up the AI helper in Settings" onClick={() => navigate('#/settings')}><Sparkles size={15} /></button>;
  return (
    <Menu trigger={(open) => <button className="btn icon small" title="AI: choose layout and graphic for this beat" disabled={busy} onClick={open}>
      {busy ? <Spinner size={14} /> : <Sparkles size={15} color="#c3b4ff" />}</button>}>
      {(close) => (
        <div style={{padding: 8, width: 300}}>
          <div style={{fontWeight: 800, marginBottom: 6}}>AI: redo this beat</div>
          <p className="help" style={{marginTop: 0}}>Reads what is said in this beat and picks a layout and graphic, with reveal points.</p>
          <input className="input" placeholder="Optional wish, e.g. “show the 3 tools as cards”" value={wish} onChange={(e) => setWish(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void run(close)} />
          <button className="btn primary" style={{width: '100%', marginTop: 8}} onClick={() => void run(close)}><Wand2 size={15} /> Suggest</button>
        </div>
      )}
    </Menu>
  );
};

export const TalkingBeatInspector = ({slug, scene, index}: {slug: string; scene: ProjectScene; index: number}) => {
  const {project, timings, starts, playFrom, seek} = useCtx();
  const {update, select} = useEditor();
  const change = useBeat(scene.id);
  const [picking, setPicking] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const tpl = templateById(scene.template);
  const props = normalizeProps(scene.template, scene.props);
  const timing = timings[scene.id];
  const steps = stepFrames(timing, tpl.steps(props));
  const names = tpl.stepNames(props);
  const markers = countMarkers(scene.narration);
  const words = wordsOf(scene.narration);
  const marked = markedWords(scene.narration);
  const layout: Layout = scene.layout ?? 'right';
  const cam = scene.camera ?? {zoom: 1, x: 0.5, y: 0.4, push: false, auto: true};
  const autoFrame = !scene.camera || Boolean(scene.camera.auto);
  // Moving a framing slider switches this beat to manual framing.
  const setCam = (patch: Partial<typeof cam>) => change((s) => void (s.camera = {...cam, auto: false, ...patch}), `cam-${scene.id}`);
  const clip = scene.clip ?? {start: 0, end: 0};
  const duration = project.source?.duration ?? 0;
  const next = project.scenes[index + 1];
  const hidden = layout === 'full' && !FITS_FULL.has(scene.template);

  const switchTemplate = (id: string) => {
    setPicking(false);
    const nextTpl = templateById(id);
    change((s) => {
      s.template = id;
      s.props = normalizeProps(id, {...nextTpl.defaults, ...Object.fromEntries(Object.entries(s.props).filter(([k]) => k in nextTpl.defaults))});
    });
  };

  /** Split this beat before word i: the second half keeps the layout and starts with no graphic. */
  const splitAt = (i: number) => {
    setSplitting(false);
    const spoken = wordsInClip(project.source, scene.clip);
    const j = words.length === spoken.length ? i : Math.floor((i * spoken.length) / Math.max(1, words.length));
    const at = (spoken[j]?.start ?? clip.start) - 0.05;
    if (i === 0 || at <= clip.start + 0.3 || at >= clip.end - 0.3) return toast('Pick a word further from the start or end of the beat', 'error');
    const [first, second] = splitText(scene.narration, i);
    const id = newSceneId();
    update((p) => {
      const k = p.scenes.findIndex((s) => s.id === scene.id);
      const a = p.scenes[k];
      const b: ProjectScene = {...structuredClone(a), id, narration: second.replace(/^\|\s*/, ''), template: 'tv-none', props: {},
        clip: {start: round(at), end: a.clip!.end}, approved: false};
      delete b.chapter;
      a.narration = first;
      a.clip = {start: a.clip!.start, end: round(at)};
      p.scenes.splice(k + 1, 0, b);
      return p;
    });
    select(id);
    toast('Beat split. Pick a layout and graphic for the new beat.', 'success');
  };

  const mergeNext = () => {
    if (!next) return;
    update((p) => {
      const k = p.scenes.findIndex((s) => s.id === scene.id);
      const a = p.scenes[k];
      const b = p.scenes[k + 1];
      a.narration = `${a.narration} ${b.narration.replace(/\|/g, '')}`.replace(/\s+/g, ' ').trim();
      a.clip = {start: a.clip!.start, end: Math.max(a.clip!.end, b.clip!.end)};
      p.scenes.splice(k + 1, 1);
      return p;
    });
  };

  const setClip = (start: number, end: number) =>
    change((s) => void (s.clip = {start: round(Math.max(0, Math.min(start, end - 0.3))), end: round(Math.min(duration || end, Math.max(end, start + 0.3)))}), `clip-${scene.id}`);

  return (
    <div className="insp">
      <div className="insp-head">
        <div className="ic"><Icon name={tpl.icon} size={20} /></div>
        <div className="grow" style={{minWidth: 0}}>
          <div className="t">Beat {index + 1}</div>
          <div className="s">{formatSeconds(clip.start)}–{formatSeconds(clip.end)} of your video · plays {formatTime(timing.durationInFrames)}</div>
        </div>
        <AiBeat slug={slug} scene={scene} />
        <Menu trigger={(open) => <button className="btn icon small" onClick={open}><MoreHorizontal size={15} /></button>}>
          {(close) => (
            <>
              <button onClick={() => { close(); playFrom(starts[scene.id], starts[scene.id] + timing.durationInFrames - 1); }}><Play size={15} /> Play this beat</button>
              <button onClick={() => { close(); setSplitting(true); }}><Scissors size={15} /> Split at a word…</button>
              <button disabled={!next} onClick={() => { close(); mergeNext(); }}><Combine size={15} /> Merge with next beat</button>
              <hr />
              <button className="danger" onClick={() => {
                close();
                if (!confirmAction('Cut this beat out of the video? Its part of the recording is removed. You can undo with Ctrl+Z.')) return;
                update((p) => ({...p, scenes: p.scenes.filter((s) => s.id !== scene.id)}));
                select(project.scenes[index + 1]?.id ?? project.scenes[index - 1]?.id ?? null);
              }}><Trash2 size={15} /> Cut this beat out</button>
            </>
          )}
        </Menu>
      </div>

      <div className="group">
        <div className="gh"><Icon name="LayoutDashboard" size={15} /> Layout</div>
        <div className="layout-grid">
          {LAYOUTS.map((l) => (
            <button key={l.id} type="button" className={`layout-btn${layout === l.id ? ' on' : ''}`} title={l.help} onClick={() => change((s) => void (s.layout = l.id))}>
              <Icon name={l.icon} size={18} /><span>{l.name}</span>
            </button>
          ))}
        </div>
        <div className="help">{LAYOUTS.find((l) => l.id === layout)?.help}</div>
        {hidden ? <div className="help" style={{color: 'var(--warn)'}}>“{tpl.name}” needs room: pick another layout to show it, or use Headline, Big number, Keywords or Quote.</div> : null}
      </div>

      <div className="group">
        <div className="gh"><Icon name="Mic" size={15} /> What they say</div>
        <textarea className="textarea" rows={4} value={scene.narration}
          onChange={(e) => change((s) => void (s.narration = e.target.value), `narr-${scene.id}`)} />
        <div className="help">Fix misheard words here: captions use this text. Keep the same number of words so timing stays exact.</div>
        {words.length ? (
          <>
            <div className="help" style={{marginTop: 10}}>
              {splitting ? <b style={{color: 'var(--warn)'}}>Click the word where the new beat should start. </b>
                : <><b>Reveal points</b> ({markers} of {steps.length}): click the word where the next item of the graphic appears. </>}
              {splitting ? <button className="btn small ghost" onClick={() => setSplitting(false)}>Cancel</button> : null}
            </div>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6}}>
              {words.map((w, i) => (
                <button key={i} type="button" onClick={() => (splitting ? splitAt(i) : change((s) => void (s.narration = toggleMarker(s.narration, i))))}
                  style={{border: `1px solid ${!splitting && marked.has(i) ? 'var(--warn)' : 'var(--line)'}`, background: !splitting && marked.has(i) ? 'rgba(255,200,87,.12)' : 'var(--panel)',
                    borderRadius: 7, padding: '2px 6px', fontSize: 12.5, cursor: splitting ? 'col-resize' : 'pointer', color: marked.has(i) ? 'var(--text)' : 'var(--muted)'}}>
                  {splitting ? '✂ ' : marked.has(i) ? '⚑ ' : ''}{w.text}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <div className="group">
        <div className="gh"><Icon name="LayoutTemplate" size={15} /> Graphic</div>
        <div className="row" style={{marginBottom: 10}}>
          <div className="grow"><b>{tpl.name}</b><div className="help" style={{margin: 0}}>{tpl.description}</div></div>
          <button className="btn small" onClick={() => setPicking(true)}>Change</button>
        </div>
        {steps.length ? (
          <div className="steps-list" style={{marginBottom: 10}}>
            {steps.map((f, i) => (
              <div key={i} className="st" style={{cursor: 'pointer'}} onClick={() => seek(starts[scene.id] + f)}>
                <span className="k">{i + 1}</span>
                <span className="grow">{names[i] ?? `Step ${i + 1}`}</span>
                <span className="mono faint">{(f / 30).toFixed(1)}s</span>
                <span className={`pill ${i < markers ? 'accent' : ''}`}>{i < markers ? 'marked' : 'auto'}</span>
              </div>
            ))}
          </div>
        ) : null}
        {tpl.fields.map((field) => (
          field.type === 'toggle' ? (
            <div key={field.key} className="field">
              <FieldInput field={field} value={props[field.key]} onChange={(v) => change((s) => void (s.props = {...s.props, [field.key]: v}))} />
            </div>
          ) : (
            <Field key={field.key} label={field.label} help={field.help}>
              <FieldInput field={field} value={scene.props[field.key] ?? props[field.key]}
                onChange={(v) => change((s) => void (s.props = {...s.props, [field.key]: v}), `prop-${scene.id}-${field.key}`)} />
            </Field>
          )
        ))}
      </div>

      <div className="group">
        <div className="gh"><Icon name="Camera" size={15} /> Speaker framing</div>
        <Toggle on={autoFrame} onChange={(v) => change((s) => void (s.camera = {...cam, auto: v}))}
          label={project.source?.faces?.length ? 'Auto-frame the face (centred and sized for this layout)' : 'Auto-frame the face (rebuild the video to find faces)'} />
        <Field label={`Zoom: ${autoFrame ? 'auto' : `${cam.zoom.toFixed(2)}×`}`} help="Punch in on the speaker's face.">
          <input type="range" min={1} max={2.2} step={0.05} value={cam.zoom} onChange={(e) => setCam({zoom: Number(e.target.value)})} />
        </Field>
        <Field label="Keep in view (left ↔ right)">
          <input type="range" min={0} max={1} step={0.01} value={cam.x} onChange={(e) => setCam({x: Number(e.target.value)})} />
        </Field>
        <Field label="Keep in view (top ↔ bottom)">
          <input type="range" min={0} max={1} step={0.01} value={cam.y} onChange={(e) => setCam({y: Number(e.target.value)})} />
        </Field>
        <Toggle on={cam.push} onChange={(v) => change((s) => void (s.camera = {...cam, push: v}))} label="Slow push-in during this beat" />
      </div>

      <div className="group">
        <div className="gh"><Icon name="Timer" size={15} /> Timing</div>
        <div className="row" style={{gap: 12, flexWrap: 'wrap'}}>
          <Field label={`Starts at ${clip.start.toFixed(2)} s`}>
            <div className="row" style={{gap: 4}}>
              <button className="btn small" onClick={() => setClip(clip.start - 0.25, clip.end)}>−0.25</button>
              <button className="btn small" onClick={() => setClip(clip.start + 0.25, clip.end)}>+0.25</button>
            </div>
          </Field>
          <Field label={`Ends at ${clip.end.toFixed(2)} s`}>
            <div className="row" style={{gap: 4}}>
              <button className="btn small" onClick={() => setClip(clip.start, clip.end - 0.25)}>−0.25</button>
              <button className="btn small" onClick={() => setClip(clip.start, clip.end + 0.25)}>+0.25</button>
            </div>
          </Field>
          <Field label={`Hold after the speech: ${(scene.hold ?? 0).toFixed(1)} s`}>
            <div className="row" style={{gap: 4}}>
              <button className="btn small" onClick={() => change((s) => void (s.hold = Math.max(0, (s.hold ?? 0) - 0.5)))}>−0.5</button>
              <button className="btn small" onClick={() => change((s) => void (s.hold = Math.min(10, (s.hold ?? 0) + 0.5)))}>+0.5</button>
            </div>
          </Field>
        </div>
        <div className="help">Trimming a beat removes that part of the recording. Long pauses are cut automatically when that is on in Video settings. Hold keeps the beat on screen after the speech (the last frame stays), e.g. for an end screen.</div>
        <Field label="Chapter name" help="Shown in the YouTube chapters list when set.">
          <input className="input" value={scene.chapter ?? ''} placeholder={index === 0 ? 'Intro' : 'Optional'} onChange={(e) => change((s) => void (s.chapter = e.target.value), `chap-${scene.id}`)} />
        </Field>
      </div>
      {picking ? <TemplatePicker title="Choose a graphic" current={scene.template} onPick={switchTemplate} onClose={() => setPicking(false)} kind="talking" /> : null}
    </div>
  );
};

export const TalkingVideoSettings = ({slug, versions}: {slug: string; versions: React.ReactNode}) => {
  const {project} = useCtx();
  const update = useEditor((s) => s.update);
  const ai = useApp((s) => s.ai);
  const [images, setImages] = useState<LibraryFile[]>([]);
  const [music, setMusic] = useState<LibraryFile[]>([]);
  const [planning, setPlanning] = useState(false);
  useEffect(() => void api.get<{images: LibraryFile[]; music: LibraryFile[]}>('/library').then((l) => {
    setImages(l.images);
    setMusic(l.music);
  }), []);
  const style: TalkStyle = {...DEFAULT_STYLE, ...project.style};
  const set = (fn: (st: TalkStyle, p: Project) => void, group?: string) => update((p) => {
    p.style = {...DEFAULT_STYLE, ...p.style};
    fn(p.style, p);
    return p;
  }, group);

  const replan = async (retranscribe = false) => {
    if (!confirmAction(retranscribe ? 'Transcribe the video again and re-plan every beat? The current version is saved in Versions first.'
      : 'Let the AI re-plan every beat from the transcript? The current version is saved in Versions first.')) return;
    setPlanning(true);
    try {
      const job = retranscribe
        ? await startJob(`/projects/${slug}/talking/build`, {retranscribe: true, useAi: Boolean(ai?.active)})
        : await startJob(`/projects/${slug}/talking/plan`, {});
      await waitForJob(job.id);
      const fresh = await api.get<{project: Project}>(`/projects/${slug}`);
      useEditor.setState({project: fresh.project, past: [], future: []});
      toast('Beats re-planned', 'success');
    } catch (e) {
      if ((e as Error).message !== 'Canceled') toast((e as Error).message, 'error');
    } finally {
      setPlanning(false);
    }
  };

  return (
    <div className="insp">
      <div className="group">
        <div className="gh"><Icon name="Palette" size={15} /> Look</div>
        <Field label="Design style" help="Colors, card style and a slowly moving background.">
          <div className="preset-grid">
            {PRESETS.map((d) => (
              <button key={d.id} type="button" className={`preset-btn${(style.preset ?? 'clean') === d.id ? ' on' : ''}`} title={d.help}
                onClick={() => set((st) => {
                  st.preset = d.id;
                  st.look = ['midnight', 'neon', 'blueprint'].includes(d.id) ? 'dark' : 'light';
                  st.accent = d.accent;
                })}>
                <span className="sw">{d.swatch.map((c) => <i key={c} style={{background: c}} />)}</span>
                <span>{d.name}</span>
              </button>
            ))}
          </div>
        </Field>
        <Toggle on={style.varyBackground !== false} onChange={(v) => set((st) => void (st.varyBackground = v))} label="Change background colors from beat to beat" />
        <Field label="Brand color">
          <div className="row" style={{gap: 6, flexWrap: 'wrap'}}>
            {ACCENT_COLORS.map((c) => (
              <button key={c} type="button" title={c} onClick={() => set((st) => void (st.accent = c))}
                style={{width: 26, height: 26, borderRadius: 13, background: c, cursor: 'pointer', border: style.accent === c ? '3px solid var(--text)' : '2px solid var(--line)'}} />
            ))}
            <input type="color" value={style.accent} title="Any color" onChange={(e) => set((st) => void (st.accent = e.target.value), 'accent')}
              style={{width: 34, height: 28, border: 'none', background: 'none', cursor: 'pointer'}} />
          </div>
        </Field>
        <Field label="Top label" help="Use “/” to color the second part, e.g. AGENTIC CODING / INTRO. Empty hides it.">
          <input className="input" value={style.tag} onChange={(e) => set((st) => void (st.tag = e.target.value), 'tag')} placeholder="Series / Episode" />
        </Field>
        <Field label="Logo" help="Add images in the Library.">
          <div className="row">
            <select className="select" value={style.logo ?? ''} onChange={(e) => set((st) => void (st.logo = e.target.value || null))}>
              <option value="">No logo</option>
              {images.map((m) => <option key={m.path} value={m.path}>{m.name}</option>)}
            </select>
            <select className="select" style={{width: 150}} value={style.logoCorner} disabled={!style.logo} onChange={(e) => set((st) => void (st.logoCorner = e.target.value as TalkStyle['logoCorner']))}>
              <option value="bottom-right">Bottom right</option><option value="top-right">Top right</option><option value="top-left">Top left</option>
            </select>
          </div>
        </Field>
      </div>

      <div className="group">
        <div className="gh"><Icon name="Captions" size={15} /> Captions</div>
        <Toggle on={style.captions.on} onChange={(v) => set((st) => void (st.captions = {...st.captions, on: v}))} label="Show captions" />
        {style.captions.on ? (
          <>
            <Field label="Style">
              <Segmented value={style.captions.style} onChange={(v) => set((st) => void (st.captions = {...st.captions, style: v}))}
                options={[{value: 'highlight', label: 'Word highlight'}, {value: 'box', label: 'Box'}, {value: 'outline', label: 'Outline'}]} />
            </Field>
            <Field label="Position">
              <Segmented value={style.captions.position} onChange={(v) => set((st) => void (st.captions = {...st.captions, position: v}))}
                options={[{value: 'bottom', label: 'Bottom'}, {value: 'top', label: 'Top'}]} />
            </Field>
            <Field label={`Size: ${style.captions.size}px`}>
              <input type="range" min={30} max={72} step={2} value={style.captions.size} onChange={(e) => set((st) => void (st.captions = {...st.captions, size: Number(e.target.value)}), 'cap-size')} />
            </Field>
          </>
        ) : null}
      </div>

      <div className="group">
        <div className="gh"><Icon name="SquareUser" size={15} /> Speaker frame and motion</div>
        <Field label={`Corner roundness: ${style.frame.radius}px`}>
          <input type="range" min={0} max={80} step={2} value={style.frame.radius} onChange={(e) => set((st) => void (st.frame = {...st.frame, radius: Number(e.target.value)}), 'radius')} />
        </Field>
        <Field label={`Border: ${style.frame.border}px`}>
          <input type="range" min={0} max={16} step={1} value={style.frame.border} onChange={(e) => set((st) => void (st.frame = {...st.frame, border: Number(e.target.value)}), 'border')} />
        </Field>
        <Toggle on={style.frame.shadow} onChange={(v) => set((st) => void (st.frame = {...st.frame, shadow: v}))} label="Soft shadow" />
        <Field label={`Layout change speed: ${style.transition.toFixed(1)} s`}>
          <input type="range" min={0} max={1.5} step={0.1} value={style.transition} onChange={(e) => set((st) => void (st.transition = Number(e.target.value)), 'transition')} />
        </Field>
        <Toggle on={style.breathe} onChange={(v) => set((st) => void (st.breathe = v))} label="Slow zoom on full-screen beats" />
      </div>

      <div className="group">
        <div className="gh"><Icon name="Clapperboard" size={15} /> Editing</div>
        <div className="field col">
          <Toggle on={style.cleanVoice} onChange={(v) => set((st) => void (st.cleanVoice = v))} label="Clean up the voice (less noise, even volume, YouTube loudness)" />
          <Toggle on={style.jumpZooms} onChange={(v) => set((st) => void (st.jumpZooms = v))} label="Jump-zoom cuts between sentences (full-screen beats)" />
          <Toggle on={style.keywordPops} onChange={(v) => set((st) => void (st.keywordPops = v))} label="Pop up key terms as they are said (beats without a graphic)" />
          <Toggle on={project.sfx} onChange={(v) => set((_st, p) => void (p.sfx = v))} label="Sound effects on graphics and layout changes" />
          <Toggle on={style.progressBar} onChange={(v) => set((st) => void (st.progressBar = v))} label="Progress bar along the top" />
        </div>
        <Field label="Background music" help="Dips automatically while the speaker talks. Add your own tracks in the Library.">
          <select className="select" value={project.music.track ?? ''} onChange={(e) => set((_st, p) => void (p.music.track = e.target.value || null))}>
            <option value="">No music</option>
            {music.map((m) => <option key={m.path} value={m.path}>{m.name}{m.builtin ? ' (built-in)' : ''}</option>)}
          </select>
        </Field>
        {project.music.track ? (
          <Field label={`Music volume: ${Math.round(project.music.volume * 100)}%`}>
            <input type="range" min={0.02} max={0.3} step={0.01} value={project.music.volume} onChange={(e) => set((_st, p) => void (p.music.volume = Number(e.target.value)), 'music-vol')} />
          </Field>
        ) : null}
      </div>

      <div className="group">
        <div className="gh"><Icon name="Scissors" size={15} /> Cuts</div>
        <Field label={style.cutPauses ? `Cut pauses longer than ${style.cutPauses.toFixed(1)} s` : 'Keep every pause'}
          help="Removes silences inside the recording; the speaker's words are never cut.">
          <input type="range" min={0} max={2} step={0.1} value={style.cutPauses} onChange={(e) => set((st) => void (st.cutPauses = Number(e.target.value)), 'cut')} />
        </Field>
      </div>

      <div className="group">
        <div className="gh"><Sparkles size={15} /> AI planning</div>
        <Field label="Context for the AI" help="Topic, audience, words to highlight, things to avoid. Used when you re-plan.">
          <textarea className="textarea" rows={3} value={project.context ?? ''} onChange={(e) => set((_st, p) => void (p.context = e.target.value), 'context')} />
        </Field>
        <div className="row" style={{gap: 8, flexWrap: 'wrap'}}>
          <button className="btn small" disabled={planning || !ai?.active} onClick={() => void replan(false)}>
            {planning ? <Spinner size={13} /> : <Wand2 size={14} />} Re-plan all beats with AI
          </button>
          <button className="btn small ghost" disabled={planning} onClick={() => void replan(true)}><RefreshCw size={14} /> Transcribe again</button>
        </div>
        <div className="help">Speech: {languageName(project.language)} · {project.source ? `${project.source.words.length} words, ${formatSeconds(project.source.duration)}` : 'not transcribed yet'}</div>
      </div>
      {versions}
    </div>
  );
};
