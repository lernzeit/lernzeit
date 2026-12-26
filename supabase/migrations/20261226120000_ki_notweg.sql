-- Notweg für die KI (26.12.2026, Funktion `ki-notweg`): privater Bucket für das
-- SDK-Paket von Privatemode. Nur die Service-Rolle greift zu (keine Policy).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ki-notweg', 'ki-notweg', false, 20971520, array['application/gzip'])
on conflict (id) do nothing;
