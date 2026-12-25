-- Allow an owner to edit their own approved listing.
-- The application changes its status to pending in the same update,
-- so the edited listing must be reviewed by an administrator again.
drop policy if exists "Owners edit own unapproved listings" on public.vehicle_listings;
create policy "Owners edit own unapproved listings" on public.vehicle_listings
for update to authenticated
using (
  owner_id = (select auth.uid())
  and status in ('draft','pending','rejected','approved')
)
with check (
  owner_id = (select auth.uid())
  and status in ('draft','pending','rejected')
  and is_sample = false
);
