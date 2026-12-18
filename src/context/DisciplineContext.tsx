import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  auth,
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  googleProvider,
  readLegacyFirestoreWorkspace,
  requestGoogleWorkspaceAccessToken,
  setWorkspaceAccessToken,
} from '../services/firebase';
import {
  bootstrapWorkspace,
  clearAdaptiveRecommendations,
  createActivityInstancesBatch,
  deleteAllUserDataAndAccount,
  deleteRoutine as deleteRoutineDoc,
  deleteTemplate as deleteTemplateDoc,
  migrateFromFirestore,
  rescheduleActivityInstance,
  saveAdaptiveRecommendation,
  saveDailySummary,
  saveJournalEntry,
  saveNotificationSettings,
  saveRoutine,
  saveTemplate,
  saveUserProfile,
  toggleRoutineActive,
  unlockAchievement,
  updateActivityInstanceStatus,
  type BootstrapWorkspaceResponse,
} from '../services/disciplineStore';
import { buildSandboxSeedData, STARTER_TEMPLATES } from '../data/starterTemplates';
import type {
  AccountType,
  AchievementRecord,
  ActivityInstance,
  ActivityStatus,
  AdaptiveRecommendation,
  BehaviorAnalysisReport,
  CompletionMetrics,
  JournalEntry,
  NotificationSettings,
  RecoveryProposal,
  Routine,
  RoutineTemplate,
  StreakStats,
  UserProfile,
  WeekdayStat,
} from '../types/discipline';
import {
  buildDailySummaryPayload,
  calculateCompletionMetrics,
  calculateStreaks,
  calculateWeekdayStats,
  evaluateNewAchievements,
  formatDateStr,
  generateDailyInstancesForDate,
  getMonthRange,
  getWeekRange,
  groupMetricsByDate,
  sortInstancesByTime,
} from '../utils/disciplineEngine';
import { analyzeBehaviorPatterns, generateRecoveryPlan } from '../utils/adaptiveEngine';

export type NavTab =
  | 'dashboard'
  | 'routines'
  | 'analytics'
  | 'history'
  | 'adaptive'
  | 'journal'
  | 'sheets'
  | 'achievements'
  | 'settings';

interface DisciplineContextValue {
  authReady: boolean;
  user: User | null;
  isSandbox: boolean;
  profile: UserProfile | null;
  loadingData: boolean;
  authError: string | null;
  actionError: string | null;
  clearErrors: () => void;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedHistoryDate: string;
  setSelectedHistoryDate: (dateStr: string) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  // Auth actions
  workspaceToken: string | null;
  connectGoogleWorkspace: () => Promise<string | null>;
  disconnectGoogleWorkspace: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  enterSandboxMode: () => void;
  logout: () => Promise<void>;
  completeOnboarding: (opts: {
    displayName: string;
    accountType: AccountType;
    focusGoals: string[];
    adaptiveEngineEnabled: boolean;
    starterTemplateId?: string;
  }) => Promise<void>;
  updateAccountProfile: (updates: Partial<UserProfile>) => Promise<void>;
  deleteAccount: () => Promise<void>;
  // Data
  routines: Routine[];
  templates: RoutineTemplate[];
  instances: ActivityInstance[];
  journalEntries: JournalEntry[];
  achievements: AchievementRecord[];
  notificationSettings: NotificationSettings;
  recommendations: AdaptiveRecommendation[];
  // Computed metrics
  todayStr: string;
  todayInstances: ActivityInstance[];
  dailyMetrics: CompletionMetrics;
  weeklyMetrics: CompletionMetrics;
  monthlyMetrics: CompletionMetrics;
  overallMetrics: CompletionMetrics;
  metricsByDate: Record<string, CompletionMetrics>;
  streaks: StreakStats;
  weekdayStats: {
    stats: WeekdayStat[];
    mostConsistent: WeekdayStat | null;
    leastConsistent: WeekdayStat | null;
  };
  behaviorReport: BehaviorAnalysisReport;
  recoveryPlan: RecoveryProposal[];
  // CRUD actions
  upsertRoutine: (routine: Routine, isNew: boolean) => Promise<void>;
  duplicateRoutine: (routine: Routine) => Promise<void>;
  setRoutineActive: (routineId: string, active: boolean) => Promise<void>;
  removeRoutine: (routineId: string) => Promise<void>;
  upsertTemplate: (template: RoutineTemplate, isNew: boolean) => Promise<void>;
  removeTemplate: (templateId: string) => Promise<void>;
  applyTemplateToWeekdays: (template: RoutineTemplate, weekdays: number[]) => Promise<void>;
  copyDayToWeekdays: (sourceDateStr: string, targetWeekdays: number[], title: string) => Promise<void>;
  setActivityStatus: (
    instanceId: string,
    status: ActivityStatus,
    options?: { completedLate?: boolean; skipReason?: string; missedReason?: string }
  ) => Promise<void>;
  applyRecoveryProposal: (proposal: RecoveryProposal) => Promise<void>;
  saveJournal: (entry: Omit<JournalEntry, 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateNotificationPrefs: (prefs: Omit<NotificationSettings, 'userId' | 'updatedAt'>) => Promise<void>;
  resolveRecommendation: (rec: AdaptiveRecommendation, decision: 'accepted' | 'rejected') => Promise<void>;
  clearAdaptiveHistory: () => Promise<void>;
}

const DisciplineContext = createContext<DisciplineContextValue | null>(null);

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your credentials.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in this Firebase project console yet. Please sign in with Google or enable Email/Password under Firebase Authentication > Sign-in method.';
    case 'auth/requires-recent-login':
      return 'For security, please sign out and sign back in before deleting your account.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

function makeDefaultNotificationSettings(uid: string): NotificationSettings {
  return {
    userId: uid,
    activityReminders: true,
    upcomingReminders: true,
    dailyRoutineReminder: true,
    dailyReminderTime: '07:00',
    eodReviewReminder: true,
    eodReviewTime: '21:00',
    weeklyReviewReminder: true,
    browserNotificationsEnabled: false,
  };
}

const VALID_TABS: ReadonlySet<NavTab> = new Set([
  'dashboard',
  'routines',
  'analytics',
  'history',
  'adaptive',
  'journal',
  'sheets',
  'achievements',
  'settings',
]);

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}

