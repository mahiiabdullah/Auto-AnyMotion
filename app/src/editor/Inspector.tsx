import {useEffect, useState} from 'react';
import {ArrowDown, ArrowUp, Copy, FolderOpen, History, Mic, MoreHorizontal, Play, RotateCcw, Save, Sparkles, Trash2, Wand2} from 'lucide-react';
import {LANGUAGES, newSceneId} from '../../../src/project/catalog';
import {countMarkers, formatTime, stepFrames} from '../../../src/project/timing';
import type {HostMood, HostSide, Project, ProjectScene} from '../../../src/project/types';
import {normalizeProps, templateById} from '../../../src/templates/specs';
import {api, type LibraryFile} from '../api';
import {navigate} from '../App';
import {isStale, markedWords, toggleMarker, wordsOf} from '../narration';
import {VoicePicker} from '../pages/VoicePicker';
import {startJob, toast, useApp, useEditor, waitForJob} from '../state';
import {Field, Icon, Menu, Segmented, Spinner, ThemePicker, Toggle, confirmAction, playSound} from '../ui';
import {useCtx} from './context';
import {FieldInput} from './Fields';
import {TemplatePicker} from './TemplatePicker';
import {TalkingBeatInspector, TalkingVideoSettings} from './TalkingInspector';
import {SpeakerField, StoryPanels} from './StoryInspector';

const MOODS: {value: HostMood; label: string}[] = [
  {value: 'auto', label: 'Auto'}, {value: 'idle', label: 'Calm'}, {value: 'happy', label: 'Happy'},
  {value: 'point', label: 'Point'}, {value: 'think', label: 'Think'}, {value: 'wow', label: 'Wow'},
];

const useScene = (id: string | null) => {
  const update = useEditor((s) => s.update);
  const change = (fn: (s: ProjectScene) => void, group?: string) =>
    update((p) => {
      const scene = p.scenes.find((s) => s.id === id);
      if (scene) fn(scene);
      return p;
    }, group);
  return change;
};

