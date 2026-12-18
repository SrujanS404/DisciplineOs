import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCompletionMetrics,
  calculateStreaks,
  calculateWeekdayStats,
  evaluateNewAchievements,
  generateDailyInstancesForDate,
  groupMetricsByDate,
  resolveEffectiveStatus,
} from './disciplineEngine';
import type { ActivityInstance, Routine } from '../types/discipline';

function makeInst(overrides: Partial<ActivityInstance>): ActivityInstance {
  return {
    id: 'inst_1',
    userId: 'u1',
    routineId: 'r1',
    routineTitle: 'Morning',
    activityId: 'a1',
    title: 'Deep Work',
    category: 'Work',
    date: '2026-11-21',
    startTime: '08:00',
    endTime: '09:00',
    durationMinutes: 60,
    priority: 'high',
    status: 'pending',
    order: 0,
    ...overrides,
  };
}

test('30 completed out of 35 eligible scheduled activities yields 85.71%', () => {
  const now = new Date('2026-11-21T23:00:00');
  const instances: ActivityInstance[] = [];
  for (let i = 0; i < 30; i++) {
    instances.push(makeInst({ id: `c_${i}`, status: 'completed', date: '2026-11-20' }));
  }
  for (let i = 0; i < 5; i++) {
    instances.push(makeInst({ id: `m_${i}`, status: 'missed', date: '2026-11-20' }));
  }
  // Future pending and skipped should be excluded from denominator
  instances.push(makeInst({ id: 'skip_1', status: 'skipped', date: '2026-11-20' }));
  instances.push(makeInst({ id: 'pend_future', status: 'pending', date: '2026-11-25', endTime: '10:00' }));

  const metrics = calculateCompletionMetrics(instances, now);
  assert.equal(metrics.completed, 30);
  assert.equal(metrics.missed, 5);
  assert.equal(metrics.skipped, 1);
  assert.equal(metrics.pending, 1);
  assert.equal(metrics.eligible, 35);
  assert.equal(metrics.percentage, 85.71);
});

test('Day with no eligible activities returns null percentage (N/A) instead of 0% or 100%', () => {
  const now = new Date('2026-11-21T10:00:00');
  const instances = [
    makeInst({ id: 's1', status: 'skipped', date: '2026-11-21' }),
    makeInst({ id: 'p1', status: 'pending', date: '2026-11-21', endTime: '14:00' }),
  ];
  const metrics = calculateCompletionMetrics(instances, now);
  assert.equal(metrics.eligible, 0);
  assert.equal(metrics.percentage, null);
});

test('Pending activity stays pending before end time and becomes missed after end time', () => {
  const inst = makeInst({ status: 'pending', date: '2026-11-21', startTime: '09:00', endTime: '10:00' });
  assert.equal(resolveEffectiveStatus(inst, new Date('2026-11-21T09:45:00')), 'pending');
  assert.equal(resolveEffectiveStatus(inst, new Date('2026-11-21T10:05:00')), 'missed');
});

test('Never double-counts duplicate instance IDs', () => {
  const now = new Date('2026-11-21T20:00:00');
  const inst = makeInst({ id: 'dup_1', status: 'completed', durationMinutes: 45 });
  const metrics = calculateCompletionMetrics([inst, inst], now);
  assert.equal(metrics.completed, 1);
  assert.equal(metrics.focusMinutes, 45);
});

test('generateDailyInstancesForDate respects weekdays, avoids duplicates, and sorts by startTime', () => {
  const routines: Routine[] = [
    {
      id: 'r1',
      userId: 'u1',
      title: 'Saturday Protocol',
      category: 'Morning',
      weekdays: [6], // 2026-11-21 is Saturday (6)
      active: true,
      activities: [
        { id: 'a2', title: 'Second', category: 'Work', startTime: '09:00', endTime: '10:00', durationMinutes: 60, reminderMinutesBefore: 5, priority: 'high', order: 1 },
        { id: 'a1', title: 'First', category: 'Health', startTime: '07:00', endTime: '07:30', durationMinutes: 30, reminderMinutesBefore: 5, priority: 'medium', order: 0 },
      ],
    },
  ];

  const existing = [makeInst({ id: '2026-11-21_r1_a1', activityId: 'a1' })];
  const generated = generateDailyInstancesForDate(routines, '2026-11-21', 'u1', existing);
  assert.equal(generated.length, 1);
  assert.equal(generated[0].id, '2026-11-21_r1_a2');
});

test('Streak calculation and achievements work accurately without duplicates', () => {
  const now = new Date('2026-11-21T23:00:00');
  const instances = [
    makeInst({ id: 'd1', date: '2026-11-19', status: 'completed' }),
    makeInst({ id: 'd2', date: '2026-11-20', status: 'completed' }),
    makeInst({ id: 'd3', date: '2026-11-21', status: 'completed' }),
  ];
  const byDate = groupMetricsByDate(instances, now);
  const streaks = calculateStreaks(byDate, '2026-11-21');
  assert.equal(streaks.currentStreak, 3);
  assert.equal(streaks.longestStreak, 3);
  assert.equal(streaks.perfectDays, 3);

  const weekday = calculateWeekdayStats(instances, now);
  assert.equal(weekday.mostConsistent?.percentage, 100);

  const overall = calculateCompletionMetrics(instances, now);
  const unlocked = evaluateNewAchievements({
    routinesCount: 1,
    overallMetrics: overall,
    streaks,
    weeklyMetrics: overall,
    existingAchievements: [],
  });
  const keys = unlocked.map((u) => u.key);
  assert.ok(keys.includes('first_routine'));
  assert.ok(keys.includes('first_perfect_day'));
  assert.ok(keys.includes('streak_3'));
});
