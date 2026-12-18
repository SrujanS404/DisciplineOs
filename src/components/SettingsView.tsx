import React, { useState } from 'react';
import { Bell, Check, Moon, Sun, Trash2 } from 'lucide-react';
import { useDiscipline } from '../context/DisciplineContext';
import type { AccountType } from '../types/discipline';

export function SettingsView() {
  const {
    profile,
    isSandbox,
    theme,
    toggleTheme,
    notificationSettings,
    updateNotificationPrefs,
    updateAccountProfile,
    deleteAccount,
  } = useDiscipline();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [accountType, setAccountType] = useState<AccountType>(profile?.accountType || 'personal');
  const [profileSaved, setProfileSaved] = useState(false);

  const [prefs, setPrefs] = useState(notificationSettings);
  const [notifSaved, setNotifSaved] = useState(false);
  const [permStatus, setPermStatus] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermStatus('unsupported');
      return;
    }
    const res = await Notification.requestPermission();
    setPermStatus(res);
    if (res === 'granted') {
      const next = { ...prefs, browserNotificationsEnabled: true };
      setPrefs(next);
      await updateNotificationPrefs(next);
      new Notification('DisciplineOS Notifications Active', {
        body: 'You will receive activity and daily review reminders while DisciplineOS is open.',
      });
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateNotificationPrefs(prefs);
    setNotifSaved(true);
    window.setTimeout(() => setNotifSaved(false), 3000);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    await updateAccountProfile({
      displayName: displayName.trim(),
      accountType,
    });
    setProfileSaved(true);
    window.setTimeout(() => setProfileSaved(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Settings &amp; Reminders
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage notification preferences, workspace profile, appearance, and account controls.
        </p>
      </div>

      {/* Appearance & Account Profile */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveProfile}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Account Profile &amp; Workspace Tier
          </h2>
          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Display Name
            </label>
            <input
              id="set-name"
              type="text"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-tier" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Account Role Architecture
            </label>
            <select
              id="set-tier"
              value={accountType}
              onChange={(e) => setAccountType(e.target.value as AccountType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="personal">Personal</option>
              <option value="creator">Creator</option>
              <option value="coach">Coach</option>
              <option value="business">Business</option>
            </select>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400">
            Email: {profile?.email || 'Not set'} · Timezone: {profile?.timezone || 'UTC'}
          </div>

          <div className="flex items-center justify-between pt-1">
            {profileSaved ? (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" /> Saved
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
            >
              Save Profile
            </button>
          </div>
        </form>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Appearance &amp; Browser Notifications
            </h2>
            <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100">Theme Mode</p>
                <p className="text-[11px] text-slate-500">Current: {theme === 'dark' ? 'Dark' : 'Light'}</p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                Switch to {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    Browser Notification Permission
                  </p>
                  <p className="text-[11px] text-slate-500 capitalize">Status: {permStatus}</p>
                </div>
                <button
                  type="button"
                  onClick={handleRequestBrowserPermission}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium"
                >
                  <Bell className="w-3.5 h-3.5" />
                  {permStatus === 'granted' ? 'Test Alert' : 'Enable Alerts'}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                In-browser notifications fire while DisciplineOS is open. Background push notifications when closed require Firebase Cloud Messaging (FCM) VAPID keys and a registered service worker.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Notification Preferences Form */}
      <form
        onSubmit={handleSavePrefs}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Reminder Schedule Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Activity Start Reminders
            </span>
            <input
              type="checkbox"
              checked={prefs.activityReminders}
              onChange={(e) => setPrefs({ ...prefs, activityReminders: e.target.checked })}
              className="h-4 w-4 rounded text-blue-600"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Upcoming Activity Reminders
            </span>
            <input
              type="checkbox"
              checked={prefs.upcomingReminders}
              onChange={(e) => setPrefs({ ...prefs, upcomingReminders: e.target.checked })}
              className="h-4 w-4 rounded text-blue-600"
            />
          </label>

          <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.dailyRoutineReminder}
                onChange={(e) => setPrefs({ ...prefs, dailyRoutineReminder: e.target.checked })}
                className="h-4 w-4 rounded text-blue-600"
              />
              Daily Routine Briefing
            </label>
            <input
              type="time"
              value={prefs.dailyReminderTime || '07:00'}
              onChange={(e) => setPrefs({ ...prefs, dailyReminderTime: e.target.value })}
              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.eodReviewReminder}
                onChange={(e) => setPrefs({ ...prefs, eodReviewReminder: e.target.checked })}
                className="h-4 w-4 rounded text-blue-600"
              />
              End-of-Day Review
            </label>
            <input
              type="time"
              value={prefs.eodReviewTime || '21:00'}
              onChange={(e) => setPrefs({ ...prefs, eodReviewTime: e.target.value })}
              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
            />
          </div>

          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Weekly Review Reminder
            </span>
            <input
              type="checkbox"
              checked={prefs.weeklyReviewReminder}
              onChange={(e) => setPrefs({ ...prefs, weeklyReviewReminder: e.target.checked })}
              className="h-4 w-4 rounded text-blue-600"
            />
          </label>
        </div>

        <div className="flex items-center justify-between pt-1">
          {notifSaved ? (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" /> Preferences saved
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
          >
            Save Notification Preferences
          </button>
        </div>
      </form>

      {/* Danger Zone: Account Deletion */}
      {!isSandbox && (
        <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-red-600 dark:text-red-400">
            Delete Account &amp; Data
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Permanently deletes your DisciplineOS profile, routines, historical activity logs, journal entries, and Firebase Authentication account.
          </p>

          {!confirmDeleteOpen ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 dark:border-red-800 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete My Account
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={deleteAccount}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
              >
                Confirm Permanent Deletion
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-3 py-2 text-xs text-slate-500"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
