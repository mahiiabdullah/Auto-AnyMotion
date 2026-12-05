import {useEffect, useState} from 'react';
import {Pause, Play} from 'lucide-react';
import {VOICES, type Voice} from '../../../src/project/catalog';
import type {Language} from '../../../src/project/types';
import {api} from '../api';
import {toast} from '../state';
import {Spinner, playSound, stopSound} from '../ui';

/** Play a short sample of a voice (generated on this PC the first time). */
export const usePreview = () => {
  const [state, setState] = useState<{voice: string; phase: 'loading' | 'playing'} | null>(null);
  const play = async (voice: string, text?: string, speed = 1) => {
    if (state?.voice === voice) {
      setState(null);
      stopSound();
      return;
    }
    setState({voice, phase: 'loading'});
    try {
      const {url} = await api.post<{url: string}>('/voice/preview', {voice, text, speed});
      setState({voice, phase: 'playing'});
      playSound(url, () => setState((s) => (s?.voice === voice ? null : s)));
    } catch (e) {
      toast((e as Error).message, 'error');
      setState(null);
    }
  };
  return {state, play};
};

/** Your own voices (scripts/myvoice.py), asked from the server once. */
let mineCache: Promise<Voice[]> | null = null;
const useMyVoices = () => {
  const [list, setList] = useState<Voice[]>([]);
  useEffect(() => {
    mineCache ??= api.get<Voice[]>('/voice/mine').catch(() => []);
    void mineCache.then(setList);
  }, []);
  return list;
};

export const VoicePicker = ({value, onChange, speed = 1, language = 'en'}: {
  value: string; onChange: (v: string) => void; speed?: number; language?: Language;
}) => {
  const {state, play} = usePreview();
  const own = useMyVoices().filter((v) => v.lang === language);
  const actors = VOICES.filter((v) => v.lang === language);
  const mine = [...own, ...actors];
  const engine = (e: 'kokoro' | 'indic' | 'bangla' | 'banglabox' | 'f5') =>
    language === 'en' ? '' : e === 'f5' ? ' · Bangladeshi accent (F5), act emotions, slowest' : e === 'banglabox' ? ' · Bangladeshi actors, act emotions, slow' : e === 'bangla' ? ' · Bangladeshi accent, fast'
      : e === 'indic' ? ' · natural, expressive (Indic Parler)' : ' · fast (Kokoro)';
  const groups = [{label: 'My voices · slow', voices: own}, ...(['f5', 'banglabox', 'bangla', 'indic', 'kokoro'] as const).flatMap((e) => [
    {label: `Male voices${engine(e)}`, voices: actors.filter((v) => v.gender === 'male' && v.engine === e)},
    {label: `Female voices${engine(e)}`, voices: actors.filter((v) => v.gender === 'female' && v.engine === e)},
    {label: `Bangladeshi speakers (Piper, very fast)`, voices: actors.filter((v) => v.gender === 'unknown' && v.engine === e)},
  ])].filter((g) => g.voices.length);
  const known = mine.some((v) => v.id === value);
  return (
    <div className="row">
      <select className="select" style={{width: 230}} value={known ? value : ''} onChange={(e) => onChange(e.target.value)}>
        {!known ? <option value="" disabled>Choose a voice</option> : null}
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.voices.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.accent}</option>)}
          </optgroup>
        ))}
      </select>
      <button type="button" className="btn icon" title="Listen" onClick={() => void play(value, undefined, speed)}>
        {state?.voice === value ? (state.phase === 'loading' ? <Spinner /> : <Pause size={16} />) : <Play size={16} />}
      </button>
    </div>
  );
};
