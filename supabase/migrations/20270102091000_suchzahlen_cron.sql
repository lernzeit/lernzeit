-- Jeden Samstag um 03:41 UTC, vor dem Lauf "Produkt und Vertrieb". Erst anwenden, wenn die Funktion suchzahlen eingespielt ist.
select cron.schedule('suchzahlen-woechentlich', '41 3 * * 6', $cron$
  select net.http_post(
    url := 'https://fsmgynpdfxkaiiuguqyr.supabase.co/functions/v1/suchzahlen',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key' limit 1), '')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cron$);
