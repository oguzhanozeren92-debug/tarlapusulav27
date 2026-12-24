-- 2. tarla hakkı 500 yerine 200 puanda açılır. 3. tarla (1200) değişmez.
-- Uygulamadaki FIELD_UNLOCK_THRESHOLDS.FIELD_2 ile aynı olmalı; yeni sürüm yayınlanınca uygulanır.
update public.gamification_field_thresholds
set required_points = 200, updated_at = now()
where field_number = 2;
