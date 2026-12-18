import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDiscipline } from '../context/DisciplineContext';
import { calculateCompletionMetrics, formatDateStr } from '../utils/disciplineEngine';
import { ContributionHeatmap } from './ContributionHeatmap';
import { ContributionRings } from './ContributionRings';

export function AnalyticsView() {
  const {
    instances,
    dailyMetrics,
    weeklyMetrics,
    monthlyMetrics,
    overallMetrics,
    metricsByDate,
    streaks,
    weekdayStats,
    todayStr,
    setSelectedHistoryDate,
    setActiveTab,
  } = useDiscipline();

  const trend14Data = useMemo(() => {
    const today = new Date(`${todayStr}T12:00:00`);
    const now = new Date();
    const list = [];
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const ds = formatDateStr(d);
      const dayItems = instances.filter((i) => i.date === ds);
      const m = calculateCompletionMetrics(dayItems, now);
      list.push({
        date: ds,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        rate: m.percentage,
        eligible: m.eligible,
      });
    }
    return list;
  }, [instances, todayStr]);

  const weekdayChartData = useMemo(
    () =>
      weekdayStats.stats.map((s) => ({
        day: s.label,
        rate: s.percentage ?? 0,
        eligible: s.eligible,
      })),
    [weekdayStats]
  );

  const handleHeatmapSelect = (dateStr: string) => {
    setSelectedHistoryDate(dateStr);
    setActiveTab('history');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Discipline Analytics &amp; Contributions
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Transparent completion calculations: Completed / (Completed + Missed) × 100.
        </p>
      </div>

      {/* Rings */}
      <ContributionRings
        daily={dailyMetrics}
        weekly={weeklyMetrics}
        monthly={monthlyMetrics}
        onSelectRing={() => {}}
      />

      {/* Core Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Overall Rate</p>
          <p className="mt-1 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
            {overallMetrics.percentage === null ? 'N/A' : `${overallMetrics.percentage}%`}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Current Streak</p>
          <p className="mt-1 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
            {streaks.currentStreak} days
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Longest Streak</p>
          <p className="mt-1 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
            {streaks.longestStreak} days
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Completed</p>
          <p className="mt-1 text-xl font-semibold font-mono-tabular text-emerald-700 dark:text-emerald-400">
            {overallMetrics.completed}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Missed</p>
          <p className="mt-1 text-xl font-semibold font-mono-tabular text-red-600 dark:text-red-400">
            {overallMetrics.missed}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Focus Time</p>
          <p className="mt-1 text-xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
            {Math.floor(overallMetrics.focusMinutes / 60)}h {overallMetrics.focusMinutes % 60}m
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              14-Day Completion Trend
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily completion percentage across scheduled activities
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend14Data} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: unknown) => [val === null || val === undefined ? 'N/A' : `${val}%`, 'Completion']}
                  contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Area
                  type="monotone"
                  dataKey="rate"
                  connectNulls
                  isAnimationActive={false}
                  stroke="#2563EB"
                  strokeWidth={2}
                  fill="#2563EB"
                  fillOpacity={0.12}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Weekday Consistency
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Most consistent:{' '}
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  {weekdayStats.mostConsistent ? `${weekdayStats.mostConsistent.label} (${weekdayStats.mostConsistent.percentage}%)` : 'N/A'}
                </span>{' '}
                · Least consistent:{' '}
                <span className="font-medium text-red-600 dark:text-red-400">
                  {weekdayStats.leastConsistent ? `${weekdayStats.leastConsistent.label} (${weekdayStats.leastConsistent.percentage}%)` : 'N/A'}
                </span>
              </p>
            </div>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekdayChartData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: unknown) => [`${val}%`, 'Consistency']}
                  contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Bar dataKey="rate" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Yearly Contribution Heatmap */}
      <ContributionHeatmap
        metricsByDate={metricsByDate}
        todayStr={todayStr}
        onSelectDate={handleHeatmapSelect}
      />
    </div>
  );
}
