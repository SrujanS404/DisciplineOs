import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check } from 'lucide-react';
import { useDiscipline } from '../context/DisciplineContext';
import { FIELD_LIMITS } from '../types/discipline';

export function JournalView() {
  const { todayStr, journalEntries, saveJournal } = useDiscipline();
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const existingForDate = useMemo(
    () => journalEntries.find((j) => j.date === selectedDate),
    [journalEntries, selectedDate]
  );

  const [wentWell, setWentWell] = useState('');
  const [missedWhat, setMissedWhat] = useState('');
  const [missedWhy, setMissedWhy] = useState('');
  const [improveTomorrow, setImproveTomorrow] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setWentWell(existingForDate?.wentWell || '');
    setMissedWhat(existingForDate?.missedWhat || '');
    setMissedWhy(existingForDate?.missedWhy || '');
    setImproveTomorrow(existingForDate?.improveTomorrow || '');
    setSavedNotice(false);
  }, [existingForDate, selectedDate]);

  const sortedHistory = useMemo(
    () => [...journalEntries].sort((a, b) => b.date.localeCompare(a.date)),
    [journalEntries]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveJournal({
        id: selectedDate,
        date: selectedDate,
        wentWell: wentWell.trim(),
        missedWhat: missedWhat.trim(),
        missedWhy: missedWhy.trim(),
        improveTomorrow: improveTomorrow.trim(),
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Daily Discipline Journal
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Structured daily reflection to close loops and feed actionable insights.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="journal-date" className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Entry Date
          </label>
          <input
            id="journal-date"
            type="date"
            max={todayStr}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div>
            <label htmlFor="j-well" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              1. What went well?
            </label>
            <textarea
              id="j-well"
              rows={3}
              maxLength={FIELD_LIMITS.JOURNAL_FIELD_MAX}
              value={wentWell}
              onChange={(e) => setWentWell(e.target.value)}
              placeholder="Wins, protected focus blocks, strong habits..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="j-missed" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              2. What did I miss?
            </label>
            <textarea
              id="j-missed"
              rows={2}
              maxLength={FIELD_LIMITS.JOURNAL_FIELD_MAX}
              value={missedWhat}
              onChange={(e) => setMissedWhat(e.target.value)}
              placeholder="List skipped or missed commitments honestly..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="j-why" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              3. Why did I miss it?
            </label>
            <textarea
              id="j-why"
              rows={2}
              maxLength={FIELD_LIMITS.JOURNAL_FIELD_MAX}
              value={missedWhy}
              onChange={(e) => setMissedWhy(e.target.value)}
              placeholder="Root cause (overloaded morning, distraction, low energy)..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="j-improve" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              4. What can I improve tomorrow?
            </label>
            <textarea
              id="j-improve"
              rows={2}
              maxLength={FIELD_LIMITS.JOURNAL_FIELD_MAX}
              value={improveTomorrow}
              onChange={(e) => setImproveTomorrow(e.target.value)}
              placeholder="One concrete adjustment for tomorrow..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                <Check className="w-4 h-4" />
                Journal saved for {selectedDate}
              </span>
            ) : (
              <span className="text-xs text-slate-400">Saved per date in your private journal</span>
            )}

            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : existingForDate ? 'Update Journal Entry' : 'Save Journal Entry'}
            </button>
          </div>
        </form>

        {/* Historical Entries */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Historical Entries ({sortedHistory.length})
            </h2>
          </div>

          {sortedHistory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your past daily reflections will appear here.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
              {sortedHistory.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedDate(entry.date)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    entry.date === selectedDate
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <p className="text-xs font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
                    {entry.date}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-1">
                    {entry.wentWell || entry.improveTomorrow || 'Logged entry'}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
