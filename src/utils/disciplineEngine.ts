import type {
  ActivityInstance,
  ActivityStatus,
  AchievementRecord,
  CompletionMetrics,
  DailySummary,
  Routine,
  StreakStats,
  WeekdayStat,
} from '../types/discipline';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateTime(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

export function timeToMinutes(timeStr: string): number {
  const [hh, mm] = timeStr.split(':').map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function computeDurationMinutes(startTime: string, endTime: string): number {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
  return diff > 0 ? diff : 30;
}

export function getWeekdayIndex(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getDay();
}

export function isActivityDuePeriodEnded(
  dateStr: string,
  endTime: string,
  now: Date = new Date()
): boolean {
  const todayStr = formatDateStr(now);
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;
  const endDt = parseLocalDateTime(dateStr, endTime);
  return now.getTime() > endDt.getTime();
}

export function resolveEffectiveStatus(
  instance: Pick<ActivityInstance, 'status' | 'date' | 'endTime'>,
  now: Date = new Date()
): ActivityStatus {
  if (instance.status === 'completed' || instance.status === 'missed' || instance.status === 'skipped') {
    return instance.status;
  }
  // Pending activity whose scheduled end time has passed becomes missed
  if (isActivityDuePeriodEnded(instance.date, instance.endTime, now)) {
    return 'missed';
  }
  return 'pending';
}

export function sortInstancesByTime(instances: ActivityInstance[]): ActivityInstance[] {
  return [...instances].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.startTime !== b.startTime) return a.startTime.localeCompare(b.startTime);
    if (a.order !== b.order) return a.order - b.order;
    return a.title.localeCompare(b.title);
  });
}

export function calculateCompletionMetrics(
  instances: Pick<ActivityInstance, 'id' | 'status' | 'date' | 'endTime' | 'durationMinutes'>[],
  now: Date = new Date()
): CompletionMetrics {
  const seenIds = new Set<string>();
  let completed = 0;
  let missed = 0;
  let skipped = 0;
  let pending = 0;
  let focusMinutes = 0;

  for (const inst of instances) {
    if (seenIds.has(inst.id)) continue; // Never double-count
    seenIds.add(inst.id);

    const effective = resolveEffectiveStatus(inst, now);
    if (effective === 'completed') {
      completed += 1;
      focusMinutes += inst.durationMinutes || 0;
    } else if (effective === 'missed') {
      missed += 1;
    } else if (effective === 'skipped') {
      skipped += 1;
    } else {
      pending += 1;
    }
  }

  const eligible = completed + missed;
  const percentage = eligible === 0 ? null : Number(((completed / eligible) * 100).toFixed(2));

  return {
    completed,
    missed,
    skipped,
    pending,
    eligible,
    percentage,
    focusMinutes,
  };
}

export function getWeekRange(referenceDate: Date): { startStr: string; endStr: string; dates: string[] } {
  const ref = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const day = ref.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(ref);
  monday.setDate(ref.getDate() + diffToMon);

  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    dates.push(formatDateStr(d));
  }
  return {
    startStr: dates[0],
    endStr: dates[6],
    dates,
  };
}

export function getMonthRange(referenceDate: Date): { startStr: string; endStr: string; dates: string[] } {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const dates: string[] = [];
  for (let d = 1; d <= last.getDate(); d++) {
    dates.push(formatDateStr(new Date(year, month, d)));
  }
  return {
    startStr: formatDateStr(first),
    endStr: formatDateStr(last),
    dates,
  };
}

export function groupMetricsByDate(
  instances: ActivityInstance[],
  now: Date = new Date()
): Record<string, CompletionMetrics> {
  const byDate: Record<string, ActivityInstance[]> = {};
  for (const inst of instances) {
    if (!byDate[inst.date]) byDate[inst.date] = [];
    byDate[inst.date].push(inst);
  }
  const result: Record<string, CompletionMetrics> = {};
  for (const [date, list] of Object.entries(byDate)) {
    result[date] = calculateCompletionMetrics(list, now);
  }
  return result;
}

export function calculateStreaks(
  metricsByDate: Record<string, CompletionMetrics>,
  referenceDateStr: string,
  thresholdPercentage = 80
): StreakStats {
  const dates = Object.keys(metricsByDate).sort();
  let longestStreak = 0;
  let running = 0;
  let perfectDays = 0;

  for (const date of dates) {
    const m = metricsByDate[date];
    if (m.eligible === 0) continue; // Unscheduled or all skipped/pending days do not break streak
    if (m.percentage !== null && m.percentage === 100) {
      perfectDays += 1;
    }
    if (m.percentage !== null && m.percentage >= thresholdPercentage) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
  }

  // Current streak walks backward from referenceDateStr (allowing today to still be in progress if pending)
  let currentStreak = 0;
  const eligibleDatesDesc = dates.filter((d) => d <= referenceDateStr).sort((a, b) => b.localeCompare(a));

  for (const date of eligibleDatesDesc) {
    const m = metricsByDate[date];
    if (m.eligible === 0) {
      // Today might have only pending activities so far; skip without breaking
      continue;
    }
    if (m.percentage !== null && m.percentage >= thresholdPercentage) {
      currentStreak += 1;
    } else if (date === referenceDateStr && m.pending > 0 && m.missed === 0) {
      continue;
    } else {
      break;
    }
  }

  return { currentStreak, longestStreak, perfectDays };
}

