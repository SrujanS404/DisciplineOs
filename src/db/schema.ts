import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull().default(''),
  displayName: text('display_name').notNull().default('Discipline User'),
  accountType: text('account_type').notNull().default('personal'),
  organizationId: text('organization_id'),
  timezone: text('timezone').notNull().default('UTC'),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  focusGoals: jsonb('focus_goals').$type<string[]>().notNull().default([]),
  adaptiveEngineEnabled: boolean('adaptive_engine_enabled').notNull().default(true),
  themePreference: text('theme_preference').notNull().default('light'),
  migratedFromFirestore: boolean('migrated_from_firestore').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const routines = pgTable(
  'routines',
  {
    id: text('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('General'),
    weekdays: jsonb('weekdays').$type<number[]>().notNull().default([]),
    active: boolean('active').notNull().default(true),
    organizationId: text('organization_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('routines_user_uid_idx').on(table.userUid)]
);

export const routineActivities = pgTable(
  'routine_activities',
  {
    id: text('id').notNull(),
    routineId: text('routine_id')
      .notNull()
      .references(() => routines.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull().default('General'),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    reminderMinutesBefore: integer('reminder_minutes_before').notNull().default(5),
    priority: text('priority').notNull().default('medium'),
    notes: text('notes').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.routineId, table.id] }),
    index('routine_activities_user_uid_idx').on(table.userUid),
  ]
);

export const routineTemplates = pgTable(
  'routine_templates',
  {
    id: text('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('General'),
    isShared: boolean('is_shared').notNull().default(false),
    organizationId: text('organization_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('routine_templates_user_uid_idx').on(table.userUid)]
);

export const templateActivities = pgTable(
  'template_activities',
  {
    id: text('id').notNull(),
    templateId: text('template_id')
      .notNull()
      .references(() => routineTemplates.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull().default('General'),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    reminderMinutesBefore: integer('reminder_minutes_before').notNull().default(5),
    priority: text('priority').notNull().default('medium'),
    notes: text('notes').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.templateId, table.id] }),
    index('template_activities_user_uid_idx').on(table.userUid),
  ]
);

export const activityInstances = pgTable(
  'activity_instances',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    routineId: text('routine_id').notNull(),
    routineTitle: text('routine_title').notNull(),
    activityId: text('activity_id').notNull(),
    title: text('title').notNull(),
    category: text('category').notNull().default('General'),
    date: text('date').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    priority: text('priority').notNull().default('medium'),
    notes: text('notes').notNull().default(''),
    reminderMinutesBefore: integer('reminder_minutes_before').notNull().default(5),
    status: text('status').notNull().default('pending'),
    completedAt: text('completed_at').notNull().default(''),
    completedLate: boolean('completed_late').notNull().default(false),
    skipReason: text('skip_reason').notNull().default(''),
    missedReason: text('missed_reason').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('activity_instances_user_date_idx').on(table.userUid, table.date),
  ]
);

export const dailySummaries = pgTable(
  'daily_summaries',
  {
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    completedCount: integer('completed_count').notNull().default(0),
    missedCount: integer('missed_count').notNull().default(0),
    skippedCount: integer('skipped_count').notNull().default(0),
    pendingCount: integer('pending_count').notNull().default(0),
    eligibleCount: integer('eligible_count').notNull().default(0),
    focusMinutes: integer('focus_minutes').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userUid, table.date] })]
);

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    wentWell: text('went_well').notNull().default(''),
    missedWhat: text('missed_what').notNull().default(''),
    missedWhy: text('missed_why').notNull().default(''),
    improveTomorrow: text('improve_tomorrow').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    uniqueIndex('journal_entries_user_date_uidx').on(table.userUid, table.date),
  ]
);

export const achievements = pgTable(
  'achievements',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    uniqueIndex('achievements_user_key_uidx').on(table.userUid, table.key),
  ]
);

export const notificationSettings = pgTable('notification_settings', {
  userUid: text('user_uid')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  activityReminders: boolean('activity_reminders').notNull().default(true),
  upcomingReminders: boolean('upcoming_reminders').notNull().default(true),
  dailyRoutineReminder: boolean('daily_routine_reminder').notNull().default(true),
  dailyReminderTime: text('daily_reminder_time').notNull().default('07:00'),
  eodReviewReminder: boolean('eod_review_reminder').notNull().default(true),
  eodReviewTime: text('eod_review_time').notNull().default('21:00'),
  weeklyReviewReminder: boolean('weekly_review_reminder').notNull().default(true),
  browserNotificationsEnabled: boolean('browser_notifications_enabled').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const adaptiveRecommendations = pgTable(
  'adaptive_recommendations',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    problem: text('problem').notNull(),
    evidence: text('evidence').notNull(),
    suggestedImprovement: text('suggested_improvement').notNull(),
    expectedBenefit: text('expected_benefit').notNull(),
    status: text('status').notNull().default('pending'),
    targetRoutineId: text('target_routine_id'),
    targetActivityId: text('target_activity_id'),
    proposedStartTime: text('proposed_start_time'),
    proposedEndTime: text('proposed_end_time'),
    proposedDurationMinutes: integer('proposed_duration_minutes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userUid, table.id] })]
);

export const usersRelations = relations(users, ({ many, one }) => ({
  routines: many(routines),
  templates: many(routineTemplates),
  activityInstances: many(activityInstances),
  dailySummaries: many(dailySummaries),
  journalEntries: many(journalEntries),
  achievements: many(achievements),
  notificationSettings: one(notificationSettings, {
    fields: [users.uid],
    references: [notificationSettings.userUid],
  }),
  adaptiveRecommendations: many(adaptiveRecommendations),
}));

export const routinesRelations = relations(routines, ({ one, many }) => ({
  owner: one(users, {
    fields: [routines.userUid],
    references: [users.uid],
  }),
  activities: many(routineActivities),
}));

export const routineActivitiesRelations = relations(routineActivities, ({ one }) => ({
  routine: one(routines, {
    fields: [routineActivities.routineId],
    references: [routines.id],
  }),
}));

export const routineTemplatesRelations = relations(routineTemplates, ({ one, many }) => ({
  owner: one(users, {
    fields: [routineTemplates.userUid],
    references: [users.uid],
  }),
  activities: many(templateActivities),
}));

export const templateActivitiesRelations = relations(templateActivities, ({ one }) => ({
  template: one(routineTemplates, {
    fields: [templateActivities.templateId],
    references: [routineTemplates.id],
  }),
}));
