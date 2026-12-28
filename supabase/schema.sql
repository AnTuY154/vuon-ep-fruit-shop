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

-- Góc Quả DB-only migration
create table if not exists public.categories (
 id text primary key, name text not null unique, sort_order int not null default 0,
 active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.products (
 id text primary key, name text not null, price bigint not null check(price>0), unit text not null default 'kg',
 sell_by_fruit boolean not null default false, price_per_fruit bigint check(price_per_fruit is null or price_per_fruit>0),
 old_price bigint check(old_price is null or old_price>0), stock numeric not null default 0 check(stock>=0),
 category_id text references public.categories(id) on delete set null, origin text not null default '',
 season text not null default 'Quanh năm', tag text, emoji text not null default '🍎', images jsonb not null default '[]'::jsonb,
 description text not null default '', rating numeric not null default 5 check(rating>=0 and rating<=5),
 sort_order int not null default 0, active boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.orders add column if not exists total_qty numeric not null default 0;
alter table public.orders add column if not exists regular_subtotal bigint not null default 0;
alter table public.orders add column if not exists fruit_estimated_total bigint not null default 0;
alter table public.orders add column if not exists requires_weight_confirmation boolean not null default false;
alter table public.orders add column if not exists shipping_distance_km numeric;
alter table public.orders add column if not exists shipping_matched_address text;
alter table public.orders add column if not exists payment_expires_at timestamptz;
alter table public.orders add column if not exists payment_transaction_id text;
alter table public.orders add column if not exists paid_amount bigint;
alter table public.orders add column if not exists paid_at timestamptz;
create unique index if not exists orders_payment_code_unique on public.orders(payment_code) where payment_code is not null;
create unique index if not exists orders_payment_transaction_unique on public.orders(payment_transaction_id) where payment_transaction_id is not null;
alter table public.categories enable row level security;
alter table public.products enable row level security;
drop policy if exists "categories public select" on public.categories;
create policy "categories public select" on public.categories for select using(active or public.is_admin());
drop policy if exists "products public select" on public.products;
create policy "products public select" on public.products for select using(active or public.is_admin());
insert into public.categories(id,name,sort_order) values ('trai-cay-theo-mua','Trái cây theo mùa',1),
('nhap-khau','Nhập khẩu',2),
('combo-gio-qua','Combo / Giỏ quà',3)
on conflict(id) do update set name=excluded.name,sort_order=excluded.sort_order,active=true,updated_at=now();
insert into public.products(id,name,price,unit,sell_by_fruit,price_per_fruit,old_price,stock,category_id,origin,season,tag,emoji,images,description,rating,sort_order) values
('xoai-cat-hoa-loc','Xoài cát Hòa Lộc',85000,'kg',true,null,99000,42,'trai-cay-theo-mua','Tiền Giang','Hạ','Bán chạy','🥭','["https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=800&q=80"]'::jsonb,'Xoài cát chín cây, thơm ngọt, thịt vàng dày, ít xơ.',4.9,1),
('cam-sanh','Cam sành',35000,'kg',true,10000,null,80,'trai-cay-theo-mua','Vĩnh Long','Đông',null,'🍊','["https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=800&q=80"]'::jsonb,'Cam sành mọng nước, chua ngọt cân bằng.',4.9,2),
('dua-hau','Dưa hấu ruột đỏ',22000,'kg',false,null,null,60,'trai-cay-theo-mua','Long An','Hạ','Mới','🍉','["https://images.unsplash.com/photo-1589984662646-e7b2e4962f18?auto=format&fit=crop&w=800&q=80"]'::jsonb,'Dưa hấu ruột đỏ, vỏ mỏng, ngọt mát.',4.8,3),
('buoi-da-xanh','Bưởi da xanh',65000,'kg',false,null,75000,35,'trai-cay-theo-mua','Bến Tre','Thu','Giảm giá','🍐','["https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f3/Pomelo_fruit.jpg/960px-Pomelo_fruit.jpg"]'::jsonb,'Bưởi da xanh ruột hồng, tép mọng, ngọt thanh.',4.9,4),
('dau-tay-da-lat','Dâu tây Đà Lạt',149000,'hộp 500g',false,null,null,24,'trai-cay-theo-mua','Đà Lạt','Xuân','Bán chạy','🍓','["https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=800&q=80"]'::jsonb,'Dâu tây Đà Lạt, đỏ mọng, chua ngọt.',4.8,5)
on conflict(id) do update set name=excluded.name,price=excluded.price,unit=excluded.unit,sell_by_fruit=excluded.sell_by_fruit,price_per_fruit=excluded.price_per_fruit,old_price=excluded.old_price,stock=excluded.stock,category_id=excluded.category_id,origin=excluded.origin,season=excluded.season,tag=excluded.tag,emoji=excluded.emoji,images=excluded.images,description=excluded.description,rating=excluded.rating,sort_order=excluded.sort_order,active=true,updated_at=now();
insert into public.orders(id,customer_name,phone,address,delivery_date,items,total_qty,subtotal,regular_subtotal,shipping_fee,total,payment_method,payment_status,payment_code,payment_transaction_id,paid_amount,paid_at,status,note,source,created_at,updated_at)
values('VE-20261228-914991','Anh Test SePay','0912345678','Test SePay - Hà Nội','2026-12-29','[{"productId":"dua-hau","name":"Dưa hấu ruột đỏ","qty":1,"unit":"kg","price":22000,"total":22000}]'::jsonb,1,22000,22000,20000,42000,'SePay QR','Đã thanh toán','DH8776692751','110977522',42000,'2026-12-28T04:03:18.015Z','Đã hủy','Đơn test SePay — không giao hàng','Web','2026-12-28T03:45:14.396Z',now())
on conflict(id) do update set status='Đã hủy',updated_at=now();
create or replace function public.create_order(p jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare item jsonb; prod public.products%rowtype;
begin
 for item in select * from jsonb_array_elements(p->'items') loop
  select * into prod from public.products where id=item->>'productId' and active for update;
  if not found then raise exception 'PRODUCT_NOT_FOUND:%',item->>'productId'; end if;
  if item->>'unit'=prod.unit then
   if (item->>'qty')::numeric>prod.stock then raise exception 'OUT_OF_STOCK:%:%',prod.name,prod.stock; end if;
   update public.products set stock=stock-(item->>'qty')::numeric,updated_at=now() where id=prod.id;
  end if;
 end loop;
 insert into public.orders(id,customer_id,customer_name,phone,address,delivery_date,items,total_qty,subtotal,regular_subtotal,fruit_estimated_total,requires_weight_confirmation,shipping_fee,shipping_distance_km,shipping_matched_address,total,payment_method,payment_status,payment_code,payment_expires_at,status,note,source,created_at,updated_at)
 values(p->>'id',nullif(p->>'customerId','')::uuid,p->>'customerName',p->>'phone',p->>'address',nullif(p->>'deliveryDate','')::date,p->'items',(p->>'totalQty')::numeric,(p->>'subtotal')::bigint,coalesce((p->>'regularSubtotal')::bigint,0),coalesce((p->>'fruitEstimatedTotal')::bigint,0),coalesce((p->>'requiresWeightConfirmation')::boolean,false),(p->>'shippingFee')::bigint,nullif(p->>'shippingDistanceKm','')::numeric,p->>'shippingMatchedAddress',(p->>'total')::bigint,p->>'paymentMethod',p->>'paymentStatus',nullif(p->>'paymentCode',''),nullif(p->>'paymentExpiresAt','')::timestamptz,p->>'status',coalesce(p->>'note',''),coalesce(p->>'source','Web'),(p->>'createdAt')::timestamptz,now());
 return jsonb_build_object('ok',true,'id',p->>'id');
end $$;
create or replace function public.record_sepay_payment(p_code text,p_txn text,p_amount bigint,p_paid_at timestamptz) returns jsonb
language plpgsql security definer set search_path=public as $$
declare o public.orders%rowtype;
begin
 select * into o from public.orders where payment_code=p_code for update;
 if not found then return jsonb_build_object('matched',false); end if;
 if o.payment_status='Đã thanh toán' then return jsonb_build_object('matched',true,'duplicate',true,'orderId',o.id); end if;
 update public.orders set payment_transaction_id=p_txn,paid_amount=p_amount,paid_at=p_paid_at,
 payment_status=case when p_amount>=total then 'Đã thanh toán' else payment_status end,updated_at=now() where id=o.id;
 return jsonb_build_object('matched',true,'duplicate',false,'amountMismatch',p_amount<o.total,'orderId',o.id);
end $$;
revoke all on function public.create_order(jsonb) from public,anon,authenticated;
revoke all on function public.record_sepay_payment(text,text,bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.create_order(jsonb) to service_role;
grant execute on function public.record_sepay_payment(text,text,bigint,timestamptz) to service_role;
select (select count(*) from public.categories) categories,(select count(*) from public.products) products,(select count(*) from public.orders) orders;
