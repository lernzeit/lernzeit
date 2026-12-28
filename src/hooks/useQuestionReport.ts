import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { antwortenGleich } from '@/lib/meldungen';

export type ReportReason = 
  | 'wrong_answer' 
  | 'confusing_question' 
  | 'too_hard' 
  | 'too_easy' 
  | 'duplicate'
  | 'good_question'
  | 'other';

export interface QuestionReport {
  reason: ReportReason;
  details?: string;
  question: string;
  statedAnswer: string;
  userAnswer?: string;
  explanation?: string;
  grade: number;
  subject: string;
  templateId?: string;
}

export interface UseQuestionReportReturn {
  isReporting: boolean;
  reportQuestion: (report: QuestionReport) => Promise<boolean>;
}

export function useQuestionReport(): UseQuestionReportReturn {
  const [isReporting, setIsReporting] = useState(false);
  const { user } = useAuth();

  const reportQuestion = useCallback(async (report: QuestionReport): Promise<boolean> => {
    if (!user) {
      toast.error('Bitte melde dich an, um Fragen zu melden');
      return false;
    }

    setIsReporting(true);

    try {
      console.log('📝 Submitting question report...', report.reason);

      const { error } = await supabase.from('question_feedback').insert({
        user_id: user.id,
        question_content: report.question,
        question_type: 'ai-generated',
        // Antwort = Lösung: Die Lösung kann nicht falsch sein. Der Hinweis bleibt als „Sonstiges“ erhalten.
        feedback_type: report.reason === 'wrong_answer' && antwortenGleich(report.statedAnswer, report.userAnswer) ? 'other' : report.reason,
        feedback_details: JSON.stringify({
          statedAnswer: report.statedAnswer,
          userAnswer: report.userAnswer,
          explanation: report.explanation,
          details: report.details
        }),
        category: report.subject,
        grade: report.grade,
        template_id: report.templateId
      });

      if (error) {
        console.error('Report insert error:', error);
        throw error;
      }

      console.log('✅ Question reported successfully');
      // Silent success - no toast to avoid UI clutter during gameplay
      return true;
    } catch (err) {
      console.error('❌ Failed to report question:', err);
      console.error('Meldung fehlgeschlagen');
      return false;
    } finally {
      setIsReporting(false);
    }
  }, [user]);

  return {
    isReporting,
    reportQuestion
  };
}
