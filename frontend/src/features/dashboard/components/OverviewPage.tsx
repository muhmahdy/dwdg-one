/* Dashboard: a summary of tasks, the viewer's own timeline, division performance, goals, folders and links. Every card is a short
   view; the full one is on the feature's own page. Counts only what the viewer may already see. */
import { useState } from 'react';
import { Link } from 'react-router';
import { divisionOf } from '@/app/config/org';
import { go } from '@/app/router/navigation';
import { TaskCheck } from '@/components/ui/Checkbox';
import { Segmented } from '@/components/ui/forms';
import { Icon } from '@/components/ui/Icon';
import { Page, PageHeader } from '@/components/ui/page';
import { visibleDivs } from '@/lib/access';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { openTask } from '@/lib/open';
import { setSession } from '@/lib/session';
import { addDays, dShort, today } from '@/lib/time';
import { useMe, useWorkspace } from '@/lib/workspace/hooks';
import { MC, TEAM_LABEL, teamOfPerson } from '@/features/mcit/services/mcit-data';
import { openFolder } from '@/features/resources/components/ResourceRow';
import { canSeeRes, resMeta } from '@/features/resources/services/resources';
import { TaskTimeline } from '@/features/work/components/TaskTimeline';
import { setView } from '@/features/work/components/ViewSwitch';
import { canEditTask, myTasks } from '@/features/work/services/selectors';
import { toggleTask } from '@/features/work/services/task-actions';
import type { DivisionId, McitTeam, Person, Resource } from '@/types/workspace';
import { onTimeRate, taskStats, weeklyDone } from '../services/summary';
import { DivisionPies, WeeklyBars } from './Charts';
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

function Overview({ me }: { me: Person }) {
  const db = useWorkspace((w) => w);
  const divs = visibleDivs(me);
  const [perf, setPerf] = useState<McitTeam | 'all'>('all');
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

  const mine = myTasks(db, me.id);
  // A task picked on the dashboard timeline opens on My Work, in its timeline view.
  const showInMyWork = (id: string) => {
    setView('my', 'timeline');
    go('work');
    openTask(id);
  };

  // An MCIT sub-team's chart counts the MCIT tasks owned by its members.
  const teamPerformance = (tm: McitTeam) => {
    const s = taskStats(
      db.tasks.filter((x) => !x.trashed && x.div === MC && teamOfPerson(people.find((p) => p.id === x.owner)) === tm),
      td,
    );
    return { id: tm, name: t(TEAM_LABEL[tm]), stats: s, rate: onTimeRate(s) };
  };
  const hasMcit = divs.includes(MC);
  const view = hasMcit ? perf : 'all';
  const charts = view === 'all' ? performance : [teamPerformance(view)];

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
        <Panel title={t('Tasks')} to="/work" className="max-h-[540px]">
          {urgent.length ? (
            urgent.map((x) => {
              const can = canEditTask(db, me, x);
              const late = !!x.due && x.due < td;
              return (
                <div key={x.id} className="flex items-center gap-1">
                  <TaskCheck
                    on={false}
                    id={x.id}
                    review={x.status === 'review'}
                    label={t('Mark done')}
                    disabled={!can}
                    title={
                      can ? undefined : t('Only {who} or the project lead can change this task', { who: name(x.owner) })
                    }
                    onToggle={(el) => void toggleTask(x.id, el)}
                  />
                  <button
                    type="button"
                    className={cn(rowButton, 'min-w-0 flex-1')}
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
                    <span className={cn('text-d12 whitespace-nowrap text-mute', late && 'text-danger')}>
                      {x.due ? (late ? `${t('Overdue')} · ${dShort(x.due)}` : dShort(x.due)) : t('No date')}
                    </span>
                  </button>
                </div>
              );
            })
          ) : (
            <Nothing>{t('No open tasks.')}</Nothing>
          )}
        </Panel>
        <Panel title={t('Performance by division')} to="/performance" className="max-h-[540px]">
          {hasMcit && (
            <div className="mb-3 max-w-full overflow-x-auto">
              <Segmented
                value={view}
                label={t('Performance view')}
                buttonClassName="whitespace-nowrap"
                options={[
                  ['all', t('All divisions')],
                  ...(['comms', 'creative', 'it'] as const).map((tm): [McitTeam, string] => [tm, t(TEAM_LABEL[tm])]),
                ]}
                onChange={setPerf}
              />
            </div>
          )}
          {charts.length ? <DivisionPies rows={charts} /> : <Nothing>{t('No data yet')}</Nothing>}
        </Panel>

        <Panel
          title={t('My Work timeline')}
          className="max-h-[560px] @[900px]/ov:col-span-2"
          action={
            <Link
              to="/work"
              className="text-d12 whitespace-nowrap text-mute"
              onClick={() => {
                setView('my', 'timeline');
              }}
            >
              {t('Open in My Work')}
            </Link>
          }
        >
          <TaskTimeline tasks={mine} mine onOpen={showInMyWork} />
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
