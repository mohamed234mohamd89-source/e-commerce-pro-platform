-- E-commerce Pro: phone/password seller registration and admin approval
-- Run once in Supabase SQL Editor. Existing accounts remain approved and keep email login.

alter table public.profiles
  add column if not exists contact_email text,
  add column if not exists seller_status text not null default 'approved';

alter table public.profiles
  drop constraint if exists profiles_seller_status_check;
alter table public.profiles
  add constraint profiles_seller_status_check
  check (seller_status in ('pending','approved','rejected'));

-- Existing accounts are preserved and remain eligible to publish listings.
update public.profiles
set seller_status = 'approved'
where seller_status is null;

-- New phone-based registrations become pending. Legacy email accounts are unaffected.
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
    case when nullif(new.phone,'') is not null then 'pending' else 'approved' end
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        phone = coalesce(excluded.phone, public.profiles.phone),
        contact_email = coalesce(excluded.contact_email, public.profiles.contact_email);
  return new;
end;
$$;

-- Prevent users from approving themselves or changing their role.
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Changing profile role is not allowed';
    end if;
    if new.seller_status is distinct from old.seller_status then
      raise exception 'Changing seller approval status is not allowed';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_privileges on public.profiles;
create trigger profiles_protect_privileges
before update on public.profiles
for each row execute function public.protect_profile_privileges();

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

create or replace function public.review_seller_request(p_user_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only administrators can review seller requests'
      using errcode = '42501';
  end if;
  if p_status not in ('approved','rejected') then
    raise exception 'Invalid seller status';
  end if;
  update public.profiles
  set seller_status = p_status
  where id = p_user_id
    and role = 'user'
    and seller_status = 'pending';
  if not found then
    raise exception 'Pending seller request was not found';
  end if;
end;
$$;

revoke all on function public.review_seller_request(uuid,text) from public;
grant execute on function public.review_seller_request(uuid,text) to authenticated;
