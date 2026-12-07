-- Flat rota: repeating custom jobs. Safe to run more than once. Nothing to replace in this one.
-- Additive only: three new nullable/defaulted columns on rota_custom; existing one-off jobs are untouched.

alter table public.rota_custom add column if not exists every smallint check (every in (1, 2, 4, 8, 12)); -- null = one-off
alter table public.rota_custom add column if not exists turns boolean not null default false;          -- alternate owner each time
alter table public.rota_custom add column if not exists until_week text check (until_week ~ '^\d{4}-\d{2}-\d{2}$'); -- last week it's due; null = ongoing

-- Same as before, plus the repeat fields.
create or replace function public.rota_state(p_code text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not rota_ok(p_code) then
    raise exception 'wrong flat code';
  end if;
  return json_build_object(
    'names', (select names from rota_settings where id = 1),
    'ticks', coalesce(
      (select json_object_agg(key, json_build_object('by', by, 'at', at)) from rota_ticks),
      '{}'::json
    ),
    'custom', coalesce(
      (select json_agg(json_build_object(
          'id', id, 'week', week, 'name', name, 'owner', owner, 'minutes', minutes,
          'every', every, 'turns', turns, 'until', until_week)
        order by created_at)
       from rota_custom),
      '[]'::json
    )
  );
end
$$;

-- Replaces the six-argument version. The new arguments have defaults, so a phone still running the
-- old page keeps working; dropping the old one first avoids an ambiguous-function error.
drop function if exists public.rota_custom_save(text, text, text, text, int, int);

create or replace function public.rota_custom_save(
  p_code text, p_id text, p_week text, p_name text, p_owner int, p_minutes int,
  p_every int default null, p_turns boolean default false, p_until text default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not rota_ok(p_code) then
    raise exception 'wrong flat code';
  end if;
  insert into rota_custom (id, week, name, owner, minutes, every, turns, until_week)
  values (p_id, p_week, p_name, p_owner, p_minutes, p_every, coalesce(p_turns, false), p_until)
  on conflict (id) do update
    set name = excluded.name, owner = excluded.owner, minutes = excluded.minutes,
        every = excluded.every, turns = excluded.turns, until_week = excluded.until_week;
end
$$;

grant execute on function public.rota_custom_save(text, text, text, text, int, int, int, boolean, text) to anon, authenticated;
