-- Yerel tam çiçek gözlemleriyle ayar (16 Aralık 2026).
-- Kayısı: Malatya 2009-2011 + Bingöl 2012; ortalama hata 3 gün (önce 9-21 gün geç, Bingöl sonuçsuz).
update public.bloom_requirements
set chill_cu = 600, heat_gdh = 3450,
    chill_source = 'Yerel ayar: Malatya 2009-2011, Bingöl 2012 tam çiçek gözlemleri',
    heat_source = 'Yerel ayar: aynı gözlemler (ortalama hata 3 gün)',
    note = 'Önceki değer 1010 CU ve 4948-5310 GDH idi.'
where crop_key = 'kayisi';
-- Badem: Malatya 2017-2018, Elazığ 1999-2001, Gaziantep 2019-2020; ortalama hata 11 gün, güven düşük.
update public.bloom_requirements
set heat_gdh = 5650, confidence = 'low',
    heat_source = 'Yerel ayar: Malatya, Elazığ, Gaziantep tam çiçek gözlemleri (ortalama hata 11 gün)'
where crop_key = 'badem' and heat_gdh = 6760;
