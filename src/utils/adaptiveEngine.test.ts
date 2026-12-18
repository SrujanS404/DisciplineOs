import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeBehaviorPatterns, generateRecoveryPlan } from './adaptiveEngine';
import type { ActivityInstance, Routine } from '../types/discipline';

function makeInst(overrides: Partial<ActivityInstance>): ActivityInstance {
  return {
    id: 'inst_1',
    userId: 'u1',
    routineId: 'r1',
    routineTitle: 'Routine',
    activityId: 'a1',
    title: 'Evening Reading',
    category: 'Personal',
    date: '2026-11-21',
    startTime: '21:00',
    endTime: '21:30',
    durationMinutes: 30,
    priority: 'medium',
    status: 'pending',
    order: 0,
    ...overrides,
  };
}

test('Behavior analyzer requires sufficient historical data before making recommendations', () => {
  const now = new Date('2026-11-21T23:00:00');
  const instances = [makeInst({ id: '1', status: 'completed', date: '2026-11-21' })];
  const report = analyzeBehaviorPatterns(instances, [], [], now);
  assert.equal(report.sufficientData, false);
  assert.equal(report.recommendations.length, 0);
});

test('Behavior analyzer detects frequently missed evening habit and suggests successful morning slot', () => {
  const now = new Date('2026-11-21T23:00:00');
  const routines: Routine[] = [
    {
      id: 'r1',
      userId: 'u1',
      title: 'Daily',
      category: 'Personal',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      active: true,
      activities: [],
    },
  ];
  const instances: ActivityInstance[] = [
    makeInst({ id: 'm1', activityId: 'morning', title: 'Hydrate', date: '2026-11-19', startTime: '07:00', endTime: '07:15', durationMinutes: 15, status: 'completed' }),
    makeInst({ id: 'm2', activityId: 'morning', title: 'Hydrate', date: '2026-11-20', startTime: '07:00', endTime: '07:15', durationMinutes: 15, status: 'completed' }),
    makeInst({ id: 'm3', activityId: 'morning', title: 'Hydrate', date: '2026-11-21', startTime: '07:00', endTime: '07:15', durationMinutes: 15, status: 'completed' }),
    makeInst({ id: 'e1', activityId: 'evening', title: 'Reading', date: '2026-11-19', startTime: '21:00', endTime: '21:30', durationMinutes: 30, status: 'missed' }),
    makeInst({ id: 'e2', activityId: 'evening', title: 'Reading', date: '2026-11-20', startTime: '21:00', endTime: '21:30', durationMinutes: 30, status: 'missed' }),
    makeInst({ id: 'e3', activityId: 'evening', title: 'Reading', date: '2026-11-21', startTime: '21:00', endTime: '21:30', durationMinutes: 30, status: 'missed' }),
  ];

  const report = analyzeBehaviorPatterns(instances, routines, [], now);
  assert.equal(report.sufficientData, true);
  assert.equal(report.frequentlyMissed[0].title, 'Reading');
  assert.equal(report.frequentlyMissed[0].missRate, 100);
  assert.ok(report.recommendations.some((r) => r.type === 'reschedule_slot'));
});

test('Automatic Recovery Planner finds non-overlapping open slot for missed activity', () => {
  const now = new Date('2026-11-21T13:00:00');
  const instances: ActivityInstance[] = [
    makeInst({ id: 'missed_1', title: 'Mobility', date: '2026-11-21', startTime: '08:00', endTime: '08:30', durationMinutes: 30, status: 'missed', priority: 'high' }),
    makeInst({ id: 'pend_1', title: 'Work Block', date: '2026-11-21', startTime: '13:15', endTime: '15:00', durationMinutes: 105, status: 'pending' }),
  ];

  const plan = generateRecoveryPlan('2026-11-21', instances, now);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].action, 'reschedule');
  assert.equal(plan[0].proposedStartTime, '15:05');
  assert.equal(plan[0].proposedEndTime, '15:35');
});
