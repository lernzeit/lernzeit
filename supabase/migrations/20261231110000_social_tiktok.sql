-- TikTok als dritter Kanal (31.12.2026).
--
-- Reels und Karussells gehen auf alle drei Kanaele, einzelne Bilder nur auf Facebook und Instagram. Schon geplante
-- Beitraege bekommen TikTok dazu, solange sie noch nicht an Buffer uebergeben sind.

alter table public.social_beitraege
  drop constraint social_beitraege_kanaele_check,
  add constraint social_beitraege_kanaele_check
    check (cardinality(kanaele) between 1 and 3 and kanaele <@ array['facebook', 'instagram', 'tiktok']);

create or replace function public.agent_beitrag(p jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_id uuid;
  v_wann timestamptz;
  v_fehler text[];
begin
  if jsonb_typeof(p) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'grund', 'kein_objekt');
  end if;
  if not public.agent_erlaubt('social') then
    return jsonb_build_object('ok', false, 'grund', 'ausgeschaltet');
  end if;
  select id into v_id from public.social_beitraege where schluessel = p ->> 'schluessel';
  if found then
    return jsonb_build_object('ok', true, 'id', v_id, 'neu', false);
  end if;
  v_wann := (p ->> 'geplant_fuer')::timestamptz;
  if v_wann is null or v_wann < now() + interval '30 minutes' or v_wann > now() + interval '21 days' then
    return jsonb_build_object('ok', false, 'grund', 'zeitpunkt');
  end if;
  v_fehler := public.social_text_fehler(coalesce(p ->> 'text', ''), p ->> 'zielgruppe');
  if cardinality(v_fehler) > 0 then
    return jsonb_build_object('ok', false, 'grund', array_to_string(v_fehler, '; '));
  end if;
  if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p -> 'medien') = 'array' then p -> 'medien' else '[]'::jsonb end) m
              where coalesce(m ->> 'url', '') !~ '^https://raw\.githubusercontent\.com/lernzeit/lernzeit/[A-Za-z0-9/_.-]+\.(jpg|mp4)$'
                 or char_length(coalesce(m ->> 'alt', '')) not between 10 and 1000) then
    return jsonb_build_object('ok', false, 'grund', 'medien: nur eigene Dateien (jpg, mp4) mit Bildbeschreibung');
  end if;
  -- Hoechstens ein Beitrag am Tag, damit die Seite nicht zuspammt.
  if exists (select 1 from public.social_beitraege
              where status in ('geplant', 'uebergeben', 'gepostet')
                and (geplant_fuer at time zone 'Europe/Berlin')::date = (v_wann at time zone 'Europe/Berlin')::date) then
    return jsonb_build_object('ok', false, 'grund', 'tag_belegt');
  end if;
  insert into public.social_beitraege (schluessel, format, zielgruppe, thema, text, medien, anlass, kanaele, geplant_fuer)
  values (p ->> 'schluessel', p ->> 'format', p ->> 'zielgruppe', btrim(p ->> 'thema'), p ->> 'text', p -> 'medien',
          coalesce(p ->> 'anlass', ''),
          coalesce((select array_agg(k) from jsonb_array_elements_text(p -> 'kanaele') k),
            case when p ->> 'format' = 'bild' then array['facebook', 'instagram'] else array['facebook', 'instagram', 'tiktok'] end), v_wann)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'neu', true);
exception
  when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format
    or datetime_field_overflow or invalid_parameter_value then
    return jsonb_build_object('ok', false, 'grund', 'ungueltig: ' || left(sqlerrm, 200));
end $fn$;

update public.social_beitraege set kanaele = kanaele || array['tiktok']
 where status = 'geplant' and format in ('reel', 'karussell') and not 'tiktok' = any (kanaele);

update public.agenten_schalter set aufgabe = 'Sucht, was gerade gut läuft, erstellt Beiträge und plant sie für Facebook, Instagram und TikTok ein.'
 where agent = 'social';