export function calculateWeekdayStats(
  instances: ActivityInstance[],
  now: Date = new Date()
): {
  stats: WeekdayStat[];
  mostConsistent: WeekdayStat | null;
  leastConsistent: WeekdayStat | null;
} {
  const buckets: Record<number, ActivityInstance[]> = {
    0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [],
  };
  for (const inst of instances) {
    const wd = getWeekdayIndex(inst.date);
    buckets[wd].push(inst);
  }

  const order = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun
  const stats: WeekdayStat[] = order.map((wd) => {
    const m = calculateCompletionMetrics(buckets[wd], now);
    return {
      weekdayIndex: wd,
      label: WEEKDAY_LABELS[wd],
      completed: m.completed,
      eligible: m.eligible,
      percentage: m.percentage,
    };
  });

  const populated = stats.filter((s) => s.eligible > 0 && s.percentage !== null);
  if (populated.length === 0) {
    return { stats, mostConsistent: null, leastConsistent: null };
  }

  const sorted = [...populated].sort((a, b) => (b.percentage ?? 0) - (a.percentage ?? 0));
  return {
    stats,
    mostConsistent: sorted[0],
    leastConsistent: sorted[sorted.length - 1],
  };
}

export function generateDailyInstancesForDate(
  routines: Routine[],
  dateStr: string,
  userId: string,
  existingInstances: ActivityInstance[]
): Omit<ActivityInstance, 'createdAt' | 'updatedAt'>[] {
  const weekday = getWeekdayIndex(dateStr);
  const existingIds = new Set(existingInstances.map((i) => i.id));
  const created: Omit<ActivityInstance, 'createdAt' | 'updatedAt'>[] = [];

  for (const routine of routines) {
    if (!routine.active) continue;
    if (!routine.weekdays.includes(weekday)) continue;

    for (const act of routine.activities) {
      const id = `${dateStr}_${routine.id}_${act.id}`;
      if (existingIds.has(id)) continue; // Avoid duplicate instances

      created.push({
        id,
        userId,
        routineId: routine.id,
        routineTitle: routine.title,
        activityId: act.id,
        title: act.title,
        category: act.category,
        date: dateStr,
        startTime: act.startTime,
        endTime: act.endTime,
        durationMinutes: act.durationMinutes || computeDurationMinutes(act.startTime, act.endTime),
        priority: act.priority,
        notes: act.notes || '',
        reminderMinutesBefore: act.reminderMinutesBefore ?? 5,
        status: 'pending',
        order: act.order ?? 0,
      });
    }
  }

  return created.sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export interface AchievementDefinition {
  key: string;
  title: string;
  description: string;
  requirementLabel: string;
}

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    key: 'first_routine',
    title: 'First Blueprint',
    description: 'Create and activate your first recurring routine.',
    requirementLabel: '1 active routine',
  },
  {
    key: 'first_completed_activity',
    title: 'First Execution',
    description: 'Complete your very first scheduled discipline activity.',
    requirementLabel: '1 completed activity',
  },
  {
    key: 'first_perfect_day',
    title: 'Zero Miss Day',
    description: 'Finish every eligible scheduled activity in a single day (100%).',
    requirementLabel: '100% daily completion',
  },
  {
    key: 'streak_3',
    title: '3-Day Momentum',
    description: 'Maintain an 80%+ completion rate for 3 consecutive scheduled days.',
    requirementLabel: '3-day streak',
  },
  {
    key: 'streak_7',
    title: '7-Day Standard',
    description: 'Maintain an 80%+ completion rate for 7 consecutive scheduled days.',
    requirementLabel: '7-day streak',
  },
  {
    key: 'streak_30',
    title: '30-Day Iron Cadence',
    description: 'Sustain discipline for 30 consecutive scheduled days.',
    requirementLabel: '30-day streak',
  },
  {
    key: 'completed_100',
    title: 'Centurion',
    description: 'Reach 100 total completed scheduled activities.',
    requirementLabel: '100 completed activities',
  },
  {
    key: 'perfect_week',
    title: 'Perfect Week',
    description: 'Achieve 100% completion across at least 5 eligible activities in a calendar week.',
    requirementLabel: '100% weekly completion',
  },
];

export function evaluateNewAchievements(params: {
  routinesCount: number;
  overallMetrics: CompletionMetrics;
  streaks: StreakStats;
  weeklyMetrics: CompletionMetrics;
  existingAchievements: AchievementRecord[];
}): AchievementDefinition[] {
  const unlockedKeys = new Set(params.existingAchievements.map((a) => a.key));
  const newlyUnlocked: AchievementDefinition[] = [];

  const check = (key: string, condition: boolean) => {
    if (condition && !unlockedKeys.has(key)) {
      const def = ACHIEVEMENT_CATALOG.find((a) => a.key === key);
      if (def) newlyUnlocked.push(def);
    }
  };

  check('first_routine', params.routinesCount >= 1);
  check('first_completed_activity', params.overallMetrics.completed >= 1);
  check('first_perfect_day', params.streaks.perfectDays >= 1);
  check('streak_3', params.streaks.longestStreak >= 3);
  check('streak_7', params.streaks.longestStreak >= 7);
  check('streak_30', params.streaks.longestStreak >= 30);
  check('completed_100', params.overallMetrics.completed >= 100);
  check(
    'perfect_week',
    params.weeklyMetrics.eligible >= 5 && params.weeklyMetrics.percentage === 100
  );

  return newlyUnlocked;
}

export function buildDailySummaryPayload(
  dateStr: string,
  userId: string,
  instances: ActivityInstance[],
  now: Date = new Date()
): Omit<DailySummary, 'updatedAt'> {
  const dayInstances = instances.filter((i) => i.date === dateStr);
  const m = calculateCompletionMetrics(dayInstances, now);
  return {
    date: dateStr,
    userId,
    completedCount: m.completed,
    missedCount: m.missed,
    skippedCount: m.skipped,
    pendingCount: m.pending,
    eligibleCount: m.eligible,
    focusMinutes: m.focusMinutes,
  };
}
