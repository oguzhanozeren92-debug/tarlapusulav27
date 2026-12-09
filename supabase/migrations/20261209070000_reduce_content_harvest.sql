-- Haber/içerik akışını ciddi düşür (2026-12-09): Supabase ücretsiz kotasını korumak için.
-- Haber toplama: her gün 5 kaynak -> haftada 2 gün (Pzt, Per) 3 kaynak, kaynak başı 3 haber
select cron.alter_job(9,  schedule := '45 4 * * 1,4', command := 'select public.invoke_content_harvest_fanout(3,3);');
-- Görsel kuyruğu: günde 3 -> günde 1
select cron.alter_job(6,  schedule := '10 11 * * *');
-- Yayınlanmış içerik görsel onarımı: her gün -> haftada 1 (Pzt)
select cron.alter_job(21, schedule := '35 4 * * 1');
-- Bilgi Rehberi taraması: her gün 2 kaynak -> haftada 2 gün (Sal, Cum) 1 kaynak
select cron.alter_job(10, schedule := '15 2 * * 2,5', command := 'select public.invoke_knowledge_harvest_fanout(1,1);');
-- Makale taraması: haftada 2 gün 6 kaynak -> haftada 1 gün (Pzt) 3 kaynak
select cron.alter_job(11, schedule := '30 1 * * 1', command := 'select public.invoke_research_harvest_fanout(3,2);');
