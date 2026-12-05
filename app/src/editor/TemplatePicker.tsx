import {templatesFor, type Category} from '../../../src/templates/specs';
import {Icon, Modal} from '../ui';

const ORDER: Category[] = ['Basics', 'Code & Math', 'AI & ML', 'Talking video'];

export const TemplatePicker = ({title, current, onPick, onClose, kind}: {
  title: string; current?: string; onPick: (id: string) => void; onClose: () => void; kind?: 'animated' | 'talking' | 'story';
}) => {
  const offered = templatesFor(kind);
  return (
    <Modal title={title} onClose={onClose} wide icon={<Icon name="LayoutTemplate" size={22} color="var(--accent)" />}>
      {ORDER.filter((cat) => offered.some((t) => t.category === cat)).map((cat) => (
        <div key={cat}>
          <div className="cat">{cat === 'Talking video' ? 'Graphics' : cat}</div>
          <div className="tpl-grid">
            {offered.filter((t) => t.category === cat).map((t) => (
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
};
