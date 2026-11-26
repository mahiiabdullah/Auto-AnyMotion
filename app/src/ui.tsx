import * as Lucide from 'lucide-react';
import {icons, Loader2, X, type LucideProps} from 'lucide-react';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {THEMES} from '../../src/project/catalog';
import {useToasts} from './state';

export const Icon = ({name, ...props}: {name: string} & LucideProps) => {
  const Cmp = ((Lucide as unknown as Record<string, React.FC<LucideProps>>)[name] ?? (icons as Record<string, React.FC<LucideProps>>)[name] ?? icons.Square);
  return <Cmp {...props} />;
};

export const Spinner = ({size = 16}: {size?: number}) => <Loader2 size={size} className="spin" />;

export const Modal = ({title, onClose, children, footer, wide, icon}: {
  title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; icon?: ReactNode;
}) => {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal>
        <div className="modal-head">
          {icon}
          <h2>{title}</h2>
          <div className="grow" />
          <button className="btn ghost icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
};

export const Toggle = ({on, onChange, label}: {on: boolean; onChange: (v: boolean) => void; label?: ReactNode}) => (
  <label className={`toggle${on ? ' on' : ''}`} onClick={(e) => {
    e.preventDefault();
    onChange(!on);
  }}>
    <span className="track" />
    {label ? <span>{label}</span> : null}
  </label>
);

export const Segmented = <T extends string>({value, options, onChange}: {
  value: T; options: {value: T; label: ReactNode; title?: string}[]; onChange: (v: T) => void;
}) => (
  <div className="seg">
    {options.map((o) => (
      <button key={o.value} type="button" title={o.title} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
        {o.label}
      </button>
    ))}
  </div>
);

export const Field = ({label, help, children}: {label: ReactNode; help?: ReactNode; children: ReactNode}) => (
  <div className="field">
    <span className="label">{label}</span>
    {children}
    {help ? <div className="help">{help}</div> : null}
  </div>
);

export const ThemePicker = ({value, onChange}: {value: string; onChange: (v: any) => void}) => (
  <div className="swatches">
    {THEMES.map((t) => (
      <button key={t.id} type="button" className={`swatch${value === t.id ? ' on' : ''}`} onClick={() => onChange(t.id)}>
        <div className="chips">{t.swatch.map((c) => <span key={c} style={{background: c}} />)}</div>
        <div className="n">{t.name}</div>
      </button>
    ))}
  </div>
);

/** A small menu that opens under its trigger and closes on outside click. */
export const Menu = ({trigger, children, align = 'right'}: {trigger: (open: () => void) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div ref={ref} style={{position: 'relative'}} onClick={(e) => e.stopPropagation()}>
      {trigger(() => setOpen((o) => !o))}
      {open ? (
        <div className="popup" style={{[align]: 0, top: 'calc(100% + 6px)'}}>{children(() => setOpen(false))}</div>
      ) : null}
    </div>
  );
};

export const Toasts = () => {
  const {toasts, dismiss} = useToasts();
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          <Icon name={t.kind === 'success' ? 'CircleCheck' : t.kind === 'error' ? 'CircleAlert' : 'Info'} size={18}
            color={t.kind === 'success' ? 'var(--good)' : t.kind === 'error' ? 'var(--bad)' : 'var(--accent-2)'} />
          <span className="grow">{t.text}</span>
          {t.action ? <button className="btn small" onClick={() => {
            t.action!.run();
            dismiss(t.id);
          }}>{t.action.label}</button> : null}
          <button className="btn ghost icon small" onClick={() => dismiss(t.id)}><X size={14} /></button>
        </div>
      ))}
    </div>
  );
};

/** Plays a short audio file; a second click stops it. */
let current: HTMLAudioElement | null = null;
export const playSound = (url: string, onEnd?: () => void) => {
  current?.pause();
  const audio = new Audio(url);
  current = audio;
  audio.onended = () => onEnd?.();
  void audio.play();
  return () => {
    audio.pause();
    onEnd?.();
  };
};
export const stopSound = () => current?.pause();

export const confirmAction = (text: string) => window.confirm(text);

export const Empty = ({icon, title, text, children}: {icon: string; title: string; text?: string; children?: ReactNode}) => (
  <div className="empty">
    <Icon name={icon} size={42} strokeWidth={1.4} />
    <h3>{title}</h3>
    {text ? <p>{text}</p> : null}
    {children}
  </div>
);

export const Progress = ({value}: {value: number}) => (
  <div className="progress"><div style={{width: `${Math.round(value * 100)}%`}} /></div>
);
