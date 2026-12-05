// Story video settings: format and look, the cast (each with a drawn look and a voice), and the publish pack.
import {useEffect, useState} from 'react';
import {Copy, Plus, Sparkles, Trash2, Users} from 'lucide-react';
import type {Aspect, CastMember, Genre, Project, PuppetLook, StoryStyle} from '../../../src/project/types';
import {GENRES, LOOK_CHOICES, PRESETS, SKIN_TONES, castMember, fixLook, storyOf} from '../../../src/story/options';
import {Puppet} from '../../../src/story/Puppet';
import {voiceForCast} from '../../../src/story/voices';
import {VoicePicker} from '../pages/VoicePicker';
import {api} from '../api';
import {startJob, toast, useApp, useEditor, waitForJob} from '../state';
import {Field, Menu, Segmented, Spinner, Toggle, confirmAction} from '../ui';

const NICE: Record<string, string> = {
  man: 'Man', woman: 'Woman', boy: 'Boy', girl: 'Girl', oldman: 'Old man', oldwoman: 'Old woman', none: 'None', short: 'Short', side: 'Side part',
  spiky: 'Spiky', curly: 'Curly', long: 'Long', bun: 'Bun', braid: 'Braid', bald: 'Bald', tupi: 'Tupi (prayer cap)', hijab: 'Hijab', scarf: 'Scarf',
  ghomta: 'Ghomta (saree over head)', cap: 'Cap', turban: 'Turban', helmet: 'Helmet', crown: 'Crown', tophat: 'Top hat', beret: 'Beret', laurel: 'Laurel',
  shirt: 'Shirt', tshirt: 'T-shirt', panjabi: 'Panjabi', lungi: 'Lungi', saree: 'Saree', salwar: 'Salwar kameez', suit: 'Suit', uniform: 'Uniform',
  robe: 'Robe', dress: 'Dress', toga: 'Toga', vest: 'Vest', coat: 'Coat', check: 'Check', dots: 'Dots', stripes: 'Stripes', flowers: 'Flowers',
  stubble: 'Stubble',
};
const nice = (v: string) => NICE[v] ?? v;

/** The character drawn small, as it appears in the video. */
export const CastPreview = ({look, style, size = 120}: {look: PuppetLook; style: 'flat' | 'marker'; size?: number}) => (
  <svg width={size} height={size * 1.25} viewBox="-170 -600 340 610" style={{background: 'linear-gradient(#e9eef3, #cfd8df)', borderRadius: 12, flexShrink: 0}}>
    <Puppet look={fixLook(look)} style={style} expression="happy" action="idle" talk={0} facing={0} frame={40} seed={1} id={`pv-${Math.round(size)}`} />
  </svg>
);

const useProject = () => {
  const project = useEditor((s) => s.project)!;
  const update = useEditor((s) => s.update);
  const set = (fn: (p: Project) => void, group?: string) => update((p) => {
    fn(p);
    return p;
  }, group);
  return {project, set};
};

const Swatches = ({value, colors, onChange}: {value: string; colors: string[]; onChange: (c: string) => void}) => (
  <div className="row" style={{gap: 4, flexWrap: 'wrap'}}>
    {colors.map((c) => (
      <button key={c} type="button" title={c} onClick={() => onChange(c)}
        style={{width: 22, height: 22, borderRadius: 11, background: c, cursor: 'pointer', border: value.toLowerCase() === c.toLowerCase() ? '3px solid var(--text)' : '1px solid var(--line)'}} />
    ))}
    <input type="color" value={value} onChange={(e) => onChange(e.target.value)} style={{width: 28, height: 24, padding: 0, border: 'none', background: 'none'}} />
  </div>
);

const HAIR = ['#1E1A18', '#3B2A20', '#6B4A30', '#A0522D', '#D9D4CC', '#F2F0EA'];
const CLOTH = ['#F1EEE6', '#1F2A44', '#24507A', '#2E8B57', '#7A3E6B', '#C8423B', '#E3B23C', '#5A5A5A', '#8A5A3A', '#147A7A'];

