-- Tageszahlen fuer die LernZeit-Agenten: nur Summen, ohne Testkonten, ohne Personenbezug (29.12.2026).
-- Paare sind [letzte 7 Tage, 7 Tage davor].
create function public.agent_lage() returns jsonb
language sql stable security definer set search_path = ''
as $fn$
  with test as (select t.user_id from public.lz_testkonten() t),
  z as (select now() - interval '7 days' as w1, now() - interval '14 days' as w2),
  e as (select a.event_name, a.anonymous_id, a.user_id, a.platform, a.properties, a.created_at >= z.w1 as neu
          from public.analytics_events a, z where a.created_at >= z.w2 and (a.user_id is null or a.user_id not in (select user_id from test)))
  select jsonb_build_object(
    'stand', to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM-DD HH24:MI'),
    'abos', (select jsonb_build_object('aktiv', count(*) filter (where s.status = 'active'), 'davon_gekuendigt', count(*) filter (where s.status = 'active' and s.cancel_at is not null),
        'jahresabos', count(*) filter (where s.status = 'active' and s.store_produkt ilike '%year%'))
        from public.subscriptions s where s.user_id not in (select user_id from test)),
    'testphasen_eltern', (select count(*) from public.subscriptions s join public.profiles p on p.id = s.user_id
        where p.role = 'parent' and s.status = 'trialing' and s.trial_end > now() and s.user_id not in (select user_id from test)),
    'neue_eltern', (select jsonb_build_array(count(*) filter (where p.created_at >= z.w1), count(*) filter (where p.created_at < z.w1))
        from public.profiles p, z where p.role = 'parent' and p.created_at >= z.w2 and p.id not in (select user_id from test)),
    'neue_kinder', (select jsonb_build_array(count(*) filter (where p.created_at >= z.w1), count(*) filter (where p.created_at < z.w1))
        from public.profiles p, z where p.role = 'child' and p.created_at >= z.w2 and p.id not in (select user_id from test)),
    'aktive_kinder', (select jsonb_build_array(count(distinct g.user_id) filter (where g.created_at >= z.w1), count(distinct g.user_id) filter (where g.created_at < z.w1))
        from public.game_sessions g, z where g.created_at >= z.w2 and g.user_id not in (select user_id from test)),
    'runden', (select jsonb_build_array(count(*) filter (where g.created_at >= z.w1), count(*) filter (where g.created_at < z.w1))
        from public.game_sessions g, z where g.created_at >= z.w2 and g.user_id not in (select user_id from test)),
    'website_besucher', (select jsonb_build_array(count(distinct anonymous_id) filter (where neu), count(distinct anonymous_id) filter (where not neu)) from e where event_name = 'page_view' and platform = 'web'),
    -- [Personen letzte 7 Tage, Personen davor]; Person = Konto oder Zufallskennung des Geraets
    'trichter_personen', coalesce((select jsonb_object_agg(x.event_name, x.n) from (
        select event_name, jsonb_build_array(count(distinct coalesce(user_id::text, anonymous_id)) filter (where neu), count(distinct coalesce(user_id::text, anonymous_id)) filter (where not neu)) as n
          from e where event_name in ('landing_cta_click', 'demo_started', 'app_store_click', 'sign_up_started', 'sign_up_completed', 'sign_up_abandoned', 'invitation_code_created',
            'invite_link_shared', 'invitation_code_redeemed', 'child_linked', 'trial_ended_paywall_seen', 'checkout_started', 'purchased')
         group by event_name) x), '{}'::jsonb),
    'anmeldefehler_14_tage', coalesce((select jsonb_agg(to_jsonb(x)) from (
        select coalesce(properties ->> 'fehler', 'unbekannt') as fehler, count(*) as anzahl, count(distinct coalesce(user_id::text, anonymous_id)) as personen
          from e where event_name = 'sign_up_error' group by 1 order by 3 desc, 2 desc limit 8) x), '[]'::jsonb),
    'aufgaben_meldungen_7_tage', coalesce((select jsonb_agg(to_jsonb(x)) from (
        select q.feedback_type as art, q.category as fach, q.grade as klasse, count(*) as anzahl, count(distinct q.user_id) as konten
          from public.question_feedback q, z where q.created_at >= z.w1 and q.user_id not in (select user_id from test) group by 1, 2, 3 order by 5 desc, 4 desc limit 10) x), '[]'::jsonb),
    'beitraege_28_tage', (select jsonb_build_object('gepostet', count(*) filter (where b.status = 'gepostet'), 'geplant', count(*) filter (where b.status in ('geplant', 'uebergeben')), 'fehler', count(*) filter (where b.status = 'fehler'))
        from public.social_beitraege b where b.geplant_fuer >= now() - interval '28 days')
  )
$fn$;
revoke execute on function public.agent_lage() from public, anon, authenticated;
grant execute on function public.agent_lage() to service_role;
