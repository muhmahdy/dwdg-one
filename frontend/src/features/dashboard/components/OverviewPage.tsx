/* Dashboard: a summary of tasks, the next two weeks, division performance, goals, folders and links. Every card is a short
   view; the full one is on the feature's own page. Counts only what the viewer may already see. */
import { useState } from 'react';
import { divisionOf } from '@/app/config/org';
import { go } from '@/app/router/navigation';
import { Segmented } from '@/components/ui/forms';
import { Icon } from '@/components/ui/Icon';
import { Page, PageHeader } from '@/components/ui/page';
import { visibleDivs } from '@/lib/access';
import { cn } from '@/lib/cn';
import { t, WDL } from '@/lib/i18n';
import { openMeeting, openMilestone, openTask } from '@/lib/open';
import { setSession } from '@/lib/session';
import { addDays, D, dShort, today } from '@/lib/time';
import { useMe, useWorkspace } from '@/lib/workspace/hooks';
import { openFolder } from '@/features/resources/components/ResourceRow';
import { canSeeRes, resMeta } from '@/features/resources/services/resources';
import type { DivisionId, Person, Resource } from '@/types/workspace';
import { onTimeRate, taskStats, weeklyDone } from '../services/summary';
import { DivisionBars, WeeklyBars } from './Charts';
import { GoalsPanel } from './GoalsPanel';
import { Nothing, Panel } from './Panel';

export const OverviewCrumb = () => <b>{t('Dashboard')}</b>;

export function OverviewPage() {
  const me = useMe();
  if (!me) return null;
  return <Overview me={me} />;
}

const Stat = ({ label, value, to, danger }: { label: string; value: string; to: string; danger?: boolean }) => (
  <button
    type="button"
    className="cursor-pointer rounded-[14px] border-0 bg-surface px-4 py-3 text-left shadow-[0_0_0_1px_var(--line-strong)] hover:bg-hover"
    onClick={() => {
      go(to);
    }}
  >
    <span className="block text-d12 text-mute">{label}</span>
    <b className={cn('block !text-[28px] !leading-8 font-semibold type-num', danger && 'text-danger')}>{value}</b>
  </button>
);

const rowButton =
  'flex w-full cursor-pointer items-center gap-2.5 rounded-ctl border-0 bg-transparent px-1.5 py-1.5 text-left text-d13 text-ink hover:bg-hover';

interface Event {
  id: string;
  date: string;
  title: string;
  icon: string;
  open: () => void;
}

