import React, { useMemo, useState } from 'react';
import type { CompletionMetrics } from '../types/discipline';
import { formatDateStr } from '../utils/disciplineEngine';

interface HeatmapProps {
  metricsByDate: Record<string, CompletionMetrics>;
  todayStr: string;
  onSelectDate: (dateStr: string) => void;
}

function getIntensityClass(metrics?: CompletionMetrics): string {
  if (!metrics || metrics.eligible === 0 || metrics.percentage === null) {
    return 'bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60';
  }
  const p = metrics.percentage;
  if (p === 100) return 'bg-emerald-600 dark:bg-emerald-500';
  if (p >= 80) return 'bg-emerald-500 dark:bg-emerald-600';
  if (p >= 50) return 'bg-emerald-300 dark:bg-emerald-700';
  if (p > 0) return 'bg-amber-300 dark:bg-amber-700';
  return 'bg-red-300 dark:bg-red-800';
}

export function ContributionHeatmap({ metricsByDate, todayStr, onSelectDate }: HeatmapProps) {
  const [hovered, setHovered] = useState<{ dateStr: string; metrics?: CompletionMetrics } | null>(null);

  const { weeks, monthLabels } = useMemo(() => {
    const endDate = new Date(`${todayStr}T12:00:00`);
    // Build ~52 weeks ending on Saturday of current week
    const endDay = endDate.getDay();
    const gridEnd = new Date(endDate);
    gridEnd.setDate(endDate.getDate() + (6 - endDay));

    const totalDays = 52 * 7;
    const gridStart = new Date(gridEnd);
    gridStart.setDate(gridEnd.getDate() - totalDays + 1);

    const weeksArr: { dateStr: string; inFuture: boolean }[][] = [];
    const labels: { colIndex: number; label: string }[] = [];
    let lastMonth = -1;

    const cursor = new Date(gridStart);
    for (let w = 0; w < 52; w++) {
      const col: { dateStr: string; inFuture: boolean }[] = [];
      for (let d = 0; d < 7; d++) {
        const ds = formatDateStr(cursor);
        if (d === 0 && cursor.getMonth() !== lastMonth) {
          lastMonth = cursor.getMonth();
          labels.push({
            colIndex: w,
            label: cursor.toLocaleDateString('en-US', { month: 'short' }),
          });
        }
        col.push({ dateStr: ds, inFuture: ds > todayStr });
        cursor.setDate(cursor.getDate() + 1);
      }
      weeksArr.push(col);
    }

    return { weeks: weeksArr, monthLabels: labels };
  }, [todayStr]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Yearly Discipline Heatmap
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any day cell to inspect its completed and missed activities.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Missed</span>
          <span className="w-3 h-3 rounded-xs bg-red-300 dark:bg-red-800 inline-block" />
          <span className="w-3 h-3 rounded-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 inline-block" />
          <span className="w-3 h-3 rounded-xs bg-emerald-300 dark:bg-emerald-700 inline-block" />
          <span className="w-3 h-3 rounded-xs bg-emerald-500 dark:bg-emerald-600 inline-block" />
          <span className="w-3 h-3 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-block" />
          <span>100%</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="min-w-[720px]">
          <div className="grid grid-flow-col gap-1 pl-8 mb-1 text-[11px] text-slate-400 dark:text-slate-500" style={{ gridTemplateColumns: `repeat(52, minmax(0, 1fr))` }}>
            {weeks.map((_, idx) => {
              const found = monthLabels.find((m) => m.colIndex === idx);
              return (
                <div key={idx} className="truncate">
                  {found ? found.label : ''}
                </div>
              );
            })}
          </div>

          <div className="flex gap-1.5">
            <div className="flex flex-col justify-between text-[10px] text-slate-400 dark:text-slate-500 py-0.5 w-6 shrink-0">
              <span>Sun</span>
              <span>Tue</span>
              <span>Thu</span>
              <span>Sat</span>
            </div>
            <div className="grid grid-flow-col gap-1 flex-1" style={{ gridTemplateColumns: `repeat(52, minmax(0, 1fr))` }}>
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-1">
                  {week.map((day) => {
                    const m = metricsByDate[day.dateStr];
                    if (day.inFuture) {
                      return <div key={day.dateStr} className="w-3 h-3 rounded-xs bg-transparent" />;
                    }
                    const label = m && m.percentage !== null
                      ? `${day.dateStr}: ${m.percentage}% (${m.completed}/${m.eligible})`
                      : `${day.dateStr}: N/A`;
                    return (
                      <button
                        key={day.dateStr}
                        type="button"
                        onClick={() => onSelectDate(day.dateStr)}
                        onMouseEnter={() => setHovered({ dateStr: day.dateStr, metrics: m })}
                        onMouseLeave={() => setHovered(null)}
                        aria-label={label}
                        title={label}
                        className={`w-3 h-3 rounded-xs transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${getIntensityClass(m)}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
        {hovered ? (
          <span>
            {hovered.dateStr} ·{' '}
            {hovered.metrics && hovered.metrics.percentage !== null
              ? `${hovered.metrics.percentage}% (${hovered.metrics.completed}/${hovered.metrics.eligible} completed)`
              : 'N/A (no eligible activities)'}
          </span>
        ) : (
          <span>Hover over a day to preview completion ratio.</span>
        )}
      </div>
    </div>
  );
}
