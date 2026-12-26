-- AutoHub: leasing fields, booking workflow, campaign manager and persistent sample hiding.
-- Apply after existing project migrations. Safe to run repeatedly.

-- Repair seller approval defaults without changing existing approved accounts.
alter table public.profiles add column if not exists contact_email text;
alter table public.profiles add column if not exists seller_status text not null default 'pending';
alter table public.profiles alter column seller_status set default 'pending';
alter table public.profiles drop constraint if exists profiles_seller_status_check;
alter table public.profiles add constraint profiles_seller_status_check
  check (seller_status in ('pending','approved','rejected'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, contact_email, seller_status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name',''),
    nullif(new.phone,''),
    nullif(new.raw_user_meta_data ->> 'contact_email',''),
    'pending'
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        phone = coalesce(excluded.phone, public.profiles.phone),
        contact_email = coalesce(excluded.contact_email, public.profiles.contact_email);
  return new;
end;
$$;

-- Leasing listing data. Existing columns and rows remain intact.
alter table public.rental_listings
  add column if not exists hourly_price_irr bigint check (hourly_price_irr is null or hourly_price_irr > 0),
  add column if not exists mileage_km integer not null default 0 check (mileage_km >= 0),
  add column if not exists engine_status text,
  add column if not exists transmission_status text,
  add column if not exists body_status text,
  add column if not exists document_status text,
  add column if not exists max_km_per_day integer check (max_km_per_day is null or max_km_per_day >= 0),
  add column if not exists extra_km_fee_irr bigint check (extra_km_fee_irr is null or extra_km_fee_irr >= 0),
  add column if not exists deposit_irr bigint not null default 0 check (deposit_irr >= 0),
  add column if not exists delivery_terms text,
  add column if not exists return_terms text,
  add column if not exists photo_paths text[] not null default '{}';

alter table public.rental_bookings
  add column if not exists duration_unit text not null default 'daily',
  add column if not exists duration_count integer not null default 1 check (duration_count > 0),
  add column if not exists start_at timestamptz,
  add column if not exists end_at timestamptz,
  add column if not exists quoted_price_irr bigint check (quoted_price_irr is null or quoted_price_irr >= 0),
  add column if not exists deposit_snapshot_irr bigint check (deposit_snapshot_irr is null or deposit_snapshot_irr >= 0),
  add column if not exists mileage_limit_snapshot integer,
  add column if not exists extra_km_fee_snapshot_irr bigint,
  add column if not exists owner_note text;
alter table public.rental_bookings drop constraint if exists rental_bookings_duration_unit_check;
alter table public.rental_bookings add constraint rental_bookings_duration_unit_check
  check (duration_unit in ('hourly','daily','weekly'));

-- Public campaign banners are controlled entirely from the admin panel.
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slogan text,
  image_path text,
  target_url text,
  placement text not null default 'home_top'
    check (placement in ('home_top','home_mid','leasing')),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists campaigns_public_idx on public.campaigns(is_active, placement, starts_at, ends_at);

-- Persistent hiding of front-end sample cards, so admins can remove demo items without editing code.
create table if not exists public.hidden_sample_listings (
  sample_key text primary key,
  hidden_by uuid references public.profiles(id),
  hidden_at timestamptz not null default now()
);

alter table public.campaigns enable row level security;
alter table public.hidden_sample_listings enable row level security;

drop policy if exists "Public reads active campaigns" on public.campaigns;
create policy "Public reads active campaigns" on public.campaigns for select
using (is_active = true and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
drop policy if exists "Admins manage campaigns" on public.campaigns;
create policy "Admins manage campaigns" on public.campaigns for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Public reads hidden sample keys" on public.hidden_sample_listings;
create policy "Public reads hidden sample keys" on public.hidden_sample_listings for select using (true);
drop policy if exists "Admins manage hidden sample keys" on public.hidden_sample_listings;
create policy "Admins manage hidden sample keys" on public.hidden_sample_listings for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

-- Reinstate seller approval checks on rental write operations; admin policy remains independent.
drop policy if exists "Owners create rental listings" on public.rental_listings;
drop policy if exists "Approved sellers create rental listings" on public.rental_listings;
create policy "Approved sellers create rental listings"
on public.rental_listings for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and status = 'pending'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid())
    and p.seller_status = 'approved' and p.role = 'user')
);
drop policy if exists "Owners update pending rental listings" on public.rental_listings;
drop policy if exists "Approved sellers update rental listings" on public.rental_listings;
create policy "Approved sellers update rental listings"
on public.rental_listings for update to authenticated
using (owner_id = (select auth.uid()) and status in ('pending','rejected')
  and exists (select 1 from public.profiles p where p.id = (select auth.uid())
    and p.seller_status = 'approved' and p.role = 'user'))
with check (owner_id = (select auth.uid()) and status in ('pending','rejected')
  and exists (select 1 from public.profiles p where p.id = (select auth.uid())
    and p.seller_status = 'approved' and p.role = 'user'));