function Overview({ me }: { me: Person }) {
  const db = useWorkspace((w) => w);
  const divs = visibleDivs(me);
  const [picked, setPicked] = useState<DivisionId | 'all'>('all');
  const div = picked !== 'all' && divs.includes(picked) ? picked : 'all';
  const td = today();
  const inScope = (d: DivisionId | null | undefined) => (div === 'all' ? !!d && divs.includes(d) : d === div);
  const people = db.people;
  const name = (id: string) => people.find((p) => p.id === id)?.first ?? '';

  const tasks = db.tasks.filter((x) => !x.trashed && (inScope(x.div) || (div === 'all' && x.owner === me.id)));
  const open = tasks.filter((x) => x.status !== 'done');
  const stats = taskStats(tasks, td);
  const rate = onTimeRate(stats);
  const week = addDays(td, 7);
  const urgent = open
    .filter((x) => x.due)
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
    .concat(open.filter((x) => !x.due))
    .slice(0, 30);
  const projects = db.projects.filter(
    (p) => inScope(p.div) && !['completed', 'cancelled', 'archived'].includes(p.stage),
  );

  const projectIds = new Set(db.projects.filter((p) => inScope(p.div)).map((p) => p.id));
  const events: Event[] = [
    ...open.flatMap((x) =>
      x.due
        ? [
            {
              id: x.id,
              date: x.due,
              title: x.title,
              icon: 'tasks',
              open: () => {
                openTask(x.id);
              },
            },
          ]
        : [],
    ),
    ...db.meetings
      .filter(
        (m) =>
          m.state !== 'cancelled' &&
          (m.organizer === me.id || me.id in m.responses || (!!m.project && projectIds.has(m.project))),
      )
      .map((m) => ({
        id: m.id,
        date: m.date,
        title: m.title,
        icon: 'calendar',
        open: () => {
          openMeeting(m.id);
        },
      })),
    ...db.milestones
      .filter((m) => m.target && m.state !== 'cancelled' && (!!m.roadmap || projectIds.has(m.project)))
      .map((m) => ({
        id: m.id,
        date: m.target,
        title: m.title,
        icon: 'flag',
        open: () => {
          openMilestone(m.id);
        },
      })),
  ];
  const days = Array.from({ length: 14 }, (_, i) => addDays(td, i));

  const resources = db.resources.filter((r) => canSeeRes(me, r) && (div === 'all' || r.div === div));
  const folders = resources.filter((r) => r.kind === 'folder').sort((a, b) => a.name.localeCompare(b.name));
  const pinned = new Set((db.pins?.[me.id] ?? []).filter((p) => p.k === 'res').map((p) => p.id));
  // Pinned links first, then the newest.
  const links = resources
    .filter((r) => r.kind === 'link' && r.url.startsWith('https://'))
    .sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)) || b.createdAt.localeCompare(a.createdAt));

  const performance = (div === 'all' ? divs : [div]).map((id) => {
    const s = taskStats(
      db.tasks.filter((x) => !x.trashed && x.div === id),
      td,
    );
    return { id, name: divisionOf(id)?.name ?? id, stats: s, rate: onTimeRate(s) };
  });

  const showFolder = (f: Resource) => {
    setSession({ ws: f.div });
    openFolder(f.id, false);
    go('resources');
  };

  return (
    <Page wide data-page="overview" className="@container/ov">
      <PageHeader title={t('Dashboard')} sub={t('A summary of the work you can see. Open a card for the full view.')}>
        {divs.length > 1 && (
          <div className="max-w-full overflow-x-auto">
            <Segmented
              value={div}
              label={t('Division')}
              buttonClassName="whitespace-nowrap"
              options={[['all', t('All')], ...divs.map((d): [DivisionId, string] => [d, divisionOf(d)?.short ?? d])]}
              onChange={setPicked}
            />
          </div>
        )}
      </PageHeader>

      <div className="mt-4 grid grid-cols-2 gap-3 @[700px]/ov:grid-cols-5 [&>*:last-child]:col-span-2 @[700px]/ov:[&>*:last-child]:col-span-1">
        <Stat label={t('Open tasks')} value={String(open.length)} to="work" />
        <Stat label={t('Overdue')} value={String(stats.overdue)} to="work" danger={stats.overdue > 0} />
        <Stat
          label={t('Due in 7 days')}
          value={String(open.filter((x) => x.due && x.due >= td && x.due < week).length)}
          to="schedule"
        />
        <Stat label={t('Done on time')} value={rate === null ? '–' : `${rate}%`} to="performance" />
        <Stat label={t('Active projects')} value={String(projects.length)} to="projects" />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 @[900px]/ov:grid-cols-2">
        <Panel title={t('Tasks')} to="/work">
          {urgent.length ? (
            urgent.map((x) => (
              <button
                key={x.id}
                type="button"
                className={rowButton}
                onClick={() => {
                  openTask(x.id);
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{x.title}</span>
                  <small className="text-d12 text-mute">
                    {name(x.owner)}
                    {x.div ? ` · ${divisionOf(x.div)?.short ?? ''}` : ''}
                  </small>
                </span>
                <span className={cn('text-d12 whitespace-nowrap text-mute', x.due && x.due < td && 'text-danger')}>
                  {x.due ? (x.due < td ? `${t('Overdue')} · ${dShort(x.due)}` : dShort(x.due)) : t('No date')}
                </span>
              </button>
            ))
          ) : (
            <Nothing>{t('No open tasks.')}</Nothing>
          )}
        </Panel>
        <Panel title={t('Performance by division')} to="/performance">
          {performance.length ? <DivisionBars rows={performance} /> : <Nothing>{t('No data yet')}</Nothing>}
        </Panel>

        <Panel title={t('Next 14 days')} to="/schedule" className="@[900px]/ov:col-span-2">
          <div className="grid grid-cols-1 gap-1.5 @[900px]/ov:grid-cols-7">
            {days.map((d) => {
              const list = events.filter((e) => e.date === d);
              return (
                <div
                  key={d}
                  // On a narrow screen only the days with something on them are listed.
                  className={cn(
                    'min-w-0 rounded-[10px] bg-surface-2 p-1.5 @[900px]/ov:min-h-24',
                    !list.length && d !== td && 'hidden @[900px]/ov:block',
                  )}
                >
                  <small className={cn('block px-1 text-d12 text-mute', d === td && 'font-semibold text-green-ink')}>
                    {WDL()[D(d).getDay()]}, {dShort(d)}
                  </small>
                  {list.map((e) => (
                    <button
                      key={`${e.icon}:${e.id}`}
                      type="button"
                      title={e.title}
                      className="flex w-full min-w-0 cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-1 py-0.5 text-left text-d12 text-ink hover:bg-hover"
                      onClick={e.open}
                    >
                      <Icon name={e.icon} size="xs" />
                      <span className="truncate">{e.title}</span>
                    </button>
                  ))}
                  {!list.length && d === td && (
                    <small className="block px-1 text-d12 text-mute">{t('Nothing today')}</small>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

        <GoalsPanel me={me} people={people} div={div} />
        <Panel title={t('Completed per week')} to="/performance">
          <WeeklyBars weeks={weeklyDone(tasks, td)} />
        </Panel>

        <Panel title={t('Folders')} to="/resources">
          {folders.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={cn(rowButton, 'bg-surface-2')}
                  onClick={() => {
                    showFolder(f);
                  }}
                >
                  <Icon name="folder" />
                  <span className="min-w-0">
                    <span className="block truncate font-[550]">{f.name}</span>
                    <small className="block truncate text-d12 text-mute">{resMeta(db, f)}</small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <Nothing>{t('No folders yet.')}</Nothing>
          )}
        </Panel>
        <Panel title={t('Important links')} to="/resources">
          {links.length ? (
            links.map((r) => (
              <a
                key={r.id}
                className={cn(rowButton, 'no-underline')}
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name={pinned.has(r.id) ? 'pin' : 'link'} size="sm" />
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <small className="text-d12 text-mute">{divisionOf(r.div)?.short}</small>
              </a>
            ))
          ) : (
            <Nothing>{t('No links yet.')}</Nothing>
          )}
        </Panel>
      </div>
    </Page>
  );
}
