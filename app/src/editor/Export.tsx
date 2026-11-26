import {useEffect, useState} from 'react';
import {Clapperboard, Copy, Download, FileText, FolderOpen, Image as ImageIcon, Rocket, X} from 'lucide-react';
import {FPS} from '../../../src/project/timing';
import {api} from '../api';
import {staleIds} from '../narration';
import {startJob, toast, useApp, useEditor} from '../state';
import {Progress, Spinner} from '../ui';
import {useCtx} from './context';

const size = (bytes: number) => (bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`);
const minutes = (s: number) => (s < 90 ? `${Math.max(10, Math.round(s / 10) * 10)} seconds` : `${Math.round(s / 60)} minutes`);

export const ExportPanel = ({slug}: {slug: string}) => {
  const {project, total} = useCtx();
  const {exports, built, summary} = useEditor();
  const jobs = useApp((s) => s.jobs);
  const settings = useApp((s) => s.settings);
  const [chapters, setChapters] = useState('');
  const [watching, setWatching] = useState<string | null>(null);
  const render = Object.values(jobs).find((j) => j.slug === slug && j.lane === 'render' && (j.status === 'running' || j.status === 'queued'));
  const videos = exports.filter((f) => f.name.endsWith('.mp4'));
  const thumb = exports.find((f) => f.name === 'thumbnail.jpg');
  const srt = exports.find((f) => f.name.endsWith('.srt'));
  const chaptersFile = exports.find((f) => f.name === 'chapters.txt');
  const stale = staleIds(project, built).length;
  const approved = project.scenes.filter((s) => s.approved).length;
  const seconds = total / FPS;
  // Measured on this PC: about 0.04 s per frame for drafts and 0.06 for final renders, at 4 workers.
  const speed = 4 / (settings?.render.concurrency ?? 4);

  useEffect(() => {
    if (chaptersFile) void fetch(chaptersFile.url).then((r) => r.text()).then(setChapters);
  }, [chaptersFile?.url]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (quality: 'draft' | 'final') => void startJob(`/projects/${slug}/render`, {quality}).catch((e) => toast((e as Error).message, 'error'));
  const open = (what: string, file?: string) => void api.post(`/projects/${slug}/open`, {what, file});
  const latest = videos.find((v) => v.name === watching) ?? videos[0];

  return (
    <>
      <div className="panel-head"><h3>Export</h3><div className="grow" />
        <button className="btn small ghost" onClick={() => open('out')}><FolderOpen size={14} /> Open folder</button></div>
      <div className="scroll insp">
        <div className="export-card">
          <h4>Before you render</h4>
          <div className="status-line" style={{marginTop: 4}}>
            <span className={`pill ${stale ? 'warn' : 'good'}`}>{stale ? `${stale} scene(s) still need a voice (done automatically)` : 'All scenes voiced'}</span>
            <span className={`pill ${approved === project.scenes.length ? 'good' : ''}`}>{approved}/{project.scenes.length} approved</span>
            {summary?.custom ? <span className="pill">Has code scenes</span> : null}
          </div>
        </div>

        {render ? (
          <div className="export-card" style={{borderColor: 'var(--accent)'}}>
            <h4><Spinner /> {render.title}</h4>
            <div className="help" style={{margin: '4px 0 8px'}}>{render.message}</div>
            <Progress value={render.progress} />
            <button className="btn small" style={{marginTop: 10}} onClick={() => void api.post(`/jobs/${render.id}/cancel`)}><X size={13} /> Cancel</button>
          </div>
        ) : (
          <>
            <div className="export-card">
              <h4><Clapperboard size={17} /> Draft</h4>
              <p className="help" style={{marginTop: 0}}>Half size (960×540) to watch and check. About {minutes(total * 0.04 * speed + 20)}.</p>
              <button className="btn" onClick={() => go('draft')}><Clapperboard size={15} /> Render draft</button>
            </div>
            <div className="export-card">
              <h4><Rocket size={17} /> Final video</h4>
              <p className="help" style={{marginTop: 0}}>1920×1080, 30 fps, high quality MP4 with captions file, chapters and thumbnail.
                {' '}About {minutes(total * 0.065 * speed + 30)} for {Math.round(seconds)} seconds of video.</p>
              <button className="btn primary" onClick={() => go('final')}><Rocket size={15} /> Render final video</button>
            </div>
          </>
        )}

        {latest ? (
          <div className="export-card">
            <h4>Watch</h4>
            <video key={latest.url} className="preview" src={latest.url} controls preload="metadata" />
            {videos.map((v) => (
              <div key={v.name} className="file">
                <Clapperboard size={15} />
                <span className="nm" title={v.name}>{v.name.endsWith('-draft.mp4') ? 'Draft' : 'Final'} · {size(v.size)}<span className="faint"> · {new Date(v.modified).toLocaleString(undefined, {dateStyle: 'short', timeStyle: 'short'})}</span></span>
                <button className="btn ghost icon small" title="Watch here" onClick={() => setWatching(v.name)}>▶</button>
                <a className="btn ghost icon small" title="Save a copy" href={`${v.url}&download`}><Download size={14} /></a>
                <button className="btn ghost icon small" title="Show in folder" onClick={() => open('file', v.name)}><FolderOpen size={14} /></button>
              </div>
            ))}
          </div>
        ) : null}

        <div className="export-card">
          <h4><ImageIcon size={17} /> Thumbnail</h4>
          {thumb ? <img src={thumb.url} alt="Thumbnail" style={{width: '100%', borderRadius: 10, marginBottom: 8}} /> : <p className="help" style={{marginTop: 0}}>Made from the first scene. Also made with every final render.</p>}
          <div className="row">
            <button className="btn small" onClick={() => void startJob(`/projects/${slug}/thumbnail`)}><ImageIcon size={14} /> {thumb ? 'Make again' : 'Make thumbnail'}</button>
            {thumb ? <a className="btn small ghost" href={`${thumb.url}&download`}><Download size={14} /> Save</a> : null}
          </div>
        </div>

        {chaptersFile || srt ? (
          <div className="export-card">
            <h4><FileText size={17} /> Chapters and captions</h4>
            {chapters ? (
              <>
                <pre className="copy">{chapters}</pre>
                <button className="btn small" style={{marginTop: 8}} onClick={() => {
                  void navigator.clipboard.writeText(chapters);
                  toast('Copied. Paste it into the YouTube description.', 'success');
                }}><Copy size={14} /> Copy for YouTube</button>
              </>
            ) : null}
            {srt ? (
              <div className="file" style={{marginTop: 10}}>
                <FileText size={15} /><span className="nm">{srt.name} · captions file for YouTube</span>
                <a className="btn ghost icon small" href={`${srt.url}&download`} title="Save"><Download size={14} /></a>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
};
