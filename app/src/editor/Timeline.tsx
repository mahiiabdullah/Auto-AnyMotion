import {useEffect, useRef, useState} from 'react';
import {Flag, ZoomIn, ZoomOut} from 'lucide-react';
import {formatTime} from '../../../src/project/timing';
import {templateById, type Category} from '../../../src/templates/specs';
import {markedWords, toggleMarker, wordTimes, wordsOf} from '../narration';
import {useEditor} from '../state';
import {Segmented} from '../ui';
import {useCtx} from './context';

const CAT_COLORS: Record<Category, string> = {
  'Basics': 'linear-gradient(135deg, #3b3f86, #2d3170)',
  'Code & Math': 'linear-gradient(135deg, #1f5a73, #1a4660)',
  'AI & ML': 'linear-gradient(135deg, #6a2d6e, #4f2457)',
  'Talking video': 'linear-gradient(135deg, #2f5d50, #234a40)',
  'Story': 'linear-gradient(135deg, #8a4b2a, #6b3a20)',
  'Documentary': 'linear-gradient(135deg, #4a4f2a, #383c20)',
};

/** All scenes on a time line, and the selected scene's words. Click a word to add or remove a reveal point. */
export const Timeline = () => {
  const {project, timings, starts, total, frame, seek} = useCtx();
  const {selected, select, update} = useEditor();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [zoom, setZoom] = useState<'all' | 'scene'>('all');
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = (width - 4) / total;
  const ppf = zoom === 'all' ? fit : Math.max(fit, 3.4);
  const scene = project.scenes.find((s) => s.id === selected);

  // Keep the selected scene in view when zoomed in.
  useEffect(() => {
    if (zoom !== 'scene' || !scene || !box.current) return;
    box.current.scrollTo({left: Math.max(0, starts[scene.id] * ppf - 40), behavior: 'smooth'});
  }, [zoom, scene?.id, ppf]); // eslint-disable-line react-hooks/exhaustive-deps

  const onTrackClick = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    seek((e.clientX - rect.left) / ppf);
  };

  const words = scene ? wordsOf(scene.narration) : [];
  const times = scene ? wordTimes(scene, project, timings[scene.id]) : [];
  const marked = scene ? markedWords(scene.narration) : new Set<number>();
  const base = scene ? starts[scene.id] : 0;

  return (
    <div className="timeline">
      <div className="tl-head">
        <span style={{fontWeight: 700, color: 'var(--text)'}}>Timeline</span>
        <span>{formatTime(total)}</span>
        <span className="grow" />
        <span><Flag size={12} className="flag" /> Click a word to make the next thing appear there</span>
        <Segmented value={zoom} onChange={setZoom} options={[
          {value: 'all', label: <><ZoomOut size={13} /> Whole video</>},
          {value: 'scene', label: <><ZoomIn size={13} /> Words</>},
        ]} />
      </div>
      <div className="tl-scroll" ref={box}>
        <div style={{width: total * ppf, position: 'relative'}}>
          <div className="tl-track" onClick={onTrackClick}>
            {project.scenes.map((s, i) => {
              const tpl = templateById(s.template);
              const w = timings[s.id].durationInFrames * ppf;
              return (
                <div key={s.id} className={`tl-scene${s.id === selected ? ' on' : ''}`} title={`${i + 1}. ${tpl.name}`}
                  style={{left: starts[s.id] * ppf, width: Math.max(2, w - 2), background: CAT_COLORS[tpl.category]}}
                  onClick={(e) => {
                    e.stopPropagation();
                    select(s.id);
                    seek(starts[s.id] + (e.nativeEvent.offsetX / ppf));
                  }}>
                  {w > 50 ? <>{i + 1}. {tpl.name}<div className="d">{formatTime(timings[s.id].durationInFrames)}</div></> : w > 16 ? i + 1 : null}
                </div>
              );
            })}
          </div>
          <div className="tl-words">
            {scene ? words.map((w, i) => {
              const t = times[i];
              if (!t) return null;
              const left = (base + t.start) * ppf;
              const wpx = Math.max(6, (t.end - t.start) * ppf);
              const now = frame >= base + t.start && frame <= base + t.end;
              return (
                <div key={i} className={`tl-word${marked.has(i) ? ' cue' : ''}${now ? ' now' : ''}`}
                  style={{left, width: zoom === 'scene' ? Math.max(wpx, 14) : wpx}}
                  title={`${w.text} · click to ${marked.has(i) ? 'remove the' : 'add a'} reveal point`}
                  onClick={() => update((p) => {
                    const target = p.scenes.find((x) => x.id === scene.id)!;
                    target.narration = toggleMarker(target.narration, i);
                    return p;
                  })}>
                  {zoom === 'scene' ? w.text.replace(/[|]/g, '') : ''}
                </div>
              );
            }) : null}
          </div>
          <div className="playhead" style={{left: frame * ppf}} />
        </div>
      </div>
    </div>
  );
};
