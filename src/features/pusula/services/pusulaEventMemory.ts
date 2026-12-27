import { pricePerKg } from '../../market/pricePerKg';
import { normalizeCropForContent } from './pusulaContentSignals';

export type MemoryModule = 'weather'|'calendar'|'tasks'|'notebook'|'followup'|'outcome'|'depot'|'market'|'knowledge';
export type PusulaMemoryEvent = {
 id:string; fieldId:string; module:MemoryModule; title:string; detail:string;
 action:string; screen:string; source:string; recordedAt:string; priority:number;
 validUntil?:string;
};
export type MemorySnapshot = {
 fieldId:string; fieldName:string; crop?:string|null; now?:Date;
 tasks?:Record<string,any>[]; calendar?:Record<string,any>[];
 activities?:Record<string,any>[]; notifications?:Record<string,any>[];
 depot?:Record<string,any>[]; prices?:Record<string,any>[];
 guides?:Record<string,any>[];
};
const DAY=86400000;
const clean=(v:unknown,n=220)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,n);
function ms(v:unknown):number {
 const s=clean(v,50);
 if(!s)return NaN;
 return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(s)?s+'T12:00:00':s);
}
const iso=(d:Date)=>d.toISOString();
const dd=(d:unknown)=>Number.isFinite(ms(d))?
 new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long'}).format(new Date(ms(d))):'';
const fieldMatch=(v:Record<string,any>,id:string)=>
 clean(v.field_id??v.fieldId??v.data?.fieldId??v.data?.field_id)===id;
