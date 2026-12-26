-- Persist hidden sample listing keys across all visitors.
create table if not exists public.hidden_sample_listings (
  sample_key text primary key,
  hidden_by uuid references auth.users(id) on delete set null default auth.uid(),
  hidden_at timestamptz not null default now()
);
alter table public.hidden_sample_listings enable row level security;

drop policy if exists "Anyone can read hidden sample keys" on public.hidden_sample_listings;
create policy "Anyone can read hidden sample keys"
on public.hidden_sample_listings for select
to anon, authenticated
using (true);

drop policy if exists "Admins hide sample listings" on public.hidden_sample_listings;
create policy "Admins hide sample listings"
on public.hidden_sample_listings for insert
to authenticated
with check ((select public.is_admin()) and hidden_by = (select auth.uid()));

drop policy if exists "Admins update hidden sample listings" on public.hidden_sample_listings;
create policy "Admins update hidden sample listings"
on public.hidden_sample_listings for update
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

drop policy if exists "Admins restore sample listings" on public.hidden_sample_listings;
create policy "Admins restore sample listings"
on public.hidden_sample_listings for delete
to authenticated
using ((select public.is_admin()));

grant select on public.hidden_sample_listings to anon, authenticated;
grant insert, update, delete on public.hidden_sample_listings to authenticated;