const LookEditor = ({look, onChange}: {look: PuppetLook; onChange: (l: PuppetLook) => void}) => {
  const put = <K extends keyof PuppetLook>(k: K, v: PuppetLook[K]) => onChange({...look, [k]: v});
  const pick = (k: 'body' | 'hair' | 'head' | 'outfit' | 'pattern' | 'beard', label: string) => (
    <Field label={label}>
      <select className="select" value={look[k]} onChange={(e) => put(k, e.target.value as never)}>
        {LOOK_CHOICES[k].map((v) => <option key={v} value={v}>{nice(v)}</option>)}
      </select>
    </Field>
  );
  return (
    <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 10}}>
      {pick('body', 'Body')}{pick('outfit', 'Clothes')}
      {pick('hair', 'Hair')}{pick('head', 'Head cover')}
      {pick('pattern', 'Pattern')}{pick('beard', 'Beard')}
      <div style={{gridColumn: '1 / -1'}}>
        <Field label="Skin"><Swatches value={look.skin} colors={SKIN_TONES} onChange={(c) => put('skin', c)} /></Field>
        <Field label="Hair color"><Swatches value={look.hairColor} colors={HAIR} onChange={(c) => put('hairColor', c)} /></Field>
        <Field label="Top"><Swatches value={look.top} colors={CLOTH} onChange={(c) => put('top', c)} /></Field>
        <Field label="Bottom / saree"><Swatches value={look.bottom} colors={CLOTH} onChange={(c) => put('bottom', c)} /></Field>
        <Field label="Trim / border"><Swatches value={look.trim} colors={CLOTH} onChange={(c) => put('trim', c)} /></Field>
        {look.head !== 'none' ? <Field label="Head cover color"><Swatches value={look.headColor} colors={CLOTH} onChange={(c) => put('headColor', c)} /></Field> : null}
        <div className="field col">
          <Toggle on={look.mustache} onChange={(v) => put('mustache', v)} label="Mustache" />
          <Toggle on={look.glasses} onChange={(v) => put('glasses', v)} label="Glasses" />
          <Toggle on={look.wrinkles} onChange={(v) => put('wrinkles', v)} label="Wrinkles (older face)" />
        </div>
      </div>
    </div>
  );
};

