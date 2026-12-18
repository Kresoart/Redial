alter table sessions add column if not exists plan jsonb;
alter table sessions add column if not exists decision jsonb;
