import React, { useState } from 'react';
import {
  BookmarkPlus,
  Copy,
  Edit3,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { useDiscipline } from '../context/DisciplineContext';
import { STARTER_TEMPLATES } from '../data/starterTemplates';
import type { Routine, RoutineTemplate } from '../types/discipline';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface RoutinesViewProps {
  onCreateRoutine: () => void;
  onEditRoutine: (routine: Routine) => void;
}

export function RoutinesView({ onCreateRoutine, onEditRoutine }: RoutinesViewProps) {
  const {
    routines,
    templates,
    todayStr,
    duplicateRoutine,
    setRoutineActive,
    removeRoutine,
    upsertTemplate,
    removeTemplate,
    applyTemplateToWeekdays,
    copyDayToWeekdays,
  } = useDiscipline();

  const [subTab, setSubTab] = useState<'routines' | 'templates'>('routines');
  const [applyModalTemplate, setApplyModalTemplate] = useState<RoutineTemplate | null>(null);
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  // Copy existing day's routine modal
  const [copyDayOpen, setCopyDayOpen] = useState(false);
  const [copySourceDate, setCopySourceDate] = useState(todayStr);
  const [copyTitle, setCopyTitle] = useState('');
  const [copyDays, setCopyDays] = useState<number[]>([1, 2, 3, 4, 5]);

  const handleSaveRoutineAsTemplate = async (routine: Routine) => {
    const suffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
        : `${Date.now()}`;
    const tpl: RoutineTemplate = {
      id: `tpl_${suffix}`,
      userId: routine.userId,
      title: routine.title,
      description: routine.description || '',
      category: routine.category,
      activities: routine.activities,
    };
    await upsertTemplate(tpl, true);
    setSubTab('templates');
  };

  const handleApplyTemplateConfirm = async () => {
    if (!applyModalTemplate || selectedDays.length === 0) return;
    const hasConflict = routines.some(
      (r) => r.active && r.weekdays.some((d) => selectedDays.includes(d))
    );
    if (hasConflict && !confirmOverwrite) {
      setConfirmOverwrite(true);
      return;
    }
    await applyTemplateToWeekdays(applyModalTemplate, selectedDays);
    setApplyModalTemplate(null);
    setConfirmOverwrite(false);
    setSubTab('routines');
  };

  const handleCopyDaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (copyDays.length === 0) return;
    await copyDayToWeekdays(copySourceDate, copyDays, copyTitle);
    setCopyDayOpen(false);
    setCopyTitle('');
    setSubTab('routines');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Routines &amp; Templates
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Build recurring weekday schedules or apply reusable routine blueprints.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCopyDayOpen(true)}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Copy Existing Day
          </button>
          <button
            type="button"
            onClick={onCreateRoutine}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Create Routine
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('routines')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            subTab === 'routines'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          My Routines ({routines.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('templates')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            subTab === 'templates'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Templates ({STARTER_TEMPLATES.length + templates.length})
        </button>
      </div>

      {subTab === 'routines' ? (
        routines.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              No routines created yet
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Create a custom routine or switch to the Templates tab to apply a starter schedule.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onCreateRoutine}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
              >
                Create Routine
              </button>
              <button
                type="button"
                onClick={() => setSubTab('templates')}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium"
              >
                Browse Templates
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {routines.map((routine) => {
              const weekdayLabel = routine.weekdays
                .slice()
                .sort((a, b) => a - b)
                .map((d) => WEEKDAY_NAMES[d])
                .join(' · ');
              const totalMins = routine.activities.reduce(
                (sum, a) => sum + (a.durationMinutes || 0),
                0
              );

              return (
                <div
                  key={routine.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {routine.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {routine.category} · {routine.activities.length} activities ·{' '}
                          <span className="font-mono-tabular">{totalMins}m total</span> ·{' '}
                          <span className={routine.active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}>
                            {routine.active ? 'Active' : 'Paused'}
                          </span>
                        </p>
                      </div>
                    </div>
                    {routine.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {routine.description}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      Days: {weekdayLabel || 'None'}
                    </p>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      {routine.activities
                        .slice()
                        .sort((a, b) => a.startTime.localeCompare(b.startTime))
                        .slice(0, 4)
                        .map((act) => (
                          <div key={act.id} className="flex items-center justify-between text-xs">
                            <span className="text-slate-700 dark:text-slate-200 truncate">
                              {act.title}
                            </span>
                            <span className="font-mono-tabular text-slate-400 shrink-0 ml-2">
                              {act.startTime}–{act.endTime}
                            </span>
                          </div>
                        ))}
                      {routine.activities.length > 4 && (
                        <p className="text-[11px] text-slate-400">
                          +{routine.activities.length - 4} more activities
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onEditRoutine(routine)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateRoutine(routine)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoutineActive(routine.id, !routine.active)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {routine.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {routine.active ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveRoutineAsTemplate(routine)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      Save Template
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRoutine(routine.id)}
                      aria-label={`Delete routine ${routine.title}`}
                      className="ml-auto inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-6">
          {templates.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Your Custom Templates
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-1.5">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {tpl.title}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {tpl.category} · {tpl.activities.length} activities
                      </p>
                      {tpl.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">{tpl.description}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setApplyModalTemplate(tpl);
                          setConfirmOverwrite(false);
                        }}
                        className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                      >
                        Apply Template
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTemplate(tpl.id)}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Starter Routine Templates
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {STARTER_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tpl.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {tpl.category} · {tpl.activities.length} activities
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {tpl.description}
                    </p>
                    <ul className="pt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      {tpl.activities.map((a) => (
                        <li key={a.id} className="flex justify-between gap-2">
                          <span className="truncate">{a.title}</span>
                          <span className="font-mono-tabular shrink-0">{a.startTime}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setApplyModalTemplate({ ...tpl, userId: '' });
                      setConfirmOverwrite(false);
                    }}
                    className="w-full py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity"
                  >
                    Apply to Weekdays
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Apply Template Modal */}
      {applyModalTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Apply &ldquo;{applyModalTemplate.title}&rdquo;
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose which weekdays this routine should repeat on.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const active = selectedDays.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setConfirmOverwrite(false);
                      setSelectedDays((prev) =>
                        prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                      );
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {WEEKDAY_NAMES[d]}
                  </button>
                );
              })}
            </div>

            {confirmOverwrite && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                You already have active routines on one or more selected weekdays. DisciplineOS will add this alongside them without deleting existing routines. Click Confirm Apply to proceed.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApplyModalTemplate(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedDays.length === 0}
                onClick={handleApplyTemplateConfirm}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {confirmOverwrite ? 'Confirm Apply' : 'Apply Template'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Copy Existing Day Modal */}
      {copyDayOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleCopyDaySubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Copy Existing Day&apos;s Routine
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Source Date
              </label>
              <input
                type="date"
                value={copySourceDate}
                onChange={(e) => setCopySourceDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                New Routine Title
              </label>
              <input
                type="text"
                required
                value={copyTitle}
                onChange={(e) => setCopyTitle(e.target.value)}
                placeholder="e.g., High-Output Weekday Schedule"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Assign to Weekdays
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                  const active = copyDays.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() =>
                        setCopyDays((prev) =>
                          prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                        )
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {WEEKDAY_NAMES[d]}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCopyDayOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
              >
                Create Routine from Day
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
