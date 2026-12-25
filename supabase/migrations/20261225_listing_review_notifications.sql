-- Listing review feedback and durable seller notifications
-- Apply once in the Supabase SQL Editor.

create table if not exists public.listing_notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid references public.vehicle_listings(id) on delete set null,
  event_type text not null check (event_type in ('approved','rejected')),
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists listing_notifications_owner_created_idx
  on public.listing_notifications(owner_id, created_at desc);

alter table public.listing_notifications enable row level security;

drop policy if exists "Owners read own listing notifications" on public.listing_notifications;
create policy "Owners read own listing notifications"
  on public.listing_notifications for select to authenticated
  using (owner_id = (select auth.uid()));

revoke insert, update, delete on public.listing_notifications from anon, authenticated;
grant select on public.listing_notifications to authenticated;

create or replace function public.review_vehicle_listing(
  p_listing_id uuid,
  p_status text,
  p_rejection_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_title text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'اجازه انجام این عملیات را ندارید.';
  end if;

  if p_status not in ('approved','rejected') then
    raise exception 'وضعیت بررسی نامعتبر است.';
  end if;

  if p_status = 'rejected' and length(btrim(coalesce(p_rejection_reason,''))) < 5 then
    raise exception 'برای رد آگهی باید دلیل روشن ثبت شود.';
  end if;

  update public.vehicle_listings
     set status = p_status,
         rejection_reason = case when p_status = 'rejected' then btrim(p_rejection_reason) else null end,
         approved_at = case when p_status = 'approved' then now() else null end
   where id = p_listing_id and status = 'pending'
   returning owner_id, title into v_owner_id, v_title;

  if v_owner_id is null then
    raise exception 'آگهی در انتظار بررسی پیدا نشد.';
  end if;

  insert into public.listing_notifications(owner_id, listing_id, event_type, message)
  values (
    v_owner_id,
    p_listing_id,
    p_status,
    case when p_status = 'approved'
      then 'آگهی «' || coalesce(v_title,'خودرو') || '» تأیید و منتشر شد.'
      else 'آگهی «' || coalesce(v_title,'خودرو') || '» رد شد. دلیل را در بخش مدیریت آگهی‌ها بخوان و اصلاح کن.'
    end
  );
end;
$$;

revoke all on function public.review_vehicle_listing(uuid,text,text) from public;
grant execute on function public.review_vehicle_listing(uuid,text,text) to authenticated;

create or replace function public.mark_listing_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'ابتدا وارد حساب کاربری شوید.';
  end if;
  update public.listing_notifications
     set is_read = true
   where id = p_notification_id and owner_id = auth.uid();
end;
$$;

revoke all on function public.mark_listing_notification_read(uuid) from public;
grant execute on function public.mark_listing_notification_read(uuid) to authenticated;
