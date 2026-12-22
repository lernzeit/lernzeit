
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { useFamilyLinking } from '@/hooks/useFamilyLinking';
import { supabase } from '@/lib/supabase';
import { GradeManagement } from '@/components/GradeManagement';
import { ParentScreenTimeRequests } from '@/components/ParentScreenTimeRequests';
import { ReferralCard } from '@/components/parent/ReferralCard';
import { Loader2, Save, Plus, Copy, Users, Key, Trash2, RefreshCw, Settings, Calendar, Clock, ArrowLeft, BookOpen, GraduationCap, Languages, Globe, FlaskConical, Atom, Leaf, Columns3, Croissant, User, Smartphone, Gift } from 'lucide-react';

interface ParentSettings {
  weekday_max_minutes: number;
  weekend_max_minutes: number;
  math_seconds_per_task: number;
  german_seconds_per_task: number;
  english_seconds_per_task: number;
  geography_seconds_per_task: number;
  history_seconds_per_task: number;
  physics_seconds_per_task: number;
  biology_seconds_per_task: number;
  chemistry_seconds_per_task: number;
  latin_seconds_per_task: number;
  french_seconds_per_task: number;
}

interface ChildSettings {
  id?: string;
  child_id: string;
  weekday_max_minutes: number;
  weekend_max_minutes: number;
  math_seconds_per_task: number;
  german_seconds_per_task: number;
  english_seconds_per_task: number;
  geography_seconds_per_task: number;
  history_seconds_per_task: number;
  physics_seconds_per_task: number;
  biology_seconds_per_task: number;
  chemistry_seconds_per_task: number;
  latin_seconds_per_task: number;
  french_seconds_per_task: number;
}

interface ParentSettingsMenuProps {
  userId: string;
  onBack?: () => void;
}

