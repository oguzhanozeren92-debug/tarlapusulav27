-- Gece temizliği: süresi geçmiş önbellek, tekrar eden Pusula yorumları, eski motor çıktıları ve cron günlüğü.
-- PDF'in okuduğu pdf-layer-archive-v1 ve satellite-analysis-v2 ile çiftçi kayıtlarına dokunmaz.
create schema if not exists private;

create or replace function private.tp_nightly_cache_cleanup()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_map integer; v_sat integer; v_ai integer; v_evidence integer; v_cron integer;
begin
  with ranked as (
    select id, expires_at,
      row_number() over (partition by user_id, field_id, namespace order by saved_at desc, id) rn
    from public.field_map_layer_cache
    where namespace in ('radar', 'radar-visual', 'ndvi', 'soil-raster')
  )
  delete from public.field_map_layer_cache c using ranked r
  where c.id = r.id and r.rn > 2 and r.expires_at < now() - interval '30 days';
  get diagnostics v_map = row_count;

  delete from public.satellite_response_cache where fresh_until < now() - interval '7 days';
  get diagnostics v_sat = row_count;

  with ranked as (
    select id, row_number() over (
      partition by user_id, field_id, analysis_type, headline, summary, action
      order by created_at desc, id) rn
    from public.field_ai_observations
    where not coalesce(user_verified, false)
  )
  delete from public.field_ai_observations o using ranked r where o.id = r.id and r.rn > 1;
  get diagnostics v_ai = row_count;

  with ranked as (
    select id, generated_at, row_number() over (
      partition by user_id, field_id, engine_key, authority_scope
      order by generated_at desc, id) rn
    from public.scientific_engine_evidence
  )
  delete from public.scientific_engine_evidence e using ranked r
  where e.id = r.id and r.rn > 10 and r.generated_at < now() - interval '30 days';
  get diagnostics v_evidence = row_count;

  delete from cron.job_run_details where start_time < now() - interval '14 days';
  get diagnostics v_cron = row_count;

  return jsonb_build_object('map', v_map, 'satellite', v_sat, 'ai', v_ai, 'evidence', v_evidence, 'cron', v_cron);
end;
$$;

revoke all on function private.tp_nightly_cache_cleanup() from public, anon, authenticated;

select cron.schedule('tarlapusula-nightly-cache-cleanup', '40 0 * * *', 'select private.tp_nightly_cache_cleanup();');