const CastEditor = () => {
  const {project, set} = useProject();
  const cast = project.cast ?? [];
  const story = storyOf(project);
  const [open, setOpen] = useState<string | null>(null);
  const lang = project.language ?? 'en';
  // New Bengali characters get a Bangladeshi actor voice when those voices are installed.
  const [actorVoices, setActorVoices] = useState<'f5' | 'bb' | false>(false);
  useEffect(() => {
    if (lang === 'bn') api.get<{actors?: 'f5' | 'bb' | false}>('/voice/status').then((s) => setActorVoices(s.actors ?? false)).catch(() => {});
  }, [lang]);
  const add = (presetId: string) => {
    const base = PRESETS.find((p) => p.id === presetId)!;
    let id = base.id;
    for (let n = 2; cast.some((c) => c.id === id); n++) id = `${base.id}${n}`;
    const member = castMember(id, presetId);
    member.voice = voiceForCast(member, lang, cast.length, [...cast, member], true, actorVoices);
    set((p) => void (p.cast = [...(p.cast ?? []), member]));
    setOpen(id);
  };
  const change = (id: string, fn: (m: CastMember) => void, group?: string) =>
    set((p) => void (p.cast = (p.cast ?? []).map((m) => (m.id === id ? (() => { const copy = structuredClone(m); fn(copy); return copy; })() : m))), group);
  const used = (id: string) => project.scenes.filter((s) => s.speaker === id || JSON.stringify(s.props).includes(`"${id}"`)).length;
  return (
    <div className="group">
      <div className="gh"><Users size={15} /> Cast</div>
      <p className="help" style={{marginTop: 0}}>The characters of this story. Each has a drawn look and a voice for their lines (scenes where they are the speaker).</p>
      {cast.map((m) => (
        <div key={m.id} style={{border: '1px solid var(--line)', borderRadius: 12, padding: 10, marginBottom: 8}}>
          <div className="row" style={{gap: 10, alignItems: 'center'}}>
            <CastPreview look={m.look} style={story.look} size={56} />
            <div className="grow" style={{minWidth: 0}}>
              <div style={{fontWeight: 800}}>{m.name || m.id} <span className="faint mono" style={{fontSize: 11}}>{m.id}</span></div>
              <div className="help" style={{margin: 0}}>{m.role || 'No role'} · in {used(m.id)} scene(s)</div>
            </div>
            <button className="btn small" onClick={() => setOpen(open === m.id ? null : m.id)}>{open === m.id ? 'Close' : 'Edit'}</button>
            <button className="btn icon small ghost" title="Remove from the cast" onClick={() => {
              if (!confirmAction(`Remove ${m.name || m.id}? Scenes that use them show a stand-in.`)) return;
              set((p) => void (p.cast = (p.cast ?? []).filter((c) => c.id !== m.id)));
            }}><Trash2 size={14} /></button>
          </div>
          {open === m.id ? (
            <div style={{marginTop: 10}}>
              <div className="row" style={{gap: 12, alignItems: 'flex-start'}}>
                <CastPreview look={m.look} style={story.look} size={130} />
                <div className="grow">
                  <Field label="Name (shown on bubbles)"><input className="input" value={m.name} onChange={(e) => change(m.id, (x) => void (x.name = e.target.value), `cast-name-${m.id}`)} /></Field>
                  <Field label="Role"><input className="input" value={m.role} onChange={(e) => change(m.id, (x) => void (x.role = e.target.value), `cast-role-${m.id}`)} /></Field>
                  <Field label="Start from a preset">
                    <select className="select" value="" onChange={(e) => e.target.value && change(m.id, (x) => void (x.look = {...PRESETS.find((p) => p.id === e.target.value)!.look}))}>
                      <option value="">Choose…</option>
                      {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
                    </select>
                  </Field>
                </div>
              </div>
              <Field label="Voice" help="Used for scenes where this character is the speaker. Changing it re-voices those scenes.">
                <VoicePicker value={m.voice || project.voice} speed={project.speed} language={lang} onChange={(v) => change(m.id, (x) => void (x.voice = v))} />
              </Field>
              <LookEditor look={fixLook(m.look)} onChange={(l) => change(m.id, (x) => void (x.look = l), `cast-look-${m.id}`)} />
            </div>
          ) : null}
        </div>
      ))}
      <Menu align="left" trigger={(o) => <button className="btn small" onClick={o}><Plus size={14} /> Add a character</button>}>
        {(close) => (
          <div style={{maxHeight: 360, overflow: 'auto'}}>
            {PRESETS.map((p) => (
              <button key={p.id} onClick={() => { close(); add(p.id); }} style={{display: 'flex', gap: 10, alignItems: 'center'}}>
                <CastPreview look={p.look} style={story.look} size={34} />
                <span><b>{p.name}</b> <span className="faint">{p.role}</span></span>
              </button>
            ))}
          </div>
        )}
      </Menu>
    </div>
  );
};

const PublishPanel = ({slug}: {slug: string}) => {
  const {project, set} = useProject();
  const ai = useApp((s) => s.ai);
  const [busy, setBusy] = useState(false);
  const pub = project.publish ?? {titles: [], description: '', hashtags: [], thumbText: ''};
  const put = (fn: (p: NonNullable<Project['publish']>) => void, group?: string) =>
    set((p) => { const next = structuredClone(p.publish ?? pub); fn(next); p.publish = next; }, group);
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast('Copied', 'success'));
  const write = async () => {
    setBusy(true);
    try {
      const job = await startJob(`/projects/${slug}/ai/publish`, {});
      const result = await waitForJob(job.id);
      set((p) => void (p.publish = result.publish));
      toast('Titles, description and hashtags written', 'success');
    } catch (e) {
      if ((e as Error).message !== 'Canceled') toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="group">
      <div className="gh"><Sparkles size={15} /> Publish pack</div>
      <p className="help" style={{marginTop: 0}}>Saved with the video and written to <span className="mono">publish.txt</span> next to the export. The thumbnail uses the thumbnail text.</p>
      {ai?.active ? <button className="btn small" disabled={busy} onClick={() => void write()}>{busy ? <Spinner size={13} /> : <Sparkles size={14} />} Write with AI from the narration</button> : null}
      <Field label="Title options (one per line)">
        <textarea className="textarea" rows={4} value={pub.titles.join('\n')} onChange={(e) => put((x) => void (x.titles = e.target.value.split('\n')), 'pub-titles')} />
      </Field>
      <Field label="Thumbnail text (2 to 5 bold words)">
        <input className="input" value={pub.thumbText} onChange={(e) => put((x) => void (x.thumbText = e.target.value), 'pub-thumb')} />
      </Field>
      <Field label={<span className="row" style={{justifyContent: 'space-between'}}>Description <button className="btn ghost icon small" title="Copy" onClick={() => copy(pub.description)}><Copy size={13} /></button></span>}>
        <textarea className="textarea" rows={5} value={pub.description} onChange={(e) => put((x) => void (x.description = e.target.value), 'pub-desc')} />
      </Field>
      <Field label={<span className="row" style={{justifyContent: 'space-between'}}>Hashtags <button className="btn ghost icon small" title="Copy" onClick={() => copy(pub.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' '))}><Copy size={13} /></button></span>}>
        <input className="input" value={pub.hashtags.join(' ')} onChange={(e) => put((x) => void (x.hashtags = e.target.value.split(/\s+/).filter(Boolean)), 'pub-tags')} />
      </Field>
    </div>
  );
};

