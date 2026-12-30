import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { callAI } from "../_shared/ai-client.ts";
import { leseErklaerung } from "../_shared/erklaerung.ts";
import { kiGrenzeErreicht } from "../_shared/ki-grenze.ts";
import { nachAbgabeGeaendert } from "../_shared/meldungen.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ExplanationRequest {
  question: string;
  correctAnswer: string;
  userAnswer?: string;
  grade: number;
  subject: string;
}

/**
 * Protokolliert das Urteil in `answer_verdicts`.
 *
 * Fehler hierbei dürfen die Erklärung nie beeinflussen — sie werden nur
 * geloggt. Der Aufruf läuft im Hintergrund, damit das Kind nicht auf das
 * Protokoll wartet.
 */
async function recordVerdict(row: Record<string, unknown>): Promise<void> {
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) return;
    const sb = createClient(url, key, { auth: { persistSession: false } });
    const { error } = await sb.from('answer_verdicts').insert(row);
    if (error) console.warn('[ai-explain] Urteil nicht protokolliert:', error.message);
  } catch (err) {
    console.warn('[ai-explain] Urteil nicht protokolliert:', err);
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Authentication: verify the user's JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nicht autorisiert' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '');
    const { data: anmeldung, error: authErr } = await sb.auth.getUser(authHeader.replace('Bearer ', ''));
    if (authErr || !anmeldung?.user) {
      return new Response(JSON.stringify({ error: 'Nicht autorisiert' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { question, correctAnswer, userAnswer, grade, subject }: ExplanationRequest = await req.json();

    // Zahlen mitnehmen: Als Zahl geschickt fiel die Loesung sonst weg, und die KI erklaerte gegen eine leere Antwort
    const clip = (s: unknown, n: number) => (typeof s === 'string' || typeof s === 'number' ? String(s).slice(0, n) : '');
    const safeQuestion = clip(question, 500);
    const safeCorrect = clip(correctAnswer, 500);
    const safeUser = clip(userAnswer, 500) || undefined;
    const safeGrade = Number.isFinite(grade) ? Math.min(Math.max(Number(grade), 1), 10) : 1;
    const safeSubject = clip(subject, 50);

    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
    if (await kiGrenzeErreicht(admin, anmeldung.user.id, 'erklaerung')) {
      return new Response(JSON.stringify({
        success: true,
        explanation: 'Für heute sind alle Erklärungen verbraucht. Schau dir die richtige Lösung oben an, morgen geht es weiter.',
        isFallback: true,
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    console.log(`📚 Generating explanation for Grade ${safeGrade} ${safeSubject}`);

    // Bis App 2.2.0 ließ sich die Antwort während „Wird geprüft …“ ändern; hier kam dann die geänderte an.
    // Sie wird nicht mehr nachträglich gutgeschrieben, die Erklärung bezieht sich nur auf die Lösung.
    const geaendert = nachAbgabeGeaendert(safeCorrect, safeUser);

    const prompt = buildExplanationPrompt(safeQuestion, safeCorrect, geaendert ? undefined : safeUser, safeGrade, safeSubject);

    const { response, model } = await callAI({
      model: 'google/gemini-3.1-flash-lite',
      messages: [
        { role: 'system', content: getSystemPrompt(safeGrade) },
        { role: 'user', content: prompt }
      ],
      temperature: 0.2,
      response_format: { type: 'json_object' } as any,
    } as any, undefined, 'ai_explain');

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ 
          success: false, 
          error: 'Rate limit exceeded' 
        }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`AI error: ${response.status}`);
    }

    const result = await response.json();
    const raw = result.choices?.[0]?.message?.content?.trim();

    if (!raw) {
      throw new Error('No explanation generated');
    }

    // Erwartet {verdict, verifiedCorrectAnswer, explanation}; Rohtext mit Klammern sieht das Kind nie
    const gelesen = leseErklaerung(raw);
    if (!gelesen.text) throw new Error(`Antwort nicht lesbar: ${raw.slice(0, 120)}`);
    const explanation = gelesen.text;
    const verdict = geaendert ? 'stated_correct' : gelesen.verdict ?? 'unclear';
    const verifiedCorrectAnswer = gelesen.loesung || safeCorrect;

    console.log(`✅ Explanation generated (${explanation.length} chars, verdict=${verdict})`);

    // Urteil protokollieren. Bis 08/2026 verschwand es spurlos: Ob im Einzelfall
    // "user_correct" oder "stated_correct" entschieden wurde, war nachträglich
    // nicht feststellbar — und damit auch nicht, warum eine richtige Antwort
    // trotzdem als falsch stehen blieb. Der Erklärtext selbst bleibt unberührt.
    const bgVerdict = recordVerdict({
      source: 'ai_explain',
      decided_by: geaendert ? 'nach_abgabe_geaendert' : gelesen.verdict ? 'llm' : 'unparsed',
      verdict,
      accepted: verdict === 'user_correct' || verdict === 'both_correct',
      model: model ?? null,
      grade: safeGrade,
      subject: safeSubject,
      question_text: safeQuestion,
      stated_answer: safeCorrect,
      user_answer: safeUser ?? null,
      verified_correct_answer: verifiedCorrectAnswer,
      reason: explanation.substring(0, 300),
    });
    (globalThis as unknown as { EdgeRuntime?: { waitUntil: (p: PromiseLike<unknown>) => void } })
      .EdgeRuntime?.waitUntil(bgVerdict);

    return new Response(JSON.stringify({
      success: true,
      explanation,
      verdict,
      verifiedCorrectAnswer,
      grade,
      subject
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('❌ Explanation error:', error);
    
    // Fallback explanation
    const fallback = "Super, dass du es versucht hast! Manchmal braucht man einfach noch ein bisschen Übung. Versuche es gleich nochmal - du schaffst das! 💪";
    
    return new Response(JSON.stringify({
      success: true,
      explanation: fallback,
      isFallback: true
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});

function getSystemPrompt(grade: number): string {
  const ageDescriptions: Record<number, string> = {
    1: '6-7 Jahre alt',
    2: '7-8 Jahre alt',
    3: '8-9 Jahre alt',
    4: '9-10 Jahre alt',
    5: '10-11 Jahre alt',
    6: '11-12 Jahre alt',
    7: '12-13 Jahre alt',
    8: '13-14 Jahre alt',
    9: '14-15 Jahre alt',
    10: '15-16 Jahre alt'
  };

  const age = ageDescriptions[grade] || `${5 + grade}-${6 + grade} Jahre alt`;

  return `Du bist ein liebevoller, geduldiger Lehrer in DEUTSCHLAND, der einem Kind (${age}, ${grade}. Klasse) etwas erklärt.

WICHTIGE REGELN:
1. Sprich das Kind direkt an ("Du", nicht "man")
2. Verwende einfache Sprache passend zum Alter
3. Sei ermutigend und positiv
4. Erkläre Schritt für Schritt
5. Verwende konkrete Beispiele aus dem deutschen Alltag
6. Halte die Erklärung kurz (2-4 Sätze für jüngere, bis zu 5 Sätze für ältere)
7. Verwende passende Emojis sparsam
8. KEINE langen Texte oder komplizierte Begriffe
9. Verwende KEIN Markdown (keine **, keine ##, keine Listen mit -). Schreibe reinen Fließtext. Setze Wörter in Anführungszeichen statt sie fett zu markieren.

KRITISCH - DEUTSCHE SCHREIBWEISE:
- Verwende IMMER Euro (€), NIEMALS Dollar ($)
- Schreibe Zahlen mit Komma als Dezimaltrennzeichen (z.B. 3,50 €)
- Verwende das deutsche "mal" oder "×" für Multiplikation, nicht "times"
- Datumsformat: TT.MM.JJJJ
- Uhrzeiten: 14:30 Uhr (nicht 2:30 PM)
- Maßeinheiten: km, m, cm, kg, g, l, ml
- Bei Geldbeträgen immer € verwenden`;
}

function buildExplanationPrompt(
  question: string, 
  correctAnswer: string, 
  userAnswer: string | undefined, 
  grade: number, 
  subject: string
): string {
  const subjectGerman = getSubjectGerman(subject);

  let gradeHint = '';
  if (grade <= 2) gradeHint = 'Sehr einfache Wörter und kurze Sätze.';
  else if (grade <= 4) gradeHint = 'Schritt für Schritt, mit Alltagsbeispielen (Euro).';
  else if (grade <= 6) gradeHint = 'Erkläre das Konzept dahinter.';
  else gradeHint = 'Erkläre das Prinzip und die Methode.';

  return `Du prüfst und erklärst eine ${subjectGerman}-Aufgabe für die Klasse ${grade}.

AUFGABE: ${question}
ANGEGEBENE RICHTIGE ANTWORT: ${correctAnswer}
ANTWORT DES KINDES: ${userAnswer ?? '(keine)'}

SCHRITT 1 — Prüfe unabhängig, was tatsächlich die korrekte Antwort ist. Ignoriere zunächst die "angegebene richtige Antwort".
SCHRITT 2 — Vergleiche mit der "angegebenen richtigen Antwort" UND mit der "Antwort des Kindes".
SCHRITT 3 — Bestimme das verdict:
  • "stated_correct" — Die angegebene Antwort ist korrekt, das Kind lag falsch.
  • "user_correct"   — Die Antwort des Kindes ist korrekt, die angegebene Antwort ist FALSCH.
  • "both_correct"   — Beide sind akzeptabel (z.B. Synonym, Rundung).
  • "both_wrong"     — Weder die angegebene noch die des Kindes stimmt.
  • "unclear"        — Nicht eindeutig entscheidbar.

SCHRITT 4 — Schreibe eine kindgerechte Erklärung (2-4 Sätze, ${gradeHint}). Deutsche Schreibweise: Euro (€), Komma-Dezimal, deutsche Einheiten. KEIN Markdown.
  • Bei "user_correct": lobe das Kind ("Du hattest recht!") und erkläre kurz, warum SEINE Antwort stimmt.
  • Bei "stated_correct" oder "both_wrong": erkläre freundlich die tatsächlich richtige Antwort.

ANTWORTE AUSSCHLIESSLICH als JSON-Objekt (kein Markdown, kein Code-Block):
{
  "verdict": "stated_correct" | "user_correct" | "both_correct" | "both_wrong" | "unclear",
  "verifiedCorrectAnswer": "<die tatsächlich korrekte Antwort als String>",
  "explanation": "<kindgerechte Erklärung als reiner Fließtext>"
}`;
}

function getSubjectGerman(subject: string): string {
  const map: Record<string, string> = {
    'math': 'Mathematik',
    'german': 'Deutsch',
    'english': 'Englisch',
    'french': 'Französisch',
    'geography': 'Geographie',
    'history': 'Geschichte',
    'physics': 'Physik',
    'biology': 'Biologie',
    'chemistry': 'Chemie',
    'latin': 'Latein',
    'science': 'Sachkunde'
  };
  return map[subject.toLowerCase()] || subject;
}
