import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import type http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { checkDatabaseHealth, closeDatabasePool } from './src/db/index.ts';
import {
  clearAdaptiveRecommendationsSql,
  createActivityInstancesBatchSql,
  deleteRoutineSql,
  deleteTemplateSql,
  deleteUserAccountSql,
  getBootstrapWorkspace,
  migrateLegacyFirestoreWorkspaceSql,
  rescheduleActivityInstanceSql,
  saveAdaptiveRecommendationSql,
  saveDailySummarySql,
  saveJournalEntrySql,
  saveNotificationSettingsSql,
  saveRoutineSql,
  saveTemplateSql,
  saveUserProfileSql,
  toggleRoutineActiveSql,
  unlockAchievementSql,
  updateActivityInstanceStatusSql,
  type LegacyFirestoreMigrationPayload,
} from './src/db/repository.ts';
import {
  FIELD_LIMITS,
  type AchievementRecord,
  type ActivityInstance,
  type AdaptiveRecommendation,
  type DailySummary,
  type JournalEntry,
  type NotificationSettings,
  type Routine,
  type RoutineTemplate,
  type UserProfile,
} from './src/types/discipline.ts';
import {
  assertValidDateStr,
  assertValidId,
  assertValidTimeStr,
  clampNonNegInt,
  HttpError,
  isValidAccountType,
  isValidPriority,
  isValidRecStatus,
  isValidRecType,
  isValidStatus,
  isValidThemePreference,
  validateActivitiesList,
  ValidationError,
} from './src/utils/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Lightweight in-memory rate limiter for AI endpoints (15 requests / 10 min per user/IP)
const AI_RATE_WINDOW_MS = 10 * 60 * 1000;
const AI_RATE_MAX = 15;
const aiRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkAiRateLimit(key: string): boolean {
  const now = Date.now();
  if (aiRateBuckets.size > 5000) {
    for (const [k, v] of aiRateBuckets.entries()) {
      if (v.resetAt <= now) aiRateBuckets.delete(k);
    }
  }
  const bucket = aiRateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    aiRateBuckets.set(key, { count: 1, resetAt: now + AI_RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= AI_RATE_MAX) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function handleRouteError(res: express.Response, error: unknown, fallbackMessage: string) {
  if (error instanceof HttpError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  const msg = error instanceof Error ? error.message : fallbackMessage;
  res.status(500).json({ error: msg || fallbackMessage });
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Baseline security headers (preserve iframe embed compatibility for preview environments)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.get('/api/health', async (_req, res) => {
  const dbOk = await checkDatabaseHealth();
  if (!dbOk) {
    res.status(503).json({ status: 'degraded', service: 'DisciplineOS', database: 'unreachable' });
    return;
  }
  res.json({ status: 'ok', service: 'DisciplineOS', database: 'connected' });
});

app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const data = await getBootstrapWorkspace(uid);
    res.json(data);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to load workspace.');
  }
});

app.post('/api/migrate/from-firestore', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const payload = (req.body || {}) as LegacyFirestoreMigrationPayload;
    await migrateLegacyFirestoreWorkspaceSql(uid, payload);
    const updated = await getBootstrapWorkspace(uid);
    res.json(updated);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Migration failed.');
  }
});

app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const body = (req.body || {}) as Partial<Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>>;
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (!displayName) {
      throw new ValidationError('Display name is required.');
    }
    if (body.accountType !== undefined && !isValidAccountType(body.accountType)) {
      throw new ValidationError('Invalid accountType.');
    }
    if (body.themePreference !== undefined && !isValidThemePreference(body.themePreference)) {
      throw new ValidationError('Invalid themePreference.');
    }
    if (body.focusGoals !== undefined && !Array.isArray(body.focusGoals)) {
      throw new ValidationError('focusGoals must be an array.');
    }
    const cleanProfile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
      displayName: displayName.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
      email: typeof body.email === 'string' ? body.email.trim().slice(0, 200) : '',
      accountType: body.accountType ?? 'personal',
      organizationId: body.organizationId ? assertValidId(body.organizationId, 'organizationId') : undefined,
      timezone:
        typeof body.timezone === 'string' && body.timezone.trim()
          ? body.timezone.trim().slice(0, 64)
          : 'UTC',
      onboardingCompleted: Boolean(body.onboardingCompleted),
      focusGoals: (body.focusGoals || [])
        .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
        .map((g) => g.trim().slice(0, 48))
        .slice(0, FIELD_LIMITS.MAX_FOCUS_GOALS),
      adaptiveEngineEnabled: body.adaptiveEngineEnabled ?? true,
      themePreference: body.themePreference ?? 'light',
    };
    const saved = await saveUserProfileSql(uid, cleanProfile);
    res.json(saved);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to save profile.');
  }
});

