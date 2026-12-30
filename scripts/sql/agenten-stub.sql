-- NUR FUER LOKALE TESTS (scripts/test-agenten.sh): bildet nach, was die Agenten-Migrationen in Supabase vorfinden.
create schema if not exists auth;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
end $$;
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
-- Supabase-Standard: Funktionen sind ohne ausdrueckliches revoke fuer alle aufrufbar.
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;

create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb not null default '{}');
create type public.app_role as enum ('admin', 'user');
create table public.user_roles (id uuid primary key default gen_random_uuid(), user_id uuid, role public.app_role, created_at timestamptz default now());
create function public.has_role(_user_id uuid, _role public.app_role) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;
create table public.profiles (id uuid primary key, name text, role text, created_at timestamptz not null default now(), last_platform text);
create table public.parent_child_relationships (id uuid primary key default gen_random_uuid(), parent_id uuid, child_id uuid, created_at timestamptz not null default now());
create table public.game_sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz not null default now());
create table public.screen_time_requests (id uuid primary key default gen_random_uuid(), child_id uuid, parent_id uuid, created_at timestamptz not null default now());
create table public.service_mail_versand (id uuid primary key default gen_random_uuid(), user_id uuid, art text, created_at timestamptz not null default now());
create table public.abwanderung_umfrage (id uuid primary key default gen_random_uuid(), user_id uuid, anlass text, gruende text[], freitext text, created_at timestamptz not null default now());
create table public.admin_testkonten (user_id uuid);
create function public.lz_testkonten() returns table (user_id uuid, grund text) language sql stable security definer set search_path = '' as
  $$ select t.user_id, 'markiert'::text from public.admin_testkonten t $$;
create table public.subscriptions (id uuid primary key default gen_random_uuid(), user_id uuid, status text, trial_end timestamptz, cancel_at timestamptz, store_produkt text);
create table public.analytics_events (id uuid primary key default gen_random_uuid(), event_name text, user_id uuid, anonymous_id text, properties jsonb default '{}', platform text, created_at timestamptz not null default now());
create table public.question_feedback (id uuid primary key default gen_random_uuid(), user_id uuid, feedback_type text, category text, grade int, created_at timestamptz not null default now());