-- Owners may accept/reject/complete requests only for their own rental listings.
drop policy if exists "Owners manage rental booking decisions" on public.rental_bookings;
create policy "Owners manage rental booking decisions" on public.rental_bookings for update to authenticated
using (exists (select 1 from public.rental_listings l where l.id = rental_listing_id and l.owner_id = (select auth.uid())))
with check (exists (select 1 from public.rental_listings l where l.id = rental_listing_id and l.owner_id = (select auth.uid())));

-- Rental owners may only change booking status and their own note, never renter or quote data.
create or replace function public.protect_rental_booking_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $protect$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.rental_listing_id is distinct from old.rental_listing_id
      or new.renter_id is distinct from old.renter_id
      or new.start_date is distinct from old.start_date
      or new.end_date is distinct from old.end_date
      or new.start_at is distinct from old.start_at
      or new.end_at is distinct from old.end_at
      or new.duration_unit is distinct from old.duration_unit
      or new.duration_count is distinct from old.duration_count
      or new.quoted_price_irr is distinct from old.quoted_price_irr
      or new.deposit_snapshot_irr is distinct from old.deposit_snapshot_irr
      or new.mileage_limit_snapshot is distinct from old.mileage_limit_snapshot
      or new.extra_km_fee_snapshot_irr is distinct from old.extra_km_fee_snapshot_irr
      or new.message is distinct from old.message then
      raise exception 'Rental owners may only update booking status and owner note';
    end if;
    if new.status not in ('accepted','rejected','completed') then
      raise exception 'Invalid rental booking status';
    end if;
    if old.status = 'requested' and new.status not in ('accepted','rejected')
      or old.status = 'accepted' and new.status <> 'completed' then
      raise exception 'Invalid rental booking state transition';
    end if;
  end if;
  return new;
end;
$protect$;
drop trigger if exists rental_booking_protect_update on public.rental_bookings;
create trigger rental_booking_protect_update
before update on public.rental_bookings
for each row execute function public.protect_rental_booking_update();

-- Private rental vehicle documents. These files are never publicly readable.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vehicle-documents','vehicle-documents',false,15728640,array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set public = false, file_size_limit = 15728640,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png'];

create table if not exists public.rental_documents (
  id uuid primary key default gen_random_uuid(),
  rental_listing_id uuid not null references public.rental_listings(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text,
  created_at timestamptz not null default now()
);
create index if not exists rental_documents_listing_idx on public.rental_documents(rental_listing_id);
alter table public.rental_documents enable row level security;
drop policy if exists "Owners and admins read rental documents" on public.rental_documents;
create policy "Owners and admins read rental documents" on public.rental_documents for select to authenticated
using (owner_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "Owners add own rental documents" on public.rental_documents;
create policy "Owners add own rental documents" on public.rental_documents for insert to authenticated
with check (owner_id = (select auth.uid()) and exists (
  select 1 from public.rental_listings l where l.id = rental_listing_id and l.owner_id = (select auth.uid())
));
drop policy if exists "Owners and admins delete rental documents" on public.rental_documents;
create policy "Owners and admins delete rental documents" on public.rental_documents for delete to authenticated
using (owner_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Owners delete own pending rental listings" on public.rental_listings;
create policy "Owners delete own pending rental listings" on public.rental_listings for delete to authenticated
using (owner_id = (select auth.uid()) and status in ('pending','rejected'));

drop policy if exists "Owners upload own rental documents" on storage.objects;
create policy "Owners upload own rental documents" on storage.objects for insert to authenticated
with check (bucket_id = 'vehicle-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Owners and admins read rental documents" on storage.objects;
create policy "Owners and admins read rental documents" on storage.objects for select to authenticated
using (bucket_id = 'vehicle-documents' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
drop policy if exists "Owners and admins delete rental documents" on storage.objects;
create policy "Owners and admins delete rental documents" on storage.objects for delete to authenticated
using (bucket_id = 'vehicle-documents' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));

-- Storage: admins can upload campaign art into the existing public vehicle-photos bucket.
drop policy if exists "Admins upload campaign images" on storage.objects;
create policy "Admins upload campaign images" on storage.objects for insert to authenticated
with check (bucket_id = 'vehicle-photos' and name like 'campaigns/%' and (select public.is_admin()));
drop policy if exists "Admins update campaign images" on storage.objects;
create policy "Admins update campaign images" on storage.objects for update to authenticated
using (bucket_id = 'vehicle-photos' and name like 'campaigns/%' and (select public.is_admin()))
with check (bucket_id = 'vehicle-photos' and name like 'campaigns/%' and (select public.is_admin()));
drop policy if exists "Admins delete campaign images" on storage.objects;
create policy "Admins delete campaign images" on storage.objects for delete to authenticated
using (bucket_id = 'vehicle-photos' and name like 'campaigns/%' and (select public.is_admin()));

drop policy if exists "Admins delete vehicle photos" on storage.objects;
create policy "Admins delete vehicle photos" on storage.objects for delete to authenticated
using (bucket_id = 'vehicle-photos' and (select public.is_admin()));

create or replace function public.set_campaign_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists campaigns_set_updated_at on public.campaigns;
create trigger campaigns_set_updated_at before update on public.campaigns
for each row execute function public.set_campaign_updated_at();

