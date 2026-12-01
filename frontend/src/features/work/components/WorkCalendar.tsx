/* The compact calendar on My Work (List and Board): two weeks on one line, DWDG's general schedule and cross-division work
   beside the person's own task deadlines, each in its own colour. A summary only: clicking an item opens it. */
import { useState } from 'react';
import { IconButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/cn';
import { MON, t, WDL } from '@/lib/i18n';
import { openTask } from '@/lib/open';
import { addDays, D, today, weekStart } from '@/lib/time';
import { useWorkspace } from '@/lib/workspace/hooks';
import { setUi } from '@/lib/workspace/transaction';
import type { Person, Task, Workspace } from '@/types/workspace';

type Kind = 'general' | 'collab' | 'task' | 'late';

interface Entry {
  id: string;
  date: string;
  title: string;
  kind: Kind;
  open: () => void;
}

const KIND: Record<Kind, [label: string, chip: string, dot: string]> = {
  general: ['DWDG schedule', 'bg-[color-mix(in_srgb,#6d4aff_16%,var(--surface))]', 'bg-[#6d4aff]'],
  collab: ['Cross-division', 'bg-[color-mix(in_srgb,#e8830c_18%,var(--surface))]', 'bg-[#e8830c]'],
  task: ['My deadlines', 'bg-green-soft', 'bg-green'],
  late: ['Overdue', 'bg-danger-soft', 'bg-danger'],
};

const SHOWN = 3;

/** Roadmap items are DWDG's general schedule. A milestone of a project whose team spans divisions, including mine, is a
    cross-division one. */
function milestoneEntries(db: Workspace, me: Person): Entry[] {
  const divOf = new Map(db.people.map((p) => [p.id, p.div]));
  return db.milestones.flatMap((m): Entry[] => {
    if (!m.target || m.state === 'cancelled') return [];
    let kind: Kind = 'general';
    if (!m.roadmap) {
      const p = db.projects.find((x) => x.id === m.project);
      if (!p) return [];
      const divs = new Set<unknown>([p.div, ...p.team.filter((x) => x.state === 'active').map((x) => divOf.get(x.id))]);
      divs.delete(undefined);
      divs.delete(null);
      if (divs.size < 2 || !divs.has(me.div)) return [];
      kind = 'collab';
    }
    const open = () => {
      setUi((u) => {
        u.insp = { type: 'ms', id: m.id };
      });
    };
    return [{ id: m.id, date: m.target, title: m.title, kind, open }];
  });
}

export function WorkCalendar({ me, mine }: { me: Person; mine: Task[] }) {
  const db = useWorkspace((w) => w);
  const [offset, setOffset] = useState(0);
  const [all, setAll] = useState(false);
  const td = today();
  const from = addDays(weekStart(td), offset * 14);
  const days = Array.from({ length: 14 }, (_, n) => addDays(from, n));

  const entries: Entry[] = [
    ...milestoneEntries(db, me),
    ...mine.flatMap((x): Entry[] =>
      x.due && x.status !== 'done'
        ? [
            {
              id: x.id,
              date: x.due,
              title: x.title,
              kind: x.due < td ? 'late' : 'task',
              open: () => {
                openTask(x.id);
              },
            },
          ]
        : [],
    ),
  ];
  const last = days[days.length - 1] ?? from;
  const inRange = entries.filter((e) => e.date >= from && e.date <= last);
  const short = (d: string) => `${D(d).getDate()} ${MON()[D(d).getMonth()] ?? ''}`;

  return (
    <section
      className="mt-3 mb-3 rounded-2xl bg-surface p-3 shadow-[inset_0_0_0_1px_var(--line)] comfortable:shadow-card"
      aria-label={t('Schedule summary')}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <b className="text-d13 font-[650]">
          {short(from)} – {short(last)}
        </b>
        <span className="flex items-center">
          <IconButton
            aria-label={t('Previous two weeks')}
            onClick={() => {
              setOffset(offset - 1);
            }}
          >
            <Icon name="chevron-left" size="sm" />
          </IconButton>
          <IconButton
            aria-label={t('Next two weeks')}
            onClick={() => {
              setOffset(offset + 1);
            }}
          >
            <Icon name="chevron" size="sm" />
          </IconButton>
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-d12 text-mute">
          {Object.entries(KIND).map(([k, [label, , dot]]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <i className={cn('size-2 rounded-full', dot)} />
              {t(label)}
            </span>
          ))}
        </span>
      </div>
      {/* Wide screens fit the fortnight; narrow ones scroll sideways. */}
      <div className="mt-2 grid auto-cols-[minmax(96px,1fr)] grid-flow-col overflow-x-auto">
        {days.map((d) => {
          const items = inRange.filter((e) => e.date === d);
          return (
            <div
              key={d}
              className="flex min-h-[104px] min-w-0 flex-col gap-1 border-l border-line px-1 first:border-l-0"
            >
              <span className={cn('text-d12 text-mute', d === td && 'font-semibold text-ink')}>
                {(WDL()[D(d).getDay()] ?? '').slice(0, 3)}{' '}
                <span
                  className={cn('type-num', d === td && 'rounded-full bg-ink px-1.5 text-on-ink')}
                  aria-current={d === td ? 'date' : undefined}
                >
                  {D(d).getDate()}
                </span>
              </span>
              {(all ? items : items.slice(0, SHOWN)).map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className={cn(
                    'flex min-w-0 items-center gap-1 rounded-md border-0 px-1.5 py-1 text-left text-d11h font-medium text-ink',
                    KIND[e.kind][1],
                  )}
                  title={`${t(KIND[e.kind][0])}: ${e.title}`}
                  onClick={e.open}
                >
                  <i className={cn('size-1.5 flex-none rounded-full', KIND[e.kind][2])} />
                  <span className="truncate">{e.title}</span>
                </button>
              ))}
              {items.length > SHOWN && (
                <button
                  type="button"
                  className="border-0 bg-transparent p-0 px-1.5 text-left text-d11h text-mute hover:text-ink"
                  aria-expanded={all}
                  onClick={() => {
                    setAll(!all);
                  }}
                >
                  {all ? t('Show less') : `+${items.length - SHOWN}`}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!inRange.length && <p className="mt-1 mb-0 text-d12 text-mute">{t('Nothing scheduled in these two weeks.')}</p>}
    </section>
  );
}
