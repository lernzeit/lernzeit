/**
 * Prueft eine einzelne Aufgabe samt Loesung. Die App ruft das seit 02/2026 nicht mehr auf; seit 29.12.2026 nur noch fuer
 * Admins und den Server – vorher konnte jedes Konto hier unbegrenzt KI-Aufrufe ausloesen.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { callAI } from "../_shared/ai-client.ts";
import { validateMath } from "../_shared/math-validator.ts";
import { logMetric } from "../_shared/model-config.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ValidationRequest {
  question: string;
  correctAnswer: string;
  userAnswer?: string;
  explanation?: string;
  grade: number;
  subject: string;
  templateId?: string;
}

interface ValidationResult {
  isValid: boolean;
  confidence: number;
  calculatedAnswer: string | null;
  discrepancies: string[];
  suggestedCorrection: string | null;
  explanation: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const dienst = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const token = authHeader.replace('Bearer ', '');
    if (!dienst || token !== dienst) {
      const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', dienst, { auth: { persistSession: false } });
      const { data } = await sb.auth.getUser(token);
      const { data: admin } = data?.user
        ? await sb.from('user_roles').select('role').eq('user_id', data.user.id).eq('role', 'admin').maybeSingle()
        : { data: null };
      if (!admin) {
        return new Response(JSON.stringify({ error: 'Forbidden: admin only' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }

    const body: ValidationRequest = await req.json();
    const text = (v: unknown, n: number) => (v === null || v === undefined ? '' : String(v).slice(0, n));
    const question = text(body.question, 2000);
    const correctAnswer = text(body.correctAnswer, 1000);
    const userAnswer = text(body.userAnswer, 1000) || undefined;
    const explanation = text(body.explanation, 4000) || undefined;
    const { grade, subject, templateId } = body;

    console.log(`🔍 Validating question for Grade ${grade} ${subject}`);
    console.log(`Question: ${question.substring(0, 100)}...`);
    console.log(`Stated correct answer: ${correctAnswer}`);

    const validationPrompt = buildValidationPrompt(question, correctAnswer, userAnswer, explanation, grade, subject);

    // ── Deterministische Mathe-Prüfung zuerst (kein LLM nötig) ──
    const isMath = (subject ?? '').toLowerCase().includes('math');
    if (isMath) {
      const started = Date.now();
      const det = validateMath(question, String(correctAnswer));
      if (det.applicable) {
        logMetric({
          use_case: 'validate_question', provider: 'deterministic', model: 'math-validator',
          status_code: 200, success: true, latency_ms: Date.now() - started,
          total_latency_ms: Date.now() - started, cache_hit: true,
        });
        const validationResult: ValidationResult = {
          isValid: det.valid === true,
          confidence: 1,
          calculatedAnswer: det.expected ?? null,
          discrepancies: det.valid ? [] : [`Erwartetes Ergebnis: ${det.expected}`],
          suggestedCorrection: det.valid ? null : (det.expected ?? null),
          explanation: `Deterministisch geprüft (${det.reason}).`,
        };
        console.log(`🧮 Deterministische Prüfung: ${det.valid ? 'VALID' : 'INVALID'} (${det.reason})`);
        return new Response(JSON.stringify({
          success: true, validation: validationResult, templateId, grade, subject, method: 'deterministic',
        }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      console.log(`ℹ️ Deterministische Prüfung nicht anwendbar (${det.reason}) → LLM-Fallback`);
    }

    const { response } = await callAI({
      model: 'google/gemini-3.1-flash-lite',
      messages: [
        { role: 'system', content: getSystemPrompt() },
        { role: 'user', content: validationPrompt }
      ],
      temperature: 0.1,
      tools: [
        {
          type: "function",
          function: {
            name: "validate_question",
            description: "Validate a math question and its answer",
            parameters: {
              type: "object",
              properties: {
                is_valid: {
                  type: "boolean",
                  description: "Whether the stated correct answer is mathematically correct"
                },
                confidence: {
                  type: "number",
                  description: "Confidence level from 0.0 to 1.0"
                },
                calculated_answer: {
                  type: "string",
                  description: "The mathematically correct answer calculated by the AI"
                },
                discrepancies: {
                  type: "array",
                  items: { type: "string" },
                  description: "List of issues found"
                },
                suggested_correction: {
                  type: "string",
                  description: "The correct answer if different from stated"
                },
                explanation: {
                  type: "string",
                  description: "Brief explanation of the calculation"
                }
              },
              required: ["is_valid", "confidence", "calculated_answer", "discrepancies", "explanation"],
              additionalProperties: false
            }
          }
        }
      ],
      tool_choice: { type: "function", function: { name: "validate_question" } }
    }, undefined, 'validate_question');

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
    
    // Parse tool call response
    const toolCall = result.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall || toolCall.function.name !== 'validate_question') {
      throw new Error('Invalid tool response');
    }

    const validationData = JSON.parse(toolCall.function.arguments);
    
    const validationResult: ValidationResult = {
      isValid: validationData.is_valid,
      confidence: validationData.confidence,
      calculatedAnswer: validationData.calculated_answer,
      discrepancies: validationData.discrepancies || [],
      suggestedCorrection: validationData.suggested_correction || null,
      explanation: validationData.explanation
    };

    console.log(`✅ Validation complete: ${validationResult.isValid ? 'VALID' : 'INVALID'} (${(validationResult.confidence * 100).toFixed(0)}%)`);
    
    if (!validationResult.isValid) {
      console.log(`⚠️ Discrepancies: ${validationResult.discrepancies.join(', ')}`);
      console.log(`💡 Calculated answer: ${validationResult.calculatedAnswer}`);
    }

    return new Response(JSON.stringify({
      success: true,
      validation: validationResult,
      templateId,
      grade,
      subject,
      method: 'llm'
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('❌ Validation error:', error);
    
    return new Response(JSON.stringify({
      success: false,
      error: 'Validation failed'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});

function getSystemPrompt(): string {
  return `Du bist ein mathematischer Prüfer, der Aufgaben und Antworten auf Korrektheit validiert.

DEINE AUFGABE:
1. Lies die Aufgabe sorgfältig
2. Berechne die korrekte Antwort SELBST
3. Vergleiche mit der angegebenen "richtigen" Antwort
4. Melde Diskrepanzen

KRITISCHE PRÜFUNGEN:
- Bei Geldaufgaben: "X zu je Y €" = X × Y (NICHT X + Y!)
- Bei Flächenaufgaben: Alle Maße berücksichtigen, Abzüge nicht vergessen
- Bei Prozent: Grundwert korrekt identifizieren
- Bei Einheiten: Konsistente Umrechnung

ANTWORTFORMAT:
- is_valid: true NUR wenn die angegebene Antwort mathematisch korrekt ist
- confidence: Wie sicher du dir bist (0.0-1.0)
- calculated_answer: Die Antwort, die DU berechnet hast
- discrepancies: Liste aller gefundenen Fehler
- suggested_correction: Die richtige Antwort, falls die angegebene falsch ist

Sei SEHR genau bei mathematischen Berechnungen!`;
}

function buildValidationPrompt(
  question: string,
  correctAnswer: string,
  userAnswer: string | undefined,
  explanation: string | undefined,
  grade: number,
  subject: string
): string {
  let prompt = `VALIDIERE DIESE AUFGABE:

**Klassenstufe:** ${grade}
**Fach:** ${subject}

**Aufgabentext:**
${question}

**Angegebene "richtige" Antwort:** ${correctAnswer}`;

  if (userAnswer) {
    prompt += `\n**Nutzerantwort:** ${userAnswer}`;
  }

  if (explanation) {
    prompt += `\n\n**Mitgelieferte Erklärung:**
${explanation}`;
  }

  prompt += `

AUFGABEN:
1. Berechne die korrekte Antwort selbst Schritt für Schritt
2. Vergleiche dein Ergebnis mit der angegebenen "richtigen" Antwort
3. Prüfe, ob die Erklärung zur Antwort passt
4. Melde alle Unstimmigkeiten

Nutze das validate_question Tool für deine Antwort.`;

  return prompt;
}
