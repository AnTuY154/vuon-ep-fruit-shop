-- Góc Quả — Supabase Auth + Postgres + RLS + Realtime
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  customer_name text not null default '',
  phone text not null default '',
  address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id text primary key,
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  phone text not null,
  address text not null,
  delivery_date date,
  items jsonb not null default '[]'::jsonb,
  subtotal bigint not null default 0,
  shipping_fee bigint not null default 0,
  total bigint not null default 0,
  payment_method text not null,
  payment_status text not null default 'Chưa thanh toán',
  payment_code text,
  status text not null default 'Mới',
  note text not null default '',
  source text not null default 'Web',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_customer_id_idx on public.orders(customer_id);
create index if not exists orders_status_idx on public.orders(status);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.admins where user_id = auth.uid()) $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id,email) values(new.id,new.email)
  on conflict(id) do update set email=excluded.email, updated_at=now();
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.orders enable row level security;
alter table public.push_subscriptions enable row level security;

drop policy if exists "profiles own select" on public.profiles;
create policy "profiles own select" on public.profiles for select using(auth.uid()=id or public.is_admin());
drop policy if exists "profiles own insert" on public.profiles;
create policy "profiles own insert" on public.profiles for insert with check(auth.uid()=id);
drop policy if exists "profiles own update" on public.profiles;
create policy "profiles own update" on public.profiles for update using(auth.uid()=id) with check(auth.uid()=id);
drop policy if exists "profiles own delete" on public.profiles;
create policy "profiles own delete" on public.profiles for delete using(auth.uid()=id);

drop policy if exists "admins self select" on public.admins;
create policy "admins self select" on public.admins for select using(auth.uid()=user_id or public.is_admin());

drop policy if exists "orders customer or admin select" on public.orders;
create policy "orders customer or admin select" on public.orders for select using(auth.uid()=customer_id or public.is_admin());
drop policy if exists "orders admin update" on public.orders;
create policy "orders admin update" on public.orders for update using(public.is_admin()) with check(public.is_admin());
-- Không cấp insert/delete cho client: server ghi đơn bằng service role sau khi tự tính giá/ship.
-- push_subscriptions không có policy client: chỉ server service role đọc/ghi.

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- Bootstrap admin đầu tiên sau khi Anh đăng ký tài khoản Supabase:
-- insert into public.admins(user_id,email,display_name)
-- select id,email,'Anh' from auth.users where email='tuan150419999@gmail.com'
-- on conflict(user_id) do nothing;
