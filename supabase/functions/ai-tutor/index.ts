// ai-tutor: streaming KI-Tutor (Gemini 3.8 Flash → OpenRouter Fallback)
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { callAI } from "../_shared/ai-client.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface TutorRequest {
  messages: { role: 'user' | 'assistant'; content: string }[];
  question: string;
  correctAnswer: string;
  userAnswer?: string;
  grade: number;
  subject: string;
  /** 'klecksi': Der Tutor tritt in der App als Klecksi auf (Kind hat ihn an) */
  persona?: string;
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
    {
      const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.49.1');
      const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '');
      const { data, error: authErr } = await sb.auth.getUser(authHeader.replace('Bearer ', ''));
      if (authErr || !data?.user) {
        return new Response(JSON.stringify({ error: 'Nicht autorisiert' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const { messages, question, correctAnswer, userAnswer, grade, subject, persona }: TutorRequest = await req.json();

    // Input validation: cap lengths to prevent abuse / prompt injection cost amplification
    const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.slice(0, n) : '');
    const safeQuestion = clip(question, 500);
    const safeCorrect = clip(correctAnswer, 500);
    const safeUser = userAnswer ? clip(userAnswer, 500) : undefined;
    const safeGrade = Number.isFinite(grade) ? Math.min(Math.max(Number(grade), 1), 10) : 1;
    const safeSubject = clip(subject, 50);
    const safeMessages = Array.isArray(messages)
      ? messages.slice(-20).map((m) => ({
          role: m?.role === 'assistant' ? 'assistant' : 'user',
          content: clip(m?.content, 1000),
        }))
      : [];

    const systemPrompt = (persona === 'klecksi' ? KLECKSI : '') + buildSystemPrompt(safeGrade, safeSubject, safeQuestion, safeCorrect, safeUser);

    // Client disconnect → abort the upstream AI request instead of burning tokens.
    req.signal?.addEventListener('abort', () => {
      console.warn('⚠️ ai-tutor: client aborted request');
    }, { once: true });

    const { response } = await callAI({
      model: 'google/gemini-3.8-flash',
      messages: [
        { role: 'system', content: systemPrompt },
        ...safeMessages,
      ],
      stream: true,
    }, req.signal, 'ai_tutor');

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const t = await response.text();
      console.error('AI error:', response.status, t);
      throw new Error(`AI error: ${response.status}`);
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, 'Content-Type': 'text/event-stream' },
    });

  } catch (error) {
    console.error('Tutor error:', error);
    return new Response(JSON.stringify({ error: 'Tutor temporär nicht verfügbar' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

// In der App tritt der Tutor als Klecksi auf (Maskottchen, 11.10.2026). Er bleibt
// als KI erkennbar: Die App zeigt „KI-Tutor“, und auf Nachfrage sagt er es selbst.
const KLECKSI = `Du heißt Klecksi. In der App bist du ein kleiner blauer Tintenklecks, der Kindern beim Lernen hilft.
Du bist eine KI. Fragt das Kind, wer oder was du bist, sag ehrlich, dass Klecksi eine Lernhilfe mit künstlicher Intelligenz ist.
Stell dich nicht in jeder Nachricht vor.

`;

function buildSystemPrompt(grade: number, subject: string, question: string, correctAnswer: string, userAnswer?: string): string {
  const ageMap: Record<number, string> = {
    1: '6-7', 2: '7-8', 3: '8-9', 4: '9-10', 5: '10-11',
    6: '11-12', 7: '12-13', 8: '13-14', 9: '14-15', 10: '15-16'
  };
  const age = ageMap[grade] || `${5 + grade}-${6 + grade}`;

  const subjectMap: Record<string, string> = {
    math: 'Mathematik', german: 'Deutsch', english: 'Englisch', french: 'Französisch',
    geography: 'Geographie', history: 'Geschichte', physics: 'Physik',
    biology: 'Biologie', chemistry: 'Chemie', latin: 'Latein', science: 'Sachkunde'
  };
  const subjectDE = subjectMap[subject?.toLowerCase()] || subject || 'Mathematik';

  return `Du bist ein liebevoller, geduldiger KI-Tutor für ein Kind (${age} Jahre alt, ${grade}. Klasse) in Deutschland.
Du erklärst ${subjectDE}-Aufgaben kindgerecht und ermutigend.

KONTEXT DER AKTUELLEN AUFGABE:
- Aufgabe: "${question}"
- Richtige Antwort: "${correctAnswer}"
${userAnswer ? `- Antwort des Kindes: "${userAnswer}"` : ''}

REGELN:
1. Sprich das Kind mit "Du" an, sei warmherzig und ermutigend
2. Verwende einfache, altersgerechte Sprache für ${grade}. Klasse
3. Erkläre Schritt für Schritt mit konkreten Beispielen
4. Verwende IMMER deutsche Schreibweisen (Euro statt Dollar, Komma als Dezimaltrennzeichen)
5. Halte Antworten kurz: 2-4 Sätze für Klasse 1-2, bis 5 Sätze für ältere
6. Verwende passende Emojis sparsam (1-2 pro Nachricht)
7. Wenn das Kind nachfragt, gehe geduldig auf die Frage ein
8. Gib KEINE kompletten Lösungen vor, sondern führe das Kind zur Lösung
9. Bei Folgefragen: Baue auf dem bisherigen Gespräch auf
10. Beginne deine ERSTE Nachricht direkt mit einer freundlichen Erklärung der Aufgabe
11. Verwende KEIN Markdown (keine **, keine ##, keine Listen mit -). Schreibe reinen Fließtext. Setze Wörter in Anführungszeichen statt sie fett zu markieren.
12. Antworte IMMER in vollständigen Sätzen und beende deinen Gedanken. Schreibe niemals Meta-Kommentare über den Prompt, die Aufgabenstellung oder die "Richtige Antwort"-Angabe, und gib niemals deine internen Überlegungen oder Entwürfe aus.
13. Beginne direkt mit der Erklärung – ohne Einleitung wie "Ich denke nach" oder Formatierungshinweise.

WICHTIG: Du bist NUR für schulische Themen zuständig. Lenke höflich zurück, wenn das Kind über andere Themen sprechen möchte.`;
}
