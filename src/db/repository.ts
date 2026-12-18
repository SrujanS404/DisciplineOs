import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db, withDbRetry } from './index.ts';
import {
  achievements,
  activityInstances,
  adaptiveRecommendations,
  dailySummaries,
  journalEntries,
  notificationSettings,
  routineActivities,
  routines,
  routineTemplates,
  templateActivities,
  users,
} from './schema.ts';
import {
  FIELD_LIMITS,
  type AchievementRecord,
  type ActivityInstance,
  type AdaptiveRecommendation,
  type DailySummary,
  type JournalEntry,
  type NotificationSettings,
  type Routine,
  type RoutineActivity,
  type RoutineTemplate,
  type UserProfile,
} from '../types/discipline.ts';
import { ForbiddenError, HttpError, NotFoundError } from '../utils/validation.ts';

function clampStr(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').replace(/\0/g, '').trim().slice(0, maxLen);
}

function dbError(message: string, error: unknown): never {
  if (error instanceof HttpError) {
    throw error;
  }
  console.error(message, error);
  throw new Error('Database operation failed. Please try again.', { cause: error });
}

function mapUserRowToProfile(row: typeof users.$inferSelect): UserProfile {
  return {
    uid: row.uid,
    displayName: row.displayName,
    email: row.email,
    accountType: (row.accountType as UserProfile['accountType']) || 'personal',
    organizationId: row.organizationId ?? undefined,
    timezone: row.timezone,
    onboardingCompleted: row.onboardingCompleted,
    focusGoals: Array.isArray(row.focusGoals) ? row.focusGoals : [],
    adaptiveEngineEnabled: row.adaptiveEngineEnabled,
    themePreference: (row.themePreference as UserProfile['themePreference']) || 'light',
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapActivityRow(row: typeof routineActivities.$inferSelect): RoutineActivity {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    startTime: row.startTime,
    endTime: row.endTime,
    durationMinutes: row.durationMinutes,
    reminderMinutesBefore: row.reminderMinutesBefore,
    priority: (row.priority as RoutineActivity['priority']) || 'medium',
    notes: row.notes,
    order: row.sortOrder,
  };
}

function mapTemplateActivityRow(row: typeof templateActivities.$inferSelect): RoutineActivity {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    startTime: row.startTime,
    endTime: row.endTime,
    durationMinutes: row.durationMinutes,
    reminderMinutesBefore: row.reminderMinutesBefore,
    priority: (row.priority as RoutineActivity['priority']) || 'medium',
    notes: row.notes,
    order: row.sortOrder,
  };
}

