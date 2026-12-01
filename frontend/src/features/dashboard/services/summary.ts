/* Counting for the Dashboard. Pure functions over the records the viewer already has. */
import { addDays, weekStart } from '@/lib/time';
import type { DateStr, Task } from '@/types/workspace';

export interface TaskStats {
  /** Finished on or before the due date (or without one). */
  onTime: number;
  /** Finished after the due date. */
  late: number;
  /** Not finished, not past due. */
  ongoing: number;
  /** Not finished and past due. */
  overdue: number;
}

export type Bucket = keyof TaskStats;

export function bucketOf(t: Task, today: DateStr): Bucket {
  if (t.status === 'done') return t.due && t.doneAt && t.doneAt.slice(0, 10) > t.due ? 'late' : 'onTime';
  return t.due && t.due < today ? 'overdue' : 'ongoing';
}

export function taskStats(tasks: Task[], today: DateStr): TaskStats {
  const s: TaskStats = { onTime: 0, late: 0, ongoing: 0, overdue: 0 };
  for (const t of tasks) s[bucketOf(t, today)]++;
  return s;
}

/** Share finished on time among everything whose outcome is known. Null (not 0%) when there is nothing to judge. */
export function onTimeRate(s: TaskStats): number | null {
  const judged = s.onTime + s.late + s.overdue;
  return judged ? Math.round((s.onTime / judged) * 100) : null;
}

/** Tasks finished in each of the last `n` weeks, oldest first. */
export function weeklyDone(tasks: Task[], today: DateStr, n = 8) {
  const first = addDays(weekStart(today), -7 * (n - 1));
  return Array.from({ length: n }, (_, i) => {
    const from = addDays(first, 7 * i);
    const to = addDays(from, 7);
    const done = tasks.filter((t) => t.status === 'done' && t.doneAt && t.doneAt >= from && t.doneAt < to);
    const late = done.filter((t) => bucketOf(t, today) === 'late').length;
    return { from, onTime: done.length - late, late };
  });
}
