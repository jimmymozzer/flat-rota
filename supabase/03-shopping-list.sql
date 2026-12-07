-- Flat rota: shared shopping list. Safe to run more than once. Nothing to replace in this one.
-- Kept separate from rota_state so the rota itself is untouched.

create table if not exists public.rota_shop (
  id text primary key check (length(id) between 1 and 40),
  name text not null check (length(name) between 1 and 80),
  added_by smallint check (added_by in (0, 1)),     -- null if the phone hasn't said who it is
  got_by smallint check (got_by in (0, 1)),         -- null until crossed off
  got_at timestamptz,
  cleared_at timestamptz,                           -- set by "Clear bought"; kept 90 days for "Who's bought what"
  created_at timestamptz not null default now()
);
alter table public.rota_shop add column if not exists cleared_at timestamptz;
alter table public.rota_shop enable row level security;

create or replace function public.rota_shop_list(p_code text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not rota_ok(p_code) then
    raise exception 'wrong flat code';
  end if;
  return coalesce(
    (select json_agg(json_build_object(
        'id', id, 'name', name, 'added_by', added_by, 'got_by', got_by, 'got_at', got_at, 'cleared_at', cleared_at, 'at', created_at)
      order by created_at)
     from rota_shop),
    '[]'::json
  );
end
$$;

create or replace function public.rota_shop_add(p_code text, p_id text, p_name text, p_by int)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not rota_ok(p_code) then
    raise exception 'wrong flat code';
  end if;
  insert into rota_shop (id, name, added_by) values (p_id, p_name, p_by)
  on conflict (id) do update set name = excluded.name;
end
$$;

-- p_got false puts the item back on the list. p_by may be null.
create or replace function public.rota_shop_got(p_code text, p_id text, p_got boolean, p_by int)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not rota_ok(p_code) then
    raise exception 'wrong flat code';
  end if;
  update rota_shop
    set got_by = case when p_got then p_by end, got_at = case when p_got then now() end
    where id = p_id;
end
$$;

create or replace function public.rota_shop_delete(p_code text, p_ids text[])
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not rota_ok(p_code) then
    raise exception 'wrong flat code';
  end if;
  delete from rota_shop where id = any(p_ids);
end
$$;

-- "Clear bought": hides items from the list but keeps them for the history; drops anything cleared over 90 days ago.
create or replace function public.rota_shop_clear(p_code text, p_ids text[])
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not rota_ok(p_code) then
    raise exception 'wrong flat code';
  end if;
  update rota_shop set cleared_at = now() where id = any(p_ids) and got_at is not null;
  delete from rota_shop where cleared_at < now() - interval '90 days';
end
$$;
