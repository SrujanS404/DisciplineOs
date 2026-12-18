import React from 'react';
import { Award, Lock } from 'lucide-react';
import { useDiscipline } from '../context/DisciplineContext';
import { ACHIEVEMENT_CATALOG } from '../utils/disciplineEngine';

export function AchievementsView() {
  const { achievements, streaks, overallMetrics } = useDiscipline();
  const unlockedMap = new Map(achievements.map((a) => [a.key, a]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Achievements &amp; Milestones
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Awarded automatically when real completion and streak conditions are verified.
          </p>
        </div>

        <div className="text-sm font-mono-tabular text-slate-600 dark:text-slate-300">
          {achievements.length} / {ACHIEVEMENT_CATALOG.length} unlocked
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {ACHIEVEMENT_CATALOG.map((def) => {
          const unlocked = unlockedMap.get(def.key);
          return (
            <div
              key={def.key}
              className={`p-5 rounded-xl border transition-colors ${
                unlocked
                  ? 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-900'
                  : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-80'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className={`p-2 rounded-lg ${
                    unlocked
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                      : 'bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {unlocked ? <Award className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                </div>
                <span
                  className={`text-xs font-medium ${
                    unlocked ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {unlocked ? 'Unlocked' : 'Locked'}
                </span>
              </div>

              <h2 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {def.title}
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {def.description}
              </p>
              <p className="mt-3 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                Requirement: {def.requirementLabel}
              </p>
            </div>
          );
        })}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap gap-6 text-xs text-slate-600 dark:text-slate-300 font-mono-tabular">
        <span>Total Completed: {overallMetrics.completed}</span>
        <span>Longest Streak: {streaks.longestStreak} days</span>
        <span>Perfect Days: {streaks.perfectDays}</span>
      </div>
    </div>
  );
}
