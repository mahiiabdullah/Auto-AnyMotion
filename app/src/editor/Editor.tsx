import {Video} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {PlayerRef} from '@remotion/player';
import {ArrowLeft, Check, CircleAlert, Download, Eye, Mic, PencilRuler, Redo2, Undo2} from 'lucide-react';
import {resolveTimings, sceneStarts, totalFrames} from '../../../src/project/timing';
import {navigate} from '../App';
import {staleIds} from '../narration';
import {startJob, toast, useApp, useEditor} from '../state';
import {Spinner} from '../ui';
import {Ctx, type EditorCtx} from './context';
import {ExportPanel} from './Export';
import {Inspector} from './Inspector';
import {Preview} from './Preview';
import {ReviewPanel} from './Review';
import {SceneList} from './SceneList';
import {Timeline} from './Timeline';

const SaveState = () => {
  const state = useEditor((s) => s.saveState);
  return (
    <span className="save" title="Changes save automatically">
      {state === 'saving' || state === 'unsaved' ? <><Spinner size={12} /> Saving…</>
        : state === 'error' ? <><CircleAlert size={13} color="var(--bad)" /> Not saved</>
        : <><Check size={13} /> Saved</>}
    </span>
  );
};

export const Editor = ({slug, tab}: {slug: string; tab: string}) => {
  const {project, built, open, close, update, undo, redo, past, future, selected} = useEditor();
  const jobs = useApp((s) => s.jobs);
  const player = useRef<PlayerRef | null>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loopScene, setLoopScene] = useState(false);
  const stopAt = useRef<number | null>(null);

  useEffect(() => {
    open(slug).catch((e) => {
      toast(`Could not open the video: ${(e as Error).message}`, 'error');
      navigate('#/');
    });
    return () => close();
  }, [slug, open, close]);

  const timings = useMemo(() => (project ? resolveTimings(project, built) : {}), [project, built]);
  const starts = useMemo(() => (project ? sceneStarts(project, timings) : {}), [project, timings]);
  const total = useMemo(() => (project ? totalFrames(project, timings) : 1), [project, timings]);

  const seek = useCallback((f: number) => {
    const target = Math.max(0, Math.min(total - 1, Math.round(f)));
    player.current?.seekTo(target);
    setFrame(target);
  }, [total]);
  const toggle = useCallback(() => {
    stopAt.current = null;
    player.current?.toggle();
  }, []);
  const showScene = useCallback((id: string) => seek((starts[id] ?? 0) + 12), [seek, starts]);
  const playFrom = useCallback((from: number, to?: number) => {
    seek(from);
    stopAt.current = to ?? null;
    player.current?.play();
  }, [seek]);

  const onFrame = useCallback((f: number) => {
    setFrame(f);
    if (stopAt.current !== null && f >= stopAt.current) {
      stopAt.current = null;
      player.current?.pause();
    }
  }, []);

  const current = useMemo(() => {
    if (!project) return 0;
    let index = 0;
    project.scenes.forEach((s, i) => {
      if (frame >= starts[s.id]) index = i;
    });
    return index;
  }, [project, starts, frame]);

  // Keyboard shortcuts (ignored while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey && !typing) {
        e.preventDefault();
        undo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) && !typing) {
        e.preventDefault();
        redo();
      } else if (!typing && e.code === 'Space') {
        e.preventDefault();
        toggle();
      } else if (!typing && project && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        const i = project.scenes.findIndex((s) => s.id === selected);
        const next = project.scenes[Math.max(0, Math.min(project.scenes.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) {
          useEditor.getState().select(next.id);
          showScene(next.id);
        }
      } else if (!typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        seek(frame + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 30 : 5));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, toggle, project, selected, seek, showScene, frame]);

  if (!project) {
    return <div className="empty"><Spinner size={28} /><p>Opening…</p></div>;
  }

  const ctx: EditorCtx = {project, timings, starts, total, player, frame, playing, seek, showScene, toggle, playFrom, current, loopScene, setLoopScene};
  const stale = staleIds(project, built);
  const voicing = Object.values(jobs).some((j) => j.slug === slug && j.type === 'voice' && (j.status === 'running' || j.status === 'queued'));
  const tabs = [
    {id: 'edit', label: 'Edit', icon: <PencilRuler size={15} />},
    {id: 'review', label: 'Review', icon: <Eye size={15} />},
    {id: 'export', label: 'Export', icon: <Download size={15} />},
  ];

  return (
    <Ctx.Provider value={ctx}>
      <div className="editor">
        <div className="ebar">
          <button className="btn ghost icon" title="All videos" onClick={() => navigate('#/')}><ArrowLeft size={18} /></button>
          <input className="title-input" value={project.title} aria-label="Video title"
            onChange={(e) => update((p) => ({...p, title: e.target.value}), 'title')} />
          <SaveState />
          <div className="row" style={{gap: 2, marginLeft: 6}}>
            <button className="btn ghost icon small" title="Undo (Ctrl+Z)" disabled={!past.length} onClick={undo}><Undo2 size={16} /></button>
            <button className="btn ghost icon small" title="Redo (Ctrl+Y)" disabled={!future.length} onClick={redo}><Redo2 size={16} /></button>
          </div>
          <div className="grow" />
          {project.kind === 'talking' ? (
            <span className="pill accent" title="Built on your recording; the speaker's own voice is used"><Video size={12} /> Talking video</span>
          ) : stale.length ? (
            <button className="btn small" disabled={voicing} title="Make the real voice for changed scenes"
              onClick={() => void startJob(`/projects/${slug}/voice`)}>
              {voicing ? <Spinner size={14} /> : <Mic size={14} />} {voicing ? 'Voicing…' : `Voice ${stale.length} scene${stale.length === 1 ? '' : 's'}`}
            </button>
          ) : <span className="pill good"><Mic size={12} /> Voice ready</span>}
          <div className="tabs">
            {tabs.map((t) => (
              <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => navigate(`#/video/${slug}/${t.id}`)}>{t.icon}{t.label}</button>
            ))}
          </div>
        </div>
        <div className="ebody">
          <div className="left"><SceneList mode={tab === 'review' ? 'review' : 'edit'} /></div>
          <div className="center">
            <Preview slug={slug} onFrame={onFrame} onPlaying={setPlaying} />
            <Timeline />
          </div>
          <div className="right">
            {tab === 'review' ? <ReviewPanel slug={slug} /> : tab === 'export' ? <ExportPanel slug={slug} /> : <Inspector slug={slug} />}
          </div>
        </div>
      </div>
    </Ctx.Provider>
  );
};

