import type {
  ActivityInstance,
  AdaptiveRecommendation,
  BehaviorAnalysisReport,
  JournalEntry,
  RecoveryProposal,
  Routine,
} from '../types/discipline';
import {
  calculateCompletionMetrics,
  formatDateStr,
  groupMetricsByDate,
  minutesToTime,
  resolveEffectiveStatus,
  timeToMinutes,
} from './disciplineEngine';

function getTimeSlotLabel(startTime: string): 'Morning (05:00-11:59)' | 'Afternoon (12:00-16:59)' | 'Evening (17:00-23:59)' {
  const mins = timeToMinutes(startTime);
  if (mins < 12 * 60) return 'Morning (05:00-11:59)';
  if (mins < 17 * 60) return 'Afternoon (12:00-16:59)';
  return 'Evening (17:00-23:59)';
}

function getSlotDefaultRange(slotLabel: string, durationMinutes: number): { startTime: string; endTime: string } {
  const startMins = slotLabel.startsWith('Morning') ? 8 * 60 : slotLabel.startsWith('Afternoon') ? 14 * 60 : 19 * 60;
  return {
    startTime: minutesToTime(startMins),
    endTime: minutesToTime(startMins + durationMinutes),
  };
}

export function analyzeBehaviorPatterns(
  instances: ActivityInstance[],
  routines: Routine[],
  _journalEntries: JournalEntry[],
  now: Date = new Date()
): BehaviorAnalysisReport {
  const resolved = instances.map((i) => ({
    ...i,
    effectiveStatus: resolveEffectiveStatus(i, now),
  }));
  const eligibleInstances = resolved.filter(
    (i) => i.effectiveStatus === 'completed' || i.effectiveStatus === 'missed'
  );
  const distinctDays = new Set(eligibleInstances.map((i) => i.date)).size;

  const slotBuckets: Record<string, ActivityInstance[]> = {
    'Morning (05:00-11:59)': [],
    'Afternoon (12:00-16:59)': [],
    'Evening (17:00-23:59)': [],
  };
  for (const inst of eligibleInstances) {
    slotBuckets[getTimeSlotLabel(inst.startTime)].push(inst);
  }

  const timeSlotRates = Object.entries(slotBuckets).map(([slot, list]) => {
    const m = calculateCompletionMetrics(list, now);
    return {
      slot,
      completed: m.completed,
      eligible: m.eligible,
      rate: m.percentage,
    };
  });

  const populatedSlots = timeSlotRates
    .filter((s) => s.eligible >= 2 && s.rate !== null)
    .sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
  const bestTimeSlot = populatedSlots.length > 0 ? populatedSlots[0].slot : null;

  if (eligibleInstances.length < 5 || distinctDays < 2) {
    return {
      sufficientData: false,
      sampleCount: eligibleInstances.length,
      daysAnalyzed: distinctDays,
      message:
        'At least 5 completed or missed activity records across 2 or more days are required before generating pattern-based recommendations.',
      bestTimeSlot,
      timeSlotRates,
      frequentlyMissed: [],
      overloadedDaysCount: 0,
      recommendations: [],
    };
  }

  // 1. Identify frequently missed activities
  const byActivityKey = new Map<string, ActivityInstance[]>();
  for (const inst of eligibleInstances) {
    const key = `${inst.routineId}::${inst.activityId}`;
    const arr = byActivityKey.get(key) || [];
    arr.push(inst);
    byActivityKey.set(key, arr);
  }

  const frequentlyMissed: { title: string; missed: number; total: number; missRate: number }[] = [];
  const recommendations: Omit<AdaptiveRecommendation, 'userId' | 'createdAt' | 'updatedAt'>[] = [];

  for (const [key, list] of byActivityKey.entries()) {
    const m = calculateCompletionMetrics(list, now);
    if (m.eligible >= 2) {
      const missRate = Number(((m.missed / m.eligible) * 100).toFixed(1));
      if (missRate >= 40) {
        const sample = list[0];
        frequentlyMissed.push({
          title: sample.title,
          missed: m.missed,
          total: m.eligible,
          missRate,
        });

        const currentSlot = getTimeSlotLabel(sample.startTime);
        const targetSlot = bestTimeSlot && bestTimeSlot !== currentSlot ? bestTimeSlot : null;

        if (targetSlot) {
          const proposed = getSlotDefaultRange(targetSlot, sample.durationMinutes);
          recommendations.push({
            id: `rec_slot_${key.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
            type: 'reschedule_slot',
            title: `Move "${sample.title}" to ${targetSlot.split(' ')[0]}`,
            problem: `"${sample.title}" was missed ${m.missed} of ${m.eligible} times (${missRate}%) in its ${sample.startTime} slot.`,
            evidence: `Your ${targetSlot.split(' ')[0]} completion rate is ${populatedSlots[0].rate}% across ${populatedSlots[0].eligible} scheduled activities.`,
            suggestedImprovement: `Shift "${sample.title}" to ${proposed.startTime}–${proposed.endTime}.`,
            expectedBenefit: 'Aligns a high-friction habit with your historically strongest execution window.',
            status: 'pending',
            targetRoutineId: sample.routineId,
            targetActivityId: sample.activityId,
            proposedStartTime: proposed.startTime,
            proposedEndTime: proposed.endTime,
          });
        } else if (sample.durationMinutes >= 45) {
          const reducedDuration = Math.max(20, Math.round(sample.durationMinutes * 0.65));
          const startMins = timeToMinutes(sample.startTime);
          const proposedEndTime = minutesToTime(startMins + reducedDuration);
          recommendations.push({
            id: `rec_trim_${key.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
            type: 'trim_duration',
            title: `Reduce "${sample.title}" duration to ${reducedDuration} min`,
            problem: `"${sample.title}" (${sample.durationMinutes} min) has a ${missRate}% miss rate (${m.missed}/${m.eligible}).`,
            evidence: `Longer blocks (>=45 min) frequently fail when daily time buffers compress.`,
            suggestedImprovement: `Lower target duration from ${sample.durationMinutes} min to ${reducedDuration} min (${sample.startTime}–${proposedEndTime}).`,
            expectedBenefit: 'Lowers activation friction so consistency can rebuild before scaling duration back up.',
            status: 'pending',
            targetRoutineId: sample.routineId,
            targetActivityId: sample.activityId,
            proposedStartTime: sample.startTime,
            proposedEndTime,
            proposedDurationMinutes: reducedDuration,
          });
        }
      }
    }
  }

  // 2. Overloaded schedules analysis
  const byDateMetrics = groupMetricsByDate(instances, now);
  let overloadedDaysCount = 0;
  for (const [dateStr, m] of Object.entries(byDateMetrics)) {
    const dayInstances = instances.filter((i) => i.date === dateStr);
    const totalScheduledMins = dayInstances.reduce((sum, i) => sum + (i.durationMinutes || 0), 0);
    if ((dayInstances.length >= 6 || totalScheduledMins >= 300) && m.percentage !== null && m.percentage < 70) {
      overloadedDaysCount += 1;
    }
  }

  if (overloadedDaysCount >= 2 && routines.length > 0) {
    recommendations.push({
      id: 'rec_reduce_daily_load',
      type: 'reduce_load',
      title: 'Trim overloaded daily schedule load',
      problem: `${overloadedDaysCount} recent days with 6+ activities or 5+ scheduled hours dropped below 70% completion.`,
      evidence: `High daily volume increases cascading misses late in the day.`,
      suggestedImprovement: 'Convert 1–2 low-priority activities into optional weekend blocks or pause one routine temporarily.',
      expectedBenefit: 'May improve overall weekly consistency by protecting core critical tasks.',
      status: 'pending',
    });
  }

  return {
    sufficientData: true,
    sampleCount: eligibleInstances.length,
    daysAnalyzed: distinctDays,
    message: `Analyzed ${eligibleInstances.length} eligible activities across ${distinctDays} days.`,
    bestTimeSlot,
    timeSlotRates,
    frequentlyMissed: frequentlyMissed.sort((a, b) => b.missRate - a.missRate),
    overloadedDaysCount,
    recommendations,
  };
}

export function generateRecoveryPlan(
  dateStr: string,
  instances: ActivityInstance[],
  now: Date = new Date()
): RecoveryProposal[] {
  const dayInstances = instances.filter((i) => i.date === dateStr);
  const missedToday = dayInstances.filter((i) => resolveEffectiveStatus(i, now) === 'missed');
  if (missedToday.length === 0) return [];

  const todayStr = formatDateStr(now);
  const nowMinutes = dateStr === todayStr ? now.getHours() * 60 + now.getMinutes() + 15 : 9 * 60;
  const endOfDayMinutes = 22 * 60 + 30;

  // Occupied intervals from pending or completed activities on this date
  const occupied: { start: number; end: number }[] = dayInstances
    .filter((i) => {
      const eff = resolveEffectiveStatus(i, now);
      return eff === 'pending' || eff === 'completed';
    })
    .map((i) => ({
      start: timeToMinutes(i.startTime),
      end: timeToMinutes(i.endTime),
    }))
    .sort((a, b) => a.start - b.start);

  const proposals: RecoveryProposal[] = [];

  // Sort missed by priority: critical > high > medium > low
  const priorityRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const sortedMissed = [...missedToday].sort(
    (a, b) => (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2)
  );

  for (const missed of sortedMissed) {
    const duration = Math.max(10, missed.durationMinutes || 30);

    // Low priority + already 3+ other activities remaining -> suggest skip
    if (missed.priority === 'low' && occupied.length >= 4) {
      proposals.push({
        instanceId: missed.id,
        activityTitle: missed.title,
        originalStartTime: missed.startTime,
        originalEndTime: missed.endTime,
        durationMinutes: duration,
        priority: missed.priority,
        action: 'skip',
        reason: 'Low priority with a full remaining schedule; skipping preserves focus for critical blocks.',
      });
      continue;
    }

    // Search for a non-overlapping slot today after nowMinutes
    let candidateStart = Math.max(nowMinutes, timeToMinutes(missed.endTime) + 10);
    // Round up to nearest 5 minutes
    candidateStart = Math.ceil(candidateStart / 5) * 5;
    let placed = false;

    for (const block of occupied) {
      if (candidateStart + duration <= block.start) {
        placed = true;
        break;
      }
      if (candidateStart < block.end) {
        candidateStart = Math.ceil(block.end / 5) * 5 + 5;
      }
    }
    if (!placed && candidateStart + duration <= endOfDayMinutes) {
      placed = true;
    }

    if (placed && candidateStart + duration <= endOfDayMinutes) {
      const proposedStartTime = minutesToTime(candidateStart);
      const proposedEndTime = minutesToTime(candidateStart + duration);
      occupied.push({ start: candidateStart, end: candidateStart + duration });
      occupied.sort((a, b) => a.start - b.start);

      proposals.push({
        instanceId: missed.id,
        activityTitle: missed.title,
        originalStartTime: missed.startTime,
        originalEndTime: missed.endTime,
        durationMinutes: duration,
        priority: missed.priority,
        action: 'reschedule',
        proposedStartTime,
        proposedEndTime,
        proposedDate: dateStr,
        reason: `Open ${duration}-minute conflict-free window identified at ${proposedStartTime}–${proposedEndTime}.`,
      });
    } else {
      const tomorrow = new Date(`${dateStr}T12:00:00`);
      tomorrow.setDate(tomorrow.getDate() + 1);
      proposals.push({
        instanceId: missed.id,
        activityTitle: missed.title,
        originalStartTime: missed.startTime,
        originalEndTime: missed.endTime,
        durationMinutes: duration,
        priority: missed.priority,
        action: 'postpone',
        proposedDate: formatDateStr(tomorrow),
        proposedStartTime: missed.startTime,
        proposedEndTime: missed.endTime,
        reason: 'No non-overlapping window remains today; postpone to tomorrow or log as missed.',
      });
    }
  }

  return proposals;
}
