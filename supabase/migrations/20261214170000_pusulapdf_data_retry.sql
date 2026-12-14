-- PusulaPDF: uydu görüntüsü / hava kaydı gelmeden rapor "hazır" denmez.
-- Worker eksik veride işi waitingForData ile beklemeye alır; bu görev 20 dakikada
-- bir yalnız vakti gelmiş bekleyen işleri yeniden tetikler (iş yoksa hiçbir çağrı yapmaz).

-- Ağ geçidi JWT'si: mevcut yangın taraması görevindeki anahtar kopyalanır (literal yazılmaz).
do $$
declare v_jwt text;
begin
  select substring(command from 'Bearer ([A-Za-z0-9._-]+)') into v_jwt
  from cron.job where jobname = 'tarlapusula-fire-scan';
  if v_jwt is null then raise exception 'fire-scan JWT bulunamadı'; end if;
  insert into private.scheduler_secrets(name, secret, created_at, updated_at)
  values ('pusulapdf_worker_jwt', v_jwt, now(), now())
  on conflict (name) do update set secret = excluded.secret, updated_at = now();
end $$;

create or replace function public.pusulapdf_retry_waiting_jobs(p_limit int default 3)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_job record;
  v_count int := 0;
  v_jwt text := (select secret from private.scheduler_secrets where name = 'pusulapdf_worker_jwt');
  v_cron text := (select secret from private.scheduler_secrets where name = 'push_dispatch');
begin
  for v_job in
    select id from public.pusulapdf_jobs
    where status = 'queued'
      and (progress_meta->>'waitingForData') = 'true'
      and coalesce((progress_meta->>'retryAfter')::timestamptz, now()) <= now()
    order by updated_at asc
    limit p_limit
  loop
    -- Aynı işin iki kez tetiklenmemesi için bir sonraki denemeyi hemen ileri at.
    update public.pusulapdf_jobs
      set progress_meta = progress_meta || jsonb_build_object('retryAfter', (now() + interval '20 minutes')::text),
          updated_at = now()
      where id = v_job.id;
    perform net.http_post(
      url := 'https://xwyfidtktauxivsosmex.supabase.co/functions/v1/pusulapdf-worker',
      headers := jsonb_build_object('Content-Type','application/json',
        'Authorization','Bearer ' || v_jwt, 'x-cron-secret', v_cron),
      body := jsonb_build_object('jobId', v_job.id),
      timeout_milliseconds := 30000
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.pusulapdf_retry_waiting_jobs(int) from public, anon, authenticated;

select cron.schedule('pusulapdf-data-retry', '*/20 * * * *', $$select public.pusulapdf_retry_waiting_jobs(3);$$);
