import {useEffect, useState} from 'react';
import {CircleCheck, CircleAlert, Download, ExternalLink, Eye, EyeOff, RefreshCw, Sparkles} from 'lucide-react';
import {startJob, toast, useApp, waitForJob} from '../state';
import {Field, Progress, Segmented, Spinner, ThemePicker} from '../ui';
import {VoicePicker} from './VoicePicker';

const SUGGESTED = [
  {name: 'qwen3.5', note: 'Recommended: 9.7B, 6.6 GB. Best writing that fits this PC; about 3 minutes per 1.5-minute video plan'},
  {name: 'qwen2.5', note: '7B, 4.7 GB. Good backup'},
  {name: 'gemma3:12b', note: '12B, about 8 GB. Strong writer, slower; close other apps first'},
  {name: 'qwen3.5:4b', note: '4B, 3.3 GB. Fastest (under 1 minute) but writes shorter, simpler scripts'},
];

export const Settings = () => {
  const {settings, ai, saveSettings, loadAi} = useApp();
  const jobs = useApp((s) => s.jobs);
  const [key, setKey] = useState('');
  const [show, setShow] = useState(false);
  const [checking, setChecking] = useState(false);
  const [custom, setCustom] = useState('');
  useEffect(() => void loadAi(), [loadAi]);
  if (!settings) return <div className="page"><Spinner /></div>;
  const pulling = Object.values(jobs).find((j) => j.type === 'pull' && (j.status === 'running' || j.status === 'queued'));

  const pull = async (model: string) => {
    try {
      const job = await startJob('/ai/pull', {model});
      await waitForJob(job.id);
      toast(`${model} is installed`, 'success');
      void loadAi();
    } catch (e) {
      if ((e as Error).message !== 'Canceled') toast((e as Error).message, 'error');
    }
  };

  return (
    <div className="page" style={{maxWidth: 920}}>
      <div className="page-head"><div><h1>Settings</h1><div className="sub">Saved on this PC in .studio/settings.json</div></div></div>

      <div className="section">
        <h2><Sparkles size={18} style={{verticalAlign: -3}} /> AI helper</h2>
        <div className="sub">Writes scripts from a topic, splits your scripts into scenes and picks visuals. Everything else works without AI.</div>
        <div className="banner" style={{marginBottom: 16}}>
          {ai?.active ? <CircleCheck color="var(--good)" /> : <CircleAlert color="var(--warn)" />}
          <div className="grow">
            {ai?.active === 'gemini' ? <>Using <b>Google Gemini</b>{ai.gemini.model ? ` (${ai.gemini.model})` : ''}.</>
              : ai?.active === 'local' ? <>Using the local model <b>{ai.local.model}</b> on this PC.</>
              : <>No AI is set up yet. Add a free Gemini key or install a local model below.</>}
          </div>
          <button className="btn small" disabled={checking} onClick={async () => {
            setChecking(true);
            await loadAi();
            setChecking(false);
          }}>{checking ? <Spinner size={14} /> : <RefreshCw size={14} />} Check</button>
        </div>
        <Field label="Which AI to use" help="Auto uses Gemini when a key is set and falls back to the local model if Gemini is offline or over its free limit.">
          <Segmented value={settings.ai.provider} onChange={(v) => void saveSettings({ai: {provider: v}})} options={[
            {value: 'auto', label: 'Auto'}, {value: 'gemini', label: 'Gemini only'}, {value: 'local', label: 'Local only'}, {value: 'off', label: 'Off'},
          ]} />
        </Field>

        <div className="group" style={{marginTop: 18}}>
          <div className="gh">Google Gemini (free tier)</div>
          <p className="muted" style={{marginTop: 0}}>
            Best quality. Needs internet and a free API key. On the free tier Google may use what you send to improve its products, so don't send private material.
            {' '}<a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Get a free key <ExternalLink size={12} /></a>
          </p>
          <div className="row">
            <div style={{position: 'relative', flex: 1}}>
              <input className="input" type={show ? 'text' : 'password'} value={key} onChange={(e) => setKey(e.target.value)}
                placeholder={settings.ai.hasGeminiKey ? `Key saved (${settings.ai.geminiKeyHint}). Paste a new one to replace it.` : 'Paste your Gemini API key'} />
              <button className="btn ghost icon small" style={{position: 'absolute', right: 4, top: 3}} onClick={() => setShow(!show)}>{show ? <EyeOff size={14} /> : <Eye size={14} />}</button>
            </div>
            <button className="btn primary" disabled={!key.trim()} onClick={async () => {
              await saveSettings({ai: {geminiKey: key.trim()}});
              setKey('');
              toast('Key saved', 'success');
            }}>Save key</button>
            {settings.ai.hasGeminiKey ? <button className="btn danger" onClick={() => void saveSettings({ai: {clearGeminiKey: true}})}>Remove</button> : null}
          </div>
          <Field label="Model (optional)" help="Leave empty to pick the newest free Flash model automatically.">
            <input className="input" style={{marginTop: 4}} value={settings.ai.geminiModel} placeholder="automatic"
              onChange={(e) => useApp.setState({settings: {...settings, ai: {...settings.ai, geminiModel: e.target.value}}})}
              onBlur={(e) => void saveSettings({ai: {geminiModel: e.target.value.trim()}})} />
          </Field>
        </div>

        <div className="group">
          <div className="gh">Local model (Ollama, private and offline)</div>
          {!ai?.local.running ? (
            <p className="muted" style={{marginTop: 0}}>Ollama is not running. Start Ollama from the Start menu, or install it from{' '}
              <a href="https://ollama.com/download" target="_blank" rel="noreferrer">ollama.com</a>, then press Check.</p>
          ) : (
            <>
              <Field label="Model to use">
                <select className="select" value={settings.ai.ollamaModel} onChange={(e) => void saveSettings({ai: {ollamaModel: e.target.value}})}>
                  <option value="">Automatic{ai.local.model ? ` (${ai.local.model})` : ''}</option>
                  {ai.local.models.map((m) => <option key={m.name} value={m.name}>{m.name} · {m.gb} GB</option>)}
                </select>
              </Field>
              <div className="label">Download a model</div>
              {pulling ? (
                <div className="export-card"><div style={{fontWeight: 700}}>{pulling.title}</div><div className="help">{pulling.message}</div><Progress value={pulling.progress} /></div>
              ) : (
                <div className="col">
                  {SUGGESTED.map((m) => {
                    const have = ai.local.models.some((x) => x.name === m.name || x.name === `${m.name}:latest`);
                    return (
                      <div key={m.name} className="lib-row">
                        <div className="grow"><b className="mono">{m.name}</b><div className="help" style={{margin: 0}}>{m.note}</div></div>
                        {have ? <span className="pill good">Installed</span> : <button className="btn small" onClick={() => void pull(m.name)}><Download size={14} /> Download</button>}
                      </div>
                    );
                  })}
                  <div className="row">
                    <input className="input mono" placeholder="Other model name, e.g. gemma4:e4b" value={custom} onChange={(e) => setCustom(e.target.value)} />
                    <button className="btn" disabled={!custom.trim()} onClick={() => void pull(custom.trim())}><Download size={14} /> Download</button>
                  </div>
                </div>
              )}
              <p className="help">Local models run on the processor. Automatic picks the largest model that fits in memory (7B and up when installed). Planning a video takes a few minutes; close other heavy apps for best speed.</p>
            </>
          )}
        </div>
      </div>

      <div className="section">
        <h2>Defaults for new videos</h2>
        <div className="sub">Each video can still change these.</div>
        <Field label="Voice"><VoicePicker value={settings.defaults.voice} onChange={(v) => void saveSettings({defaults: {voice: v}})} /></Field>
        <Field label="Host">
          <Segmented value={settings.defaults.character} onChange={(v) => void saveSettings({defaults: {character: v}})}
            options={[{value: 'human', label: 'Cartoon person'}, {value: 'robot', label: 'Robot'}]} />
        </Field>
        <Field label="Look"><ThemePicker value={settings.defaults.theme} onChange={(v) => void saveSettings({defaults: {theme: v}})} /></Field>
      </div>

      <div className="section">
        <h2>Rendering</h2>
        <div className="sub">How hard the PC works when exporting.</div>
        <Field label={`Parallel workers: ${settings.render.concurrency}`} help="More is faster but uses more memory. 4 is safe with 16 GB of RAM; try 6 if nothing else is open.">
          <input type="range" min={1} max={8} value={settings.render.concurrency} onChange={(e) => void saveSettings({render: {concurrency: Number(e.target.value)}})} />
        </Field>
        <Field label={`Final quality: ${settings.render.crf <= 16 ? 'Very high' : settings.render.crf <= 19 ? 'High' : settings.render.crf <= 23 ? 'Medium' : 'Small file'} (CRF ${settings.render.crf})`}
          help="Lower numbers look better and make bigger files.">
          <input type="range" min={14} max={28} value={settings.render.crf} onChange={(e) => void saveSettings({render: {crf: Number(e.target.value)}})} />
        </Field>
      </div>
    </div>
  );
};
