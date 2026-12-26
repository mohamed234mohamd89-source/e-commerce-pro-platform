/* AutoHub extensions: leasing, campaign manager and complete admin listing controls. */
function auMoney(value){return money((Number(value)||0)/10)}
function auImage(path){return supabaseClient.storage.from('vehicle-photos').getPublicUrl(path).data.publicUrl}
function auStatus(status){return ({pending:'در انتظار تأیید',approved:'تأییدشده',rejected:'ردشده',unavailable:'ناموجود',archived:'بایگانی',requested:'در انتظار پاسخ مالک',accepted:'تأییدشده',cancelled:'لغوشده',completed:'تکمیل‌شده'})[status]||status}
let auRentalRows=[];
let auBookingRows=[];
let auCampaignRows=[];

async function loadLeasingData(){
 const area=document.getElementById('rentalListingArea');
 const {data,error}=await supabaseClient.from('rental_listings').select('*').order('created_at',{ascending:false});
 if(error){if(area)area.innerHTML='<div class="admin-empty">دریافت خودروهای اجاره‌ای ممکن نشد. Migration بخش لیزینگ را در Supabase اجرا کن.</div>';console.warn(error);return}
 auRentalRows=data||[];renderRentalListings();renderOwnerRentalListings();await loadRentalBookings();
}

function renderOwnerRentalListings(){
 const area=document.getElementById('rentalOwnerArea');if(!area)return;
 if(!currentUser){area.innerHTML='';return}
 const mine=auRentalRows.filter(x=>x.owner_id===currentUser.id);
 if(!mine.length){area.innerHTML='';return}
 area.innerHTML='<h3>خودروهای ثبت‌شده من برای اجاره</h3>'+mine.map(x=>'<article class="admin-review-card"><div><h3>'+esc(x.title||x.brand+' '+x.model)+'</h3><div class="admin-review-meta"><span>'+esc(x.city)+'</span><span>وضعیت: '+auStatus(x.status)+'</span><span>روزانه: '+auMoney(x.daily_price_irr)+'</span></div></div></article>').join('');
}

