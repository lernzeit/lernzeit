-- Aus Versehen ein Kinderkonto angelegt (02.01.2027): einmal selbst zum Elternkonto machen, solange es unbenutzt ist.
-- Ein verbundenes oder benutztes Kinderkonto kann nie wechseln, sonst könnte ein Kind sich selbst Zeit genehmigen.
-- Von Eltern zu Kind geht es weiterhin nicht.

-- Die eine Regel für Karte, Wechsel und Trigger. Konten ohne echte E-Mail-Adresse (nur Benutzername) bleiben Kinderkonten:
-- Ein Elternkonto muss erreichbar sein (Passwort, Abo, Hinweise).
create or replace function public.rolle_wechsel_erlaubt(p_konto uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.profiles p join auth.users u on u.id = p.id
                  where p.id = p_konto and p.role = 'child' and u.email is not null and u.email not like '%@lernzeit.internal')
     and not exists (select 1 from public.parent_child_relationships r where r.child_id = p_konto or r.parent_id = p_konto)
     and not exists (select 1 from public.game_sessions g where g.user_id = p_konto);
$$;
revoke execute on function public.rolle_wechsel_erlaubt(uuid) from public, anon, authenticated;

-- Soll die Karte „Bist du ein Elternteil?“ erscheinen? Nicht mehr, wenn das Konto sie mit „Nein“ beantwortet hat.
create or replace function public.rolle_frage_zeigen()
returns boolean language sql stable security definer set search_path to '' as $$
  select auth.uid() is not null and public.rolle_wechsel_erlaubt(auth.uid())
     and not exists (select 1 from auth.users u where u.id = auth.uid() and u.raw_user_meta_data ->> 'rolle_bestaetigt' = 'child');
$$;
revoke execute on function public.rolle_frage_zeigen() from public, anon;
grant execute on function public.rolle_frage_zeigen() to authenticated;

-- Wie bisher, dazu eine enge Ausnahme: das eigene Konto, von Kind zu Elternteil, nur aus rolle_zu_eltern() heraus
-- (Einstellung gilt nur in dieser Transaktion) und nur, wenn die Regel oben es erlaubt.
create or replace function public.enforce_profile_role()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_is_admin boolean := false;
  v_is_service boolean := false;
begin
  v_is_service := (auth.role() = 'service_role');
  if auth.uid() is not null then
    v_is_admin := public.has_role(auth.uid(), 'admin'::app_role);
  end if;
  if v_is_service or v_is_admin then
    return new;
  end if;
  if new.role = 'admin' and (tg_op = 'INSERT' or new.role is distinct from old.role) then
    raise exception 'Cannot self-assign admin role';
  end if;
  if tg_op = 'UPDATE' then
    if new.role is distinct from old.role then
      if coalesce(old.role_locked, true) = false and new.role in ('parent', 'child')
         and not exists (select 1 from public.parent_child_relationships r where r.child_id = old.id) then
        new.role_locked := true;
      elsif old.role = 'child' and new.role = 'parent' and old.id = auth.uid()
         and current_setting('lernzeit.rolle_zu_eltern', true) = old.id::text
         and public.rolle_wechsel_erlaubt(old.id) then
        new.role_locked := true;
      else
        new.role := old.role;
      end if;
    end if;
    if coalesce(old.role_locked, false) = true and new.role_locked = false then
      new.role_locked := true;
    end if;
    if new.is_founding_family is distinct from old.is_founding_family then
      new.is_founding_family := old.is_founding_family;
    end if;
    if new.founding_family_at is distinct from old.founding_family_at then
      new.founding_family_at := old.founding_family_at;
    end if;
  end if;
  if tg_op = 'INSERT' then
    if new.role not in ('parent', 'child') then
      raise exception 'Invalid role on profile insert';
    end if;
    if new.is_founding_family = true then
      new.is_founding_family := false;
      new.founding_family_at := null;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_profile_role() from public, anon, authenticated;

-- Der Wechsel. true = jetzt Elternkonto, false = nicht erlaubt.
create or replace function public.rolle_zu_eltern()
returns boolean language plpgsql security definer set search_path to '' as $$
declare
  v_konto uuid := auth.uid();
begin
  if v_konto is null then
    raise exception 'Nicht erlaubt' using errcode = '42501';
  end if;
  perform 1 from public.profiles p where p.id = v_konto for update;
  if not public.rolle_wechsel_erlaubt(v_konto) then
    return false;
  end if;
  perform set_config('lernzeit.rolle_zu_eltern', v_konto::text, true);
  update public.profiles p set role = 'parent', grade = null, role_locked = true where p.id = v_konto;
  perform set_config('lernzeit.rolle_zu_eltern', '', true);
  if not exists (select 1 from public.profiles p where p.id = v_konto and p.role = 'parent') then
    raise exception 'Rolle nicht geaendert';
  end if;
  update auth.users u
     set raw_user_meta_data = (coalesce(u.raw_user_meta_data, '{}'::jsonb) - 'grade' - 'rolle_bestaetigt') || '{"role": "parent"}'::jsonb
   where u.id = v_konto;
  -- Testphase wie bei einer Eltern-Registrierung (create_trial_subscription): 28 Tage ab jetzt. Ein echtes Abo bleibt unberührt.
  insert into public.subscriptions as s (user_id, plan, status, trial_end, current_period_start, current_period_end)
  values (v_konto, 'premium', 'trialing', now() + interval '28 days', now(), now() + interval '28 days')
  on conflict (user_id) do update
     set plan = 'premium', status = 'trialing', trial_end = excluded.trial_end,
         current_period_start = excluded.current_period_start, current_period_end = excluded.current_period_end
   where s.stripe_subscription_id is null and s.quelle is null and s.bezahlt_seit is null
     and coalesce(s.trial_end, now()) < excluded.trial_end;
  return true;
end;
$$;
revoke execute on function public.rolle_zu_eltern() from public, anon;
grant execute on function public.rolle_zu_eltern() to authenticated;
