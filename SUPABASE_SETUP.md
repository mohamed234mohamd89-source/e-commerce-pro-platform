# اتصال E-commerce Pro به Supabase

این مرحله زیرساخت دیتابیس را آماده می‌کند؛ هنوز هیچ کلید یا اطلاعات محرمانه‌ای داخل مخزن قرار نگرفته است.

## 1) ساخت پروژه
1. در https://supabase.com ثبت‌نام و یک پروژه جدید بسازید.
2. Region نزدیک به کاربران هدف را انتخاب کنید.
3. رمز دیتابیس را در محل امن نگه دارید؛ آن را در GitHub یا فایل‌های سایت قرار ندهید.
4. از بخش SQL Editor فایل `supabase/schema.sql` را کامل اجرا کنید.

## 2) ساخت فضای تصاویر
در Storage یک bucket با نام `vehicle-photos` بسازید. در شروع بهتر است bucket عمومی فقط برای عکس‌های آگهی باشد؛ مدارک هویتی یا اسناد خصوصی را هرگز در bucket عمومی قرار ندهید.
برای عکس‌های عمومی آگهی، پس از ساخت bucket عمومی، این سیاست‌ها را در SQL Editor اجرا کنید:
```sql
create policy "Public read vehicle photos" on storage.objects
for select to public using (bucket_id = 'vehicle-photos');

create policy "Users upload own vehicle photos" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'vehicle-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users update own vehicle photos" on storage.objects
for update to authenticated
using (
  bucket_id = 'vehicle-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'vehicle-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users delete own vehicle photos" on storage.objects
for delete to authenticated
using (
  bucket_id = 'vehicle-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
```
فایل‌ها را در مسیر `<user-id>/<listing-id>/<filename>` ذخیره کنید. این bucket فقط برای عکس عمومی خودرو است؛ مدارک هویتی و اسناد خصوصی نباید در آن قرار بگیرند.

## 3) نقش مدیر
ثبت‌نام عمومی نباید بتواند نقش خودش را به `admin` یا `inspector` تغییر دهد. پس از ساخت اولین حساب، مدیر باید نقش آن حساب را فقط از محیط امن SQL Editor تغییر دهد:
```sql
update public.profiles
set role = 'admin'
where id = 'AUTH_USER_UUID';
```
UUID حساب را از Authentication > Users بردارید. این دستور را فقط برای حساب مورد اعتماد اجرا کنید.

## 4) اطلاعات اتصال مرورگر
از Project Settings > API مقدار Project URL و کلید publishable (یا anon در پروژه‌های قدیمی) را بردارید. فقط کلید عمومی قابل استفاده در مرورگر است و با RLS محافظت می‌شود. کلید `service_role` یا secret key هرگز نباید وارد HTML، JavaScript، GitHub یا پیام‌رسان شود.

## 5) محدودیت فعلی این commit
- سایت فعلی هنوز به Supabase وصل نشده است.
- ورود، ثبت‌نام، ذخیره آگهی، آپلود عکس و پنل مدیریت تا مرحله اتصال فرانت‌اند فعال نخواهند شد.
- پرداخت واقعی، پیامک و کارشناسی میدانی به قراردادها/سرویس‌های مستقل نیاز دارند.
- نمونه‌های آموزشی سایت فعلی نباید به عنوان آگهی واقعی به دیتابیس منتقل شوند.

## 6) مرحله بعد
پس از ساخت پروژه Supabase، Project URL و کلید عمومی publishable/anon را در اختیار توسعه‌دهنده قرار دهید (نه رمز دیتابیس و نه service_role). سپس اتصال امن فرانت‌اند، ورود/ثبت‌نام و مهاجرت فرم ثبت آگهی پیاده‌سازی می‌شود.