/** Story settings: format, look, genre, captions, grain, series and accent; then cast and publish pack. */
export const StoryPanels = ({slug}: {slug: string}) => {
  const {project, set} = useProject();
  const story = storyOf(project);
  const put = (fn: (s: StoryStyle) => void, group?: string) => set((p) => { const next = storyOf(p); fn(next); p.story = next; }, group);
  return (
    <>
      <div className="group">
        <div className="gh"><Users size={15} /> Story look</div>
        <Field label="Format">
          <Segmented<Aspect> value={project.aspect ?? '16:9'} onChange={(v) => set((p) => void (p.aspect = v))}
            options={[{value: '9:16', label: '9:16 Shorts / Reels'}, {value: '16:9', label: '16:9 YouTube'}]} />
        </Field>
        <Field label="Drawing style" help="Flat: 2D Bangladeshi cartoon. Marker: white-headed stickmen in toon-shaded 3D sets.">
          <Segmented value={story.look} onChange={(v) => put((s) => void (s.look = v))} options={[{value: 'flat', label: 'Flat cartoon'}, {value: 'marker', label: 'Marker 3D'}]} />
        </Field>
        <Field label="Genre" help="Sets the default sounds, fades (horror and mystery fade in from black) and what the AI writes.">
          <select className="select" value={story.genre} onChange={(e) => put((s) => void (s.genre = e.target.value as Genre))}>
            {GENRES.map((g) => <option key={g.id} value={g.id}>{g.name} · {g.native}</option>)}
          </select>
        </Field>
        <Field label="Captions">
          <Segmented value={story.captions} onChange={(v) => put((s) => void (s.captions = v))}
            options={[{value: 'box', label: 'Bold box'}, {value: 'plain', label: 'Small subtitles'}, {value: 'off', label: 'Off'}]} />
        </Field>
        <Field label="Series name" help="Shown on episode cards, end cards and the thumbnail.">
          <input className="input" value={story.series} onChange={(e) => put((s) => void (s.series = e.target.value), 'story-series')} />
        </Field>
        <Field label="Accent color">
          <Swatches value={story.accent} colors={['#F5B82E', '#E5484D', '#30A46C', '#3E8EDE', '#A970FF', '#FF7A45']} onChange={(c) => put((s) => void (s.accent = c))} />
        </Field>
        <div className="field col"><Toggle on={story.grain} onChange={(v) => put((s) => void (s.grain = v))} label="Film grain" /></div>
      </div>
      <CastEditor />
      <PublishPanel slug={slug} />
    </>
  );
};

/** Who speaks a scene: the narrator, or a cast member (their voice and lip sync). */
export const SpeakerField = ({value, onChange}: {value: string; onChange: (v: string) => void}) => {
  const cast = useEditor((s) => s.project?.cast) ?? [];
  return (
    <Field label="Who says this" help="A cast member speaks with their own voice and their lips move. Otherwise the narrator voice reads it.">
      <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Narrator</option>
        {cast.map((c) => <option key={c.id} value={c.id}>{c.name || c.id}</option>)}
      </select>
    </Field>
  );
};
