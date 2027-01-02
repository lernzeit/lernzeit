export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      abwanderung_umfrage: {
        Row: {
          anlass: string
          created_at: string
          freitext: string | null
          gruende: string[]
          id: string
          plattform: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anlass: string
          created_at?: string
          freitext?: string | null
          gruende?: string[]
          id?: string
          plattform?: string | null
          user_id?: string | null
        }
        Update: {
          anlass?: string
          created_at?: string
          freitext?: string | null
          gruende?: string[]
          id?: string
          plattform?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      achievements_template: {
        Row: {
          category: Database["public"]["Enums"]["achievement_category"]
          color: string
          created_at: string
          description: string
          icon: string
          id: string
          name: string
          requirement_value: number
          reward_minutes: number
          type: Database["public"]["Enums"]["achievement_type"]
        }
        ComputedFields: never
        Insert: {
          category: Database["public"]["Enums"]["achievement_category"]
          color?: string
          created_at?: string
          description: string
          icon?: string
          id?: string
          name: string
          requirement_value: number
          reward_minutes?: number
          type: Database["public"]["Enums"]["achievement_type"]
        }
        Update: {
          category?: Database["public"]["Enums"]["achievement_category"]
          color?: string
          created_at?: string
          description?: string
          icon?: string
          id?: string
          name?: string
          requirement_value?: number
          reward_minutes?: number
          type?: Database["public"]["Enums"]["achievement_type"]
        }
        Relationships: []
      }
      ad_attribution: {
        Row: {
          anonymous_id: string | null
          converted_at: string | null
          created_at: string
          delete_after: string
          fbc: string | null
          fbclid: string | null
          fbp: string | null
          gbraid: string | null
          gclid: string | null
          id: string
          landing_path: string | null
          referrer: string | null
          reported_at: string | null
          user_id: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          wbraid: string | null
        }
        ComputedFields: never
        Insert: {
          anonymous_id?: string | null
          converted_at?: string | null
          created_at?: string
          delete_after?: string
          fbc?: string | null
          fbclid?: string | null
          fbp?: string | null
          gbraid?: string | null
          gclid?: string | null
          id?: string
          landing_path?: string | null
          referrer?: string | null
          reported_at?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          wbraid?: string | null
        }
        Update: {
          anonymous_id?: string | null
          converted_at?: string | null
          created_at?: string
          delete_after?: string
          fbc?: string | null
          fbclid?: string | null
          fbp?: string | null
          gbraid?: string | null
          gclid?: string | null
          id?: string
          landing_path?: string | null
          referrer?: string | null
          reported_at?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          wbraid?: string | null
        }
        Relationships: []
      }
      ad_settings: {
        Row: {
          id: boolean
          monthly_cap_eur: number
          note: string | null
          tags_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          monthly_cap_eur?: number
          note?: string | null
          tags_enabled?: boolean
          updated_at?: string
        }
        Update: {
          id?: boolean
          monthly_cap_eur?: number
          note?: string | null
          tags_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      admin_testkonten: {
        Row: {
          markiert_am: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          markiert_am?: string
          user_id: string
        }
        Update: {
          markiert_am?: string
          user_id?: string
        }
        Relationships: []
      }
      ads_agent_logs: {
        Row: {
          command: string
          created_at: string
          details: NonNullable<Json>
          id: string
          level: string
          message: string
          platform: string
        }
        ComputedFields: never
        Insert: {
          command: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          level?: string
          message: string
          platform?: string
        }
        Update: {
          command?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          level?: string
          message?: string
          platform?: string
        }
        Relationships: []
      }
      advent_tueren: {
        Row: {
          art: string
          avatar: string | null
          child_id: string
          geoeffnet_am: string
          jahr: number
          menge: number | null
          sticker: string | null
          tag: number
        }
        ComputedFields: never
        Insert: {
          art?: string
          avatar?: string | null
          child_id: string
          geoeffnet_am?: string
          jahr: number
          menge?: number | null
          sticker?: string | null
          tag: number
        }
        Update: {
          art?: string
          avatar?: string | null
          child_id?: string
          geoeffnet_am?: string
          jahr?: number
          menge?: number | null
          sticker?: string | null
          tag?: number
        }
        Relationships: []
      }
      agenten_laeufe: {
        Row: {
          agent: string
          beendet_am: string | null
          begonnen_am: string
          bericht: string
          id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          agent: string
          beendet_am?: string | null
          begonnen_am?: string
          bericht?: string
          id?: string
          status?: string
        }
        Update: {
          agent?: string
          beendet_am?: string | null
          begonnen_am?: string
          bericht?: string
          id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenten_laeufe_agent_fkey"
            columns: ["agent"]
            isOneToOne: false
            referencedRelation: "agenten_schalter"
            referencedColumns: ["agent"]
          },
        ]
      }
      agenten_schalter: {
        Row: {
          agent: string
          an: boolean
          aufgabe: string
          geaendert_am: string
          name: string
        }
        ComputedFields: never
        Insert: {
          agent: string
          an?: boolean
          aufgabe?: string
          geaendert_am?: string
          name: string
        }
        Update: {
          agent?: string
          an?: boolean
          aufgabe?: string
          geaendert_am?: string
          name?: string
        }
        Relationships: []
      }
      agenten_vorschlaege: {
        Row: {
          ablauf_am: string | null
          agent: string
          angaben: NonNullable<Json>
          art: string
          auftrag: string
          aufwand: string | null
          ausfuehrung: string
          auswahl: string[] | null
          bearbeitet_am: string | null
          entschieden_am: string | null
          entwurf: string | null
          ergebnis: string | null
          ergebnis_link: string | null
          erledigt_am: string | null
          erstellt_am: string
          geholt_am: string | null
          geholt_anzahl: number
          gewaehlt: string | null
          id: string
          kurz: string
          link: string | null
          notiz: string | null
          schluessel: string
          status: string
          text_final: string | null
          titel: string
          wichtig: number
        }
        ComputedFields: never
        Insert: {
          ablauf_am?: string | null
          agent: string
          angaben?: NonNullable<Json>
          art: string
          auftrag?: string
          aufwand?: string | null
          ausfuehrung: string
          auswahl?: string[] | null
          bearbeitet_am?: string | null
          entschieden_am?: string | null
          entwurf?: string | null
          ergebnis?: string | null
          ergebnis_link?: string | null
          erledigt_am?: string | null
          erstellt_am?: string
          geholt_am?: string | null
          geholt_anzahl?: number
          gewaehlt?: string | null
          id?: string
          kurz?: string
          link?: string | null
          notiz?: string | null
          schluessel: string
          status?: string
          text_final?: string | null
          titel: string
          wichtig?: number
        }
        Update: {
          ablauf_am?: string | null
          agent?: string
          angaben?: NonNullable<Json>
          art?: string
          auftrag?: string
          aufwand?: string | null
          ausfuehrung?: string
          auswahl?: string[] | null
          bearbeitet_am?: string | null
          entschieden_am?: string | null
          entwurf?: string | null
          ergebnis?: string | null
          ergebnis_link?: string | null
          erledigt_am?: string | null
          erstellt_am?: string
          geholt_am?: string | null
          geholt_anzahl?: number
          gewaehlt?: string | null
          id?: string
          kurz?: string
          link?: string | null
          notiz?: string | null
          schluessel?: string
          status?: string
          text_final?: string | null
          titel?: string
          wichtig?: number
        }
        Relationships: [
          {
            foreignKeyName: "agenten_vorschlaege_agent_fkey"
            columns: ["agent"]
            isOneToOne: false
            referencedRelation: "agenten_schalter"
            referencedColumns: ["agent"]
          },
        ]
      }
      ai_model_config: {
        Row: {
          created_at: string
          deprecation_date: string | null
          display_name: string
          fallback_models: NonNullable<Json>
          id: string
          is_active: boolean
          max_output_tokens: number | null
          notes: string | null
          primary_model: string
          provider_order: NonNullable<Json>
          provider_routing: Json | null
          temperature: number | null
          thinking_level: string | null
          updated_at: string
          use_case: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deprecation_date?: string | null
          display_name: string
          fallback_models?: NonNullable<Json>
          id?: string
          is_active?: boolean
          max_output_tokens?: number | null
          notes?: string | null
          primary_model: string
          provider_order?: NonNullable<Json>
          provider_routing?: Json | null
          temperature?: number | null
          thinking_level?: string | null
          updated_at?: string
          use_case: string
        }
        Update: {
          created_at?: string
          deprecation_date?: string | null
          display_name?: string
          fallback_models?: NonNullable<Json>
          id?: string
          is_active?: boolean
          max_output_tokens?: number | null
          notes?: string | null
          primary_model?: string
          provider_order?: NonNullable<Json>
          provider_routing?: Json | null
          temperature?: number | null
          thinking_level?: string | null
          updated_at?: string
          use_case?: string
        }
        Relationships: []
      }
      ai_model_metrics: {
        Row: {
          aborted: boolean
          cache_hit: boolean
          completion_tokens: number | null
          created_at: string
          error_type: string | null
          estimated_cost_usd: number | null
          id: string
          latency_ms: number | null
          model: string
          prompt_tokens: number | null
          provider: string
          resolved_provider: string | null
          status_code: number | null
          success: boolean
          thinking_level: string | null
          total_latency_ms: number | null
          total_tokens: number | null
          ttft_ms: number | null
          use_case: string
        }
        ComputedFields: never
        Insert: {
          aborted?: boolean
          cache_hit?: boolean
          completion_tokens?: number | null
          created_at?: string
          error_type?: string | null
          estimated_cost_usd?: number | null
          id?: string
          latency_ms?: number | null
          model: string
          prompt_tokens?: number | null
          provider: string
          resolved_provider?: string | null
          status_code?: number | null
          success?: boolean
          thinking_level?: string | null
          total_latency_ms?: number | null
          total_tokens?: number | null
          ttft_ms?: number | null
          use_case: string
        }
        Update: {
          aborted?: boolean
          cache_hit?: boolean
          completion_tokens?: number | null
          created_at?: string
          error_type?: string | null
          estimated_cost_usd?: number | null
          id?: string
          latency_ms?: number | null
          model?: string
          prompt_tokens?: number | null
          provider?: string
          resolved_provider?: string | null
          status_code?: number | null
          success?: boolean
          thinking_level?: string | null
          total_latency_ms?: number | null
          total_tokens?: number | null
          ttft_ms?: number | null
          use_case?: string
        }
        Relationships: []
      }
      ai_model_optimization_runs: {
        Row: {
          applied: boolean
          id: string
          new_model: string | null
          previous_model: string | null
          reason: string | null
          results: NonNullable<Json>
          run_at: string
          triggered_by: string
          use_case: string
          winner_cost_usd: number | null
          winner_provider: string | null
          winner_score: number | null
        }
        ComputedFields: never
        Insert: {
          applied?: boolean
          id?: string
          new_model?: string | null
          previous_model?: string | null
          reason?: string | null
          results?: NonNullable<Json>
          run_at?: string
          triggered_by?: string
          use_case: string
          winner_cost_usd?: number | null
          winner_provider?: string | null
          winner_score?: number | null
        }
        Update: {
          applied?: boolean
          id?: string
          new_model?: string | null
          previous_model?: string | null
          reason?: string | null
          results?: NonNullable<Json>
          run_at?: string
          triggered_by?: string
          use_case?: string
          winner_cost_usd?: number | null
          winner_provider?: string | null
          winner_score?: number | null
        }
        Relationships: []
      }
      ai_question_cache: {
        Row: {
          category: string
          correct_answer: NonNullable<Json>
          created_at: string
          difficulty: string
          grade: number
          hint: string | null
          id: string
          is_active: boolean
          last_served_at: string | null
          options: Json | null
          quality_checked_at: string | null
          quality_issues: string | null
          quality_model: string | null
          quality_status: string | null
          question_text: string
          question_type: string
          subject: string
          task: string | null
          times_served: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          correct_answer: NonNullable<Json>
          created_at?: string
          difficulty: string
          grade: number
          hint?: string | null
          id?: string
          is_active?: boolean
          last_served_at?: string | null
          options?: Json | null
          quality_checked_at?: string | null
          quality_issues?: string | null
          quality_model?: string | null
          quality_status?: string | null
          question_text: string
          question_type: string
          subject: string
          task?: string | null
          times_served?: number
        }
        Update: {
          category?: string
          correct_answer?: NonNullable<Json>
          created_at?: string
          difficulty?: string
          grade?: number
          hint?: string | null
          id?: string
          is_active?: boolean
          last_served_at?: string | null
          options?: Json | null
          quality_checked_at?: string | null
          quality_issues?: string | null
          quality_model?: string | null
          quality_status?: string | null
          question_text?: string
          question_type?: string
          subject?: string
          task?: string | null
          times_served?: number
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          anonymous_id: string | null
          created_at: string
          event_name: string
          gclid: string | null
          id: string
          page_path: string | null
          platform: string | null
          properties: NonNullable<Json>
          referrer: string | null
          user_id: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          anonymous_id?: string | null
          created_at?: string
          event_name: string
          gclid?: string | null
          id?: string
          page_path?: string | null
          platform?: string | null
          properties?: NonNullable<Json>
          referrer?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          anonymous_id?: string | null
          created_at?: string
          event_name?: string
          gclid?: string | null
          id?: string
          page_path?: string | null
          platform?: string | null
          properties?: NonNullable<Json>
          referrer?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: []
      }
      annual_job_runs: {
        Row: {
          job_name: string
          last_run_at: string
          last_run_year: number
          note: string | null
        }
        ComputedFields: never
        Insert: {
          job_name: string
          last_run_at?: string
          last_run_year: number
          note?: string | null
        }
        Update: {
          job_name?: string
          last_run_at?: string
          last_run_year?: number
          note?: string | null
        }
        Relationships: []
      }
      answer_verdicts: {
        Row: {
          accepted: boolean
          created_at: string
          decided_by: string
          grade: number | null
          id: string
          model: string | null
          question_text: string
          reason: string | null
          source: string
          stated_answer: string | null
          subject: string | null
          user_answer: string | null
          verdict: string
          verified_correct_answer: string | null
        }
        ComputedFields: never
        Insert: {
          accepted: boolean
          created_at?: string
          decided_by: string
          grade?: number | null
          id?: string
          model?: string | null
          question_text: string
          reason?: string | null
          source: string
          stated_answer?: string | null
          subject?: string | null
          user_answer?: string | null
          verdict: string
          verified_correct_answer?: string | null
        }
        Update: {
          accepted?: boolean
          created_at?: string
          decided_by?: string
          grade?: number | null
          id?: string
          model?: string | null
          question_text?: string
          reason?: string | null
          source?: string
          stated_answer?: string | null
          subject?: string | null
          user_answer?: string | null
          verdict?: string
          verified_correct_answer?: string | null
        }
        Relationships: []
      }
      child_settings: {
        Row: {
          biology_seconds_per_task: number
          chemistry_seconds_per_task: number
          child_id: string
          created_at: string
          english_seconds_per_task: number
          freiminuten_wochenende: number | null
          french_seconds_per_task: number
          geography_seconds_per_task: number
          german_seconds_per_task: number
          history_seconds_per_task: number
          id: string
          latin_seconds_per_task: number
          math_seconds_per_task: number
          parent_id: string
          physics_seconds_per_task: number
          reise_bonus_minuten: number
          ruhezeit_bis: number | null
          ruhezeit_von: number | null
          science_seconds_per_task: number
          screen_time_auto_release: boolean
          screen_time_base_minutes: number
          screen_time_managed: boolean
          screen_time_unlock_mode: string
          updated_at: string
          weekday_max_minutes: number
          weekend_max_minutes: number
        }
        ComputedFields: never
        Insert: {
          biology_seconds_per_task?: number
          chemistry_seconds_per_task?: number
          child_id: string
          created_at?: string
          english_seconds_per_task?: number
          freiminuten_wochenende?: number | null
          french_seconds_per_task?: number
          geography_seconds_per_task?: number
          german_seconds_per_task?: number
          history_seconds_per_task?: number
          id?: string
          latin_seconds_per_task?: number
          math_seconds_per_task?: number
          parent_id: string
          physics_seconds_per_task?: number
          reise_bonus_minuten?: number
          ruhezeit_bis?: number | null
          ruhezeit_von?: number | null
          science_seconds_per_task?: number
          screen_time_auto_release?: boolean
          screen_time_base_minutes?: number
          screen_time_managed?: boolean
          screen_time_unlock_mode?: string
          updated_at?: string
          weekday_max_minutes?: number
          weekend_max_minutes?: number
        }
        Update: {
          biology_seconds_per_task?: number
          chemistry_seconds_per_task?: number
          child_id?: string
          created_at?: string
          english_seconds_per_task?: number
          freiminuten_wochenende?: number | null
          french_seconds_per_task?: number
          geography_seconds_per_task?: number
          german_seconds_per_task?: number
          history_seconds_per_task?: number
          id?: string
          latin_seconds_per_task?: number
          math_seconds_per_task?: number
          parent_id?: string
          physics_seconds_per_task?: number
          reise_bonus_minuten?: number
          ruhezeit_bis?: number | null
          ruhezeit_von?: number | null
          science_seconds_per_task?: number
          screen_time_auto_release?: boolean
          screen_time_base_minutes?: number
          screen_time_managed?: boolean
          screen_time_unlock_mode?: string
          updated_at?: string
          weekday_max_minutes?: number
          weekend_max_minutes?: number
        }
        Relationships: []
      }
      child_subject_visibility: {
        Row: {
          child_id: string
          created_at: string
          id: string
          is_priority: boolean
          is_visible: boolean
          parent_id: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          id?: string
          is_priority?: boolean
          is_visible?: boolean
          parent_id: string
          subject: string
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          id?: string
          is_priority?: boolean
          is_visible?: boolean
          parent_id?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      code_versuche: {
        Row: {
          art: string
          created_at: string
          id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          art: string
          created_at?: string
          id?: never
          user_id: string
        }
        Update: {
          art?: string
          created_at?: string
          id?: never
          user_id?: string
        }
        Relationships: []
      }
      daily_challenges: {
        Row: {
          challenge_date: string
          challenge_params: NonNullable<Json>
          challenge_type: string
          completed_at: string | null
          created_at: string
          id: string
          is_completed: boolean
          reward_minutes: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_date?: string
          challenge_params?: NonNullable<Json>
          challenge_type: string
          completed_at?: string | null
          created_at?: string
          id?: string
          is_completed?: boolean
          reward_minutes?: number
          user_id: string
        }
        Update: {
          challenge_date?: string
          challenge_params?: NonNullable<Json>
          challenge_type?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          is_completed?: boolean
          reward_minutes?: number
          user_id?: string
        }
        Relationships: []
      }
      daily_request_summary: {
        Row: {
          created_at: string
          id: string
          request_date: string
          total_minutes_approved: number
          total_minutes_requested: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          request_date?: string
          total_minutes_approved?: number
          total_minutes_requested?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          request_date?: string
          total_minutes_approved?: number
          total_minutes_requested?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      eltern_fragen_push: {
        Row: {
          child_id: string
          gesendet_am: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          gesendet_am: string
        }
        Update: {
          child_id?: string
          gesendet_am?: string
        }
        Relationships: []
      }
      feature_idea_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          idea_id: string
          is_hidden: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          idea_id: string
          is_hidden?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          idea_id?: string
          is_hidden?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_idea_comments_idea_id_fkey"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "feature_ideas"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_idea_notifications: {
        Row: {
          created_at: string
          id: string
          idea_id: string
          payload: NonNullable<Json>
          read_at: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idea_id: string
          payload?: NonNullable<Json>
          read_at?: string | null
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          idea_id?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_idea_notifications_idea_id_fkey"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "feature_ideas"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_idea_votes: {
        Row: {
          created_at: string
          id: string
          idea_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idea_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          idea_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_idea_votes_idea_id_fkey"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "feature_ideas"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_ideas: {
        Row: {
          category: string
          comment_count: number
          created_at: string
          description: string
          duplicate_of: string | null
          id: string
          status: string
          tags: string[]
          title: string
          updated_at: string
          user_id: string
          vote_count: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          comment_count?: number
          created_at?: string
          description: string
          duplicate_of?: string | null
          id?: string
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          user_id: string
          vote_count?: number
        }
        Update: {
          category?: string
          comment_count?: number
          created_at?: string
          description?: string
          duplicate_of?: string | null
          id?: string
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          user_id?: string
          vote_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "feature_ideas_duplicate_of_fkey"
            columns: ["duplicate_of"]
            isOneToOne: false
            referencedRelation: "feature_ideas"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_analyse_laeufe: {
        Row: {
          ausloeser: string
          beendet_am: string | null
          deaktiviert: number
          feedback_anzahl: number
          geaendert: number
          gestartet_am: string
          id: string
          meldung: string | null
          neu: number
          regeln_nachher: number | null
          regeln_vorher: number | null
          status: string
        }
        ComputedFields: never
        Insert: {
          ausloeser?: string
          beendet_am?: string | null
          deaktiviert?: number
          feedback_anzahl?: number
          geaendert?: number
          gestartet_am?: string
          id?: string
          meldung?: string | null
          neu?: number
          regeln_nachher?: number | null
          regeln_vorher?: number | null
          status?: string
        }
        Update: {
          ausloeser?: string
          beendet_am?: string | null
          deaktiviert?: number
          feedback_anzahl?: number
          geaendert?: number
          gestartet_am?: string
          id?: string
          meldung?: string | null
          neu?: number
          regeln_nachher?: number | null
          regeln_vorher?: number | null
          status?: string
        }
        Relationships: []
      }
      game_sessions: {
        Row: {
          category: string | null
          correct_answers: number
          created_at: string | null
          duration_seconds: number | null
          grade: number
          id: string
          learning_plan_id: string | null
          question_source: string | null
          score: number | null
          session_date: string | null
          time_earned: number
          time_spent: number
          total_questions: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          correct_answers?: number
          created_at?: string | null
          duration_seconds?: number | null
          grade: number
          id?: string
          learning_plan_id?: string | null
          question_source?: string | null
          score?: number | null
          session_date?: string | null
          time_earned?: number
          time_spent?: number
          total_questions?: number
          user_id?: string | null
        }
        Update: {
          category?: string | null
          correct_answers?: number
          created_at?: string | null
          duration_seconds?: number | null
          grade?: number
          id?: string
          learning_plan_id?: string | null
          question_source?: string | null
          score?: number | null
          session_date?: string | null
          time_earned?: number
          time_spent?: number
          total_questions?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "game_sessions_learning_plan_id_fkey"
            columns: ["learning_plan_id"]
            isOneToOne: false
            referencedRelation: "learning_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      geraet_freigaben: {
        Row: {
          beantwortet_am: string | null
          beantwortet_von: string | null
          child_id: string
          created_at: string
          id: string
          status: string
          zweck: string
        }
        ComputedFields: never
        Insert: {
          beantwortet_am?: string | null
          beantwortet_von?: string | null
          child_id: string
          created_at?: string
          id?: string
          status?: string
          zweck: string
        }
        Update: {
          beantwortet_am?: string | null
          beantwortet_von?: string | null
          child_id?: string
          created_at?: string
          id?: string
          status?: string
          zweck?: string
        }
        Relationships: []
      }
      handysperre_freigaben: {
        Row: {
          child_id: string
          created_at: string
          notiz: string | null
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          notiz?: string | null
        }
        Update: {
          child_id?: string
          created_at?: string
          notiz?: string | null
        }
        Relationships: []
      }
      handysperre_wechsel: {
        Row: {
          an: boolean
          app_stand: number | null
          child_id: string
          grund: Json | null
          id: number
          zeit: string
        }
        ComputedFields: never
        Insert: {
          an: boolean
          app_stand?: number | null
          child_id: string
          grund?: Json | null
          id?: never
          zeit?: string
        }
        Update: {
          an?: boolean
          app_stand?: number | null
          child_id?: string
          grund?: Json | null
          id?: never
          zeit?: string
        }
        Relationships: []
      }
      handyzeit_extra: {
        Row: {
          child_id: string
          created_at: string
          gegeben_von: string | null
          id: string
          minuten: number
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          gegeben_von?: string | null
          id?: string
          minuten: number
        }
        Update: {
          child_id?: string
          created_at?: string
          gegeben_von?: string | null
          id?: string
          minuten?: number
        }
        Relationships: []
      }
      handyzeit_stand: {
        Row: {
          aktualisiert: string
          aufgebraucht: boolean
          budget: number | null
          child_id: string
          genutzt: number
          tag: string
        }
        ComputedFields: never
        Insert: {
          aktualisiert?: string
          aufgebraucht?: boolean
          budget?: number | null
          child_id: string
          genutzt?: number
          tag: string
        }
        Update: {
          aktualisiert?: string
          aufgebraucht?: boolean
          budget?: number | null
          child_id?: string
          genutzt?: number
          tag?: string
        }
        Relationships: []
      }
      handyzeit_tage: {
        Row: {
          aktualisiert: string
          aufgebraucht: boolean
          budget: number | null
          child_id: string
          genutzt: number
          platz: number
          tag: string
        }
        ComputedFields: never
        Insert: {
          aktualisiert?: string
          aufgebraucht?: boolean
          budget?: number | null
          child_id: string
          genutzt?: number
          platz: number
          tag: string
        }
        Update: {
          aktualisiert?: string
          aufgebraucht?: boolean
          budget?: number | null
          child_id?: string
          genutzt?: number
          platz?: number
          tag?: string
        }
        Relationships: []
      }
      inhalt_meldungen: {
        Row: {
          art: string
          bezug_id: string | null
          created_at: string
          id: string
          inhalt: string
          kontext: string | null
          melder_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          art: string
          bezug_id?: string | null
          created_at?: string
          id?: string
          inhalt: string
          kontext?: string | null
          melder_id: string
          status?: string
        }
        Update: {
          art?: string
          bezug_id?: string | null
          created_at?: string
          id?: string
          inhalt?: string
          kontext?: string | null
          melder_id?: string
          status?: string
        }
        Relationships: []
      }
      invitation_codes: {
        Row: {
          child_id: string | null
          code: string
          consent_given_at: string | null
          created_at: string | null
          expires_at: string
          geteilt_am: string | null
          id: string
          is_used: boolean | null
          parent_id: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          child_id?: string | null
          code: string
          consent_given_at?: string | null
          created_at?: string | null
          expires_at?: string
          id?: string
          is_used?: boolean | null
          parent_id: string
          used_at?: string | null
        }
        Update: {
          child_id?: string | null
          code?: string
          consent_given_at?: string | null
          created_at?: string | null
          expires_at?: string
          id?: string
          is_used?: boolean | null
          parent_id?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invitation_codes_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitation_codes_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ki_nutzung_tag: {
        Row: {
          anzahl: number
          art: string
          tag: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anzahl?: number
          art: string
          tag?: string
          user_id: string
        }
        Update: {
          anzahl?: number
          art?: string
          tag?: string
          user_id?: string
        }
        Relationships: []
      }
      kind_freigeschaltet: {
        Row: {
          art: string
          child_id: string
          created_at: string
          ding: string
        }
        ComputedFields: never
        Insert: {
          art: string
          child_id: string
          created_at?: string
          ding: string
        }
        Update: {
          art?: string
          child_id?: string
          created_at?: string
          ding?: string
        }
        Relationships: []
      }
      kind_hefte: {
        Row: {
          child_id: string
          fach: string
          farbe: string
          sticker: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          fach: string
          farbe?: string
          sticker?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          child_id?: string
          fach?: string
          farbe?: string
          sticker?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      kind_reise_felder: {
        Row: {
          child_id: string
          created_at: string
          fach: string
          feld: number
          quelle: string
          seite: number
          sitzung_id: string | null
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          fach: string
          feld: number
          quelle: string
          seite: number
          sitzung_id?: string | null
        }
        Update: {
          child_id?: string
          created_at?: string
          fach?: string
          feld?: number
          quelle?: string
          seite?: number
          sitzung_id?: string | null
        }
        Relationships: []
      }
      kind_reise_seiten: {
        Row: {
          bonus_minuten: number
          bunt: boolean
          child_id: string
          faltung: string
          fertig_am: string
          seite: number
        }
        ComputedFields: never
        Insert: {
          bonus_minuten?: number
          bunt?: boolean
          child_id: string
          faltung: string
          fertig_am?: string
          seite: number
        }
        Update: {
          bonus_minuten?: number
          bunt?: boolean
          child_id?: string
          faltung?: string
          fertig_am?: string
          seite?: number
        }
        Relationships: []
      }
      kind_runden_belohnung: {
        Row: {
          child_id: string
          created_at: string
          ergebnis: NonNullable<Json>
          sitzung_id: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          ergebnis: NonNullable<Json>
          sitzung_id: string
        }
        Update: {
          child_id?: string
          created_at?: string
          ergebnis?: NonNullable<Json>
          sitzung_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kind_runden_belohnung_sitzung_id_fkey"
            columns: ["sitzung_id"]
            isOneToOne: true
            referencedRelation: "game_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      kind_sticker: {
        Row: {
          child_id: string
          created_at: string
          id: string
          quelle: string
          sitzung_id: string | null
          sticker: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          id?: string
          quelle?: string
          sitzung_id?: string | null
          sticker: string
        }
        Update: {
          child_id?: string
          created_at?: string
          id?: string
          quelle?: string
          sitzung_id?: string | null
          sticker?: string
        }
        Relationships: []
      }
      kind_tinte: {
        Row: {
          bezug: string | null
          child_id: string
          created_at: string
          grund: string
          id: string
          menge: number
          sitzung_id: string | null
        }
        ComputedFields: never
        Insert: {
          bezug?: string | null
          child_id: string
          created_at?: string
          grund: string
          id?: string
          menge: number
          sitzung_id?: string | null
        }
        Update: {
          bezug?: string | null
          child_id?: string
          created_at?: string
          grund?: string
          id?: string
          menge?: number
          sitzung_id?: string | null
        }
        Relationships: []
      }
      learning_plans: {
        Row: {
          child_id: string
          child_name: string
          created_at: string
          gestartet_am: string | null
          grade: number
          id: string
          lernstoff: string | null
          parent_id: string
          plan_data: NonNullable<Json>
          status: string
          subject: string
          test_date: string | null
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          child_name?: string
          created_at?: string
          gestartet_am?: string | null
          grade: number
          id?: string
          lernstoff?: string | null
          parent_id: string
          plan_data?: NonNullable<Json>
          status?: string
          subject: string
          test_date?: string | null
          topic: string
          updated_at?: string
        }
        Update: {
          child_id?: string
          child_name?: string
          created_at?: string
          gestartet_am?: string | null
          grade?: number
          id?: string
          lernstoff?: string | null
          parent_id?: string
          plan_data?: NonNullable<Json>
          status?: string
          subject?: string
          test_date?: string | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      learning_sessions: {
        Row: {
          category: string
          correct_answers: number
          created_at: string
          grade: number
          id: string
          session_date: string
          time_earned: number
          time_spent: number
          total_questions: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          correct_answers?: number
          created_at?: string
          grade: number
          id?: string
          session_date?: string
          time_earned?: number
          time_spent?: number
          total_questions?: number
          user_id: string
        }
        Update: {
          category?: string
          correct_answers?: number
          created_at?: string
          grade?: number
          id?: string
          session_date?: string
          time_earned?: number
          time_spent?: number
          total_questions?: number
          user_id?: string
        }
        Relationships: []
      }
      mitteilung_schluessel: {
        Row: {
          aktion: string | null
          art: string
          benutzt_am: string | null
          child_id: string
          created_at: string
          gueltig_bis: string
          parent_id: string
          request_id: string | null
          schluessel_hash: string
        }
        ComputedFields: never
        Insert: {
          aktion?: string | null
          art: string
          benutzt_am?: string | null
          child_id: string
          created_at?: string
          gueltig_bis: string
          parent_id: string
          request_id?: string | null
          schluessel_hash: string
        }
        Update: {
          aktion?: string | null
          art?: string
          benutzt_am?: string | null
          child_id?: string
          created_at?: string
          gueltig_bis?: string
          parent_id?: string
          request_id?: string | null
          schluessel_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "mitteilung_schluessel_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "screen_time_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      modell_vergleich: {
        Row: {
          anbieter: string | null
          category: string
          completion_tokens: number | null
          created_at: string
          dauer_ms: number | null
          difficulty: string
          fehler: string | null
          frage: Json | null
          grade: number
          gueltig: boolean | null
          id: string
          kosten_usd: number | null
          lauf: string
          modell: string
          prompt_tokens: number | null
          pruef_grund: string | null
          pruef_modell: string | null
          pruef_ok: boolean | null
          question_type: string
          reasoning_tokens: number | null
          roh: string | null
          slot: number
          subject: string
          user_prompt: string | null
        }
        ComputedFields: never
        Insert: {
          anbieter?: string | null
          category: string
          completion_tokens?: number | null
          created_at?: string
          dauer_ms?: number | null
          difficulty: string
          fehler?: string | null
          frage?: Json | null
          grade: number
          gueltig?: boolean | null
          id?: string
          kosten_usd?: number | null
          lauf: string
          modell: string
          prompt_tokens?: number | null
          pruef_grund?: string | null
          pruef_modell?: string | null
          pruef_ok?: boolean | null
          question_type: string
          reasoning_tokens?: number | null
          roh?: string | null
          slot: number
          subject: string
          user_prompt?: string | null
        }
        Update: {
          anbieter?: string | null
          category?: string
          completion_tokens?: number | null
          created_at?: string
          dauer_ms?: number | null
          difficulty?: string
          fehler?: string | null
          frage?: Json | null
          grade?: number
          gueltig?: boolean | null
          id?: string
          kosten_usd?: number | null
          lauf?: string
          modell?: string
          prompt_tokens?: number | null
          pruef_grund?: string | null
          pruef_modell?: string | null
          pruef_ok?: boolean | null
          question_type?: string
          reasoning_tokens?: number | null
          roh?: string | null
          slot?: number
          subject?: string
          user_prompt?: string | null
        }
        Relationships: []
      }
      nachfrage_antworten: {
        Row: {
          grund: string
          id: string
          tag: string
        }
        ComputedFields: never
        Insert: {
          grund: string
          id?: string
          tag?: string
        }
        Update: {
          grund?: string
          id?: string
          tag?: string
        }
        Relationships: []
      }
      nachfrage_versand: {
        Row: {
          created_at: string
          fehler: string | null
          onesignal_id: string | null
          status: string
          stufe: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fehler?: string | null
          onesignal_id?: string | null
          status?: string
          stufe: string
          user_id: string
        }
        Update: {
          created_at?: string
          fehler?: string | null
          onesignal_id?: string | null
          status?: string
          stufe?: string
          user_id?: string
        }
        Relationships: []
      }
      notfall_entsperrungen: {
        Row: {
          child_id: string
          created_at: string
          genutzt_am: string
          id: string
          minuten: number | null
          zweck: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          genutzt_am?: string
          id?: string
          minuten?: number | null
          zweck: string
        }
        Update: {
          child_id?: string
          created_at?: string
          genutzt_am?: string
          id?: string
          minuten?: number | null
          zweck?: string
        }
        Relationships: []
      }
      notfall_schluessel: {
        Row: {
          ausgeliefert_am: string | null
          child_id: string
          created_at: string
          schluessel: string
        }
        ComputedFields: never
        Insert: {
          ausgeliefert_am?: string | null
          child_id: string
          created_at?: string
          schluessel?: string
        }
        Update: {
          ausgeliefert_am?: string | null
          child_id?: string
          created_at?: string
          schluessel?: string
        }
        Relationships: []
      }
      parent_child_relationships: {
        Row: {
          child_id: string | null
          created_at: string | null
          id: string
          parent_id: string | null
        }
        ComputedFields: never
        Insert: {
          child_id?: string | null
          created_at?: string | null
          id?: string
          parent_id?: string | null
        }
        Update: {
          child_id?: string | null
          created_at?: string | null
          id?: string
          parent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parent_child_relationships_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_child_relationships_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_feedback: {
        Row: {
          admin_note: string | null
          app_version: string | null
          category: string
          contact_email: string | null
          created_at: string
          id: string
          is_tester_feedback: boolean
          message: string
          platform: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          app_version?: string | null
          category: string
          contact_email?: string | null
          created_at?: string
          id?: string
          is_tester_feedback?: boolean
          message: string
          platform?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_note?: string | null
          app_version?: string | null
          category?: string
          contact_email?: string | null
          created_at?: string
          id?: string
          is_tester_feedback?: boolean
          message?: string
          platform?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      parent_link_reminders: {
        Row: {
          id: string
          sent_at: string
          stage: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          sent_at?: string
          stage: number
          user_id: string
        }
        Update: {
          id?: string
          sent_at?: string
          stage?: number
          user_id?: string
        }
        Relationships: []
      }
      premium_grants: {
        Row: {
          created_at: string
          id: string
          months: number
          reason: string
          source_ref: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          months: number
          reason: string
          source_ref?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          months?: number
          reason?: string
          source_ref?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          anfrage_erinnerung: boolean
          app_stand: number | null
          avatar_color: string | null
          avatar_id: string | null
          created_at: string | null
          daily_push_enabled: boolean
          daily_summary_hour: number
          founding_family_at: string | null
          grade: number | null
          id: string
          is_founding_family: boolean
          klecksi: string | null
          last_platform: string | null
          last_platform_at: string | null
          last_rating_prompt_at: string | null
          learning_reminder_hour: number
          name: string | null
          rating_prompt_response: string | null
          referral_announce_sent_at: string | null
          role: string | null
          role_locked: boolean
          updated_at: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          anfrage_erinnerung?: boolean
          app_stand?: number | null
          avatar_color?: string | null
          avatar_id?: string | null
          created_at?: string | null
          daily_push_enabled?: boolean
          daily_summary_hour?: number
          founding_family_at?: string | null
          grade?: number | null
          id: string
          is_founding_family?: boolean
          klecksi?: string | null
          last_platform?: string | null
          last_platform_at?: string | null
          last_rating_prompt_at?: string | null
          learning_reminder_hour?: number
          name?: string | null
          rating_prompt_response?: string | null
          referral_announce_sent_at?: string | null
          role?: string | null
          role_locked?: boolean
          updated_at?: string | null
          username?: string | null
        }
        Update: {
          anfrage_erinnerung?: boolean
          app_stand?: number | null
          avatar_color?: string | null
          avatar_id?: string | null
          created_at?: string | null
          daily_push_enabled?: boolean
          daily_summary_hour?: number
          founding_family_at?: string | null
          grade?: number | null
          id?: string
          is_founding_family?: boolean
          klecksi?: string | null
          last_platform?: string | null
          last_platform_at?: string | null
          last_rating_prompt_at?: string | null
          learning_reminder_hour?: number
          name?: string | null
          rating_prompt_response?: string | null
          referral_announce_sent_at?: string | null
          role?: string | null
          role_locked?: boolean
          updated_at?: string | null
          username?: string | null
        }
        Relationships: []
      }
      prompt_rules: {
        Row: {
          created_at: string
          deactivated_at: string | null
          deaktiviert_grund: string | null
          grade_max: number | null
          grade_min: number | null
          id: string
          is_active: boolean
          manuell: boolean
          rule_text: string
          source_feedback_count: number
          source_feedback_ids: string[]
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deactivated_at?: string | null
          deaktiviert_grund?: string | null
          grade_max?: number | null
          grade_min?: number | null
          id?: string
          is_active?: boolean
          manuell?: boolean
          rule_text: string
          source_feedback_count?: number
          source_feedback_ids?: string[]
          subject?: string | null
        }
        Update: {
          created_at?: string
          deactivated_at?: string | null
          deaktiviert_grund?: string | null
          grade_max?: number | null
          grade_min?: number | null
          id?: string
          is_active?: boolean
          manuell?: boolean
          rule_text?: string
          source_feedback_count?: number
          source_feedback_ids?: string[]
          subject?: string | null
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          created_at: string
          id: string
          platform: string
          player_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          platform: string
          player_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          platform?: string
          player_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      question_category_mix: {
        Row: {
          grade: number
          id: string
          subject: string
          theory_percentage: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          grade: number
          id?: string
          subject: string
          theory_percentage?: number
          updated_at?: string
        }
        Update: {
          grade?: number
          id?: string
          subject?: string
          theory_percentage?: number
          updated_at?: string
        }
        Relationships: []
      }
      question_feedback: {
        Row: {
          analyzed_at: string | null
          category: string
          created_at: string
          feedback_details: string | null
          feedback_type: string
          grade: number
          id: string
          question_content: string
          question_type: string
          template_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analyzed_at?: string | null
          category: string
          created_at?: string
          feedback_details?: string | null
          feedback_type: string
          grade: number
          id?: string
          question_content: string
          question_type: string
          template_id?: string | null
          user_id: string
        }
        Update: {
          analyzed_at?: string | null
          category?: string
          created_at?: string
          feedback_details?: string | null
          feedback_type?: string
          grade?: number
          id?: string
          question_content?: string
          question_type?: string
          template_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_milestones: {
        Row: {
          milestone: number
          reached_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          milestone: number
          reached_at?: string
          user_id: string
        }
        Update: {
          milestone?: number
          reached_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          activated_at: string | null
          blocked_reason: string | null
          created_at: string
          id: string
          paid_at: string | null
          referee_id: string
          referrer_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          blocked_reason?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          referee_id: string
          referrer_id: string
          status?: string
        }
        Update: {
          activated_at?: string | null
          blocked_reason?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          referee_id?: string
          referrer_id?: string
          status?: string
        }
        Relationships: []
      }
      revenuecat_events: {
        Row: {
          ablauf_am: string | null
          empfangen_am: string
          ergebnis: string | null
          gekauft_am: string | null
          id: string
          kuendigungsgrund: string | null
          periode: string | null
          produkt: string | null
          store: string | null
          typ: string
          umgebung: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ablauf_am?: string | null
          empfangen_am?: string
          ergebnis?: string | null
          gekauft_am?: string | null
          id: string
          kuendigungsgrund?: string | null
          periode?: string | null
          produkt?: string | null
          store?: string | null
          typ: string
          umgebung?: string | null
          user_id?: string | null
        }
        Update: {
          ablauf_am?: string | null
          empfangen_am?: string
          ergebnis?: string | null
          gekauft_am?: string | null
          id?: string
          kuendigungsgrund?: string | null
          periode?: string | null
          produkt?: string | null
          store?: string | null
          typ?: string
          umgebung?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      review_queue: {
        Row: {
          correct_answer: NonNullable<Json>
          created_at: string
          grade: number
          hint: string | null
          id: string
          is_retired: boolean
          max_reviews: number
          next_review_at: string
          options: Json | null
          question_text: string
          question_type: string
          review_count: number
          subject: string
          updated_at: string
          user_id: string
          was_reported: boolean
        }
        ComputedFields: never
        Insert: {
          correct_answer: NonNullable<Json>
          created_at?: string
          grade: number
          hint?: string | null
          id?: string
          is_retired?: boolean
          max_reviews?: number
          next_review_at?: string
          options?: Json | null
          question_text: string
          question_type: string
          review_count?: number
          subject: string
          updated_at?: string
          user_id: string
          was_reported?: boolean
        }
        Update: {
          correct_answer?: NonNullable<Json>
          created_at?: string
          grade?: number
          hint?: string | null
          id?: string
          is_retired?: boolean
          max_reviews?: number
          next_review_at?: string
          options?: Json | null
          question_text?: string
          question_type?: string
          review_count?: number
          subject?: string
          updated_at?: string
          user_id?: string
          was_reported?: boolean
        }
        Relationships: []
      }
      screen_time_requests: {
        Row: {
          abmachung_id: string | null
          abmachung_tag: string | null
          aufgabe: string | null
          child_id: string
          created_at: string
          earned_minutes: number
          erinnert_am: string | null
          expires_at: string
          id: string
          parent_id: string
          parent_response: string | null
          request_message: string | null
          requested_minutes: number
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          abmachung_id?: string | null
          abmachung_tag?: string | null
          aufgabe?: string | null
          child_id: string
          created_at?: string
          earned_minutes: number
          erinnert_am?: string | null
          expires_at?: string
          id?: string
          parent_id: string
          parent_response?: string | null
          request_message?: string | null
          requested_minutes: number
          responded_at?: string | null
          status?: string
        }
        Update: {
          abmachung_id?: string | null
          abmachung_tag?: string | null
          aufgabe?: string | null
          child_id?: string
          created_at?: string
          earned_minutes?: number
          erinnert_am?: string | null
          expires_at?: string
          id?: string
          parent_id?: string
          parent_response?: string | null
          request_message?: string | null
          requested_minutes?: number
          responded_at?: string | null
          status?: string
        }
        Relationships: []
      }
      screen_time_unlocks: {
        Row: {
          child_id: string
          created_at: string
          expires_at: string
          id: string
          minutes: number
          request_id: string | null
          source: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          expires_at: string
          id?: string
          minutes: number
          request_id?: string | null
          source: string
          starts_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          minutes?: number
          request_id?: string | null
          source?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "screen_time_unlocks_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "screen_time_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_mail_versand: {
        Row: {
          art: string
          bezug: string
          created_at: string
          fehler: string | null
          id: string
          onesignal_id: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          art: string
          bezug?: string
          created_at?: string
          fehler?: string | null
          id?: string
          onesignal_id?: string | null
          status?: string
          user_id: string
        }
        Update: {
          art?: string
          bezug?: string
          created_at?: string
          fehler?: string | null
          id?: string
          onesignal_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      shield_attempts: {
        Row: {
          attempted_at: string
          child_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          attempted_at: string
          child_id: string
          created_at?: string
          id?: string
        }
        Update: {
          attempted_at?: string
          child_id?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      signup_attempts: {
        Row: {
          created_at: string
          id: string
          origin_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          origin_hash: string
        }
        Update: {
          created_at?: string
          id?: string
          origin_hash?: string
        }
        Relationships: []
      }
      social_beitraege: {
        Row: {
          anlass: string
          buffer_ids: NonNullable<Json>
          erstellt_am: string
          fehler: string | null
          format: string
          geholt_am: string | null
          geplant_fuer: string
          gepostet_am: string | null
          id: string
          kanaele: string[]
          kennzahlen: NonNullable<Json>
          kennzahlen_am: string | null
          links: NonNullable<Json>
          medien: NonNullable<Json>
          schluessel: string
          status: string
          text: string
          thema: string
          zielgruppe: string
        }
        ComputedFields: never
        Insert: {
          anlass?: string
          buffer_ids?: NonNullable<Json>
          erstellt_am?: string
          fehler?: string | null
          format: string
          geholt_am?: string | null
          geplant_fuer: string
          gepostet_am?: string | null
          id?: string
          kanaele?: string[]
          kennzahlen?: NonNullable<Json>
          kennzahlen_am?: string | null
          links?: NonNullable<Json>
          medien: NonNullable<Json>
          schluessel: string
          status?: string
          text: string
          thema: string
          zielgruppe: string
        }
        Update: {
          anlass?: string
          buffer_ids?: NonNullable<Json>
          erstellt_am?: string
          fehler?: string | null
          format?: string
          geholt_am?: string | null
          geplant_fuer?: string
          gepostet_am?: string | null
          id?: string
          kanaele?: string[]
          kennzahlen?: NonNullable<Json>
          kennzahlen_am?: string | null
          links?: NonNullable<Json>
          medien?: NonNullable<Json>
          schluessel?: string
          status?: string
          text?: string
          thema?: string
          zielgruppe?: string
        }
        Relationships: []
      }
      social_trends: {
        Row: {
          erstellt_am: string
          gesehen_am: string
          id: string
          kanal: string
          link: string | null
          machart: string
          reichweite: string
          thema: string
          warum: string
          zielgruppe: string
        }
        ComputedFields: never
        Insert: {
          erstellt_am?: string
          gesehen_am?: string
          id?: string
          kanal: string
          link?: string | null
          machart?: string
          reichweite?: string
          thema: string
          warum?: string
          zielgruppe: string
        }
        Update: {
          erstellt_am?: string
          gesehen_am?: string
          id?: string
          kanal?: string
          link?: string | null
          machart?: string
          reichweite?: string
          thema?: string
          warum?: string
          zielgruppe?: string
        }
        Relationships: []
      }
      sperre_anfrage_schluessel: {
        Row: {
          child_id: string
          created_at: string
          schluessel: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          schluessel?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          schluessel?: string
        }
        Relationships: []
      }
      streak_meilensteine: {
        Row: {
          child_id: string
          gesendet_am: string
          id: string
          streak: number
        }
        ComputedFields: never
        Insert: {
          child_id: string
          gesendet_am?: string
          id?: string
          streak: number
        }
        Update: {
          child_id?: string
          gesendet_am?: string
          id?: string
          streak?: number
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          bezahlt_seit: string | null
          cancel_at: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          plan: string
          quelle: string | null
          status: string
          store: string | null
          store_produkt: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          trial_end: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bezahlt_seit?: string | null
          cancel_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan?: string
          quelle?: string | null
          status?: string
          store?: string | null
          store_produkt?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_end?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          bezahlt_seit?: string | null
          cancel_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan?: string
          quelle?: string | null
          status?: string
          store?: string | null
          store_produkt?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_end?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      suchzahlen: {
        Row: {
          bis: string
          daten: NonNullable<Json>
          erstellt_am: string
          id: string
          quelle: string
          von: string
        }
        ComputedFields: never
        Insert: {
          bis: string
          daten: NonNullable<Json>
          erstellt_am?: string
          id?: string
          quelle: string
          von: string
        }
        Update: {
          bis?: string
          daten?: NonNullable<Json>
          erstellt_am?: string
          id?: string
          quelle?: string
          von?: string
        }
        Relationships: []
      }
      support_postfach_protokoll: {
        Row: {
          aktion: string
          an: string | null
          betreff: string | null
          created_at: string
          gesendet_id: string | null
          id: string
          message_id: string
          text: string | null
          uid: number | null
        }
        ComputedFields: never
        Insert: {
          aktion: string
          an?: string | null
          betreff?: string | null
          created_at?: string
          gesendet_id?: string | null
          id?: string
          message_id: string
          text?: string | null
          uid?: number | null
        }
        Update: {
          aktion?: string
          an?: string | null
          betreff?: string | null
          created_at?: string
          gesendet_id?: string | null
          id?: string
          message_id?: string
          text?: string | null
          uid?: number | null
        }
        Relationships: []
      }
      tester_codes: {
        Row: {
          code: string
          created_at: string
          is_active: boolean
          max_uses: number
          uses: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          is_active?: boolean
          max_uses?: number
          uses?: number
        }
        Update: {
          code?: string
          created_at?: string
          is_active?: boolean
          max_uses?: number
          uses?: number
        }
        Relationships: []
      }
      user_achievements: {
        Row: {
          achievement_id: string
          created_at: string
          current_progress: number
          earned_at: string
          id: string
          is_completed: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achievement_id: string
          created_at?: string
          current_progress?: number
          earned_at?: string
          id?: string
          is_completed?: boolean
          user_id: string
        }
        Update: {
          achievement_id?: string
          created_at?: string
          current_progress?: number
          earned_at?: string
          id?: string
          is_completed?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_achievements_achievement_id_fkey"
            columns: ["achievement_id"]
            isOneToOne: false
            referencedRelation: "achievements_template"
            referencedColumns: ["id"]
          },
        ]
      }
      user_difficulty_profiles: {
        Row: {
          category: string
          created_at: string | null
          current_level: number
          grade: number
          id: string
          last_updated: string | null
          learning_velocity: number
          mastery_score: number
          strengths: string[] | null
          user_id: string
          weaknesses: string[] | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string | null
          current_level?: number
          grade: number
          id?: string
          last_updated?: string | null
          learning_velocity?: number
          mastery_score?: number
          strengths?: string[] | null
          user_id: string
          weaknesses?: string[] | null
        }
        Update: {
          category?: string
          created_at?: string | null
          current_level?: number
          grade?: number
          id?: string
          last_updated?: string | null
          learning_velocity?: number
          mastery_score?: number
          strengths?: string[] | null
          user_id?: string
          weaknesses?: string[] | null
        }
        Relationships: []
      }
      user_earned_minutes: {
        Row: {
          created_at: string
          earned_at: string
          id: string
          minutes_earned: number
          minutes_remaining: number | null
          minutes_requested: number
          session_id: string
          session_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          earned_at?: string
          id?: string
          minutes_earned?: number
          minutes_remaining?: never
          minutes_requested?: number
          session_id: string
          session_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          earned_at?: string
          id?: string
          minutes_earned?: number
          minutes_remaining?: never
          minutes_requested?: number
          session_id?: string
          session_type?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_streak_states: {
        Row: {
          created_at: string
          id: string
          last_activity_date: string | null
          last_push_sent_date: string | null
          last_reactivated_at: string | null
          status: string
          streak_value: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_activity_date?: string | null
          last_push_sent_date?: string | null
          last_reactivated_at?: string | null
          status?: string
          streak_value?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_activity_date?: string | null
          last_push_sent_date?: string | null
          last_reactivated_at?: string | null
          status?: string
          streak_value?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vertragserklaerungen: {
        Row: {
          bearbeitet_am: string | null
          bestaetigung_fehler: string | null
          bestaetigung_gesendet_am: string | null
          eingegangen_am: string
          email: string
          erklaerung: string
          grund: string | null
          id: string
          kuendigungsart: string | null
          name: string
          notiz: string | null
          nutzer_id: string | null
          vertrag: string
          zum: string | null
        }
        ComputedFields: never
        Insert: {
          bearbeitet_am?: string | null
          bestaetigung_fehler?: string | null
          bestaetigung_gesendet_am?: string | null
          eingegangen_am?: string
          email: string
          erklaerung: string
          grund?: string | null
          id?: string
          kuendigungsart?: string | null
          name: string
          notiz?: string | null
          nutzer_id?: string | null
          vertrag: string
          zum?: string | null
        }
        Update: {
          bearbeitet_am?: string | null
          bestaetigung_fehler?: string | null
          bestaetigung_gesendet_am?: string | null
          eingegangen_am?: string
          email?: string
          erklaerung?: string
          grund?: string | null
          id?: string
          kuendigungsart?: string | null
          name?: string
          notiz?: string | null
          nutzer_id?: string | null
          vertrag?: string
          zum?: string | null
        }
        Relationships: []
      }
      vorlesen_tag: {
        Row: {
          anzahl: number
          tag: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anzahl?: number
          tag: string
          user_id: string
        }
        Update: {
          anzahl?: number
          tag?: string
          user_id?: string
        }
        Relationships: []
      }
      werbe_conversions: {
        Row: {
          gemeldet_am: string
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          gemeldet_am?: string
          transaction_id?: string
          user_id: string
        }
        Update: {
          gemeldet_am?: string
          transaction_id?: string
          user_id?: string
        }
        Relationships: []
      }
      zz_claude_testfotos: {
        Row: {
          daten: string | null
          name: string | null
          teil: number | null
        }
        ComputedFields: never
        Insert: {
          daten?: string | null
          name?: string | null
          teil?: number | null
        }
        Update: {
          daten?: string | null
          name?: string | null
          teil?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      ads_funnel: {
        Row: {
          angemeldet_am: string | null
          attribution_id: string | null
          gelernt_in_woche_1: boolean | null
          kampagne: string | null
          kind_verknuepft: boolean | null
          klick_am: string | null
          plattform: string | null
          quelle: string | null
          user_id: string | null
          zahlt: boolean | null
        }
        ComputedFields: never
        Insert: {
          angemeldet_am?: string | null
          attribution_id?: string | null
          gelernt_in_woche_1?: never
          kampagne?: never
          kind_verknuepft?: never
          klick_am?: string | null
          plattform?: never
          quelle?: never
          user_id?: string | null
          zahlt?: never
        }
        Update: {
          angemeldet_am?: string | null
          attribution_id?: string | null
          gelernt_in_woche_1?: never
          kampagne?: never
          kind_verknuepft?: never
          klick_am?: string | null
          plattform?: never
          quelle?: never
          user_id?: string | null
          zahlt?: never
        }
        Relationships: []
      }
      ads_funnel_summary: {
        Row: {
          anmeldungen: number | null
          erste_anmeldung: string | null
          gelernt_woche_1: number | null
          kampagne: string | null
          letzte_anmeldung: string | null
          mit_kind: number | null
          plattform: string | null
          zahlende_abos: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      rolle_frage_zeigen: { Args: never; Returns: boolean }
      rolle_zu_eltern: { Args: never; Returns: boolean }
      abmachung_anlegen: {
        Args: { p_kind: string; p_minuten: number; p_titel: string; p_wochentage?: number[] | null }
        Returns: Json
      }
      abmachung_beenden: { Args: { p_id: string }; Returns: boolean }
      abmachung_erledigt: { Args: { p_id: string }; Returns: Json }
      abmachungen_des_kindes: { Args: { p_kind: string }; Returns: Json }
      admin_marketing_kanaele: {
        Args: { p_tage: number }
        Returns: {
          anzeige: string
          besucher: number
          demo_starts: number
          kampagne: string
          kanal: string
          medium: string
          registrierung_begonnen: number
          registrierung_klicks: number
          seitenaufrufe: number
        }[]
      }
      admin_marketing_kanalbericht: {
        Args: { p_tage: number }
        Returns: {
          anzeige: string
          besucher: number
          demo_starts: number
          kampagne: string
          kanal: string
          medium: string
          registrierung_begonnen: number
          registrierung_klicks: number
          seitenaufrufe: number
          store_klicks: number
        }[]
      }
      admin_marketing_verlauf: {
        Args: { p_anzahl: number; p_raster: string }
        Returns: {
          erstoeffnungen_android: number
          erstoeffnungen_ios: number
          periode: string
          registrierung_klicks: number
          registrierungen_eltern: number
          registrierungen_kinder: number
          store_klicks_android: number
          store_klicks_ios: number
          website_aufrufe: number
          website_besucher: number
        }[]
      }
      admin_marketing_zeitreihe: {
        Args: { p_anzahl: number; p_raster: string }
        Returns: {
          erstoeffnungen_android: number
          erstoeffnungen_ios: number
          periode: string
          registrierung_klicks: number
          registrierungen_eltern: number
          registrierungen_kinder: number
          website_aufrufe: number
          website_besucher: number
        }[]
      }
      admin_nutzung_familien: {
        Args: Record<PropertyKey, never>
        Returns: {
          abo_quelle: string
          abo_status: string
          anfragen_28: number
          art: string
          eltern_tage_14: number
          eltern_zuletzt: string
          email: string
          erste_runde: string
          freigaben_28: number
          id: string
          kauf_begonnen: boolean
          kinder: number
          kinder_mit_runden: number
          lernminuten_28: number
          lerntage_14: number
          lerntage_28: number
          lerntage_7: number
          letzte_runde: string
          name: string
          paywall_gesehen: boolean
          plattform: string
          registriert_am: string
          runden_28: number
          testkonto: boolean
          testkonto_grund: string
          testphase_ende: string
        }[]
      }
      admin_nutzung_kohorten: {
        Args: { p_ohne_test: boolean; p_wochen: number }
        Returns: {
          aktiv: number[]
          kinder: number
          kohorte: string
        }[]
      }
      admin_nutzung_verlauf: {
        Args: { p_ohne_test: boolean; p_tage: number }
        Returns: {
          eltern_aktiv: number
          eltern_aktiv_7t: number
          kinder_aktiv: number
          kinder_aktiv_7t: number
          runden: number
          tag: string
        }[]
      }
      admin_registrierungs_trichter: {
        Args: { p_tage?: number }
        Returns: Json
      }
      admin_testkonto_setzen: {
        Args: { p_test: boolean; p_user: string }
        Returns: undefined
      }
      advent_avatar: { Args: { p_tuer: number }; Returns: string }
      advent_jahr: { Args: { p_tag: string }; Returns: number }
      advent_offen_bis: { Args: { p_tag: string }; Returns: number }
      advent_runde: {
        Args: { p_gesamt: number; p_richtig: number; p_tag: number }
        Returns: Json
      }
      advent_runde_werten: {
        Args: {
          p_gesamt: number
          p_heute: string
          p_kind: string
          p_richtig: number
          p_tag: number
        }
        Returns: Json
      }
      advent_sticker: { Args: { p_tuer: number }; Returns: string }
      advent_ueberraschung: {
        Args: { p_tuer: number }
        Returns: {
          art: string
          ding: string
          menge: number
        }[]
      }
      agent_abwanderung: { Args: { p_ab?: string }; Returns: Json }
      agent_auftraege: {
        Args: { p_agent: string; p_hoechstens?: number }
        Returns: Json
      }
      agent_beitraege_holen: { Args: { p_stunden?: number }; Returns: Json }
      agent_beitrag: { Args: { p: Json }; Returns: Json }
      agent_beitrag_melden: {
        Args: { p: Json; p_id: string }
        Returns: boolean
      }
      agent_ende: {
        Args: { p_bericht: string; p_lauf: string; p_ok: boolean }
        Returns: boolean
      }
      agent_erlaubt: { Args: { p_agent: string }; Returns: boolean }
      agent_lage: { Args: Record<PropertyKey, never>; Returns: Json }
      agent_melden: {
        Args: {
          p_ergebnis: string
          p_id: string
          p_link?: string
          p_ok: boolean
        }
        Returns: boolean
      }
      agent_nachfrage_antwort: { Args: { p_grund: string }; Returns: boolean }
      agent_start: { Args: { p_agent: string }; Returns: Json }
      agent_suche: { Args: { p_anzahl?: number }; Returns: Json }
      agent_trend: { Args: { p: Json }; Returns: boolean }
      agent_vorschlagen: { Args: { p: Json }; Returns: Json }
      agenten_abwanderung: { Args: { p_ab?: string }; Returns: Json }
      agenten_bearbeiten: {
        Args: {
          p_auftrag?: string
          p_entwurf?: string
          p_id: string
          p_kurz?: string
          p_titel?: string
          p_wichtig?: number
        }
        Returns: {
          ablauf_am: string | null
          agent: string
          angaben: NonNullable<Json>
          art: string
          auftrag: string
          aufwand: string | null
          ausfuehrung: string
          auswahl: string[] | null
          bearbeitet_am: string | null
          entschieden_am: string | null
          entwurf: string | null
          ergebnis: string | null
          ergebnis_link: string | null
          erledigt_am: string | null
          erstellt_am: string
          geholt_am: string | null
          geholt_anzahl: number
          gewaehlt: string | null
          id: string
          kurz: string
          link: string | null
          notiz: string | null
          schluessel: string
          status: string
          text_final: string | null
          titel: string
          wichtig: number
        }
        SetofOptions: {
          from: "*"
          to: "agenten_vorschlaege"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      agenten_beauftragen: {
        Args: { p_agent: string; p_auftrag: string; p_titel: string }
        Returns: {
          ablauf_am: string | null
          agent: string
          angaben: NonNullable<Json>
          art: string
          auftrag: string
          aufwand: string | null
          ausfuehrung: string
          auswahl: string[] | null
          bearbeitet_am: string | null
          entschieden_am: string | null
          entwurf: string | null
          ergebnis: string | null
          ergebnis_link: string | null
          erledigt_am: string | null
          erstellt_am: string
          geholt_am: string | null
          geholt_anzahl: number
          gewaehlt: string | null
          id: string
          kurz: string
          link: string | null
          notiz: string | null
          schluessel: string
          status: string
          text_final: string | null
          titel: string
          wichtig: number
        }
        SetofOptions: {
          from: "*"
          to: "agenten_vorschlaege"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      agenten_entscheiden: {
        Args: {
          p_gewaehlt?: string
          p_id: string
          p_notiz?: string
          p_text?: string
          p_wahl: string
        }
        Returns: {
          ablauf_am: string | null
          agent: string
          angaben: NonNullable<Json>
          art: string
          auftrag: string
          aufwand: string | null
          ausfuehrung: string
          auswahl: string[] | null
          bearbeitet_am: string | null
          entschieden_am: string | null
          entwurf: string | null
          ergebnis: string | null
          ergebnis_link: string | null
          erledigt_am: string | null
          erstellt_am: string
          geholt_am: string | null
          geholt_anzahl: number
          gewaehlt: string | null
          id: string
          kurz: string
          link: string | null
          notiz: string | null
          schluessel: string
          status: string
          text_final: string | null
          titel: string
          wichtig: number
        }
        SetofOptions: {
          from: "*"
          to: "agenten_vorschlaege"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      agenten_schalten: {
        Args: { p_agent: string; p_an: boolean }
        Returns: {
          agent: string
          an: boolean
          aufgabe: string
          geaendert_am: string
          name: string
        }
        SetofOptions: {
          from: "*"
          to: "agenten_schalter"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      anfrage_anlegen: {
        Args: {
          p_eltern: string
          p_kind: string
          p_minuten: number
          p_nachricht: string
          p_tag_ab: string
          p_verdient: number
        }
        Returns: {
          child_id: string
          created_at: string
          earned_minutes: number
          expires_at: string
          id: string
          parent_id: string
          parent_response: string | null
          request_message: string | null
          requested_minutes: number
          responded_at: string | null
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "screen_time_requests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      app_stand_melden: { Args: { p_stand: number }; Returns: undefined }
      apply_premium_grant: {
        Args: {
          p_months: number
          p_reason: string
          p_source_ref?: string
          p_user_id: string
        }
        Returns: undefined
      }
      avatar_preis: { Args: { p_avatar: string }; Returns: number }
      avatar_saison: { Args: { p_avatar: string }; Returns: string }
      bin_elternteil: { Args: Record<PropertyKey, never>; Returns: boolean }
      cap_referral_grant: {
        Args: { p_requested: number; p_user_id: string }
        Returns: number
      }
      claim_annual_job: {
        Args: { p_job_name: string; p_year: number }
        Returns: boolean
      }
      claim_approved_time: {
        Args: { p_request_id: string }
        Returns: {
          expires_at: string
          minutes: number
          unlock_id: string
        }[]
      }
      claim_base_time: {
        Args: Record<PropertyKey, never>
        Returns: {
          expires_at: string
          minutes: number
          unlock_id: string
        }[]
      }
      claim_facts: { Args: Record<PropertyKey, never>; Returns: Json }
      claim_invitation_code: {
        Args: { claiming_child_id: string; code_to_claim: string }
        Returns: Json
      }
      einladung_geteilt: { Args: { p_code: string }; Returns: undefined }
      cleanup_expired_codes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_screen_time_requests: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      code_versuche_erschoepft: { Args: { p_art: string }; Returns: boolean }
      eltern_des_kindes: {
        Args: { p_kind: string }
        Returns: {
          ich: boolean
          id: string
          name: string
          seit: string
          trennbar: boolean
        }[]
      }
      eltern_namen: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
          role: string
        }[]
      }
      eltern_stufen: {
        Args: Record<PropertyKey, never>
        Returns: {
          hinweis: boolean
          plattform: string
          registriert_am: string
          seit: string
          stufe: string
          user_id: string
        }[]
      }
      elternteil_trennen: {
        Args: { p_elternteil: string; p_kind: string }
        Returns: boolean
      }
      extrazeit_geben: {
        Args: { p_child: string; p_minuten: number }
        Returns: string
      }
      forget_ad_attribution: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      funnel_report: {
        Args: { p_tage?: number }
        Returns: {
          abos: number
          besucher_zielseite: number
          bezahlschranke: number
          bezahlvorgang: number
          einladungscodes: number
          elternkonten: number
          erste_lernsitzung: number
          formular_geoeffnet: number
          kinder_verknuepft: number
          tag: string
        }[]
      }
      generate_invitation_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_referral_code: { Args: { p_user_id: string }; Returns: string }
      geraet_freigabe_anfragen: { Args: { p_zweck: string }; Returns: string }
      geraet_freigabe_beantworten: {
        Args: { p_erlauben: boolean; p_id: string }
        Returns: string
      }
      get_ai_latency_summary: {
        Args: { p_days?: number }
        Returns: {
          abort_rate: number
          cache_hit_rate: number
          latency_p50: number
          latency_p95: number
          provider: string
          total_calls: number
          ttft_p50: number
          ttft_p95: number
          use_case: string
        }[]
      }
      get_ai_model_metrics_summary: {
        Args: { p_since?: string; p_use_case?: string }
        Returns: {
          avg_latency_ms: number
          error_calls: number
          model: string
          p95_latency_ms: number
          provider: string
          success_calls: number
          success_rate: number
          total_calls: number
          total_completion_tokens: number
          total_cost_usd: number
          total_prompt_tokens: number
          use_case: string
        }[]
      }
      get_cache_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          avg_times_served: number
          grade: number
          last_added_at: string
          subject: string
          total_questions: number
        }[]
      }
      get_children_platforms: {
        Args: Record<PropertyKey, never>
        Returns: {
          child_id: string
          platform: string
        }[]
      }
      get_demo_questions: {
        Args: { p_grade: number; p_limit?: number; p_subject: string }
        Returns: {
          correct_answer: Json
          difficulty: string
          grade: number
          hint: string
          options: Json
          question_text: string
          question_type: string
          subject: string
        }[]
      }
      get_email_by_username: { Args: { p_username: string }; Returns: string }
      handysperre_stand_melden: {
        Args: { ist_verwaltet: boolean; p_grund?: Json }
        Returns: undefined
      }
      handyzeit_stand_melden: {
        Args: {
          p_aufgebraucht: boolean
          p_budget: number
          p_genutzt: number
          p_tag: string
        }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      heute_berlin: { Args: Record<PropertyKey, never>; Returns: string }
      ich_habe_premium: { Args: Record<PropertyKey, never>; Returns: boolean }
      inhalt_melden: {
        Args: {
          p_art: string
          p_bezug_id?: string
          p_inhalt: string
          p_kontext?: string
        }
        Returns: boolean
      }
      is_premium: { Args: { user_id: string }; Returns: boolean }
      ist_mein_kind: { Args: { p_kind: string }; Returns: boolean }
      ist_weihnachtszeit: { Args: { p_tag: string }; Returns: boolean }
      ki_nutzung_zaehlen: {
        Args: { p_art: string; p_menge?: number; p_user: string }
        Returns: number
      }
      lerntage_in_folge: {
        Args: { p_kind: string; p_zeitzone?: string }
        Returns: {
          inaktive_tage: number
          letzter_tag: string
          runden_heute: number
          streak: number
        }[]
      }
      lernplan_starten: { Args: { p_plan_id: string }; Returns: string }
      link_referral: { Args: { p_code: string }; Returns: Json }
      lz_nutzung_familien: {
        Args: Record<PropertyKey, never>
        Returns: {
          abo_quelle: string
          abo_status: string
          anfragen_28: number
          art: string
          eltern_tage_14: number
          eltern_zuletzt: string
          email: string
          erste_runde: string
          freigaben_28: number
          id: string
          kauf_begonnen: boolean
          kinder: number
          kinder_mit_runden: number
          lernminuten_28: number
          lerntage_14: number
          lerntage_28: number
          lerntage_7: number
          letzte_runde: string
          name: string
          paywall_gesehen: boolean
          plattform: string
          registriert_am: string
          runden_28: number
          testkonto: boolean
          testkonto_grund: string
          testphase_ende: string
        }[]
      }
      lz_nutzung_kohorten: {
        Args: { p_ohne_test: boolean; p_wochen: number }
        Returns: {
          aktiv: number[]
          kinder: number
          kohorte: string
        }[]
      }
      lz_nutzung_verlauf: {
        Args: { p_ohne_test: boolean; p_tage: number }
        Returns: {
          eltern_aktiv: number
          eltern_aktiv_7t: number
          kinder_aktiv: number
          kinder_aktiv_7t: number
          runden: number
          tag: string
        }[]
      }
      lz_testkonten: {
        Args: Record<PropertyKey, never>
        Returns: {
          grund: string
          user_id: string
        }[]
      }
      mein_erfolg_stand: {
        Args: { p_category: string; p_type: string }
        Returns: number
      }
      meine_lerntage: {
        Args: Record<PropertyKey, never>
        Returns: {
          kette: number
          letzter: string
        }[]
      }
      meine_sekunden_je_aufgabe: { Args: { p_fach: string }; Returns: number }
      mit_tinte_freischalten: {
        Args: { p_art: string; p_ding: string }
        Returns: Json
      }
      nachfrage_auswahl: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          name: string
          registriert_am: string
          stufe: string
          user_id: string
        }[]
      }
      notfall_melden: {
        Args: { p_genutzt_am: string; p_minuten: number; p_zweck: string }
        Returns: undefined
      }
      notfall_schluessel_holen: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      notfallcode_anzeigen: {
        Args: { p_child: string }
        Returns: {
          code: string
          gueltig_bis: string
        }[]
      }
      notfallcode_berechnen: {
        Args: { p_schluessel: string; p_zaehler: number }
        Returns: string
      }
      nutzerdaten_export: { Args: { p_nutzer: string }; Returns: Json }
      produkt_cockpit: { Args: { p_namen?: boolean }; Returns: Json }
      produkt_cockpit_ab: {
        Args: { p_ab: string; p_namen: boolean }
        Returns: Json
      }
      purge_ad_attribution: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      purge_shield_attempts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      revoke_unlock: { Args: { p_unlock_id: string }; Returns: undefined }
      runde_belohnen: { Args: { p_sitzung: string }; Returns: Json }
      service_mail_auswahl: {
        Args: { p_einrichtung_ab?: string }
        Returns: {
          art: string
          bezug: string
          email: string
          name: string
          testphase_ende: string
          user_id: string
          vorlage: string
        }[]
      }
      service_mail_kandidaten:
        | {
            Args: Record<PropertyKey, never>
            Returns: {
              art: string
              bezug: string
              email: string
              name: string
              testphase_ende: string
              user_id: string
            }[]
          }
        | {
            Args: { p_einrichtung_ab: string }
            Returns: {
              art: string
              bezug: string
              email: string
              name: string
              testphase_ende: string
              user_id: string
            }[]
          }
      set_child_platform: {
        Args: { p_child_id: string; p_platform: string }
        Returns: undefined
      }
      set_own_platform: { Args: { p_platform: string }; Returns: undefined }
      set_screen_time_managed: {
        Args: { ist_verwaltet: boolean }
        Returns: undefined
      }
      social_bearbeiten: {
        Args: { p_geplant_fuer?: string; p_id: string; p_text?: string }
        Returns: {
          anlass: string
          buffer_ids: NonNullable<Json>
          erstellt_am: string
          fehler: string | null
          format: string
          geholt_am: string | null
          geplant_fuer: string
          gepostet_am: string | null
          id: string
          kanaele: string[]
          kennzahlen: NonNullable<Json>
          kennzahlen_am: string | null
          links: NonNullable<Json>
          medien: NonNullable<Json>
          schluessel: string
          status: string
          text: string
          thema: string
          zielgruppe: string
        }
        SetofOptions: {
          from: "*"
          to: "social_beitraege"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      social_stoppen: {
        Args: { p_id: string; p_stopp: boolean }
        Returns: {
          anlass: string
          buffer_ids: NonNullable<Json>
          erstellt_am: string
          fehler: string | null
          format: string
          geholt_am: string | null
          geplant_fuer: string
          gepostet_am: string | null
          id: string
          kanaele: string[]
          kennzahlen: NonNullable<Json>
          kennzahlen_am: string | null
          links: NonNullable<Json>
          medien: NonNullable<Json>
          schluessel: string
          status: string
          text: string
          thema: string
          zielgruppe: string
        }
        SetofOptions: {
          from: "*"
          to: "social_beitraege"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      social_text_fehler: {
        Args: { p_text: string; p_zielgruppe: string }
        Returns: string[]
      }
      spalten_vorgabe: {
        Args: { p_spalte: string; p_tabelle: string }
        Returns: string
      }
      sperre_anfrage_schluessel_holen: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      sperre_stand_setzen: {
        Args: { p_an: boolean; p_kind: string }
        Returns: undefined
      }
      sticker_darf_waehlen: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      sticker_sitzung: { Args: Record<PropertyKey, never>; Returns: string }
      sticker_vergeben: { Args: Record<PropertyKey, never>; Returns: string }
      sticker_waehlen: { Args: { p_sticker: string }; Returns: string }
      tinte_stand: { Args: Record<PropertyKey, never>; Returns: number }
      trigger_grade_upgrade: { Args: Record<PropertyKey, never>; Returns: Json }
      update_achievement_progress:
        | {
            Args: {
              p_category: string
              p_increment?: number
              p_type: string
              p_user_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_absolute?: boolean
              p_category: string
              p_increment?: number
              p_type: string
              p_user_id: string
            }
            Returns: Json
          }
      vorlesen_zaehlen: {
        Args: { p_grenze: number; p_user: string }
        Returns: boolean
      }
      werbe_conversion_beanspruchen: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
    }
    Enums: {
      achievement_category:
        | "math"
        | "german"
        | "english"
        | "french"
        | "geography"
        | "history"
        | "physics"
        | "biology"
        | "chemistry"
        | "latin"
        | "general"
      achievement_type:
        | "questions_solved"
        | "time_earned"
        | "streak"
        | "accuracy"
        | "speed"
        | "milestone"
        | "perfect_sessions"
        | "total_questions"
        | "fast_sessions"
        | "subjects_mastered"
        | "monthly_active"
        | "weekly_consistency"
        | "seasonal_learner"
        | "milestone_months"
        | "progress_tracker"
        | "dedication_levels"
        | "knowledge_accumulator"
        | "early_bird"
        | "night_owl"
        | "weekend_warrior"
        | "comeback_kid"
        | "mentor_ready"
        | "accuracy_improvement"
        | "long_term_dedication"
        | "time_based_consistency"
        | "overtime_learning"
        | "improvement"
        | "accuracy_master"
        | "marathon_sessions"
        | "speed_master"
        | "consistency"
        | "comeback"
        | "subject_explorer"
        | "midnight_scholar"
        | "perfect_week"
        | "time_traveler"
        | "knowledge_thirst"
        | "supernova"
      app_role: "admin" | "moderator" | "user"
      question_variant: "MULTIPLE_CHOICE" | "SORT" | "MATCH" | "FREETEXT"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      achievement_category: [
        "math",
        "german",
        "english",
        "french",
        "geography",
        "history",
        "physics",
        "biology",
        "chemistry",
        "latin",
        "general",
      ],
      achievement_type: [
        "questions_solved",
        "time_earned",
        "streak",
        "accuracy",
        "speed",
        "milestone",
        "perfect_sessions",
        "total_questions",
        "fast_sessions",
        "subjects_mastered",
        "monthly_active",
        "weekly_consistency",
        "seasonal_learner",
        "milestone_months",
        "progress_tracker",
        "dedication_levels",
        "knowledge_accumulator",
        "early_bird",
        "night_owl",
        "weekend_warrior",
        "comeback_kid",
        "mentor_ready",
        "accuracy_improvement",
        "long_term_dedication",
        "time_based_consistency",
        "overtime_learning",
        "improvement",
        "accuracy_master",
        "marathon_sessions",
        "speed_master",
        "consistency",
        "comeback",
        "subject_explorer",
        "midnight_scholar",
        "perfect_week",
        "time_traveler",
        "knowledge_thirst",
        "supernova",
      ],
      app_role: ["admin", "moderator", "user"],
      question_variant: ["MULTIPLE_CHOICE", "SORT", "MATCH", "FREETEXT"],
    },
  },
} as const
