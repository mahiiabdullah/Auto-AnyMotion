import {useState} from 'react';
import {CircleCheck, Images, LayoutDashboard, Mic, Play, ScanSearch, TriangleAlert} from 'lucide-react';
import {stepFrames, formatTime} from '../../../src/project/timing';
import {normalizeProps, templateById} from '../../../src/templates/specs';
import {planScene} from '../../../src/kit/Video';
import {startJob, useApp, useEditor} from '../state';
import {Modal, Progress, Toggle} from '../ui';
import {useCtx} from './context';

type LayoutIssue = {sceneId: string; index: number; frame: number; text: string};

const W = 1920;
const H = 1080;

/**
 * Step through the preview at every reveal point and measure on-screen boxes:
 * text overlapping text, the captions or the host, and anything off screen.
 */
const useLayoutScan = () => {
  const {project, timings, starts, player, seek} = useCtx();
  const [state, setState] = useState<{running: boolean; progress: number; issues: LayoutIssue[] | null}>({running: false, progress: 0, issues: null});
  const run = async () => {
    const p = player.current;
    const root = p?.getContainerNode();
    if (!p || !root) return;
    p.pause();
    const shots = project.scenes.flatMap((scene, index) => {
      const t = timings[scene.id];
      const props = normalizeProps(scene.template, scene.props);
      const steps = scene.template === 'custom' ? Object.values(t.cues) : stepFrames(t, templateById(scene.template).steps(props));
      const local = [...new Set([...steps.map((f) => Math.min(f + 25, t.durationInFrames - 1)), t.durationInFrames - 12])];
      return local.map((f) => ({scene, index, frame: starts[scene.id] + f}));
    });
    setState({running: true, progress: 0, issues: null});
    const issues: LayoutIssue[] = [];
    const seen = new Set<string>();
    for (const [i, shot] of shots.entries()) {
      seek(shot.frame);
      await new Promise((r) => setTimeout(r, 140));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const frameBox = root.getBoundingClientRect();
      const sx = W / frameBox.width;
      const sy = H / frameBox.height;
      const boxes = [...root.querySelectorAll<HTMLElement>('[data-box]')]
        .filter((el) => Number(getComputedStyle(el).opacity) > 0.3)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {el, kind: el.dataset.box || 'content', x0: (r.left - frameBox.left) * sx, y0: (r.top - frameBox.top) * sy,
            x1: (r.right - frameBox.left) * sx, y1: (r.bottom - frameBox.top) * sy};
        })
        .filter((b) => b.x1 - b.x0 > 4 && b.y1 - b.y0 > 4);
      if (shot.scene.template !== 'custom') {
        const {host} = planScene(shot.scene);
        if (host) {
          const cx = 960 + host.x * 122.3;
          const w = 2.4 * host.scale * 122.3;
          boxes.push({el: root, kind: 'host', x0: cx - w / 2, x1: cx + w / 2, y0: 950 - 3.3 * host.scale * 122.3, y1: 950});
        }
      }
      const report = (text: string) => {
        const key = `${shot.scene.id}|${text}`;
        if (seen.has(key)) return;
        seen.add(key);
        issues.push({sceneId: shot.scene.id, index: shot.index, frame: shot.frame, text});
      };
      for (const b of boxes) {
        if (b.kind === 'host') continue;
        if (b.x0 < -6 || b.y0 < -6 || b.x1 > W + 6 || b.y1 > H + 6) report('Something reaches past the edge of the screen');
      }
      for (let a = 0; a < boxes.length; a++) {
        for (let b = a + 1; b < boxes.length; b++) {
          const A = boxes[a];
          const B = boxes[b];
          if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
          const ix = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0);
          const iy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
          if (ix <= 0 || iy <= 0) continue;
          const small = Math.min((A.x1 - A.x0) * (A.y1 - A.y0), (B.x1 - B.x0) * (B.y1 - B.y0));
          if ((ix * iy) / small < 0.06) continue;
          const kinds = [A.kind, B.kind];
          report(kinds.includes('captions') ? 'Text sits under the captions'
            : kinds.includes('host') ? 'Text overlaps the host' : 'Two text boxes overlap');
        }
      }
      setState((s) => ({...s, progress: (i + 1) / shots.length}));
    }
    setState({running: false, progress: 1, issues});
  };
  return {...state, run};
};

