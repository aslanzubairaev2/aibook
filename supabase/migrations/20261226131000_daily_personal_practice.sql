-- User-specific teacher observations and practice attempts; service-role only.
create table if not exists public.daily_practice_lessons (
  user_id uuid not null references auth.users(id) on delete cascade,
  client_key text not null,
  lesson_day date not null,
  observations jsonb not null check (jsonb_typeof(observations) = 'array'),
  created_at timestamptz not null default now(),
  primary key(user_id, client_key)
);
create index if not exists daily_practice_lessons_user_day on public.daily_practice_lessons(user_id, lesson_day desc);
create table if not exists public.daily_practice_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  focus text not null,
  day date not null,
  slot integer not null check (slot in (0,1)),
  response_mode text not null default 'written' check (response_mode in ('written','quick')),
  outcome text not null check (outcome in ('correct','incorrect','assisted','technical')),
  created_at timestamptz not null default now(),
  primary key(user_id, day, focus, slot)
);
alter table public.daily_practice_lessons enable row level security;
alter table public.daily_practice_attempts enable row level security;
revoke all on public.daily_practice_lessons, public.daily_practice_attempts from anon, authenticated;
grant select, insert on public.daily_practice_lessons, public.daily_practice_attempts to service_role;