function renderRentalListings(){
 const area=document.getElementById('rentalListingArea');if(!area)return;
 const city=(document.getElementById('rentFilterCity')?.value||'').trim().toLocaleLowerCase('fa');
 const vehicle=(document.getElementById('rentFilterVehicle')?.value||'').trim().toLocaleLowerCase('fa');
 const vehicle=(document.getElementById('rentFilterVehicle')?.value||'').trim().toLocaleLowerCase('fa');\n const vehicle=(document.getElementById('rentFilterVehicle')?.value||'').trim().toLocaleLowerCase('fa');
 const unit=document.getElementById('rentFilterType')?.value||'';
 const max=Number(document.getElementById('rentFilterPrice')?.value||0);
 const rows=auRentalRows.filter(x=>x.status==='approved'&&(!city||String(x.city||'').toLocaleLowerCase('fa').includes(city))&&(!vehicle||[x.title,x.brand,x.model].some(v=>String(v||'').toLocaleLowerCase('fa').includes(vehicle)))&&(!unit||(unit==='hourly'?x.hourly_price_irr:unit==='weekly'?x.weekly_price_irr:x.daily_price_irr))&&(!max||Number(x.daily_price_irr)<=max));
 if(!rows.length){area.innerHTML='<div class="admin-empty">خودروی تأییدشده‌ای با این فیلترها پیدا نشد.</div>';return}
 area.innerHTML=rows.map(x=>{
  const photo=(x.photo_paths||[])[0],img=photo?auImage(photo):'';
  return '<article class="lease-card">'+(img?'<img src="'+esc(img)+'" alt="'+esc(x.title||x.brand+' '+x.model)+'">':'<div class="admin-empty">تصویر ثبت نشده</div>')+
  '<h3>'+esc(x.title||x.brand+' '+x.model)+'</h3><div class="lease-meta"><span>'+esc(x.city)+'</span><span>سال '+esc(x.model_year||'—')+'</span><span>کارکرد '+new Intl.NumberFormat('fa-IR').format(Number(x.mileage_km)||0)+' کیلومتر</span></div>'+
  '<div class="lease-prices">'+(x.hourly_price_irr?'<div><small>ساعتی</small><b>'+auMoney(x.hourly_price_irr)+'</b></div>':'')+'<div><small>روزانه</small><b>'+auMoney(x.daily_price_irr)+'</b></div>'+(x.weekly_price_irr?'<div><small>هفتگی</small><b>'+auMoney(x.weekly_price_irr)+'</b></div>':'')+'</div>'+
  '<div class="lease-meta"><span>ودیعه: '+auMoney(x.deposit_irr)+'</span><span>سقف روزانه: '+esc(x.max_km_per_day??'—')+' کیلومتر</span><span>هر کیلومتر اضافه: '+auMoney(x.extra_km_fee_irr)+'</span></div>'+
  '<details><summary>وضعیت خودرو و شرایط اجاره</summary><p>موتور: '+esc(x.engine_status||'ثبت نشده')+' · گیربکس: '+esc(x.transmission_status||'ثبت نشده')+' · بدنه: '+esc(x.body_status||'ثبت نشده')+' · مدارک: '+esc(x.document_status||'ثبت نشده')+'</p><p>تحویل: '+esc(x.delivery_terms||'توافق با مالک')+'</p><p>بازگشت: '+esc(x.return_terms||'توافق با مالک')+'</p><p>'+esc(x.terms||'شرط دیگری ثبت نشده است.')+'</p></details>'+
  '<div class="lease-booking"><label>شروع<input type="datetime-local" id="rentStart-'+x.id+'"></label><label>پایان<input type="datetime-local" id="rentEnd-'+x.id+'"></label><label>نوع تعرفه<select id="rentUnit-'+x.id+'"><option value="daily">روزانه</option><option value="weekly">هفتگی</option>'+(x.hourly_price_irr?'<option value="hourly">ساعتی</option>':'')+'</select></label><button class="btn btn-primary" type="button" onclick="requestRental(\''+x.id+'\')">محاسبه و درخواست اجاره</button></div></article>';
 }).join('');
}
async function requestRental(id){
 if(!currentUser){toast('برای درخواست اجاره ابتدا وارد حساب کاربری شو.');openAuth();return}
 const x=auRentalRows.find(a=>a.id===id&&a.status==='approved');if(!x)return;
 const start=document.getElementById('rentStart-'+id).value,end=document.getElementById('rentEnd-'+id).value;
 const unit=document.getElementById('rentUnit-'+id).value;
 if(!start||!end||new Date(end)<=new Date(start)){toast('زمان شروع و پایان را درست وارد کن.');return}
 const hours=(new Date(end)-new Date(start))/3600000,days=hours/24;
 const count=unit==='hourly'?Math.ceil(hours):unit==='weekly'?Math.ceil(days/7):Math.ceil(days);
 if(!Number.isFinite(count)||count<1){toast('مدت اجاره معتبر نیست.');return}
 const rate=unit==='hourly'?Number(x.hourly_price_irr):unit==='weekly'?Number(x.weekly_price_irr):Number(x.daily_price_irr);
 if(!rate){toast('تعرفه انتخاب‌شده ثبت نشده است.');return}
 const total=rate*count,deposit=Number(x.deposit_irr||0);
 const message='مدت: '+count+' '+(unit==='hourly'?'ساعت':unit==='weekly'?'هفته':'روز')+'\nهزینه اجاره: '+auMoney(total)+' تومان\nودیعه: '+auMoney(deposit)+' تومان\nسقف کیلومتر روزانه: '+(x.max_km_per_day??'ثبت نشده')+'\nهزینه هر کیلومتر اضافه: '+auMoney(x.extra_km_fee_irr)+' تومان\nتحویل: '+(x.delivery_terms||'توافق با مالک')+'\nبازگشت: '+(x.return_terms||'توافق با مالک')+'\n\nارسال درخواست به معنی رزرو قطعی یا پرداخت نیست. ادامه می‌دهی؟';
 if(!confirm(message))return;
 const payload={rental_listing_id:id,renter_id:currentUser.id,start_date:start.slice(0,10),end_date:end.slice(0,10),start_at:new Date(start).toISOString(),end_at:new Date(end).toISOString(),duration_unit:unit,duration_count:count,quoted_price_irr:total,deposit_snapshot_irr:deposit,mileage_limit_snapshot:x.max_km_per_day,extra_km_fee_snapshot_irr:x.extra_km_fee_irr||0,message:'درخواست ثبت‌شده در AutoHub'};
 const {error}=await supabaseClient.from('rental_bookings').insert(payload);
 if(error){toast('ثبت درخواست ناموفق بود: '+error.message);return}
 toast('درخواست اجاره برای مالک ارسال شد.');await loadRentalBookings();
}
async function loadRentalBookings(){
 const area=document.getElementById('rentalBookingArea');if(!area)return;
 if(!currentUser){area.innerHTML='<div class="admin-empty">برای پیگیری درخواست‌ها وارد حساب کاربری شو.</div>';return}
 const {data,error}=await supabaseClient.from('rental_bookings').select('*, rental_listings(title,brand,model,owner_id)').order('created_at',{ascending:false});
 if(error){area.innerHTML='<div class="admin-empty">دریافت درخواست‌ها ناموفق بود: '+esc(error.message)+'</div>';return}
 auBookingRows=data||[];
 const rows=auBookingRows.filter(b=>b.renter_id===currentUser.id||b.rental_listings?.owner_id===currentUser.id);
 if(!rows.length){area.innerHTML='<div class="admin-empty">هنوز درخواست اجاره‌ای ثبت یا دریافت نکرده‌ای.</div>';return}
 area.innerHTML=rows.map(b=>{
  const owner=b.rental_listings?.owner_id===currentUser.id&&b.renter_id!==currentUser.id;
  return '<article class="admin-review-card"><div><h3>'+esc(b.rental_listings?.title||((b.rental_listings?.brand||'')+' '+(b.rental_listings?.model||'')))+'</h3><div class="admin-review-meta"><span>از '+esc(b.start_date)+' تا '+esc(b.end_date)+'</span><span>هزینه: '+auMoney(b.quoted_price_irr)+'</span><span>ودیعه: '+auMoney(b.deposit_snapshot_irr)+'</span><span>وضعیت: '+auStatus(b.status)+'</span></div><div class="admin-review-actions">'+(owner&&b.status==='requested'?'<button class="btn btn-primary" onclick="setRentalBookingStatus(\''+b.id+'\',\'accepted\')">تأیید درخواست</button><button class="btn btn-ghost" onclick="setRentalBookingStatus(\''+b.id+'\',\'rejected\')">رد درخواست</button>':'')+(owner&&b.status==='accepted'?'<button class="btn btn-primary" onclick="setRentalBookingStatus(\''+b.id+'\',\'completed\')">تکمیل اجاره</button>':'')+'</div></div></article>';
 }).join('');
}
async function setRentalBookingStatus(id,status){
 if(!currentUser||!['accepted','rejected','completed'].includes(status))return;
 const {error}=await supabaseClient.from('rental_bookings').update({status}).eq('id',id);
 if(error){toast('تغییر وضعیت ناموفق بود: '+error.message);return}
 toast('وضعیت درخواست به‌روزرسانی شد.');await loadRentalBookings();
}
document.getElementById('rentalListingForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 if(!currentUser){toast('ابتدا وارد حساب کاربری شو.');openAuth();return}
 if(currentSellerStatus!=='approved'&&!isAdminUser){toast('ثبت خودرو برای اجاره فقط برای فروشنده تأییدشده فعال است.');return}
 const val=id=>document.getElementById(id).value.trim(),num=id=>Number(document.getElementById(id).value||0);
 const daily=num('rentDaily');if(!daily||daily<1){toast('قیمت روزانه معتبر وارد کن.');return}
 const photos=[...(document.getElementById('rentPhotos').files||[])],documents=[...(document.getElementById('rentDocuments').files||[])];
 if(photos.length>8||photos.some(x=>!x.type.startsWith('image/')||x.size>12*1024*1024)){toast('حداکثر ۸ تصویر خودرو و حجم هرکدام کمتر از ۱۲ مگابایت باشد.');return}
 const allowedDocs=['application/pdf','image/jpeg','image/png'];
 if(documents.length>8||documents.some(x=>!allowedDocs.includes(x.type)||x.size>10*1024*1024)){toast('حداکثر ۸ مدرک PDF/JPG/PNG و حجم هرکدام کمتر از ۱۰ مگابایت باشد.');return}
 const listingId=crypto.randomUUID(),photoPaths=[],documentPaths=[],documentRows=[];let listingSaved=false;
 try{
  for(const file of photos){const path=currentUser.id+'/rentals/'+listingId+'/'+crypto.randomUUID()+'.'+(file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg');const {error}=await supabaseClient.storage.from('vehicle-photos').upload(path,file,{contentType:file.type,cacheControl:'3600'});if(error)throw error;photoPaths.push(path)}
  for(const file of documents){const ext=file.type==='application/pdf'?'pdf':file.type==='image/png'?'png':'jpg',path=currentUser.id+'/'+listingId+'/'+crypto.randomUUID()+'.'+ext;const {error}=await supabaseClient.storage.from('vehicle-documents').upload(path,file,{contentType:file.type,cacheControl:'3600'});if(error)throw error;documentPaths.push(path);documentRows.push({rental_listing_id:listingId,owner_id:currentUser.id,storage_path:path,file_name:file.name,mime_type:file.type})}
  const payload={id:listingId,owner_id:currentUser.id,title:val('rentTitle'),brand:val('rentBrand'),model:val('rentModel'),model_year:num('rentYear')||null,mileage_km:num('rentKm'),city:val('rentCity'),daily_price_irr:daily*10,weekly_price_irr:num('rentWeekly')?num('rentWeekly')*10:null,hourly_price_irr:num('rentHourly')?num('rentHourly')*10:null,deposit_irr:num('rentDeposit')*10,max_km_per_day:document.getElementById('rentMaxKm').value?num('rentMaxKm'):null,extra_km_fee_irr:num('rentExtraKm')*10,engine_status:val('rentEngine'),transmission_status:val('rentTransmission'),body_status:val('rentBody'),document_status:val('rentDocs'),delivery_terms:val('rentDelivery'),return_terms:val('rentReturn'),terms:val('rentTerms'),photo_paths:photoPaths,status:'pending'};
  const {error}=await supabaseClient.from('rental_listings').insert(payload);if(error)throw error;listingSaved=true;
  if(documentRows.length){const result=await supabaseClient.from('rental_documents').insert(documentRows);if(result.error)throw result.error}
  e.target.reset();toast('خودرو و مدارک خصوصی آن برای بررسی مدیر ارسال شدند.');await loadLeasingData();
 }catch(err){
  if(listingSaved)await supabaseClient.from('rental_listings').delete().eq('id',listingId);
  if(photoPaths.length)await supabaseClient.storage.from('vehicle-photos').remove(photoPaths);
  if(documentPaths.length)await supabaseClient.storage.from('vehicle-documents').remove(documentPaths);
  toast('ثبت خودرو ناموفق بود: '+err.message);
 }
});
async function loadPublicCampaigns(){
 const {data,error}=await supabaseClient.from('campaigns').select('*').eq('is_active',true).order('created_at',{ascending:false});
 if(error){console.warn('Campaigns unavailable:',error.message);return}
 const now=Date.now(),rows=(data||[]).filter(c=>(!c.starts_at||new Date(c.starts_at).getTime()<=now)&&(!c.ends_at||new Date(c.ends_at).getTime()>now));
 const render=c=>{
  const artwork=c.image_path?(c.target_url?'<a href="'+esc(c.target_url)+'" target="_blank" rel="noopener"><img src="'+esc(auImage(c.image_path))+'" alt="'+esc(c.title)+'"></a>':'<img src="'+esc(auImage(c.image_path))+'" alt="'+esc(c.title)+'">'):'';
  return '<div class="autohub-campaign show"><div class="autohub-campaign-copy"><h3>'+esc(c.title)+'</h3><p>'+esc(c.slogan||'')+'</p>'+(c.target_url?'<a class="btn btn-primary" href="'+esc(c.target_url)+'" target="_blank" rel="noopener">مشاهده جشنواره</a>':'')+'</div>'+artwork+'</div>';
 };
 const slots={home_top:document.getElementById('homeCampaigns'),home_mid:document.getElementById('midCampaigns'),leasing:document.getElementById('leasingCampaigns')};
 Object.entries(slots).forEach(([placement,slot])=>{if(!slot)return;const campaign=rows.find(c=>c.placement===placement);slot.innerHTML=campaign?render(campaign):'';});
}
async function loadAdminCampaigns(){
 if(!isAdminUser)return;const area=document.getElementById('adminCampaignList');if(!area)return;
 const {data,error}=await supabaseClient.from('campaigns').select('*').order('created_at',{ascending:false});
 if(error){area.innerHTML='<div class="admin-empty">دریافت کمپین‌ها ناموفق بود: '+esc(error.message)+'</div>';return}
 auCampaignRows=data||[];
 if(!auCampaignRows.length){area.innerHTML='<div class="admin-empty">هنوز بنری ثبت نشده است.</div>';return}
 area.innerHTML=auCampaignRows.map(c=>'<article class="campaign-card"><h3>'+esc(c.title)+'</h3><p>'+esc(c.slogan||'')+'</p><div class="admin-review-meta"><span>محل نمایش: '+esc(c.placement)+'</span><span>وضعیت: '+(c.is_active?'فعال':'غیرفعال')+'</span><span>شروع: '+esc(c.starts_at||'—')+'</span><span>پایان: '+esc(c.ends_at||'—')+'</span></div><div class="admin-row-actions"><button class="btn btn-ghost" onclick="editCampaign(\''+c.id+'\')">ویرایش</button><button class="btn btn-ghost" onclick="toggleCampaign(\''+c.id+'\','+(!c.is_active)+')">'+(c.is_active?'غیرفعال‌کردن':'فعال‌کردن')+'</button><button class="btn btn-ghost" onclick="deleteCampaign(\''+c.id+'\')">حذف</button></div></article>').join('');
}
function resetCampaignForm(){document.getElementById('campaignForm').reset();document.getElementById('campaignId').value=''}
function editCampaign(id){
 const c=auCampaignRows.find(x=>x.id===id);if(!c)return;
 document.getElementById('campaignId').value=c.id;document.getElementById('campaignTitle').value=c.title;document.getElementById('campaignSlogan').value=c.slogan||'';document.getElementById('campaignTarget').value=c.target_url||'';document.getElementById('campaignPlacement').value=c.placement;document.getElementById('campaignStart').value=c.starts_at?new Date(c.starts_at).toISOString().slice(0,16):'';document.getElementById('campaignEnd').value=c.ends_at?new Date(c.ends_at).toISOString().slice(0,16):'';document.getElementById('campaignActive').checked=c.is_active;document.getElementById('campaignForm').scrollIntoView({behavior:'smooth'});
}
document.getElementById('campaignForm')?.addEventListener('submit',async e=>{
 e.preventDefault();if(!isAdminUser){toast('دسترسی مدیر لازم است.');return}
 const val=id=>document.getElementById(id).value.trim(),campaignId=val('campaignId'),file=document.getElementById('campaignImage').files[0];
 let imagePath=auCampaignRows.find(x=>x.id===campaignId)?.image_path||null;
 try{
  if(file){if(!file.type.startsWith('image/')||file.size>10*1024*1024)throw new Error('تصویر باید معتبر و کمتر از ۱۰ مگابایت باشد.');imagePath='campaigns/'+currentUser.id+'/'+crypto.randomUUID()+'.'+(file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg');const {error}=await supabaseClient.storage.from('vehicle-photos').upload(imagePath,file,{contentType:file.type,cacheControl:'3600'});if(error)throw error}
  const target=val('campaignTarget');if(target&&!/^https?:\/\//i.test(target))throw new Error('لینک مقصد باید با http یا https شروع شود.');
  const starts=val('campaignStart'),ends=val('campaignEnd');if(starts&&ends&&new Date(ends)<=new Date(starts))throw new Error('تاریخ پایان باید بعد از شروع باشد.');
  const payload={title:val('campaignTitle'),slogan:val('campaignSlogan'),target_url:target||null,placement:val('campaignPlacement'),starts_at:starts?new Date(starts).toISOString():null,ends_at:ends?new Date(ends).toISOString():null,is_active:document.getElementById('campaignActive').checked,image_path:imagePath};
  const result=campaignId?await supabaseClient.from('campaigns').update(payload).eq('id',campaignId):await supabaseClient.from('campaigns').insert(payload);
  if(result.error)throw result.error;resetCampaignForm();toast('کمپین ذخیره شد.');await loadAdminCampaigns();await loadPublicCampaigns();
 }catch(err){toast('ذخیره کمپین ناموفق بود: '+err.message)}
});
async function toggleCampaign(id,is_active){if(!isAdminUser)return;const {error}=await supabaseClient.from('campaigns').update({is_active}).eq('id',id);if(error){toast(error.message);return}await loadAdminCampaigns();await loadPublicCampaigns()}
async function deleteCampaign(id){if(!isAdminUser||!confirm('این کمپین حذف شود؟'))return;const row=auCampaignRows.find(x=>x.id===id);const {error}=await supabaseClient.from('campaigns').delete().eq('id',id);if(error){toast(error.message);return}if(row?.image_path)await supabaseClient.storage.from('vehicle-photos').remove([row.image_path]);toast('کمپین حذف شد.');await loadAdminCampaigns();await loadPublicCampaigns()}
async function loadAdminAllListings(){
 if(!isAdminUser)return;const area=document.getElementById('adminAllListings');if(!area)return;
 const {data,error}=await supabaseClient.from('vehicle_listings').select('*, listing_images(*)').order('created_at',{ascending:false});
 if(error){area.innerHTML='<div class="admin-empty">دریافت آگهی‌ها ناموفق بود: '+esc(error.message)+'</div>';return}
 const rows=data||[];
 const dbCards=rows.map(r=>'<article class="admin-review-card"><div><h3>'+esc(r.brand+' '+r.model)+' <span class="admin-status">'+auStatus(r.status)+'</span></h3><div class="admin-review-meta"><span>'+esc(r.city)+'</span><span>'+auMoney(r.price_irr)+'</span><span>نمونه: '+(r.is_sample?'بله':'خیر')+'</span></div><div class="admin-row-actions"><button class="btn btn-ghost" onclick="openListing(\''+r.id+'\')">ویرایش</button>'+(r.status!=='approved'?'<button class="btn btn-primary" onclick="adminSetListingStatus(\''+r.id+'\',\'approved\')">تأیید</button>':'')+(r.status!=='rejected'?'<button class="btn btn-ghost" onclick="adminSetListingStatus(\''+r.id+'\',\'rejected\')">رد</button>':'')+'<button class="btn btn-ghost" onclick="adminDeleteListing(\''+r.id+'\')">حذف دائمی</button></div></div></article>').join('');
 const samples=SAMPLE_LISTINGS.filter(s=>!hiddenSampleKeys.has(s.id)).map(s=>'<article class="admin-review-card"><div><h3>'+esc(s.brand+' '+s.model)+' <span class="admin-status">نمونه نمایشی</span></h3><p class="section-sub">این مورد داده نمونه سایت است.</p><button class="btn btn-ghost" onclick="hideSampleListing(\''+esc(s.id)+'\')">حذف از سایت</button></div></article>').join('');
 area.innerHTML=(dbCards||'<div class="admin-empty">آگهی واقعی ثبت نشده است.</div>')+(samples?'<h4>آگهی‌های نمونه</h4>'+samples:'');
}
async function adminSetListingStatus(id,status){
 if(!isAdminUser||!['approved','rejected'].includes(status)||!confirm('وضعیت آگهی تغییر کند؟'))return;
 const {error}=await supabaseClient.from('vehicle_listings').update({status,approved_at:status==='approved'?new Date().toISOString():null}).eq('id',id);
 if(error){toast(error.message);return}toast('وضعیت آگهی به‌روزرسانی شد.');await Promise.all([loadAdminAllListings(),loadAdminPendingListings(),loadCloudListings()]);
}
async function adminDeleteListing(id){
 if(!isAdminUser||!confirm('این آگهی برای همیشه از پایگاه داده حذف شود؟'))return;
 const {data:images}=await supabaseClient.from('listing_images').select('storage_path').eq('listing_id',id);
 const {error}=await supabaseClient.from('vehicle_listings').delete().eq('id',id);
 if(error){toast('حذف ناموفق بود: '+error.message);return}
 const paths=(images||[]).map(x=>x.storage_path);if(paths.length)await supabaseClient.storage.from('vehicle-photos').remove(paths);
 toast('آگهی و تصاویر وابسته حذف شدند.');await Promise.all([loadAdminAllListings(),loadAdminPendingListings(),loadCloudListings()]);
}
async function hideSampleListing(id){
 if(!isAdminUser||!confirm('این آگهی نمونه از تمام بخش‌های سایت حذف شود؟'))return;
 const {error}=await supabaseClient.from('hidden_sample_listings').upsert({sample_key:id});
 if(error){toast(error.message);return}hiddenSampleKeys.add(id);listings=listings.filter(x=>x.id!==id);toast('آگهی نمونه از سایت حذف شد.');renderListings();await loadAdminAllListings();
}
document.getElementById('rentalListingForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 if(!currentUser){toast('ابتدا وارد حساب کاربری شو.');openAuth();return}
 if(currentSellerStatus!=='approved'&&!isAdminUser){toast('ثبت خودرو برای اجاره فقط برای فروشنده تأییدشده فعال است.');return}
 const val=id=>document.getElementById(id).value.trim(),num=id=>Number(document.getElementById(id).value||0);
 const daily=num('rentDaily');if(!daily||daily<1){toast('قیمت روزانه معتبر وارد کن.');return}
 const files=[...(document.getElementById('rentPhotos').files||[])];if(files.length>8||files.some(x=>!x.type.startsWith('image/')||x.size>12*1024*1024)){toast('حداکثر ۸ تصویر و حجم هرکدام کمتر از ۱۲ مگابایت باشد.');return}
 const listingId=crypto.randomUUID(),paths=[];
 try{
  for(const file of files){const path=currentUser.id+'/rentals/'+listingId+'/'+crypto.randomUUID()+'.'+(file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg');const {error}=await supabaseClient.storage.from('vehicle-photos').upload(path,file,{contentType:file.type,cacheControl:'3600'});if(error)throw error;paths.push(path)}
  const payload={id:listingId,owner_id:currentUser.id,title:val('rentTitle'),brand:val('rentBrand'),model:val('rentModel'),model_year:num('rentYear')||null,mileage_km:num('rentKm'),city:val('rentCity'),daily_price_irr:daily*10,weekly_price_irr:num('rentWeekly')?num('rentWeekly')*10:null,hourly_price_irr:num('rentHourly')?num('rentHourly')*10:null,deposit_irr:num('rentDeposit')*10,max_km_per_day:document.getElementById('rentMaxKm').value?num('rentMaxKm'):null,extra_km_fee_irr:num('rentExtraKm')*10,engine_status:val('rentEngine'),transmission_status:val('rentTransmission'),body_status:val('rentBody'),document_status:val('rentDocs'),delivery_terms:val('rentDelivery'),return_terms:val('rentReturn'),terms:val('rentTerms'),photo_paths:paths,status:'pending'};
  const {error}=await supabaseClient.from('rental_listings').insert(payload);if(error)throw error;e.target.reset();toast('خودرو برای بررسی مدیر ارسال شد.');await loadLeasingData();
 }catch(err){toast('ثبت خودرو ناموفق بود: '+err.message)}
});
async function loadPublicCampaigns(){
 const {data,error}=await supabaseClient.from('campaigns').select('*').eq('is_active',true).order('created_at',{ascending:false});
 if(error){console.warn('Campaigns unavailable:',error.message);return}
 const now=Date.now(),rows=(data||[]).filter(c=>(!c.starts_at||new Date(c.starts_at).getTime()<=now)&&(!c.ends_at||new Date(c.ends_at).getTime()>now));
 const render=(c)=>{const artwork=c.image_path?(c.target_url?'<a href="'+esc(c.target_url)+'" target="_blank" rel="noopener"><img src="'+esc(auImage(c.image_path))+'" alt="'+esc(c.title)+'"></a>':'<img src="'+esc(auImage(c.image_path))+'" alt="'+esc(c.title)+'">'):'';return '<div class="autohub-campaign show"><div class="autohub-campaign-copy"><h3>'+esc(c.title)+'</h3><p>'+esc(c.slogan||'')+'</p>'+(c.target_url?'<a class="btn btn-primary" href="'+esc(c.target_url)+'" target="_blank" rel="noopener">مشاهده جشنواره</a>':'')+'</div>'+artwork+'</div>'};
 const slots={home_top:document.getElementById('homeCampaigns'),home_mid:document.getElementById('midCampaigns'),leasing:document.getElementById('leasingCampaigns')};
 Object.entries(slots).forEach(([place,slot])=>{if(!slot)return;const c=rows.find(x=>x.placement===place);slot.innerHTML=c?render(c):'';});
}
async function loadAdminCampaigns(){
 if(!isAdminUser)return;const area=document.getElementById('adminCampaignList');if(!area)return;
 const {data,error}=await supabaseClient.from('campaigns').select('*').order('created_at',{ascending:false});
 if(error){area.innerHTML='<div class="admin-empty">دریافت کمپین‌ها ناموفق بود: '+esc(error.message)+'</div>';return}
 auCampaignRows=data||[];
 if(!auCampaignRows.length){area.innerHTML='<div class="admin-empty">هنوز بنری ثبت نشده است.</div>';return}
 area.innerHTML=auCampaignRows.map(c=>'<article class="campaign-card"><h3>'+esc(c.title)+'</h3><p>'+esc(c.slogan||'')+'</p><div class="admin-review-meta"><span>محل نمایش: '+esc(c.placement)+'</span><span>وضعیت: '+(c.is_active?'فعال':'غیرفعال')+'</span><span>شروع: '+esc(c.starts_at||'—')+'</span><span>پایان: '+esc(c.ends_at||'—')+'</span></div><div class="admin-row-actions"><button class="btn btn-ghost" onclick="editCampaign(\''+c.id+'\')">ویرایش</button><button class="btn btn-ghost" onclick="toggleCampaign(\''+c.id+'\','+(!c.is_active)+')">'+(c.is_active?'غیرفعال‌کردن':'فعال‌کردن')+'</button><button class="btn btn-ghost" onclick="deleteCampaign(\''+c.id+'\')">حذف</button></div></article>').join('');
}
function resetCampaignForm(){document.getElementById('campaignForm').reset();document.getElementById('campaignId').value=''}
function editCampaign(id){
 const c=auCampaignRows.find(x=>x.id===id);if(!c)return;
 document.getElementById('campaignId').value=c.id;document.getElementById('campaignTitle').value=c.title;document.getElementById('campaignSlogan').value=c.slogan||'';document.getElementById('campaignTarget').value=c.target_url||'';document.getElementById('campaignPlacement').value=c.placement;document.getElementById('campaignStart').value=c.starts_at?new Date(c.starts_at).toISOString().slice(0,16):'';document.getElementById('campaignEnd').value=c.ends_at?new Date(c.ends_at).toISOString().slice(0,16):'';document.getElementById('campaignActive').checked=c.is_active;document.getElementById('campaignForm').scrollIntoView({behavior:'smooth'});
}
document.getElementById('campaignForm')?.addEventListener('submit',async e=>{
 e.preventDefault();if(!isAdminUser){toast('دسترسی مدیر لازم است.');return}
 const val=id=>document.getElementById(id).value.trim(),campaignId=val('campaignId'),file=document.getElementById('campaignImage').files[0];
 let imagePath=auCampaignRows.find(x=>x.id===campaignId)?.image_path||null;
 try{
  if(file){if(!file.type.startsWith('image/')||file.size>10*1024*1024)throw new Error('تصویر باید معتبر و کمتر از ۱۰ مگابایت باشد.');imagePath='campaigns/'+currentUser.id+'/'+crypto.randomUUID()+'.'+(file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg');const {error}=await supabaseClient.storage.from('vehicle-photos').upload(imagePath,file,{contentType:file.type,cacheControl:'3600'});if(error)throw error}
  const target=val('campaignTarget');if(target&&!/^https?:\/\//i.test(target))throw new Error('لینک مقصد باید با http یا https شروع شود.');
  const starts=val('campaignStart'),ends=val('campaignEnd');if(starts&&ends&&new Date(ends)<=new Date(starts))throw new Error('تاریخ پایان باید بعد از شروع باشد.');
  const payload={title:val('campaignTitle'),slogan:val('campaignSlogan'),target_url:target||null,placement:val('campaignPlacement'),starts_at:starts?new Date(starts).toISOString():null,ends_at:ends?new Date(ends).toISOString():null,is_active:document.getElementById('campaignActive').checked,image_path:imagePath};
  const result=campaignId?await supabaseClient.from('campaigns').update(payload).eq('id',campaignId):await supabaseClient.from('campaigns').insert(payload);
  if(result.error)throw result.error;resetCampaignForm();toast('کمپین ذخیره شد.');await loadAdminCampaigns();await loadPublicCampaigns();
 }catch(err){toast('ذخیره کمپین ناموفق بود: '+err.message)}
});
async function toggleCampaign(id,is_active){if(!isAdminUser)return;const {error}=await supabaseClient.from('campaigns').update({is_active}).eq('id',id);if(error){toast(error.message);return}await loadAdminCampaigns();await loadPublicCampaigns()}
async function deleteCampaign(id){if(!isAdminUser||!confirm('این کمپین حذف شود؟'))return;const {error}=await supabaseClient.from('campaigns').delete().eq('id',id);if(error){toast(error.message);return}toast('کمپین حذف شد.');await loadAdminCampaigns();await loadPublicCampaigns()}
async function loadAdminAllListings(){
 if(!isAdminUser)return;const area=document.getElementById('adminAllListings');if(!area)return;
 const {data,error}=await supabaseClient.from('vehicle_listings').select('*, listing_images(*)').order('created_at',{ascending:false});
 if(error){area.innerHTML='<div class="admin-empty">دریافت آگهی‌ها ناموفق بود: '+esc(error.message)+'</div>';return}
 const rows=data||[];
 const cards=rows.map(r=>'<article class="admin-review-card"><div><h3>'+esc(r.brand+' '+r.model)+' <span class="admin-status">'+auStatus(r.status)+'</span></h3><div class="admin-review-meta"><span>'+esc(r.city)+'</span><span>'+auMoney(r.price_irr)+'</span><span>نمونه: '+(r.is_sample?'بله':'خیر')+'</span></div><div class="admin-row-actions"><button class="btn btn-ghost" onclick="openListing(\''+r.id+'\')">ویرایش</button>'+(r.status!=='approved'?'<button class="btn btn-primary" onclick="adminSetListingStatus(\''+r.id+'\',\'approved\')">تأیید</button>':'')+(r.status!=='rejected'?'<button class="btn btn-ghost" onclick="adminSetListingStatus(\''+r.id+'\',\'rejected\')">رد</button>':'')+'<button class="btn btn-ghost" onclick="adminDeleteListing(\''+r.id+'\')">حذف دائمی</button></div></div></article>').join('');
 const samples=SAMPLE_LISTINGS.filter(s=>!hiddenSampleKeys.has(s.id)).map(s=>'<article class="admin-review-card"><div><h3>'+esc(s.brand+' '+s.model)+' <span class="admin-status">نمونه نمایشی</span></h3><p class="section-sub">داده نمونه سایت.</p><button class="btn btn-ghost" onclick="hideSampleListing(\''+esc(s.id)+'\')">حذف از سایت</button></div></article>').join('');
 area.innerHTML=(cards||'<div class="admin-empty">آگهی واقعی ثبت نشده است.</div>')+(samples?'<h4>آگهی‌های نمونه</h4>'+samples:'');
}
async function adminSetListingStatus(id,status){
 if(!isAdminUser||!['approved','rejected'].includes(status)||!confirm('وضعیت آگهی تغییر کند؟'))return;
 const {error}=await supabaseClient.from('vehicle_listings').update({status,approved_at:status==='approved'?new Date().toISOString():null}).eq('id',id);
 if(error){toast(error.message);return}toast('وضعیت آگهی به‌روزرسانی شد.');await Promise.all([loadAdminAllListings(),loadAdminPendingListings(),loadCloudListings()]);
}
async function adminDeleteListing(id){
 if(!isAdminUser||!confirm('این آگهی برای همیشه از پایگاه داده حذف شود؟'))return;
 const {data:images}=await supabaseClient.from('listing_images').select('storage_path').eq('listing_id',id);
 const {error}=await supabaseClient.from('vehicle_listings').delete().eq('id',id);
 if(error){toast('حذف ناموفق بود: '+error.message);return}
 const paths=(images||[]).map(x=>x.storage_path);if(paths.length)await supabaseClient.storage.from('vehicle-photos').remove(paths);
 toast('آگهی و تصاویر وابسته حذف شدند.');await Promise.all([loadAdminAllListings(),loadAdminPendingListings(),loadCloudListings()]);
}
async function hideSampleListing(id){
 if(!isAdminUser||!confirm('این آگهی نمونه از تمام بخش‌های سایت حذف شود؟'))return;
 const {error}=await supabaseClient.from('hidden_sample_listings').upsert({sample_key:id});
 if(error){toast(error.message);return}hiddenSampleKeys.add(id);listings=listings.filter(x=>x.id!==id);toast('آگهی نمونه از سایت حذف شد.');renderListings();await loadAdminAllListings();
}
document.getElementById('rentalListingForm')?.addEventListener('submit',async e=>{
 e.preventDefault();if(!currentUser){toast('ابتدا وارد حساب کاربری شو.');openAuth();return}
 if(currentSellerStatus!=='approved'&&!isAdminUser){toast('ثبت خودرو برای اجاره فقط برای فروشنده تأییدشده فعال است.');return}
 const val=id=>document.getElementById(id).value.trim(),num=id=>Number(document.getElementById(id).value||0);
 const daily=num('rentDaily');if(!daily||daily<1){toast('قیمت روزانه معتبر وارد کن.');return}
 const files=[...(document.getElementById('rentPhotos').files||[])];if(files.length>8||files.some(x=>!x.type.startsWith('image/')||x.size>12*1024*1024)){toast('حداکثر ۸ تصویر و حجم هرکدام کمتر از ۱۲ مگابایت باشد.');return}
 const listingId=crypto.randomUUID(),paths=[];
 try{
  for(const file of files){const path=currentUser.id+'/rentals/'+listingId+'/'+crypto.randomUUID()+'.'+(file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg');const {error}=await supabaseClient.storage.from('vehicle-photos').upload(path,file,{contentType:file.type,cacheControl:'3600'});if(error)throw error;paths.push(path)}
  const payload={id:listingId,owner_id:currentUser.id,title:val('rentTitle'),brand:val('rentBrand'),model:val('rentModel'),model_year:num('rentYear')||null,mileage_km:num('rentKm'),city:val('rentCity'),daily_price_irr:daily*10,weekly_price_irr:num('rentWeekly')?num('rentWeekly')*10:null,hourly_price_irr:num('rentHourly')?num('rentHourly')*10:null,deposit_irr:num('rentDeposit')*10,max_km_per_day:document.getElementById('rentMaxKm').value?num('rentMaxKm'):null,extra_km_fee_irr:num('rentExtraKm')*10,engine_status:val('rentEngine'),transmission_status:val('rentTransmission'),body_status:val('rentBody'),document_status:val('rentDocs'),delivery_terms:val('rentDelivery'),return_terms:val('rentReturn'),terms:val('rentTerms'),photo_paths:paths,status:'pending'};
  const {error}=await supabaseClient.from('rental_listings').insert(payload);if(error)throw error;e.target.reset();toast('خودرو برای بررسی مدیر ارسال شد.');await loadLeasingData();
 }catch(err){toast('ثبت خودرو ناموفق بود: '+err.message)}
});
loadLeasingData();
loadPublicCampaigns();

async function loadAdminAllRentals(){
 if(!isAdminUser)return;const area=document.getElementById('adminRentalListings');if(!area)return;
 const {data,error}=await supabaseClient.from('rental_listings').select('*').order('created_at',{ascending:false});
 if(error){area.innerHTML='<div class="admin-empty">دریافت آگهی‌های اجاره ناموفق بود: '+esc(error.message)+'</div>';return}
 const rows=data||[];
 const {data:docs, error:docsError}=await supabaseClient.from('rental_documents').select('id,rental_listing_id,file_name,storage_path,mime_type').order('created_at',{ascending:false});
 let docHtml='';
 if(!docsError&&docs?.length){
  const signed=await Promise.all(docs.map(async d=>{const result=await supabaseClient.storage.from('vehicle-documents').createSignedUrl(d.storage_path,300);return {doc:d,url:result.data?.signedUrl||''}}));
  docHtml='<h4>مدارک خصوصی خودروها</h4>'+signed.map(x=>'<div class="admin-review-meta">'+esc(x.doc.file_name)+' · '+esc(x.doc.mime_type||'فایل')+' '+(x.url?'<a href="'+esc(x.url)+'" target="_blank" rel="noopener">مشاهده امن (۵ دقیقه)</a>':'لینک موقت در دسترس نیست')+'</div>').join('');
 }
 if(!rows.length){area.innerHTML='<div class="admin-empty">آگهی اجاره‌ای ثبت نشده است.</div>'+docHtml;return}
 area.innerHTML=rows.map(r=>'<article class="admin-review-card"><div><h3>'+esc(r.title||r.brand+' '+r.model)+' <span class="admin-status">'+auStatus(r.status)+'</span></h3><div class="admin-review-meta"><span>'+esc(r.city)+'</span><span>روزانه '+auMoney(r.daily_price_irr)+'</span><span>مالک: '+esc(String(r.owner_id).slice(0,8))+'…</span></div><div class="admin-row-actions"><button class="btn btn-ghost" onclick="adminEditRental(\''+r.id+'\')">ویرایش سریع</button>'+(r.status!=='approved'?'<button class="btn btn-primary" onclick="adminSetRentalStatus(\''+r.id+'\',\'approved\')">تأیید و انتشار</button>':'')+(r.status!=='rejected'?'<button class="btn btn-ghost" onclick="adminSetRentalStatus(\''+r.id+'\',\'rejected\')">رد</button>':'')+'<button class="btn btn-ghost" onclick="adminDeleteRental(\''+r.id+'\')">حذف دائمی</button></div></div></article>').join('')+docHtml;
}
async function adminSetRentalStatus(id,status){
 if(!isAdminUser||!['approved','rejected'].includes(status)||!confirm('وضعیت آگهی اجاره تغییر کند؟'))return;
 const {error}=await supabaseClient.from('rental_listings').update({status}).eq('id',id);
 if(error){toast(error.message);return}toast('وضعیت آگهی اجاره تغییر کرد.');await Promise.all([loadAdminAllRentals(),loadLeasingData()]);
}
async function adminDeleteRental(id){
 if(!isAdminUser||!confirm('آگهی اجاره، مدارک خصوصی و درخواست‌های وابسته به آن حذف شوند؟'))return;
 const row=auRentalRows.find(x=>x.id===id);
 const {data:docs}=await supabaseClient.from('rental_documents').select('storage_path').eq('rental_listing_id',id);
 const {error}=await supabaseClient.from('rental_listings').delete().eq('id',id);
 if(error){toast('حذف ناموفق بود: '+error.message);return}
 if(row?.photo_paths?.length)await supabaseClient.storage.from('vehicle-photos').remove(row.photo_paths);
 const privatePaths=(docs||[]).map(x=>x.storage_path);if(privatePaths.length)await supabaseClient.storage.from('vehicle-documents').remove(privatePaths);
 toast('آگهی اجاره، مدارک و درخواست‌های وابسته حذف شدند.');await Promise.all([loadAdminAllRentals(),loadLeasingData()]);
}
async function adminEditRental(id){
 if(!isAdminUser)return;const row=auRentalRows.find(x=>x.id===id);if(!row)return;
 const title=prompt('عنوان آگهی:',row.title||'');if(title===null)return;
 const city=prompt('شهر:',row.city||'');if(city===null)return;
 const price=prompt('قیمت روزانه به تومان:',String(Number(row.daily_price_irr)/10));if(price===null)return;
 const n=Number(price);if(!Number.isFinite(n)||n<=0){toast('قیمت نامعتبر است.');return}
 const {error}=await supabaseClient.from('rental_listings').update({title:title.trim(),city:city.trim(),daily_price_irr:Math.round(n*10)}).eq('id',id);
 if(error){toast(error.message);return}toast('آگهی اجاره ویرایش شد.');await Promise.all([loadAdminAllRentals(),loadLeasingData()]);
}
