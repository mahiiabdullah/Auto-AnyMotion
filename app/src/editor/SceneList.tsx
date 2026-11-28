import {useState} from 'react';
import {DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent} from '@dnd-kit/core';
import {SortableContext, arrayMove, useSortable, verticalListSortingStrategy} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {CircleCheck, Copy, Plus, Trash2} from 'lucide-react';
import {newScene, newSceneId} from '../../../src/project/catalog';
import {formatTime} from '../../../src/project/timing';
import {LAYOUTS} from '../../../src/talking/look';
import {formatSeconds} from '../api';
import type {ProjectScene} from '../../../src/project/types';
import {templateById} from '../../../src/templates/specs';
import {isStale, wordsOf} from '../narration';
import {useEditor} from '../state';
import {Icon, confirmAction} from '../ui';
import {useCtx} from './context';
import {TemplatePicker} from './TemplatePicker';

const label = (scene: ProjectScene) => {
  const p = scene.props as Record<string, unknown>;
  const fromProps = [p.title, p.text, p.sentence, p.caption].find((v) => typeof v === 'string' && v.trim()) as string | undefined;
  return scene.chapter || fromProps || templateById(scene.template).name;
};

const Item = ({scene, index, mode}: {scene: ProjectScene; index: number; mode: 'edit' | 'review'}) => {
  const {timings, showScene, current, project} = useCtx();
  const {selected, select, update, built, check} = useEditor();
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} = useSortable({id: scene.id});
  const tpl = templateById(scene.template);
  const stale = isStale(scene, project, built);
  const issues = check?.scenes.find((s) => s.sceneId === scene.id)?.issues.length ?? 0;
  const words = wordsOf(scene.narration).map((w) => w.text).join(' ');
  const talking = project.kind === 'talking';
  const layout = LAYOUTS.find((l) => l.id === (scene.layout ?? 'right'));
  return (
    <div ref={setNodeRef} style={{transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 5 : undefined, opacity: isDragging ? 0.85 : 1}}
      className={`scene-item${selected === scene.id ? ' on' : ''}${current === index ? ' playing' : ''}`}
      onClick={() => {
        select(scene.id);
        showScene(scene.id);
      }} {...attributes}>
      <span className="grip" {...listeners} title="Drag to reorder" />
      <span className="n">{index + 1}</span>
      <span className="ic" {...listeners}><Icon name={tpl.icon} size={17} /></span>
      <div className="txt">
        <div className="t1">{talking ? `${layout?.name} · ${tpl.name}` : label(scene)}</div>
        <div className="t2">{words || <i>No narration</i>}</div>
      </div>
      <div className="side">
        <span>{formatTime(timings[scene.id]?.durationInFrames ?? 0)}</span>
        {talking && mode === 'edit' ? (
          <span className="mono faint" title="Where this beat starts in your video">@{formatSeconds(scene.clip?.start ?? 0)}</span>
        ) : mode === 'review' ? (
          scene.approved ? <CircleCheck size={14} color="var(--good)" />
            : issues ? <span className="dot" style={{background: 'var(--warn)'}} title={`${issues} pronunciation issue(s)`} /> : <span className="dot" style={{background: 'var(--line-2)'}} />
        ) : (
          <span className="dot" title={stale ? 'Voice not made yet' : 'Voice ready'} style={{background: stale ? 'var(--warn)' : 'var(--good)'}} />
        )}
      </div>
      {mode === 'edit' ? (
        <div className="acts">
          <button className="btn ghost icon small" title="Duplicate" onClick={(e) => {
            e.stopPropagation();
            update((p) => {
              const i = p.scenes.findIndex((s) => s.id === scene.id);
              p.scenes.splice(i + 1, 0, {...structuredClone(scene), id: newSceneId(), approved: false});
              return p;
            });
          }}><Copy size={14} /></button>
          <button className="btn ghost icon small danger" title="Delete" onClick={(e) => {
            e.stopPropagation();
            if (!confirmAction(talking ? 'Cut this beat out of the video? Its part of the recording is removed. You can undo with Ctrl+Z.'
              : 'Delete this scene? You can undo with Ctrl+Z.')) return;
            update((p) => ({...p, scenes: p.scenes.filter((s) => s.id !== scene.id)}));
          }}><Trash2 size={14} /></button>
        </div>
      ) : null}
    </div>
  );
};

export const SceneList = ({mode}: {mode: 'edit' | 'review'}) => {
  const {project, showScene} = useCtx();
  const {update, selected, select} = useEditor();
  const [adding, setAdding] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, {activationConstraint: {distance: 6}}));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    update((p) => {
      const from = p.scenes.findIndex((s) => s.id === e.active.id);
      const to = p.scenes.findIndex((s) => s.id === e.over!.id);
      return {...p, scenes: arrayMove(p.scenes, from, to)};
    });
  };
  const add = (template: string) => {
    setAdding(false);
    const scene = newScene(template);
    update((p) => {
      const i = p.scenes.findIndex((s) => s.id === selected);
      p.scenes.splice(i < 0 ? p.scenes.length : i + 1, 0, scene);
      return p;
    });
    select(scene.id);
    setTimeout(() => showScene(scene.id), 80);
  };
  const approved = project.scenes.filter((s) => s.approved).length;
  const talking = project.kind === 'talking';
  return (
    <>
      <div className="panel-head">
        <h3>{talking ? 'Beats' : 'Scenes'}</h3>
        <span className="pill">{project.scenes.length}</span>
        {mode === 'review' ? <span className="pill good" title="Approved scenes">{approved} approved</span> : null}
        <div className="grow" />
        {mode === 'edit' && !talking ? <button className="btn small primary" onClick={() => setAdding(true)}><Plus size={14} /> Add</button> : null}
      </div>
      <div className="scroll">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={project.scenes.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <div className="scenes">
              {project.scenes.map((scene, i) => <Item key={scene.id} scene={scene} index={i} mode={mode} />)}
              {!project.scenes.length ? (
                talking ? (
                  <div className="empty" style={{padding: '40px 10px'}}><p>Your video is being transcribed and planned. Beats appear here when it is done.</p></div>
                ) : <div className="empty" style={{padding: '40px 10px'}}>
                  <p>No scenes yet.</p>
                  <button className="btn primary" onClick={() => setAdding(true)}><Plus size={15} /> Add a scene</button>
                </div>
              ) : null}
            </div>
          </SortableContext>
        </DndContext>
      </div>
      {mode === 'edit' && project.scenes.length && !talking ? (
        <div style={{padding: 10, borderTop: '1px solid var(--line)'}}>
          <button className="btn" style={{width: '100%'}} onClick={() => setAdding(true)}><Plus size={15} /> Add scene after selected</button>
        </div>
      ) : null}
      {adding ? <TemplatePicker title="Add a scene" onPick={add} onClose={() => setAdding(false)} kind={project.kind} /> : null}
    </>
  );
};
