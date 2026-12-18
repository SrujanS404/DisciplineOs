import React, { lazy, Suspense, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  FileSpreadsheet,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { DisciplineProvider, useDiscipline, type NavTab } from './context/DisciplineContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { BrandLogo } from './components/BrandLogo';
import type { Routine } from './types/discipline';

const RoutinesView = lazy(() =>
  import('./components/RoutinesView').then((m) => ({ default: m.RoutinesView }))
);
const AnalyticsView = lazy(() =>
  import('./components/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const HistoryView = lazy(() =>
  import('./components/HistoryView').then((m) => ({ default: m.HistoryView }))
);
const AdaptiveEngineView = lazy(() =>
  import('./components/AdaptiveEngineView').then((m) => ({ default: m.AdaptiveEngineView }))
);
const JournalView = lazy(() =>
  import('./components/JournalView').then((m) => ({ default: m.JournalView }))
);
const AchievementsView = lazy(() =>
  import('./components/AchievementsView').then((m) => ({ default: m.AchievementsView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const RoutineModal = lazy(() =>
  import('./components/RoutineModal').then((m) => ({ default: m.RoutineModal }))
);
const GoogleSheetsView = lazy(() =>
  import('./components/GoogleSheetsView').then((m) => ({ default: m.GoogleSheetsView }))
);

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'routines', label: 'Routines', icon: ListChecks },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'history', label: 'History', icon: CalendarDays },
  { id: 'adaptive', label: 'Adaptive Engine', icon: Sparkles },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'sheets', label: 'Google Sheets', icon: FileSpreadsheet },
  { id: 'achievements', label: 'Achievements', icon: Award },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function DisciplineShell() {
  const {
    authReady,
    user,
    isSandbox,
    profile,
    loadingData,
    actionError,
    clearErrors,
    activeTab,
    setActiveTab,
    theme,
    toggleTheme,
    logout,
    upsertRoutine,
    upsertTemplate,
    streaks,
  } = useDiscipline();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);

  if (!authReady || loadingData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="space-y-3 text-center">
          <BrandLogo size={38} className="mx-auto" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading DisciplineOS...</p>
        </div>
      </div>
    );
  }

  const isAuthenticated = Boolean(user && user.emailVerified && profile?.onboardingCompleted);
  if (!isSandbox && !isAuthenticated) {
    return <AuthScreen />;
  }

  const handleSaveRoutine = async (
    routine: Routine,
    isNew: boolean,
    alsoSaveAsTemplate: boolean
  ) => {
    await upsertRoutine(routine, isNew);
    if (alsoSaveAsTemplate) {
      const suffix =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
          : `${Date.now()}`;
      await upsertTemplate(
        {
          id: `tpl_${suffix}`,
          userId: routine.userId,
          title: routine.title,
          description: routine.description || '',
          category: routine.category,
          activities: routine.activities,
        },
        true
      );
    }
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="h-14 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <BrandLogo size={28} />
          <span className="font-display font-semibold text-base tracking-tight whitespace-nowrap">
            DisciplineOS
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600 dark:text-blue-400' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {profile?.displayName || 'User'}
              </p>
              <p className="text-[11px] text-slate-500 capitalize font-mono-tabular">
                {profile?.accountType || 'personal'} · {streaks.currentStreak}d streak
              </p>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <LogOut className="w-3.5 h-3.5" />
            {isSandbox ? 'Exit Sandbox & Sign In' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-full bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <BrandLogo size={26} />
                <span className="font-display font-semibold text-base">DisciplineOS</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-md text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                {isSandbox ? 'Exit Sandbox & Sign In' : 'Sign Out'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">DisciplineOS</span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {currentNav?.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingRoutine(null);
              setRoutineModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Routine
          </button>
        </header>

        {isSandbox && (
          <div className="bg-blue-50 dark:bg-blue-950/40 border-b border-blue-200 dark:border-blue-900 px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-800 dark:text-blue-200">
            <span>
              Interactive Sandbox Mode · Changes stay in browser memory. Sign in with Google to persist across devices in Cloud SQL.
            </span>
            <button
              type="button"
              onClick={logout}
              className="font-semibold underline hover:no-underline whitespace-nowrap"
            >
              Sign in with Google
            </button>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300"
          >
            <span>{actionError}</span>
            <button type="button" onClick={clearErrors} className="underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Suspense
            fallback={
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading view...
              </div>
            }
          >
            {activeTab === 'dashboard' && (
              <DashboardView
                onOpenCreateRoutine={() => {
                  setEditingRoutine(null);
                  setRoutineModalOpen(true);
                }}
              />
            )}
            {activeTab === 'routines' && (
              <RoutinesView
                onCreateRoutine={() => {
                  setEditingRoutine(null);
                  setRoutineModalOpen(true);
                }}
                onEditRoutine={(routine) => {
                  setEditingRoutine(routine);
                  setRoutineModalOpen(true);
                }}
              />
            )}
            {activeTab === 'analytics' && <AnalyticsView />}
            {activeTab === 'history' && <HistoryView />}
            {activeTab === 'adaptive' && <AdaptiveEngineView />}
            {activeTab === 'journal' && <JournalView />}
            {activeTab === 'sheets' && <GoogleSheetsView />}
            {activeTab === 'achievements' && <AchievementsView />}
            {activeTab === 'settings' && <SettingsView />}
          </Suspense>
        </main>
      </div>

      {routineModalOpen && (
        <Suspense fallback={null}>
          <RoutineModal
            initialRoutine={editingRoutine}
            onClose={() => {
              setRoutineModalOpen(false);
              setEditingRoutine(null);
            }}
            onSave={handleSaveRoutine}
          />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DisciplineProvider>
        <DisciplineShell />
      </DisciplineProvider>
    </ErrorBoundary>
  );
}
