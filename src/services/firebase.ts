import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  browserLocalPersistence,
  signInWithPopup,
  reauthenticateWithPopup,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AchievementRecord,
  ActivityInstance,
  AdaptiveRecommendation,
  DailySummary,
  JournalEntry,
  NotificationSettings,
  Routine,
  RoutineTemplate,
  UserProfile,
} from '../types/discipline';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

const app = initializeApp(firebaseConfig);
const legacyDbId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-92156f30-e2b1-4cf6-b983-cf170bc7e4b9';
const legacyFirestoreDb = getFirestore(app, legacyDbId);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => googleProvider.addScope(scope));
googleProvider.setCustomParameters({ prompt: 'select_account' });

setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('Auth persistence setup notice:', err);
});

// Strict in-memory cache for Google Workspace OAuth access token (never localStorage/sessionStorage)
let cachedWorkspaceAccessToken: string | null = null;

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function setWorkspaceAccessToken(token: string | null): void {
  cachedWorkspaceAccessToken = token;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
}

export async function requestGoogleWorkspaceAccessToken(
  currentUser?: User | null
): Promise<{ user: User; accessToken: string }> {
  const provider = new GoogleAuthProvider();
  WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({ prompt: 'consent select_account' });

  const hasGoogleProvider = Boolean(
    currentUser?.providerData?.some((p) => p.providerId === 'google.com')
  );

  const result =
    currentUser && hasGoogleProvider
      ? await reauthenticateWithPopup(currentUser, provider)
      : await signInWithPopup(auth, provider);

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Unable to obtain Google Workspace access token from sign-in.');
  }

  cachedWorkspaceAccessToken = credential.accessToken;
  return { user: result.user, accessToken: credential.accessToken };
}

export async function getFreshIdToken(): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required.');
  }
  return currentUser.getIdToken();
}

export interface LegacyFirestoreWorkspace {
  profile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> | null;
  routines: Routine[];
  templates: RoutineTemplate[];
  activityInstances: ActivityInstance[];
  dailySummaries: DailySummary[];
  journalEntries: JournalEntry[];
  achievements: AchievementRecord[];
  notificationSettings: Omit<NotificationSettings, 'userId' | 'updatedAt'> | null;
  recommendations: AdaptiveRecommendation[];
}

export async function readLegacyFirestoreWorkspace(
  uid: string
): Promise<LegacyFirestoreWorkspace> {
  const safeSubcollection = async <T>(name: string): Promise<T[]> => {
    try {
      const snap = await getDocs(
        query(collection(legacyFirestoreDb, 'users', uid, name), where('userId', '==', uid))
      );
      return snap.docs.map((d) => d.data() as T);
    } catch {
      return [];
    }
  };

  let profile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> | null = null;
  try {
    const profileSnap = await getDoc(doc(legacyFirestoreDb, 'users', uid, 'profile', 'main'));
    if (profileSnap.exists()) {
      const p = profileSnap.data() as UserProfile;
      profile = {
        displayName: p.displayName,
        email: p.email,
        accountType: p.accountType,
        organizationId: p.organizationId,
        timezone: p.timezone,
        onboardingCompleted: p.onboardingCompleted,
        focusGoals: p.focusGoals,
        adaptiveEngineEnabled: p.adaptiveEngineEnabled,
        themePreference: p.themePreference,
      };
    }
  } catch {
    profile = null;
  }

  let notif: Omit<NotificationSettings, 'userId' | 'updatedAt'> | null = null;
  try {
    const notifSnap = await getDoc(
      doc(legacyFirestoreDb, 'users', uid, 'notificationSettings', 'main')
    );
    if (notifSnap.exists()) {
      const n = notifSnap.data() as NotificationSettings;
      notif = {
        activityReminders: n.activityReminders,
        upcomingReminders: n.upcomingReminders,
        dailyRoutineReminder: n.dailyRoutineReminder,
        dailyReminderTime: n.dailyReminderTime,
        eodReviewReminder: n.eodReviewReminder,
        eodReviewTime: n.eodReviewTime,
        weeklyReviewReminder: n.weeklyReviewReminder,
        browserNotificationsEnabled: n.browserNotificationsEnabled,
      };
    }
  } catch {
    notif = null;
  }

  const [
    routines,
    templates,
    activityInstances,
    dailySummaries,
    journalEntries,
    achievements,
    recommendations,
  ] = await Promise.all([
    safeSubcollection<Routine>('routines'),
    safeSubcollection<RoutineTemplate>('templates'),
    safeSubcollection<ActivityInstance>('activityInstances'),
    safeSubcollection<DailySummary>('dailySummaries'),
    safeSubcollection<JournalEntry>('journalEntries'),
    safeSubcollection<AchievementRecord>('achievements'),
    safeSubcollection<AdaptiveRecommendation>('adaptiveRecommendations'),
  ]);

  return {
    profile,
    routines,
    templates,
    activityInstances,
    dailySummaries,
    journalEntries,
    achievements,
    notificationSettings: notif,
    recommendations,
  };
}
