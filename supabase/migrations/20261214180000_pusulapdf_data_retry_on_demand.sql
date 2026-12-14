-- PusulaPDF yeniden deneme görevi sürekli çalışmaz:
-- bir rapor veri beklemeye alındığında tetikleyici görevi kurar,
-- bekleyen rapor kalmayınca görev kendini kaldırır.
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

  if not exists (
    select 1 from public.pusulapdf_jobs
    where status in ('queued','processing') and (progress_meta->>'waitingForData') = 'true'
  ) and exists (select 1 from cron.job where jobname = 'pusulapdf-data-retry') then
    perform cron.unschedule('pusulapdf-data-retry');
  end if;
  return v_count;
end;
$$;

revoke all on function public.pusulapdf_retry_waiting_jobs(int) from public, anon, authenticated;

create or replace function public.pusulapdf_ensure_retry_schedule()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'queued' and (new.progress_meta->>'waitingForData') = 'true'
     and not exists (select 1 from cron.job where jobname = 'pusulapdf-data-retry') then
    perform cron.schedule('pusulapdf-data-retry', '*/20 * * * *', 'select public.pusulapdf_retry_waiting_jobs(3);');
  end if;
  return new;
end;
$$;

revoke all on function public.pusulapdf_ensure_retry_schedule() from public, anon, authenticated;

create trigger pusulapdf_jobs_waiting_schedule
  after insert or update of status, progress_meta on public.pusulapdf_jobs
  for each row execute function public.pusulapdf_ensure_retry_schedule();
