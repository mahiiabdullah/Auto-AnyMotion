import {useEffect, useState} from 'react';
import {FileText, Lightbulb, Sparkles, Square, Wand2} from 'lucide-react';
import {VOICES} from '../../../src/project/catalog';
import {api, type Job} from '../api';
import {navigate} from '../App';
import {toast, useApp, waitForJob} from '../state';
import {Field, Modal, Progress, Segmented, Spinner, ThemePicker} from '../ui';
import {VoicePicker} from './VoicePicker';

type Mode = 'ai-topic' | 'ai-script' | 'script' | 'blank';

const MODES: {id: Mode; icon: React.ReactNode; title: string; text: string; ai?: boolean}[] = [
  {id: 'ai-topic', icon: <Lightbulb size={20} />, title: 'From a topic', text: 'Describe the topic. AI writes the script and picks the visuals.', ai: true},
  {id: 'ai-script', icon: <Wand2 size={20} />, title: 'My script + AI visuals', text: 'Paste your script. AI splits it into scenes and picks visuals.', ai: true},
  {id: 'script', icon: <FileText size={20} />, title: 'My script', text: 'Paste your script. Each paragraph becomes a scene. No AI.'},
  {id: 'blank', icon: <Square size={20} />, title: 'Blank video', text: 'Start empty and add scenes yourself.'},
];

export const NewVideo = ({onClose}: {onClose: () => void}) => {
  const settings = useApp((s) => s.settings);
  const ai = useApp((s) => s.ai);
  const aiReady = Boolean(ai?.active);
  const [mode, setMode] = useState<Mode>(aiReady ? 'ai-topic' : 'script');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [minutes, setMinutes] = useState(3);
  const [voice, setVoice] = useState(settings?.defaults.voice ?? 'am_michael');
  const [character, setCharacter] = useState<'human' | 'robot'>(settings?.defaults.character ?? 'human');
  const [theme, setTheme] = useState(settings?.defaults.theme ?? 'midnight');
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const live = useApp((s) => (job ? s.jobs[job.id] : null));

  useEffect(() => {
    if (!aiReady && (mode === 'ai-topic' || mode === 'ai-script')) setMode('script');
  }, [aiReady, mode]);

  const open = async (slug: string) => {
    await api.post(`/projects/${slug}/voice`).catch(() => {});
    onClose();
    navigate(`#/video/${slug}`);
  };

  const create = async () => {
    setBusy(true);
    try {
      const res = await api.post<{slug?: string; job?: Job}>('/projects', {title, mode, text, minutes, voice, character, theme});
      if (res.slug) return void (await open(res.slug));
      if (res.job) {
        useApp.setState((s) => (s.jobs[res.job!.id] ? s : {jobs: {...s.jobs, [res.job!.id]: res.job!}}));
        setJob(res.job);
        const result = await waitForJob(res.job.id);
        toast('Your video plan is ready', 'success');
        await open(result.slug);
      }
    } catch (e) {
      if ((e as Error).message !== 'Canceled') toast((e as Error).message, 'error');
      setJob(null);
    } finally {
      setBusy(false);
    }
  };

  const needsText = mode !== 'blank';
  const canCreate = !busy && (!needsText || text.trim().length > 3) && (mode !== 'blank' || title.trim());

  return (
    <Modal title="New video" onClose={busy ? () => {} : onClose} wide
      footer={job ? (
        <button className="btn" onClick={() => void api.post(`/jobs/${job.id}/cancel`)}>Cancel</button>
      ) : (
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!canCreate} onClick={() => void create()}>
            {busy ? <Spinner /> : mode.startsWith('ai') ? <Sparkles size={16} /> : null}
            {mode === 'ai-topic' ? 'Write my video' : mode === 'ai-script' ? 'Plan my video' : 'Create video'}
          </button>
        </>
      )}>
      {job ? (
        <div style={{padding: '40px 10px', textAlign: 'center'}}>
          <Sparkles size={36} color="var(--accent)" />
          <h3 style={{font: '800 20px var(--display)', margin: '12px 0 6px'}}>{live?.title ?? 'Planning…'}</h3>
          <p className="muted" style={{minHeight: 20}}>{live?.message}</p>
          <div style={{maxWidth: 420, margin: '16px auto'}}><Progress value={live?.progress ?? 0} /></div>
          <p className="faint" style={{fontSize: 12.5}}>A local model on this PC can take a few minutes. Gemini usually takes under a minute.</p>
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
            <Field label="Narrator voice"><VoicePicker value={voice} onChange={setVoice} /></Field>
            <Field label="Host">
              <Segmented value={character} onChange={setCharacter} options={[{value: 'human', label: 'Cartoon person'}, {value: 'robot', label: 'Robot'}]} />
            </Field>
          </div>
          <Field label="Look"><ThemePicker value={theme} onChange={setTheme} /></Field>
          <p className="faint" style={{fontSize: 12.5}}>{VOICES.length} voices available. Everything here can be changed later in the editor.</p>
        </>
      )}
    </Modal>
  );
};