function validateRoutineInput(raw: unknown, overrideId?: string): Routine {
  const r = (raw || {}) as Partial<Routine>;
  const id = assertValidId(overrideId ?? r.id, 'routine id');
  const title = typeof r.title === 'string' ? r.title.trim() : '';
  if (!title) {
    throw new ValidationError('Routine title is required.');
  }
  const weekdays = Array.isArray(r.weekdays)
    ? Array.from(new Set(r.weekdays)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : [];
  const activities = validateActivitiesList(r.activities || []);

  return {
    id,
    userId: '',
    title: title.slice(0, FIELD_LIMITS.ROUTINE_TITLE_MAX),
    description: String(r.description || '').trim().slice(0, FIELD_LIMITS.ROUTINE_DESC_MAX),
    category: String(r.category || 'General').trim().slice(0, FIELD_LIMITS.CATEGORY_MAX),
    weekdays,
    active: r.active ?? true,
    activities,
    organizationId: r.organizationId ? assertValidId(r.organizationId, 'organizationId') : undefined,
  };
}

app.post('/api/routines', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const routine = validateRoutineInput(req.body);
    const saved = await saveRoutineSql(uid, routine);
    res.json(saved);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to save routine.');
  }
});

app.put('/api/routines/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const routine = validateRoutineInput(req.body, String(req.params.id));
    const saved = await saveRoutineSql(uid, routine);
    res.json(saved);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to update routine.');
  }
});

app.patch('/api/routines/:id/active', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = assertValidId(String(req.params.id), 'routine id');
    const body = (req.body || {}) as { active?: unknown };
    if (typeof body.active !== 'boolean') {
      throw new ValidationError('Boolean active field is required.');
    }
    await toggleRoutineActiveSql(uid, id, body.active);
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to update routine status.');
  }
});

app.delete('/api/routines/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = assertValidId(String(req.params.id), 'routine id');
    await deleteRoutineSql(uid, id);
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to delete routine.');
  }
});

function validateTemplateInput(raw: unknown, overrideId?: string): RoutineTemplate {
  const t = (raw || {}) as Partial<RoutineTemplate>;
  const id = assertValidId(overrideId ?? t.id, 'template id');
  const title = typeof t.title === 'string' ? t.title.trim() : '';
  if (!title) {
    throw new ValidationError('Template title is required.');
  }
  const activities = validateActivitiesList(t.activities || []);

  return {
    id,
    userId: '',
    title: title.slice(0, FIELD_LIMITS.ROUTINE_TITLE_MAX),
    description: String(t.description || '').trim().slice(0, FIELD_LIMITS.ROUTINE_DESC_MAX),
    category: String(t.category || 'General').trim().slice(0, FIELD_LIMITS.CATEGORY_MAX),
    activities,
    isShared: Boolean(t.isShared),
    organizationId: t.organizationId ? assertValidId(t.organizationId, 'organizationId') : undefined,
  };
}

app.post('/api/templates', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const template = validateTemplateInput(req.body);
    const saved = await saveTemplateSql(uid, template);
    res.json(saved);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to save template.');
  }
});

app.put('/api/templates/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const template = validateTemplateInput(req.body, String(req.params.id));
    const saved = await saveTemplateSql(uid, template);
    res.json(saved);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to update template.');
  }
});

app.delete('/api/templates/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = assertValidId(String(req.params.id), 'template id');
    await deleteTemplateSql(uid, id);
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to delete template.');
  }
});

