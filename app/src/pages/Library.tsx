import {useEffect, useState} from 'react';
import {Music, Pause, Play, Upload} from 'lucide-react';
import {LANGUAGES, VOICES} from '../../../src/project/catalog';
import type {Language} from '../../../src/project/types';
import {TEMPLATES} from '../../../src/templates/specs';
import {api, type LibraryFile} from '../api';
import {toast, useApp} from '../state';
import {Icon, Segmented, Spinner, playSound, stopSound} from '../ui';
import {usePreview} from './VoicePicker';

type Tab = 'voices' | 'music' | 'images' | 'templates';

const SAMPLES: Record<Language, string> = {
  en: 'Hi! Today we will learn how a neural network turns numbers into a decision. It is easier than it sounds.',
  bn: 'নমস্কার! আজ আমরা শিখব কীভাবে একটি নিউরাল নেটওয়ার্ক সংখ্যা থেকে সিদ্ধান্ত নেয়। শুনতে যতটা কঠিন, আসলে ততটা নয়।',
  hi: 'नमस्ते! आज हम सीखेंगे कि एक न्यूरल नेटवर्क संख्याओं से फ़ैसला कैसे लेता है। यह जितना मुश्किल लगता है, उतना है नहीं।',
};

const Voices = () => {
  const {state, play} = usePreview();
  const settings = useApp((s) => s.settings);
  const save = useApp((s) => s.saveSettings);
  const [lang, setLang] = useState<Language>('en');
  const mine = VOICES.filter((v) => v.lang === lang);
  return (
    <>
      <Segmented value={lang} onChange={setLang} options={LANGUAGES.map((l) => ({value: l.id, label: l.id === 'en' ? l.name : `${l.native} · ${l.name}`}))} />
      {lang !== 'en' ? (
        <p className="help">{lang === 'bn' ? 'Dhaka speaks Bangladeshi Bengali. ' : ''}Natural voices use Indic Parler-TTS (set it up in Settings › Bengali &amp; Hindi voices; each sample takes several seconds on this PC).
          {lang === 'hi' ? ' The Kokoro Hindi voices are fast and need no setup.' : ''}</p>
      ) : null}
      {(['male', 'female', 'unknown'] as const).filter((g) => mine.some((v) => v.gender === g)).map((g) => (
        <div key={g}>
          <div className="cat">{g === 'male' ? 'Male voices' : g === 'female' ? 'Female voices' : 'Bangladeshi speakers (Piper): listen to choose'}</div>
          <div className="lib-grid">
            {mine.filter((v) => v.gender === g).map((v) => {
              const isDefault = settings?.defaults.voice === v.id;
              return (
                <div key={v.id} className="lib-row">
                  <button className="btn icon" onClick={() => void play(v.id, SAMPLES[lang])} title="Listen">
                    {state?.voice === v.id ? (state.phase === 'loading' ? <Spinner /> : <Pause size={16} />) : <Play size={16} />}
                  </button>
                  <div className="grow"><div style={{fontWeight: 700}}>{v.name}</div>
                    <div className="help" style={{margin: 0}}>{lang === 'en' ? `${v.accent} English` : v.id.startsWith('piper:') ? 'Bangladeshi · very fast'
                      : v.engine === 'f5' ? 'Bangladeshi accent (F5) · acts emotions · slowest'
                      : v.engine === 'banglabox' ? 'Bangladeshi actor · acts emotions · slow'
                      : v.engine === 'bangla' ? 'Bangladeshi accent · fast'
                      : v.engine === 'indic' ? `${v.accent} · natural` : 'Hindi · fast (Kokoro)'}</div></div>
                  {lang !== 'en' ? null : isDefault ? <span className="pill good">Default</span> : (
                    <button className="btn small ghost" onClick={() => void save({defaults: {voice: v.id}}).then(() => toast(`${v.name} is now the default voice`, 'success'))}>Make default</button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <p className="help" style={{marginTop: 20}}>The first listen of each voice takes a few seconds while it is generated on this PC.</p>
    </>
  );
};

const Files = ({kind}: {kind: 'music' | 'images'}) => {
  const [files, setFiles] = useState<LibraryFile[] | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => void api.get<{music: LibraryFile[]; images: LibraryFile[]}>('/library').then((l) => setFiles(l[kind]));
  useEffect(load, [kind]);
  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    try {
      for (const file of [...list]) await api.upload(`/library/upload?kind=${kind}`, file);
      toast(`${list.length} file${list.length === 1 ? '' : 's'} added`, 'success');
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="row" style={{marginBottom: 16}}>
        <label className="btn primary">
          {busy ? <Spinner /> : <Upload size={16} />} Add {kind === 'music' ? 'music' : 'images'}
          <input type="file" hidden multiple accept={kind === 'music' ? 'audio/*' : 'image/*'} onChange={(e) => void upload(e.target.files)} />
        </label>
        <span className="help" style={{margin: 0}}>
          {kind === 'music' ? 'MP3, WAV, OGG or M4A. Use music you have the rights to, such as public-domain or CC0 tracks.' : 'PNG, JPG, WEBP, GIF or SVG. Use them in the Image scene type.'}
        </span>
      </div>
      {!files ? <Spinner /> : kind === 'music' ? (
        <div className="lib-grid">
          {files.map((f) => (
            <div key={f.path} className="lib-row">
              <button className="btn icon" onClick={() => {
                if (playing === f.path) {
                  stopSound();
                  setPlaying(null);
                } else {
                  setPlaying(f.path);
                  playSound(`/${f.path}`, () => setPlaying(null));
                }
              }}>{playing === f.path ? <Pause size={16} /> : <Play size={16} />}</button>
              <Music size={16} color="var(--accent-2)" />
              <div className="grow" style={{textTransform: 'capitalize', fontWeight: 600}}>{f.name}</div>
              {f.builtin ? <span className="pill">Built-in</span> : <span className="faint" style={{fontSize: 12}}>{(f.size / 1e6).toFixed(1)} MB</span>}
            </div>
          ))}
        </div>
      ) : files.length ? (
        <div className="img-grid">
          {files.map((f) => <div key={f.path} className="im"><img src={`/${f.path}`} alt={f.name} /><div>{f.name}</div></div>)}
        </div>
      ) : <p className="muted">No images yet.</p>}
    </>
  );
};

const Templates = () => (
  <div className="tpl-grid">
    {TEMPLATES.filter((t) => !t.hidden).map((t) => (
      <div key={t.id} className="tpl" style={{cursor: 'default'}}>
        <div className="ic"><Icon name={t.icon} size={22} /></div>
        <div className="t">{t.name} <span className="pill" style={{marginLeft: 4}}>{t.category}</span></div>
        <div className="d">{t.description}</div>
        <div className="help">Example narration: “{t.narration.replace(/\|/g, '⚑')}”</div>
      </div>
    ))}
  </div>
);

export const Library = () => {
  const [tab, setTab] = useState<Tab>('voices');
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Library</h1><div className="sub">Voices, music, images and scene types available to every video.</div></div>
        <div className="grow" />
        <Segmented value={tab} onChange={setTab} options={[
          {value: 'voices', label: 'Voices'}, {value: 'music', label: 'Music'}, {value: 'images', label: 'Images'}, {value: 'templates', label: 'Scene types'},
        ]} />
      </div>
      {tab === 'voices' ? <Voices /> : tab === 'templates' ? <Templates /> : <Files kind={tab} />}
    </div>
  );
};
