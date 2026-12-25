-- IMPORTANT: if you ever re-run this file, run every file in supabase/migrations again afterwards, in name order.
-- E-commerce Pro: Supabase initial schema
-- Apply this file in Supabase SQL Editor. Never expose a service_role key in browser code.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text unique,
  city text,
  role text not null default 'user' check (role in ('user','admin','inspector')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vehicle_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text,
  brand text not null,
  model text not null,
  trim text,
  model_year integer check (model_year between 1300 and 1600),
  mileage_km integer not null default 0 check (mileage_km >= 0),
  condition text not null check (condition in ('new','used')),
  price_irr bigint not null check (price_irr >= 0),
  city text not null,
  color text,
  body_status text,
  paint_status text,
  engine_status text,
  transmission text,
  chassis_status text,
  fuel_type text,
  gear_type text,
  seller_type text not null default 'private' check (seller_type in ('private','dealer')),
  seller_name text,
  seller_phone text,
  status text not null default 'pending' check (status in ('draft','pending','approved','rejected','sold','archived')),
  is_sample boolean not null default false,
  rejection_reason text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint new_car_mileage_rule check (condition <> 'new' or mileage_km < 1000)
);

create table if not exists public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.vehicle_listings(id) on delete cascade,
  storage_path text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique(listing_id, storage_path)
);

