import {TEMPLATES, type Category} from '../../../src/templates/specs';
import {Icon, Modal} from '../ui';

const ORDER: Category[] = ['Basics', 'Code & Math', 'AI & ML'];

export const TemplatePicker = ({title, current, onPick, onClose}: {
  title: string; current?: string; onPick: (id: string) => void; onClose: () => void;
}) => (
  <Modal title={title} onClose={onClose} wide icon={<Icon name="LayoutTemplate" size={22} color="var(--accent)" />}>
    {ORDER.map((cat) => (
      <div key={cat}>
        <div className="cat">{cat}</div>
        <div className="tpl-grid">
          {TEMPLATES.filter((t) => t.category === cat && !t.hidden).map((t) => (
            <button key={t.id} type="button" className={`tpl${current === t.id ? ' on' : ''}`} onClick={() => onPick(t.id)}>
              <div className="ic"><Icon name={t.icon} size={22} /></div>
              <div className="t">{t.name}</div>
              <div className="d">{t.description}</div>
            </button>
          ))}
        </div>
      </div>
    ))}
  </Modal>
);
