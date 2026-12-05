import {useMemo, useState} from 'react';
import {Copy, FolderOpen, MoreHorizontal, Plus, Search, Sparkles, Trash2} from 'lucide-react';
import {THEMES} from '../../../src/project/catalog';
import {api, formatSeconds, timeAgo, type Summary} from '../api';
import {navigate} from '../App';
import {toast, useApp} from '../state';
import {Empty, Menu, Spinner, confirmAction} from '../ui';
import {NewVideo} from './NewVideo';

export const STATUS: Record<Summary['status'], {label: string; cls: string}> = {
  script: {label: 'Script', cls: ''},
  voice: {label: 'Voicing', cls: 'warn'},
  ready: {label: 'Voiced', cls: 'accent'},
  draft: {label: 'Draft rendered', cls: 'accent'},
  final: {label: 'Final ready', cls: 'good'},
};

const Thumb = ({v}: {v: Summary}) => {
  const theme = THEMES.find((t) => t.id === v.theme) ?? THEMES[0];
  return v.thumbnail ? (
    <div className="thumb" style={{backgroundImage: `url(${v.thumbnail})`}}><span className="dur">{formatSeconds(v.seconds)}</span></div>
  ) : (
    <div className="thumb" style={{background: `radial-gradient(circle at 30% 20%, ${theme.swatch[1]}55, transparent 55%), radial-gradient(circle at 80% 90%, ${theme.swatch[2]}55, transparent 50%), ${theme.swatch[0]}`}}>
      <div className="ph">{v.title}</div>
      <span className="dur">{formatSeconds(v.seconds)}</span>
    </div>
  );
};

export const Home = () => {
  const projects = useApp((s) => s.projects);
  const ai = useApp((s) => s.ai);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const shown = useMemo(() => (projects ?? []).filter((p) => p.title.toLowerCase().includes(query.toLowerCase())), [projects, query]);

  const duplicate = async (slug: string) => {
    try {
      await api.post(`/projects/${slug}/duplicate`);
      toast('Video duplicated', 'success');
      void useApp.getState().loadProjects();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  const remove = async (v: Summary) => {
    if (!confirmAction(`Move "${v.title}" to the trash folder (videos/.trash)?`)) return;
    await api.del(`/projects/${v.slug}`);
    toast('Moved to videos/.trash', 'success');
    void useApp.getState().loadProjects();
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Your videos</h1>
          <div className="sub">{projects ? `${projects.length} video${projects.length === 1 ? '' : 's'}` : 'Loading…'}</div>
        </div>
        <div className="grow" />
        {ai ? (
          <span className={`pill ${ai.active ? 'good' : 'warn'}`} title="AI helper" style={{cursor: 'pointer'}} onClick={() => navigate('#/settings')}>
            <Sparkles size={13} /> {ai.active === 'puku' ? `AI: Puku (${ai.puku.model})` : ai.active === 'gemini' ? 'AI: Gemini' : ai.active === 'local' ? `AI: ${ai.local.model} (local)` : 'AI: not set up'}
          </span>
        ) : null}
        <div className="row" style={{position: 'relative'}}>
          <Search size={16} style={{position: 'absolute', left: 11, color: 'var(--faint)'}} />
          <input className="input" style={{paddingLeft: 34, width: 220}} placeholder="Search videos" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button className="btn primary big" onClick={() => setCreating(true)}><Plus size={18} /> New video</button>
      </div>

      {!projects ? (
        <div className="empty"><Spinner size={28} /></div>
      ) : !projects.length ? (
        <Empty icon="Clapperboard" title="Make your first video" text="Start from a topic, paste a script, or begin with a blank video.">
          <button className="btn primary big" onClick={() => setCreating(true)}><Plus size={18} /> New video</button>
        </Empty>
      ) : (
        <div className="grid">
          <button className="new-card" onClick={() => setCreating(true)}>
            <div style={{textAlign: 'center'}}><Plus size={34} /><div style={{fontWeight: 800, marginTop: 8}}>New video</div></div>
          </button>
          {shown.map((v) => (
            <div key={v.slug} className="vcard" onClick={() => navigate(`#/video/${v.slug}`)}>
              <Thumb v={v} />
              <div className="body">
                <div className="name" title={v.title}>{v.title}</div>
                <div className="meta">
                  <span className={`pill ${STATUS[v.status].cls}`}>{STATUS[v.status].label}</span>
                  <span>{v.scenes} scene{v.scenes === 1 ? '' : 's'}</span>
                  <span>·</span>
                  <span>{timeAgo(v.updated)}</span>
                  {v.custom ? <span className="pill" title="Has hand-coded scenes">Code</span> : null}
                  {v.kind === 'talking' ? <span className="pill accent" title="Built on a recording of a speaker">Talking</span> : null}
                  {v.kind === 'story' ? <span className="pill accent" title="Drawn characters act out a story">Story</span> : null}
                  {v.language && v.language !== 'en' ? <span className="pill">{v.language === 'bn' ? 'বাংলা' : 'हिन्दी'}</span> : null}
                </div>
              </div>
              <div className="menu">
                <Menu trigger={(open) => <button className="btn icon small" onClick={open}><MoreHorizontal size={16} /></button>}>
                  {(close) => (
                    <>
                      {!v.custom ? <button onClick={() => { close(); void duplicate(v.slug); }}><Copy size={15} /> Duplicate</button> : null}
                      <button onClick={() => { close(); void api.post(`/projects/${v.slug}/open`, {what: 'out'}); }}><FolderOpen size={15} /> Show exports folder</button>
                      <hr />
                      <button className="danger" onClick={() => { close(); void remove(v); }}><Trash2 size={15} /> Delete</button>
                    </>
                  )}
                </Menu>
              </div>
            </div>
          ))}
        </div>
      )}
      {creating ? <NewVideo onClose={() => setCreating(false)} /> : null}
    </div>
  );
};
