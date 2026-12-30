import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/use-toast';
import { trackFireAndForget } from '@/lib/analytics';

interface InvitationCode {
  id: string;
  code: string;
  child_id: string | null;
  is_used: boolean;
  expires_at: string;
  created_at: string;
}

interface ChildProfile {
  id: string;
  name: string;
  grade: number;
  username?: string | null;
}

export function useFamilyLinking() {
  const [loading, setLoading] = useState(false);
  const [invitationCodes, setInvitationCodes] = useState<InvitationCode[]>([]);
  const [linkedChildren, setLinkedChildren] = useState<ChildProfile[]>([]);
  const { toast } = useToast();

  // Load invitation codes and linked children
  const loadFamilyData = useCallback(async (userId: string) => {
    try {
      setLoading(true);
      
      // Load invitation codes
      const { data: codes, error: codesError } = await supabase
        .from('invitation_codes')
        .select('*')
        .eq('parent_id', userId)
        .order('created_at', { ascending: false });

      if (codesError) throw codesError;
      setInvitationCodes(codes || []);

      // Load linked children by getting relationships and then fetching profiles
      const { data: relationships, error: relationshipsError } = await supabase
        .from('parent_child_relationships')
        .select('child_id')
        .eq('parent_id', userId);

      if (relationshipsError) throw relationshipsError;

      if (relationships && relationships.length > 0) {
        const childIds = relationships.map(rel => rel.child_id);
        const { data: children, error: childrenError } = await supabase
          .from('profiles')
          .select('id, name, grade, username')
          .in('id', childIds);

        if (childrenError) throw childrenError;
        setLinkedChildren(children || []);
      } else {
        setLinkedChildren([]);
      }

    } catch (error: any) {
      console.error('Error loading family data:', error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Generate new invitation code
  const generateInvitationCode = async (parentId: string, consentGivenAt?: string): Promise<string | null> => {
    setLoading(true);
    try {
      // Call database function to generate unique code
      const { data, error } = await supabase.rpc('generate_invitation_code');
      
      if (error) throw error;
      
      const newCode = data;
      const expiresAt = new Date();
      // Einladungscodes sind 7 Tage gültig – Eltern registrieren sich oft, wenn
      // das Kindergerät nicht in Reichweite ist.
      expiresAt.setDate(expiresAt.getDate() + 7);

      // Insert the code into the database with consent timestamp
      const insertData: any = {
        code: newCode,
        parent_id: parentId,
        expires_at: expiresAt.toISOString(),
      };
      if (consentGivenAt) {
        insertData.consent_given_at = consentGivenAt;
      }

      const { error: insertError } = await supabase
        .from('invitation_codes')
        .insert(insertData);

      if (insertError) throw insertError;

      trackFireAndForget('invitation_code_created', {});

      toast({
        title: "Einladungscode erstellt!",
        description: `Code: ${newCode} (7 Tage gültig)`,
      });

      await loadFamilyData(parentId);
      return newCode;

    } catch (error: any) {
      toast({
        title: "Fehler",
        description: "Code konnte nicht erstellt werden.",
        variant: "destructive",
      });
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Code der Eltern einlösen (Kind). Geprüft wird in claim_invitation_code.
  const useInvitationCode = async (code: string, childId: string): Promise<boolean> => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('claim_invitation_code', {
        code_to_claim: code,
        claiming_child_id: childId,
      });
      if (error) throw error;

      const result = data as any;
      if (!result?.success) {
        toast({
          title: "Ungültiger Code",
          description: result?.error || 'Unbekannter Fehler',
          variant: "destructive",
        });
        return false;
      }

      toast({
        title: "Erfolgreich verknüpft!",
        description: "Du bist jetzt mit einem Elternteil verbunden.",
      });
      trackFireAndForget('invitation_code_redeemed', {});
      return true;
    } catch (error: any) {
      console.error('Verknüpfen fehlgeschlagen:', error?.message);
      toast({
        title: "Verknüpfen hat nicht geklappt",
        description: "Prüfe die Internetverbindung und versuche es noch einmal.",
        variant: "destructive",
      });
      return false;
    } finally {
      setLoading(false);
    }
  };

  // Remove child link
  const removeChildLink = async (parentId: string, childId: string): Promise<boolean> => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('parent_child_relationships')
        .delete()
        .eq('parent_id', parentId)
        .eq('child_id', childId);

      if (error) throw error;

      toast({
        title: "Verknüpfung entfernt",
        description: "Die Verbindung wurde getrennt.",
      });

      await loadFamilyData(parentId);
      return true;

    } catch (error: any) {
      toast({
        title: "Fehler",
        description: "Verknüpfung konnte nicht entfernt werden.",
        variant: "destructive",
      });
      return false;
    } finally {
      setLoading(false);
    }
  };

  // Offenen (noch nicht eingelösten) Code zurückziehen
  const revokeInvitationCode = async (parentId: string, codeId: string): Promise<boolean> => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('invitation_codes')
        .delete()
        .eq('id', codeId)
        .eq('parent_id', parentId)
        .eq('is_used', false);

      if (error) throw error;

      toast({
        title: "Code zurückgezogen",
        description: "Der Einladungscode ist nicht mehr gültig.",
      });

      await loadFamilyData(parentId);
      return true;
    } catch {
      toast({
        title: "Fehler",
        description: "Code konnte nicht zurückgezogen werden.",
        variant: "destructive",
      });
      return false;
    } finally {
      setLoading(false);
    }
  };

  // Clean up expired codes
  const cleanupExpiredCodes = async () => {
    try {
      await supabase.rpc('cleanup_expired_codes');
    } catch (error) {
      console.error('Error cleaning up expired codes:', error);
    }
  };

  useEffect(() => {
    // Cleanup expired codes on mount
    cleanupExpiredCodes();
  }, []);

  return {
    loading,
    invitationCodes,
    linkedChildren,
    loadFamilyData,
    generateInvitationCode,
    useInvitationCode,
    removeChildLink,
    revokeInvitationCode,
  };
}