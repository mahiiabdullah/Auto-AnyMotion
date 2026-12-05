import {useEffect, useMemo, useState} from 'react';
import katex from 'katex';
import {ArrowDown, ArrowUp, ImagePlus, Plus, X} from 'lucide-react';
import type {Field} from '../../../src/templates/specs';
import {api, type LibraryFile} from '../api';
import {toast, useEditor} from '../state';
import {Toggle} from '../ui';

type Props = {field: Field; value: unknown; onChange: (v: unknown) => void};

/** Pick a cast member of the story (or nobody). */
const CastSelect = ({value, onChange, empty = 'Nobody / auto'}: {value: unknown; onChange: (v: string) => void; empty?: string}) => {
  const cast = useEditor((s) => s.project?.cast) ?? [];
  const v = String(value ?? '');
  return (
    <select className="select" value={v} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {cast.map((c) => <option key={c.id} value={c.id}>{c.name || c.id}{c.role ? ` · ${c.role}` : ''}</option>)}
      {v && !cast.some((c) => c.id === v) ? <option value={v}>{v} (not in the cast)</option> : null}
    </select>
  );
};

const TexPreview = ({tex}: {tex: string}) => {
  const html = useMemo(() => {
    try {
      return {ok: true, html: katex.renderToString(tex || '\\;', {throwOnError: true})};
    } catch (e) {
      return {ok: false, html: (e as Error).message};
    }
  }, [tex]);
  return html.ok ? (
    <div style={{padding: '8px 10px', background: 'white', color: '#111', borderRadius: 8, marginTop: 6, overflowX: 'auto', fontSize: 18}}
      dangerouslySetInnerHTML={{__html: html.html}} />
  ) : <div className="help" style={{color: 'var(--bad)'}}>{html.html}</div>;
};

/** A text box that keeps what you type and only converts it (to numbers, a matrix…) when you leave it. */
const LooseText = ({value, format, multiline, onChange, placeholder, mono}: {
  value: unknown; format: (v: unknown) => string; multiline?: boolean; onChange: (text: string) => void; placeholder?: string; mono?: boolean;
}) => {
  const [text, setText] = useState(() => format(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(format(value));
  }, [value, focused, format]);
  const common = {
    value: text,
    placeholder,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setText(e.target.value);
      onChange(e.target.value);
    },
  };
  return multiline
    ? <textarea className={`textarea${mono ? ' code' : ''}`} rows={4} {...common} />
    : <input className={`input${mono ? ' mono' : ''}`} {...common} />;
};

const fmtNumbers = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v ?? ''));
const fmtMatrix = (v: unknown) => (Array.isArray(v) ? v.map((r) => (Array.isArray(r) ? r.join('  ') : String(r))).join('\n') : String(v ?? ''));

