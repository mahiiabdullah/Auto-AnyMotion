import {useState} from 'react';
import {Pause, Play} from 'lucide-react';
import {VOICES} from '../../../src/project/catalog';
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

export const VoicePicker = ({value, onChange, speed = 1}: {value: string; onChange: (v: string) => void; speed?: number}) => {
  const {state, play} = usePreview();
  const groups = [
    {label: 'Male voices', voices: VOICES.filter((v) => v.gender === 'male')},
    {label: 'Female voices', voices: VOICES.filter((v) => v.gender === 'female')},
  ];
  return (
    <div className="row">
      <select className="select" style={{width: 230}} value={value} onChange={(e) => onChange(e.target.value)}>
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
