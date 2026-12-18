import type { Routine, RoutineTemplate, ActivityInstance, JournalEntry } from '../types/discipline';

export const STARTER_TEMPLATES: Omit<RoutineTemplate, 'userId' | 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'starter_morning',
    title: 'Morning Discipline Protocol',
    description: 'High-clarity morning sequence covering hydration, mobility, planning, and deep execution.',
    category: 'Morning',
    isBuiltIn: true,
    activities: [
      {
        id: 'act_m1',
        title: 'Hydration & Sunlight Exposure',
        category: 'Health',
        startTime: '06:30',
        endTime: '06:45',
        durationMinutes: 15,
        reminderMinutesBefore: 5,
        priority: 'high',
        notes: '500ml water and 10 minutes of natural daylight.',
        order: 0,
      },
      {
        id: 'act_m2',
        title: 'Mobility & Core Activation',
        category: 'Fitness',
        startTime: '06:45',
        endTime: '07:10',
        durationMinutes: 25,
        reminderMinutesBefore: 5,
        priority: 'medium',
        notes: 'Dynamic stretching and bodyweight warm-up.',
        order: 1,
      },
      {
        id: 'act_m3',
        title: 'Daily Priority Briefing',
        category: 'Planning',
        startTime: '07:15',
        endTime: '07:30',
        durationMinutes: 15,
        reminderMinutesBefore: 5,
        priority: 'high',
        notes: 'Lock in top 3 non-negotiable deliverables.',
        order: 2,
      },
      {
        id: 'act_m4',
        title: 'Deep Focus Block',
        category: 'Work',
        startTime: '07:30',
        endTime: '09:00',
        durationMinutes: 90,
        reminderMinutesBefore: 10,
        priority: 'critical',
        notes: 'Zero notifications, single-task execution.',
        order: 3,
      },
    ],
  },
  {
    id: 'starter_study',
    title: 'Focused Study Routine',
    description: 'Active recall, spaced repetition, and problem-solving blocks for exam or skill mastery.',
    category: 'Study',
    isBuiltIn: true,
    activities: [
      {
        id: 'act_s1',
        title: 'Spaced Repetition Flashcards',
        category: 'Study',
        startTime: '09:00',
        endTime: '09:30',
        durationMinutes: 30,
        reminderMinutesBefore: 5,
        priority: 'high',
        notes: 'Clear active recall queue before new material.',
        order: 0,
      },
      {
        id: 'act_s2',
        title: 'Concept Synthesis & Reading',
        category: 'Study',
        startTime: '09:35',
        endTime: '10:35',
        durationMinutes: 60,
        reminderMinutesBefore: 5,
        priority: 'critical',
        notes: 'Write summary notes in own words.',
        order: 1,
      },
      {
        id: 'act_s3',
        title: 'Practice Problem Drill',
        category: 'Study',
        startTime: '10:50',
        endTime: '11:50',
        durationMinutes: 60,
        reminderMinutesBefore: 5,
        priority: 'high',
        notes: 'Timed exercises without solutions open.',
        order: 2,
      },
    ],
  },
  {
    id: 'starter_fitness',
    title: 'Athletic Fitness Routine',
    description: 'Structured strength, conditioning, and post-session recovery routine.',
    category: 'Fitness',
    isBuiltIn: true,
    activities: [
      {
        id: 'act_f1',
        title: 'Pre-Workout Warm-Up',
        category: 'Fitness',
        startTime: '17:30',
        endTime: '17:45',
        durationMinutes: 15,
        reminderMinutesBefore: 10,
        priority: 'medium',
        notes: 'Joint prep and progressive load ramp.',
        order: 0,
      },
      {
        id: 'act_f2',
        title: 'Strength & Conditioning Session',
        category: 'Fitness',
        startTime: '17:45',
        endTime: '18:35',
        durationMinutes: 50,
        reminderMinutesBefore: 5,
        priority: 'critical',
        notes: 'Track progressive overload reps.',
        order: 1,
      },
      {
        id: 'act_f3',
        title: 'Protein & Cooldown Stretch',
        category: 'Health',
        startTime: '18:35',
        endTime: '18:55',
        durationMinutes: 20,
        reminderMinutesBefore: 0,
        priority: 'medium',
        notes: 'Post-session nutrition and static stretch.',
        order: 2,
      },
    ],
  },
  {
    id: 'starter_college',
    title: 'College Daily Cadence',
    description: 'Balanced lecture prep, assignment execution, and evening review for students.',
    category: 'College',
    isBuiltIn: true,
    activities: [
      {
        id: 'act_c1',
        title: 'Lecture Notes Pre-Read',
        category: 'Study',
        startTime: '08:00',
        endTime: '08:30',
        durationMinutes: 30,
        reminderMinutesBefore: 10,
        priority: 'medium',
        notes: 'Skim syllabus slides before class.',
        order: 0,
      },
      {
        id: 'act_c2',
        title: 'Assignment & Lab Execution',
        category: 'Study',
        startTime: '15:00',
        endTime: '16:30',
        durationMinutes: 90,
        reminderMinutesBefore: 10,
        priority: 'critical',
        notes: 'Complete coursework ahead of deadline.',
        order: 1,
      },
      {
        id: 'act_c3',
        title: 'Daily Lecture Consolidation',
        category: 'Study',
        startTime: '19:30',
        endTime: '20:15',
        durationMinutes: 45,
        reminderMinutesBefore: 5,
        priority: 'high',
        notes: 'Organize class notes and mark unclear topics.',
        order: 2,
      },
    ],
  },
  {
    id: 'starter_evening',
    title: 'Evening Shutdown & Reset',
    description: 'Clean digital wind-down, workspace reset, and next-day preparation.',
    category: 'Evening',
    isBuiltIn: true,
    activities: [
      {
        id: 'act_e1',
        title: 'Desk & Task Inbox Reset',
        category: 'Planning',
        startTime: '21:00',
        endTime: '21:15',
        durationMinutes: 15,
        reminderMinutesBefore: 5,
        priority: 'medium',
        notes: 'Clear open loops and stage tomorrow desk.',
        order: 0,
      },
      {
        id: 'act_e2',
        title: 'Daily Discipline Journal',
        category: 'Mindfulness',
        startTime: '21:15',
        endTime: '21:30',
        durationMinutes: 15,
        reminderMinutesBefore: 5,
        priority: 'high',
        notes: 'Complete 4-question end-of-day reflection.',
        order: 1,
      },
      {
        id: 'act_e3',
        title: 'Screen-Free Reading',
        category: 'Personal',
        startTime: '21:30',
        endTime: '22:00',
        durationMinutes: 30,
        reminderMinutesBefore: 5,
        priority: 'low',
        notes: 'No phone or bright screens before sleep.',
        order: 2,
      },
    ],
  },
];

