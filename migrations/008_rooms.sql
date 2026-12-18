create table if not exists rooms (
  code text primary key,
  board_key text not null unique,
  created_at timestamptz not null default now()
);
