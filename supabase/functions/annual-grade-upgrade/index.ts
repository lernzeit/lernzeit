import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.51.0'

Deno.serve(async (req) => {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    // Restrict to service-role bearer (cron only)
    const bearer = req.headers.get('Authorization')?.replace('Bearer ', '')
    if (!supabaseKey || bearer !== supabaseKey) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { headers: { 'Content-Type': 'application/json' }, status: 401 }
      )
    }

    const supabase = createClient(supabaseUrl, supabaseKey)

    // Genau ein Lauf je Kalenderjahr.
    //
    // Diese Funktion erhoeht bei jedem Aufruf JEDE Klasse um eins und merkte
    // sich bis September 2026 nicht, dass sie schon gelaufen war. Ein zweiter
    // Aufruf — ein Wiederholungsversuch, ein manuelles Nachholen neben dem
    // cron-Auftrag — setzte jedes Kind zwei Stufen hoch. Auffallen wuerde das
    // erst an zu schweren Aufgaben, und dann waere die Ursache nicht mehr zu
    // erkennen.
    //
    // claim_annual_job belegt das Jahr in einem Rutsch (INSERT ... ON CONFLICT
    // mit Jahresvergleich) und meldet nur dem ersten Aufrufer `true`. Zwischen
    // Nachsehen und Eintragen bleibt damit keine Luecke.
    const jahr = new Date().getFullYear()
    const { data: darfLaufen, error: claimError } = await supabase
      .rpc('claim_annual_job', { p_job_name: 'annual-grade-upgrade', p_year: jahr })

    if (claimError) {
      console.error('❌ Jahresbelegung fehlgeschlagen:', claimError)
      throw claimError
    }

    if (!darfLaufen) {
      console.log(`ℹ️ Klassenwechsel ${jahr} lief bereits — kein zweiter Durchlauf.`)
      return new Response(
        JSON.stringify({
          success: true,
          message: `Klassenwechsel ${jahr} lief bereits`,
          updated: 0,
          skipped: true
        }),
        { headers: { 'Content-Type': 'application/json' } }
      )
    }

    console.log('🎓 Jährlicher Klassenwechsel gestartet...')

    // Von oben nach unten, je Klasse eine Anfrage: So rutscht niemand zweimal hoch, und es sind auch bei mehr als 1000
    // Kindern alle dabei (eine Abfrage liefert höchstens 1000 Zeilen). Klasse 10 ist die höchste und bleibt – bis
    // 30.12.2026 stand hier 12, und jede Änderung von 10 auf 11 lehnte die Datenbank ab.
    let updatedCount = 0
    const fehler: string[] = []
    for (let klasse = 9; klasse >= 1; klasse--) {
      const { count, error } = await supabase
        .from('profiles')
        .update({ grade: klasse + 1 }, { count: 'exact' })
        .eq('role', 'child')
        .eq('grade', klasse)
      if (error) fehler.push(`Klasse ${klasse}: ${error.message}`)
      else updatedCount += count ?? 0
    }
    if (fehler.length) console.error('❌ Klassenwechsel unvollständig:', fehler.join('; '))

    console.log(`🎉 Klassenwechsel abgeschlossen! ${updatedCount} Kinder aktualisiert.`)

    return new Response(
      JSON.stringify({ 
        success: fehler.length === 0,
        message: fehler.length ? 'Klassenwechsel unvollständig, siehe Protokoll' : 'Klassenwechsel erfolgreich abgeschlossen',
        updated: updatedCount
      }),
      { 
        headers: { 'Content-Type': 'application/json' },
        status: 200
      }
    )

  } catch (error) {
    console.error('❌ Fehler beim jährlichen Klassenwechsel:', error)
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: 'Internal error'
      }),
      { 
        headers: { 'Content-Type': 'application/json' },
        status: 500
      }
    )
  }
})