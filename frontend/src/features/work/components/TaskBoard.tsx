/* Board view over task records (work_work_views): one column per status. Dragging a card changes its status; the card menu
   and the side panel are the non-drag routes. From screens/work.js taskBoard. */
import { reactTarget } from './react-context-menu';
import { useRef, useState } from 'react';
import { Avatar } from '@/components/shared/Avatar';
import { openMenu } from '@/components/shared/menus';
import { IconButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { State, TASK_ORDER, TaskStatusMark } from '@/components/ui/StatusBadge';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { useMe, useUi, useWorkspace } from '@/lib/workspace/hooks';
import type { Task, TaskStatus } from '@/types/workspace';
import { dueLabel } from '../services/due';
import { openBlocker } from '../services/selectors';
import { chooseStatus, moveRefusal } from '../services/task-actions';
import { ContextChip } from './ContextChip';
import { Reactions } from './Reactions';
import { openTask } from '@/lib/open';
import { TaskTitle } from './TaskTitle';

interface Drag {
  id: string;
  /** Height of the card in hand, so the landing slot matches it. */
  height: number;
}

function Card({ task, owner, onDrag }: { task: Task; owner: boolean; onDrag: (d: Drag | null) => void }) {
  const sel = useUi((u) => u.insp?.id === task.id);
  const blocked = useWorkspace((db) => !!openBlocker(db, task.id));
  const d = dueLabel(task);
  return (
    <div
      className={cn(
        'cursor-grab rounded-[10px] bg-surface px-3 py-2.5 shadow-sheet transition-[opacity,transform] duration-150 motion-reduce:transition-none',
        '[&.dragging]:scale-[.97] [&.dragging]:cursor-grabbing [&.dragging]:opacity-40',
        sel && 'shadow-[0_0_0_1.5px_var(--ink)]',
      )}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', task.id);
        e.dataTransfer.effectAllowed = 'move';
        e.currentTarget.classList.add('dragging');
        onDrag({ id: task.id, height: e.currentTarget.offsetHeight });
      }}
      onDragEnd={(e) => {
        e.currentTarget.classList.remove('dragging');
        onDrag(null);
      }}
      tabIndex={0}
      role="button"
      {...reactTarget('task', task.id)}
      onClick={() => {
        openTask(task.id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') openTask(task.id);
      }}
    >
      <b className="block text-d13h font-semibold">
        <TaskTitle task={task} />
      </b>
      {blocked && (
        <div className="mt-2 flex items-center gap-1.5 text-d12 text-mute">
          <State label={t('Blocked')} icon="warning" tone="danger" />
        </div>
      )}
      <Reactions kind="task" id={task.id} reactions={task.reactions} className="mt-0.5" />
      <div className="mt-2 flex items-center gap-1.5 text-d12 text-mute">
        <span className="flex min-w-0 flex-1">
          {owner ? <Avatar id={task.owner} size="xs" /> : <ContextChip task={task} />}
        </span>
        <span className={cn('flex-none whitespace-nowrap text-ink-2 type-num', d.cls === 'late' && 'text-danger')}>
          {d.txt}
        </span>
        <IconButton
          className="flex-none"
          aria-label={t('Move to')}
          onClick={(e) => {
            e.stopPropagation();
            openMenu(e.currentTarget, { type: 'move', id: task.id });
          }}
        >
          <Icon name="more" />
        </IconButton>
      </div>
    </div>
  );
}

export function TaskBoard({ tasks, owner = false }: { tasks: Task[]; owner?: boolean }) {
  const [over, setOver] = useState<TaskStatus | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const me = useMe();
  const db = useWorkspace((w) => w);
  const held = drag ? tasks.find((x) => x.id === drag.id) : undefined;
  const onDrag = (d: Drag | null) => {
    setDrag(d);
    if (!d) setOver(null);
  };
  return (
    <>
      <div
        ref={board}
        className="grid auto-cols-[minmax(232px,1fr)] grid-flow-col gap-3 overflow-x-auto"
        // On a narrow screen the last columns are off to the side: holding a card near an edge scrolls to them.
        onDragOver={(e) => {
          const el = board.current;
          if (!el) return;
          const r = el.getBoundingClientRect();
          if (e.clientX > r.right - 64) el.scrollLeft += 16;
          else if (e.clientX < r.left + 64) el.scrollLeft -= 16;
        }}
      >
        {TASK_ORDER.map((s) => {
          const col = tasks.filter((x) => x.status === s);
          const target = over === s && !!held && held.status !== s;
          const refusal = target && me ? moveRefusal(db, me, held, s) : null;
          return (
            <div
              key={s}
              className={cn(
                'flex flex-col gap-1.5 rounded-sheet bg-fill p-2 transition-[background-color,box-shadow] duration-150 motion-reduce:transition-none',
                target &&
                  (refusal
                    ? 'bg-[color-mix(in_srgb,var(--danger)_8%,var(--fill))] shadow-[inset_0_0_0_2px_var(--danger)]'
                    : 'bg-[color-mix(in_srgb,var(--green)_10%,var(--fill))] shadow-[inset_0_0_0_2px_var(--green)]'),
              )}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(s);
              }}
              onDragLeave={(e) => {
                // Moving between the column's own children is not leaving it.
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                onDrag(null);
                const id = e.dataTransfer.getData('text/plain');
                const x = tasks.find((y) => y.id === id);
                if (x && x.status !== s) void chooseStatus(id, s);
              }}
            >
              <div className="flex items-center justify-between px-1.5 pt-1 pb-1.5 text-d13 font-semibold">
                <span>
                  <TaskStatusMark status={s} />
                </span>
                <span className="text-mute type-num">{col.length}</span>
              </div>
              {target && (
                <div
                  className={cn(
                    'pointer-events-none grid animate-pulse place-items-center rounded-[10px] border-2 border-dashed px-3 text-center text-d12h font-[550] motion-reduce:animate-none',
                    refusal ? 'border-danger text-danger' : 'border-green text-green-ink',
                  )}
                  style={{ minHeight: drag?.height }}
                >
                  {refusal ?? t('Drop here')}
                </div>
              )}
              {col.length ? (
                col.map((x) => <Card key={x.id} task={x} owner={owner} onDrag={onDrag} />)
              ) : target ? null : (
                <div className="pointer-events-none px-1.5 py-2 text-d12h text-mute">{t('Nothing here')}</div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-mute type-small">{t('Drag a card to change its status, or use its menu.')}</p>
    </>
  );
}