export function buildSandboxSeedData(todayStr: string): {
  routines: Routine[];
  instances: ActivityInstance[];
  journalEntries: JournalEntry[];
} {
  const userId = 'sandbox-user';
  const routines: Routine[] = [
    {
      id: 'routine_morning_core',
      userId,
      title: 'Morning Deep Execution',
      description: 'Core morning protocol before meetings begin.',
      category: 'Morning',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      active: true,
      activities: STARTER_TEMPLATES[0].activities,
    },
    {
      id: 'routine_evening_reset',
      userId,
      title: 'Evening Shutdown',
      description: 'Wind-down, journal, and workspace reset.',
      category: 'Evening',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      active: true,
      activities: STARTER_TEMPLATES[4].activities,
    },
  ];

  const today = new Date(`${todayStr}T12:00:00`);
  const instances: ActivityInstance[] = [];
  const journalEntries: JournalEntry[] = [];

  // Deterministic 10-day historical dataset for sandbox exploration
  for (let offset = 9; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(d.getDate() - offset);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    routines.forEach((routine) => {
      routine.activities.forEach((act, idx) => {
        const id = `${dateStr}_${routine.id}_${act.id}`;
        let status: ActivityInstance['status'] = 'completed';
        let missedReason: string | undefined;

        if (offset === 0) {
          // Today: mix of completed, missed, pending so every UI interaction can be tested immediately
          if (idx === 0 && routine.id === 'routine_morning_core') {
            status = 'completed';
          } else if (idx === 1 && routine.id === 'routine_morning_core') {
            status = 'missed';
            missedReason = 'Early meeting overrun';
          } else {
            status = 'pending';
          }
        } else {
          // Past days: deterministic realistic pattern (high morning, occasional missed evening reading)
          if (routine.id === 'routine_evening_reset' && idx === 2 && offset % 2 === 1) {
            status = 'missed';
            missedReason = 'Worked late';
          } else if (routine.id === 'routine_morning_core' && idx === 3 && offset === 4) {
            status = 'missed';
            missedReason = 'Travel morning';
          } else if (offset === 6 && idx === 1) {
            status = 'skipped';
          }
        }

        instances.push({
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
          durationMinutes: act.durationMinutes,
          priority: act.priority,
          notes: act.notes,
          reminderMinutesBefore: act.reminderMinutesBefore,
          status,
          completedAt: status === 'completed' ? `${dateStr}T${act.endTime}:00` : undefined,
          skipReason: status === 'skipped' ? 'Scheduled recovery day' : undefined,
          missedReason,
          order: act.order,
        });
      });
    });

    if (offset > 0 && offset <= 4) {
      journalEntries.push({
        id: dateStr,
        userId,
        date: dateStr,
        wentWell: 'Protected the 07:30 deep focus block without context switching.',
        missedWhat: offset % 2 === 1 ? 'Screen-free reading at 21:30' : 'None — completed full schedule',
        missedWhy: offset % 2 === 1 ? 'Stayed online answering messages past 21:15' : 'N/A',
        improveTomorrow: 'Enable phone Do Not Disturb automatically at 21:00.',
      });
    }
  }

  return { routines, instances, journalEntries };
}
