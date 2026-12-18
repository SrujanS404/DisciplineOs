import React, { useState } from 'react';
import { Check, Clock, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import { useDiscipline } from '../context/DisciplineContext';
import { getFreshIdToken } from '../services/firebase';

interface GeminiCoachingNote {
  summary: string;
  keyBottleneck: string;
  practicalNextStep: string;
}

export function AdaptiveEngineView() {
  const {
    isSandbox,
    profile,
    updateAccountProfile,
    behaviorReport,
    recoveryPlan,
    recommendations,
    instances,
    applyRecoveryProposal,
    resolveRecommendation,
    clearAdaptiveHistory,
  } = useDiscipline();

  const [coachingNote, setCoachingNote] = useState<GeminiCoachingNote | null>(null);
  const [coachingLoading, setCoachingLoading] = useState(false);
  const [coachingError, setCoachingError] = useState<string | null>(null);
  const [expandedEvidenceId, setExpandedEvidenceId] = useState<string | null>(null);

  const engineEnabled = profile?.adaptiveEngineEnabled ?? true;

  const handleGenerateGeminiCoaching = async () => {
    setCoachingLoading(true);
    setCoachingError(null);
    try {
      if (isSandbox) {
        const topMissed = behaviorReport.frequentlyMissed[0];
        const firstRec = behaviorReport.recommendations[0];
        setCoachingNote({
          summary: `Analyzed ${behaviorReport.sampleCount} eligible activities across ${behaviorReport.daysAnalyzed} days.${behaviorReport.bestTimeSlot ? ` Highest execution reliability was observed during ${behaviorReport.bestTimeSlot}.` : ''}`,
          keyBottleneck: topMissed
            ? `"${topMissed.title}" shows a ${topMissed.missRate}% miss rate (${topMissed.missed}/${topMissed.total}).`
            : 'Evening blocks carry slightly higher friction than morning blocks.',
          practicalNextStep: firstRec
            ? firstRec.suggestedImprovement
            : 'Protect your highest-consistency window and review open blocks mid-afternoon.',
        });
        return;
      }

      const token = await getFreshIdToken();
      const recentMissedReasons = instances
        .filter((i) => i.missedReason)
        .map((i) => `${i.title}: ${i.missedReason}`)
        .slice(-6);

      const res = await fetch('/api/adaptive/explain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sampleCount: behaviorReport.sampleCount,
          daysAnalyzed: behaviorReport.daysAnalyzed,
          bestTimeSlot: behaviorReport.bestTimeSlot,
          frequentlyMissed: behaviorReport.frequentlyMissed,
          overloadedDaysCount: behaviorReport.overloadedDaysCount,
          recommendations: behaviorReport.recommendations.map((r) => ({
            title: r.title,
            problem: r.problem,
            suggestedImprovement: r.suggestedImprovement,
          })),
          recentMissedReasons,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setCoachingError(data.error || 'Unable to fetch AI coaching note.');
        return;
      }
      setCoachingNote(data as GeminiCoachingNote);
    } catch {
      setCoachingError('Network error reaching server-side Adaptive Discipline AI endpoint.');
    } finally {
      setCoachingLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Adaptive Discipline Engine
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Deterministic pattern analysis, schedule recovery planning, and evidence-backed adjustments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => updateAccountProfile({ adaptiveEngineEnabled: !engineEnabled })}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
              engineEnabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            Engine: {engineEnabled ? 'Enabled' : 'Paused'}
          </button>
          {recommendations.length > 0 && (
            <button
              type="button"
              onClick={clearAdaptiveHistory}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Analysis History
            </button>
          )}
        </div>
      </div>

      {/* Automatic Recovery Planner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Automatic Recovery Planner (Today)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inspects missed activities against remaining scheduled blocks to propose non-overlapping recovery windows. Nothing changes without your approval.
          </p>
        </div>

        {recoveryPlan.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
            No missed activities require schedule recovery today.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recoveryPlan.map((prop) => (
              <div
                key={prop.instanceId}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {prop.activityTitle}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono-tabular">
                      Original: {prop.originalStartTime}–{prop.originalEndTime} · {prop.priority} priority
                    </p>
                  </div>
                  <span className="text-xs font-medium font-mono-tabular text-blue-600 dark:text-blue-400">
                    {prop.action === 'reschedule'
                      ? `Move to ${prop.proposedStartTime}–${prop.proposedEndTime}`
                      : prop.action === 'postpone'
                        ? `Move to ${prop.proposedDate}`
                        : 'Suggested Skip'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{prop.reason}</p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => applyRecoveryProposal(prop)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Approve &amp; Apply Change
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Behaviour Analysis Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Time-Slot Success Rates
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {behaviorReport.message}
          </p>
          <div className="space-y-2.5 pt-1">
            {behaviorReport.timeSlotRates.map((slot) => (
              <div key={slot.slot} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-200">{slot.slot}</span>
                  <span className="font-mono-tabular text-slate-500">
                    {slot.rate === null ? 'N/A' : `${slot.rate}% (${slot.completed}/${slot.eligible})`}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all"
                    style={{ width: `${slot.rate ?? 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Frequently Missed Activities
          </h2>
          {!behaviorReport.sufficientData ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              More historical data needed before identifying recurring misses.
            </p>
          ) : behaviorReport.frequentlyMissed.length === 0 ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-400">
              No activities currently exceed the 40% miss threshold.
            </p>
          ) : (
            <div className="space-y-2">
              {behaviorReport.frequentlyMissed.map((item) => (
                <div
                  key={item.title}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <span className="text-slate-800 dark:text-slate-200 truncate">{item.title}</span>
                  <span className="font-mono-tabular text-red-600 dark:text-red-400 shrink-0 ml-2">
                    {item.missRate}% missed ({item.missed}/{item.total})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Optional Gemini Natural-Language Explanation Layer */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                Natural-Language Briefing
              </h2>
            </div>
            <button
              type="button"
              disabled={!behaviorReport.sufficientData || coachingLoading}
              onClick={handleGenerateGeminiCoaching}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3 h-3 ${coachingLoading ? 'animate-spin' : ''}`} />
              {coachingLoading ? 'Analyzing...' : 'Explain Patterns'}
            </button>
          </div>

          {coachingError && (
            <p className="text-xs text-amber-700 dark:text-amber-400">{coachingError}</p>
          )}

          {coachingNote ? (
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>{coachingNote.summary}</p>
              <p>
                <span className="font-semibold text-slate-800 dark:text-slate-100">Bottleneck:</span>{' '}
                {coachingNote.keyBottleneck}
              </p>
              <p>
                <span className="font-semibold text-slate-800 dark:text-slate-100">Next 3-day test:</span>{' '}
                {coachingNote.practicalNextStep}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {behaviorReport.sufficientData
                ? 'Generate an optional server-side Gemini explanation grounded strictly in your verified execution metrics.'
                : 'Log at least 5 eligible activities across 2+ days to unlock natural-language pattern explanations.'}
            </p>
          )}
        </div>
      </div>

      {/* Recommendations List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Schedule Optimization Recommendations ({recommendations.length})
        </h2>

        {recommendations.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {behaviorReport.sufficientData
              ? 'No schedule changes recommended right now — your routines are well-calibrated.'
              : 'Insufficient history yet for schedule recommendations.'}
          </p>
        ) : (
          <div className="space-y-3">
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {rec.title}
                  </h3>
                  <span
                    className={`text-xs font-medium capitalize ${
                      rec.status === 'accepted'
                        ? 'text-emerald-600'
                        : rec.status === 'rejected'
                          ? 'text-slate-400'
                          : 'text-blue-600'
                    }`}
                  >
                    {rec.status}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-800 dark:text-slate-100">Problem:</span>{' '}
                  {rec.problem}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-800 dark:text-slate-100">Suggestion:</span>{' '}
                  {rec.suggestedImprovement}
                </p>

                {expandedEvidenceId === rec.id && (
                  <div className="pt-1 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <p>
                      <span className="font-medium text-slate-700 dark:text-slate-200">Evidence:</span>{' '}
                      {rec.evidence}
                    </p>
                    <p>
                      <span className="font-medium text-slate-700 dark:text-slate-200">Expected benefit:</span>{' '}
                      {rec.expectedBenefit}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedEvidenceId((cur) => (cur === rec.id ? null : rec.id))
                    }
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline mr-2"
                  >
                    {expandedEvidenceId === rec.id ? 'Hide evidence' : 'View evidence'}
                  </button>

                  {rec.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => resolveRecommendation(rec, 'accepted')}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept &amp; Apply
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveRecommendation(rec, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
