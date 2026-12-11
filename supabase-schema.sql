-- Zona de Poder: authenticated accounts and trainer-assigned routines.
-- Run this once in the Supabase SQL Editor before enabling membership in the HTML.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'student' check (role in ('student', 'trainer')),
  created_at timestamptz not null default now()
);

create table if not exists public.student_routines (
  student_id uuid primary key references public.profiles (id) on delete cascade,
  assigned_by uuid not null references public.profiles (id),
  days jsonb not null default '{}'::jsonb check (jsonb_typeof(days) = 'object'),
  updated_at timestamptz not null default now()
);

create or replace function public.is_trainer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid()) and role = 'trainer'
  );
$$;

revoke all on function public.is_trainer() from public;
grant execute on function public.is_trainer() to authenticated;

create or replace function public.create_student_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_student_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.create_student_profile();

alter table public.profiles enable row level security;
alter table public.student_routines enable row level security;

revoke all on public.profiles from anon, public;
revoke all on public.student_routines from anon, public;
revoke all on public.profiles from authenticated;
revoke all on public.student_routines from authenticated;

drop policy if exists "Users read own profile; trainers read all profiles" on public.profiles;
create policy "Users read own profile; trainers read all profiles"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_trainer()));

drop policy if exists "Students and trainers read assigned routines" on public.student_routines;
create policy "Students and trainers read assigned routines"
  on public.student_routines for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_trainer()));

drop policy if exists "Trainers create assigned routines" on public.student_routines;
create policy "Trainers create assigned routines"
  on public.student_routines for insert to authenticated
  with check (
    (select public.is_trainer())
    and assigned_by = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = student_id and role = 'student'
    )
  );

drop policy if exists "Trainers update assigned routines" on public.student_routines;
create policy "Trainers update assigned routines"
  on public.student_routines for update to authenticated
  using ((select public.is_trainer()))
  with check (
    (select public.is_trainer())
    and assigned_by = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = student_id and role = 'student'
    )
  );

drop policy if exists "Trainers remove assigned routines" on public.student_routines;
create policy "Trainers remove assigned routines"
  on public.student_routines for delete to authenticated
  using ((select public.is_trainer()));

grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.student_routines to authenticated;

-- ---------------------------------------------------------------------------
-- Camino del Poder: hábitos individuales, progreso diario y ranking.
-- ---------------------------------------------------------------------------

create table if not exists public.athlete_habits (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  created_by uuid not null references public.profiles (id),
  name text not null check (char_length(name) between 1 and 60),
  icon text not null default '⚡' check (char_length(icon) <= 8),
  xp integer not null default 10 check (xp between 1 and 500),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.camino_progress (
  student_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  habit_key text not null check (char_length(habit_key) <= 80),
  value jsonb not null default '1'::jsonb,
  xp integer not null default 0 check (xp >= 0),
  updated_at timestamptz not null default now(),
  primary key (student_id, day, habit_key)
);

create table if not exists public.camino_players (
  student_id uuid primary key references public.profiles (id) on delete cascade,
  sound boolean not null default true,
  xp integer not null default 0 check (xp >= 0),
  missions jsonb not null default '{}'::jsonb check (jsonb_typeof(missions) = 'object'),
  achievements jsonb not null default '{}'::jsonb check (jsonb_typeof(achievements) = 'object'),
  badges jsonb not null default '{}'::jsonb check (jsonb_typeof(badges) = 'object'),
  updated_at timestamptz not null default now()
);

create index if not exists athlete_habits_student_idx on public.athlete_habits (student_id, active);
create index if not exists camino_progress_student_day_idx on public.camino_progress (student_id, day desc);

-- Compatibilidad con instalaciones anteriores del esquema.
alter table public.athlete_habits add column if not exists config jsonb not null default '{}'::jsonb;
alter table public.camino_players add column if not exists missions jsonb not null default '{}'::jsonb;

alter table public.athlete_habits enable row level security;
alter table public.camino_progress enable row level security;
alter table public.camino_players enable row level security;

revoke all on public.athlete_habits from anon, public;
revoke all on public.camino_progress from anon, public;
revoke all on public.camino_players from anon, public;
revoke all on public.athlete_habits from authenticated;
revoke all on public.camino_progress from authenticated;
revoke all on public.camino_players from authenticated;

drop policy if exists "Trainers manage athlete habits" on public.athlete_habits;
create policy "Trainers manage athlete habits"
  on public.athlete_habits for all to authenticated
  using ((select public.is_trainer()))
  with check (
    (select public.is_trainer())
    and exists (select 1 from public.profiles where id = student_id and role = 'student')
  );

drop policy if exists "Students read own habits" on public.athlete_habits;
create policy "Students read own habits"
  on public.athlete_habits for select to authenticated
  using (student_id = (select auth.uid()));

drop policy if exists "Students manage own progress" on public.camino_progress;
create policy "Students manage own progress"
  on public.camino_progress for all to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

drop policy if exists "Trainers read progress" on public.camino_progress;
create policy "Trainers read progress"
  on public.camino_progress for select to authenticated
  using ((select public.is_trainer()));

drop policy if exists "Students manage own camino profile" on public.camino_players;
create policy "Students manage own camino profile"
  on public.camino_players for all to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

drop policy if exists "Trainers read camino profiles" on public.camino_players;
create policy "Trainers read camino profiles"
  on public.camino_players for select to authenticated
  using ((select public.is_trainer()));

grant select, insert, update, delete on public.athlete_habits to authenticated;
grant select, insert, update, delete on public.camino_progress to authenticated;
grant select, insert, update, delete on public.camino_players to authenticated;

-- Ranking público entre deportistas (solo nombre y XP, sin correos).
create or replace function public.camino_leaderboard()
returns table (student_id uuid, full_name text, xp bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    coalesce(nullif(p.full_name, ''), 'Alumno')::text,
    coalesce(cp.xp, 0)::bigint
  from public.profiles p
  left join public.camino_players cp on cp.student_id = p.id
  where p.role = 'student'
  order by 3 desc, 2 asc;
$$;

revoke all on function public.camino_leaderboard() from public;
grant execute on function public.camino_leaderboard() to authenticated;

-- After registering the trainer account through the app, promote only that
-- account from the SQL Editor. Replace the email before executing this line.
-- update public.profiles
-- set role = 'trainer'
-- where email = lower('trainer@example.com');