export const ReviewPanel = ({slug}: {slug: string}) => {
  const {project, starts, seek, playFrom} = useCtx();
  const {selected, update, stills, check, built} = useEditor();
  const jobs = useApp((s) => s.jobs);
  const scan = useLayoutScan();
  const [zoom, setZoom] = useState<string | null>(null);
  const running = (type: string) => Object.values(jobs).find((j) => j.slug === slug && j.type === type && (j.status === 'running' || j.status === 'queued'));
  const stillsJob = running('stills');
  const checkJob = running('check');
  const scene = project.scenes.find((s) => s.id === selected);
  const index = project.scenes.findIndex((s) => s.id === selected);
  const issuesFor = (id: string) => check?.scenes.find((s) => s.sceneId === id)?.issues ?? [];
  const totalIssues = check?.scenes.reduce((n, s) => n + s.issues.length, 0) ?? 0;
  const approved = project.scenes.filter((s) => s.approved).length;
  const unvoiced = project.scenes.filter((s) => !built[s.id]).length;

  return (
    <>
      <div className="panel-head"><h3>Review</h3><div className="grow" /><span className="pill good">{approved}/{project.scenes.length} approved</span></div>
      <div className="scroll insp">
        {scene ? (
          <div className="export-card">
            <h4>Scene {index + 1}</h4>
            <Toggle on={Boolean(scene.approved)} label="Approved: this scene looks and sounds right"
              onChange={(v) => update((p) => {
                p.scenes.find((s) => s.id === scene.id)!.approved = v;
                return p;
              })} />
            <textarea className="textarea" rows={2} style={{marginTop: 10}} placeholder="Notes for this scene…" value={scene.notes ?? ''}
              onChange={(e) => update((p) => {
                p.scenes.find((s) => s.id === scene.id)!.notes = e.target.value;
                return p;
              }, `notes-${scene.id}`)} />
            <div className="row" style={{marginTop: 8}}>
              <button className="btn small" onClick={() => playFrom(starts[scene.id])}><Play size={13} /> Play from here</button>
            </div>
          </div>
        ) : null}

        <div className="export-card">
          <h4><LayoutDashboard size={17} /> Layout check</h4>
          <p className="help" style={{marginTop: 0}}>Steps through every reveal point and looks for overlapping text, text under the captions or the host, and anything off screen.</p>
          {scan.running ? <Progress value={scan.progress} /> : (
            <button className="btn small" onClick={() => void scan.run()}><ScanSearch size={14} /> Scan layout</button>
          )}
          {scan.issues ? (
            scan.issues.length ? (
              <div style={{marginTop: 10}}>
                {scan.issues.map((issue, i) => (
                  <div key={i} className="issue">
                    <TriangleAlert size={14} color="var(--warn)" />
                    <span className="grow">Scene {issue.index + 1}: {issue.text}</span>
                    <button className="btn ghost small" onClick={() => {
                      useEditor.getState().select(issue.sceneId);
                      seek(issue.frame);
                    }}>Show</button>
                  </div>
                ))}
              </div>
            ) : <p style={{color: 'var(--good)', marginBottom: 0}}><CircleCheck size={14} /> No layout problems found.</p>
          ) : null}
        </div>

        <div className="export-card">
          <h4><Mic size={17} /> Pronunciation check</h4>
          <p className="help" style={{marginTop: 0}}>Listens to the voice with a speech recognizer and lists words that may sound wrong.
            {unvoiced ? ` ${unvoiced} scene(s) will be voiced first.` : ''}</p>
          {checkJob ? <><div className="help">{checkJob.message}</div><Progress value={checkJob.progress} /></> : (
            <button className="btn small" onClick={() => void startJob(`/projects/${slug}/check`)}><Mic size={14} /> Check pronunciation</button>
          )}
          {check && !checkJob ? (
            <div style={{marginTop: 10}}>
              <div className="help">Checked {new Date(check.checked).toLocaleString()} · {totalIssues} possible problem{totalIssues === 1 ? '' : 's'}</div>
              {check.scenes.flatMap((s) => s.issues.map((issue, i) => {
                const idx = project.scenes.findIndex((x) => x.id === s.sceneId);
                if (idx < 0) return null;
                return (
                  <div key={`${s.sceneId}-${i}`} className="issue">
                    <span className="grow">Scene {idx + 1}: “<b>{issue.expected}</b>” sounded like “{issue.heard}”</span>
                    <button className="btn ghost small" onClick={() => {
                      useEditor.getState().select(s.sceneId);
                      playFrom(starts[s.sceneId] + Math.max(0, issue.frame - 15), starts[s.sceneId] + issue.frame + 60);
                    }}><Play size={12} /> Listen</button>
                  </div>
                );
              }))}
              {totalIssues ? <p className="help">To fix a word, spell it the way it sounds in the narration (e.g. “sequel” for SQL). The check can also flag words that are fine.</p> : null}
            </div>
          ) : null}
        </div>

        <div className="export-card">
          <h4><Images size={17} /> Still frames</h4>
          <p className="help" style={{marginTop: 0}}>Renders real frames with the final renderer: the most faithful way to check 3D scenes.</p>
          {stillsJob ? <><div className="help">{stillsJob.message}</div><Progress value={stillsJob.progress} /></> : (
            <div className="row">
              <button className="btn small" onClick={() => void startJob(`/projects/${slug}/stills`)}><Images size={14} /> All scenes</button>
              {scene ? <button className="btn small" onClick={() => void startJob(`/projects/${slug}/stills`, {sceneId: scene.id})}>Selected scene</button> : null}
            </div>
          )}
          {stills.length ? (
            <div className="stills" style={{marginTop: 10}}>
              {stills.filter((s) => !scene || s.sceneId === scene.id).map((s) => (
                <img key={s.url} src={s.url} alt={`Frame ${s.frame}`} title={`${formatTime(s.frame)} into the scene`} onClick={() => setZoom(s.url)} />
              ))}
            </div>
          ) : null}
          {stills.length && scene && !stills.some((s) => s.sceneId === scene.id) ? <p className="help">No stills for this scene yet.</p> : null}
        </div>
      </div>
      {zoom ? <Modal title="Still frame" wide onClose={() => setZoom(null)}><div className="zoom"><img src={zoom} alt="" /></div></Modal> : null}
    </>
  );
};
