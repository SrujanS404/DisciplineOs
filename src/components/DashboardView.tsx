import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Sparkles,
  Square,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDiscipline } from '../context/DisciplineContext';
import type { ActivityInstance } from '../types/discipline';
import {
  calculateCompletionMetrics,
  getWeekRange,
  resolveEffectiveStatus,
} from '../utils/disciplineEngine';
import { ContributionRings } from './ContributionRings';

interface DashboardProps {
  onOpenCreateRoutine: () => void;
}

function getGreeting(name: string): string {
  const hour = new Date().getHours();
  const part = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return `${part}, ${name.split(' ')[0] || 'there'}`;
}

export function DashboardView({ onOpenCreateRoutine }: DashboardProps) {
  const {
    profile,
    routines,
    todayStr,
    todayInstances,
    instances,
    dailyMetrics,
    weeklyMetrics,
    monthlyMetrics,
    streaks,
    behaviorReport,
    recoveryPlan,
    setActiveTab,
    setActivityStatus,
    applyRecoveryProposal,
  } = useDiscipline();

  const [filter, setFilter] = useState<'all' | 'pending' | 'completed' | 'missed'>('all');
  const [skipPromptId, setSkipPromptId] = useState<string | null>(null);
  const [skipReasonInput, setSkipReasonInput] = useState('');
  const [missPromptId, setMissPromptId] = useState<string | null>(null);
  const [missReasonInput, setMissReasonInput] = useState('');

  // Routinery-style live focus timer
  const [activeTimerId, setActiveTimerId] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!activeTimerId) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeTimerId]);

  const formattedDate = useMemo(() => {
    const dt = new Date(`${todayStr}T12:00:00`);
    return dt.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [todayStr]);

  const weeklyChartData = useMemo(() => {
    const week = getWeekRange(new Date(`${todayStr}T12:00:00`));
    const now = new Date();
    return week.dates.map((dateStr) => {
      const dayItems = instances.filter((i) => i.date === dateStr);
      const m = calculateCompletionMetrics(dayItems, now);
      const d = new Date(`${dateStr}T12:00:00`);
      return {
        date: dateStr,
        day: d.toLocaleDateString('en-US', { weekday: 'short' }),
        rate: m.percentage ?? 0,
        eligible: m.eligible,
        completed: m.completed,
      };
    });
  }, [instances, todayStr]);

  const filteredToday = useMemo(() => {
    const now = new Date();
    return todayInstances.filter((inst) => {
      if (filter === 'all') return true;
      const eff = resolveEffectiveStatus(inst, now);
      return eff === filter;
    });
  }, [todayInstances, filter]);

  const isBrandNewUser = routines.length === 0 && instances.length === 0;

  if (isBrandNewUser) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {getGreeting(profile?.displayName || 'there')}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{formattedDate}</p>
          </div>
          <button
            type="button"
            onClick={onOpenCreateRoutine}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Create Routine
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center max-w-2xl mx-auto space-y-5">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Your discipline journey starts today.
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
            Create your first recurring routine or start from a proven template. Your completion rings, streaks, and heatmaps will populate from real execution.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenCreateRoutine}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create your first routine
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('routines')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Start from a template
            </button>
          </div>
        </div>
      </div>
    );
  }

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {getGreeting(profile?.displayName || 'there')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {formattedDate} · {dailyMetrics.percentage === null ? 'N/A today' : `${dailyMetrics.percentage}% today`}
          </p>
        </div>
      </div>

      {/* Three Contribution Rings */}
      <ContributionRings
        daily={dailyMetrics}
        weekly={weeklyMetrics}
        monthly={monthlyMetrics}
        onSelectRing={() => setActiveTab('analytics')}
      />

      {/* Key Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Current Streak</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500" />
            {streaks.currentStreak}d
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Today Completed</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
            {dailyMetrics.completed} / {dailyMetrics.eligible}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Today Missed</p>
          <p className="mt-1 text-2xl font-semibold text-red-600 dark:text-red-400 font-mono-tabular">
            {dailyMetrics.missed}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Focus Time Today</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
            {dailyMetrics.focusMinutes}m
          </p>
        </div>
      </div>

      {/* Main Two-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Today's Routine Execution List */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Routine
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sorted by scheduled start time
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['all', 'pending', 'completed', 'missed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                    filter === tab
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800" data-testid="today-activity-list">
            {filteredToday.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {todayInstances.length === 0
                    ? 'No activities scheduled for today.'
                    : `No ${filter} activities today.`}
                </p>
                {todayInstances.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('routines')}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Manage routine weekdays
                  </button>
                )}
              </div>
            ) : (
              filteredToday.map((inst: ActivityInstance) => {
                const effective = resolveEffectiveStatus(inst, new Date());
                const isCompleted = effective === 'completed';
                const isMissed = effective === 'missed';
                const isSkipped = effective === 'skipped';
                const isTimerRunning = activeTimerId === inst.id;

                return (
                  <div key={inst.id} className="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isCompleted) {
                              setActivityStatus(inst.id, 'pending');
                            } else {
                              if (isTimerRunning) setActiveTimerId(null);
                              setActivityStatus(inst.id, 'completed', {
                                completedLate: isMissed,
                              });
                            }
                          }}
                          aria-label={
                            isCompleted
                              ? `Mark ${inst.title} as pending`
                              : isMissed
                                ? `Mark missed ${inst.title} as completed late`
                                : `Complete ${inst.title}`
                          }
                          className="mt-0.5 text-slate-400 hover:text-emerald-600 transition-colors shrink-0"
                        >
                          {isCompleted ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          ) : isMissed ? (
                            <XCircle className="w-5 h-5 text-red-600" />
                          ) : isSkipped ? (
                            <SkipForward className="w-5 h-5 text-slate-400" />
                          ) : (
                            <Circle className="w-5 h-5" />
                          )}
                        </button>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span
                              className={`text-sm font-medium ${
                                isCompleted
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {inst.title}
                            </span>
                            <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {inst.routineTitle}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                            <span>
                              {inst.startTime}–{inst.endTime} ({inst.durationMinutes}m)
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{inst.priority} priority</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                isCompleted
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : isMissed
                                    ? 'text-red-600 dark:text-red-400 font-medium'
                                    : isSkipped
                                      ? 'text-slate-500'
                                      : 'text-blue-600 dark:text-blue-400'
                              }
                            >
                              {isCompleted && inst.completedLate
                                ? 'Completed late'
                                : effective.charAt(0).toUpperCase() + effective.slice(1)}
                            </span>
                          </div>

                          {inst.notes && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                              {inst.notes}
                            </p>
                          )}
                          {inst.skipReason && isSkipped && (
                            <p className="text-xs text-slate-500 italic">Skip note: {inst.skipReason}</p>
                          )}
                          {inst.missedReason && isMissed && (
                            <p className="text-xs text-red-600 dark:text-red-400">Reason: {inst.missedReason}</p>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {effective === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (isTimerRunning) {
                                  setActiveTimerId(null);
                                } else {
                                  setElapsedSeconds(0);
                                  setActiveTimerId(inst.id);
                                }
                              }}
                              aria-label={isTimerRunning ? `Stop focus timer for ${inst.title}` : `Start focus timer for ${inst.title}`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                                isTimerRunning
                                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              {isTimerRunning ? (
                                <>
                                  <Square className="w-3 h-3" />
                                  <span className="font-mono-tabular">{formatTimer(elapsedSeconds)}</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3" />
                                  Focus
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSkipPromptId(inst.id);
                                setSkipReasonInput('');
                              }}
                              aria-label={`Skip ${inst.title}`}
                              className="px-2 py-1 rounded-md text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Skip
                            </button>
                          </>
                        )}

                        {isMissed && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setActivityStatus(inst.id, 'completed', { completedLate: true })
                              }
                              className="px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                            >
                              Complete Late
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMissPromptId(inst.id);
                                setMissReasonInput(inst.missedReason || '');
                              }}
                              className="px-2 py-1 rounded-md text-xs border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Why?
                            </button>
                          </>
                        )}

                        {isSkipped && (
                          <button
                            type="button"
                            onClick={() => setActivityStatus(inst.id, 'pending')}
                            aria-label={`Restore ${inst.title} to pending`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-500 hover:text-slate-800"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Undo
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Skip Reason Form */}
                    {skipPromptId === inst.id && (
                      <div className="mt-3 pl-8 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={skipReasonInput}
                          onChange={(e) => setSkipReasonInput(e.target.value)}
                          placeholder="Reason for legitimate skip / rest day"
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await setActivityStatus(inst.id, 'skipped', {
                              skipReason: skipReasonInput.trim() || 'Rest day / excused skip',
                            });
                            setSkipPromptId(null);
                          }}
                          className="px-3 py-1.5 rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium"
                        >
                          Confirm Skip
                        </button>
                        <button
                          type="button"
                          onClick={() => setSkipPromptId(null)}
                          className="px-2 py-1.5 text-xs text-slate-500"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {/* Inline Miss Reason Form */}
                    {missPromptId === inst.id && (
                      <div className="mt-3 pl-8 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={missReasonInput}
                          onChange={(e) => setMissReasonInput(e.target.value)}
                          placeholder="What caused this miss? (Feeds Adaptive Engine)"
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await setActivityStatus(inst.id, 'missed', {
                              missedReason: missReasonInput.trim(),
                            });
                            setMissPromptId(null);
                          }}
                          className="px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-medium"
                        >
                          Save Reason
                        </button>
                        <button
                          type="button"
                          onClick={() => setMissPromptId(null)}
                          className="px-2 py-1.5 text-xs text-slate-500"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Rail: Weekly Chart + Adaptive Engine Quick Card */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Weekly Completion
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('analytics')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Full analytics
              </button>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val: unknown) => [`${val}%`, 'Completion']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="rate" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Adaptive Engine & Recovery Preview */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Adaptive Discipline Engine
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('adaptive')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open
              </button>
            </div>

            {recoveryPlan.length > 0 ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Recovery proposal for {recoveryPlan.length} missed {recoveryPlan.length === 1 ? 'activity' : 'activities'} today:
                </p>
                {recoveryPlan.slice(0, 2).map((prop) => (
                  <div
                    key={prop.instanceId}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {prop.activityTitle}
                      </span>
                      <span className="font-mono-tabular text-blue-600 dark:text-blue-400 shrink-0">
                        {prop.action === 'reschedule'
                          ? `${prop.proposedStartTime}–${prop.proposedEndTime}`
                          : prop.action === 'postpone'
                            ? 'Tomorrow'
                            : 'Skip'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{prop.reason}</p>
                    <button
                      type="button"
                      onClick={() => applyRecoveryProposal(prop)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                    >
                      <Clock className="w-3 h-3" />
                      Apply Proposal
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {behaviorReport.sufficientData
                  ? `${behaviorReport.recommendations.length} schedule optimization${behaviorReport.recommendations.length === 1 ? '' : 's'} detected from ${behaviorReport.sampleCount} logged activities.`
                  : behaviorReport.message}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