create table if not exists public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null references public.vehicle_listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, listing_id)
);

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.vehicle_listings(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  status text not null default 'open' check (status in ('open','responded','closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.inspection_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid references public.vehicle_listings(id) on delete set null,
  vehicle_description text,
  address text not null,
  requested_at timestamptz not null,
  inspector_id uuid references public.profiles(id) on delete set null,
  status text not null default 'requested' check (status in ('requested','confirmed','in_progress','completed','cancelled')),
  quoted_price_irr bigint check (quoted_price_irr is null or quoted_price_irr >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.inspection_reports (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.inspection_requests(id) on delete cascade,
  inspector_id uuid not null references public.profiles(id),
  body jsonb not null default '{}'::jsonb,
  summary text,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.rental_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  brand text not null,
  model text not null,
  model_year integer,
  city text not null,
  daily_price_irr bigint not null check (daily_price_irr > 0),
  weekly_price_irr bigint check (weekly_price_irr is null or weekly_price_irr > 0),
  terms text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','unavailable','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rental_bookings (
  id uuid primary key default gen_random_uuid(),
  rental_listing_id uuid not null references public.rental_listings(id) on delete cascade,
  renter_id uuid not null references public.profiles(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  message text,
  status text not null default 'requested' check (status in ('requested','accepted','rejected','cancelled','completed')),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.installment_products (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  brand text not null,
  model text not null,
  vehicle_price_irr bigint not null check (vehicle_price_irr > 0),
  min_down_payment_percent numeric(5,2) not null default 30 check (min_down_payment_percent between 0 and 100),
  max_term_months integer not null default 36 check (max_term_months > 0),
  details text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.installment_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.installment_products(id),
  down_payment_irr bigint not null check (down_payment_irr >= 0),
  term_months integer not null check (term_months > 0),
  status text not null default 'submitted' check (status in ('submitted','reviewing','approved','rejected','cancelled')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists listings_public_search_idx on public.vehicle_listings(status, brand, model, city, model_year);
create index if not exists listings_owner_idx on public.vehicle_listings(owner_id, created_at desc);
create index if not exists listing_images_listing_idx on public.listing_images(listing_id, sort_order);
create index if not exists inquiries_buyer_idx on public.inquiries(buyer_id, created_at desc);
create index if not exists inspection_requests_owner_idx on public.inspection_requests(requester_id, created_at desc);
create index if not exists rental_listings_search_idx on public.rental_listings(status, city, brand, model);
create index if not exists rental_bookings_renter_idx on public.rental_bookings(renter_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists listings_set_updated_at on public.vehicle_listings;
create trigger listings_set_updated_at before update on public.vehicle_listings
for each row execute function public.set_updated_at();
drop trigger if exists rentals_set_updated_at on public.rental_listings;
create trigger rentals_set_updated_at before update on public.rental_listings
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name',''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin');
$$;

create or replace function public.is_inspector()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('inspector','admin'));
$$;

alter table public.profiles enable row level security;
alter table public.vehicle_listings enable row level security;
alter table public.listing_images enable row level security;
alter table public.favorites enable row level security;
alter table public.inquiries enable row level security;
alter table public.inspection_requests enable row level security;
alter table public.inspection_reports enable row level security;
alter table public.rental_listings enable row level security;
alter table public.rental_bookings enable row level security;
alter table public.installment_products enable row level security;
alter table public.installment_applications enable row level security;

drop policy if exists "Profiles visible to owner or admin" on public.profiles;
create policy "Profiles visible to owner or admin" on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "Users update own basic profile" on public.profiles;
create policy "Users update own basic profile" on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()) and role = 'user');

drop policy if exists "Public sees approved listings and owners see own" on public.vehicle_listings;
create policy "Public sees approved listings and owners see own" on public.vehicle_listings for select
using (status = 'approved' or owner_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "Authenticated users create own listings" on public.vehicle_listings;
create policy "Authenticated users create own listings" on public.vehicle_listings for insert to authenticated
with check (owner_id = (select auth.uid()) and status in ('draft','pending') and is_sample = false);
drop policy if exists "Owners edit own unapproved listings" on public.vehicle_listings;
create policy "Owners edit own unapproved listings" on public.vehicle_listings for update to authenticated
using (owner_id = (select auth.uid()) and status in ('draft','pending','rejected','approved'))
with check (owner_id = (select auth.uid()) and status in ('draft','pending','rejected') and is_sample = false);
drop policy if exists "Admins manage listings" on public.vehicle_listings;
create policy "Admins manage listings" on public.vehicle_listings for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Images follow listing visibility" on public.listing_images;
create policy "Images follow listing visibility" on public.listing_images for select
using (exists (select 1 from public.vehicle_listings l where l.id = listing_id and (l.status = 'approved' or l.owner_id = (select auth.uid()) or (select public.is_admin()))));
drop policy if exists "Owners add images to own listings" on public.listing_images;
create policy "Owners add images to own listings" on public.listing_images for insert to authenticated
with check (exists (select 1 from public.vehicle_listings l where l.id = listing_id and l.owner_id = (select auth.uid()) and l.status in ('draft','pending')));
drop policy if exists "Owners delete images from own listings" on public.listing_images;
create policy "Owners delete images from own listings" on public.listing_images for delete to authenticated
using (exists (select 1 from public.vehicle_listings l where l.id = listing_id and l.owner_id = (select auth.uid()) and l.status in ('draft','pending')));

drop policy if exists "Users manage own favorites" on public.favorites;
create policy "Users manage own favorites" on public.favorites for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "Buyer and admin read inquiries" on public.inquiries;
create policy "Buyer and admin read inquiries" on public.inquiries for select to authenticated
using (buyer_id = (select auth.uid()) or (select public.is_admin()) or exists (select 1 from public.vehicle_listings l where l.id = listing_id and l.owner_id = (select auth.uid())));
drop policy if exists "Buyer creates inquiry" on public.inquiries;
create policy "Buyer creates inquiry" on public.inquiries for insert to authenticated
with check (buyer_id = (select auth.uid()) and exists (select 1 from public.vehicle_listings l where l.id = listing_id and l.status = 'approved' and l.owner_id <> (select auth.uid())));
drop policy if exists "Admins manage inquiries" on public.inquiries;
create policy "Admins manage inquiries" on public.inquiries for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Requester inspector admin see inspection requests" on public.inspection_requests;
create policy "Requester inspector admin see inspection requests" on public.inspection_requests for select to authenticated
using (requester_id = (select auth.uid()) or inspector_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "Users create own inspection requests" on public.inspection_requests;
create policy "Users create own inspection requests" on public.inspection_requests for insert to authenticated
with check (requester_id = (select auth.uid()));
drop policy if exists "Admins and inspectors update inspection requests" on public.inspection_requests;
create policy "Admins and inspectors update inspection requests" on public.inspection_requests for update to authenticated
using (inspector_id = (select auth.uid()) or (select public.is_admin())) with check (inspector_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Requester and assigned inspector read reports" on public.inspection_reports;
create policy "Requester and assigned inspector read reports" on public.inspection_reports for select to authenticated
using (inspector_id = (select auth.uid()) or (select public.is_admin()) or exists (select 1 from public.inspection_requests r where r.id = request_id and r.requester_id = (select auth.uid())));
drop policy if exists "Inspectors create reports" on public.inspection_reports;
create policy "Inspectors create reports" on public.inspection_reports for insert to authenticated
with check (inspector_id = (select auth.uid()) and (select public.is_inspector()) and exists (select 1 from public.inspection_requests r where r.id = request_id and r.inspector_id = (select auth.uid())));

drop policy if exists "Public sees approved rental listings" on public.rental_listings;
create policy "Public sees approved rental listings" on public.rental_listings for select
using (status = 'approved' or owner_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "Owners create rental listings" on public.rental_listings;
create policy "Owners create rental listings" on public.rental_listings for insert to authenticated
with check (owner_id = (select auth.uid()) and status = 'pending');
drop policy if exists "Owners update pending rental listings" on public.rental_listings;
create policy "Owners update pending rental listings" on public.rental_listings for update to authenticated
using (owner_id = (select auth.uid()) and status in ('pending','rejected'))
with check (owner_id = (select auth.uid()) and status in ('pending','rejected'));
drop policy if exists "Admins manage rental listings" on public.rental_listings;
create policy "Admins manage rental listings" on public.rental_listings for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Renter owner admin read bookings" on public.rental_bookings;
create policy "Renter owner admin read bookings" on public.rental_bookings for select to authenticated
using (renter_id = (select auth.uid()) or (select public.is_admin()) or exists (select 1 from public.rental_listings l where l.id = rental_listing_id and l.owner_id = (select auth.uid())));
drop policy if exists "Renters create own bookings" on public.rental_bookings;
create policy "Renters create own bookings" on public.rental_bookings for insert to authenticated
with check (renter_id = (select auth.uid()) and exists (select 1 from public.rental_listings l where l.id = rental_listing_id and l.status = 'approved' and l.owner_id <> (select auth.uid())));
drop policy if exists "Admins manage bookings" on public.rental_bookings;
create policy "Admins manage bookings" on public.rental_bookings for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Active installment products public read" on public.installment_products;
create policy "Active installment products public read" on public.installment_products for select
using (is_active = true or (select public.is_admin()));
drop policy if exists "Admins manage installment products" on public.installment_products;
create policy "Admins manage installment products" on public.installment_products for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Applicants and admins read applications" on public.installment_applications;
create policy "Applicants and admins read applications" on public.installment_applications for select to authenticated
using (applicant_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "Applicants create own applications" on public.installment_applications;
create policy "Applicants create own applications" on public.installment_applications for insert to authenticated
with check (applicant_id = (select auth.uid()) and status = 'submitted');
drop policy if exists "Admins manage applications" on public.installment_applications;
create policy "Admins manage applications" on public.installment_applications for update to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

-- Create a private storage bucket named vehicle-photos in the Supabase Dashboard.
-- Suggested limits: image/jpeg,image/png,image/webp; 8 MB per file.
-- For a public photo bucket, apply the storage policies in SUPABASE_SETUP.md.
