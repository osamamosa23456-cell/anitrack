-- AniTrack database schema for Supabase (PostgreSQL)
-- Run this once in the Supabase SQL editor (Dashboard -> SQL Editor -> New query -> paste -> Run).
-- Safe to re-run: objects are created with IF NOT EXISTS / OR REPLACE where possible.

-- ---------------------------------------------------------------------------
-- Profiles: one row per user. Holds settings and the persistent taste profile.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text,
  theme         text not null default 'dark' check (theme in ('dark', 'light')),
  spoiler_level text not null default 'none' check (spoiler_level in ('none', 'minor', 'all')),
  title_language text not null default 'english' check (title_language in ('english', 'romaji')),
  preferences   jsonb not null default '{}'::jsonb,
  imported_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Media cache: AniList metadata we need for stats and rules (episodes, status,
-- genres...). Shared, non-personal data. The full AniList payload is in `data`.
-- ---------------------------------------------------------------------------
create table if not exists public.media_cache (
  anilist_id   integer primary key,
  title        text not null,
  episodes     integer,
  duration     integer,            -- minutes per episode
  status       text,               -- FINISHED | RELEASING | NOT_YET_RELEASED | CANCELLED | HIATUS
  format       text,
  season       text,
  season_year  integer,
  genres       text[] not null default '{}',
  cover        text,
  data         jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- List entries: the personal tracker.
-- ---------------------------------------------------------------------------
create table if not exists public.list_entries (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  anilist_id      integer references public.media_cache(anilist_id),
  title           text not null,          -- display title (fallback when not matched yet)
  search_query    text,                   -- query used to match imported titles on AniList
  match_state     text not null default 'matched'
                   check (match_state in ('matched', 'pending', 'uncertain', 'not_found')),
  status          text not null
                   check (status in ('WATCHING','COMPLETED','PLANNING','PAUSED','DROPPED',
                                     'NEEDS_CONFIRMATION','NEEDS_REVIEW','NOT_WATCHED','NOT_INTERESTED')),
  progress        integer not null default 0 check (progress >= 0),
  score           numeric(3,1) check (score is null or (score >= 0 and score <= 10)),
  notes           text,
  review          text,
  rewatch_count   integer not null default 0 check (rewatch_count >= 0),
  favourite       boolean not null default false,
  started_at      date,
  completed_at    date,
  import_note     text,                   -- context recorded during the history import
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create unique index if not exists list_entries_user_media_uidx
  on public.list_entries(user_id, anilist_id) where anilist_id is not null;
create index if not exists list_entries_user_idx on public.list_entries(user_id, status);

-- ---------------------------------------------------------------------------
-- Activity log: progress changes etc. Feeds monthly/yearly activity stats.
-- ---------------------------------------------------------------------------
create table if not exists public.activity (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  entry_id    uuid references public.list_entries(id) on delete set null,
  anilist_id  integer,
  kind        text not null,   -- progress | status | score | added | removed
  episodes    integer not null default 0,  -- episodes watched in this event (for activity charts)
  payload     jsonb not null default '{}'::jsonb,
  source      text not null default 'app' check (source in ('app', 'ai', 'import')),
  created_at  timestamptz not null default now()
);
create index if not exists activity_user_idx on public.activity(user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Ask AI: conversations, messages, and pending (confirm-first) actions.
-- ---------------------------------------------------------------------------
create table if not exists public.chat_conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null default 'New conversation',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists chat_conversations_user_idx on public.chat_conversations(user_id, updated_at desc);

create table if not exists public.chat_messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.chat_conversations(id) on delete cascade,
  user_id          uuid not null references auth.users(id) on delete cascade,
  role             text not null check (role in ('user', 'assistant')),
  content          text not null,
  meta             jsonb not null default '{}'::jsonb,   -- sources, tool activity, action ids
  created_at       timestamptz not null default now()
);
create index if not exists chat_messages_conv_idx on public.chat_messages(conversation_id, created_at);

create table if not exists public.pending_actions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  conversation_id  uuid references public.chat_conversations(id) on delete cascade,
  kind             text not null check (kind in ('update', 'remove', 'add')),
  payload          jsonb not null,
  summary          text not null,
  state            text not null default 'pending' check (state in ('pending', 'confirmed', 'rejected', 'failed')),
  result           text,
  created_at       timestamptz not null default now(),
  resolved_at      timestamptz
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists trg_profiles_touch on public.profiles;
create trigger trg_profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_entries_touch on public.list_entries;
create trigger trg_entries_touch before update on public.list_entries
  for each row execute function public.touch_updated_at();

-- Create a profile automatically when a user signs up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security: every personal table is private to its owner.
-- ---------------------------------------------------------------------------
alter table public.profiles           enable row level security;
alter table public.media_cache        enable row level security;
alter table public.list_entries       enable row level security;
alter table public.activity           enable row level security;
alter table public.chat_conversations enable row level security;
alter table public.chat_messages      enable row level security;
alter table public.pending_actions    enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "media readable" on public.media_cache;
create policy "media readable" on public.media_cache for select to authenticated using (true);
drop policy if exists "media insert" on public.media_cache;
create policy "media insert" on public.media_cache for insert to authenticated with check (true);
drop policy if exists "media update" on public.media_cache;
create policy "media update" on public.media_cache for update to authenticated using (true) with check (true);

drop policy if exists "own entries" on public.list_entries;
create policy "own entries" on public.list_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own activity" on public.activity;
create policy "own activity" on public.activity
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own conversations" on public.chat_conversations;
create policy "own conversations" on public.chat_conversations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own messages" on public.chat_messages;
create policy "own messages" on public.chat_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own actions" on public.pending_actions;
create policy "own actions" on public.pending_actions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- API access. Newer Supabase projects may not grant table access to the API
-- roles automatically, so grant it explicitly (RLS above still limits rows).
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
