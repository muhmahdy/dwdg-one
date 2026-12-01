-- Patch 2026-12-01 for the hub. Safe to run more than once.
-- Why: sending a task to someone also adds a notification in public.updates addressed to that person. Only the recipient may
-- read it, and "insert ... on conflict do update" checks the select policy on the new row, so the whole save was refused (403)
-- for everyone except an Admin. Notifications are now saved with a plain insert (the insert policy still applies); a record
-- that already exists is updated only where the caller's update policy allows it. Other tables are saved as before.
create or replace function app.upsert_updates(rws json) returns integer language plpgsql set search_path = '' as $$
declare
  r json;
  n integer;
  total integer := 0;
begin
  for r in select value from json_array_elements(rws) loop
    begin
      insert into public.updates (id, pos, doc) values (r->>'id', coalesce((r->>'pos')::integer, 0), r->'doc');
      n := 1;
    exception when unique_violation then
      update public.updates x set pos = coalesce((r->>'pos')::integer, 0), doc = r->'doc'
       where x.id = r->>'id' and x.doc::text is distinct from (r->'doc')::text;
      get diagnostics n = row_count;
    end;
    total := total + n;
  end loop;
  return total;
end $$;
revoke all on function app.upsert_updates(json) from public, anon;
grant execute on function app.upsert_updates(json) to authenticated, service_role;

-- app.apply_rows is changed in place: only its upsert statement gets a branch for the updates table.
do $patch$
declare
  def text := pg_get_functiondef('app.apply_rows(json)'::regprocedure);
  pattern text := '(execute format\(\s*''insert into public\.%I as x .*?get diagnostics up = row_count;)';
begin
  if position('app.upsert_updates' in def) > 0 then return; end if;
  if def !~ pattern then raise exception 'app.apply_rows does not look as expected; nothing changed'; end if;
  execute regexp_replace(def, pattern,
    E'if t = ''updates'' then\n        up := app.upsert_updates(spec->''upsert'');\n      else\n        \\1\n      end if;');
end $patch$;
