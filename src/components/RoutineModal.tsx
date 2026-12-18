import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  type ActivityPriority,
  type Routine,
  type RoutineActivity,
} from '../types/discipline';
import { computeDurationMinutes } from '../utils/disciplineEngine';

const WEEKDAYS = [
  { idx: 1, short: 'Mon' },
  { idx: 2, short: 'Tue' },
  { idx: 3, short: 'Wed' },
  { idx: 4, short: 'Thu' },
  { idx: 5, short: 'Fri' },
  { idx: 6, short: 'Sat' },
  { idx: 0, short: 'Sun' },
];

const CATEGORIES = ['Morning', 'Work', 'Study', 'Fitness', 'Health', 'Planning', 'Mindfulness', 'Evening', 'Personal'];

interface RoutineModalProps {
  initialRoutine?: Routine | null;
  onClose: () => void;
  onSave: (routine: Routine, isNew: boolean, alsoSaveAsTemplate: boolean) => Promise<void>;
}

function makeUniqueId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return `${prefix}_${rand}`;
}

function makeBlankActivity(order: number): RoutineActivity {
  return {
    id: makeUniqueId(`act_${order}`),
    title: '',
    category: 'Work',
    startTime: '08:00',
    endTime: '08:30',
    durationMinutes: 30,
    reminderMinutesBefore: 5,
    priority: 'medium',
    notes: '',
    order,
  };
}

export function RoutineModal({ initialRoutine, onClose, onSave }: RoutineModalProps) {
  const isNew = !initialRoutine;
  const [title, setTitle] = useState(initialRoutine?.title || '');
  const [description, setDescription] = useState(initialRoutine?.description || '');
  const [category, setCategory] = useState(initialRoutine?.category || 'Morning');
  const [weekdays, setWeekdays] = useState<number[]>(
    initialRoutine?.weekdays || [1, 2, 3, 4, 5]
  );
  const [active, setActive] = useState(initialRoutine?.active ?? true);
  const [activities, setActivities] = useState<RoutineActivity[]>(
    initialRoutine?.activities?.length ? initialRoutine.activities : [makeBlankActivity(0)]
  );
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleWeekday = (idx: number) => {
    setWeekdays((prev) =>
      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx]
    );
  };

  const updateActivity = (index: number, patch: Partial<RoutineActivity>) => {
    setActivities((prev) =>
      prev.map((a, i) => {
        if (i !== index) return a;
        const next = { ...a, ...patch };
        if (patch.startTime !== undefined || patch.endTime !== undefined) {
          next.durationMinutes = computeDurationMinutes(next.startTime, next.endTime);
        }
        return next;
      })
    );
  };

  const moveActivity = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= activities.length) return;
    const copy = [...activities];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setActivities(copy.map((a, idx) => ({ ...a, order: idx })));
  };

  const removeActivity = (index: number) => {
    if (activities.length <= 1) return;
    setActivities((prev) => prev.filter((_, i) => i !== index).map((a, idx) => ({ ...a, order: idx })));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Routine title is required.');
      return;
    }
    if (weekdays.length === 0) {
      setError('Select at least one weekday.');
      return;
    }
    if (activities.some((a) => !a.title.trim())) {
      setError('Every activity must have a title.');
      return;
    }

    const routine: Routine = {
      id: initialRoutine?.id || makeUniqueId('routine'),
      userId: initialRoutine?.userId || '',
      title: title.trim(),
      description: description.trim(),
      category,
      weekdays,
      active,
      activities: activities.map((a, idx) => ({
        ...a,
        title: a.title.trim(),
        durationMinutes: computeDurationMinutes(a.startTime, a.endTime),
        order: idx,
      })),
    };

    setSaving(true);
    try {
      await onSave(routine, isNew, saveAsTemplate);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save routine.');
    } finally {
      setSaving(false);
    }
  };

  // Detect overlap just to inform (never silently delete or block overlapping schedules!)
  const hasOverlaps = activities.some((a, i) =>
    activities.some(
      (b, j) =>
        i < j && a.startTime < b.endTime && b.startTime < a.endTime
    )
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="routine-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="routine-modal-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isNew ? 'Create Routine' : 'Edit Routine'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close routine modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="routine-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Routine Title
              </label>
              <input
                id="routine-title"
                type="text"
                required
                maxLength={FIELD_LIMITS.ROUTINE_TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Morning Deep Work Protocol"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="routine-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                id="routine-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="routine-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description (Optional)
            </label>
            <input
              id="routine-desc"
              type="text"
              maxLength={FIELD_LIMITS.ROUTINE_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Purpose or outcome of this routine"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Recurring Weekdays
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((wd) => {
                  const selected = weekdays.includes(wd.idx);
                  return (
                    <button
                      key={wd.idx}
                      type="button"
                      onClick={() => toggleWeekday(wd.idx)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      {wd.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Recurring schedule active
            </label>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Scheduled Activities ({activities.length}/{FIELD_LIMITS.MAX_ACTIVITIES_PER_ROUTINE})
              </span>
              {activities.length < FIELD_LIMITS.MAX_ACTIVITIES_PER_ROUTINE && (
                <button
                  type="button"
                  onClick={() => setActivities((prev) => [...prev, makeBlankActivity(prev.length)])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Activity
                </button>
              )}
            </div>

            {hasOverlaps && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Note: Two or more activities overlap in time. DisciplineOS preserves overlapping blocks without modifying them.
              </p>
            )}

            <div className="space-y-3">
              {activities.map((act, idx) => (
                <div
                  key={act.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-tabular text-slate-500">
                      Step {idx + 1} · {act.durationMinutes} min
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveActivity(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move activity ${idx + 1} up`}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveActivity(idx, 1)}
                        disabled={idx === activities.length - 1}
                        aria-label={`Move activity ${idx + 1} down`}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeActivity(idx)}
                        disabled={activities.length <= 1}
                        aria-label={`Remove activity ${idx + 1}`}
                        className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] text-slate-500 mb-1">Activity Title</label>
                      <input
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.ACTIVITY_TITLE_MAX}
                        value={act.title}
                        onChange={(e) => updateActivity(idx, { title: e.target.value })}
                        placeholder="e.g., Deep Work Sprint"
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Start</label>
                      <input
                        type="time"
                        required
                        value={act.startTime}
                        onChange={(e) => updateActivity(idx, { startTime: e.target.value })}
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">End</label>
                      <input
                        type="time"
                        required
                        value={act.endTime}
                        onChange={(e) => updateActivity(idx, { endTime: e.target.value })}
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Priority</label>
                      <select
                        value={act.priority}
                        onChange={(e) =>
                          updateActivity(idx, { priority: e.target.value as ActivityPriority })
                        }
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Category</label>
                      <select
                        value={act.category}
                        onChange={(e) => updateActivity(idx, { category: e.target.value })}
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Reminder (min before)</label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={act.reminderMinutesBefore}
                        onChange={(e) =>
                          updateActivity(idx, { reminderMinutesBefore: Number(e.target.value) || 0 })
                        }
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">Notes (Optional)</label>
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.NOTES_MAX}
                        value={act.notes || ''}
                        onChange={(e) => updateActivity(idx, { notes: e.target.value })}
                        placeholder="Execution cues or checklist"
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={saveAsTemplate}
                onChange={(e) => setSaveAsTemplate(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Also save a copy to Routine Templates
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : isNew ? 'Save Routine' : 'Update Routine'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
