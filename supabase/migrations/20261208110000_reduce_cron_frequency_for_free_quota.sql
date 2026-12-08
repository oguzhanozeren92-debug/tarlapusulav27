-- 2026-12-08: Supabase ücretsiz plan kotası (log alımı 736%, egress 192%) aşıldı.
-- Günlük ~54.000 API isteğinin ~42.000'i zamanlanmış görevlerden geliyordu.
-- Saatler UTC'dir (Türkiye = UTC+3). Eski değerler geri dönüş için yanda.

select cron.alter_job(13, schedule := '25 * * * *');        -- knowledge-extract-stale-watchdog   (eski: */5 * * * *)
select cron.alter_job(6,  schedule := '10 */2 * * *');      -- tarlapusula-content-asset-queue    (eski: */5 * * * *)
select cron.alter_job(9,  schedule := '45 3,15 * * *');     -- tarlapusula-content-harvest-hourly (eski: */15 * * * *)
select cron.alter_job(12, schedule := '50 */6 * * *');      -- tarlapusula-guide-reconcile        (eski: */10 * * * *)
select cron.alter_job(23, schedule := '7 5,9,13,16 * * *'); -- tarlapusula-irrigation-need-scan   (eski: 7,37 * * * *)  TR 08/12/16/19
select cron.alter_job(10, schedule := '15 2,14 * * *');     -- tarlapusula-knowledge-harvest      (eski: 15 * * * *)
select cron.alter_job(21, schedule := '35 4 * * *');        -- tarlapusula-published-image-repair (eski: */15 * * * *)
select cron.alter_job(1,  schedule := '3 4-18 * * *');      -- tarlapusula-push-dispatch          (eski: */15 * * * *)  TR 07-21 saatte bir
select cron.alter_job(22, schedule := '17 6 * * *');        -- tarlapusula-release-readiness-probe (eski: 17 * * * *)
select cron.alter_job(11, schedule := '30 1 * * *');        -- tarlapusula-research-harvest       (eski: 30 */6 * * *)

-- 2026-12-08 (ikinci tur, daha da azaltıldı):
select cron.alter_job(1,  schedule := '3 5,8,11,14,17 * * *');  -- push-dispatch: TR 08,11,14,17,20
select cron.alter_job(23, schedule := '7 5,14 * * *');            -- irrigation-need-scan: TR 08,17
select cron.alter_job(6,  schedule := '10 3,11,19 * * *');        -- content-asset-queue: günde 3
select cron.alter_job(9,  schedule := '45 4 * * *');              -- content-harvest: günde 1
select cron.alter_job(10, schedule := '15 2 * * *');              -- knowledge-harvest: günde 1
select cron.alter_job(12, schedule := '50 5 * * *');              -- guide-reconcile: günde 1
select cron.alter_job(13, schedule := '25 */6 * * *');            -- stale-watchdog: 6 saatte bir
select cron.alter_job(11, schedule := '30 1 * * 1,4');            -- research-harvest: haftada 2 (eski: 30 */6 * * *)
select cron.alter_job(22, schedule := '17 6 * * 1');              -- release-readiness-probe: haftada 1
select cron.alter_job(15, schedule := '20 2 1 * *');              -- tobb-catalog: ayda 1 (eski: 20 2 * * 1)