function mapInstanceRow(row: typeof activityInstances.$inferSelect): ActivityInstance {
  return {
    id: row.id,
    userId: row.userUid,
    routineId: row.routineId,
    routineTitle: row.routineTitle,
    activityId: row.activityId,
    title: row.title,
    category: row.category,
    date: row.date,
    startTime: row.startTime,
    endTime: row.endTime,
    durationMinutes: row.durationMinutes,
    priority: (row.priority as ActivityInstance['priority']) || 'medium',
    notes: row.notes,
    reminderMinutesBefore: row.reminderMinutesBefore,
    status: (row.status as ActivityInstance['status']) || 'pending',
    completedAt: row.completedAt || undefined,
    completedLate: row.completedLate,
    skipReason: row.skipReason || undefined,
    missedReason: row.missedReason || undefined,
    order: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapJournalRow(row: typeof journalEntries.$inferSelect): JournalEntry {
  return {
    id: row.id,
    userId: row.userUid,
    date: row.date,
    wentWell: row.wentWell,
    missedWhat: row.missedWhat,
    missedWhy: row.missedWhy,
    improveTomorrow: row.improveTomorrow,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAchievementRow(row: typeof achievements.$inferSelect): AchievementRecord {
  return {
    id: row.id,
    userId: row.userUid,
    key: row.key,
    title: row.title,
    description: row.description,
    unlockedAt: row.unlockedAt.toISOString(),
  };
}

function mapNotificationRow(
  uid: string,
  row: typeof notificationSettings.$inferSelect | undefined
): NotificationSettings {
  if (!row) {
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
  return {
    userId: row.userUid,
    activityReminders: row.activityReminders,
    upcomingReminders: row.upcomingReminders,
    dailyRoutineReminder: row.dailyRoutineReminder,
    dailyReminderTime: row.dailyReminderTime,
    eodReviewReminder: row.eodReviewReminder,
    eodReviewTime: row.eodReviewTime,
    weeklyReviewReminder: row.weeklyReviewReminder,
    browserNotificationsEnabled: row.browserNotificationsEnabled,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapRecommendationRow(
  row: typeof adaptiveRecommendations.$inferSelect
): AdaptiveRecommendation {
  return {
    id: row.id,
    userId: row.userUid,
    type: row.type as AdaptiveRecommendation['type'],
    title: row.title,
    problem: row.problem,
    evidence: row.evidence,
    suggestedImprovement: row.suggestedImprovement,
    expectedBenefit: row.expectedBenefit,
    status: row.status as AdaptiveRecommendation['status'],
    targetRoutineId: row.targetRoutineId ?? undefined,
    targetActivityId: row.targetActivityId ?? undefined,
    proposedStartTime: row.proposedStartTime ?? undefined,
    proposedEndTime: row.proposedEndTime ?? undefined,
    proposedDurationMinutes: row.proposedDurationMinutes ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getBootstrapWorkspace(uid: string) {
  try {
    const [
      userRows,
      routineRows,
      routineActRows,
      templateRows,
      templateActRows,
      instanceRows,
      journalRows,
      achievementRows,
      notifRows,
      recommendationRows,
    ] = await withDbRetry(() =>
      Promise.all([
        db.select().from(users).where(eq(users.uid, uid)),
        db.select().from(routines).where(eq(routines.userUid, uid)).orderBy(asc(routines.createdAt)),
        db
          .select()
          .from(routineActivities)
          .where(eq(routineActivities.userUid, uid))
          .orderBy(asc(routineActivities.sortOrder)),
        db
          .select()
          .from(routineTemplates)
          .where(eq(routineTemplates.userUid, uid))
          .orderBy(asc(routineTemplates.createdAt)),
        db
          .select()
          .from(templateActivities)
          .where(eq(templateActivities.userUid, uid))
          .orderBy(asc(templateActivities.sortOrder)),
        db
          .select()
          .from(activityInstances)
          .where(eq(activityInstances.userUid, uid))
          .orderBy(asc(activityInstances.date), asc(activityInstances.startTime)),
        db
          .select()
          .from(journalEntries)
          .where(eq(journalEntries.userUid, uid))
          .orderBy(desc(journalEntries.date)),
        db.select().from(achievements).where(eq(achievements.userUid, uid)),
        db.select().from(notificationSettings).where(eq(notificationSettings.userUid, uid)),
        db
          .select()
          .from(adaptiveRecommendations)
          .where(eq(adaptiveRecommendations.userUid, uid)),
      ])
    );

    const userRow = userRows[0];
    const actsByRoutine = new Map<string, RoutineActivity[]>();
    for (const act of routineActRows) {
      const list = actsByRoutine.get(act.routineId) || [];
      list.push(mapActivityRow(act));
      actsByRoutine.set(act.routineId, list);
    }

    const actsByTemplate = new Map<string, RoutineActivity[]>();
    for (const act of templateActRows) {
      const list = actsByTemplate.get(act.templateId) || [];
      list.push(mapTemplateActivityRow(act));
      actsByTemplate.set(act.templateId, list);
    }

    const mappedRoutines: Routine[] = routineRows.map((r) => ({
      id: r.id,
      userId: r.userUid,
      title: r.title,
      description: r.description,
      category: r.category,
      weekdays: Array.isArray(r.weekdays) ? r.weekdays : [],
      active: r.active,
      activities: actsByRoutine.get(r.id) || [],
      organizationId: r.organizationId ?? undefined,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    const mappedTemplates: RoutineTemplate[] = templateRows.map((t) => ({
      id: t.id,
      userId: t.userUid,
      title: t.title,
      description: t.description,
      category: t.category,
      activities: actsByTemplate.get(t.id) || [],
      isShared: t.isShared,
      organizationId: t.organizationId ?? undefined,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    }));

    let notif = notifRows[0];
    if (!notif && userRow) {
      const inserted = await db
        .insert(notificationSettings)
        .values({ userUid: uid })
        .onConflictDoNothing({ target: notificationSettings.userUid })
        .returning();
      notif = inserted[0];
    }

    return {
      profile: userRow ? mapUserRowToProfile(userRow) : null,
      migratedFromFirestore: userRow?.migratedFromFirestore ?? false,
      routines: mappedRoutines,
      templates: mappedTemplates,
      instances: instanceRows.map(mapInstanceRow),
      journalEntries: journalRows.map(mapJournalRow),
      achievements: achievementRows.map(mapAchievementRow),
      notificationSettings: mapNotificationRow(uid, notif),
      recommendations: recommendationRows.map(mapRecommendationRow),
    };
  } catch (error) {
    dbError('Failed to load workspace from PostgreSQL:', error);
  }
}

export async function saveUserProfileSql(
  uid: string,
  profile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>
): Promise<UserProfile> {
  try {
    const now = new Date();
    const safeName = clampStr(profile.displayName || 'Discipline User', FIELD_LIMITS.DISPLAY_NAME_MAX);
    const safeEmail = clampStr(profile.email, 200);
    const safeTimezone = clampStr(profile.timezone || 'UTC', 64);
    const safeGoals = (profile.focusGoals || [])
      .slice(0, FIELD_LIMITS.MAX_FOCUS_GOALS)
      .map((g) => clampStr(g, 60));

    const result = await db
      .insert(users)
      .values({
        uid,
        displayName: safeName,
        email: safeEmail,
        accountType: profile.accountType || 'personal',
        organizationId: profile.organizationId ? clampStr(profile.organizationId, 128) : null,
        timezone: safeTimezone,
        onboardingCompleted: Boolean(profile.onboardingCompleted),
        focusGoals: safeGoals,
        adaptiveEngineEnabled: Boolean(profile.adaptiveEngineEnabled),
        themePreference: profile.themePreference || 'light',
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          displayName: safeName,
          email: safeEmail,
          accountType: profile.accountType || 'personal',
          organizationId: profile.organizationId ? clampStr(profile.organizationId, 128) : null,
          timezone: safeTimezone,
          onboardingCompleted: Boolean(profile.onboardingCompleted),
          focusGoals: safeGoals,
          adaptiveEngineEnabled: Boolean(profile.adaptiveEngineEnabled),
          themePreference: profile.themePreference || 'light',
          updatedAt: now,
        },
      })
      .returning();

    return mapUserRowToProfile(result[0]);
  } catch (error) {
    dbError('Failed to save user profile:', error);
  }
}

export async function saveRoutineSql(uid: string, routine: Routine): Promise<Routine> {
  try {
    const now = new Date();
    const cleanWeekdays = Array.from(new Set(routine.weekdays || []))
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      .slice(0, 7);
    const cleanActivities = (routine.activities || [])
      .slice(0, FIELD_LIMITS.MAX_ACTIVITIES_PER_ROUTINE)
      .map((a, idx) => ({
        id: clampStr(a.id, 128) || `act_${idx}`,
        routineId: routine.id,
        userUid: uid,
        title: clampStr(a.title, FIELD_LIMITS.ACTIVITY_TITLE_MAX) || 'Activity',
        category: clampStr(a.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
        startTime: a.startTime,
        endTime: a.endTime,
        durationMinutes: Math.max(1, Math.min(1440, Math.round(a.durationMinutes || 30))),
        reminderMinutesBefore: Math.max(0, Math.min(120, Math.round(a.reminderMinutesBefore ?? 5))),
        priority: a.priority || 'medium',
        notes: clampStr(a.notes, FIELD_LIMITS.NOTES_MAX),
        sortOrder: idx,
      }));

    await db.transaction(async (tx) => {
      const existing = await tx.select().from(routines).where(eq(routines.id, routine.id));
      if (existing.length > 0 && existing[0].userUid !== uid) {
        throw new ForbiddenError('Routine belongs to another user.');
      }

      if (existing.length === 0) {
        await tx.insert(routines).values({
          id: routine.id,
          userUid: uid,
          title: clampStr(routine.title, FIELD_LIMITS.ROUTINE_TITLE_MAX),
          description: clampStr(routine.description, FIELD_LIMITS.ROUTINE_DESC_MAX),
          category: clampStr(routine.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
          weekdays: cleanWeekdays,
          active: Boolean(routine.active),
          organizationId: routine.organizationId ? clampStr(routine.organizationId, 128) : null,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await tx
          .update(routines)
          .set({
            title: clampStr(routine.title, FIELD_LIMITS.ROUTINE_TITLE_MAX),
            description: clampStr(routine.description, FIELD_LIMITS.ROUTINE_DESC_MAX),
            category: clampStr(routine.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
            weekdays: cleanWeekdays,
            active: Boolean(routine.active),
            organizationId: routine.organizationId ? clampStr(routine.organizationId, 128) : null,
            updatedAt: now,
          })
          .where(and(eq(routines.id, routine.id), eq(routines.userUid, uid)));
      }

      await tx
        .delete(routineActivities)
        .where(and(eq(routineActivities.routineId, routine.id), eq(routineActivities.userUid, uid)));

      if (cleanActivities.length > 0) {
        await tx.insert(routineActivities).values(cleanActivities);
      }
    });

    return {
      ...routine,
      userId: uid,
      weekdays: cleanWeekdays,
      activities: cleanActivities.map((a) => ({
        id: a.id,
        title: a.title,
        category: a.category,
        startTime: a.startTime,
        endTime: a.endTime,
        durationMinutes: a.durationMinutes,
        reminderMinutesBefore: a.reminderMinutesBefore,
        priority: a.priority as RoutineActivity['priority'],
        notes: a.notes,
        order: a.sortOrder,
      })),
    };
  } catch (error) {
    dbError('Failed to save routine:', error);
  }
}

export async function toggleRoutineActiveSql(uid: string, routineId: string, active: boolean) {
  try {
    const updated = await db
      .update(routines)
      .set({ active: Boolean(active), updatedAt: new Date() })
      .where(and(eq(routines.id, routineId), eq(routines.userUid, uid)))
      .returning({ id: routines.id });
    if (updated.length === 0) {
      throw new NotFoundError('Routine not found.');
    }
  } catch (error) {
    dbError('Failed to toggle routine status:', error);
  }
}

export async function deleteRoutineSql(uid: string, routineId: string) {
  try {
    const deleted = await db
      .delete(routines)
      .where(and(eq(routines.id, routineId), eq(routines.userUid, uid)))
      .returning({ id: routines.id });
    if (deleted.length === 0) {
      throw new NotFoundError('Routine not found.');
    }
  } catch (error) {
    dbError('Failed to delete routine:', error);
  }
}

export async function saveTemplateSql(
  uid: string,
  template: RoutineTemplate
): Promise<RoutineTemplate> {
  try {
    const now = new Date();
    const cleanActivities = (template.activities || [])
      .slice(0, FIELD_LIMITS.MAX_ACTIVITIES_PER_ROUTINE)
      .map((a, idx) => ({
        id: clampStr(a.id, 128) || `act_${idx}`,
        templateId: template.id,
        userUid: uid,
        title: clampStr(a.title, FIELD_LIMITS.ACTIVITY_TITLE_MAX) || 'Activity',
        category: clampStr(a.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
        startTime: a.startTime,
        endTime: a.endTime,
        durationMinutes: Math.max(1, Math.min(1440, Math.round(a.durationMinutes || 30))),
        reminderMinutesBefore: Math.max(0, Math.min(120, Math.round(a.reminderMinutesBefore ?? 5))),
        priority: a.priority || 'medium',
        notes: clampStr(a.notes, FIELD_LIMITS.NOTES_MAX),
        sortOrder: idx,
      }));

    await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(routineTemplates)
        .where(eq(routineTemplates.id, template.id));
      if (existing.length > 0 && existing[0].userUid !== uid) {
        throw new ForbiddenError('Template belongs to another user.');
      }

      if (existing.length === 0) {
        await tx.insert(routineTemplates).values({
          id: template.id,
          userUid: uid,
          title: clampStr(template.title, FIELD_LIMITS.ROUTINE_TITLE_MAX),
          description: clampStr(template.description, FIELD_LIMITS.ROUTINE_DESC_MAX),
          category: clampStr(template.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
          isShared: Boolean(template.isShared),
          organizationId: template.organizationId ? clampStr(template.organizationId, 128) : null,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await tx
          .update(routineTemplates)
          .set({
            title: clampStr(template.title, FIELD_LIMITS.ROUTINE_TITLE_MAX),
            description: clampStr(template.description, FIELD_LIMITS.ROUTINE_DESC_MAX),
            category: clampStr(template.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
            isShared: Boolean(template.isShared),
            updatedAt: now,
          })
          .where(and(eq(routineTemplates.id, template.id), eq(routineTemplates.userUid, uid)));
      }

      await tx
        .delete(templateActivities)
        .where(
          and(
            eq(templateActivities.templateId, template.id),
            eq(templateActivities.userUid, uid)
          )
        );

      if (cleanActivities.length > 0) {
        await tx.insert(templateActivities).values(cleanActivities);
      }
    });

    return {
      ...template,
      userId: uid,
    };
  } catch (error) {
    dbError('Failed to save template:', error);
  }
}

export async function deleteTemplateSql(uid: string, templateId: string) {
  try {
    const deleted = await db
      .delete(routineTemplates)
      .where(and(eq(routineTemplates.id, templateId), eq(routineTemplates.userUid, uid)))
      .returning({ id: routineTemplates.id });
    if (deleted.length === 0) {
      throw new NotFoundError('Template not found.');
    }
  } catch (error) {
    dbError('Failed to delete template:', error);
  }
}

export async function createActivityInstancesBatchSql(
  uid: string,
  instances: Omit<ActivityInstance, 'createdAt' | 'updatedAt'>[]
) {
  if (instances.length === 0) return;
  try {
    const routineIds = Array.from(new Set(instances.map((i) => i.routineId).filter(Boolean)));
    if (routineIds.length > 0) {
      const matched = await db
        .select({ id: routines.id, userUid: routines.userUid })
        .from(routines)
        .where(inArray(routines.id, routineIds));
      if (matched.some((r) => r.userUid !== uid)) {
        throw new ForbiddenError('Cannot create activity instances for another user routine.');
      }
    }

    const now = new Date();
    const rows = instances.map((inst) => ({
      id: inst.id,
      userUid: uid,
      routineId: inst.routineId,
      routineTitle: clampStr(inst.routineTitle, FIELD_LIMITS.ROUTINE_TITLE_MAX),
      activityId: inst.activityId,
      title: clampStr(inst.title, FIELD_LIMITS.ACTIVITY_TITLE_MAX),
      category: clampStr(inst.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
      date: inst.date,
      startTime: inst.startTime,
      endTime: inst.endTime,
      durationMinutes: Math.max(1, Math.min(1440, Math.round(inst.durationMinutes || 30))),
      priority: inst.priority || 'medium',
      notes: clampStr(inst.notes, FIELD_LIMITS.NOTES_MAX),
      reminderMinutesBefore: Math.max(0, Math.min(120, Math.round(inst.reminderMinutesBefore ?? 5))),
      status: inst.status || 'pending',
      completedAt: clampStr(inst.completedAt, 64),
      completedLate: Boolean(inst.completedLate),
      skipReason: clampStr(inst.skipReason, FIELD_LIMITS.SKIP_REASON_MAX),
      missedReason: clampStr(inst.missedReason, FIELD_LIMITS.MISSED_REASON_MAX),
      sortOrder: inst.order ?? 0,
      createdAt: now,
      updatedAt: now,
    }));

    await db
      .insert(activityInstances)
      .values(rows)
      .onConflictDoNothing({ target: [activityInstances.userUid, activityInstances.id] });
  } catch (error) {
    dbError('Failed to create scheduled activity instances:', error);
  }
}

export async function updateActivityInstanceStatusSql(
  uid: string,
  instanceId: string,
  updates: {
    status: ActivityInstance['status'];
    completedAt?: string;
    completedLate?: boolean;
    skipReason?: string;
    missedReason?: string;
  }
) {
  try {
    const updated = await db
      .update(activityInstances)
      .set({
        status: updates.status,
        completedAt: clampStr(updates.completedAt, 64),
        completedLate: Boolean(updates.completedLate),
        skipReason: clampStr(updates.skipReason, FIELD_LIMITS.SKIP_REASON_MAX),
        missedReason: clampStr(updates.missedReason, FIELD_LIMITS.MISSED_REASON_MAX),
        updatedAt: new Date(),
      })
      .where(and(eq(activityInstances.userUid, uid), eq(activityInstances.id, instanceId)))
      .returning({ id: activityInstances.id });
    if (updated.length === 0) {
      throw new NotFoundError('Activity instance not found.');
    }
  } catch (error) {
    dbError('Failed to update activity status:', error);
  }
}

export async function rescheduleActivityInstanceSql(
  uid: string,
  instanceId: string,
  startTime: string,
  endTime: string,
  durationMinutes: number
) {
  try {
    const updated = await db
      .update(activityInstances)
      .set({
        startTime,
        endTime,
        durationMinutes: Math.max(1, Math.min(1440, Math.round(durationMinutes || 30))),
        status: 'pending',
        updatedAt: new Date(),
      })
      .where(and(eq(activityInstances.userUid, uid), eq(activityInstances.id, instanceId)))
      .returning({ id: activityInstances.id });
    if (updated.length === 0) {
      throw new NotFoundError('Activity instance not found.');
    }
  } catch (error) {
    dbError('Failed to reschedule activity instance:', error);
  }
}

export async function saveDailySummarySql(
  uid: string,
  summary: Omit<DailySummary, 'updatedAt'>
) {
  try {
    const now = new Date();
    await db
      .insert(dailySummaries)
      .values({
        userUid: uid,
        date: summary.date,
        completedCount: summary.completedCount,
        missedCount: summary.missedCount,
        skippedCount: summary.skippedCount,
        pendingCount: summary.pendingCount,
        eligibleCount: summary.eligibleCount,
        focusMinutes: summary.focusMinutes,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [dailySummaries.userUid, dailySummaries.date],
        set: {
          completedCount: summary.completedCount,
          missedCount: summary.missedCount,
          skippedCount: summary.skippedCount,
          pendingCount: summary.pendingCount,
          eligibleCount: summary.eligibleCount,
          focusMinutes: summary.focusMinutes,
          updatedAt: now,
        },
      });
  } catch (error) {
    dbError('Failed to save daily summary:', error);
  }
}

export async function saveJournalEntrySql(
  uid: string,
  entry: Omit<JournalEntry, 'userId' | 'createdAt' | 'updatedAt'>
): Promise<JournalEntry> {
  try {
    const now = new Date();
    const result = await db
      .insert(journalEntries)
      .values({
        id: entry.id,
        userUid: uid,
        date: entry.date,
        wentWell: clampStr(entry.wentWell, FIELD_LIMITS.JOURNAL_FIELD_MAX),
        missedWhat: clampStr(entry.missedWhat, FIELD_LIMITS.JOURNAL_FIELD_MAX),
        missedWhy: clampStr(entry.missedWhy, FIELD_LIMITS.JOURNAL_FIELD_MAX),
        improveTomorrow: clampStr(entry.improveTomorrow, FIELD_LIMITS.JOURNAL_FIELD_MAX),
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [journalEntries.userUid, journalEntries.id],
        set: {
          wentWell: clampStr(entry.wentWell, FIELD_LIMITS.JOURNAL_FIELD_MAX),
          missedWhat: clampStr(entry.missedWhat, FIELD_LIMITS.JOURNAL_FIELD_MAX),
          missedWhy: clampStr(entry.missedWhy, FIELD_LIMITS.JOURNAL_FIELD_MAX),
          improveTomorrow: clampStr(entry.improveTomorrow, FIELD_LIMITS.JOURNAL_FIELD_MAX),
          updatedAt: now,
        },
      })
      .returning();

    return mapJournalRow(result[0]);
  } catch (error) {
    dbError('Failed to save journal entry:', error);
  }
}

export async function unlockAchievementSql(
  uid: string,
  achievement: Omit<AchievementRecord, 'userId' | 'unlockedAt'>
) {
  try {
    await db
      .insert(achievements)
      .values({
        id: achievement.id,
        userUid: uid,
        key: achievement.key,
        title: clampStr(achievement.title, 100),
        description: clampStr(achievement.description, 300),
        unlockedAt: new Date(),
      })
      .onConflictDoNothing({ target: [achievements.userUid, achievements.key] });
  } catch (error) {
    dbError('Failed to unlock achievement:', error);
  }
}

export async function saveNotificationSettingsSql(
  uid: string,
  settings: Omit<NotificationSettings, 'userId' | 'updatedAt'>
): Promise<NotificationSettings> {
  try {
    const now = new Date();
    const result = await db
      .insert(notificationSettings)
      .values({
        userUid: uid,
        activityReminders: Boolean(settings.activityReminders),
        upcomingReminders: Boolean(settings.upcomingReminders),
        dailyRoutineReminder: Boolean(settings.dailyRoutineReminder),
        dailyReminderTime: settings.dailyReminderTime || '07:00',
        eodReviewReminder: Boolean(settings.eodReviewReminder),
        eodReviewTime: settings.eodReviewTime || '21:00',
        weeklyReviewReminder: Boolean(settings.weeklyReviewReminder),
        browserNotificationsEnabled: Boolean(settings.browserNotificationsEnabled),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: notificationSettings.userUid,
        set: {
          activityReminders: Boolean(settings.activityReminders),
          upcomingReminders: Boolean(settings.upcomingReminders),
          dailyRoutineReminder: Boolean(settings.dailyRoutineReminder),
          dailyReminderTime: settings.dailyReminderTime || '07:00',
          eodReviewReminder: Boolean(settings.eodReviewReminder),
          eodReviewTime: settings.eodReviewTime || '21:00',
          weeklyReviewReminder: Boolean(settings.weeklyReviewReminder),
          browserNotificationsEnabled: Boolean(settings.browserNotificationsEnabled),
          updatedAt: now,
        },
      })
      .returning();

    return mapNotificationRow(uid, result[0]);
  } catch (error) {
    dbError('Failed to save notification settings:', error);
  }
}

export async function saveAdaptiveRecommendationSql(
  uid: string,
  rec: Omit<AdaptiveRecommendation, 'userId' | 'createdAt' | 'updatedAt'>
): Promise<AdaptiveRecommendation> {
  try {
    const now = new Date();
    const result = await db
      .insert(adaptiveRecommendations)
      .values({
        id: rec.id,
        userUid: uid,
        type: rec.type,
        title: clampStr(rec.title, 160),
        problem: clampStr(rec.problem, 600),
        evidence: clampStr(rec.evidence, 600),
        suggestedImprovement: clampStr(rec.suggestedImprovement, 600),
        expectedBenefit: clampStr(rec.expectedBenefit, 400),
        status: rec.status || 'pending',
        targetRoutineId: rec.targetRoutineId ?? null,
        targetActivityId: rec.targetActivityId ?? null,
        proposedStartTime: rec.proposedStartTime ?? null,
        proposedEndTime: rec.proposedEndTime ?? null,
        proposedDurationMinutes: rec.proposedDurationMinutes ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [adaptiveRecommendations.userUid, adaptiveRecommendations.id],
        set: {
          status: rec.status || 'pending',
          updatedAt: now,
        },
      })
      .returning();

    return mapRecommendationRow(result[0]);
  } catch (error) {
    dbError('Failed to save adaptive recommendation:', error);
  }
}

export async function clearAdaptiveRecommendationsSql(uid: string) {
  try {
    await db
      .delete(adaptiveRecommendations)
      .where(eq(adaptiveRecommendations.userUid, uid));
  } catch (error) {
    dbError('Failed to clear adaptive recommendations:', error);
  }
}

export interface LegacyFirestoreMigrationPayload {
  profile?: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> | null;
  routines?: Routine[];
  templates?: RoutineTemplate[];
  activityInstances?: ActivityInstance[];
  dailySummaries?: DailySummary[];
  journalEntries?: JournalEntry[];
  achievements?: AchievementRecord[];
  notificationSettings?: Omit<NotificationSettings, 'userId' | 'updatedAt'> | null;
  recommendations?: AdaptiveRecommendation[];
}

export async function migrateLegacyFirestoreWorkspaceSql(
  uid: string,
  payload: LegacyFirestoreMigrationPayload
) {
  try {
    const now = new Date();
    await db.transaction(async (tx) => {
      if (payload.profile) {
        await tx
          .insert(users)
          .values({
            uid,
            displayName: clampStr(
              payload.profile.displayName || 'Discipline User',
              FIELD_LIMITS.DISPLAY_NAME_MAX
            ),
            email: clampStr(payload.profile.email, 200),
            accountType: payload.profile.accountType || 'personal',
            organizationId: payload.profile.organizationId ?? null,
            timezone: clampStr(payload.profile.timezone || 'UTC', 64),
            onboardingCompleted: Boolean(payload.profile.onboardingCompleted),
            focusGoals: (payload.profile.focusGoals || []).slice(0, FIELD_LIMITS.MAX_FOCUS_GOALS),
            adaptiveEngineEnabled: Boolean(payload.profile.adaptiveEngineEnabled),
            themePreference: payload.profile.themePreference || 'light',
            migratedFromFirestore: true,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: {
              displayName: clampStr(
                payload.profile.displayName || 'Discipline User',
                FIELD_LIMITS.DISPLAY_NAME_MAX
              ),
              accountType: payload.profile.accountType || 'personal',
              organizationId: payload.profile.organizationId ?? null,
              timezone: clampStr(payload.profile.timezone || 'UTC', 64),
              onboardingCompleted: Boolean(payload.profile.onboardingCompleted),
              focusGoals: (payload.profile.focusGoals || []).slice(0, FIELD_LIMITS.MAX_FOCUS_GOALS),
              adaptiveEngineEnabled: Boolean(payload.profile.adaptiveEngineEnabled),
              themePreference: payload.profile.themePreference || 'light',
              migratedFromFirestore: true,
              updatedAt: now,
            },
          });
      } else {
        await tx
          .update(users)
          .set({ migratedFromFirestore: true, updatedAt: now })
          .where(eq(users.uid, uid));
      }

      const routineIdMap = new Map<string, string>();
      for (const r of payload.routines || []) {
        const collision = await tx.select().from(routines).where(eq(routines.id, r.id));
        const targetId =
          collision.length > 0 && collision[0].userUid !== uid
            ? `${uid.slice(0, 6)}_${r.id}`.slice(0, 128)
            : r.id;
        routineIdMap.set(r.id, targetId);

        await tx
          .insert(routines)
          .values({
            id: targetId,
            userUid: uid,
            title: clampStr(r.title, FIELD_LIMITS.ROUTINE_TITLE_MAX),
            description: clampStr(r.description, FIELD_LIMITS.ROUTINE_DESC_MAX),
            category: clampStr(r.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
            weekdays: Array.isArray(r.weekdays) ? r.weekdays.slice(0, 7) : [],
            active: Boolean(r.active),
            organizationId: r.organizationId ?? null,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing({ target: routines.id });

        const acts = (r.activities || []).slice(0, FIELD_LIMITS.MAX_ACTIVITIES_PER_ROUTINE);
        if (acts.length > 0) {
          await tx
            .insert(routineActivities)
            .values(
              acts.map((a, idx) => ({
                id: a.id || `act_${idx}`,
                routineId: targetId,
                userUid: uid,
                title: clampStr(a.title, FIELD_LIMITS.ACTIVITY_TITLE_MAX) || 'Activity',
                category: clampStr(a.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
                startTime: a.startTime,
                endTime: a.endTime,
                durationMinutes: Math.max(1, Math.min(1440, Math.round(a.durationMinutes || 30))),
                reminderMinutesBefore: Math.max(
                  0,
                  Math.min(120, Math.round(a.reminderMinutesBefore ?? 5))
                ),
                priority: a.priority || 'medium',
                notes: clampStr(a.notes, FIELD_LIMITS.NOTES_MAX),
                sortOrder: a.order ?? idx,
              }))
            )
            .onConflictDoNothing({
              target: [routineActivities.routineId, routineActivities.id],
            });
        }
      }

      for (const t of payload.templates || []) {
        const collision = await tx
          .select()
          .from(routineTemplates)
          .where(eq(routineTemplates.id, t.id));
        const targetId =
          collision.length > 0 && collision[0].userUid !== uid
            ? `${uid.slice(0, 6)}_${t.id}`.slice(0, 128)
            : t.id;

        await tx
          .insert(routineTemplates)
          .values({
            id: targetId,
            userUid: uid,
            title: clampStr(t.title, FIELD_LIMITS.ROUTINE_TITLE_MAX),
            description: clampStr(t.description, FIELD_LIMITS.ROUTINE_DESC_MAX),
            category: clampStr(t.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
            isShared: Boolean(t.isShared),
            organizationId: t.organizationId ?? null,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing({ target: routineTemplates.id });

        const acts = (t.activities || []).slice(0, FIELD_LIMITS.MAX_ACTIVITIES_PER_ROUTINE);
        if (acts.length > 0) {
          await tx
            .insert(templateActivities)
            .values(
              acts.map((a, idx) => ({
                id: a.id || `act_${idx}`,
                templateId: targetId,
                userUid: uid,
                title: clampStr(a.title, FIELD_LIMITS.ACTIVITY_TITLE_MAX) || 'Activity',
                category: clampStr(a.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
                startTime: a.startTime,
                endTime: a.endTime,
                durationMinutes: Math.max(1, Math.min(1440, Math.round(a.durationMinutes || 30))),
                reminderMinutesBefore: Math.max(
                  0,
                  Math.min(120, Math.round(a.reminderMinutesBefore ?? 5))
                ),
                priority: a.priority || 'medium',
                notes: clampStr(a.notes, FIELD_LIMITS.NOTES_MAX),
                sortOrder: a.order ?? idx,
              }))
            )
            .onConflictDoNothing({
              target: [templateActivities.templateId, templateActivities.id],
            });
        }
      }

      if ((payload.activityInstances || []).length > 0) {
        await tx
          .insert(activityInstances)
          .values(
            (payload.activityInstances || []).map((inst) => ({
              id: inst.id,
              userUid: uid,
              routineId: routineIdMap.get(inst.routineId) || inst.routineId,
              routineTitle: clampStr(inst.routineTitle, FIELD_LIMITS.ROUTINE_TITLE_MAX),
              activityId: inst.activityId,
              title: clampStr(inst.title, FIELD_LIMITS.ACTIVITY_TITLE_MAX),
              category: clampStr(inst.category || 'General', FIELD_LIMITS.CATEGORY_MAX),
              date: inst.date,
              startTime: inst.startTime,
              endTime: inst.endTime,
              durationMinutes: Math.max(1, Math.min(1440, Math.round(inst.durationMinutes || 30))),
              priority: inst.priority || 'medium',
              notes: clampStr(inst.notes, FIELD_LIMITS.NOTES_MAX),
              reminderMinutesBefore: Math.max(
                0,
                Math.min(120, Math.round(inst.reminderMinutesBefore ?? 5))
              ),
              status: inst.status || 'pending',
              completedAt: clampStr(inst.completedAt, 64),
              completedLate: Boolean(inst.completedLate),
              skipReason: clampStr(inst.skipReason, FIELD_LIMITS.SKIP_REASON_MAX),
              missedReason: clampStr(inst.missedReason, FIELD_LIMITS.MISSED_REASON_MAX),
              sortOrder: inst.order ?? 0,
              createdAt: now,
              updatedAt: now,
            }))
          )
          .onConflictDoNothing({ target: [activityInstances.userUid, activityInstances.id] });
      }

      if ((payload.dailySummaries || []).length > 0) {
        await tx
          .insert(dailySummaries)
          .values(
            (payload.dailySummaries || []).map((s) => ({
              userUid: uid,
              date: s.date,
              completedCount: s.completedCount,
              missedCount: s.missedCount,
              skippedCount: s.skippedCount,
              pendingCount: s.pendingCount,
              eligibleCount: s.eligibleCount,
              focusMinutes: s.focusMinutes,
              updatedAt: now,
            }))
          )
          .onConflictDoNothing({ target: [dailySummaries.userUid, dailySummaries.date] });
      }

      if ((payload.journalEntries || []).length > 0) {
        await tx
          .insert(journalEntries)
          .values(
            (payload.journalEntries || []).map((j) => ({
              id: j.id,
              userUid: uid,
              date: j.date,
              wentWell: clampStr(j.wentWell, FIELD_LIMITS.JOURNAL_FIELD_MAX),
              missedWhat: clampStr(j.missedWhat, FIELD_LIMITS.JOURNAL_FIELD_MAX),
              missedWhy: clampStr(j.missedWhy, FIELD_LIMITS.JOURNAL_FIELD_MAX),
              improveTomorrow: clampStr(j.improveTomorrow, FIELD_LIMITS.JOURNAL_FIELD_MAX),
              createdAt: now,
              updatedAt: now,
            }))
          )
          .onConflictDoNothing({ target: [journalEntries.userUid, journalEntries.id] });
      }

      if ((payload.achievements || []).length > 0) {
        await tx
          .insert(achievements)
          .values(
            (payload.achievements || []).map((a) => ({
              id: a.id,
              userUid: uid,
              key: a.key,
              title: clampStr(a.title, 100),
              description: clampStr(a.description, 300),
              unlockedAt: now,
            }))
          )
          .onConflictDoNothing({ target: [achievements.userUid, achievements.key] });
      }

      if (payload.notificationSettings) {
        await tx
          .insert(notificationSettings)
          .values({
            userUid: uid,
            activityReminders: Boolean(payload.notificationSettings.activityReminders),
            upcomingReminders: Boolean(payload.notificationSettings.upcomingReminders),
            dailyRoutineReminder: Boolean(payload.notificationSettings.dailyRoutineReminder),
            dailyReminderTime: payload.notificationSettings.dailyReminderTime || '07:00',
            eodReviewReminder: Boolean(payload.notificationSettings.eodReviewReminder),
            eodReviewTime: payload.notificationSettings.eodReviewTime || '21:00',
            weeklyReviewReminder: Boolean(payload.notificationSettings.weeklyReviewReminder),
            browserNotificationsEnabled: Boolean(
              payload.notificationSettings.browserNotificationsEnabled
            ),
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: notificationSettings.userUid,
            set: {
              activityReminders: Boolean(payload.notificationSettings.activityReminders),
              upcomingReminders: Boolean(payload.notificationSettings.upcomingReminders),
              dailyRoutineReminder: Boolean(payload.notificationSettings.dailyRoutineReminder),
              dailyReminderTime: payload.notificationSettings.dailyReminderTime || '07:00',
              eodReviewReminder: Boolean(payload.notificationSettings.eodReviewReminder),
              eodReviewTime: payload.notificationSettings.eodReviewTime || '21:00',
              weeklyReviewReminder: Boolean(payload.notificationSettings.weeklyReviewReminder),
              browserNotificationsEnabled: Boolean(
                payload.notificationSettings.browserNotificationsEnabled
              ),
              updatedAt: now,
            },
          });
      }

      if ((payload.recommendations || []).length > 0) {
        await tx
          .insert(adaptiveRecommendations)
          .values(
            (payload.recommendations || []).map((rec) => ({
              id: rec.id,
              userUid: uid,
              type: rec.type,
              title: clampStr(rec.title, 160),
              problem: clampStr(rec.problem, 600),
              evidence: clampStr(rec.evidence, 600),
              suggestedImprovement: clampStr(rec.suggestedImprovement, 600),
              expectedBenefit: clampStr(rec.expectedBenefit, 400),
              status: rec.status || 'pending',
              targetRoutineId: rec.targetRoutineId
                ? routineIdMap.get(rec.targetRoutineId) || rec.targetRoutineId
                : null,
              targetActivityId: rec.targetActivityId ?? null,
              proposedStartTime: rec.proposedStartTime ?? null,
              proposedEndTime: rec.proposedEndTime ?? null,
              proposedDurationMinutes: rec.proposedDurationMinutes ?? null,
              createdAt: now,
              updatedAt: now,
            }))
          )
          .onConflictDoNothing({
            target: [adaptiveRecommendations.userUid, adaptiveRecommendations.id],
          });
      }
    });
  } catch (error) {
    dbError('Failed to migrate existing user workspace into PostgreSQL:', error);
  }
}

export async function deleteUserAccountSql(uid: string) {
  try {
    await db.delete(users).where(eq(users.uid, uid));
  } catch (error) {
    dbError('Failed to delete user account data:', error);
  }
}