app.post('/api/instances/batch', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rawInstances = (req.body as { instances?: unknown })?.instances;
    if (!Array.isArray(rawInstances)) {
      throw new ValidationError('instances array is required.');
    }
    if (rawInstances.length > 200) {
      throw new ValidationError('Batch cannot exceed 200 instances.');
    }

    const cleanInstances: Omit<ActivityInstance, 'createdAt' | 'updatedAt'>[] = rawInstances.map(
      (raw, idx) => {
        const inst = (raw || {}) as Partial<ActivityInstance>;
        const priority = inst.priority ?? 'medium';
        const status = inst.status ?? 'pending';
        if (!isValidPriority(priority)) {
          throw new ValidationError(`Invalid priority at instances[${idx}].`);
        }
        if (!isValidStatus(status)) {
          throw new ValidationError(`Invalid status at instances[${idx}].`);
        }
        const title = typeof inst.title === 'string' ? inst.title.trim() : '';
        if (!title) {
          throw new ValidationError(`Title is required at instances[${idx}].`);
        }
        return {
          id: assertValidId(inst.id, `instances[${idx}].id`),
          userId: uid,
          routineId: assertValidId(inst.routineId, `instances[${idx}].routineId`),
          routineTitle: String(inst.routineTitle || 'Routine')
            .trim()
            .slice(0, FIELD_LIMITS.ROUTINE_TITLE_MAX),
          activityId: assertValidId(inst.activityId, `instances[${idx}].activityId`),
          title: title.slice(0, FIELD_LIMITS.ACTIVITY_TITLE_MAX),
          category: String(inst.category || 'General')
            .trim()
            .slice(0, FIELD_LIMITS.CATEGORY_MAX),
          date: assertValidDateStr(inst.date, `instances[${idx}].date`),
          startTime: assertValidTimeStr(inst.startTime, `instances[${idx}].startTime`),
          endTime: assertValidTimeStr(inst.endTime, `instances[${idx}].endTime`),
          durationMinutes: Math.max(
            1,
            Math.min(1440, Math.round(Number(inst.durationMinutes) || 30))
          ),
          priority,
          notes: String(inst.notes || '').trim().slice(0, FIELD_LIMITS.NOTES_MAX),
          reminderMinutesBefore: Math.max(
            0,
            Math.min(120, Math.round(Number(inst.reminderMinutesBefore ?? 5)))
          ),
          status,
          completedAt: inst.completedAt ? String(inst.completedAt).slice(0, 64) : undefined,
          completedLate: Boolean(inst.completedLate),
          skipReason: inst.skipReason
            ? String(inst.skipReason).slice(0, FIELD_LIMITS.SKIP_REASON_MAX)
            : undefined,
          missedReason: inst.missedReason
            ? String(inst.missedReason).slice(0, FIELD_LIMITS.MISSED_REASON_MAX)
            : undefined,
          order: clampNonNegInt(inst.order ?? idx, 500),
        };
      }
    );

    await createActivityInstancesBatchSql(uid, cleanInstances);
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to create activity instances.');
  }
});

app.patch('/api/instances/:id/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = assertValidId(String(req.params.id), 'instance id');
    const updates = (req.body || {}) as {
      status?: unknown;
      completedAt?: unknown;
      completedLate?: unknown;
      skipReason?: unknown;
      missedReason?: unknown;
    };
    if (!isValidStatus(updates.status)) {
      throw new ValidationError('Valid activity status is required.');
    }
    await updateActivityInstanceStatusSql(uid, id, {
      status: updates.status,
      completedAt:
        typeof updates.completedAt === 'string' ? updates.completedAt.slice(0, 64) : undefined,
      completedLate: Boolean(updates.completedLate),
      skipReason:
        typeof updates.skipReason === 'string'
          ? updates.skipReason.slice(0, FIELD_LIMITS.SKIP_REASON_MAX)
          : undefined,
      missedReason:
        typeof updates.missedReason === 'string'
          ? updates.missedReason.slice(0, FIELD_LIMITS.MISSED_REASON_MAX)
          : undefined,
    });
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to update activity status.');
  }
});

app.patch('/api/instances/:id/reschedule', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = assertValidId(String(req.params.id), 'instance id');
    const body = (req.body || {}) as {
      startTime?: unknown;
      endTime?: unknown;
      durationMinutes?: unknown;
    };
    const startTime = assertValidTimeStr(body.startTime, 'startTime');
    const endTime = assertValidTimeStr(body.endTime, 'endTime');
    const durationMinutes = Math.max(
      1,
      Math.min(1440, Math.round(Number(body.durationMinutes) || 30))
    );
    await rescheduleActivityInstanceSql(uid, id, startTime, endTime, durationMinutes);
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to reschedule activity.');
  }
});

