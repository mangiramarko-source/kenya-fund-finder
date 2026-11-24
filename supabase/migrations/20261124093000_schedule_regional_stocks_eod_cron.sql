-- Schedule an evening weekday sync for regional East African exchanges (USE, DSE, RSE)
-- Mansa API scrapes USE and DSE end-of-day closes around 16:31 UTC (7:31 PM EAT),
-- after the main fetch-market-data-stocks cron window (06:00-14:00 UTC) ends.
-- Running at 17:00 UTC (8:00 PM EAT) Mon-Fri ingests USE/DSE/RSE closes the same evening
-- without making an unnecessary post-close RapidAPI NSE request.

DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    BEGIN
      PERFORM cron.unschedule('fetch-market-data-stocks-regional-eod');
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    PERFORM cron.schedule(
      'fetch-market-data-stocks-regional-eod',
      '0 17 * * 1-5',
      $command$
        select net.http_post(
          url := rtrim((select decrypted_secret from vault.decrypted_secrets where name = 'kff_project_url'), '/') || '/functions/v1/fetch-market-data',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'kff_automations_secret_key')
          ),
          body := '{"fetch_type":"stocks","exchanges":["USE","DSE","RSE"],"force_mansa":true}'::jsonb
        );
      $command$
    );
  END IF;
END
$cron$;
