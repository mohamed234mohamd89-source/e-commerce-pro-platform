-- Fix: every new account needs admin approval; restore approval-gated policies; let owners delete own listings.
-- Run once in Supabase SQL Editor, after all earlier migrations. Safe to run again.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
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

alter table public.profiles alter column seller_status set default 'pending';

drop policy if exists "Approved sellers create own listings" on public.vehicle_listings;
drop policy if exists "Approved sellers edit own listings" on public.vehicle_listings;
drop policy if exists "Approved sellers create rental listings" on public.rental_listings;
drop policy if exists "Approved sellers update rental listings" on public.rental_listings;
-- Only approved sellers can create or edit listings. Admin policy remains separate.
drop policy if exists "Authenticated users create own listings" on public.vehicle_listings;
create policy "Approved sellers create own listings"
on public.vehicle_listings for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and status in ('draft','pending')
  and is_sample = false
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.seller_status = 'approved'
      and p.role = 'user'
  )
);

drop policy if exists "Owners edit own unapproved listings" on public.vehicle_listings;
create policy "Approved sellers edit own listings"
on public.vehicle_listings for update to authenticated
using (
  owner_id = (select auth.uid())
  and status in ('draft','pending','rejected','approved')
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.seller_status = 'approved'
      and p.role = 'user'
  )
)
with check (
  owner_id = (select auth.uid())
  and status in ('draft','pending','rejected')
  and is_sample = false
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.seller_status = 'approved'
      and p.role = 'user'
  )
);

-- Rental listings follow the same seller approval gate.
drop policy if exists "Owners create rental listings" on public.rental_listings;
create policy "Approved sellers create rental listings"
on public.rental_listings for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and status = 'pending'
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.seller_status = 'approved'
      and p.role = 'user'
  )
);

drop policy if exists "Owners update pending rental listings" on public.rental_listings;
create policy "Approved sellers update rental listings"
on public.rental_listings for update to authenticated
using (
  owner_id = (select auth.uid())
  and status in ('pending','rejected')
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.seller_status = 'approved'
      and p.role = 'user'
  )
)
with check (
  owner_id = (select auth.uid())
  and status in ('pending','rejected')
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.seller_status = 'approved'
      and p.role = 'user'
  )
);

drop policy if exists "Owners delete own unapproved listings" on public.vehicle_listings;
drop policy if exists "Owners delete own listings" on public.vehicle_listings;
create policy "Owners delete own listings"
on public.vehicle_listings for delete to authenticated
using (owner_id = (select auth.uid()) and is_sample = false);

-- Check: review accounts that were auto-approved through email signup.
-- select id, full_name, contact_email, created_at from public.profiles
-- where phone is null and role = 'user' and seller_status = 'approved';