app.put('/api/summaries/:date', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const dateStr = assertValidDateStr(String(req.params.date), 'date');
    const body = (req.body || {}) as Partial<Omit<DailySummary, 'updatedAt'>>;
    const summary: Omit<DailySummary, 'updatedAt'> = {
      date: dateStr,
      userId: uid,
      completedCount: clampNonNegInt(body.completedCount, 500),
      missedCount: clampNonNegInt(body.missedCount, 500),
      skippedCount: clampNonNegInt(body.skippedCount, 500),
      pendingCount: clampNonNegInt(body.pendingCount, 500),
      eligibleCount: clampNonNegInt(body.eligibleCount, 500),
      focusMinutes: clampNonNegInt(body.focusMinutes, 5000),
    };
    await saveDailySummarySql(uid, summary);
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to save daily summary.');
  }
});

app.put('/api/journal/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = assertValidId(String(req.params.id), 'journal entry id');
    const body = (req.body || {}) as Partial<
      Omit<JournalEntry, 'userId' | 'createdAt' | 'updatedAt'>
    >;
    const date = assertValidDateStr(body.date || id, 'date');
    const entry: Omit<JournalEntry, 'userId' | 'createdAt' | 'updatedAt'> = {
      id,
      date,
      wentWell: String(body.wentWell || '').slice(0, FIELD_LIMITS.JOURNAL_FIELD_MAX),
      missedWhat: String(body.missedWhat || '').slice(0, FIELD_LIMITS.JOURNAL_FIELD_MAX),
      missedWhy: String(body.missedWhy || '').slice(0, FIELD_LIMITS.JOURNAL_FIELD_MAX),
      improveTomorrow: String(body.improveTomorrow || '').slice(
        0,
        FIELD_LIMITS.JOURNAL_FIELD_MAX
      ),
    };
    const saved = await saveJournalEntrySql(uid, entry);
    res.json(saved);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to save journal entry.');
  }
});

app.post('/api/achievements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const body = (req.body || {}) as Partial<Omit<AchievementRecord, 'userId' | 'unlockedAt'>>;
    const id = assertValidId(body.id, 'achievement id');
    const key = assertValidId(body.key, 'achievement key');
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      throw new ValidationError('Achievement title is required.');
    }
    await unlockAchievementSql(uid, {
      id,
      key,
      title: title.slice(0, 100),
      description: String(body.description || '').slice(0, 300),
    });
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to unlock achievement.');
  }
});

app.put('/api/settings/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const body = (req.body || {}) as Partial<Omit<NotificationSettings, 'userId' | 'updatedAt'>>;
    const dailyReminderTime = body.dailyReminderTime
      ? assertValidTimeStr(body.dailyReminderTime, 'dailyReminderTime')
      : '07:00';
    const eodReviewTime = body.eodReviewTime
      ? assertValidTimeStr(body.eodReviewTime, 'eodReviewTime')
      : '21:00';

    const saved = await saveNotificationSettingsSql(uid, {
      activityReminders: Boolean(body.activityReminders),
      upcomingReminders: Boolean(body.upcomingReminders),
      dailyRoutineReminder: Boolean(body.dailyRoutineReminder),
      dailyReminderTime,
      eodReviewReminder: Boolean(body.eodReviewReminder),
      eodReviewTime,
      weeklyReviewReminder: Boolean(body.weeklyReviewReminder),
      browserNotificationsEnabled: Boolean(body.browserNotificationsEnabled),
    });
    res.json(saved);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to save notification preferences.');
  }
});

app.put('/api/adaptive/recommendations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = assertValidId(String(req.params.id), 'recommendation id');
    const body = (req.body || {}) as Partial<
      Omit<AdaptiveRecommendation, 'userId' | 'createdAt' | 'updatedAt'>
    >;
    if (!isValidRecType(body.type)) {
      throw new ValidationError('Invalid recommendation type.');
    }
    const status = body.status ?? 'pending';
    if (!isValidRecStatus(status)) {
      throw new ValidationError('Invalid recommendation status.');
    }
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      throw new ValidationError('Recommendation title is required.');
    }
    const saved = await saveAdaptiveRecommendationSql(uid, {
      id,
      type: body.type,
      title: title.slice(0, 160),
      problem: String(body.problem || '').slice(0, 600),
      evidence: String(body.evidence || '').slice(0, 600),
      suggestedImprovement: String(body.suggestedImprovement || '').slice(0, 600),
      expectedBenefit: String(body.expectedBenefit || '').slice(0, 400),
      status,
      targetRoutineId: body.targetRoutineId
        ? assertValidId(body.targetRoutineId, 'targetRoutineId')
        : undefined,
      targetActivityId: body.targetActivityId
        ? assertValidId(body.targetActivityId, 'targetActivityId')
        : undefined,
      proposedStartTime: body.proposedStartTime
        ? assertValidTimeStr(body.proposedStartTime, 'proposedStartTime')
        : undefined,
      proposedEndTime: body.proposedEndTime
        ? assertValidTimeStr(body.proposedEndTime, 'proposedEndTime')
        : undefined,
      proposedDurationMinutes:
        body.proposedDurationMinutes !== undefined
          ? Math.max(1, Math.min(1440, Math.round(Number(body.proposedDurationMinutes))))
          : undefined,
    });
    res.json(saved);
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to save recommendation.');
  }
});

