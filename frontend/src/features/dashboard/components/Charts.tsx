/* The two dashboard charts, in plain HTML. Colour is never the only cue: the legend names each state and every row or bar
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

/** One division per row: the share of each state, then the counts in words. */
export function DivisionBars({
  rows,
}: {
  rows: { id: string; name: string; stats: TaskStats; rate: number | null }[];
}) {
  return (
    <div className="grid gap-3">
      <Legend />
      {rows.map((r) => {
        const total = SERIES.reduce((n, [k]) => n + r.stats[k], 0);
        return (
          <div key={r.id} className="grid gap-1">
            <div className="flex items-baseline gap-2 text-d13">
              <b className="mr-auto truncate font-[550]">{r.name}</b>
              <span className="text-mute type-num">
                {r.rate === null ? t('No data yet') : t('{n}% on time', { n: r.rate })}
              </span>
            </div>
            <div className="flex h-3 gap-0.5 overflow-hidden rounded-[4px] bg-fill">
              {SERIES.map(([k, label, color]) =>
                r.stats[k] ? (
                  <i key={k} className={color} style={{ flexGrow: r.stats[k] }} title={`${t(label)}: ${r.stats[k]}`} />
                ) : null,
              )}
            </div>
            <small className="text-d12 text-mute type-num">
              {total
                ? SERIES.filter(([k]) => r.stats[k])
                    .map(([k, label]) => `${t(label)} ${r.stats[k]}`)
                    .join(' · ')
                : t('No tasks yet')}
            </small>
          </div>
        );
      })}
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
