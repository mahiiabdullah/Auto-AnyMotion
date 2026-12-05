import {useEffect, useRef, useState} from 'react';
import {Player} from '@remotion/player';
import {Maximize, Pause, Play, Repeat, SkipBack, SkipForward, Volume2, VolumeX} from 'lucide-react';
import {formatTime, FPS, frameSize} from '../../../src/project/timing';
import {StudioVideo} from '../../../src/kit/Video';
import {useEditor} from '../state';
import {useCtx} from './context';

/** The live video preview. Changes show instantly; scenes without voice use an estimated timing. */
export const Preview = ({slug, onFrame, onPlaying}: {slug: string; onFrame: (f: number) => void; onPlaying: (p: boolean) => void}) => {
  const {project, timings, total, player, frame, playing, toggle, seek, starts, current, loopScene, setLoopScene} = useCtx();
  const data = useEditor((s) => s.data);
  const selected = useEditor((s) => s.selected);
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({w: 640, h: 360});
  const [muted, setMuted] = useState(false);
  const comp = frameSize(project);
  const ratio = comp.width / comp.height;

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth - 44;
      const h = el.clientHeight - 70;
      const width = Math.max(ratio < 1 ? 160 : 200, Math.min(w, h * ratio));
      setSize({w: width, h: width / ratio});
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [ratio]);

  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const onF = (e: {detail: {frame: number}}) => onFrame(e.detail.frame);
    const onPlay = () => onPlaying(true);
    const onPause = () => onPlaying(false);
    p.addEventListener('frameupdate', onF);
    p.addEventListener('play', onPlay);
    p.addEventListener('pause', onPause);
    p.addEventListener('ended', onPause);
    return () => {
      p.removeEventListener('frameupdate', onF);
      p.removeEventListener('play', onPlay);
      p.removeEventListener('pause', onPause);
      p.removeEventListener('ended', onPause);
    };
  }, [player, onFrame, onPlaying]);

  const loopScene_ = project.scenes.find((s) => s.id === selected);
  const inFrame = loopScene && loopScene_ ? starts[loopScene_.id] : undefined;
  const outFrame = loopScene && loopScene_ ? starts[loopScene_.id] + timings[loopScene_.id].durationInFrames - 1 : undefined;
  const scene = project.scenes[current];
  const estimated = scene && timings[scene.id]?.estimated;

  return (
    <div className="stage" ref={stage}>
      <div className="player-wrap" style={{width: size.w, height: size.h}}>
        {estimated ? <span className="pill warn estimate" title="This scene has no voice yet; timing is estimated and the preview is silent">No voice yet · estimated timing</span> : null}
        <Player
          ref={player}
          component={StudioVideo}
          inputProps={{slug, project, timings, data}}
          durationInFrames={Math.max(1, total)}
          fps={FPS}
          compositionWidth={comp.width}
          compositionHeight={comp.height}
          style={{width: '100%', height: '100%'}}
          controls={false}
          clickToPlay={false}
          doubleClickToFullscreen
          spaceKeyToPlayOrPause={false}
          loop={loopScene}
          inFrame={inFrame}
          outFrame={outFrame}
          initiallyMuted={false}
          numberOfSharedAudioTags={24}
          acknowledgeRemotionLicense
          errorFallback={({error}) => (
            <div style={{color: '#ff8fa3', padding: 30, font: '600 15px system-ui', background: '#14162b', height: '100%'}}>
              This scene could not be drawn: {error.message}
            </div>
          )}
        />
      </div>
      <div className="controls" style={{width: Math.max(size.w, 420)}}>
        <button className="btn icon" title="Previous scene" onClick={() => {
          const s = project.scenes[Math.max(0, frame - starts[scene?.id ?? ''] > 15 ? current : current - 1)];
          if (s) seek(starts[s.id]);
        }}><SkipBack size={16} /></button>
        <button className="btn primary icon" title="Play / pause (Space)" onClick={toggle}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
        <button className="btn icon" title="Next scene" onClick={() => {
          const s = project.scenes[current + 1];
          if (s) seek(starts[s.id]);
        }}><SkipForward size={16} /></button>
        <span className="time">{formatTime(frame)} / {formatTime(total)}</span>
        <input type="range" min={0} max={Math.max(1, total - 1)} value={frame} onChange={(e) => seek(Number(e.target.value))} style={{flex: 1}} />
        <button className={`btn icon${loopScene ? ' good' : ''}`} title="Loop the selected scene" onClick={() => setLoopScene(!loopScene)}><Repeat size={16} /></button>
        <button className="btn icon" title={muted ? 'Unmute' : 'Mute'} onClick={() => {
          if (muted) player.current?.unmute();
          else player.current?.mute();
          setMuted(!muted);
        }}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
        <button className="btn icon" title="Full screen" onClick={() => player.current?.requestFullscreen()}><Maximize size={16} /></button>
      </div>
    </div>
  );
};
