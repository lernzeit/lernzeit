-- Beitraege bis zu 60 statt 21 Tage im Voraus planen, damit ein Vorrat moeglich ist. Sonst bleibt agent_beitrag unveraendert.
do $do$
declare v text := pg_get_functiondef('public.agent_beitrag(jsonb)'::regprocedure);
begin
  if v not like '%interval ''21 days''%' then
    raise exception 'agent_beitrag: Stelle nicht gefunden';
  end if;
  execute replace(v, 'interval ''21 days''', 'interval ''60 days''');
end $do$;