const ImageField = ({value, onChange}: {value: string; onChange: (v: string) => void}) => {
  const [images, setImages] = useState<LibraryFile[]>([]);
  const load = () => void api.get<{images: LibraryFile[]}>('/library').then((l) => setImages(l.images));
  useEffect(load, []);
  const upload = async (file: File) => {
    try {
      const {path} = await api.upload<{path: string}>('/library/upload?kind=images', file);
      onChange(path);
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  return (
    <div>
      <div className="img-grid" style={{gridTemplateColumns: 'repeat(3, 1fr)', gap: 6}}>
        {images.map((img) => (
          <button key={img.path} type="button" title={img.name} onClick={() => onChange(img.path)}
            style={{padding: 0, border: `2px solid ${value === img.path ? 'var(--accent)' : 'transparent'}`, borderRadius: 10, overflow: 'hidden', background: 'none', cursor: 'pointer'}}>
            <img src={`/${img.path}`} alt={img.name} style={{width: '100%', aspectRatio: '16/10', objectFit: 'cover', display: 'block'}} />
          </button>
        ))}
        <label className="btn" style={{height: 'auto', aspectRatio: '16/10', flexDirection: 'column', gap: 4, fontSize: 12}}>
          <ImagePlus size={18} /> Upload
          <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
        </label>
      </div>
    </div>
  );
};

export const FieldInput = ({field, value, onChange}: Props) => {
  switch (field.type) {
    case 'text':
      return <input className="input" value={String(value ?? '')} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />;
    case 'longtext':
      return <textarea className="textarea" rows={3} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />;
    case 'code':
      return <textarea className="textarea code" rows={9} spellCheck={false} value={String(value ?? '')}
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return;
          e.preventDefault();
          const el = e.currentTarget;
          const {selectionStart: s, selectionEnd: t} = el;
          onChange(`${el.value.slice(0, s)}    ${el.value.slice(t)}`);
          requestAnimationFrame(() => el.setSelectionRange(s + 4, s + 4));
        }}
        onChange={(e) => onChange(e.target.value)} />;
    case 'tex':
      return <><input className="input mono" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} /><TexPreview tex={String(value ?? '')} /></>;
    case 'number':
      return <input className="input" type="number" value={Number(value ?? 0)} min={field.min} max={field.max} step={field.step ?? 1}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />;
    case 'select':
      return (
        <select className="select" value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    case 'cast':
      return <CastSelect value={value} onChange={onChange} />;
    case 'toggle':
      return <Toggle on={Boolean(value)} onChange={onChange} label={field.label} />;
    case 'numbers':
      return <LooseText value={value} format={fmtNumbers} placeholder="1, 2, 3" onChange={onChange} />;
    case 'matrix':
      return <LooseText value={value} format={fmtMatrix} multiline mono placeholder={'1 2\n3 4'} onChange={onChange} />;
    case 'image':
      return <ImageField value={String(value ?? '')} onChange={onChange} />;
    case 'list': {
      const items = Array.isArray(value) ? value.map(String) : [];
      const set = (next: string[]) => onChange(next);
      return (
        <div className="list-edit">
          {items.map((item, i) => (
            <div key={i} className="li">
              <input className="input" value={item} onChange={(e) => set(items.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (!field.max || items.length < field.max)) {
                    e.preventDefault();
                    set([...items.slice(0, i + 1), '', ...items.slice(i + 1)]);
                    requestAnimationFrame(() => (e.currentTarget.parentElement?.nextElementSibling?.querySelector('input') as HTMLInputElement | null)?.focus());
                  }
                }} />
              <button type="button" className="btn ghost icon small" title="Move up" disabled={i === 0}
                onClick={() => set(items.map((x, j) => (j === i - 1 ? items[i] : j === i ? items[i - 1] : x)))}><ArrowUp size={14} /></button>
              <button type="button" className="btn ghost icon small" title="Move down" disabled={i === items.length - 1}
                onClick={() => set(items.map((x, j) => (j === i + 1 ? items[i] : j === i ? items[i + 1] : x)))}><ArrowDown size={14} /></button>
              <button type="button" className="btn ghost icon small" title="Remove" onClick={() => set(items.filter((_, j) => j !== i))}><X size={14} /></button>
            </div>
          ))}
          {!field.max || items.length < field.max ? (
            <button type="button" className="btn small" style={{alignSelf: 'flex-start'}} onClick={() => set([...items, ''])}><Plus size={14} /> Add</button>
          ) : <div className="help">Maximum {field.max}.</div>}
        </div>
      );
    }
    case 'rows': {
      const rows = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
      const cols = field.columns;
      const template = `${cols.map((c) => (c.type === 'number' ? '80px' : c.type === 'select' || c.type === 'cast' ? 'minmax(90px, 1fr)' : '1fr')).join(' ')} 30px`;
      const set = (next: Record<string, unknown>[]) => onChange(next);
      return (
        <div className="table-edit">
          <div className="tr" style={{gridTemplateColumns: template}}>{cols.map((c) => <span key={c.key} className="help" style={{margin: 0}}>{c.label}</span>)}</div>
          {rows.map((row, i) => (
            <div key={i}>
              <div className="tr" style={{gridTemplateColumns: template}}>
                {cols.map((c) => {
                  const put = (v: unknown) => set(rows.map((r, j) => (j === i ? {...r, [c.key]: v} : r)));
                  if (c.type === 'cast') return <CastSelect key={c.key} value={row[c.key]} onChange={put} empty="Extra" />;
                  if (c.type === 'select') {
                    return (
                      <select key={c.key} className="select" value={String(row[c.key] ?? c.options?.[0]?.value ?? '')} onChange={(e) => put(e.target.value)}>
                        {(c.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    );
                  }
                  return (
                    <input key={c.key} className={`input${c.type === 'tex' ? ' mono' : ''}`} type={c.type === 'number' ? 'number' : 'text'} step="any"
                      value={String(row[c.key] ?? '')} onChange={(e) => put(c.type === 'number' ? Number(e.target.value) : e.target.value)} />
                  );
                })}
                <button type="button" className="btn ghost icon small" title="Remove" onClick={() => set(rows.filter((_, j) => j !== i))}><X size={14} /></button>
              </div>
              {cols.some((c) => c.type === 'tex') ? <TexPreview tex={String(row[cols.find((c) => c.type === 'tex')!.key] ?? '')} /> : null}
            </div>
          ))}
          {!field.max || rows.length < field.max ? (
            <button type="button" className="btn small" style={{alignSelf: 'flex-start', justifySelf: 'start'}}
              onClick={() => set([...rows, Object.fromEntries(cols.map((c) => [c.key, c.type === 'number' ? 0 : c.type === 'select' ? c.options?.[0]?.value ?? '' : '']))])}><Plus size={14} /> Add row</button>
          ) : null}
        </div>
      );
    }
  }
};
