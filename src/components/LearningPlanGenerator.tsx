import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { planTagAm } from '@/lib/lernplan';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/use-toast';
import { usePremiumZugang } from '@/hooks/usePremiumZugang';
import { FotoAuswahl } from '@/components/parent/FotoAuswahl';
import { toGermanCategory, isSubjectAvailableForGrade } from '@/lib/category';
import {
  Sparkles,
  Loader2,
  Calendar,
  BookOpen,
  Target,
  Clock,
  Lightbulb,
  CheckCircle2,
  Crown,
  Trash2,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';

interface LinkedChild {
  id: string;
  name: string | null;
  grade: number;
}

interface LearningPlanDay {
  day: number;
  title: string;
  focus: string;
  goals: string[];
  exercises: string[];
  appCategory: string;
  estimatedMinutes: number;
  tip: string;
}

interface LearningPlan {
  id: string;
  child_id: string;
  child_name: string;
  grade: number;
  subject: string;
  topic: string;
  test_date: string | null;
  plan_data: LearningPlanDay[];
  created_at: string;
}

interface Props {
  userId: string;
  linkedChildren: LinkedChild[];
  /** When set, locks to this child – hides the child dropdown and filters plans */
  fixedChildId?: string;
  /** Ohne Premium: führt zum Reiter „Abo“ */
  onUpgrade?: () => void;
}

const ALL_SUBJECTS = [
  { key: 'math', name: 'Mathematik' },
  { key: 'german', name: 'Deutsch' },
  { key: 'science', name: 'Sachkunde' },
  { key: 'english', name: 'Englisch' },
  { key: 'geography', name: 'Geographie' },
  { key: 'history', name: 'Geschichte' },
  { key: 'physics', name: 'Physik' },
  { key: 'biology', name: 'Biologie' },
  { key: 'chemistry', name: 'Chemie' },
  { key: 'latin', name: 'Latein' },
  { key: 'french', name: 'Französisch' },
];

export function LearningPlanGenerator({ userId, linkedChildren, fixedChildId, onUpgrade }: Props) {
  const { toast } = useToast();
  const { isPremium, isTrialing, loading: premiumLaedt } = usePremiumZugang();
  const hasPremiumAccess = isPremium || isTrialing;

  const [selectedChildId, setSelectedChildId] = useState<string>(fixedChildId || '');
  // 'auto': Die KI erkennt das Fach aus Thema oder Fotos (04.10.2026).
  const [subject, setSubject] = useState('auto');
  const [fachFehlt, setFachFehlt] = useState(false);
  const [topic, setTopic] = useState('');
  const [testDate, setTestDate] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [generating, setGenerating] = useState(false);
  const [savedPlans, setSavedPlans] = useState<LearningPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);

  const selectedChild = linkedChildren.find(c => c.id === selectedChildId);
  const availableSubjects = selectedChild
    ? ALL_SUBJECTS.filter(s => isSubjectAvailableForGrade(s.key, selectedChild.grade))
    : ALL_SUBJECTS;

  useEffect(() => {
    if (fixedChildId) {
      setSelectedChildId(fixedChildId);
    } else if (linkedChildren.length > 0 && !selectedChildId) {
      setSelectedChildId(linkedChildren[0].id);
    }
  }, [linkedChildren, fixedChildId]);

  useEffect(() => {
    loadSavedPlans();
  }, [userId]);

  const loadSavedPlans = async () => {
    try {
      setLoadingPlans(true);
      let query = supabase
        .from('learning_plans')
        .select('*')
        .eq('parent_id', userId)
        .order('created_at', { ascending: false })
        .limit(10);

      // Filter to specific child when embedded under a child card
      if (fixedChildId) {
        query = query.eq('child_id', fixedChildId);
      }

      const { data, error } = await query;

      if (error) throw error;
      setSavedPlans((data as any[]) || []);
    } catch {
      console.error('Error loading plans');
    } finally {
      setLoadingPlans(false);
    }
  };

  const [fotos, setFotos] = useState<string[]>([]);

  const handleGenerate = async () => {
    if (!selectedChildId || (!topic.trim() && fotos.length === 0)) {
      toast({
        title: 'Fehlende Angaben',
        description: 'Bitte gib das Thema ein oder füge Fotos hinzu.',
        variant: 'destructive',
      });
      return;
    }

    setGenerating(true);
    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const resp = await supabase.functions.invoke('generate-learning-plan', {
        body: {
          childId: selectedChildId,
          childName: selectedChild?.name || 'Kind',
          grade: selectedChild?.grade || 1,
          subject,
          topic: topic.trim(),
          testDate: testDate || null,
          additionalInfo: additionalInfo.trim() || null,
          fotos: fotos.length ? fotos : undefined,
        },
      });

      if (resp.error) {
        // Fehlertext der Funktion anzeigen (z. B. "kein Unterrichtsstoff zu erkennen").
        let text: string | undefined;
        try {
          const antwort = await (resp.error as { context?: Response }).context?.json();
          text = antwort?.error;
          if (antwort?.fachFehlt) setFachFehlt(true);
        } catch { /* egal */ }
        throw new Error(text || resp.error.message);
      }

      const result = resp.data;
      if (result?.error) {
        if (result.error.includes('Premium')) {
          toast({ title: 'Premium erforderlich', description: result.error, variant: 'destructive' });
        } else {
          throw new Error(result.error);
        }
        return;
      }

      toast({
        title: '🎉 Lernplan erstellt!',
        description: `Der Lernplan für ${selectedChild?.name || 'dein Kind'} ist fertig.`,
      });

      // Reset form
      setTopic('');
      setTestDate('');
      setAdditionalInfo('');
      setFotos([]);
      loadSavedPlans();
    } catch (err: any) {
      console.error('Generate error:', err);
      toast({
        title: 'Fehler',
        description: err?.message || 'Lernplan konnte nicht erstellt werden.',
        variant: 'destructive',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (planId: string) => {
    try {
      const { error } = await supabase.from('learning_plans').delete().eq('id', planId);
      if (error) throw error;
      setSavedPlans(prev => prev.filter(p => p.id !== planId));
      toast({ title: 'Lernplan gelöscht' });
    } catch {
      toast({ title: 'Fehler', description: 'Konnte nicht gelöscht werden.', variant: 'destructive' });
    }
  };

  // Solange der Stand unklar ist, keine Sperre zeigen (zahlende Eltern sähen sie sonst kurz)
  if (premiumLaedt) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!hasPremiumAccess) {
    return (
      <Card className="rounded-[24px]">
        <CardContent className="py-12 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
            <Crown className="h-8 w-8 text-primary" />
          </div>
          <h3 className="text-lg font-bold">KI-Lernplan-Generator</h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Lass die KI einen persönlichen Lernplan (bis zu 5 Tage) erstellen – passend
            zur Klassenstufe und zum Prüfungsthema deines Kindes.
          </p>
          <Badge variant="secondary" className="gap-1">
            <Crown className="h-3 w-3" /> Premium-Feature
          </Badge>
          {onUpgrade && (
            <div>
              <Button onClick={onUpgrade}>Premium ansehen</Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (linkedChildren.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <p className="text-muted-foreground">
            Verknüpfe zuerst ein Kind, um einen Lernplan zu erstellen.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Generator Form */}
      <Card className="border-primary/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            KI-Lernplan erstellen
          </CardTitle>
          <CardDescription>
            Beschreibe die Prüfung oder lade Fotos hoch – die KI erstellt einen Lernplan bis zum Test, höchstens 5 Tage.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Child Selection – only when not fixed to a single child */}
          {!fixedChildId && (
            <div className="space-y-2">
              <Label htmlFor="lernplan-kind">Kind auswählen</Label>
              <Select value={selectedChildId} onValueChange={setSelectedChildId}>
                <SelectTrigger id="lernplan-kind">
                  <SelectValue placeholder="Kind wählen..." />
                </SelectTrigger>
                <SelectContent>
                  {linkedChildren.map(child => (
                    <SelectItem key={child.id} value={child.id}>
                      {child.name || 'Unbenannt'} (Klasse {child.grade})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Subject */}
          <div className="space-y-2">
            <Label htmlFor="lernplan-fach">Fach</Label>
            <Select value={subject} onValueChange={(v) => { setSubject(v); setFachFehlt(false); }}>
              <SelectTrigger id="lernplan-fach" className={fachFehlt ? 'border-destructive ring-2 ring-destructive/20' : undefined}>
                <SelectValue placeholder="Fach wählen..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Automatisch erkennen</SelectItem>
                {availableSubjects.map(s => (
                  <SelectItem key={s.key} value={s.key}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fachFehlt && <p className="text-xs text-destructive">Aus dem Thema geht das Fach nicht hervor – bitte wähle es aus.</p>}
          </div>

          {/* Topic */}
          <div className="space-y-2">
            <Label htmlFor="lernplan-thema">Thema / Prüfung{fotos.length > 0 && <span className="font-normal text-muted-foreground"> (bei Fotos optional)</span>}</Label>
            <Textarea
              id="lernplan-thema"
              placeholder="z.B. 'Mathe-Test über Bruchrechnung' oder 'Deutscharbeit: Erörterung schreiben'"
              value={topic}
              onChange={e => setTopic(e.target.value)}
              rows={2}
            />
          </div>

          {/* Fotos von Heft, Buch, Arbeitsblatt (04.10.2026) */}
          <div className="space-y-2">
            <Label>Fotos vom Heft oder Buch (optional)</Label>
            <FotoAuswahl fotos={fotos} onChange={setFotos} disabled={generating} />
          </div>

          {/* Test Date */}
          <div className="space-y-2">
            <Label htmlFor="lernplan-datum" className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              Testdatum (optional)
            </Label>
            <Input
              id="lernplan-datum"
              type="date"
              value={testDate}
              min={new Date().toLocaleDateString('sv-SE')}
              onChange={e => setTestDate(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {(() => {
                if (!testDate) return 'Ohne Datum hat der Plan 5 Tage.';
                const tage = Math.round((Date.parse(testDate) - Date.parse(new Date().toLocaleDateString('sv-SE'))) / 86400000);
                if (Number.isNaN(tage) || tage < 0) return 'Das Datum liegt in der Vergangenheit.';
                const n = Math.min(5, Math.max(1, tage));
                return n === 1 ? 'Der Plan hat 1 Tag: eine kompakte Wiederholung.' : `Der Plan hat ${n} Tage – bis zum Test.`;
              })()}
            </p>
          </div>

          {/* Additional Info */}
          <div className="space-y-2">
            <Label htmlFor="lernplan-hinweise">Zusätzliche Hinweise (optional)</Label>
            <Input
              id="lernplan-hinweise"
              placeholder="z.B. 'Schwäche bei Textaufgaben' oder 'Nur 15 Min pro Tag'"
              value={additionalInfo}
              onChange={e => setAdditionalInfo(e.target.value)}
            />
          </div>

          <Button
            className="w-full"
            onClick={handleGenerate}
            disabled={generating || !selectedChildId || (!topic.trim() && fotos.length === 0)}
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {fotos.length ? 'KI liest die Fotos und erstellt den Lernplan …' : 'KI erstellt Lernplan...'}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 mr-2" />
                Lernplan generieren
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Saved Plans */}
      <div className="space-y-4">
        <h3 className="font-semibold flex items-center gap-2">
          <BookOpen className="h-4 w-4" />
          Gespeicherte Lernpläne
          {savedPlans.length > 0 && (
            <Badge variant="secondary" className="text-xs">{savedPlans.length}</Badge>
          )}
        </h3>

        {loadingPlans ? (
          <Card>
            <CardContent className="py-6 text-center">
              <Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" />
            </CardContent>
          </Card>
        ) : savedPlans.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center">
              <Sparkles className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                Noch keine Lernpläne erstellt. Probier es aus!
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {savedPlans.map(plan => (
              <LearningPlanCard key={plan.id} plan={plan} onDelete={handleDelete} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface DayProgress {
  totalQuestions: number;
  correctAnswers: number;
  sessions: number;
}

function usePlanProgress(plan: LearningPlan) {
  const [dayProgress, setDayProgress] = useState<Map<number, DayProgress>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const days = Array.isArray(plan.plan_data) ? plan.plan_data : [];

  useEffect(() => {
    if (days.length === 0) return;

    const fetchProgress = async () => {
      try {
        // Nur Runden, die ueber die Lernplan-Karte gestartet wurden. Frueher
        // zaehlte jede Runde im Fach ab Mitternacht des Erstellungstags —
        // am 30.09.2026 stand so bei einem Plan, den das Kind nie geoeffnet
        // hatte, schon "2/5 • 40 %" (eine freie Mathe-Runde vom Nachmittag).
        const { data } = await supabase
          .from('game_sessions')
          .select('session_date, correct_answers, total_questions')
          .eq('user_id', plan.child_id)
          .eq('learning_plan_id', plan.id)
          .order('session_date', { ascending: true });

        if (!data) { setLoaded(true); return; }

        // Tag des Plans wie auf der Karte des Kindes (lib/lernplan.ts): ab dem
        // ersten Oeffnen, mit Vorspringen, wenn der Test naeher ist.
        const progress = new Map<number, DayProgress>();
        for (const session of data) {
          if (!session.session_date) continue;
          const tag = planTagAm(plan, new Date(session.session_date)).tag - 1;

          const existing = progress.get(tag) || { totalQuestions: 0, correctAnswers: 0, sessions: 0 };
          existing.totalQuestions += session.total_questions;
          existing.correctAnswers += session.correct_answers;
          existing.sessions += 1;
          progress.set(tag, existing);
        }

        setDayProgress(progress);
      } catch (err) {
        console.error('Error loading plan progress:', err);
      } finally {
        setLoaded(true);
      }
    };

    fetchProgress();
  }, [plan, days.length]);

  const totalStats = React.useMemo(() => {
    let practiced = 0, questions = 0, correct = 0;
    dayProgress.forEach(dp => {
      practiced++;
      questions += dp.totalQuestions;
      correct += dp.correctAnswers;
    });
    const accuracy = questions > 0 ? Math.round((correct / questions) * 100) : 0;
    return { practiced, total: days.length, questions, correct, accuracy };
  }, [dayProgress, days.length]);

  return { dayProgress, totalStats, loaded };
}

function LearningPlanCard({ plan, onDelete }: { plan: LearningPlan; onDelete: (id: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const days = Array.isArray(plan.plan_data) ? plan.plan_data : [];
  const createdDate = new Date(plan.created_at).toLocaleDateString('de-DE', {
    day: '2-digit', month: '2-digit', year: 'numeric'
  });
  const { dayProgress, totalStats, loaded } = usePlanProgress(plan);

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 bg-muted/30">
          <div className="flex items-start justify-between">
            <CollapsibleTrigger asChild>
              <button className="flex-1 text-left space-y-1 hover:opacity-80 transition-opacity">
                <CardTitle className="text-base flex items-center gap-2">
                  <Target className="h-4 w-4 text-primary" />
                  {plan.topic}
                  <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </CardTitle>
                <CardDescription className="text-xs space-x-2">
                  <span>{plan.child_name}</span>
                  <span>•</span>
                  <span>Klasse {plan.grade}</span>
                  <span>•</span>
                  <span>{toGermanCategory(plan.subject)}</span>
                  {plan.test_date && (
                    <>
                      <span>•</span>
                      <span>Test: {new Date(plan.test_date).toLocaleDateString('de-DE')}</span>
                    </>
                  )}
                </CardDescription>
                {/* Subtle progress summary */}
                {loaded && totalStats.questions > 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    <div className="flex gap-0.5">
                      {days.map((_, i) => (
                        <div
                          key={i}
                          className={`w-1.5 h-1.5 rounded-full ${
                            dayProgress.has(i)
                              ? 'bg-primary'
                              : 'bg-muted-foreground/20'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      {totalStats.practiced}/{totalStats.total} Tage geübt • {totalStats.accuracy}% richtig
                    </span>
                  </div>
                )}
              </button>
            </CollapsibleTrigger>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="text-xs text-muted-foreground">{createdDate}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onDelete(plan.id)} aria-label={`Lernplan „${plan.topic}“ löschen`}>
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="pt-3">
            <Accordion type="single" collapsible className="w-full">
              {days.map((day, idx) => {
                const dp = dayProgress.get(idx);
                const dayAccuracy = dp && dp.totalQuestions > 0
                  ? Math.round((dp.correctAnswers / dp.totalQuestions) * 100)
                  : null;

                return (
                  <AccordionItem key={idx} value={`day-${idx}`} className="border-b-0">
                    <AccordionTrigger className="py-2 hover:no-underline">
                      <div className="flex items-center gap-3 text-left flex-1">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          dp
                            ? 'bg-primary text-primary-foreground'
                            : idx === days.length - 1
                              ? 'bg-primary/20 text-primary'
                              : 'bg-muted text-muted-foreground'
                        }`}>
                          {dp ? <CheckCircle2 className="h-4 w-4" /> : (day.day || idx + 1)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium">{day.title}</p>
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {day.estimatedMinutes} Min
                            <span className="mx-1">•</span>
                            {day.focus}
                          </p>
                        </div>
                        {dp && dayAccuracy !== null && (
                          <Badge
                            variant={dayAccuracy >= 70 ? 'default' : 'secondary'}
                            className="text-[10px] px-1.5 py-0 h-5 shrink-0"
                          >
                            {dp.correctAnswers}/{dp.totalQuestions} • {dayAccuracy}%
                          </Badge>
                        )}
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="pl-11 space-y-3">
                      {dp && (
                        <div className="flex items-center gap-2 p-2 rounded-lg bg-muted/50 border border-border/50">
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                          <p className="text-xs text-muted-foreground">
                            {dp.sessions} {dp.sessions === 1 ? 'Übungseinheit' : 'Übungseinheiten'} absolviert – {dp.correctAnswers} von {dp.totalQuestions} Aufgaben richtig ({dayAccuracy}%)
                          </p>
                        </div>
                      )}
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Lernziele
                        </p>
                        <ul className="space-y-0.5">
                          {day.goals?.map((goal, gi) => (
                            <li key={gi} className="text-sm flex items-start gap-1.5">
                              <ChevronRight className="h-3 w-3 mt-1 text-primary shrink-0" />
                              {goal}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1">
                          <BookOpen className="h-3 w-3" /> Übungen
                        </p>
                        <ul className="space-y-0.5">
                          {day.exercises?.map((ex, ei) => (
                            <li key={ei} className="text-sm flex items-start gap-1.5">
                              <span className="text-primary font-medium shrink-0">{ei + 1}.</span>
                              {ex}
                            </li>
                          ))}
                        </ul>
                      </div>
                      {day.tip && (
                        <div className="flex items-start gap-2 p-2 rounded-lg bg-primary/5 border border-primary/10">
                          <Lightbulb className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                          <p className="text-xs text-muted-foreground">{day.tip}</p>
                        </div>
                      )}
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
