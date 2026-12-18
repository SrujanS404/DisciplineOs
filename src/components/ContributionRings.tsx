import React from 'react';
import type { CompletionMetrics } from '../types/discipline';

interface SingleRingProps {
  label: string;
  subtitle: string;
  metrics: CompletionMetrics;
  size?: number;
  strokeWidth?: number;
  onClick?: () => void;
}

function CircularRing({
  label,
  subtitle,
  metrics,
  size = 96,
  strokeWidth = 9,
  onClick,
}: SingleRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const totalScheduled = metrics.completed + metrics.missed + metrics.pending;
  const completedFrac = metrics.eligible > 0 ? metrics.completed / metrics.eligible : 0;
  const missedFrac = metrics.eligible > 0 ? metrics.missed / metrics.eligible : 0;

  const completedLen = completedFrac * circumference;
  const missedLen = missedFrac * circumference;

  const displayPercent = metrics.percentage === null ? 'N/A' : `${metrics.percentage}%`;

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-4 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      aria-label={`${label} completion ${displayPercent}. View detailed analytics.`}
    >
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          {/* Grey track for pending/excluded */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-200 dark:text-slate-800"
          />
          {/* Missed segment in crimson */}
          {missedLen > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#DC2626"
              strokeWidth={strokeWidth}
              strokeDasharray={`${missedLen} ${circumference}`}
              strokeDashoffset={-completedLen}
              strokeLinecap="butt"
              className="transition-all duration-300"
            />
          )}
          {/* Completed segment in emerald green */}
          {completedLen > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#16A34A"
              strokeWidth={strokeWidth}
              strokeDasharray={`${completedLen} ${circumference}`}
              strokeLinecap="round"
              className="transition-all duration-300"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
            {displayPercent}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
            {label}
          </span>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        <div className="pt-1 flex items-center gap-2 text-[11px] font-mono-tabular whitespace-nowrap">
          <span className="text-emerald-700 dark:text-emerald-400">
            {metrics.completed} done
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span className="text-red-600 dark:text-red-400">
            {metrics.missed} miss
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span className="text-slate-500 dark:text-slate-400">
            {metrics.eligible} total
          </span>
        </div>
        {totalScheduled === 0 && (
          <p className="text-xs text-slate-400 dark:text-slate-500">No activities scheduled</p>
        )}
      </div>
    </button>
  );
}

export function ContributionRings({
  daily,
  weekly,
  monthly,
  onSelectRing,
}: {
  daily: CompletionMetrics;
  weekly: CompletionMetrics;
  monthly: CompletionMetrics;
  onSelectRing: (scope: 'daily' | 'weekly' | 'monthly') => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4" data-testid="contribution-rings">
      <CircularRing
        label="Daily Ring"
        subtitle="Today's eligible execution"
        metrics={daily}
        onClick={() => onSelectRing('daily')}
      />
      <CircularRing
        label="Weekly Ring"
        subtitle="Monday–Sunday cadence"
        metrics={weekly}
        onClick={() => onSelectRing('weekly')}
      />
      <CircularRing
        label="Monthly Ring"
        subtitle="Current calendar month"
        metrics={monthly}
        onClick={() => onSelectRing('monthly')}
      />
    </div>
  );
}
