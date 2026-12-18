export type AccountType = 'personal' | 'creator' | 'coach' | 'business';
export type ActivityPriority = 'low' | 'medium' | 'high' | 'critical';
export type ActivityStatus = 'pending' | 'completed' | 'missed' | 'skipped';
export type RecommendationType =
  | 'reschedule_slot'
  | 'trim_duration'
  | 'reduce_load'
  | 'weekday_adjust'
  | 'recovery_plan';
export type RecommendationStatus = 'pending' | 'accepted' | 'rejected';

export const FIELD_LIMITS = {
  DISPLAY_NAME_MAX: 100,
  ROUTINE_TITLE_MAX: 120,
  ROUTINE_DESC_MAX: 500,
  CATEGORY_MAX: 40,
  ACTIVITY_TITLE_MAX: 120,
  NOTES_MAX: 500,
  SKIP_REASON_MAX: 300,
  MISSED_REASON_MAX: 300,
  JOURNAL_FIELD_MAX: 2000,
  MAX_ACTIVITIES_PER_ROUTINE: 30,
  MAX_FOCUS_GOALS: 12,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  accountType: AccountType;
  organizationId?: string;
  timezone: string;
  onboardingCompleted: boolean;
  focusGoals?: string[];
  adaptiveEngineEnabled: boolean;
  themePreference?: 'light' | 'dark' | 'system';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoutineActivity {
  id: string;
  title: string;
  category: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  reminderMinutesBefore: number;
  priority: ActivityPriority;
  notes?: string;
  order: number;
}

export interface Routine {
  id: string;
  userId: string;
  title: string;
  description?: string;
  category: string;
  weekdays: number[]; // 0 (Sun) - 6 (Sat)
  active: boolean;
  activities: RoutineActivity[];
  organizationId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoutineTemplate {
  id: string;
  userId: string;
  title: string;
  description?: string;
  category: string;
  activities: RoutineActivity[];
  isShared?: boolean;
  isBuiltIn?: boolean;
  organizationId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityInstance {
  id: string;
  userId: string;
  routineId: string;
  routineTitle: string;
  activityId: string;
  title: string;
  category: string;
  date: string; // yyyy-MM-dd
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  priority: ActivityPriority;
  notes?: string;
  reminderMinutesBefore?: number;
  status: ActivityStatus;
  completedAt?: string;
  completedLate?: boolean;
  skipReason?: string;
  missedReason?: string;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailySummary {
  date: string;
  userId: string;
  completedCount: number;
  missedCount: number;
  skippedCount: number;
  pendingCount: number;
  eligibleCount: number;
  focusMinutes: number;
  updatedAt?: unknown;
}

export interface JournalEntry {
  id: string;
  userId: string;
  date: string; // yyyy-MM-dd
  wentWell: string;
  missedWhat: string;
  missedWhy: string;
  improveTomorrow: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AchievementRecord {
  id: string;
  userId: string;
  key: string;
  title: string;
  description: string;
  unlockedAt?: unknown;
}

export interface NotificationSettings {
  userId: string;
  activityReminders: boolean;
  upcomingReminders: boolean;
  dailyRoutineReminder: boolean;
  dailyReminderTime?: string;
  eodReviewReminder: boolean;
  eodReviewTime?: string;
  weeklyReviewReminder: boolean;
  browserNotificationsEnabled: boolean;
  updatedAt?: unknown;
}

export interface AdaptiveRecommendation {
  id: string;
  userId: string;
  type: RecommendationType;
  title: string;
  problem: string;
  evidence: string;
  suggestedImprovement: string;
  expectedBenefit: string;
  status: RecommendationStatus;
  targetRoutineId?: string;
  targetActivityId?: string;
  proposedStartTime?: string;
  proposedEndTime?: string;
  proposedDurationMinutes?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CompletionMetrics {
  completed: number;
  missed: number;
  skipped: number;
  pending: number;
  eligible: number;
  percentage: number | null; // null renders as N/A
  focusMinutes: number;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  perfectDays: number;
}

export interface WeekdayStat {
  weekdayIndex: number; // 0..6
  label: string;
  completed: number;
  eligible: number;
  percentage: number | null;
}

export interface RecoveryProposal {
  instanceId: string;
  activityTitle: string;
  originalStartTime: string;
  originalEndTime: string;
  durationMinutes: number;
  priority: ActivityPriority;
  action: 'reschedule' | 'postpone' | 'skip';
  proposedStartTime?: string;
  proposedEndTime?: string;
  proposedDate?: string;
  reason: string;
}

export interface BehaviorAnalysisReport {
  sufficientData: boolean;
  sampleCount: number;
  daysAnalyzed: number;
  message: string;
  bestTimeSlot: string | null;
  timeSlotRates: { slot: string; completed: number; eligible: number; rate: number | null }[];
  frequentlyMissed: { title: string; missed: number; total: number; missRate: number }[];
  overloadedDaysCount: number;
  recommendations: Omit<AdaptiveRecommendation, 'userId' | 'createdAt' | 'updatedAt'>[];
}
