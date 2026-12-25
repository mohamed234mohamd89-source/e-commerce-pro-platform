-- Allow owners to delete only their own unapproved vehicle listings.
-- Run once in Supabase SQL Editor for projects that already applied schema.sql.

drop policy if exists "Owners delete own unapproved listings" on public.vehicle_listings;
create policy "Owners delete own unapproved listings"
on public.vehicle_listings
for delete to authenticated
using (
  owner_id = (select auth.uid())
  and status in ('draft','pending','rejected')
  and is_sample = false
);
