import {useEffect, useState} from 'react';
import {X} from 'lucide-react';
import {api} from './api';
import {useApp} from './state';
import {Icon, Progress, Spinner} from './ui';

/** Running and recently finished jobs, bottom right. */
export const JobTray = ({inEditor = false}: {inEditor?: boolean}) => {
  const jobs = useApp((s) => s.jobs);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 2000);
    return () => clearInterval(t);
  }, []);
  const visible = Object.values(jobs)
    .filter((j) => j.status === 'running' || j.status === 'queued'
      || (j.finished && Date.now() - new Date(j.finished).getTime() < 6000 && j.status !== 'canceled'))
    // The editor shows voicing itself; only failures appear here.
    .filter((j) => !(j.type === 'voice' && inEditor && j.status !== 'failed') && !(j.type === 'voice' && j.status === 'done'))
    .sort((a, b) => a.created.localeCompare(b.created))
    .slice(-4);
  if (!visible.length) return null;
  return (
    <div className={`jobs${inEditor ? ' in-editor' : ''}`}>
      {visible.map((job) => (
        <div key={job.id} className="job">
          <div className="title">
            {job.status === 'running' ? <Spinner /> : job.status === 'queued' ? <Icon name="Clock" size={16} />
              : job.status === 'done' ? <Icon name="CircleCheck" size={16} color="var(--good)" /> : <Icon name="CircleAlert" size={16} color="var(--bad)" />}
            <span className="grow" style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{job.title}</span>
            {job.status === 'running' || job.status === 'queued' ? (
              <button className="btn ghost icon small" title="Cancel" onClick={() => void api.post(`/jobs/${job.id}/cancel`)}><X size={14} /></button>
            ) : null}
          </div>
          <div className="msg" title={job.error ?? job.message}>{job.status === 'failed' ? job.error : job.message}</div>
          {job.status === 'running' || job.status === 'queued' ? <Progress value={job.progress} /> : null}
        </div>
      ))}
    </div>
  );
};
