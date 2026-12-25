alter table public.vehicle_listings
  add column if not exists seller_type text not null default 'private',
  add column if not exists seller_name text,
  add column if not exists seller_phone text;

alter table public.vehicle_listings
  drop constraint if exists vehicle_listings_seller_type_check;

alter table public.vehicle_listings
  add constraint vehicle_listings_seller_type_check
  check (seller_type in ('private','dealer'));
