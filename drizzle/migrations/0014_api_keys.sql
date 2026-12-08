create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null default '',
  prefix text not null,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
grant select, insert, update on public.api_keys to authenticated;
grant all on public.api_keys to service_role;
alter table public.api_keys enable row level security;
create policy "own keys read" on public.api_keys for select to authenticated using (user_id = auth.uid());
create policy "own keys insert" on public.api_keys for insert to authenticated with check (user_id = auth.uid());
create policy "own keys revoke" on public.api_keys for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create index api_keys_user_idx on public.api_keys(user_id);
alter table public.generations add column if not exists via_api boolean not null default false;
alter table public.image_generations add column if not exists via_api boolean not null default false;