const AiButton = ({slug, scene}: {slug: string; scene: ProjectScene}) => {
  const ai = useApp((s) => s.ai);
  const change = useScene(scene.id);
  const [busy, setBusy] = useState(false);
  const [instruction, setInstruction] = useState('');
  const run = async (close: () => void) => {
    close();
    setBusy(true);
    try {
      const job = await startJob(`/projects/${slug}/ai/scene`, {narration: scene.narration, instruction});
      const result = await waitForJob(job.id);
      change((s) => {
        s.template = result.template;
        s.props = result.props;
        s.narration = result.narration;
        if (typeof result.speaker === 'string') {
          if (result.speaker) s.speaker = result.speaker;
          else delete s.speaker;
        }
      });
      toast(`AI chose “${templateById(result.template).name}”. Undo with Ctrl+Z if you prefer the old one.`, 'success');
      if (result.note) toast(result.note);
    } catch (e) {
      if ((e as Error).message !== 'Canceled') toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  if (!ai?.active) {
    return <button className="btn icon small" title="Set up the AI helper in Settings" onClick={() => navigate('#/settings')}><Sparkles size={15} /></button>;
  }
  return (
    <Menu trigger={(open) => <button className="btn icon small" title="AI: choose visuals for this scene" disabled={busy} onClick={open}>
      {busy ? <Spinner size={14} /> : <Sparkles size={15} color="#c3b4ff" />}</button>}>
      {(close) => (
        <div style={{padding: 8, width: 300}}>
          <div style={{fontWeight: 800, marginBottom: 6}}>AI: choose visuals</div>
          <p className="help" style={{marginTop: 0}}>Reads this scene's narration and picks a template, fills it in and places reveal points.</p>
          <input className="input" placeholder="Optional wish, e.g. “use a matrix”" value={instruction} onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void run(close)} />
          <button className="btn primary" style={{width: '100%', marginTop: 8}} onClick={() => void run(close)}><Wand2 size={15} /> Suggest visuals</button>
        </div>
      )}
    </Menu>
  );
};

const SceneInspector = ({slug, scene, index}: {slug: string; scene: ProjectScene; index: number}) => {
  const {project, timings, starts, playFrom, seek} = useCtx();
  const {built, update, select} = useEditor();
  const jobs = useApp((s) => s.jobs);
  const change = useScene(scene.id);
  const [picking, setPicking] = useState(false);
  const tpl = templateById(scene.template);
  const props = normalizeProps(scene.template, scene.props);
  const timing = timings[scene.id];
  const stepCount = tpl.steps(props);
  const steps = stepFrames(timing, stepCount);
  const names = tpl.stepNames(props);
  const markers = countMarkers(scene.narration);
  const stale = isStale(scene, project, built);
  const voicing = Object.values(jobs).some((j) => j.slug === slug && j.type === 'voice' && (j.status === 'running' || j.status === 'queued'));
  const words = wordsOf(scene.narration);
  const marked = markedWords(scene.narration);
  const custom = scene.template === 'custom';

  const switchTemplate = (id: string) => {
    setPicking(false);
    const next = templateById(id);
    change((s) => {
      s.template = id;
      s.props = normalizeProps(id, {...next.defaults, ...Object.fromEntries(Object.entries(s.props).filter(([k]) => k in next.defaults))});
    });
  };

  return (
    <div className="insp">
      <div className="insp-head">
        <div className="ic"><Icon name={tpl.icon} size={20} /></div>
        <div className="grow" style={{minWidth: 0}}>
          <div className="t">Scene {index + 1}</div>
          <div className="s">{tpl.name} · {formatTime(timing.durationInFrames)}</div>
        </div>
        {!custom ? <button className="btn small" onClick={() => setPicking(true)}>Change</button> : null}
        {!custom ? <AiButton slug={slug} scene={scene} /> : null}
        <Menu trigger={(open) => <button className="btn icon small" onClick={open}><MoreHorizontal size={15} /></button>}>
          {(close) => (
            <>
              <button onClick={() => { close(); playFrom(starts[scene.id], starts[scene.id] + timing.durationInFrames - 1); }}><Play size={15} /> Play this scene</button>
              <button disabled={index === 0} onClick={() => { close(); update((p) => { const s = p.scenes.splice(index, 1)[0]; p.scenes.splice(index - 1, 0, s); return p; }); }}><ArrowUp size={15} /> Move up</button>
              <button disabled={index === project.scenes.length - 1} onClick={() => { close(); update((p) => { const s = p.scenes.splice(index, 1)[0]; p.scenes.splice(index + 1, 0, s); return p; }); }}><ArrowDown size={15} /> Move down</button>
              <button onClick={() => {
                close();
                const id = newSceneId();
                update((p) => { p.scenes.splice(index + 1, 0, {...structuredClone(scene), id, approved: false}); return p; });
                select(id);
              }}><Copy size={15} /> Duplicate</button>
              <hr />
              <button className="danger" onClick={() => {
                close();
                if (!confirmAction('Delete this scene? You can undo with Ctrl+Z.')) return;
                update((p) => ({...p, scenes: p.scenes.filter((s) => s.id !== scene.id)}));
                select(project.scenes[index + 1]?.id ?? project.scenes[index - 1]?.id ?? null);
              }}><Trash2 size={15} /> Delete scene</button>
            </>
          )}
        </Menu>
      </div>

      <div className="group">
        <div className="gh"><Mic size={15} /> Narration</div>
        <textarea className="textarea" rows={5} value={scene.narration} placeholder="What the narrator says in this scene…"
          onChange={(e) => change((s) => void (s.narration = e.target.value), `narr-${scene.id}`)} />
        {project.kind === 'story' ? (
          <SpeakerField value={scene.speaker ?? ''} onChange={(v) => change((s) => { if (v) s.speaker = v; else delete s.speaker; })} />
        ) : null}
        <div className="status-line">
          {stale ? (
            voicing ? <span className="pill warn"><Spinner size={11} /> Making the voice…</span>
              : <><span className="pill warn">Voice not made yet</span>
                <button className="btn small" onClick={() => void startJob(`/projects/${slug}/voice`, {sceneIds: [scene.id]})}><Mic size={13} /> Voice now</button></>
          ) : <span className="pill good">Voice ready</span>}
          <button className="btn small ghost" onClick={() => playFrom(starts[scene.id], starts[scene.id] + timing.durationInFrames - 1)}><Play size={13} /> Play</button>
        </div>
        {!custom && words.length ? (
          <>
            <div className="help" style={{marginTop: 12}}>
              <b>Reveal points</b> ({markers} of {stepCount}): click the word where the next thing should appear. Typing <span className="kbd">|</span> works too.
            </div>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6}}>
              {words.map((w, i) => (
                <button key={i} type="button" onClick={() => change((s) => void (s.narration = toggleMarker(s.narration, i)))}
                  style={{border: `1px solid ${marked.has(i) ? 'var(--warn)' : 'var(--line)'}`, background: marked.has(i) ? 'rgba(255,200,87,.12)' : 'var(--panel)',
                    borderRadius: 7, padding: '2px 6px', fontSize: 12.5, cursor: 'pointer', color: marked.has(i) ? 'var(--text)' : 'var(--muted)'}}>
                  {marked.has(i) ? '⚑ ' : ''}{w.text}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      {custom ? (
        <div className="group">
          <div className="gh"><Icon name="FileCode" size={15} /> Hand-coded scene</div>
          <p className="muted" style={{marginTop: 0}}>This scene's visuals are written in code. You can change its narration, timing and video settings here.</p>
          <button className="btn small" onClick={() => void api.post(`/projects/${slug}/open`, {what: 'code'})}><FolderOpen size={14} /> Open code folder</button>
        </div>
      ) : (
        <>
          {steps.length ? (
            <div className="group">
              <div className="gh"><Icon name="ListOrdered" size={15} /> Reveal steps</div>
              <div className="steps-list">
                {steps.map((f, i) => (
                  <div key={i} className="st" style={{cursor: 'pointer'}} onClick={() => seek(starts[scene.id] + f)}>
                    <span className="k">{i + 1}</span>
                    <span className="grow">{names[i] ?? `Step ${i + 1}`}</span>
                    <span className="mono faint">{(f / 30).toFixed(1)}s</span>
                    <span className={`pill ${i < markers ? 'accent' : ''}`}>{i < markers ? 'marked' : 'auto'}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="group">
            <div className="gh"><Icon name="LayoutTemplate" size={15} /> Content</div>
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
          {project.kind === 'story' ? null : <div className="group">
            <div className="gh"><Icon name="PersonStanding" size={15} /> Host</div>
            <Field label="Position">
              <Segmented<HostSide> value={scene.host.side} onChange={(v) => change((s) => void (s.host.side = v))}
                options={[{value: 'auto', label: 'Auto'}, {value: 'left', label: 'Left'}, {value: 'right', label: 'Right'}, {value: 'hidden', label: 'Hidden'}]} />
            </Field>
            <Field label="Expression" help="Auto points at each reveal and waves at the start and end.">
              <Segmented<HostMood> value={scene.host.mood} onChange={(v) => change((s) => void (s.host.mood = v))} options={MOODS} />
            </Field>
          </div>}
        </>
      )}

      <div className="group">
        <div className="gh"><Icon name="SlidersHorizontal" size={15} /> Scene options</div>
        <Field label={`Pause after speaking: ${scene.tail.toFixed(1)} s`}>
          <input type="range" min={0} max={3} step={0.1} value={scene.tail} onChange={(e) => change((s) => void (s.tail = Number(e.target.value)), `tail-${scene.id}`)} />
        </Field>
        <Field label="Chapter name" help="Shown in the YouTube chapters list when set.">
          <input className="input" value={scene.chapter ?? ''} placeholder={index === 0 ? 'Intro' : 'Optional'} onChange={(e) => change((s) => void (s.chapter = e.target.value), `chap-${scene.id}`)} />
        </Field>
      </div>
      {picking ? <TemplatePicker title="Change the scene type" current={scene.template} onPick={switchTemplate} onClose={() => setPicking(false)} kind={project.kind} /> : null}
    </div>
  );
};

const VersionHistory = ({slug}: {slug: string}) => {
  const [items, setItems] = useState<{id: string; savedAt: string; label: string; scenes: number}[] | null>(null);
  const [label, setLabel] = useState('');
  const load = () => void api.get<typeof items>(`/projects/${slug}/history`).then(setItems);
  useEffect(load, [slug]);
  const restore = async (id: string) => {
    if (!confirmAction('Restore this version? Your current version is saved first, so nothing is lost.')) return;
    const {project} = await api.post<{project: Project}>(`/projects/${slug}/history/${id}/restore`);
    useEditor.setState({project, past: [], future: []});
    toast('Version restored', 'success');
    load();
  };
  return (
    <div>
      <div className="row">
        <input className="input" placeholder="Version name (optional)" value={label} onChange={(e) => setLabel(e.target.value)} />
        <button className="btn small" onClick={async () => {
          await api.post(`/projects/${slug}/history`, {label});
          setLabel('');
          toast('Version saved', 'success');
          load();
        }}><Save size={14} /> Save version</button>
      </div>
      <div style={{marginTop: 10, maxHeight: 240, overflow: 'auto'}}>
        {items?.length ? items.map((v) => (
          <div key={v.id} className="file">
            <History size={14} />
            <span className="nm">{v.label}<span className="faint"> · {new Date(v.savedAt).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'})}</span></span>
            <button className="btn ghost small" onClick={() => void restore(v.id)}><RotateCcw size={13} /> Restore</button>
          </div>
        )) : <div className="help">Versions are also saved automatically every few minutes while you work.</div>}
      </div>
    </div>
  );
};

const VideoSettings = ({slug}: {slug: string}) => {
  const {project} = useCtx();
  const {update, autoVoice, setAutoVoice} = useEditor();
  const [music, setMusic] = useState<LibraryFile[]>([]);
  useEffect(() => void api.get<{music: LibraryFile[]}>('/library').then((l) => setMusic(l.music)), []);
  const set = (fn: (p: Project) => void, group?: string) => update((p) => {
    fn(p);
    return p;
  }, group);
  return (
    <div className="insp">
      <Field label="Language" help="Narration language. Pick a matching voice below; AI writes new scenes in this language.">
        <Segmented value={project.language ?? 'en'} onChange={(v) => set((p) => void (p.language = v))}
          options={LANGUAGES.map((l) => ({value: l.id, label: l.id === 'en' ? l.name : l.native}))} />
      </Field>
      <Field label="Narrator voice" help={project.kind === 'story' ? 'Reads every scene without a speaker. Characters use their own voices (see Cast).' : 'Changing the voice re-voices every scene.'}>
        <VoicePicker value={project.voice} speed={project.speed} language={project.language ?? 'en'} onChange={(v) => set((p) => void (p.voice = v))} />
      </Field>
      <Field label={`Speaking speed: ${project.speed.toFixed(2)}×`}>
        <input type="range" min={0.7} max={1.3} step={0.05} value={project.speed} onChange={(e) => set((p) => void (p.speed = Number(e.target.value)), 'speed')} />
      </Field>
      {project.kind === 'story' ? null : <>
        <Field label="Host">
          <Segmented value={project.character} onChange={(v) => set((p) => void (p.character = v))}
            options={[{value: 'human', label: 'Cartoon person'}, {value: 'robot', label: 'Robot'}]} />
        </Field>
        <Field label="Look"><ThemePicker value={project.theme} onChange={(v) => set((p) => void (p.theme = v))} /></Field>
      </>}
      <div className="field col">
        <Toggle on={project.captions} onChange={(v) => set((p) => void (p.captions = v))} label="Captions" />
        <Toggle on={project.sfx} onChange={(v) => set((p) => void (p.sfx = v))} label="Sound effects" />
        <Toggle on={autoVoice} onChange={setAutoVoice} label="Voice changed scenes automatically" />
      </div>
      <Field label="Background music" help="Music gets quieter while the narrator speaks. Add your own in the Library.">
        <div className="row">
          <select className="select" value={project.music.track ?? ''} onChange={(e) => set((p) => void (p.music.track = e.target.value || null))}>
            <option value="">No music</option>
            {music.map((m) => <option key={m.path} value={m.path}>{m.name}{m.builtin ? ' (built-in)' : ''}</option>)}
          </select>
          <button className="btn icon" disabled={!project.music.track} title="Listen" onClick={() => project.music.track && playSound(`/${project.music.track}`)}><Play size={15} /></button>
        </div>
      </Field>
      {project.music.track ? (
        <Field label={`Music volume: ${Math.round(project.music.volume * 100)}%`}>
          <input type="range" min={0.02} max={0.4} step={0.01} value={project.music.volume} onChange={(e) => set((p) => void (p.music.volume = Number(e.target.value)), 'music-vol')} />
        </Field>
      ) : null}
      {project.kind === 'story' ? <StoryPanels slug={slug} /> : null}
      <div className="group">
        <div className="gh"><History size={15} /> Versions</div>
        <VersionHistory slug={slug} />
      </div>
    </div>
  );
};

export const Inspector = ({slug}: {slug: string}) => {
  const {project} = useCtx();
  const selected = useEditor((s) => s.selected);
  const [tab, setTab] = useState<'scene' | 'video'>('scene');
  const index = project.scenes.findIndex((s) => s.id === selected);
  const scene = project.scenes[index];
  return (
    <>
      <div className="panel-head">
        <Segmented value={tab} onChange={setTab} options={[{value: 'scene', label: project.kind === 'talking' ? 'Beat' : 'Scene'}, {value: 'video', label: 'Video settings'}]} />
      </div>
      <div className="scroll">
        {tab === 'video' ? (project.kind === 'talking'
          ? <TalkingVideoSettings slug={slug} versions={<div className="group"><div className="gh"><History size={15} /> Versions</div><VersionHistory slug={slug} /></div>} />
          : <VideoSettings slug={slug} />)
          : scene ? (project.kind === 'talking'
            ? <TalkingBeatInspector key={scene.id} slug={slug} scene={scene} index={index} />
            : <SceneInspector key={scene.id} slug={slug} scene={scene} index={index} />)
          : <div className="empty"><p>Select a {project.kind === 'talking' ? 'beat' : 'scene'} on the left.</p></div>}
      </div>
    </>
  );
};

