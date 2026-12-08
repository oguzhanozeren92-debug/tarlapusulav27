-- Don uyarısı · ürün + ay (gelişim dönemi) farkındalığı
-- send-due-reminders her tarla için "Pusula · Don riski" bildirimi üretir (eşik: ≤ 2 °C).
-- Bu tetikleyici bildirimi tarlanın ürününe ve aya göre süzer:
--   * kış dinlenmesindeki ağaca −2 °C uyarısı gitmez (yalnız ≤ −15 °C şiddetli soğukta),
--   * çiçeklenme / genç meyve döneminde −1 °C'de uyarır,
--   * yazlık sebze/tarla ürünleri yalnız yetiştirme aylarında uyarılır,
--   * mesaj ürüne ve döneme göre yeniden yazılır.
-- Eşikler ortalama Türkiye takvimine göre yaklaşık değerlerdir; bölge ve çeşide göre değişir.

create or replace function public.frost_bloom_month(p_crop text)
returns int language sql immutable as $$
  select case
    when p_crop ~* 'badem' then 2
    when p_crop ~* '(kayısı|kayisi|kiraz|vişne|visne|şeftali|seftali|nektarin|erik)' then 3
    when p_crop ~* '(nar)$|^nar' then 5
    when p_crop ~* '(armut|elma|ayva|ceviz|antep|fıstık|fistik|üzüm|uzum|bağ|asma|incir|ahududu|böğürtlen|bogurtlen|çilek|cilek|dut|yaban mersini)' then 4
    else null end
$$;

create or replace function public.frost_policy(p_crop text, p_cycle text, p_month int, p_tmin numeric)
returns table(notify boolean, danger boolean, note text)
language plpgsql immutable as $$
declare
  c text := lower(coalesce(p_crop, ''));
  b int := public.frost_bloom_month(c);
  thr numeric;
  dng numeric;
  txt text;
begin
  if c ~ 'zeytin' then
    thr := -7; dng := -10; txt := 'Zeytinde −7 °C altı yaprak ve sürgün zararı yapabilir.';
  elsif c ~ '(narenciye|portakal|mandalina|limon|greyfurt|turunç)' then
    thr := -1.5; dng := -3; txt := 'Turunçgiller dona hassastır; meyve ve sürgünler zarar görebilir.';
  elsif b is not null then
    if p_month between b and 5 then
      thr := -1; dng := -2.5; txt := 'Çiçeklenme / genç meyve dönemi: bu sıcaklık çiçek ve meyveye zarar verebilir. Sabaha karşı don savar sulama, sisleme ya da ısıtma önlemini hazırla.';
    elsif p_month = b - 1 then
      thr := -4; dng := -6; txt := 'Gözler kabarma döneminde; bu soğuk tomurcuklara zarar verebilir.';
    elsif p_month between 6 and 9 then
      thr := 0; dng := -1.5; txt := 'Yaz donu nadirdir; sürgün ve meyveleri kontrol et.';
    elsif p_month in (10, 11) then
      thr := -3; dng := -5; txt := 'Odunlaşmamış sürgünler bu soğukta zarar görebilir.';
    else
      thr := -15; dng := -18; txt := 'Ağaçlar kış dinlenmesinde ama bu şiddette soğuk odun ve tomurcuklara zarar verebilir.';
    end if;
  elsif c ~ '(buğday|bugday|arpa|yulaf|çavdar|cavdar|tritikale)' then
    if p_month in (12, 1, 2) then thr := -15; dng := -18; txt := 'Kar örtüsü yoksa bu şiddette soğuk kışlık tahıla zarar verebilir.';
    elsif p_month = 3 then thr := -8; dng := -10; txt := 'Kardeşlenme sonrası bu soğuk tahılda yaprak yanığı yapabilir.';
    elsif p_month in (4, 5) then thr := -2; dng := -3; txt := 'Sapa kalkma / başaklanma döneminde don başakta kısırlık yapabilir.';
    else thr := -10; dng := -13; txt := 'Genç tahıl bitkileri bu soğukta zarar görebilir.';
    end if;
  elsif c ~ '(domates|biber|patlıcan|patlican|hıyar|hiyar|kabak|karpuz|kavun|fasulye|bamya|mısır|misir|ayçiçeği|aycicegi|pamuk|patates|soya|yerfıstığı|yerfistigi|çeltik|celtik|börülce|borulce)' then
    if p_month between 4 and 10 then thr := 0.5; dng := -1; txt := 'Bu ürün dona çok hassastır; fide ve bitkiler zarar görebilir. Örtü ya da akşam sulamasıyla önlem al.';
    else return query select false, false, null::text; return;
    end if;
  else
    thr := 0; dng := -2; txt := 'Hassas bitkilerini ve tarla koşullarını kontrol et.';
  end if;
  return query select (p_tmin <= thr), (p_tmin <= dng), txt;
end;
$$;

create or replace function public.app_notifications_frost_policy()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  f record;
  tmin numeric;
  mon int;
  pol record;
  temp_txt text;
begin
  if new.kind <> 'weather' or coalesce(new.data->>'riskType', '') <> 'frost' then
    return new;
  end if;
  tmin := nullif(new.data->>'minTemperatureC', '')::numeric;
  if tmin is null then return new; end if;
  select id, name, crop, crop_cycle into f from public.fields
    where id::text = coalesce(new.data->>'fieldId', new.data->>'weatherFieldId') limit 1;
  mon := extract(month from coalesce(nullif(new.data->>'forecastAt', '')::timestamptz, now()) at time zone 'Europe/Istanbul')::int;
  select * into pol from public.frost_policy(f.crop, f.crop_cycle, mon, tmin);
  if not coalesce(pol.notify, false) then
    return null; -- bu ürün ve dönem için zararlı değil: bildirim oluşturma
  end if;
  temp_txt := replace(to_char(tmin, 'FM990.0'), '.', ',');
  new.severity := case when pol.danger then 'danger' else 'warning' end;
  new.push_critical := coalesce(pol.danger, false);
  new.message := left(coalesce(f.name, 'Tarlan') ||
    case when f.crop is not null and f.crop <> '' then ' (' || f.crop || ')' else '' end ||
    ': önümüzdeki 24 saatte ' || temp_txt || ' °C bekleniyor. ' || coalesce(pol.note, ''), 320);
  return new;
end;
$$;

drop trigger if exists app_notifications_frost_policy on public.app_notifications;
create trigger app_notifications_frost_policy
  before insert on public.app_notifications
  for each row execute function public.app_notifications_frost_policy();

revoke execute on function public.app_notifications_frost_policy() from public, anon, authenticated;
