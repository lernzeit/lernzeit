// Eine Bildschirmzeit-Anfrage genehmigen oder ablehnen.
// Gemeinsam genutzt von `screen-time-request` (App) und `mitteilung-antwort`
// (Knöpfe an der Mitteilung, z. B. auf der Apple Watch, 29.10.2026).
// Der Aufrufer prüft vorher, wer antwortet. Antworten darf jedes Elternteil, das jetzt mit dem Kind verknüpft ist –
// bis 30.12.2026 zählte nur, an wen die Anfrage ging: Auch ein inzwischen getrenntes Elternteil konnte genehmigen.

// deno-lint-ignore no-explicit-any
type Sb = any;

export type AntwortErgebnis =
  // deno-lint-ignore no-explicit-any
  | { ok: true; request: any }
  | { ok: false; status: number; error: string };

function utcTag(referenz = new Date()): string {
  const start = new Date(referenz);
  start.setUTCHours(0, 0, 0, 0);
  return start.toISOString().split("T")[0];
}

export async function anfrageBeantworten(
  supabase: Sb,
  parentId: string,
  requestId: string,
  status: "approved" | "denied",
  antwort = "",
): Promise<AntwortErgebnis> {
  const weg = { ok: false as const, status: 404, error: "Anfrage nicht gefunden oder bereits bearbeitet" };
  const { data: request } = await supabase
    .from("screen_time_requests")
    .select("*")
    .eq("id", requestId)
    .eq("status", "pending")
    .maybeSingle();
  if (!request) return weg;

  const { data: verknuepft } = await supabase
    .from("parent_child_relationships")
    .select("id")
    .eq("parent_id", parentId)
    .eq("child_id", request.child_id)
    .maybeSingle();
  if (!verknuepft) return weg;

  const { data: updatedRequest, error } = await supabase
    .from("screen_time_requests")
    .update({
      status,
      // Wer geantwortet hat; das Kind sieht eine Anfrage, auch bei zwei Elternteilen
      parent_id: parentId,
      parent_response: antwort,
      responded_at: new Date().toISOString(),
    })
    .eq("id", requestId)
    .eq("status", "pending")
    .select()
    .maybeSingle();

  if (error) {
    console.error("Database update error:", error);
    return { ok: false, status: 400, error: "Anfrage konnte nicht aktualisiert werden" };
  }
  // Das andere Elternteil war einen Moment schneller
  if (!updatedRequest) return weg;

  // Abgelehnt: vorgemerkte Minuten wieder freigeben (Abgemachtes hat keine erlernten Minuten vorgemerkt)
  if (status === "denied" && !request.abmachung_id) {
    let minutesToRelease = request.requested_minutes;

    const { data: reservedMinutes } = await supabase
      .from("user_earned_minutes")
      .select("*")
      .eq("user_id", request.child_id)
      .gt("minutes_requested", 0)
      .order("earned_at", { ascending: true });

    for (const earnedRecord of reservedMinutes || []) {
      if (minutesToRelease <= 0) break;
      const minutesToUnreserve = Math.min(minutesToRelease, earnedRecord.minutes_requested);
      await supabase
        .from("user_earned_minutes")
        .update({ minutes_requested: earnedRecord.minutes_requested - minutesToUnreserve })
        .eq("id", earnedRecord.id);
      minutesToRelease -= minutesToUnreserve;
    }
  }

  // Genehmigt: Tagessumme mitziehen
  if (status === "approved") {
    const { data: dailySummary } = await supabase
      .from("daily_request_summary")
      .select("*")
      .eq("user_id", request.child_id)
      .eq("request_date", utcTag())
      .single();

    if (dailySummary) {
      await supabase
        .from("daily_request_summary")
        .update({ total_minutes_approved: dailySummary.total_minutes_approved + request.requested_minutes })
        .eq("id", dailySummary.id);
    }
  }

  return { ok: true, request: updatedRequest };
}