function readTabFromHash(): NavTab {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as NavTab;
  return VALID_TABS.has(raw) ? raw : 'dashboard';
}

export function DisciplineProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSandbox, setIsSandbox] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('autostart') === '1';
    }
    return false;
  });
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [workspaceToken, setWorkspaceTokenState] = useState<string | null>(() =>
    getWorkspaceAccessToken()
  );
  const [activeTab, setActiveTabState] = useState<NavTab>(() => readTabFromHash());
  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      const targetHash = `#${tab}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      setActiveTabState(readTabFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const todayStr = useMemo(() => formatDateStr(nowTick), [nowTick]);
  const [selectedHistoryDate, setSelectedHistoryDate] = useState<string>(() => formatDateStr(new Date()));

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    return 'light';
  });

  const [routines, setRoutines] = useState<Routine[]>([]);
  const [templates, setTemplates] = useState<RoutineTemplate[]>([]);
  const [instances, setInstances] = useState<ActivityInstance[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [achievements, setAchievements] = useState<AchievementRecord[]>([]);
  const [recommendations, setRecommendations] = useState<AdaptiveRecommendation[]>([]);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(() =>
    makeDefaultNotificationSettings('guest')
  );

  // Tick every 30s so overdue status transitions and reminders stay accurate
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Sync theme to document.documentElement
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const applyBootstrapState = useCallback((data: BootstrapWorkspaceResponse, uid: string) => {
    if (data.profile) {
      setProfile(data.profile);
      if (data.profile.themePreference === 'dark' || data.profile.themePreference === 'light') {
        setTheme(data.profile.themePreference);
      }
    }
    setRoutines(data.routines);
    setTemplates(data.templates);
    setInstances(data.instances);
    setJournalEntries(data.journalEntries);
    setAchievements(data.achievements);
    setNotificationSettings(data.notificationSettings || makeDefaultNotificationSettings(uid));
    setRecommendations(data.recommendations);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (user && !isSandbox && profile) {
        saveUserProfile(user.uid, { ...profile, themePreference: next }).catch(() => {});
      }
      return next;
    });
  }, [user, isSandbox, profile]);

  // Initialize sandbox data if in sandbox mode
  useEffect(() => {
    if (!isSandbox) return;
    const seed = buildSandboxSeedData(formatDateStr(new Date()));
    setProfile({
      uid: 'sandbox-user',
      displayName: 'Alex Mercer',
      email: 'alex@disciplineos.app',
      accountType: 'personal',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
      onboardingCompleted: true,
      focusGoals: ['Deep Work', 'Morning Cadence', 'Evening Shutdown'],
      adaptiveEngineEnabled: true,
      themePreference: 'light',
    });
    setRoutines(seed.routines);
    setInstances(seed.instances);
    setJournalEntries(seed.journalEntries);
    setTemplates([]);
    setAchievements([
      {
        id: 'ach_first_routine',
        userId: 'sandbox-user',
        key: 'first_routine',
        title: 'First Blueprint',
        description: 'Create and activate your first recurring routine.',
      },
      {
        id: 'ach_first_completed',
        userId: 'sandbox-user',
        key: 'first_completed_activity',
        title: 'First Execution',
        description: 'Complete your very first scheduled discipline activity.',
      },
    ]);
    setNotificationSettings(makeDefaultNotificationSettings('sandbox-user'));
    setAuthReady(true);
  }, [isSandbox]);

  // Firebase Auth listener + Cloud SQL PostgreSQL bootstrap & one-time Firestore migration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setIsSandbox(false);
        setUser(firebaseUser);
        setLoadingData(true);
        try {
          if (firebaseUser.emailVerified) {
            let workspace = await bootstrapWorkspace();

            const sqlIsEmpty =
              workspace.routines.length === 0 &&
              workspace.instances.length === 0 &&
              workspace.journalEntries.length === 0 &&
              (!workspace.profile || !workspace.profile.onboardingCompleted);

            if (!workspace.migratedFromFirestore && sqlIsEmpty) {
              const legacy = await readLegacyFirestoreWorkspace(firebaseUser.uid);
              const hasLegacyData =
                Boolean(legacy.profile?.onboardingCompleted) ||
                legacy.routines.length > 0 ||
                legacy.templates.length > 0 ||
                legacy.activityInstances.length > 0 ||
                legacy.journalEntries.length > 0;

              if (hasLegacyData) {
                workspace = await migrateFromFirestore(legacy);
              } else {
                // Mark migration check complete without altering any empty profile fields
                await migrateFromFirestore({
                  profile: null,
                  routines: [],
                  templates: [],
                  activityInstances: [],
                  dailySummaries: [],
                  journalEntries: [],
                  achievements: [],
                  notificationSettings: null,
                  recommendations: [],
                });
              }
            }

            if (!workspace.profile) {
              const initialProfile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
                displayName:
                  firebaseUser.displayName ||
                  firebaseUser.email?.split('@')[0] ||
                  'Discipline User',
                email: firebaseUser.email || '',
                accountType: 'personal',
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
                onboardingCompleted: false,
                focusGoals: [],
                adaptiveEngineEnabled: true,
                themePreference: 'light',
              };
              const saved = await saveUserProfile(firebaseUser.uid, initialProfile);
              workspace = { ...workspace, profile: saved };
            }

            applyBootstrapState(workspace, firebaseUser.uid);
          }
        } catch (err) {
          setActionError(err instanceof Error ? err.message : 'Unable to load user workspace.');
        } finally {
          setLoadingData(false);
          setAuthReady(true);
        }
      } else {
        clearWorkspaceAccessToken();
        setWorkspaceTokenState(null);
        setUser(null);
        if (!isSandbox) {
          setProfile(null);
          setRoutines([]);
          setTemplates([]);
          setInstances([]);
          setJournalEntries([]);
          setAchievements([]);
          setRecommendations([]);
        }
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [isSandbox, applyBootstrapState]);

  // Refresh PostgreSQL state when returning to browser tab for cross-device sync
  useEffect(() => {
    if (!user || isSandbox || !user.emailVerified) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        bootstrapWorkspace()
          .then((data) => applyBootstrapState(data, user.uid))
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [user, isSandbox, applyBootstrapState]);

  // Idempotent generation of today's activity instances from active routines
  const lastGeneratedKeyRef = useRef<string>('');
  useEffect(() => {
    if (routines.length === 0) return;
    const activeSig = routines
      .map((r) => `${r.id}:${r.active}:${r.weekdays.join(',')}:${r.activities.map((a) => a.id).join(',')}`)
      .join('|');
    const key = `${todayStr}__${activeSig}`;
    if (lastGeneratedKeyRef.current === key) return;

    const uid = isSandbox ? 'sandbox-user' : user?.uid;
    if (!uid) return;
    if (!isSandbox && !user?.emailVerified) return;

    const missing = generateDailyInstancesForDate(routines, todayStr, uid, instances);
    lastGeneratedKeyRef.current = key;

    if (missing.length > 0) {
      setInstances((prev) => [...prev, ...missing]);
      if (!isSandbox) {
        createActivityInstancesBatch(uid, missing).catch((err) => {
          setActionError(err instanceof Error ? err.message : 'Failed generating daily schedule.');
        });
      }
    }
  }, [routines, instances, todayStr, user, isSandbox]);

  // Derived metrics using centralized calculation engine
  const todayInstances = useMemo(
    () => sortInstancesByTime(instances.filter((i) => i.date === todayStr)),
    [instances, todayStr]
  );

  const dailyMetrics = useMemo(
    () => calculateCompletionMetrics(todayInstances, nowTick),
    [todayInstances, nowTick]
  );

  const weekRange = useMemo(() => getWeekRange(nowTick), [nowTick]);
  const weeklyMetrics = useMemo(() => {
    const weekInst = instances.filter((i) => i.date >= weekRange.startStr && i.date <= weekRange.endStr);
    return calculateCompletionMetrics(weekInst, nowTick);
  }, [instances, weekRange, nowTick]);

  const monthRange = useMemo(() => getMonthRange(nowTick), [nowTick]);
  const monthlyMetrics = useMemo(() => {
    const monthInst = instances.filter((i) => i.date >= monthRange.startStr && i.date <= monthRange.endStr);
    return calculateCompletionMetrics(monthInst, nowTick);
  }, [instances, monthRange, nowTick]);

  const overallMetrics = useMemo(
    () => calculateCompletionMetrics(instances, nowTick),
    [instances, nowTick]
  );

  const metricsByDate = useMemo(
    () => groupMetricsByDate(instances, nowTick),
    [instances, nowTick]
  );

  const streaks = useMemo(
    () => calculateStreaks(metricsByDate, todayStr),
    [metricsByDate, todayStr]
  );

  const weekdayStats = useMemo(
    () => calculateWeekdayStats(instances, nowTick),
    [instances, nowTick]
  );

  const behaviorReport = useMemo(() => {
    if (profile && !profile.adaptiveEngineEnabled) {
      return {
        sufficientData: false,
        sampleCount: 0,
        daysAnalyzed: 0,
        message: 'Adaptive Discipline Engine is currently paused in your settings.',
        bestTimeSlot: null,
        timeSlotRates: [],
        frequentlyMissed: [],
        overloadedDaysCount: 0,
        recommendations: [],
      };
    }
    return analyzeBehaviorPatterns(instances, routines, journalEntries, nowTick);
  }, [instances, routines, journalEntries, nowTick, profile]);

  const recoveryPlan = useMemo(() => {
    if (profile && !profile.adaptiveEngineEnabled) return [];
    return generateRecoveryPlan(todayStr, instances, nowTick);
  }, [todayStr, instances, nowTick, profile]);

  // Persist newly detected recommendations without duplicates
  const syncedRecIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!profile?.adaptiveEngineEnabled) return;
    if (!behaviorReport.sufficientData || behaviorReport.recommendations.length === 0) return;

    const existingIds = new Set(recommendations.map((r) => r.id));
    const missing = behaviorReport.recommendations.filter(
      (r) => !existingIds.has(r.id) && !syncedRecIdsRef.current.has(r.id)
    );
    if (missing.length === 0) return;

    missing.forEach((r) => syncedRecIdsRef.current.add(r.id));

    const uid = isSandbox ? 'sandbox-user' : user?.uid;
    if (!uid) return;

    setRecommendations((prev) => [...prev, ...missing.map((m) => ({ ...m, userId: uid }))]);
    if (!isSandbox && user?.emailVerified) {
      for (const rec of missing) {
        saveAdaptiveRecommendation(user.uid, rec).catch(() => {});
      }
    }
  }, [behaviorReport, recommendations, isSandbox, user, profile]);

  // Evaluate and unlock genuine achievements without duplicates
  const unlockedGuardRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const newAchievements = evaluateNewAchievements({
      routinesCount: routines.filter((r) => r.active).length,
      overallMetrics,
      streaks,
      weeklyMetrics,
      existingAchievements: achievements,
    });
    const toUnlock = newAchievements.filter((a) => !unlockedGuardRef.current.has(a.key));
    if (toUnlock.length === 0) return;

    toUnlock.forEach((a) => unlockedGuardRef.current.add(a.key));

    const uid = isSandbox ? 'sandbox-user' : user?.uid;
    if (!uid) return;

    setAchievements((prev) => [
      ...prev,
      ...toUnlock.map((a) => ({
        id: `ach_${a.key}`,
        userId: uid,
        key: a.key,
        title: a.title,
        description: a.description,
      })),
    ]);

    if (!isSandbox && user?.emailVerified) {
      for (const a of toUnlock) {
        unlockAchievement(user.uid, {
          id: `ach_${a.key}`,
          key: a.key,
          title: a.title,
          description: a.description,
        }).catch(() => {});
      }
    }
  }, [routines, overallMetrics, streaks, weeklyMetrics, achievements, isSandbox, user]);

  // Browser notification check when permitted & enabled
  const notifiedKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!notificationSettings.browserNotificationsEnabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const nowMins = nowTick.getHours() * 60 + nowTick.getMinutes();
    for (const inst of todayInstances) {
      if (inst.status !== 'pending') continue;
      const [hh, mm] = inst.startTime.split(':').map(Number);
      const startMins = hh * 60 + mm;
      const lead = inst.reminderMinutesBefore ?? 5;

      if (notificationSettings.upcomingReminders && nowMins === startMins - lead) {
        const key = `${todayStr}_${inst.id}_upcoming`;
        if (!notifiedKeysRef.current.has(key)) {
          notifiedKeysRef.current.add(key);
          new Notification(`Upcoming in ${lead}m: ${inst.title}`, {
            body: `Scheduled ${inst.startTime}–${inst.endTime} (${inst.routineTitle})`,
          });
        }
      }
      if (notificationSettings.activityReminders && nowMins === startMins) {
        const key = `${todayStr}_${inst.id}_start`;
        if (!notifiedKeysRef.current.has(key)) {
          notifiedKeysRef.current.add(key);
          new Notification(`Start now: ${inst.title}`, {
            body: `${inst.durationMinutes} min block`,
          });
        }
      }
    }
  }, [nowTick, todayInstances, notificationSettings, todayStr]);

  // Auth Actions
  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setWorkspaceAccessToken(credential.accessToken);
        setWorkspaceTokenState(credential.accessToken);
      }
      setIsSandbox(false);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  }, []);

  const connectGoogleWorkspace = useCallback(async (): Promise<string | null> => {
    setActionError(null);
    try {
      const { accessToken } = await requestGoogleWorkspaceAccessToken(
        isSandbox ? null : auth.currentUser
      );
      setWorkspaceTokenState(accessToken);
      setIsSandbox(false);
      return accessToken;
    } catch (err) {
      setActionError(mapFirebaseAuthError(err));
      return null;
    }
  }, [isSandbox]);

  const disconnectGoogleWorkspace = useCallback(() => {
    clearWorkspaceAccessToken();
    setWorkspaceTokenState(null);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setIsSandbox(false);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (cred.user) {
        await updateProfile(cred.user, { displayName: name });
        await sendEmailVerification(cred.user);
      }
      setIsSandbox(false);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    setAuthError(null);
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  }, []);

  const enterSandboxMode = useCallback(() => {
    setAuthError(null);
    setIsSandbox(true);
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    clearWorkspaceAccessToken();
    setWorkspaceTokenState(null);
    if (isSandbox) {
      setIsSandbox(false);
      setProfile(null);
      setRoutines([]);
      setInstances([]);
      setJournalEntries([]);
      return;
    }
    await signOut(auth);
  }, [isSandbox]);

  const completeOnboarding = useCallback(
    async (opts: {
      displayName: string;
      accountType: AccountType;
      focusGoals: string[];
      adaptiveEngineEnabled: boolean;
      starterTemplateId?: string;
    }) => {
      if (!user || isSandbox) return;
      const updated: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
        displayName: opts.displayName,
        email: user.email || '',
        accountType: opts.accountType,
        timezone: profile?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        onboardingCompleted: true,
        focusGoals: opts.focusGoals,
        adaptiveEngineEnabled: opts.adaptiveEngineEnabled,
        themePreference: theme,
      };
      const savedProfile = await saveUserProfile(user.uid, updated);
      setProfile(savedProfile);

      if (opts.starterTemplateId) {
        const tpl = STARTER_TEMPLATES.find((t) => t.id === opts.starterTemplateId);
        if (tpl) {
          const routineId = makeId('routine');
          const createdRoutine: Routine = {
            id: routineId,
            userId: user.uid,
            title: tpl.title,
            description: tpl.description,
            category: tpl.category,
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            active: true,
            activities: tpl.activities,
          };
          const savedRoutine = await saveRoutine(user.uid, createdRoutine, true);
          setRoutines((prev) => [...prev, savedRoutine]);
        }
      }
    },
    [user, isSandbox, profile, theme]
  );

  const updateAccountProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!profile) return;
      const previous = profile;
      const merged: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
        displayName: updates.displayName ?? profile.displayName,
        email: profile.email,
        accountType: updates.accountType ?? profile.accountType,
        organizationId: updates.organizationId ?? profile.organizationId,
        timezone: updates.timezone ?? profile.timezone,
        onboardingCompleted: updates.onboardingCompleted ?? profile.onboardingCompleted,
        focusGoals: updates.focusGoals ?? profile.focusGoals,
        adaptiveEngineEnabled: updates.adaptiveEngineEnabled ?? profile.adaptiveEngineEnabled,
        themePreference: updates.themePreference ?? theme,
      };
      setProfile({ uid: profile.uid, ...merged });
      if (!isSandbox && user) {
        try {
          const saved = await saveUserProfile(user.uid, merged);
          setProfile(saved);
        } catch (err) {
          setProfile(previous);
          setActionError(err instanceof Error ? err.message : 'Unable to save profile changes.');
        }
      }
    },
    [profile, isSandbox, user, theme]
  );

  const deleteAccount = useCallback(async () => {
    if (isSandbox) {
      setIsSandbox(false);
      setProfile(null);
      return;
    }
    if (!user) return;
    try {
      await deleteAllUserDataAndAccount(user.uid);
      setProfile(null);
    } catch (err) {
      setActionError(mapFirebaseAuthError(err));
    }
  }, [isSandbox, user]);

  // Routine & Activity Actions
  const upsertRoutine = useCallback(
    async (routine: Routine, isNew: boolean) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const previous = routines;
      const cleanRoutine = { ...routine, userId: uid };
      setRoutines((prev) =>
        isNew ? [...prev, cleanRoutine] : prev.map((r) => (r.id === routine.id ? cleanRoutine : r))
      );
      if (!isSandbox) {
        try {
          await saveRoutine(uid, cleanRoutine, isNew);
        } catch (err) {
          setRoutines(previous);
          const msg = err instanceof Error ? err.message : 'Unable to save routine.';
          setActionError(msg);
          throw err;
        }
      }
    },
    [isSandbox, user, routines]
  );

  const duplicateRoutine = useCallback(
    async (routine: Routine) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const previous = routines;
      const copy: Routine = {
        ...routine,
        id: makeId('routine'),
        userId: uid,
        title: `${routine.title} (Copy)`.slice(0, 120),
        activities: routine.activities.map((a, idx) => ({ ...a, id: makeId(`act_${idx}`) })),
      };
      setRoutines((prev) => [...prev, copy]);
      if (!isSandbox) {
        try {
          await saveRoutine(uid, copy, true);
        } catch (err) {
          setRoutines(previous);
          setActionError(err instanceof Error ? err.message : 'Unable to duplicate routine.');
        }
      }
    },
    [isSandbox, user, routines]
  );

  const setRoutineActive = useCallback(
    async (routineId: string, active: boolean) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const previous = routines;
      setRoutines((prev) => prev.map((r) => (r.id === routineId ? { ...r, active } : r)));
      if (!isSandbox) {
        try {
          await toggleRoutineActive(uid, routineId, active);
        } catch (err) {
          setRoutines(previous);
          setActionError(err instanceof Error ? err.message : 'Unable to update routine status.');
        }
      }
    },
    [isSandbox, user, routines]
  );

  const removeRoutine = useCallback(
    async (routineId: string) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const previous = routines;
      setRoutines((prev) => prev.filter((r) => r.id !== routineId));
      if (!isSandbox) {
        try {
          await deleteRoutineDoc(uid, routineId);
        } catch (err) {
          setRoutines(previous);
          setActionError(err instanceof Error ? err.message : 'Unable to delete routine.');
        }
      }
    },
    [isSandbox, user, routines]
  );

  const upsertTemplate = useCallback(
    async (template: RoutineTemplate, isNew: boolean) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const previous = templates;
      const clean = { ...template, userId: uid };
      setTemplates((prev) =>
        isNew ? [...prev, clean] : prev.map((t) => (t.id === clean.id ? clean : t))
      );
      if (!isSandbox) {
        try {
          await saveTemplate(uid, clean, isNew);
        } catch (err) {
          setTemplates(previous);
          setActionError(err instanceof Error ? err.message : 'Unable to save template.');
        }
      }
    },
    [isSandbox, user, templates]
  );

  const removeTemplate = useCallback(
    async (templateId: string) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const previous = templates;
      setTemplates((prev) => prev.filter((t) => t.id !== templateId));
      if (!isSandbox) {
        try {
          await deleteTemplateDoc(uid, templateId);
        } catch (err) {
          setTemplates(previous);
          setActionError(err instanceof Error ? err.message : 'Unable to delete template.');
        }
      }
    },
    [isSandbox, user, templates]
  );

  const applyTemplateToWeekdays = useCallback(
    async (template: RoutineTemplate, weekdays: number[]) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const newRoutine: Routine = {
        id: makeId('routine'),
        userId: uid,
        title: template.title,
        description: template.description || '',
        category: template.category,
        weekdays,
        active: true,
        activities: template.activities.map((a, idx) => ({
          ...a,
          id: makeId(`act_${idx}`),
          order: idx,
        })),
      };
      await upsertRoutine(newRoutine, true);
    },
    [isSandbox, user, upsertRoutine]
  );

  const copyDayToWeekdays = useCallback(
    async (sourceDateStr: string, targetWeekdays: number[], title: string) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const dayItems = sortInstancesByTime(instances.filter((i) => i.date === sourceDateStr));
      if (dayItems.length === 0) return;

      const newRoutine: Routine = {
        id: makeId('routine'),
        userId: uid,
        title: title.trim() || `Copied from ${sourceDateStr}`,
        description: `Created from scheduled activities on ${sourceDateStr}.`,
        category: dayItems[0].category || 'General',
        weekdays: targetWeekdays,
        active: true,
        activities: dayItems.map((item, idx) => ({
          id: makeId(`act_${idx}`),
          title: item.title,
          category: item.category,
          startTime: item.startTime,
          endTime: item.endTime,
          durationMinutes: item.durationMinutes,
          reminderMinutesBefore: item.reminderMinutesBefore ?? 5,
          priority: item.priority,
          notes: item.notes || '',
          order: idx,
        })),
      };
      await upsertRoutine(newRoutine, true);
    },
    [isSandbox, user, instances, upsertRoutine]
  );

  const setActivityStatus = useCallback(
    async (
      instanceId: string,
      status: ActivityStatus,
      options?: { completedLate?: boolean; skipReason?: string; missedReason?: string }
    ) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const target = instances.find((i) => i.id === instanceId);
      if (!target) return;

      const previous = instances;
      const completedAt = status === 'completed' ? new Date().toISOString() : '';
      const completedLate = Boolean(options?.completedLate);

      const updatedInst: ActivityInstance = {
        ...target,
        status,
        completedAt,
        completedLate,
        skipReason: options?.skipReason ?? target.skipReason ?? '',
        missedReason: options?.missedReason ?? target.missedReason ?? '',
      };

      const nextList = instances.map((i) => (i.id === instanceId ? updatedInst : i));
      setInstances(nextList);

      if (!isSandbox) {
        try {
          await updateActivityInstanceStatus(uid, instanceId, {
            status,
            completedAt,
            completedLate,
            skipReason: options?.skipReason,
            missedReason: options?.missedReason,
          });
          const summaryPayload = buildDailySummaryPayload(target.date, uid, nextList, new Date());
          saveDailySummary(uid, summaryPayload).catch(() => {});
        } catch (err) {
          setInstances(previous);
          setActionError(err instanceof Error ? err.message : 'Unable to update activity status.');
        }
      }
    },
    [isSandbox, user, instances]
  );

  const applyRecoveryProposal = useCallback(
    async (proposal: RecoveryProposal) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;

      if (proposal.action === 'skip') {
        await setActivityStatus(proposal.instanceId, 'skipped', {
          skipReason: proposal.reason,
        });
        return;
      }

      if (proposal.action === 'reschedule' && proposal.proposedStartTime && proposal.proposedEndTime) {
        const previous = instances;
        setInstances((prev) =>
          prev.map((i) =>
            i.id === proposal.instanceId
              ? {
                  ...i,
                  startTime: proposal.proposedStartTime!,
                  endTime: proposal.proposedEndTime!,
                  status: 'pending',
                }
              : i
          )
        );
        if (!isSandbox) {
          try {
            await rescheduleActivityInstance(
              uid,
              proposal.instanceId,
              proposal.proposedStartTime,
              proposal.proposedEndTime,
              proposal.durationMinutes
            );
          } catch (err) {
            setInstances(previous);
            setActionError(
              err instanceof Error ? err.message : 'Unable to apply recovery schedule change.'
            );
          }
        }
        return;
      }

      if (proposal.action === 'postpone' && proposal.proposedDate) {
        const orig = instances.find((i) => i.id === proposal.instanceId);
        if (!orig) return;
        const previous = instances;
        await setActivityStatus(proposal.instanceId, 'skipped', {
          skipReason: `Postponed to ${proposal.proposedDate}`,
        });
        const nextInst: Omit<ActivityInstance, 'createdAt' | 'updatedAt'> = {
          id: `${proposal.proposedDate}_${orig.routineId}_${orig.activityId}_postponed`,
          userId: uid,
          routineId: orig.routineId,
          routineTitle: orig.routineTitle,
          activityId: orig.activityId,
          title: orig.title,
          category: orig.category,
          date: proposal.proposedDate,
          startTime: proposal.proposedStartTime || orig.startTime,
          endTime: proposal.proposedEndTime || orig.endTime,
          durationMinutes: orig.durationMinutes,
          priority: orig.priority,
          notes: orig.notes || '',
          reminderMinutesBefore: orig.reminderMinutesBefore ?? 5,
          status: 'pending',
          order: orig.order,
        };
        setInstances((prev) => [...prev.filter((p) => p.id !== nextInst.id), nextInst]);
        if (!isSandbox) {
          try {
            await createActivityInstancesBatch(uid, [nextInst]);
          } catch (err) {
            setInstances(previous);
            setActionError(
              err instanceof Error ? err.message : 'Unable to create postponed activity.'
            );
          }
        }
      }
    },
    [isSandbox, user, instances, setActivityStatus]
  );

  const saveJournal = useCallback(
    async (entry: Omit<JournalEntry, 'userId' | 'createdAt' | 'updatedAt'>) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const previous = journalEntries;
      const isNew = !journalEntries.some((j) => j.id === entry.id);
      const full: JournalEntry = { ...entry, userId: uid };
      setJournalEntries((prev) =>
        isNew ? [full, ...prev] : prev.map((j) => (j.id === entry.id ? full : j))
      );
      if (!isSandbox) {
        try {
          await saveJournalEntry(uid, entry);
        } catch (err) {
          setJournalEntries(previous);
          setActionError(err instanceof Error ? err.message : 'Unable to save journal entry.');
        }
      }
    },
    [isSandbox, user, journalEntries]
  );

  const updateNotificationPrefs = useCallback(
    async (prefs: Omit<NotificationSettings, 'userId' | 'updatedAt'>) => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;
      const previous = notificationSettings;
      setNotificationSettings({ ...prefs, userId: uid });
      if (!isSandbox) {
        try {
          await saveNotificationSettings(uid, prefs);
        } catch (err) {
          setNotificationSettings(previous);
          setActionError(err instanceof Error ? err.message : 'Unable to save settings.');
        }
      }
    },
    [isSandbox, user, notificationSettings]
  );

  const resolveRecommendation = useCallback(
    async (rec: AdaptiveRecommendation, decision: 'accepted' | 'rejected') => {
      const uid = isSandbox ? 'sandbox-user' : user?.uid;
      if (!uid) return;

      const previousRecs = recommendations;
      if (decision === 'accepted' && rec.targetRoutineId && rec.targetActivityId) {
        const routine = routines.find((r) => r.id === rec.targetRoutineId);
        if (routine) {
          const updatedRoutine: Routine = {
            ...routine,
            activities: routine.activities.map((a) => {
              if (a.id !== rec.targetActivityId) return a;
              return {
                ...a,
                startTime: rec.proposedStartTime || a.startTime,
                endTime: rec.proposedEndTime || a.endTime,
                durationMinutes: rec.proposedDurationMinutes || a.durationMinutes,
              };
            }),
          };
          await upsertRoutine(updatedRoutine, false);
        }
      }

      setRecommendations((prev) =>
        prev.map((r) => (r.id === rec.id ? { ...r, status: decision } : r))
      );
      if (!isSandbox) {
        try {
          await saveAdaptiveRecommendation(uid, { ...rec, status: decision });
        } catch (err) {
          setRecommendations(previousRecs);
          setActionError(
            err instanceof Error ? err.message : 'Unable to update recommendation status.'
          );
        }
      }
    },
    [isSandbox, user, routines, recommendations, upsertRoutine]
  );

  const clearAdaptiveHistory = useCallback(async () => {
    const uid = isSandbox ? 'sandbox-user' : user?.uid;
    if (!uid) return;
    const previous = recommendations;
    syncedRecIdsRef.current.clear();
    setRecommendations([]);
    if (!isSandbox) {
      try {
        await clearAdaptiveRecommendations(uid);
      } catch (err) {
        setRecommendations(previous);
        setActionError(err instanceof Error ? err.message : 'Unable to clear analysis history.');
      }
    }
  }, [isSandbox, user, recommendations]);

  const clearErrors = useCallback(() => {
    setAuthError(null);
    setActionError(null);
  }, []);

  const value: DisciplineContextValue = {
    authReady,
    user,
    isSandbox,
    profile,
    loadingData,
    authError,
    actionError,
    clearErrors,
    activeTab,
    setActiveTab,
    selectedHistoryDate,
    setSelectedHistoryDate,
    theme,
    toggleTheme,
    workspaceToken,
    connectGoogleWorkspace,
    disconnectGoogleWorkspace,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    enterSandboxMode,
    logout,
    completeOnboarding,
    updateAccountProfile,
    deleteAccount,
    routines,
    templates,
    instances,
    journalEntries,
    achievements,
    notificationSettings,
    recommendations,
    todayStr,
    todayInstances,
    dailyMetrics,
    weeklyMetrics,
    monthlyMetrics,
    overallMetrics,
    metricsByDate,
    streaks,
    weekdayStats,
    behaviorReport,
    recoveryPlan,
    upsertRoutine,
    duplicateRoutine,
    setRoutineActive,
    removeRoutine,
    upsertTemplate,
    removeTemplate,
    applyTemplateToWeekdays,
    copyDayToWeekdays,
    setActivityStatus,
    applyRecoveryProposal,
    saveJournal,
    updateNotificationPrefs,
    resolveRecommendation,
    clearAdaptiveHistory,
  };

  return <DisciplineContext.Provider value={value}>{children}</DisciplineContext.Provider>;
}

export function useDiscipline() {
  const ctx = useContext(DisciplineContext);
  if (!ctx) throw new Error('useDiscipline must be used inside DisciplineProvider');
  return ctx;
}
