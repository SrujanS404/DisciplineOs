import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { useDiscipline } from '../context/DisciplineContext';
import {
  calculateCompletionMetrics,
  formatDateStr,
  getWeekRange,
  resolveEffectiveStatus,
  sortInstancesByTime,
} from '../utils/disciplineEngine';

export function HistoryView() {
  const {
    instances,
    journalEntries,
    metricsByDate,
    todayStr,
    selectedHistoryDate,
    setSelectedHistoryDate,
    setActivityStatus,
  } = useDiscipline();

  const [weekOffset, setWeekOffset] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const d = new Date(`${selectedHistoryDate}T12:00:00`);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // Week range shifted by weekOffset
  const weekDays = useMemo(() => {
    const base = new Date(`${todayStr}T12:00:00`);
    base.setDate(base.getDate() + weekOffset * 7);
    const { dates } = getWeekRange(base);
    return dates.map((ds) => {
      const m = metricsByDate[ds] || calculateCompletionMetrics([], new Date());
      const dt = new Date(`${ds}T12:00:00`);
      return {
        dateStr: ds,
        dayName: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: dt.getDate(),
        monthShort: dt.toLocaleDateString('en-US', { month: 'short' }),
        isFuture: ds > todayStr,
        metrics: m,
      };
    });
  }, [todayStr, weekOffset, metricsByDate]);

  // Monthly calendar cells
  const calendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startPad = firstDay.getDay(); // 0=Sun
    const cells: { dateStr: string | null; dayNum?: number }[] = [];
    for (let i = 0; i < startPad; i++) cells.push({ dateStr: null });
    for (let d = 1; d <= lastDay.getDate(); d++) {
      cells.push({
        dateStr: formatDateStr(new Date(year, month, d)),
        dayNum: d,
      });
    }
    return cells;
  }, [calendarMonth]);

  const selectedDayInstances = useMemo(
    () => sortInstancesByTime(instances.filter((i) => i.date === selectedHistoryDate)),
    [instances, selectedHistoryDate]
  );

  const selectedDayMetrics = useMemo(
    () => calculateCompletionMetrics(selectedDayInstances, new Date()),
    [selectedDayInstances]
  );

  const selectedJournal = useMemo(
    () => journalEntries.find((j) => j.date === selectedHistoryDate),
    [journalEntries, selectedHistoryDate]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Execution History
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Inspect past 7-day execution, navigate monthly calendars, or complete missed activities late.
          </p>
        </div>
      </div>

      {/* 7-Day Strip with Prev/Next Week */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Weekly Breakdown
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Previous Week
            </button>
            <button
              type="button"
              disabled={weekOffset >= 0}
              onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              Next Week
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const selected = day.dateStr === selectedHistoryDate;
            const rateLabel = day.metrics.percentage === null ? 'N/A' : `${day.metrics.percentage}%`;

            return (
              <button
                key={day.dateStr}
                type="button"
                disabled={day.isFuture}
                onClick={() => setSelectedHistoryDate(day.dateStr)}
                className={`p-3 rounded-xl border text-left transition-colors disabled:opacity-40 ${
                  selected
                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {day.dayName}
                  </span>
                  <span className="font-mono-tabular text-slate-400">
                    {day.monthShort} {day.dayNum}
                  </span>
                </div>
                <p className="mt-2 text-lg font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
                  {rateLabel}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                  {day.metrics.completed} done · {day.metrics.missed} miss · {day.metrics.skipped} skip
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Calendar + Selected Day Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Monthly Calendar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() =>
                  setCalendarMonth(
                    (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
                  )
                }
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() =>
                  setCalendarMonth(
                    (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)
                  )
                }
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-400">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
            {calendarCells.map((cell, idx) => {
              if (!cell.dateStr) return <div key={`pad_${idx}`} />;
              const m = metricsByDate[cell.dateStr];
              const isSelected = cell.dateStr === selectedHistoryDate;
              const isFuture = cell.dateStr > todayStr;
              const pct = m?.percentage;

              let indicatorClass = 'text-slate-600 dark:text-slate-300';
              if (pct !== null && pct !== undefined) {
                indicatorClass =
                  pct >= 80
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : pct >= 50
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300';
              }

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  disabled={isFuture}
                  onClick={() => setSelectedHistoryDate(cell.dateStr!)}
                  className={`py-1.5 rounded-md text-xs font-mono-tabular transition-colors disabled:opacity-30 ${indicatorClass} ${
                    isSelected ? 'ring-2 ring-blue-600 font-semibold' : ''
                  }`}
                >
                  {cell.dayNum}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Details */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {new Date(`${selectedHistoryDate}T12:00:00`).toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                {selectedDayMetrics.percentage === null
                  ? 'N/A (no eligible activities)'
                  : `${selectedDayMetrics.percentage}% (${selectedDayMetrics.completed}/${selectedDayMetrics.eligible})`}
                {' · '}
                {selectedDayMetrics.skipped} skipped · {selectedDayMetrics.focusMinutes}m focus
              </p>
            </div>
          </div>

          {selectedDayInstances.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              No scheduled activity records found for {selectedHistoryDate}.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {selectedDayInstances.map((inst) => {
                const eff = resolveEffectiveStatus(inst, new Date());
                return (
                  <div key={inst.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {eff === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      ) : eff === 'missed' ? (
                        <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                      ) : eff === 'skipped' ? (
                        <SkipForward className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {inst.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {inst.startTime}–{inst.endTime} · {inst.routineTitle} ·{' '}
                          {eff === 'completed' && inst.completedLate
                            ? 'Completed late'
                            : eff}
                        </p>
                        {inst.missedReason && (
                          <p className="text-xs text-red-600 dark:text-red-400">
                            Missed reason: {inst.missedReason}
                          </p>
                        )}
                      </div>
                    </div>

                    {eff === 'missed' && (
                      <button
                        type="button"
                        onClick={() =>
                          setActivityStatus(inst.id, 'completed', { completedLate: true })
                        }
                        className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 shrink-0"
                      >
                        Mark Completed Late
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {selectedJournal && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Daily Journal Snapshot
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium">Went well:</span> {selectedJournal.wentWell || '—'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium">Improvement:</span> {selectedJournal.improveTomorrow || '—'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
