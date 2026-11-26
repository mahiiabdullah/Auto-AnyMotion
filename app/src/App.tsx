import {useEffect, useState} from 'react';
import {Clapperboard, Library as LibraryIcon, Settings as SettingsIcon, House} from 'lucide-react';
import {Editor} from './editor/Editor';
import {JobTray} from './JobTray';
import {Home} from './pages/Home';
import {Library} from './pages/Library';
import {Settings} from './pages/Settings';
import {useApp} from './state';
import {Toasts} from './ui';

/** Tiny hash router: #/ , #/video/<slug>/<tab>, #/library, #/settings */
const parse = () => {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return {page: parts[0] ?? 'home', slug: parts[1], tab: parts[2]};
};

export const navigate = (to: string) => {
  location.hash = to;
};

export const App = () => {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    const {loadProjects, loadSettings, loadAi} = useApp.getState();
    void loadProjects();
    void loadSettings();
    void loadAi();
  }, []);
  const nav = [
    {to: '#/', page: 'home', icon: <House size={21} />, label: 'Videos'},
    {to: '#/library', page: 'library', icon: <LibraryIcon size={21} />, label: 'Library'},
  ];
  return (
    <div className="shell">
      <nav className="rail">
        <svg className="logo" viewBox="0 0 40 40">
          <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b6cff" /><stop offset="1" stopColor="#4cc9f0" /></linearGradient></defs>
          <rect width="40" height="40" rx="12" fill="url(#lg)" />
          <path d="M15 12 L29 20 L15 28 Z" fill="white" />
        </svg>
        {nav.map((n) => (
          <a key={n.page} href={n.to} className={route.page === n.page || (n.page === 'home' && route.page === 'video') ? 'active' : ''}>
            {n.icon}<span className="tip">{n.label}</span>
          </a>
        ))}
        {route.page === 'video' ? (
          <a href={location.hash} className="active" style={{opacity: 0.9}}><Clapperboard size={21} /><span className="tip">Editor</span></a>
        ) : null}
        <div className="spacer" />
        <a href="#/settings" className={route.page === 'settings' ? 'active' : ''}><SettingsIcon size={21} /><span className="tip">Settings</span></a>
      </nav>
      <main className="main">
        {route.page === 'video' && route.slug ? <Editor slug={route.slug} tab={route.tab ?? 'edit'} />
          : route.page === 'library' ? <Library />
          : route.page === 'settings' ? <Settings />
          : <Home />}
      </main>
      <JobTray inEditor={route.page === 'video'} />
      <Toasts />
    </div>
  );
};
