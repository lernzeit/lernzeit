-- Alle 15 Minuten, versetzt zu den stündlichen Mitteilungen. Kennt send-push das Ereignis noch nicht, passiert nichts.
select cron.schedule('anfragen-erinnern', '7,22,37,52 * * * *', $cron$
  select net.http_post(
    url := 'https://fsmgynpdfxkaiiuguqyr.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key' limit 1), '')),
    body := '{"event":"anfragen_erinnern"}'::jsonb,
    timeout_milliseconds := 60000
  );
$cron$);
