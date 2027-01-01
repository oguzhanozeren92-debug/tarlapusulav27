-- Reklam puanı 10 yerine 20; 2. tarla eşiği uygulamadaki değerle (200) eşitlenir. 3. tarla (1200) değişmez.
update public.gamification_rules set points = 20, updated_at = now() where rule_key = 'WATCH_AD';
update public.gamification_field_thresholds set required_points = 200, updated_at = now() where field_number = 2;
