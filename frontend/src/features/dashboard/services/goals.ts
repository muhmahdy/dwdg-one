/* Goals and KPIs live in the hub's own `goals` table (database/patches/20261201_goals.sql); row level security decides who
   reads and writes them. Demo mode keeps them in memory. */
import { env } from '@/app/config/env';
import { assertSameAccount } from '@/lib/supabase/account-guard';
import { supabase } from '@/lib/supabase/client';
import { isTopOrAdmin } from '@/lib/roles';
import type { Person } from '@/types/workspace';

export interface Goal {
  id: string;
  person: string;
  kind: 'goal' | 'kpi';
  title: string;
  target: number;
  current: number;
  unit: string;
  due: string | null;
}

export type NewGoal = Omit<Goal, 'id' | 'current'>;

/** The same rule as the goals_write policy: what the screen offers, the database enforces. */
export const canSetGoalsFor = (me: Person, p: Person) =>
  isTopOrAdmin(me) || ((me.role === 'director' || me.role === 'codirector') && !!me.div && p.div === me.div);

let demo: Goal[] = [];

const check = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export async function listGoals(): Promise<Goal[]> {
  if (env.demo) return [...demo];
  await assertSameAccount();
  const res = await supabase().from('goals').select('id,person,kind,title,target,current,unit,due').order('due');
  check(res.error);
  return res.data ?? [];
}

export async function addGoal(g: NewGoal): Promise<void> {
  if (env.demo) {
    demo = [...demo, { ...g, id: crypto.randomUUID(), current: 0 }];
    return;
  }
  await assertSameAccount();
  check((await supabase().from('goals').insert(g)).error);
}

export async function setGoalProgress(id: string, current: number): Promise<void> {
  if (env.demo) {
    demo = demo.map((g) => (g.id === id ? { ...g, current } : g));
    return;
  }
  await assertSameAccount();
  // `select` so that a row the policy refuses to change is reported, not silently skipped.
  const res = await supabase().from('goals').update({ current }).eq('id', id).select('id');
  check(res.error);
  if (!res.data?.length) throw new Error('Not allowed');
}

export async function removeGoal(id: string): Promise<void> {
  if (env.demo) {
    demo = demo.filter((g) => g.id !== id);
    return;
  }
  await assertSameAccount();
  const res = await supabase().from('goals').delete().eq('id', id).select('id');
  check(res.error);
  if (!res.data?.length) throw new Error('Not allowed');
}
