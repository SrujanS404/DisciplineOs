import { auth, getFreshIdToken, type LegacyFirestoreWorkspace } from './firebase';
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

export interface BootstrapWorkspaceResponse {
  profile: UserProfile | null;
  migratedFromFirestore: boolean;
  routines: Routine[];
  templates: RoutineTemplate[];
  instances: ActivityInstance[];
  journalEntries: JournalEntry[];
  achievements: AchievementRecord[];
  notificationSettings: NotificationSettings;
  recommendations: AdaptiveRecommendation[];
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = await getFreshIdToken();
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) errMsg = data.error;
    } catch {
      // Ignore parse failure
    }
    throw new Error(errMsg);
  }
  return res.json() as Promise<T>;
}

export async function bootstrapWorkspace(): Promise<BootstrapWorkspaceResponse> {
  return apiRequest<BootstrapWorkspaceResponse>('/api/bootstrap');
}

export async function migrateFromFirestore(
  payload: LegacyFirestoreWorkspace
): Promise<BootstrapWorkspaceResponse> {
  return apiRequest<BootstrapWorkspaceResponse>('/api/migrate/from-firestore', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function saveUserProfile(
  _uid: string,
  profile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>
): Promise<UserProfile> {
  return apiRequest<UserProfile>('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}

export async function saveRoutine(
  _uid: string,
  routine: Routine,
  isNew: boolean
): Promise<Routine> {
  if (isNew) {
    return apiRequest<Routine>('/api/routines', {
      method: 'POST',
      body: JSON.stringify(routine),
    });
  }
  return apiRequest<Routine>(`/api/routines/${encodeURIComponent(routine.id)}`, {
    method: 'PUT',
    body: JSON.stringify(routine),
  });
}

export async function toggleRoutineActive(
  _uid: string,
  routineId: string,
  active: boolean
): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/routines/${encodeURIComponent(routineId)}/active`, {
    method: 'PATCH',
    body: JSON.stringify({ active }),
  });
}

export async function deleteRoutine(_uid: string, routineId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/routines/${encodeURIComponent(routineId)}`, {
    method: 'DELETE',
  });
}

export async function saveTemplate(
  _uid: string,
  template: RoutineTemplate,
  isNew: boolean
): Promise<RoutineTemplate> {
  if (isNew) {
    return apiRequest<RoutineTemplate>('/api/templates', {
      method: 'POST',
      body: JSON.stringify(template),
    });
  }
  return apiRequest<RoutineTemplate>(`/api/templates/${encodeURIComponent(template.id)}`, {
    method: 'PUT',
    body: JSON.stringify(template),
  });
}

export async function deleteTemplate(_uid: string, templateId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/templates/${encodeURIComponent(templateId)}`, {
    method: 'DELETE',
  });
}

export async function createActivityInstancesBatch(
  _uid: string,
  instances: Omit<ActivityInstance, 'createdAt' | 'updatedAt'>[]
): Promise<void> {
  if (instances.length === 0) return;
  await apiRequest<{ ok: boolean }>('/api/instances/batch', {
    method: 'POST',
    body: JSON.stringify({ instances }),
  });
}

export async function updateActivityInstanceStatus(
  _uid: string,
  instanceId: string,
  updates: {
    status: ActivityInstance['status'];
    completedAt?: string;
    completedLate?: boolean;
    skipReason?: string;
    missedReason?: string;
  }
): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/instances/${encodeURIComponent(instanceId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function rescheduleActivityInstance(
  _uid: string,
  instanceId: string,
  startTime: string,
  endTime: string,
  durationMinutes: number
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/instances/${encodeURIComponent(instanceId)}/reschedule`,
    {
      method: 'PATCH',
      body: JSON.stringify({ startTime, endTime, durationMinutes }),
    }
  );
}

export async function saveDailySummary(
  _uid: string,
  summary: Omit<DailySummary, 'updatedAt'>
): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/summaries/${encodeURIComponent(summary.date)}`, {
    method: 'PUT',
    body: JSON.stringify(summary),
  });
}

export async function saveJournalEntry(
  _uid: string,
  entry: Omit<JournalEntry, 'userId' | 'createdAt' | 'updatedAt'>
): Promise<JournalEntry> {
  return apiRequest<JournalEntry>(`/api/journal/${encodeURIComponent(entry.id)}`, {
    method: 'PUT',
    body: JSON.stringify(entry),
  });
}

export async function unlockAchievement(
  _uid: string,
  achievement: Omit<AchievementRecord, 'userId' | 'unlockedAt'>
): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/achievements', {
    method: 'POST',
    body: JSON.stringify(achievement),
  });
}

export async function saveNotificationSettings(
  _uid: string,
  settings: Omit<NotificationSettings, 'userId' | 'updatedAt'>
): Promise<NotificationSettings> {
  return apiRequest<NotificationSettings>('/api/settings/notifications', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export async function saveAdaptiveRecommendation(
  _uid: string,
  rec: Omit<AdaptiveRecommendation, 'userId' | 'createdAt' | 'updatedAt'>
): Promise<AdaptiveRecommendation> {
  return apiRequest<AdaptiveRecommendation>(
    `/api/adaptive/recommendations/${encodeURIComponent(rec.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(rec),
    }
  );
}

export async function clearAdaptiveRecommendations(_uid: string): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/adaptive/recommendations', {
    method: 'DELETE',
  });
}

export async function deleteAllUserDataAndAccount(uid: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error('You must be signed in as this account to delete it.');
  }

  const tokenResult = await currentUser.getIdTokenResult();
  const authTimeSec = tokenResult.authTime
    ? Math.floor(new Date(tokenResult.authTime).getTime() / 1000)
    : 0;
  const nowSec = Math.floor(Date.now() / 1000);
  if (!authTimeSec || nowSec - authTimeSec > 280) {
    const err = new Error(
      'For security, please sign out and sign back in before deleting your account.'
    ) as Error & { code?: string };
    err.code = 'auth/requires-recent-login';
    throw err;
  }

  await apiRequest<{ ok: boolean }>('/api/account', {
    method: 'DELETE',
  });

  await currentUser.delete();
}
