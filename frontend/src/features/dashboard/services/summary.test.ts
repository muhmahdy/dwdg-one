import { describe, expect, it } from 'vitest';
import type { Task } from '@/types/workspace';
import { onTimeRate, taskStats, weeklyDone } from './summary';

const task = (status: Task['status'], due: string | null, doneAt: string | null = null) =>
  ({ status, due, doneAt }) as Task;

describe('dashboard counting', () => {
  const today = '2026-12-02';
  const tasks = [
    task('done', '2026-12-01', '2026-12-01'),
    task('done', '2026-11-20', '2026-11-25'),
    task('todo', '2026-11-30'),
    task('doing', '2026-12-02'),
    task('todo', null),
  ];

  it('sorts tasks into on time, late, ongoing and overdue', () => {
    expect(taskStats(tasks, today)).toEqual({ onTime: 1, late: 1, ongoing: 2, overdue: 1 });
  });

  it('has no rate when nothing can be judged', () => {
    expect(onTimeRate(taskStats([], today))).toBeNull();
    expect(onTimeRate(taskStats(tasks, today))).toBe(33);
  });

  it('counts finished tasks by week', () => {
    const weeks = weeklyDone(tasks, today, 2);
    expect(weeks.map((w) => [w.onTime, w.late])).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });
});
