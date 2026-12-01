-- Patch 2026-12-01 for the hub: goals and KPIs of managers and members, shown on the Dashboard. Safe to run more than once.
-- Read: your own; the Director and Co-director of the person's division; the President, the VP and the Admin.
-- Write: the Director and Co-director for their own division; the President, the VP and the Admin for everyone.
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  person text not null references public.people (id) on delete cascade,
  div text references public.divisions (id),
  kind text not null default 'kpi' check (kind in ('goal', 'kpi')),
  title text not null check (length(trim(title)) between 1 and 200),
  target numeric not null default 100 check (target > 0),
  current numeric not null default 0 check (current >= 0),
  unit text not null default '%' check (length(unit) <= 20),
  due date,
  updated_at timestamptz not null default now()
);
create index if not exists goals_person_idx on public.goals (person);
create index if not exists goals_div_idx on public.goals (div);

-- The division always follows the person, so it cannot be set to something that widens access.
create or replace function app.goals_fill() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.div := (select p.div from public.people p where p.id = new.person);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists goals_fill on public.goals;
create trigger goals_fill before insert or update on public.goals for each row execute function app.goals_fill();

alter table public.goals enable row level security;
drop policy if exists goals_select on public.goals;
create policy goals_select on public.goals for select to authenticated using (
  app.me_active() and (person = app.me_id() or app.is_top_or_admin() or (app.me_role() in ('director', 'codirector') and div = app.me_div())));
drop policy if exists goals_write on public.goals;
create policy goals_write on public.goals for all to authenticated
  using (app.can_write() and (app.is_top_or_admin() or (app.me_role() in ('director', 'codirector') and div = app.me_div())))
  with check (app.can_write() and (app.is_top_or_admin() or (app.me_role() in ('director', 'codirector') and div = app.me_div())));
revoke all on public.goals from anon;
grant select, insert, update, delete on public.goals to authenticated, service_role;
