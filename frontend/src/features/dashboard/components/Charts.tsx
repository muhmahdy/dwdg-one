/* The dashboard charts, in plain HTML. Colour is never the only cue: the legend names each state and every row or bar
   carries its numbers. */
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { dShort } from '@/lib/time';
import type { Bucket, TaskStats } from '../services/summary';

const SERIES: [Bucket, string, string][] = [
  ['onTime', 'Done on time', 'bg-green'],
  ['late', 'Done late', 'bg-[var(--warning-mark)]'],
  ['ongoing', 'In progress', 'bg-[#2a78d6]'],
  ['overdue', 'Overdue', 'bg-danger'],
];

export const Legend = ({ only }: { only?: Bucket[] }) => (
  <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-d12 text-mute">
    {SERIES.filter(([k]) => !only || only.includes(k)).map(([k, label, color]) => (
      <li key={k} className="inline-flex items-center gap-1.5">
        <i className={cn('size-2.5 rounded-[3px]', color)} />
        {t(label)}
      </li>
    ))}
  </ul>
);

const PIE_COLOR: Record<Bucket, string> = {
  onTime: 'var(--green)',
  late: 'var(--warning-mark)',
  ongoing: '#2a78d6',
  overdue: 'var(--danger)',
};

/** One donut per division: the share of each state, the on-time rate in the middle, the counts beside it. */
export function DivisionPies({
  rows,
}: {
  rows: { id: string; name: string; stats: TaskStats; rate: number | null }[];
}) {
  return (
    <div className="grid gap-3">
      <Legend />
      <div
        className={cn(
          'grid gap-2',
          rows.length > 1 ? 'grid-cols-[repeat(auto-fill,minmax(140px,1fr))]' : 'grid-cols-1',
        )}
      >
        {rows.map((r) => {
          const total = SERIES.reduce((n, [k]) => n + r.stats[k], 0);
          let at = 0;
          const slices = SERIES.map(([k]) => {
            const from = at;
            at += total ? (r.stats[k] / total) * 100 : 0;
            return `${PIE_COLOR[k]} ${from}% ${at}%`;
          });
          const words = total
            ? SERIES.filter(([k]) => r.stats[k])
                .map(([k, label]) => `${t(label)} ${r.stats[k]}`)
                .join(' · ')
            : t('No tasks yet');
          return (
            <figure key={r.id} className="m-0 grid content-start justify-items-center gap-1.5 text-center">
              <div
                className="grid size-24 place-items-center rounded-full bg-fill"
                style={total ? { background: `conic-gradient(${slices.join(', ')})` } : undefined}
                role="img"
                aria-label={`${r.name}: ${words}`}
              >
                <span className="grid size-16 place-items-center rounded-full bg-surface text-d13 font-semibold type-num">
                  {r.rate === null ? '–' : `${r.rate}%`}
                </span>
              </div>
              <figcaption className="grid">
                <b className="text-d13 font-[550]">{r.name}</b>
                <small className="text-d12 text-mute type-num">{words}</small>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </div>
  );
}

/** Tasks finished per week, split into on time and late. */
export function WeeklyBars({ weeks }: { weeks: { from: string; onTime: number; late: number }[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.onTime + w.late));
  return (
    <div className="grid gap-2">
      <Legend only={['onTime', 'late']} />
      <div className="grid h-[210px] auto-cols-fr grid-flow-col items-end gap-2">
        {weeks.map((w) => (
          <div
            key={w.from}
            className="flex h-full min-w-0 flex-col items-center justify-end gap-1"
            title={`${dShort(w.from)}: ${t('Done on time')} ${w.onTime}, ${t('Done late')} ${w.late}`}
          >
            <span className="text-d12 text-mute type-num">{w.onTime + w.late}</span>
            <div className="flex w-full max-w-8 flex-col justify-end gap-0.5" style={{ height: '80%' }}>
              {w.late > 0 && (
                <i
                  className="rounded-t-[4px] bg-[var(--warning-mark)]"
                  style={{ height: `${(w.late / max) * 100}%` }}
                />
              )}
              {w.onTime > 0 && (
                <i
                  className={cn('bg-green', !w.late && 'rounded-t-[4px]')}
                  style={{ height: `${(w.onTime / max) * 100}%` }}
                />
              )}
              {!w.onTime && !w.late && <i className="h-px bg-line-strong" />}
            </div>
            <small className="w-full truncate text-center text-[11px] text-mute">{dShort(w.from)}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
