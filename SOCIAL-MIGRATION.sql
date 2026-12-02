create table if not exists public.gr_social_snapshot (
 id integer primary key check (id=1),
 data jsonb not null default '[]'::jsonb
);
alter table public.gr_social_snapshot enable row level security;
revoke all on public.gr_social_snapshot from anon, authenticated;
grant select, insert, update on public.gr_social_snapshot to service_role;