export function ParentSettingsMenu({ userId, onBack }: ParentSettingsMenuProps) {
  const [settings, setSettings] = useState<ParentSettings>({
    weekday_max_minutes: 30,
    weekend_max_minutes: 60,
    math_seconds_per_task: 30,
    german_seconds_per_task: 30,
    english_seconds_per_task: 30,
    geography_seconds_per_task: 30,
    history_seconds_per_task: 30,
    physics_seconds_per_task: 30,
    biology_seconds_per_task: 30,
    chemistry_seconds_per_task: 30,
    latin_seconds_per_task: 30,
    french_seconds_per_task: 30,
  });
  const [childSettings, setChildSettings] = useState<ChildSettings[]>([]);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileName, setProfileName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [passwordChanging, setPasswordChanging] = useState(false);
  const [newCodeLoading, setNewCodeLoading] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  
  const { toast } = useToast();
  const {
    invitationCodes,
    linkedChildren,
    loadFamilyData,
    generateInvitationCode,
    removeChildLink,
  } = useFamilyLinking();

  useEffect(() => {
    const initializeData = async () => {
      setLoading(true);
      try {
        await loadFamilyData(userId);
        await loadProfileName();
      } finally {
        setLoading(false);
      }
    };
    initializeData();
  }, [userId]);

  useEffect(() => {
    if (linkedChildren.length > 0) {
      loadChildSettings();
    }
  }, [linkedChildren]);

  // Removed loadSettings and saveInitialSettings - no longer needed
  // Parent settings are now handled entirely through child_settings

  const loadChildSettings = async () => {
    if (linkedChildren.length === 0) return;

    try {
      const { data, error } = await supabase
        .from('child_settings')
        .select('*')
        .eq('parent_id', userId);

      if (error) throw error;

      const settingsMap = new Map(data?.map(s => [s.child_id, s]) || []);
      
      const allChildSettings = linkedChildren.map(child => {
        const existing = settingsMap.get(child.id);
        return existing || {
          child_id: child.id,
          weekday_max_minutes: 30, // Default values (30 seconds per task)
          weekend_max_minutes: 60,
          math_seconds_per_task: 30,
          german_seconds_per_task: 30,
          english_seconds_per_task: 30,
          geography_seconds_per_task: 30,
          history_seconds_per_task: 30,
          physics_seconds_per_task: 30,
          biology_seconds_per_task: 30,
          chemistry_seconds_per_task: 30,
          latin_seconds_per_task: 30,
    french_seconds_per_task: 30,
        };
      });

      setChildSettings(allChildSettings);
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: "Kind-Einstellungen konnten nicht geladen werden.",
        variant: "destructive",
      });
    }
  };

  // Removed saveSettings - no longer saving to parent_settings table

  const saveChildSettings = async () => {
    try {
      setSaving(true);
      
      for (const childSetting of childSettings) {
        const { error } = await supabase
          .from('child_settings')
          .upsert({
            parent_id: userId,
            child_id: childSetting.child_id,
            weekday_max_minutes: childSetting.weekday_max_minutes,
            weekend_max_minutes: childSetting.weekend_max_minutes,
            math_seconds_per_task: childSetting.math_seconds_per_task,
            german_seconds_per_task: childSetting.german_seconds_per_task,
            english_seconds_per_task: childSetting.english_seconds_per_task,
            geography_seconds_per_task: childSetting.geography_seconds_per_task,
            history_seconds_per_task: childSetting.history_seconds_per_task,
            physics_seconds_per_task: childSetting.physics_seconds_per_task,
            biology_seconds_per_task: childSetting.biology_seconds_per_task,
            chemistry_seconds_per_task: childSetting.chemistry_seconds_per_task,
            latin_seconds_per_task: childSetting.latin_seconds_per_task,
            french_seconds_per_task: childSetting.french_seconds_per_task,
          });

        if (error) throw error;
      }

      toast({
        title: "Erfolgreich gespeichert",
        description: "Kind-Einstellungen wurden aktualisiert.",
      });
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: "Kind-Einstellungen konnten nicht gespeichert werden.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const loadProfileName = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('name')
        .eq('id', userId)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error loading profile:', error);
        return;
      }

      if (data?.name) {
        setProfileName(data.name);
      }
    } catch (error) {
      console.error('Error loading profile name:', error);
    }
  };

  const saveProfileName = async () => {
    if (!profileName.trim()) return;

    try {
      setLoadingProfile(true);

      const { error } = await supabase
        .from('profiles')
        .update({ name: profileName.trim() })
        .eq('id', userId);

      if (error) throw error;

      toast({
        title: "Profil aktualisiert",
        description: "Dein Name wurde erfolgreich gespeichert.",
      });
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: "Name konnte nicht gespeichert werden.",
        variant: "destructive",
      });
    } finally {
      setLoadingProfile(false);
    }
  };

  const changePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast({
        title: "Fehler",
        description: "Die Passwörter stimmen nicht überein.",
        variant: "destructive",
      });
      return;
    }

    if (newPassword.length < 6) {
      toast({
        title: "Fehler",
        description: "Das Passwort muss mindestens 6 Zeichen lang sein.",
        variant: "destructive",
      });
      return;
    }

    try {
      setPasswordChanging(true);
      
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;

      toast({
        title: "Passwort geändert",
        description: "Dein Passwort wurde erfolgreich aktualisiert.",
      });
      
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: "Passwort konnte nicht geändert werden.",
        variant: "destructive",
      });
    } finally {
      setPasswordChanging(false);
    }
  };

  const [consentChecked, setConsentChecked] = useState(false);
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null);

  useEffect(() => {
    const checkEmail = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setEmailVerified(!!user?.email_confirmed_at);
    };
    checkEmail();
  }, []);

  const handleGenerateCode = async () => {
    if (!emailVerified) {
      toast({ title: "E-Mail nicht bestätigt", description: "Bitte bestätige zuerst deine E-Mail-Adresse.", variant: "destructive" });
      return;
    }
    if (!consentChecked) {
      toast({ title: "Einwilligung erforderlich", description: "Bitte bestätige die Einwilligung zur Datenverarbeitung.", variant: "destructive" });
      return;
    }
    setNewCodeLoading(true);
    const consentTimestamp = new Date().toISOString();
    await generateInvitationCode(userId, consentTimestamp);
    setNewCodeLoading(false);
    setConsentChecked(false);
  };

  const copyToClipboard = (code: string) => {
    navigator.clipboard.writeText(code);
    toast({
      title: "Code kopiert!",
      description: "Der Einladungscode wurde in die Zwischenablage kopiert.",
    });
  };

  const handleRemoveChild = async (childId: string) => {
    const success = await removeChildLink(userId, childId);
    if (success) {
      loadFamilyData(userId);
    }
  };

  const formatTimeRemaining = (expiresAt: string): string => {
    const now = new Date();
    const expiry = new Date(expiresAt);
    const diffMs = expiry.getTime() - now.getTime();
    
    if (diffMs <= 0) return 'Abgelaufen';
    
    const diffMin = Math.floor(diffMs / (1000 * 60));
    if (diffMin < 60) return `${diffMin} Min`;
    
    const diffHours = Math.floor(diffMin / 60);
    return `${diffHours}h ${diffMin % 60}min`;
  };

  const activeCodes = invitationCodes.filter(code => 
    !code.is_used && new Date(code.expires_at) > new Date()
  );

  const updateChildSetting = (childId: string, field: keyof ChildSettings, value: number) => {
    setChildSettings(prev => prev.map(setting => 
      setting.child_id === childId 
        ? { ...setting, [field]: value }
        : setting
    ));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const subjects = [
    { key: 'math', name: 'Mathematik', icon: BookOpen },
    { key: 'german', name: 'Deutsch', icon: Languages },
    { key: 'english', name: 'Englisch', icon: GraduationCap },
    { key: 'geography', name: 'Geographie', icon: Globe },
    { key: 'history', name: 'Geschichte', icon: Clock },
    { key: 'physics', name: 'Physik', icon: Atom },
    { key: 'biology', name: 'Biologie', icon: Leaf },
    { key: 'chemistry', name: 'Chemie', icon: FlaskConical },
    { key: 'latin', name: 'Latein', icon: Columns3 },
    { key: 'french', name: 'Französisch', icon: Croissant },
  ];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-4 mb-6">
        {onBack && (
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Zurück
          </Button>
        )}
        <h1 className="text-2xl font-bold">Einstellungen</h1>
      </div>

      <Tabs defaultValue="family" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 sm:grid-cols-5 h-auto">
          <TabsTrigger value="family">Familie</TabsTrigger>
          <TabsTrigger value="screen-time">Bildschirmzeit</TabsTrigger>
          <TabsTrigger value="account">Konto</TabsTrigger>
          <TabsTrigger value="codes">Codes</TabsTrigger>
          <TabsTrigger value="referral" className="gap-1">
            <Gift className="h-3 w-3" /> Verschenken
          </TabsTrigger>
        </TabsList>

        <TabsContent value="family" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Familienverwaltung
              </CardTitle>
              <CardDescription>
                Verwalte deine verknüpften Kinder
              </CardDescription>
            </CardHeader>
            <CardContent>
              {linkedChildren.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">
                  Noch keine Kinder verknüpft. Erstelle einen Einladungscode im Tab „Codes“.
                </p>
              ) : (
                <div className="space-y-4">
                  {linkedChildren.map((child) => (
                    <div
                      key={child.id}
                      className="flex items-center justify-between p-4 border rounded-lg"
                    >
                      <div>
                        <div className="font-medium">{child.name}</div>
                        <div className="text-sm text-muted-foreground">
                          Klasse {child.grade}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">Verknüpft</Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveChild(child.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="screen-time" className="space-y-6">
          <ParentScreenTimeRequests userId={userId} />
        </TabsContent>

        <TabsContent value="account" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Profil bearbeiten
              </CardTitle>
              <CardDescription>
                Namen und Profilbild anpassen
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="profile-name">Dein Name</Label>
                <div className="flex gap-2">
                  <Input
                    id="profile-name"
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Dein Name"
                  />
                  <Button
                    onClick={saveProfileName}
                    disabled={loadingProfile || !profileName.trim()}
                    size="sm"
                  >
                    {loadingProfile ? "Speichert..." : "Speichern"}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                Passwort ändern
              </CardTitle>
              <CardDescription>
                Ändere das Passwort deines Kontos
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">Neues Passwort</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mindestens 6 Zeichen"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Passwort bestätigen</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Passwort wiederholen"
                />
              </div>
              
              <Button 
                onClick={changePassword} 
                disabled={passwordChanging || !newPassword || !confirmPassword}
                className="w-full"
              >
                {passwordChanging ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Ändern...
                  </>
                ) : (
                  <>
                    <Key className="mr-2 h-4 w-4" />
                    Passwort ändern
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="codes" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plus className="h-5 w-5" />
                Einladungscodes verwalten
              </CardTitle>
              <CardDescription>
                Erstelle Codes, um weitere Kinder zu verknüpfen
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {emailVerified === false && (
                <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-3 text-sm text-destructive">
                  Bitte bestätige zuerst deine E-Mail-Adresse, bevor du einen Einladungscode erstellst.
                </div>
              )}

              <div className="flex items-start gap-2">
                <Checkbox
                  id="consent-settings"
                  checked={consentChecked}
                  onCheckedChange={(checked) => setConsentChecked(checked === true)}
                  disabled={emailVerified === false}
                />
                <label htmlFor="consent-settings" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
                  Ich stimme den{' '}
                  <Link to="/nutzungsbedingungen" className="text-primary underline hover:text-primary/80">Nutzungsbedingungen</Link>
                  {' '}zu und erteile als Erziehungsberechtigte/r die Einwilligung zur Datenverarbeitung für mein Kind gemäß Art. 8 DSGVO (
                  <Link to="/datenschutz" className="text-primary underline hover:text-primary/80">Datenschutzerklärung</Link>).
                </label>
              </div>

              <Button 
                onClick={handleGenerateCode}
                disabled={newCodeLoading || !consentChecked || emailVerified === false}
                className="w-full"
              >
                {newCodeLoading ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Erstelle Code...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-2" />
                    Neuen Einladungscode erstellen
                  </>
                )}
              </Button>

              {activeCodes.length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-3">
                    <h4 className="font-medium">Aktive Codes</h4>
                    {activeCodes.map((code) => (
                      <div
                        key={code.id}
                        className="flex items-center justify-between p-3 border rounded-lg"
                      >
                        <div className="space-y-1">
                          <div className="font-mono text-lg font-bold">{code.code}</div>
                          <div className="text-sm text-muted-foreground">
                            Läuft ab in: {formatTimeRemaining(code.expires_at)}
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyToClipboard(code.code)}
                        >
                          <Copy className="h-4 w-4 mr-2" />
                          Kopieren
                        </Button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="referral" className="space-y-6">
          <ReferralCard userId={userId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
