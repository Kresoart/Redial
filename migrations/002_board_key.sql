alter table sessions add column if not exists board_key text not null default '';

create index if not exists sessions_board_idx on sessions (board_key, updated_at desc);
