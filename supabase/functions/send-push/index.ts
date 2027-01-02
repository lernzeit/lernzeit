// Sends OneSignal push notifications based on database trigger events
// or scheduled cron jobs. Uses ONESIGNAL_APP_ID + ONESIGNAL_REST_API_KEY.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { alleZeilen, inGruppen, jeStueck } from "../_shared/abfragen.ts";
import { anfrageMail, elternteilNeuMail, mitteilungAngekommen } from "../_shared/anfrage-mail.ts";
import { erinnerungsText } from "../_shared/anfrage-erinnerung.ts";
import { erledigtText } from "../_shared/abgemacht.ts";
import { EINLADUNG_STUFE, EINLADUNG_TEXT, einladungErinnern, stufeOhneKind } from "../_shared/einladung-erinnerung.ts";
import { nameFuerMail } from "../_shared/mail-text.ts";
import { neuerSchluessel, sha256hex } from "../_shared/mitteilung-schluessel.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ONESIGNAL_APP_ID = Deno.env.get("ONESIGNAL_APP_ID")!;
const ONESIGNAL_REST_API_KEY = Deno.env.get("ONESIGNAL_REST_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

interface PushPayload {
  userIds: string[];
  title: string;
  message: string;
  data?: Record<string, unknown>;
  /** When true, only send to users with profiles.daily_push_enabled = true */
  respectDailyToggle?: boolean;
  /** iOS-Mitteilungsart mit Knöpfen (MitteilungsKnoepfe.swift), z. B. LZ_ANFRAGE */
  iosCategory?: string;
}

async function sendOneSignalPush(payload: PushPayload): Promise<unknown> {
  if (!payload.userIds.length) {
    console.log("No recipients, skipping push");
    return { skipped: true };
  }

  let recipientIds = payload.userIds;

  // For daily/optional pushes, filter out users who disabled them
  if (payload.respectDailyToggle) {
    const { data: profs } = await supabase
      .from("profiles")
      .select("id, daily_push_enabled")
      .in("id", recipientIds);
    const allowed = new Set(
      (profs ?? []).filter((p) => p.daily_push_enabled !== false).map((p) => p.id),
    );
    recipientIds = recipientIds.filter((id) => allowed.has(id));
    if (!recipientIds.length) {
      console.log("All recipients have daily push disabled, skipping");
      return { skipped: true, reason: "daily_push_disabled" };
    }
  }

  // Look up player_ids for the given user_ids
  const { data: tokens, error } = await supabase
    .from("push_tokens")
    .select("player_id")
    .in("user_id", recipientIds);

  if (error) {
    console.error("Error fetching push tokens:", error);
    throw error;
  }

  const playerIds = (tokens ?? []).map((t) => t.player_id).filter(Boolean);

  if (!playerIds.length) {
    console.log("No registered devices for users:", payload.userIds);
    return { skipped: true, reason: "no_devices" };
  }

  const body = {
    app_id: ONESIGNAL_APP_ID,
    include_player_ids: playerIds,
    headings: { en: payload.title, de: payload.title },
    contents: { en: payload.message, de: payload.message },
    data: payload.data ?? {},
    ...(payload.iosCategory ? { ios_category: payload.iosCategory } : {}),
    android_channel_id: undefined,
    priority: 10,
  };

  const res = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: {
      Authorization: `Key ${ONESIGNAL_REST_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  console.log("OneSignal response:", res.status, text);

  if (!res.ok) {
    throw new Error(`OneSignal error ${res.status}: ${text}`);
  }
  return JSON.parse(text);
}

function toGermanSubject(subject: unknown): string {
  const key = String(subject ?? "").trim().toLowerCase();
  const map: Record<string, string> = {
    math: "Mathematik",
    german: "Deutsch",
    english: "Englisch",
    science: "Sachkunde",
    geography: "Geographie",
    history: "Geschichte",
    physics: "Physik",
    biology: "Biologie",
    chemistry: "Chemie",
    latin: "Latein",
    french: "Französisch",
  };
  return map[key] || (subject ? String(subject) : "");
}

/** Nur Konten mit angemeldetem Gerät – für alle anderen gibt es nichts zu senden. */
async function mitGeraet(ids: string[]): Promise<string[]> {
  const tokens = await jeStueck<{ user_id: string }>(ids, (teil) =>
    supabase.from("push_tokens").select("user_id").in("user_id", teil));
  return [...new Set(tokens.map((t) => t.user_id))];
}

async function getChildName(childId: string): Promise<string> {
  const { data } = await supabase
    .from("profiles")
    .select("name")
    .eq("id", childId)
    .maybeSingle();
  return data?.name?.trim() || "Dein Kind";
}

/**
 * Knöpfe an der Mitteilung (29.10.2026): eigener Schlüssel je Elternteil und
 * Mitteilung, eingelöst von der Funktion mitteilung-antwort. Ohne Schlüssel
 * (Fehler) geht die Mitteilung trotzdem raus, nur ohne Knöpfe.
 */
async function knopfDaten(
  parentId: string,
  childId: string,
  art: "anfrage" | "eltern_fragen",
  requestId: string | null,
  stunden: number,
): Promise<Record<string, string> | null> {
  const schluessel = neuerSchluessel();
  const { error } = await supabase.from("mitteilung_schluessel").insert({
    schluessel_hash: await sha256hex(schluessel),
    parent_id: parentId,
    child_id: childId,
    art,
    request_id: requestId,
    gueltig_bis: new Date(Date.now() + stunden * 3_600_000).toISOString(),
  });
  if (error) {
    console.error("mitteilung_schluessel:", error);
    return null;
  }
  // Alte Schlüssel nebenbei aufräumen
  await supabase.from("mitteilung_schluessel").delete()
    .lt("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString());
  return { schluessel, antwort_url: `${SUPABASE_URL}/functions/v1/mitteilung-antwort` };
}

/** Alle mit dem Kind verknüpften Eltern. */
async function elternVon(childId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("parent_child_relationships").select("parent_id").eq("child_id", childId);
  if (error) throw error;
  return [...new Set((data ?? []).map((e) => e.parent_id as string))];
}

/** Bildschirmzeit-Anfrage per E-Mail, wenn kein Gerät des Elternteils erreichbar ist. */
async function anfragePerMail(body: Record<string, unknown>, parentId: string) {
  const { data: heute } = await supabase
    .from("screen_time_requests")
    .select("id, request_message, aufgabe")
    .eq("child_id", body.child_id as string)
    .gte("created_at", `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  if ((heute ?? []).length > 5) return { mail: false, reason: "hoechstens_5_am_tag" };
  const anfrage = (heute ?? []).find((a) => a.id === body.request_id);
  return mailSenden(parentId, anfrageMail({
    kindName: nameFuerMail(await getChildName(body.child_id as string)),
    minuten: Number(body.requested_minutes) || 0,
    mitNachricht: Boolean(anfrage?.request_message),
    aufgabe: anfrage?.aufgabe ?? null,
    anfrageId: String(body.request_id),
  }));
}

async function mailSenden(userId: string, { betreff, html }: { betreff: string; html: string }) {
  const { data: konto } = await supabase.auth.admin.getUserById(userId);
  const adresse = konto?.user?.email;
  if (!adresse) return { mail: false, reason: "keine_adresse" };
  const res = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: { Authorization: `Key ${ONESIGNAL_REST_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      app_id: ONESIGNAL_APP_ID,
      target_channel: "email",
      include_email_tokens: [adresse],
      email_subject: betreff,
      email_body: html,
      email_from_name: "LernZeit",
      email_from_address: "hallo@post.lernzeit.app",
      email_reply_to_address: "info@lernzeit.app",
    }),
  });
  // Antwort nur verwerfen: Sie kann die Adresse enthalten und gehört nicht ins Protokoll
  await res.body?.cancel();
  console.log(`📧 Mail an Elternteil ${userId}: ${res.status}`);
  return { mail: res.ok };
}

async function handleEvent(event: string, body: Record<string, unknown>) {
  switch (event) {
    case "screen_time_request_new": {
      const childName = await getChildName(body.child_id as string);
      const minutes = body.requested_minutes;
      const variants = [
        { title: "📱 Neue Bildschirmzeit-Anfrage", message: `${childName} möchte ${minutes} Minuten Bildschirmzeit.` },
        { title: "🙋 Anfrage von deinem Kind", message: `${childName} fragt nach ${minutes} Minuten Bildschirmzeit – magst du antworten?` },
        { title: "⏳ Wartet auf dich", message: `${childName} hat ${minutes} Minuten Bildschirmzeit angefragt.` },
        { title: `📲 ${childName} fragt nach`, message: `${childName} hätte gern ${minutes} Minuten. Du entscheidest!` },
        { title: "✋ Bitte um Freigabe", message: `${childName} möchte ${minutes} Minuten Bildschirmzeit nutzen.` },
      ];
      const { data: anfrage } = await supabase.from("screen_time_requests").select("aufgabe").eq("id", body.request_id as string).maybeSingle();
      const v = anfrage?.aufgabe
        ? erledigtText(childName, anfrage.aufgabe, Number(minutes) || 0)
        : pickVariant(variants, `${body.request_id}`);
      // Eine Anfrage je Kind (30.12.2026): Alle verknüpften Eltern erfahren davon, wer zuerst antwortet, entscheidet.
      const ergebnisse = [];
      for (const elternteil of await elternVon(body.child_id as string)) {
        const knopf = await knopfDaten(elternteil, body.child_id as string, "anfrage", body.request_id as string, 24);
        const mitteilung = await sendOneSignalPush({
          userIds: [elternteil],
          title: v.title,
          message: v.message,
          data: { type: "screen_time_request_new", request_id: body.request_id, ...(knopf ?? {}) },
          iosCategory: knopf ? "LZ_ANFRAGE" : undefined,
        }).catch((e) => ({ error: String(e) }));
        ergebnisse.push(mitteilungAngekommen(mitteilung)
          ? mitteilung
          : { mitteilung, ...(await anfragePerMail(body, elternteil).catch((e) => ({ mail: false, reason: String(e) }))) });
      }
      return ergebnisse;
    }
    case "anfragen_erinnern": {
      // Alle 15 Minuten (Cron anfragen-erinnern): Anfragen, die seit 45 Minuten offen sind, genau einmal. Die Datenbank wählt
      // aus und vermerkt vor dem Senden – lieber eine Erinnerung zu wenig als zwei. Keine E-Mail: Die kam schon beim Eingang.
      const { data: faellig, error } = await supabase.rpc("anfragen_erinnern");
      if (error) throw error;
      let erreicht = 0;
      for (const a of (faellig ?? []) as Array<{ request_id: string; child_id: string; minuten: number; eltern: string[] }>) {
        const text = erinnerungsText(await getChildName(a.child_id), a.minuten);
        for (const elternteil of a.eltern) {
          const knopf = await knopfDaten(elternteil, a.child_id, "anfrage", a.request_id, 24);
          const mitteilung = await sendOneSignalPush({
            userIds: [elternteil],
            ...text,
            data: { type: "screen_time_request_new", request_id: a.request_id, erinnerung: true, ...(knopf ?? {}) },
            iosCategory: knopf ? "LZ_ANFRAGE" : undefined,
          }).catch((e) => console.error("anfragen_erinnern:", String(e)));
          if (mitteilungAngekommen(mitteilung)) erreicht++;
        }
      }
      return { anfragen: (faellig ?? []).length, erreicht };
    }
    case "elternteil_neu": {
      // Ein weiteres Elternteil hat das Kind verknüpft (Trigger parent_child_relationships_elternteil_neu, 30.12.2026).
      // Die bisherigen Eltern erfahren es: Mit einer zweiten E-Mail-Adresse könnte ein Kind sich selbst genehmigen.
      const childId = body.child_id as string;
      const neu = body.parent_id as string;
      const childName = await getChildName(childId);
      const { data: profil } = await supabase.from("profiles").select("name").eq("id", neu).maybeSingle();
      const neuName = nameFuerMail(profil?.name, "");
      const ergebnisse = [];
      for (const elternteil of (await elternVon(childId)).filter((id) => id !== neu)) {
        const mitteilung = await sendOneSignalPush({
          userIds: [elternteil],
          title: `👥 Neues Elternteil bei ${childName}`,
          message: `${neuName ? `„${neuName}“` : "Ein weiteres Konto"} kann jetzt Handyzeit genehmigen und Regeln ändern. Kennst du das Konto nicht? Kinder → ${childName} → Konto, oder schreib an info@lernzeit.app.`,
          data: { type: "elternteil_neu", child_id: childId },
        }).catch((e) => ({ error: String(e) }));
        ergebnisse.push(mitteilungAngekommen(mitteilung) ? mitteilung : {
          mitteilung,
          ...(await mailSenden(elternteil, elternteilNeuMail({ kindName: nameFuerMail(childName), neuName }))
            .catch((e) => ({ mail: false, reason: String(e) }))),
        });
      }
      return ergebnisse;
    }
    case "geraet_freigabe_neu": {
      // Kinder-Handy möchte an der Handysperre etwas ändern (ParentGate.tsx).
      // Geht an alle verknüpften Eltern; erlaubt wird auf „Heute“.
      const childId = body.child_id as string;
      const childName = await getChildName(childId);
      const { data: eltern } = await supabase
        .from("parent_child_relationships")
        .select("parent_id")
        .eq("child_id", childId);
      const was: Record<string, string> = {
        ausnahmen: "Apps auszuwählen, die immer offen bleiben",
        aufheben: "die Handysperre aufzuheben",
        zaehlen: "die Handysperre einzurichten",
      };
      return sendOneSignalPush({
        userIds: (eltern ?? []).map((e) => e.parent_id as string),
        title: `🔓 ${childName}s Handy fragt`,
        message: `Erlaubst du, ${was[body.zweck as string] ?? "die Handysperre zu ändern"}? Tippe auf „Heute“.`,
        data: { type: "geraet_freigabe_neu", freigabe_id: body.freigabe_id },
      });
    }
    case "eltern_fragen": {
      // „Eltern fragen“ auf dem Sperrbildschirm (shield_attempts, Trigger
      // shield_attempts_eltern_fragen, 20.10.2026). Geht an alle verknüpften Eltern.
      const childId = body.child_id as string;
      const childName = await getChildName(childId);
      const { data: eltern } = await supabase
        .from("parent_child_relationships")
        .select("parent_id")
        .eq("child_id", childId);
      const zuletzt = body.zuletzt ? new Date(String(body.zuletzt)) : null;
      const uhr = zuletzt && !Number.isNaN(zuletzt.getTime())
        ? zuletzt.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" })
        : null;
      // Je Elternteil eine eigene Mitteilung: Jeder bekommt seinen Schlüssel
      // für die Knöpfe „15 Min.“/„30 Min.“.
      const ergebnisse = [];
      for (const { parent_id } of eltern ?? []) {
        const knopf = await knopfDaten(parent_id as string, childId, "eltern_fragen", null, 12);
        ergebnisse.push(await sendOneSignalPush({
          userIds: [parent_id as string],
          title: `📱 ${childName} möchte mehr Handyzeit`,
          message: `${uhr ? `Um ${uhr} Uhr auf dem Sperrbildschirm. ` : ""}Extra-Zeit gibst du unter Kinder → Regeln → Handysperre.`,
          data: { type: "eltern_fragen", child_id: childId, ...(knopf ?? {}) },
          iosCategory: knopf ? "LZ_ELTERN_FRAGEN" : undefined,
        }).catch((e) => ({ error: String(e) })));
      }
      return ergebnisse;
    }
    case "handysperre_aus": {
      // Kinder-Handy meldet: LernZeit-Sperre nicht mehr eingerichtet
      // (Trigger child_settings_handysperre_aus, 24.10.2026).
      const childId = body.child_id as string;
      const childName = await getChildName(childId);
      const { data: eltern } = await supabase
        .from("parent_child_relationships")
        .select("parent_id")
        .eq("child_id", childId);
      return sendOneSignalPush({
        userIds: (eltern ?? []).map((e) => e.parent_id as string),
        title: `⚠️ Handysperre bei ${childName} ist aus`,
        message: `Freigaben wirken erst wieder, wenn du sie auf ${childName}s iPhone einrichtest: LernZeit → Einstellungen → Bildschirmzeit → „Handy sperren“.`,
        data: { type: "handysperre_aus", child_id: childId },
      });
    }
    case "notfall_genutzt": {
      // Elterncode auf dem Kinder-Handy genutzt (Tabelle
      // notfall_entsperrungen, 17.10.2026). Geht an alle verknüpften Eltern.
      const childId = body.child_id as string;
      const childName = await getChildName(childId);
      const { data: eltern } = await supabase
        .from("parent_child_relationships")
        .select("parent_id")
        .eq("child_id", childId);
      const minuten = body.minuten as number | null;
      const was: Record<string, string> = {
        pause: minuten ? `${childName}s Handy ist ${minuten} Minuten offen.` : `${childName}s Handy ist offen.`,
        ausnahmen: `Auf ${childName}s Handy wurde „Immer erlaubt“ geändert.`,
        aufheben: `Auf ${childName}s Handy wurde die Handysperre aufgehoben.`,
        zaehlen: `Auf ${childName}s Handy wurde die Handysperre geändert.`,
      };
      return sendOneSignalPush({
        userIds: (eltern ?? []).map((e) => e.parent_id as string),
        title: "🔑 Elterncode genutzt",
        message: was[body.zweck as string] ?? `Auf ${childName}s Handy wurde der Elterncode eingegeben.`,
        data: { type: "notfall_genutzt", eintrag_id: body.eintrag_id },
      });
    }
    case "extrazeit": {
      // Extra-Zeit vom Elternteil (handyzeit_extra). Das Kind öffnet LernZeit,
      // dann übernimmt das Handy die Minuten.
      const minuten = Number(body.minuten) || 0;
      return sendOneSignalPush({
        userIds: [body.child_id as string],
        title: "🎁 Mehr Handyzeit",
        message: minuten >= 1440
          ? "Heute ohne Limit! Öffne kurz LernZeit, dann gilt es."
          : `Du hast heute ${minuten} Minuten extra. Öffne kurz LernZeit, dann gilt es.`,
        data: { type: "extrazeit", eintrag_id: body.eintrag_id },
      });
    }
    case "screen_time_approved": {
      const minutes = body.requested_minutes;
      const variants = [
        { title: "🎉 Bildschirmzeit genehmigt!", message: `Deine Eltern haben ${minutes} Minuten freigegeben!` },
        { title: "✅ Freigegeben!", message: `Yes! ${minutes} Minuten Bildschirmzeit warten auf dich.` },
        { title: "🥳 Genehmigt!", message: `Deine Anfrage wurde bestätigt: ${minutes} Minuten freigeschaltet.` },
        { title: "🚀 Los geht's!", message: `Du hast ${minutes} Minuten Bildschirmzeit bekommen. Viel Spaß!` },
        { title: "💚 Daumen hoch!", message: `Deine Eltern sagen Ja – ${minutes} Minuten gehören dir.` },
      ];
      const v = pickVariant(variants, `${body.request_id}`);
      return sendOneSignalPush({
        userIds: [body.child_id as string],
        title: v.title,
        message: v.message,
        data: { type: "screen_time_approved", request_id: body.request_id },
      });
    }
    case "screen_time_denied": {
      const fallback = [
        { title: "Bildschirmzeit abgelehnt", message: "Deine Anfrage wurde leider abgelehnt." },
        { title: "Heute leider nicht", message: "Deine Eltern haben die Anfrage diesmal abgelehnt." },
        { title: "Anfrage nicht freigegeben", message: "Deine Bildschirmzeit-Anfrage wurde abgelehnt." },
      ];
      const v = pickVariant(fallback, `${body.request_id}`);
      const parentMsg = (body.parent_response as string)?.trim();
      return sendOneSignalPush({
        userIds: [body.child_id as string],
        title: v.title,
        message: parentMsg || v.message,
        data: { type: "screen_time_denied", request_id: body.request_id },
      });
    }
    case "learning_plan_created": {
      const subject = toGermanSubject(body.subject) || "deinem Fach";
      const topic = (body.topic as string) || "";
      const suffix = topic ? `${subject} (${topic})` : subject;
      const variants = [
        { title: "📚 Neuer Lernplan für dich!", message: `Deine Eltern haben einen Lernplan für ${suffix} erstellt.` },
        { title: "🎯 Lernplan ist da!", message: `Frischer Lernplan für ${suffix} – schau gleich rein!` },
        { title: "🗺️ Dein Weg zum Ziel", message: `Ein neuer Lernplan für ${suffix} wartet auf dich.` },
        { title: `✨ Bereit für ${suffix}?`, message: `Deine Eltern haben einen Plan für ${suffix} vorbereitet.` },
        { title: "🚀 Neuer Plan freigeschaltet", message: `Lernplan ${suffix} ist bereit – leg los!` },
      ];
      const v = pickVariant(variants, `${body.plan_id}`);
      return sendOneSignalPush({
        userIds: [body.child_id as string],
        title: v.title,
        message: v.message,
        data: {
          type: "learning_plan_created",
          plan_id: body.plan_id,
          subject: body.subject,
        },
      });
    }
    case "subject_priority_set": {
      const subject = toGermanSubject(body.subject) || "ein Fach";
      const variants = [
        { title: "⭐ Neues Schwerpunkt-Fach", message: `Deine Eltern haben ${subject} als Schwerpunkt-Fach festgelegt.` },
        { title: `🎯 Fokus auf ${subject}`, message: `${subject} ist jetzt dein neues Schwerpunkt-Fach.` },
        { title: `📌 ${subject} im Fokus`, message: `Deine Eltern setzen den Schwerpunkt auf ${subject}.` },
        { title: "🌟 Neuer Schwerpunkt", message: `Ab jetzt steht ${subject} besonders im Mittelpunkt.` },
      ];
      const v = pickVariant(variants, `${body.child_id}-${body.subject}`);
      return sendOneSignalPush({
        userIds: [body.child_id as string],
        title: v.title,
        message: v.message,
        data: {
          type: "subject_priority_set",
          subject: body.subject,
        },
      });
    }
    case "hourly_dispatch": {
      // Cron runs hourly. Each user picks their own preferred hour
      // (Europe/Berlin local time) for the daily summary / reminder.
      const berlinHour = getBerlinHour();
      //
      // sendReferralAnnouncements laeuft hier bewusst NICHT mit. Es ist eine
      // einmalige, nicht zuruecknehmbare Werbe-Nachricht an jeden Elternteil,
      // und der stuendliche Auftrag hat sie wegen eines Schluesselfehlers noch
      // nie ausgeloest. Sie soll bewusst ausgeloest werden statt beim Beheben
      // dieses Fehlers nebenbei rauszugehen — dafuer gibt es unveraendert das
      // Ereignis "referral_announce".
      const [parents, children, linkReminders] = await Promise.all([
        sendDailyParentSummaries(berlinHour),
        sendChildLearningReminders(berlinHour),
        // Scheitert nur diese Erinnerung, laufen die beiden anderen trotzdem zu Ende
        sendParentLinkReminders().catch((e) => ({ error: String(e) })),
      ]);
      return { berlinHour, parents, children, linkReminders };
    }
    case "parent_link_reminder": {
      return sendParentLinkReminders();
    }
    case "parent_daily_summary": {
      // Manual trigger: send to all parents whose preferred hour matches now (or all if forced)
      return sendDailyParentSummaries(getBerlinHour(), true);
    }
    case "child_learning_reminder": {
      return sendChildLearningReminders(getBerlinHour(), true);
    }
    case "referral_announce": {
      // Manual/admin trigger: broadcast referral program announcement to parents
      // who have not yet received it. Pass { force: true } to ignore the flag.
      return sendReferralAnnouncements(getBerlinHour(), true, Boolean(body.force));
    }
    case "streak_pruefen": {
      // Vom Trigger game_session_streak_pruefen (erste Runde des Tages):
      // Meilenstein erreicht? Dann einmal je Kette senden.
      const childId = body.child_id as string;
      if (!childId) return { skipped: true, reason: "missing_child" };
      const info = await computeStreakInfo(childId);
      if (info.inactiveDays !== 0 || !STREAK_MEILENSTEINE.includes(info.streak)) {
        return { skipped: true, streak: info.streak };
      }
      // Dieselbe Zahl kann frühestens nach `streak` Tagen wieder erreicht werden.
      const seit = new Date(Date.now() - (info.streak - 0.5) * 86400000).toISOString();
      const { data: schon } = await supabase
        .from("streak_meilensteine")
        .select("id")
        .eq("child_id", childId)
        .eq("streak", info.streak)
        .gte("gesendet_am", seit)
        .limit(1);
      if (schon && schon.length > 0) return { skipped: true, reason: "schon_gesendet" };
      const { error } = await supabase.from("streak_meilensteine").insert({ child_id: childId, streak: info.streak });
      if (error) return { skipped: true, reason: "merken_fehlgeschlagen" };
      return handleEvent("streak_milestone", { child_id: childId, streak: info.streak });
    }
    case "streak_milestone": {
      const streak = Number(body.streak) || 0;
      const childId = body.child_id as string;
      if (!childId || !streak) {
        return { skipped: true, reason: "missing_streak_or_child" };
      }
      const { data: kindProfil } = await supabase
        .from("profiles")
        .select("app_stand, klecksi, grade")
        .eq("id", childId)
        .maybeSingle();
      const stil = lerntageStil(kindProfil);
      const titles: Record<number, string> = {
        3: "🌱 3 Tage in Folge!",
        7: "🌼 Eine Woche: Deine Pflanze blüht!",
        14: "🌳 2 Wochen: ein Bäumchen!",
        30: "🍎 30 Tage: ein ganzer Baum!",
        60: "🚀 60 Tage Lern-Power!",
        100: "💎 100 Tage – Legende!",
        200: "👑 200 Tage – Wahnsinn!",
        300: "🌈 300 Tage – Unfassbar!",
        365: "🎊 1 Jahr Streak – Champion!",
      };
      const messages: Record<number, string> = {
        3: "Du hast 3 Tage in Folge gelernt. Aus dem Keimling wird eine kleine Pflanze!",
        7: "Eine ganze Woche jeden Tag gelernt. Deine Lernpflanze blüht!",
        14: "14 Tage am Stück. Aus deiner Pflanze ist ein Bäumchen geworden!",
        30: "30 Tage durchgehalten. Deine Lernpflanze ist ein Baum mit Äpfeln!",
        60: "60 Tage in Folge – deine Ausdauer ist beeindruckend!",
        100: "100 Tage Streak! Das schaffen nur die Allerbesten.",
        200: "200 Tage – du bist unaufhaltsam!",
        300: "300 Tage am Stück lernen. Wow, einfach nur wow!",
        365: "Ein ganzes Jahr jeden Tag gelernt! Du bist ein absoluter Champion! 🏅",
      };
      if (stil !== "pflanze") Object.assign(titles, MEILENSTEIN_TITEL);
      if (stil !== "pflanze") Object.assign(messages, stil === "klecksi" ? MEILENSTEIN_KLECKSI : MEILENSTEIN_SACHLICH);
      return sendOneSignalPush({
        userIds: [childId],
        title: titles[streak] || `${stil === "pflanze" ? "🌳" : "✨"} ${streak} Tage in Folge!`,
        message: messages[streak] || `Du lernst seit ${streak} Tagen in Folge. Mach weiter so!`,
        data: { type: "streak_milestone", streak },
      });
    }
    default:
      throw new Error(`Unknown event: ${event}`);
  }
}

function getBerlinHour(): number {
  // Returns the current hour (0-23) in Europe/Berlin, respecting DST.
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    hour12: false,
  });
  return parseInt(fmt.format(new Date()), 10);
}

async function sendDailyParentSummaries(berlinHour: number, force = false) {
  const today = new Date().toISOString().slice(0, 10);

  // Eltern mit passender Uhrzeit und Gerät
  const eltern = await alleZeilen<{ id: string }>((von, bis) => {
    let query = supabase.from("profiles").select("id").eq("role", "parent");
    if (!force) query = query.eq("daily_summary_hour", berlinHour);
    return query.order("id").range(von, bis);
  });
  const elternIds = await mitGeraet(eltern.map((p) => p.id));
  if (!elternIds.length) return { skipped: true, reason: "no_parents_at_this_hour", berlinHour };

  const relations = await jeStueck<{ parent_id: string; child_id: string }>(elternIds, (teil) =>
    supabase.from("parent_child_relationships").select("parent_id, child_id").in("parent_id", teil));

  const results = await inGruppen(relations, 5, async (rel) => {
    // Gespielte Runden stehen seit 08/2025 in game_sessions. learning_sessions
    // bleibt fuer die Altdaten in der Abfrage, wird aber nicht mehr beschrieben.
    const [legacyRes, gameRes] = await Promise.all([
      supabase
        .from("learning_sessions")
        .select("correct_answers, total_questions, time_earned")
        .eq("user_id", rel.child_id)
        .gte("session_date", `${today}T00:00:00.000Z`)
        .lte("session_date", `${today}T23:59:59.999Z`),
      supabase
        .from("game_sessions")
        .select("correct_answers, total_questions, time_earned")
        .eq("user_id", rel.child_id)
        .gte("session_date", `${today}T00:00:00.000Z`)
        .lte("session_date", `${today}T23:59:59.999Z`),
    ]);
    const sessions = [...(legacyRes.data ?? []), ...(gameRes.data ?? [])];

    const totalQuestions = sessions.reduce(
      (sum, s) => sum + (s.total_questions || 0),
      0,
    );
    const correctAnswers = sessions.reduce(
      (sum, s) => sum + (s.correct_answers || 0),
      0,
    );
    // time_earned steht in Sekunden — die Meldung nennt Minuten.
    const earnedSeconds = sessions.reduce(
      (sum, s) => sum + (s.time_earned || 0),
      0,
    );
    const timeEarned = Math.round(earnedSeconds / 60);

    if (totalQuestions === 0) return null;

    const childName = await getChildName(rel.child_id);
    const accuracy = Math.round((correctAnswers / totalQuestions) * 100);

    const summaryVariants = [
      { title: `📊 Tagesbericht: ${childName}`, message: `${totalQuestions} Aufgaben gelöst (${accuracy}% richtig), ${timeEarned} Min. verdient.` },
      { title: `🌟 ${childName} hat heute gelernt`, message: `${totalQuestions} Aufgaben, ${accuracy}% richtig – ${timeEarned} Min. Bildschirmzeit verdient.` },
      { title: `📚 Lernbilanz von ${childName}`, message: `Heute: ${totalQuestions} Aufgaben (${accuracy}% Trefferquote) und ${timeEarned} Min. erspielt.` },
      { title: `🎯 ${childName} war fleißig`, message: `${totalQuestions} Aufgaben geschafft, ${accuracy}% richtig. Belohnung: ${timeEarned} Min.` },
      { title: `🏅 Tagesergebnis: ${childName}`, message: `${correctAnswers}/${totalQuestions} richtig (${accuracy}%) – ${timeEarned} Min. verdient.` },
    ];
    const v = pickVariant(summaryVariants, `${rel.child_id}-${today}`);

    return sendOneSignalPush({
      userIds: [rel.parent_id],
      title: v.title,
      message: v.message,
      data: { type: "parent_daily_summary", child_id: rel.child_id },
      respectDailyToggle: true,
    }).catch((e) => ({ error: String(e) }));
  });
  return { sent: results.filter(Boolean).length };
}

// Deterministic hash to pick a consistent message per child per day
function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h << 5) - h + seed.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

// Pick a variant deterministically based on a seed string, or randomly if seed missing.
function pickVariant<T>(variants: T[], seed?: string): T {
  if (!variants.length) throw new Error("no variants");
  const idx = seed ? hashSeed(seed) % variants.length : Math.floor(Math.random() * variants.length);
  return variants[idx];
}

const GENERAL_REMINDERS = [
  { title: "🎯 Zeit zum Lernen!", message: "Heute wartet neues Wissen auf dich. Los geht's!" },
  { title: "🧠 Dein Gehirn freut sich!", message: "Nur ein paar Minuten Lernen machen einen großen Unterschied." },
  { title: "🏆 Neue Herausforderung!", message: "Jede Aufgabe bringt dich ein Stückchen weiter. Probier's aus!" },
  { title: "✨ Wissen ist Power!", message: "Deine heutige Belohnung: Bildschirmzeit fürs Lernen!" },
  { title: "🚀 Bereit für heute?", message: "Du schaffst das! Starte jetzt deine Lernsitzung." },
  { title: "🎮 Spielen & Lernen!", message: "Lernen fühlt sich an wie ein Spiel – und du sammelst sogar Bildschirmzeit!" },
  { title: "💡 Kleiner Schritt, große Wirkung!", message: "5 Minuten Lernen heute = stolzes Gefühl morgen." },
  { title: "🌟 Du bist dran!", message: "Zeig dir selbst, was du alles kannst. Jetzt lernen!" },
];

const STREAK_REMINDERS = [
  { title: (s: number) => `🌱 Deine Pflanze wartet`, message: (s: number) => `${s} Tage hat sie schon. Lern heute, dann wächst sie weiter!` },
  { title: (s: number) => `🏅 Fast geschafft!`, message: (s: number) => `${s} Tage am Stück – du bist unaufhaltsam! Mach weiter!` },
  { title: (s: number) => `💪 Streak-Power!`, message: (s: number) => `Du bist im Flow! ${s} Tage. Heute wird's ${s + 1}!` },
  { title: (s: number) => `🦸 Lern-Held!`, message: (s: number) => `Mit ${s} Tagen Streak bist du ein echter Champion. Weiter so!` },
  { title: (s: number) => `💧 Nicht aufhören!`, message: (s: number) => `${s} Tage in Folge. Gib deiner Pflanze heute Wasser!` },
  { title: (s: number) => `🎯 Rekordjagd!`, message: (s: number) => `Du jagst deinen eigenen Rekord: ${s} Tage. Heute macht's ${s + 1}!` },
];

const STREAK_START_REMINDERS = [
  { title: "🌱 Der Samen keimt!", message: "Tag 1 ist geschafft. Heute wird's Tag 2 – dann wächst ein Keimling!" },
  { title: "🌱 Keimt gerade!", message: "Dein Streak ist klein aber oho! Bewässere ihn mit Lernen." },
  { title: "🚀 Start durch!", message: "Gestern war der erste Schritt. Heute der zweite. Leg los!" },
  { title: "✨ Aufbau-Modus!", message: "Tag 1 war super. Tag 2 wird noch besser. Starte jetzt!" },
  { title: "💪 Momentum!", message: "Du hast angefangen – jetzt nicht stoppen! Heute = Streak Tag 2!" },
  { title: "🎯 Weiter geht's!", message: "Ein Tag allein ist gut, zwei sind besser. Los geht's!" },
];

const STREAK_MEILENSTEINE = [3, 7, 14, 30, 60, 100, 200, 300, 365];

// ── Lerntage-Wörter je App-Stand (17.10.2026) ───────────────────────────────
// Alte App-Versionen zeigen die Lernpflanze, ab Stand 20261013 (profiles.
// app_stand, gemeldet von src/lib/appStand.ts) Klecksi; Kinder ohne Klecksi
// (profiles.klecksi, null = bis Klasse 6 an, wie src/lib/klecksiModus.ts)
// bekommen sachliche Sätze mit Tropfen. Klecksi leidet nie: blass, trocknet.
type LerntageStil = "pflanze" | "klecksi" | "sachlich";
const KLECKSI_LERNTAGE_AB = 20261013;

function lerntageStil(
  p: { app_stand?: number | null; klecksi?: string | null; grade?: number | null } | null,
): LerntageStil {
  if (!p?.app_stand || p.app_stand < KLECKSI_LERNTAGE_AB) return "pflanze";
  const an = p.klecksi === "an" ? true : p.klecksi === "aus" ? false : (p.grade ?? 1) < 7;
  return an ? "klecksi" : "sachlich";
}

const MEILENSTEIN_TITEL: Record<number, string> = {
  3: "✨ 3 Tage in Folge!",
  7: "✨ Eine Woche!",
  14: "🌟 2 Wochen!",
  30: "🏆 30 Tage!",
};
const MEILENSTEIN_KLECKSI: Record<number, string> = {
  3: "Drei Tage hintereinander gelernt. Klecksi ist gewachsen!",
  7: "7 Tage am Stück. Klecksi ist jetzt ein großer Klecks!",
  14: "14 Tage in Folge. Klecksi glänzt!",
  30: "30 Tage durchgehalten. Klecksi strahlt – du bist großartig!",
};
const MEILENSTEIN_SACHLICH: Record<number, string> = {
  3: "Drei Tage hintereinander gelernt. Dein Tropfen ist gewachsen!",
  7: "7 Tage am Stück gelernt. Dein Tropfen wird größer!",
  14: "14 Tage in Folge. Dein Tropfen glänzt!",
  30: "30 Tage durchgehalten. Dein Tropfen strahlt!",
};

const LERNTAGE_PAUSE: Record<Exclude<LerntageStil, "pflanze">, { blass: [string, string]; trocknet: [string, string] }> = {
  klecksi: {
    blass: ["💧 Klecksi wird blass", "Eine Runde heute, dann leuchtet er wieder."],
    trocknet: ["💧 Klecksi trocknet", "Heute noch eine Runde, dann bleiben deine Tage in Folge erhalten."],
  },
  sachlich: {
    blass: ["💧 Deine Lerntage warten", "Eine Runde heute, dann geht deine Reihe weiter."],
    trocknet: ["💧 Deine Lerntage", "Heute noch eine Runde, dann bleiben deine Tage in Folge erhalten."],
  },
};

// Gleiche Länge und Reihenfolge wie oben, damit dasselbe Kind am selben Tag
// dieselbe Variante bekommt. Ersetzt sind nur die Sätze mit der Pflanze.
const STREAK_REMINDERS_NACH_STIL: Record<LerntageStil, typeof STREAK_REMINDERS> = {
  pflanze: STREAK_REMINDERS,
  klecksi: [
    { title: (_s: number) => `✨ Klecksi wartet`, message: (s: number) => `${s} Tage in Folge. Eine Runde heute, dann wächst er weiter!` },
    ...STREAK_REMINDERS.slice(1, 4),
    { title: (_s: number) => `💧 Nicht aufhören!`, message: (s: number) => `${s} Tage in Folge. Halte Klecksi heute frisch!` },
    ...STREAK_REMINDERS.slice(5),
  ],
  sachlich: [
    { title: (_s: number) => `📚 Deine Reihe wartet`, message: (s: number) => `${s} Tage in Folge. Lern heute, dann werden es ${s + 1}!` },
    ...STREAK_REMINDERS.slice(1, 4),
    { title: (_s: number) => `💧 Nicht aufhören!`, message: (s: number) => `${s} Tage in Folge. Eine Runde heute hält die Reihe!` },
    ...STREAK_REMINDERS.slice(5),
  ],
};
const STREAK_START_NACH_STIL: Record<LerntageStil, typeof STREAK_START_REMINDERS> = {
  pflanze: STREAK_START_REMINDERS,
  klecksi: [
    { title: "✨ Tag 2 wartet!", message: "Gestern ging's los. Heute wird's Tag 2 – dann wächst Klecksi!" },
    { title: "✨ Klein, aber oho!", message: "Deine Reihe hat gerade angefangen. Eine Runde heute, und sie wächst." },
    ...STREAK_START_REMINDERS.slice(2),
  ],
  sachlich: [
    { title: "✨ Tag 2 wartet!", message: "Gestern ging's los. Heute wird's Tag 2!" },
    { title: "✨ Klein, aber oho!", message: "Deine Reihe hat gerade angefangen. Eine Runde heute, und sie wächst." },
    ...STREAK_START_REMINDERS.slice(2),
  ],
};

async function sendChildLearningReminders(berlinHour: number, force = false) {
  const today = new Date().toISOString().slice(0, 10);

  // Kinder mit passender Uhrzeit und Gerät. Einige gleichzeitig: Nacheinander dauerte es am 29.12.2026 schon 24 Sekunden,
  // und nach 150 Sekunden bricht Supabase die Funktion ab.
  type Kind = { id: string; app_stand: number | null; klecksi: string | null; grade: number | null };
  const alle = await alleZeilen<Kind>((von, bis) => {
    let query = supabase.from("profiles").select("id, app_stand, klecksi, grade").eq("role", "child");
    if (!force) query = query.eq("learning_reminder_hour", berlinHour);
    return query.order("id").range(von, bis);
  });
  const erreichbar = new Set(await mitGeraet(alle.map((k) => k.id)));

  const results = await inGruppen(alle.filter((k) => erreichbar.has(k.id)), 5, async (child) => {
    // Check both learning_sessions AND game_sessions for today
    const [lsRes, gsRes] = await Promise.all([
      supabase
        .from("learning_sessions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", child.id)
        .gte("session_date", `${today}T00:00:00.000Z`),
      supabase
        .from("game_sessions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", child.id)
        .gte("session_date", `${today}T00:00:00.000Z`),
    ]);

    if ((lsRes.count ?? 0) > 0 || (gsRes.count ?? 0) > 0) return null; // already learned/played today

    const streakInfo = await computeStreakInfo(child.id);
    const streak = streakInfo.streak;

    // Determine which streak push (if any) is appropriate today.
    // Plan-defined exact titles/texts for dim and frozen states.
    let title = "🎯 Zeit zum Lernen!";
    let message = "Du hast heute noch nicht gelernt. Sammel jetzt Bildschirmzeit!";
    let type = "child_learning_reminder";
    let isStreakPush = false;
    const stil = lerntageStil(child);
    if (streakInfo.inactiveDays === 1 && streak > 0) {
      [title, message] = stil === "pflanze"
        ? ["💧 Deine Lernpflanze hat Durst", "Löse heute ein paar Aufgaben, damit sie weiter wächst!"]
        : LERNTAGE_PAUSE[stil].blass;
      type = "streak_dim";
      isStreakPush = true;
    } else if (streakInfo.inactiveDays === 2 && streak > 0) {
      [title, message] = stil === "pflanze"
        ? ["🥀 Deine Lernpflanze welkt", "Gieß sie wieder: Spiel eine Runde in der App und rette sie!"]
        : LERNTAGE_PAUSE[stil].trocknet;
      type = "streak_frozen";
      isStreakPush = true;
    } else if (streak >= 2) {
      const seed = `${child.id}-${today}`;
      const varianten = STREAK_REMINDERS_NACH_STIL[stil];
      const idx = hashSeed(seed) % varianten.length;
      const variant = varianten[idx];
      title = variant.title(streak);
      message = variant.message(streak);
    } else if (streak === 1) {
      const seed = `${child.id}-${today}`;
      const varianten = STREAK_START_NACH_STIL[stil];
      const idx = hashSeed(seed) % varianten.length;
      const variant = varianten[idx];
      title = variant.title;
      message = variant.message;
    } else {
      const seed = `${child.id}-${today}`;
      const idx = hashSeed(seed) % GENERAL_REMINDERS.length;
      const variant = GENERAL_REMINDERS[idx];
      title = variant.title;
      message = variant.message;
    }

    // Hard dedupe: dim/frozen pushes are sent at most once per calendar day,
    // regardless of how often this function is invoked.
    if (isStreakPush && streakInfo.lastPushSentDate === today) return null;

    return sendOneSignalPush({
      userIds: [child.id],
      title,
      message,
      data: { type, streak, inactiveDays: streakInfo.inactiveDays },
      respectDailyToggle: true,
    }).then(async (result) => {
      if (isStreakPush) {
        // Only stamp the dedupe date + status; do NOT clobber streak_value or
        // last_activity_date that the client maintains as source of truth.
        await supabase.from("user_streak_states").upsert({
          user_id: child.id,
          streak_value: streak,
          status: type === "streak_dim" ? "dim" : "frozen",
          last_activity_date: streakInfo.lastActivityDate,
          last_push_sent_date: today,
        }, { onConflict: "user_id" });
      }
      return result;
    }).catch((e) => ({ error: String(e) }));
  });
  return { sent: results.filter(Boolean).length };
}

async function computeStreakInfo(userId: string): Promise<{ streak: number; inactiveDays: number; lastActivityDate: string | null; lastPushSentDate: string | null }> {
  // Gezählt wird in der Datenbank (lerntage_in_folge). Vorher: die letzten 200
  // Runden geladen, das reichte bei 20 Runden am Tag nur zehn Tage zurück.
  const [lerntage, state] = await Promise.all([
    supabase.rpc("lerntage_in_folge", { p_kind: userId }),
    supabase.from("user_streak_states").select("last_push_sent_date").eq("user_id", userId).maybeSingle(),
  ]);
  if (lerntage.error) console.error("lerntage_in_folge:", lerntage.error.message);
  const zeile = lerntage.data?.[0];
  return {
    streak: zeile?.streak ?? 0,
    inactiveDays: zeile?.inaktive_tage ?? 0,
    lastActivityDate: zeile?.letzter_tag ?? null,
    lastPushSentDate: state.data?.last_push_sent_date ?? null,
  };
}

const REFERRAL_VARIANTS = [
  {
    title: "🎁 Empfehlen & 1 Monat Premium gratis",
    message: "Lade Freunde zu Lernzeit ein. Pro aktivem Kind bekommst du einen Monat Premium geschenkt.",
  },
  {
    title: "🤝 Teile Lernzeit – sichere dir Premium",
    message: "Verschenke 14 Tage Premium an Freunde. Wenn sie aktiv werden, gibt's 1 Monat Premium für dich.",
  },
  {
    title: "💡 Neu: Empfehlungs-Programm",
    // Schliessendes Anfuehrungszeichen muss das typografische " sein. Ein
    // gerades " beendet hier den String und macht die ganze Datei unparsbar —
    // send-push liess sich deshalb nicht deployen.
    message: "Im Eltern-Dashboard findest du jetzt den Reiter „Verschenken“. Lade Freunde ein und spare Monate.",
  },
  {
    title: "🌟 Premium verschenken & verdienen",
    message: "Schenke Freunden 14 Tage Lernzeit Premium. Für jedes aktive Kind bekommst du Premium geschenkt.",
  },
];

async function sendReferralAnnouncements(berlinHour: number, ignoreHour = false, force = false) {
  // Send a one-time referral announcement to parents.
  // By default only fires for parents whose preferred daily_summary_hour matches now,
  // and only if they have never received it (referral_announce_sent_at IS NULL).
  let query = supabase
    .from("profiles")
    .select("id, daily_summary_hour, referral_announce_sent_at")
    .eq("role", "parent");
  if (!ignoreHour) query = query.eq("daily_summary_hour", berlinHour);
  if (!force) query = query.is("referral_announce_sent_at", null);
  const { data: parents, error } = await query;
  if (error) {
    console.error("referral announce: failed to load parents", error);
    return { error: "load_failed" };
  }
  if (!parents || parents.length === 0) {
    return { skipped: true, reason: "no_parents", berlinHour };
  }

  const results: unknown[] = [];
  for (const p of parents) {
    const v = pickVariant(REFERRAL_VARIANTS, p.id);
    const res = await sendOneSignalPush({
      userIds: [p.id],
      title: v.title,
      message: v.message,
      data: { type: "referral_announce", tab: "referral" },
      respectDailyToggle: true,
    }).catch((e) => ({ error: String(e) }));
    // Stamp regardless of skip/success so we don't retry endlessly.
    await supabase
      .from("profiles")
      .update({ referral_announce_sent_at: new Date().toISOString() })
      .eq("id", p.id);
    results.push(res);
  }
  return { sent: results.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Only the service role (DB triggers, cron, internal functions) may call this.
    const bearer = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!SUPABASE_SERVICE_ROLE_KEY || bearer !== SUPABASE_SERVICE_ROLE_KEY) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const event = body.event as string;

    if (!event) {
      return new Response(JSON.stringify({ error: "Missing event" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const result = await handleEvent(event, body);
    return new Response(JSON.stringify({ success: true, result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("send-push error:", error);
    return new Response(
      JSON.stringify({ error: "Push notification failed" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});

/**
 * Erinnert Eltern, deren Kind noch nicht verbunden ist. Wann welche Erinnerung kommt, steht mit Tests in
 * _shared/einladung-erinnerung.ts. Ohne angemeldetes Gerät passiert nichts, die Karte in der App übernimmt dann.
 */
async function sendParentLinkReminders() {
  const now = Date.now();
  const results: Record<string, number> = { stage1: 0, stage2: 0, stage3: 0, skipped: 0 };

  const [{ data: parents, error: elternFehler }, { data: codes, error: codeFehler }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, created_at")
      .eq("role", "parent")
      .gte("created_at", new Date(now - 14 * 86400_000).toISOString())
      .lte("created_at", new Date(now - 24 * 3600_000).toISOString()),
    supabase
      .from("invitation_codes")
      .select("parent_id, geteilt_am, expires_at")
      .eq("is_used", false)
      .not("geteilt_am", "is", null)
      .gt("expires_at", new Date(now).toISOString()),
  ]);
  if (elternFehler || codeFehler) throw elternFehler ?? codeFehler;

  const ids = [...new Set([...(parents ?? []).map((p) => p.id), ...(codes ?? []).map((c) => c.parent_id)])];
  if (!ids.length) return results;

  const [{ data: links, error: linkFehler }, { data: reminders, error: merkFehler }] = await Promise.all([
    supabase.from("parent_child_relationships").select("parent_id, created_at").in("parent_id", ids),
    supabase.from("parent_link_reminders").select("user_id, stage").in("user_id", ids),
  ]);
  // Unbekannt heißt nicht „noch nicht erinnert“: lieber eine Stunde später
  if (linkFehler || merkFehler) throw linkFehler ?? merkFehler;

  const linked = new Set((links ?? []).map((l) => l.parent_id));
  const sent = new Set((reminders ?? []).map((r) => `${r.user_id}:${r.stage}`));
  const geteilt = new Set((codes ?? []).map((c) => c.parent_id));

  const erinnern = async (id: string, stage: number, text: { title: string; message: string }) => {
    if (!(await mitGeraet([id])).length) { results.skipped++; return; }
    // Erst merken, dann senden: (user_id, stage) ist eindeutig, zwei Läufe zur selben Stunde schicken so nur eine
    const { error } = await supabase.from("parent_link_reminders").insert({ user_id: id, stage });
    if (error) { results.skipped++; return; }
    await sendOneSignalPush({ userIds: [id], ...text, data: { type: "parent_link_reminder", stage } })
      .then(() => { results[`stage${stage}`]++; })
      .catch((e) => console.error("parent_link_reminder:", String(e)));
  };

  const schonErinnert = new Set(ids.filter((id) => sent.has(`${id}:${EINLADUNG_STUFE}`)));
  for (const id of einladungErinnern(codes ?? [], links ?? [], schonErinnert, now, getBerlinHour())) {
    await erinnern(id, EINLADUNG_STUFE, EINLADUNG_TEXT);
  }

  for (const parent of parents ?? []) {
    if (linked.has(parent.id)) continue;
    const stage = stufeOhneKind(
      (now - new Date(parent.created_at as string).getTime()) / 3600_000,
      { stufe1: sent.has(`${parent.id}:1`), stufe2: sent.has(`${parent.id}:2`) },
      geteilt.has(parent.id) || schonErinnert.has(parent.id),
    );
    if (!stage) continue;
    await erinnern(parent.id, stage, {
      title: "Noch ein Schritt: Kind verbinden",
      message: "Dein Kind ist noch nicht verbunden. Schick den Einladungslink – dauert eine Minute.",
    });
  }

  return results;
}
