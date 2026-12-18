create table if not exists sessions (
  id text primary key,
  token text not null,
  caller_id text not null,
  status text not null default 'pending',
  sample boolean not null default false,
  coach_lang text not null default 'en',
  call_lang text not null default 'en',
  scenario text not null default 'other',
  topic text not null default '',
  name text not null default '',
  scenes jsonb not null default '[]'::jsonb,
  research jsonb,
  report jsonb,
  turns jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sessions_updated_idx on sessions (updated_at desc);

create table if not exists learners (
  caller_id text primary key,
  name text not null default '',
  level text not null default '',
  weak_spots jsonb not null default '[]'::jsonb,
  upcoming_call text not null default '',
  coach_lang text not null default 'en',
  call_lang text not null default 'en',
  updated_at timestamptz not null default now()
);

create table if not exists research_cache (
  cache_key text primary key,
  research jsonb not null,
  cached_at timestamptz not null default now()
);
