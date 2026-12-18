import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActivityLogRows,
  buildJournalRows,
  buildRoutineRows,
  parseRoutinesFromSheetRows,
} from './googleSheets.ts';
import type { ActivityInstance, JournalEntry, Routine } from '../types/discipline.ts';

test('buildRoutineRows and parseRoutinesFromSheetRows round-trip routines cleanly', () => {
  const sampleRoutines: Routine[] = [
    {
      id: 'r1',
      userId: 'u1',
      title: 'Morning Focus',
      description: 'Daily protocol',
      category: 'Deep Work',
      weekdays: [1, 2, 3, 4, 5],
      active: true,
      activities: [
        {
          id: 'a1',
          title: 'Deep Coding',
          category: 'Deep Work',
          startTime: '07:00',
          endTime: '08:30',
          durationMinutes: 90,
          reminderMinutesBefore: 10,
          priority: 'high',
          notes: 'No notifications',
          order: 0,
        },
        {
          id: 'a2',
          title: 'Mobility',
          category: 'Health',
          startTime: '08:30',
          endTime: '08:50',
          durationMinutes: 20,
          reminderMinutesBefore: 5,
          priority: 'medium',
          notes: '',
          order: 1,
        },
      ],
    },
  ];

  const rows = buildRoutineRows(sampleRoutines);
  assert.equal(rows.length, 3);
  assert.equal(rows[0][0], 'Routine Title');

  const parsed = parseRoutinesFromSheetRows(rows, 'u_target');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].userId, 'u_target');
  assert.equal(parsed[0].title, 'Morning Focus');
  assert.deepEqual(parsed[0].weekdays, [1, 2, 3, 4, 5]);
  assert.equal(parsed[0].activities.length, 2);
  assert.equal(parsed[0].activities[0].durationMinutes, 90);
  assert.equal(parsed[0].activities[0].priority, 'high');
});

test('buildActivityLogRows and buildJournalRows format header and rows accurately', () => {
  const instances: ActivityInstance[] = [
    {
      id: 'i1',
      userId: 'u1',
      routineId: 'r1',
      routineTitle: 'Morning Focus',
      activityId: 'a1',
      title: 'Deep Coding',
      category: 'Deep Work',
      date: '2026-11-27',
      startTime: '07:00',
      endTime: '08:30',
      durationMinutes: 90,
      priority: 'critical',
      notes: '',
      reminderMinutesBefore: 5,
      status: 'completed',
      completedLate: false,
      order: 0,
    },
  ];

  const journals: JournalEntry[] = [
    {
      id: 'j1',
      userId: 'u1',
      date: '2026-11-27',
      wentWell: 'Started at 7am sharp',
      missedWhat: 'None',
      missedWhy: '',
      improveTomorrow: 'Prep workspace tonight',
    },
  ];

  const actRows = buildActivityLogRows(instances);
  assert.equal(actRows.length, 2);
  assert.equal(actRows[1][0], '2026-11-27');
  assert.equal(actRows[1][8], 'completed');

  const journalRows = buildJournalRows(journals);
  assert.equal(journalRows.length, 2);
  assert.equal(journalRows[1][1], 'Started at 7am sharp');
});
