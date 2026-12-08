create type public.app_role as enum ('admin','user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id=_user_id and role=_role) $$;

create policy "own roles" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  credits numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for select to authenticated using (id = auth.uid() or public.has_role(auth.uid(),'admin'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  if not exists (select 1 from public.user_roles where role='admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.settings (
  id int primary key default 1 check (id = 1),
  markup numeric(6,2) not null default 1.0,
  recharge_url text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1);
grant select on public.settings to anon, authenticated;
grant all on public.settings to service_role;
alter table public.settings enable row level security;
create policy "read settings" on public.settings for select to anon, authenticated using (true);
create policy "admin update settings" on public.settings for update to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
grant update on public.settings to authenticated;

create table public.redeem_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  credits numeric(12,2) not null,
  used_by uuid,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
grant select on public.redeem_codes to authenticated;
grant all on public.redeem_codes to service_role;
alter table public.redeem_codes enable row level security;
create policy "admin codes" on public.redeem_codes for select to authenticated using (public.has_role(auth.uid(),'admin'));

create or replace function public.redeem_code(_code text)
returns numeric language plpgsql security definer set search_path = public as $$
declare c public.redeem_codes; newbal numeric;
begin
  if auth.uid() is null then raise exception '请先登录'; end if;
  select * into c from public.redeem_codes where code = upper(trim(_code)) for update;
  if not found then raise exception '卡密不存在'; end if;
  if c.used_by is not null then raise exception '卡密已被使用'; end if;
  update public.redeem_codes set used_by = auth.uid(), used_at = now() where id = c.id;
  update public.profiles set credits = credits + c.credits where id = auth.uid() returning credits into newbal;
  return newbal;
end $$;
revoke execute on function public.redeem_code(text) from anon;
grant execute on function public.redeem_code(text) to authenticated;

create table public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  qora_id text,
  route_id text not null,
  model_name text,
  prompt text not null default '',
  duration int,
  resolution text,
  ratio text,
  cost numeric(12,2) not null default 0,
  status text not null default 'submitting',
  progress int,
  error text,
  video_url text,
  refunded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.generations to authenticated;
grant all on public.generations to service_role;
alter table public.generations enable row level security;
create policy "own gens" on public.generations for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
create index on public.generations (user_id, created_at desc);

create or replace function public.charge_credits(_user uuid, _amount numeric)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set credits = credits - _amount where id = _user and credits >= _amount;
  return found;
end $$;
create or replace function public.add_credits(_user uuid, _amount numeric)
returns void language sql security definer set search_path = public as $$
  update public.profiles set credits = credits + _amount where id = _user;
$$;
revoke execute on function public.charge_credits(uuid, numeric) from public, anon, authenticated;
revoke execute on function public.add_credits(uuid, numeric) from public, anon, authenticated;
grant execute on function public.charge_credits(uuid, numeric) to service_role;
grant execute on function public.add_credits(uuid, numeric) to service_role;