app.delete('/api/adaptive/recommendations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await clearAdaptiveRecommendationsSql(uid);
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to clear recommendations.');
  }
});

app.delete('/api/account', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const authTime = req.user!.auth_time;
    const nowSec = Math.floor(Date.now() / 1000);
    // Require sign-in within the last 5 minutes to prevent wiping SQL data before Firebase user.delete() succeeds
    if (!authTime || nowSec - authTime > 300) {
      res.status(403).json({
        error: 'For security, please sign out and sign back in before deleting your account.',
      });
      return;
    }
    await deleteUserAccountSql(uid);
    res.json({ ok: true });
  } catch (error: unknown) {
    handleRouteError(res, error, 'Unable to delete account data.');
  }
});

app.post('/api/adaptive/explain', requireAuth, async (req: AuthRequest, res) => {
  const rateKey = req.user?.uid || req.ip || 'anon';
  if (!checkAiRateLimit(rateKey)) {
    res.status(429).json({
      error: 'Too many explanation requests. Please wait a few minutes before retrying.',
    });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Deterministic analytics remain active.',
    });
    return;
  }

  const body = req.body as {
    sampleCount?: number;
    daysAnalyzed?: number;
    bestTimeSlot?: string | null;
    frequentlyMissed?: { title: string; missed: number; total: number; missRate: number }[];
    overloadedDaysCount?: number;
    recommendations?: { title: string; problem: string; suggestedImprovement: string }[];
    recentMissedReasons?: string[];
  };

  if (!body || typeof body.sampleCount !== 'number' || body.sampleCount < 5) {
    res.status(400).json({
      error: 'Insufficient historical activity data (minimum 5 eligible activities required).',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const summaryPrompt = JSON.stringify({
      sampleCount: body.sampleCount,
      daysAnalyzed: body.daysAnalyzed,
      bestTimeSlot: body.bestTimeSlot,
      frequentlyMissed: (body.frequentlyMissed || []).slice(0, 5),
      overloadedDaysCount: body.overloadedDaysCount || 0,
      recommendations: (body.recommendations || []).slice(0, 4),
      recentMissedReasons: (body.recentMissedReasons || []).slice(0, 6),
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze this verified routine execution summary and provide practical, evidence-grounded coaching notes:\n${summaryPrompt}`,
      config: {
        systemInstruction:
          'You are the Adaptive Discipline Engine analyst for DisciplineOS. Base every statement strictly on the provided numbers. Never invent statistics, never guarantee future outcomes, and keep explanations concise, actionable, and calm.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description:
                '2-3 sentence summary of observed execution patterns grounded strictly in the provided data.',
            },
            keyBottleneck: {
              type: Type.STRING,
              description: 'Single most important schedule friction point observed.',
            },
            practicalNextStep: {
              type: Type.STRING,
              description: 'One concrete, realistic adjustment the user can test over the next 3 days.',
            },
          },
          required: ['summary', 'keyBottleneck', 'practicalNextStep'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    console.error('Adaptive Gemini explain error:', err);
    res.status(502).json({
      error:
        'Unable to generate natural-language explanation right now. Deterministic recommendations are still ready.',
    });
  }
});

app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
);

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server: http.Server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`DisciplineOS server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down DisciplineOS gracefully...`);
    server.close(async () => {
      try {
        await closeDatabasePool();
      } catch {
        // Ignore pool close errors during exit
      }
      process.exit(0);
    });
    // Force exit after 8s if connections hang
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
