-- Taegliche Nachfrage um 16:41 UTC (17:41 Winterzeit, 18:41 Sommerzeit). Sendet nur, wenn der Schalter "Abwanderung" an ist
-- und nachfrage_auswahl() Konten mit Hinweis findet. Erst anwenden, wenn die Funktion nachfrage-mails eingespielt ist.
select cron.schedule('nachfrage-taeglich', '41 16 * * *', $cron$
  select net.http_post(
    url := 'https://fsmgynpdfxkaiiuguqyr.supabase.co/functions/v1/nachfrage-mails',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key' limit 1), '')),
    body := '{"senden":true}'::jsonb,
    timeout_milliseconds := 60000
  );
$cron$);
