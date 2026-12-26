-- A renter may only create a booking in the "requested" state (not pre-approve it).
drop policy if exists "Renters create own bookings" on public.rental_bookings;
create policy "Renters create own bookings" on public.rental_bookings for insert to authenticated
with check (
  renter_id = (select auth.uid()) and status = 'requested'
  and exists (select 1 from public.rental_listings l
              where l.id = rental_listing_id and l.status = 'approved' and l.owner_id <> (select auth.uid()))
);
notify pgrst, 'reload schema';