export function buildPusulaMemoryEvents(input:MemorySnapshot):PusulaMemoryEvent[]{
 const now=input.now??new Date(),t=now.getTime(),id=clean(input.fieldId,90);
 if(!id)return [];
 const crop=normalizeCropForContent(input.crop);
 const out:PusulaMemoryEvent[]=[];
 const put=(value:Omit<PusulaMemoryEvent,'fieldId'>)=>out.push({
   ...value,fieldId:id,title:clean(value.title,150),detail:clean(value.detail,450),
   action:clean(value.action,250),
 });
 const recent=(input.activities??[]).filter(r=>fieldMatch(r,id)&&
   ms(r.activity_date)>=t-14*DAY&&ms(r.activity_date)<=t+DAY)
   .sort((a,b)=>ms(b.activity_date)-ms(a.activity_date))[0];
 for(const r of input.notifications??[]){
  if(!fieldMatch(r,id)||!['warning','danger','critical'].includes(clean(r.severity).toLowerCase()))continue;
  if(!/weather|hava|open-meteo/i.test(clean(r.category??r.source)))continue;
  const created=ms(r.created_at??r.createdAt);
  if(!Number.isFinite(created)||created<t-36*3600000||created>t+60000)continue;
  // Geçici bağlantı hatası bir tarla önerisi değildir; saklanıp sonradan gösterilmez.
  if(/:error:/.test(clean(r.id,200))||/^hava verisini kontrol et$/i.test(clean(r.title))||/^hava verisi olmadan/i.test(clean(r.message??r.detail)))continue;
  const forecast=ms(r.data?.forecastAt??r.data?.forecast_at);
  // A frost warning without a forecast time could refer to yesterday's
  // already-passed minimum. Do not repeat it as a current Pusula risk.
  if(/don|frost/i.test(clean(r.title)+' '+clean(r.message))&&!Number.isFinite(forecast))continue;
  // Tahmin saati olmayan uyarı yalnız yazıldığı gün için geçerlidir.
  if(!Number.isFinite(forecast)&&created<t-18*3600000)continue;
  if(Number.isFinite(forecast)&&(forecast<t-12*3600000||forecast>t+72*3600000))continue;
  put({id:'weather:'+clean(r.id,90),module:'weather',
    title:clean(r.title)||'Hava tahmini uyarısı',
    detail:clean(r.message??r.detail)||'Seçili tarlaya ait bir hava uyarısı bulunuyor.',
    action:'Saatlik tahmini ve arazinin gerçek durumunu kontrol et.',
    screen:'weatherHub',source:'Hava Durumu',recordedAt:new Date(created).toISOString(),
    priority:clean(r.severity).toLowerCase()==='warning'?94:100,
    validUntil:new Date(Number.isFinite(forecast)?forecast+12*3600000:created+36*3600000).toISOString()});
 }
 for(const r of input.tasks??[]){
  if(!fieldMatch(r,id)||r.completed||r.dismissed)continue;
  if(ms(r.metadata?.snoozedUntil)>t)continue;
  const due=ms(r.due_date),title=clean(r.title,150);
  if(!title||(Number.isFinite(due)&&(due<t-2*DAY||due>t+7*DAY)))continue;
  // If an identical activity was logged recently, do not suggest doing it again.
  const operationType=clean(recent?.activity_type).toLocaleLowerCase('tr-TR');
  if(recent&&operationType.length>2&&title.toLocaleLowerCase('tr-TR').includes(
    operationType)&&ms(recent.activity_date)>t-2*DAY)continue;
  put({id:'task:'+clean(r.id,90),module:'tasks',title:'Açık bir tarla görevin var',
   detail:title+(dd(r.due_date)?' · '+dd(r.due_date):'')+'.',
   action:'Görevi gözden geçir. Yaptıysan tamamlandı olarak işaretle.',
   screen:'home',source:'Görevler',recordedAt:clean(r.created_at)||iso(now),
   priority:Number.isFinite(due)?(due<=t+DAY?91:75):Math.min(73,Math.max(50,Number(r.priority)||55)),
   validUntil:Number.isFinite(due)?new Date(due+2*DAY).toISOString():undefined});
 }
 for(const r of input.calendar??[]){
  if(!fieldMatch(r,id)||r.completed)continue;
  const due=ms(r.reminder_date);
  if(!Number.isFinite(due)||due<t-2*DAY||due>t+7*DAY)continue;
  put({id:'calendar:'+clean(r.id,90),module:'calendar',title:'Takviminde yaklaşan bir plan var',
   detail:clean(r.title)||'Planlı saha işi',
   action:dd(r.reminder_date)+' tarihli planı kontrol et. Yaptıysan tamamlandı olarak işaretle.',
   screen:'calendar',source:'Takvim',recordedAt:clean(r.created_at)||iso(now),
   priority:due<=t+DAY?89:74,validUntil:new Date(due+2*DAY).toISOString()});
 }
 if(recent){
  put({id:'notebook:'+clean(recent.id,90),module:'notebook',
   title:'Tarla Defteri’ndeki son işlemini gördüm',
   detail:dd(recent.activity_date)+' tarihinde '+(clean(recent.title)||clean(recent.activity_type))+' kaydedilmiş.',
   action:'İşlem geçmişini sonraki yorumlarda dikkate alacağım. Eksik bilgi varsa kaydı güncelle.',
   screen:'fieldNotebookHub',source:'Tarla Defteri',recordedAt:clean(recent.created_at)||iso(now),
   priority:44,validUntil:new Date(ms(recent.activity_date)+14*DAY).toISOString()});
 }

 // Farmer-reported outcome is a factual field log, not a satellite diagnosis.
 const lastOutcome=(input.activities??[]).filter(r=>
  fieldMatch(r,id)&&clean(r.activity_type)==='Saha Kontrolü'&&
  clean(r.notes,900).startsWith('Pusula işlem takibi |')&&
  ms(r.activity_date)>=t-10*DAY&&ms(r.activity_date)<=t+DAY)
  .sort((a,b)=>ms(b.activity_date)-ms(a.activity_date))[0];
 if(lastOutcome){
  const note=clean(lastOutcome.notes,900);
  const reported=note.match(/Gözlem: ([^|]+)/)?.[1]?.trim()||'Gözlem kaydedildi';
  const worsening=/kötüleşti/i.test(reported);
  put({id:'outcome:'+clean(lastOutcome.id,90),module:'outcome',
   title:worsening?'Tarlandaki kötüleşme gözlemini gördüm':'Son saha gözlemini hafızama aldım',
   detail:dd(lastOutcome.activity_date)+' tarihli kayıt: '+reported+'. '+
    (worsening?'Yeni bir saha kontrolü ve güncel harita verilerini karşılaştırmak önemli.':
     'Yeni uydu ölçümleri geldiğinde önceki işlemle birlikte değerlendirebiliriz.'),
   action:worsening?
    'Belirtiyi ve yerini fotoğrafla kaydet; gerekirse yerel ziraat uzmanından destek al. Tek bir uydu göstergesini teşhis sayma.':
    'Tarla haritasını ve işlem geçmişini birlikte incele; uydu değişimi tek başına işlemin sonucunu kanıtlamaz.',
   screen:'fieldControlHub',source:'Tarla Defteri',
   recordedAt:clean(lastOutcome.created_at)||iso(now),
   priority:worsening?92:56,
   validUntil:new Date(ms(lastOutcome.activity_date)+10*DAY).toISOString()});
 }
 // Close the loop after a recorded field operation. This is a prompt for
 // evidence, not a claim that the treatment helped or that a diagnosis exists.
 // A later field inspection prevents asking again about an already observed job.
 const followupOperations=(input.activities??[])
  .filter(r=>fieldMatch(r,id)&&Number.isFinite(ms(r.activity_date))&&
    ms(r.activity_date)>=t-8*DAY&&ms(r.activity_date)<=t-2*DAY)
  .sort((a,b)=>ms(b.activity_date)-ms(a.activity_date));
 const allFieldActivities=(input.activities??[]).filter(r=>fieldMatch(r,id));
 for(const operation of followupOperations){
  const kind=clean(operation.activity_type).toLocaleLowerCase('tr-TR');
  const label=/sulama/.test(kind)?'sulama':
   /gübreleme|gubreleme/.test(kind)?'gübreleme':
   /ilaçlama|ilaclama/.test(kind)?'ilaçlama':'';
  if(!label||!clean(operation.id))continue;
  const operationAt=ms(operation.activity_date);
  const newerRelated=allFieldActivities.some(r=>
   clean(r.id)!==clean(operation.id)&&ms(r.activity_date)>operationAt&&
   (clean(r.activity_type).toLocaleLowerCase('tr-TR').includes(label)||
    /saha kontrol|gözlem|gozlem|tarla kontrol/i.test(
     clean(r.activity_type)+' '+clean(r.title))));
  if(newerRelated)continue;
  const question=label==='sulama'
   ? 'Son sulamadan sonra toprak neminde veya bitkinin görünümünde bir değişiklik gözlemledin mi?'
   : label==='gübreleme'
    ? 'Son gübrelemeden sonra bitkinin görünümünü kontrol edebildin mi?'
    : 'Son ilaçlamadan sonra belirtilerin durumunu kontrol edebildin mi?';
  put({id:'followup:'+clean(operation.id,90),module:'followup',
   title:'Son işleminin sonucunu birlikte takip edelim',
   detail:(clean(input.fieldName,90)?clean(input.fieldName,90)+' tarlasında ':'Bu tarlada ')+
    dd(operation.activity_date)+' tarihinde '+label+' kaydı var. '+question,
   action:'Gözlemini Tarla Defteri’ne kaydet. Yeni uydu ve hava verilerini bu kayıtla birlikte değerlendirelim.',
   screen:'fieldNotebookHub',source:'Tarla Defteri',
   recordedAt:iso(now),priority:79,
   validUntil:new Date(operationAt+8*DAY).toISOString()});
  break; // Never present several follow-up questions for the same field at once.
 }
 for(const r of input.depot??[]){
  if(!Array.isArray(r.fieldIds)||!r.fieldIds.some((x:unknown)=>clean(x)===id))continue;
  const total=Number(r.totalAmount),left=Number(r.remainingAmount);
  if(!Number.isFinite(total)||total<=0||!Number.isFinite(left)||left<0||left/total>.25)continue;
  put({id:'depot:'+clean(r.id,90)+':low',module:'depot',
   title:'Depoda bu tarlayla ilişkili bir ürün azalıyor',
   detail:clean(r.productName,100)+' · '+left+' '+clean(r.unit,20)+' kayıtlı stok.',
   action:'Stok kaydını, ürün etiketini ve planlanan işi birlikte kontrol et.',
   screen:'inventoryHub',source:'Depo',recordedAt:iso(now),priority:64,
   validUntil:new Date(t+7*DAY).toISOString()});
 }
 const prices=(input.prices??[]).filter(r=>
  crop&&normalizeCropForContent(r.product_name??r.product)===crop&&
  ms(r.price_date??r.date)>=t-7*DAY&&ms(r.price_date??r.date)<=t+DAY)
  .sort((a,b)=>ms(b.price_date??b.date)-ms(a.price_date??a.date));
 const price=prices[0];
 if(price){
  const value=pricePerKg(Number(price.avg_price??price.average_price??price.price));
  const date=clean(price.price_date??price.date);
  if(Number.isFinite(value)&&value>0){
   put({id:'market:'+crop+':'+date+':'+clean(price.id,90),module:'market',
    title:crop+' için yeni bir fiyat kaydı var',
    detail:dd(date)+' tarihli kayıtta '+value.toLocaleString('tr-TR',{maximumFractionDigits:2})+
     ' '+'TL/kg'+' görünüyor.',
    action:'Bu eski tarihli bir kayıt olabilir; kaynak, birim ve güncel teklifleri karşılaştır.',
    screen:'marketHub',source:'Piyasa',recordedAt:date,priority:51,
    validUntil:new Date(ms(date)+7*DAY).toISOString()});
  }
 }
 const guides=(input.guides??[]).filter(r=>
  crop&&Array.isArray(r.crop_tags)&&
  r.crop_tags.some((x:unknown)=>normalizeCropForContent(x)===crop)&&
  ms(r.published_at)>=t-14*DAY&&ms(r.published_at)<=t+60000)
  .sort((a,b)=>ms(b.published_at)-ms(a.published_at));
 const guide=guides[0];
 if(guide&&clean(guide.title)){
  put({id:'knowledge:'+clean(guide.id,90),module:'knowledge',
   title:crop+' hakkında yeni bir rehber yayımlandı',detail:clean(guide.title,190),
   action:'Bilgi Rehberi’nde kaynak ve tarihi incele; içeriği doğrudan teşhis sayma.',
   screen:'pestGuideHub',source:'Bilgi Rehberi',
   recordedAt:clean(guide.published_at),priority:60,
   validUntil:new Date(ms(guide.published_at)+14*DAY).toISOString()});
 }
 // Connect facts across modules without claiming that one dataset proves
 // another. A weather alert can affect an approaching calendar appointment;
 // a low-stock record can be compared with an already logged field operation.
 const urgentWeather=out.find(e=>e.module==='weather'&&e.priority>=94);
 const soonPlan=out.find(e=>
  (e.module==='calendar'||e.module==='tasks')&&e.priority>=89);
 if(urgentWeather&&soonPlan){
  urgentWeather.detail=clean(
   urgentWeather.detail+' Ayrıca '+soonPlan.source+
   ' bölümünde yaklaşan bir saha işin bulunuyor: '+soonPlan.detail,450);
  urgentWeather.action='Saatlik hava tahminini kontrol et; planladığın saha işini bu bilgiyle birlikte değerlendir.';
 }
 const lowStock=out.find(e=>e.module==='depot');
 if(lowStock&&recent){
  lowStock.detail=clean(lowStock.detail+
    ' Tarla Defteri’nde '+dd(recent.activity_date)+' tarihli bir işlem kaydın da var.',450);
  lowStock.action='Stok miktarını son tarla işleminle ve sıradaki planınla karşılaştır; uygulama kararı vermeden kaydı doğrula.';
 }

 const unique=new Map<string,PusulaMemoryEvent>();
 for(const e of out)if(e.id&&!unique.has(e.id))unique.set(e.id,e);
 return [...unique.values()].filter(e=>!e.validUntil||ms(e.validUntil)>=t)
  .sort((a,b)=>b.priority-a.priority||ms(b.recordedAt)-ms(a.recordedAt)).slice(0,70);
}

