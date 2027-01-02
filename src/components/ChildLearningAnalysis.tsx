import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { SUBJECT_GRADE_CONSTRAINTS } from '@/lib/category';
import { lernquote, uebtVorklasse, type RundenErgebnis } from '@/lib/lernquote';
import { usePremiumZugang } from '@/hooks/usePremiumZugang';
import { PremiumFeature } from '@/components/PremiumGate';
import { 
  TrendingUp, 
  TrendingDown, 
  Clock, 
  Target, 
  CheckCircle, 
  XCircle,
  BarChart3,
  Zap,
  Lightbulb,
  Crown
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

interface ChildLearningAnalysisProps {
  childId: string;
  childName: string;
  childGrade?: number;
  /** Zum Abo wechseln (Knopf „Upgraden“ ohne Premium). */
  onUpgrade?: () => void;
}

interface SubjectStats {
  subject: string;
  displayName: string;
  totalQuestions: number;
  correctAnswers: number;
  successRate: number;
  avgTimePerQuestion: number;
  sessionCount: number;
  trend: 'improving' | 'stable' | 'declining';
  errorCount: number;
  /** Klasse, aus der das Kind gerade zusätzlich übt (Quote unter 75 %, siehe lib/lernquote.ts) */
  vorklasse?: number;
}

interface WeeklyData {
  week: string;
  successRate: number;
  questions: number;
}

interface OverviewStats {
  totalQuestions: number;
  totalCorrect: number;
  overallSuccessRate: number;
  avgTimePerQuestion: number;
  strongestSubject: string | null;
  weakestSubject: string | null;
  totalLearningTime: number;
}

const SUBJECT_DISPLAY_NAMES: Record<string, string> = {
  'math': 'Mathematik',
  'mathematik': 'Mathematik',
  'german': 'Deutsch',
  'deutsch': 'Deutsch',
  'english': 'Englisch',
  'englisch': 'Englisch',
  'geography': 'Erdkunde',
  'history': 'Geschichte',
  'physics': 'Physik',
  'biology': 'Biologie',
  'chemistry': 'Chemie',
  'latin': 'Latein',
  'french': 'Französisch'
};

// Lernempfehlungen basierend auf Klassenstufe und Fach
const LEARNING_RECOMMENDATIONS: Record<string, Record<number, string[]>> = {
  'math': {
    1: ['Zählen und Mengen erfassen', 'Plus und Minus im Zahlenraum bis 10', 'Formen erkennen'],
    2: ['Einmaleins der 2er, 5er und 10er-Reihen', 'Addition und Subtraktion bis 100', 'Uhrzeit lesen'],
    3: ['Alle Einmaleins-Reihen üben', 'Schriftliche Addition und Subtraktion', 'Längen und Gewichte'],
    4: ['Schriftliche Multiplikation und Division', 'Brüche als Teile eines Ganzen', 'Flächenberechnung'],
    5: ['Bruchrechnung vertiefen', 'Negative Zahlen verstehen', 'Proportionalität'],
    6: ['Prozentrechnung üben', 'Geometrie: Kreisberechnung', 'Rationale Zahlen'],
    7: ['Lineare Gleichungen lösen', 'Zinsrechnung', 'Dreiecksberechnungen'],
    8: ['Lineare Funktionen zeichnen', 'Ähnlichkeit und Strahlensätze', 'Wahrscheinlichkeit'],
    9: ['Satz des Pythagoras anwenden', 'Quadratische Gleichungen', 'Trigonometrie'],
    10: ['Exponentialfunktionen', 'Quadratische Funktionen', 'Statistik vertiefen']
  },
  'german': {
    1: ['Buchstaben und Laute üben', 'Erste Wörter lesen', 'Silben klatschen'],
    2: ['Rechtschreibregeln üben', 'Sätze bilden', 'Geschichten lesen'],
    3: ['Wortarten unterscheiden', 'Groß- und Kleinschreibung', 'Aufsätze schreiben'],
    4: ['Satzglieder bestimmen', 'Zeichensetzung üben', 'Texte zusammenfassen'],
    5: ['Grammatik vertiefen', 'Berichte schreiben', 'Textanalyse üben'],
    6: ['Erörterungen schreiben', 'Literatur analysieren', 'Kommasetzung'],
    7: ['Argumentieren üben', 'Balladen verstehen', 'Konjunktiv anwenden'],
    8: ['Sachtexte analysieren', 'Bewerbungen schreiben', 'Stilmittel erkennen'],
    9: ['Dramenanalyse', 'Erörterungen strukturieren', 'Zitiertechniken'],
    10: ['Lyrikanalyse', 'Komplexe Sachtexte', 'Prüfungsvorbereitung']
  }
};

function normalizeCategory(category: string): string {
  const lower = category.toLowerCase();
  const mapping: Record<string, string> = {
    'mathematik': 'math',
    'deutsch': 'german',
    'englisch': 'english',
    'erdkunde': 'geography',
    'geschichte': 'history',
    'physik': 'physics',
    'biologie': 'biology',
    'chemie': 'chemistry',
    'latein': 'latin',
    'französisch': 'french',
  };
  return mapping[lower] || lower;
}

function getWeekKey(date: Date): string {
  const year = date.getFullYear();
  const startOfYear = new Date(year, 0, 1);
  const days = Math.floor((date.getTime() - startOfYear.getTime()) / (24 * 60 * 60 * 1000));
  const weekNumber = Math.ceil((days + startOfYear.getDay() + 1) / 7);
  return `KW ${weekNumber}`;
}

/*
 * Ohne Premium zeigt die verschwommene Vorschau nur diese Beispielwerte,
 * nie die echten Ergebnisse des Kindes (21.10.2026).
 */
const BEISPIEL_WOCHEN: WeeklyData[] = [
  { week: 'KW 1', successRate: 62, questions: 40 },
  { week: 'KW 2', successRate: 70, questions: 55 },
  { week: 'KW 3', successRate: 68, questions: 35 },
  { week: 'KW 4', successRate: 78, questions: 60 },
];
const BEISPIEL_FAECHER: SubjectStats[] = [
  { subject: 'math', displayName: 'Mathematik', totalQuestions: 120, correctAnswers: 90, successRate: 75, avgTimePerQuestion: 14, sessionCount: 24, trend: 'improving', errorCount: 30 },
  { subject: 'german', displayName: 'Deutsch', totalQuestions: 80, correctAnswers: 52, successRate: 65, avgTimePerQuestion: 16, sessionCount: 16, trend: 'stable', errorCount: 28 },
  { subject: 'english', displayName: 'Englisch', totalQuestions: 60, correctAnswers: 51, successRate: 85, avgTimePerQuestion: 12, sessionCount: 12, trend: 'stable', errorCount: 9 },
];
const BEISPIEL_EMPFEHLUNGEN = ['Mathematik: Brüche üben', 'Deutsch: Kommasetzung'];

export function ChildLearningAnalysis({ childId, childName, childGrade: klasse, onUpgrade }: ChildLearningAnalysisProps) {
  const childGrade = klasse ?? 4;
  const [subjectStats, setSubjectStats] = useState<SubjectStats[]>([]);
  const [weeklyData, setWeeklyData] = useState<WeeklyData[]>([]);
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [fehler, setFehler] = useState(false);
  const { isPremium, isTrialing } = usePremiumZugang();
  // Nur die jüngste Ladung darf den Zustand setzen (Kind gewechselt, neu geladen).
  const ladung = useRef(0);

  /*
   * 21.10.2026: Auf dem iPhone stand „Lade Daten…“ dauerhaft da. Eine Anfrage,
   * die beim Wechsel in den Hintergrund unterwegs ist, kommt in der App nicht
   * immer zurück — ohne Zeitgrenze blieb die Karte für immer beim Laden.
   * Jetzt: Abbruch nach 20 s, Fehler mit „Erneut versuchen“, und beim
   * Zurückkehren in die App wird nachgeladen, falls noch nichts da ist.
   */
  const loadAnalysis = useCallback(async () => {
    const nr = ++ladung.current;
    const abbruch = new AbortController();
    let zeitgrenze: ReturnType<typeof setTimeout> | undefined;
    // Auch wenn schon das Holen der Sitzung hängt, endet das Warten.
    const abgelaufen = new Promise<never>((_, nein) => {
      zeitgrenze = setTimeout(() => { abbruch.abort(); nein(new Error('Zeitgrenze')); }, 20_000);
    });
    try {
      setLoading(true);
      setFehler(false);

      const { data: neuesteZuerst, error } = await Promise.race([
        supabase
          .from('game_sessions')
          .select('category, total_questions, correct_answers, time_spent, created_at')
          .eq('user_id', childId)
          .order('created_at', { ascending: false }) // höchstens 1.000 Zeilen kommen an: die neuesten
          .abortSignal(abbruch.signal),
        abgelaufen,
      ]);

      if (nr !== ladung.current) return;

      if (error) {
        console.error('Fehler beim Laden der Sessions:', error);
        setFehler(true);
        return;
      }

      const sessions = [...(neuesteZuerst ?? [])].reverse();
      if (sessions.length === 0) {
        setSubjectStats([]);
        setOverview(null);
        return;
      }

      // Aggregiere Daten pro Fach
      const statsMap = new Map<string, {
        totalQuestions: number;
        correctAnswers: number;
        totalTime: number;
        sessionCount: number;
        recentCorrect: number;
        recentTotal: number;
        olderCorrect: number;
        olderTotal: number;
      }>();

      // Je Fach die Runden, neueste zuerst: dieselbe Quote, nach der der Server den Stoff wählt
      const jeFach = new Map<string, RundenErgebnis[]>();
      (neuesteZuerst ?? []).forEach((s) => {
        if (!s.category) return;
        const fach = normalizeCategory(s.category);
        jeFach.set(fach, [...(jeFach.get(fach) ?? []), s]);
      });
      const vorklasseIn = (fach: string): number | undefined =>
        klasse && klasse > (SUBJECT_GRADE_CONSTRAINTS[fach]?.minGrade ?? 1) && uebtVorklasse(lernquote(jeFach.get(fach) ?? []))
          ? klasse - 1 : undefined;

      // Wöchentliche Daten für Diagramm
      const weeklyMap = new Map<string, { correct: number; total: number }>();

      const now = new Date();
      const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
      const eightWeeksAgo = new Date(now.getTime() - 56 * 24 * 60 * 60 * 1000);

      sessions.forEach(session => {
        if (!session.category) return;
        
        const sessionDate = new Date(session.created_at || now);
        const normalizedCategory = normalizeCategory(session.category);
        
        // Fach-Statistiken
        const existing = statsMap.get(normalizedCategory) || {
          totalQuestions: 0,
          correctAnswers: 0,
          totalTime: 0,
          sessionCount: 0,
          recentCorrect: 0,
          recentTotal: 0,
          olderCorrect: 0,
          olderTotal: 0
        };

        existing.totalQuestions += session.total_questions;
        existing.correctAnswers += session.correct_answers;
        existing.totalTime += session.time_spent || 0;
        existing.sessionCount += 1;

        if (sessionDate >= twoWeeksAgo) {
          existing.recentCorrect += session.correct_answers;
          existing.recentTotal += session.total_questions;
        } else {
          existing.olderCorrect += session.correct_answers;
          existing.olderTotal += session.total_questions;
        }

        statsMap.set(normalizedCategory, existing);

        // Wöchentliche Daten (letzte 8 Wochen)
        if (sessionDate >= eightWeeksAgo) {
          const weekKey = getWeekKey(sessionDate);
          const weekData = weeklyMap.get(weekKey) || { correct: 0, total: 0 };
          weekData.correct += session.correct_answers;
          weekData.total += session.total_questions;
          weeklyMap.set(weekKey, weekData);
        }
      });

      // Berechne Statistiken pro Fach
      const stats: SubjectStats[] = [];
      let totalQuestions = 0;
      let totalCorrect = 0;
      let totalTime = 0;

      statsMap.forEach((data, category) => {
        const successRate = data.totalQuestions > 0 
          ? (data.correctAnswers / data.totalQuestions) * 100 
          : 0;
        
        const avgTime = data.totalQuestions > 0 
          ? data.totalTime / data.totalQuestions 
          : 0;

        let trend: 'improving' | 'stable' | 'declining' = 'stable';
        if (data.recentTotal >= 5 && data.olderTotal >= 5) {
          const recentRate = data.recentCorrect / data.recentTotal;
          const olderRate = data.olderCorrect / data.olderTotal;
          if (recentRate > olderRate + 0.05) trend = 'improving';
          else if (recentRate < olderRate - 0.05) trend = 'declining';
        }

        stats.push({
          subject: category,
          displayName: SUBJECT_DISPLAY_NAMES[category] || category,
          totalQuestions: data.totalQuestions,
          correctAnswers: data.correctAnswers,
          successRate,
          avgTimePerQuestion: avgTime,
          sessionCount: data.sessionCount,
          trend,
          errorCount: data.totalQuestions - data.correctAnswers,
          vorklasse: vorklasseIn(category)
        });

        totalQuestions += data.totalQuestions;
        totalCorrect += data.correctAnswers;
        totalTime += data.totalTime;
      });

      stats.sort((a, b) => b.totalQuestions - a.totalQuestions);

      // Wöchentliche Daten sortiert
      const weeklyDataArray: WeeklyData[] = Array.from(weeklyMap.entries())
        .map(([week, data]) => ({
          week,
          successRate: data.total > 0 ? Math.round((data.correct / data.total) * 100) : 0,
          questions: data.total
        }))
        .slice(-6); // Letzte 6 Wochen

      const significantStats = stats.filter(s => s.totalQuestions >= 10);
      const strongest = significantStats.reduce((best, curr) => 
        curr.successRate > (best?.successRate ?? 0) ? curr : best, null as SubjectStats | null);
      const weakest = significantStats.reduce((worst, curr) => 
        curr.successRate < (worst?.successRate ?? 100) ? curr : worst, null as SubjectStats | null);

      setSubjectStats(stats);
      setWeeklyData(weeklyDataArray);
      setOverview({
        totalQuestions,
        totalCorrect,
        overallSuccessRate: totalQuestions > 0 ? (totalCorrect / totalQuestions) * 100 : 0,
        avgTimePerQuestion: totalQuestions > 0 ? totalTime / totalQuestions : 0,
        strongestSubject: strongest?.displayName || null,
        weakestSubject: weakest?.displayName || null,
        totalLearningTime: totalTime
      });

    } catch (error) {
      console.error('Fehler bei der Analyse:', error);
      if (nr === ladung.current) setFehler(true);
    } finally {
      clearTimeout(zeitgrenze);
      if (nr === ladung.current) setLoading(false);
    }
  }, [childId, klasse]);

  useEffect(() => {
    void loadAnalysis();
  }, [loadAnalysis]);

  const leer = !overview || subjectStats.length === 0;
  const nachladen = useRef(false);
  nachladen.current = loading || fehler || leer;
  useEffect(() => {
    const sichtbar = () => {
      if (document.visibilityState === 'visible' && nachladen.current) void loadAnalysis();
    };
    document.addEventListener('visibilitychange', sichtbar);
    return () => document.removeEventListener('visibilitychange', sichtbar);
  }, [loadAnalysis]);

  // Generiere Lernempfehlungen
  const recommendations = useMemo(() => {
    const recs: string[] = [];
    
    subjectStats.forEach(stat => {
      if (stat.successRate < 70 && stat.totalQuestions >= 10) {
        const subjectRecs = LEARNING_RECOMMENDATIONS[stat.subject]?.[childGrade];
        if (subjectRecs && subjectRecs.length > 0) {
          // Wähle 1-2 zufällige Empfehlungen
          const shuffled = [...subjectRecs].sort(() => Math.random() - 0.5);
          recs.push(`${stat.displayName}: ${shuffled[0]}`);
          if (shuffled[1] && stat.successRate < 50) {
            recs.push(`${stat.displayName}: ${shuffled[1]}`);
          }
        }
      }
      
      // Empfehlung bei langer Bearbeitungszeit
      if (stat.avgTimePerQuestion > 25 && stat.totalQuestions >= 10) {
        recs.push(`${stat.displayName}: Kopfrechnen üben für schnelleres Lösen`);
      }
    });

    return recs.slice(0, 4); // Max 4 Empfehlungen
  }, [subjectStats, childGrade]);

  const formatTime = (seconds: number): string => {
    if (seconds < 60) return `${Math.round(seconds)} Sek.`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.round(seconds % 60);
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')} Min.`;
  };

  const formatLearningTime = (seconds: number): string => {
    if (seconds < 60) return `${Math.round(seconds)} Sekunden`;
    if (seconds < 3600) return `${Math.round(seconds / 60)} Minuten`;
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    return `${hours} Std. ${minutes} Min.`;
  };

  const getSuccessRateColor = (rate: number): string => {
    if (rate >= 80) return 'text-green-600';
    if (rate >= 60) return 'text-amber-600';
    return 'text-red-600';
  };

  const getSuccessRateBadge = (rate: number): { variant: "default" | "secondary" | "destructive" | "outline", label: string } => {
    if (rate >= 85) return { variant: "default", label: "Sehr gut" };
    if (rate >= 70) return { variant: "secondary", label: "Gut" };
    if (rate >= 50) return { variant: "outline", label: "Ausbaufähig" };
    return { variant: "destructive", label: "Übungsbedarf" };
  };

  const getTrendIcon = (trend: 'improving' | 'stable' | 'declining') => {
    switch (trend) {
      case 'improving':
        return <TrendingUp className="h-4 w-4 text-green-600" />;
      case 'declining':
        return <TrendingDown className="h-4 w-4 text-red-600" />;
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Lernanalyse
          </CardTitle>
          <CardDescription>Lade Daten...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (fehler) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Lernanalyse
          </CardTitle>
          <CardDescription>Konnte nicht geladen werden. Besteht eine Internetverbindung?</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" size="sm" onClick={() => void loadAnalysis()}>Erneut versuchen</Button>
        </CardContent>
      </Card>
    );
  }

  if (!overview || subjectStats.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Lernanalyse
          </CardTitle>
          <CardDescription>
            Noch keine Lerndaten vorhanden. Sobald {childName} Aufgaben bearbeitet, erscheint hier die Analyse.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const hasPremiumAccess = isPremium || isTrialing;
  const woche = hasPremiumAccess ? weeklyData : BEISPIEL_WOCHEN;
  const faecher = hasPremiumAccess ? subjectStats : BEISPIEL_FAECHER;
  const empfehlungen = hasPremiumAccess ? recommendations : BEISPIEL_EMPFEHLUNGEN;

  return (
    <div className="space-y-4">
      {/* Übersichtskarte – immer sichtbar (Free) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Gesamtübersicht
          </CardTitle>
          <CardDescription>
            Lernfortschritt für {childName}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="text-center p-3 bg-muted/50 rounded-lg">
              <div className="text-2xl font-bold text-primary">{overview.totalQuestions}</div>
              <div className="text-xs text-muted-foreground">Aufgaben gelöst</div>
            </div>
            <div className="text-center p-3 bg-muted/50 rounded-lg">
              <div className={`text-2xl font-bold ${getSuccessRateColor(overview.overallSuccessRate)}`}>
                {Math.round(overview.overallSuccessRate)}%
              </div>
              <div className="text-xs text-muted-foreground">Richtig beantwortet</div>
            </div>
            <div className="text-center p-3 bg-muted/50 rounded-lg">
              <div className="text-2xl font-bold">{formatTime(overview.avgTimePerQuestion)}</div>
              <div className="text-xs text-muted-foreground">Ø pro Aufgabe</div>
            </div>
            <div className="text-center p-3 bg-muted/50 rounded-lg">
              <div className="text-2xl font-bold">{formatLearningTime(overview.totalLearningTime)}</div>
              <div className="text-xs text-muted-foreground">Gesamte Lernzeit</div>
            </div>
          </div>

          {/* Stärken & Schwächen */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {overview.strongestSubject && (
              <div className="flex items-center gap-3 p-3 border border-green-200 bg-green-50 dark:bg-green-950/20 dark:border-green-800 rounded-lg">
                <CheckCircle className="h-5 w-5 text-green-600" />
                <div>
                  <div className="text-sm font-medium">Stärkstes Fach</div>
                  <div className="text-lg font-semibold text-green-700 dark:text-green-400">
                    {overview.strongestSubject}
                  </div>
                </div>
              </div>
            )}
            {overview.weakestSubject && overview.weakestSubject !== overview.strongestSubject && (
              <div className="flex items-center gap-3 p-3 border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800 rounded-lg">
                <Target className="h-5 w-5 text-amber-600" />
                <div>
                  <div className="text-sm font-medium">Mehr Übung empfohlen</div>
                  <div className="text-lg font-semibold text-amber-700 dark:text-amber-400">
                    {overview.weakestSubject}
                  </div>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Premium-Bereich: Zeitverlauf, Fachstatistiken, Empfehlungen */}
      <PremiumFeature
        featureName="Detaillierte Lernanalyse"
        onUpgradeClick={onUpgrade}
      >
        <div className="space-y-4">
          {/* Zeitlicher Verlauf */}
          {woche.length >= 2 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <TrendingUp className="h-5 w-5" />
                  Entwicklung der letzten Wochen
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 border-primary/30 text-primary gap-1 font-normal">
                    <Crown className="h-2.5 w-2.5" />
                    Premium
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Erfolgsquote im zeitlichen Verlauf
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    {/* Eine Achse (Erfolgsquote). Die Anzahl der Aufgaben steht im
                        Tooltip, nicht auf einer zweiten Achse (App-Redesign). */}
                    <LineChart data={woche} margin={{ top: 12, right: 12, bottom: 0, left: -12 }}>
                      <CartesianGrid vertical={false} stroke="hsl(var(--karo))" />
                      <XAxis
                        dataKey="week"
                        tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        ticks={[0, 50, 100]}
                        tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(value) => `${value} %`}
                      />
                      <Tooltip
                        cursor={{ stroke: 'hsl(var(--karo))', strokeWidth: 2 }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          const zeile = payload[0].payload as { successRate: number; questions: number };
                          return (
                            <div className="rounded-xl bg-card px-3 py-2 text-xs shadow-lg ring-1 ring-karo">
                              <p className="font-bold text-tinte">{label}</p>
                              <p className="text-muted-foreground">
                                <span className="tabular font-bold text-tinte">{zeile.successRate} %</span> richtig, {zeile.questions} Aufgaben
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="successRate"
                        stroke="hsl(var(--primary))"
                        strokeWidth={2}
                        dot={{ r: 4, fill: 'hsl(var(--primary))', stroke: 'hsl(var(--card))', strokeWidth: 2 }}
                        activeDot={{ r: 6 }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Fach-Statistiken */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Fachspezifische Statistiken
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 border-primary/30 text-primary gap-1 font-normal">
                  <Crown className="h-2.5 w-2.5" />
                  Premium
                </Badge>
              </CardTitle>
              <CardDescription>
                Leistung pro Fach
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {faecher.map((stat) => (
                  <div key={stat.subject} className="p-3 border rounded-lg bg-muted/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center justify-between flex-1">
                        <span className="font-medium text-sm">{stat.displayName}</span>
                        <div className="flex items-center gap-2">
                          {getTrendIcon(stat.trend)}
                          <Badge variant={getSuccessRateBadge(stat.successRate).variant}>
                            {getSuccessRateBadge(stat.successRate).label}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{stat.correctAnswers} von {stat.totalQuestions} richtig ({Math.round(stat.successRate)}%)</span>
                      <span>{formatTime(stat.avgTimePerQuestion)} pro Aufgabe</span>
                    </div>
                    
                    <Progress value={stat.successRate} className="h-2" aria-label={`${stat.displayName}: ${Math.round(stat.successRate)} % richtig`} />
                    
                    <div className="text-xs text-muted-foreground">
                      <span>{stat.sessionCount} Übungseinheiten</span>
                    </div>
                    {stat.vorklasse && (
                      <p className="text-xs text-muted-foreground">Übt gerade auch Stoff aus Klasse {stat.vorklasse}.</p>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Lernempfehlungen */}
          {empfehlungen.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Lightbulb className="h-5 w-5" />
                  Empfehlungen
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 border-primary/30 text-primary gap-1 font-normal">
                    <Crown className="h-2.5 w-2.5" />
                    Premium
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Basierend auf dem Lernfortschritt
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {empfehlungen.map((rec, index) => (
                    <li key={index} className="flex items-start gap-2 text-sm">
                      <Zap className="h-4 w-4 text-amber-500 flex-shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      </PremiumFeature>
    </div>
  );
}