function key(userId:string,fieldId:string){
 return 'tp_pusula_memory_v1:'+encodeURIComponent(userId)+':'+encodeURIComponent(fieldId);
}
function seenMap(userId:string,fieldId:string):Record<string,number>{
 try {
  if(typeof window==='undefined')return {};
  const raw=window.localStorage.getItem(key(userId,fieldId));
  const obj=raw?JSON.parse(raw):{};
  if(!obj||Array.isArray(obj)||typeof obj!=='object')return {};
  return obj;
 }catch{return {}}
}
/** Local receipts from existing installations; migrate them to the user's cloud account. */
export function readPusulaLocalSeenIds(userId:string,fieldId:string):string[]{
 if(!userId||!fieldId)return [];
 return Object.keys(seenMap(userId,fieldId))
   .filter(id=>id.length>0&&id.length<=320)
   .slice(-140);
}

/** Remote and local receipts are merged; failures never erase offline history. */
export function nextUnseenPusulaEvent(
 userId:string,fieldId:string,events:PusulaMemoryEvent[],now=new Date(),
 cloudSeen?:ReadonlySet<string>,
){
 if(!userId||!fieldId)return null;
 const seen=seenMap(userId,fieldId),t=now.getTime();
 return events.find(e=>e.fieldId===fieldId&&(!e.validUntil||ms(e.validUntil)>=t)
   &&!seen[e.id]&&!cloudSeen?.has(e.id))??null;
}
export function markPusulaEventSeen(userId:string,fieldId:string,eventId:string){
 if(!userId||!fieldId||!eventId||typeof window==='undefined')return;
 try {
  const seen=seenMap(userId,fieldId);
  seen[eventId]=Date.now();
  const bounded=Object.entries(seen).sort((a,b)=>Number(b[1])-Number(a[1])).slice(0,140);
  window.localStorage.setItem(key(userId,fieldId),JSON.stringify(Object.fromEntries(bounded)));
  window.dispatchEvent(new CustomEvent('tp:pusula-memory-updated',{detail:{fieldId}}));
 }catch {/* Storage can be unavailable on private browsing. */}
}
export function memoryEventAsInsight(e:PusulaMemoryEvent,fieldName:string){
 return {
  id:'pusula-memory:'+e.id,fieldName:clean(fieldName,80)||undefined,
  observationDate:e.recordedAt,
  gozlem:e.title+'\n'+e.detail,yonlendirme:e.action,
  tone:e.priority>=100?'danger' as const:e.priority>=89?'warning' as const:'info' as const,
  guven_skoru:e.priority>=90?'Orta' as const:'Düşük' as const,
  sources:[e.source],
  calendarAction:e.module==='outcome'&&/kötüleşme/i.test(e.title)?{
   fieldId:e.fieldId,
   title:(clean(fieldName,80)||'Tarla')+' · Saha kontrolü',
   reminderType:'Kontrol',
   notes:'Pusula: çiftçinin kötüleşme gözleminden sonra saha kontrolü.',
  }:undefined,
  followUpAction:e.module==='followup'?{
   fieldId:e.fieldId,
   operationId:e.id.replace(/^followup:/,''),
   operationLabel:(/sulama/i.test(e.detail)?'Sulama':/gübreleme/i.test(e.detail)?'Gübreleme':'İlaçlama'),
  }:undefined,
  openAction:e.module==='followup'?undefined:{label:e.screen==='home'?'Görevleri aç':
   e.screen==='calendar'?'Takvimi aç':
   e.screen==='weatherHub'?'Hava tahminini aç':
   e.screen==='fieldNotebookHub'?'Tarla Defteri’ni aç':
   e.screen==='fieldControlHub'?'Haritayı incele':
   e.screen==='inventoryHub'?'Depoyu aç':
   e.screen==='marketHub'?'Piyasayı aç':
   e.screen==='pestGuideHub'?'Rehberi aç':'İncele',screen:e.screen},
 };
}
