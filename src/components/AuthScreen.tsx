import React, { useState } from 'react';
import { ArrowRight, Check, Mail, ShieldCheck } from 'lucide-react';
import { useDiscipline } from '../context/DisciplineContext';
import { STARTER_TEMPLATES } from '../data/starterTemplates';
import { BrandLogo } from './BrandLogo';
import type { AccountType } from '../types/discipline';

const FOCUS_GOALS_OPTIONS = [
  'Morning Discipline',
  'Deep Focus Work',
  'Physical Fitness',
  'Academic Study',
  'Evening Wind-Down',
  'Consistent Sleep',
];

const ACCOUNT_TIERS: { id: AccountType; label: string; desc: string }[] = [
  { id: 'personal', label: 'Personal', desc: 'Individual daily routines & habit analytics' },
  { id: 'creator', label: 'Creator', desc: 'Structured daily protocols & content cadence' },
  { id: 'coach', label: 'Coach', desc: 'Architecture ready for client templates & oversight' },
  { id: 'business', label: 'Business', desc: 'Workspace-ready for future team accountability' },
];

export function AuthScreen() {
  const {
    user,
    profile,
    authError,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    enterSandboxMode,
    logout,
    completeOnboarding,
  } = useDiscipline();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verificationSentMsg, setVerificationSentMsg] = useState(false);

  // Onboarding state
  const [obName, setObName] = useState(user?.displayName || profile?.displayName || '');
  const [obTier, setObTier] = useState<AccountType>('personal');
  const [obGoals, setObGoals] = useState<string[]>(['Morning Discipline', 'Deep Focus Work']);
  const [obAdaptive, setObAdaptive] = useState(true);
  const [obTemplateId, setObTemplateId] = useState<string>('');
  const [obSaving, setObSaving] = useState(false);

  // Case 1: Signed in via email/password but email not verified yet
  if (user && !user.emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-5">
          <div className="flex items-center gap-3 text-blue-600 dark:text-blue-400">
            <Mail className="w-6 h-6" />
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Verify your email
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            A verification link was sent to <span className="font-medium text-slate-900 dark:text-slate-100">{user.email}</span>.
            Please verify your email to unlock your isolated DisciplineOS workspace, then refresh this page.
          </p>
          {verificationSentMsg && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">
              Verification email re-sent. Check your inbox or spam folder.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={async () => {
                await resendVerificationEmail();
                setVerificationSentMsg(true);
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              I Have Verified
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Verified user needing first-time onboarding
  if (user && profile && !profile.onboardingCompleted) {
    const toggleGoal = (goal: string) => {
      setObGoals((prev) =>
        prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
      );
    };

    const handleOnboardingSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!obName.trim()) return;
      setObSaving(true);
      try {
        await completeOnboarding({
          displayName: obName.trim(),
          accountType: obTier,
          focusGoals: obGoals,
          adaptiveEngineEnabled: obAdaptive,
          starterTemplateId: obTemplateId || undefined,
        });
      } finally {
        setObSaving(false);
      }
    };

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <form
          onSubmit={handleOnboardingSubmit}
          className="max-w-2xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-6"
        >
          <div className="space-y-1">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              DisciplineOS Setup
            </p>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Configure your daily operating system
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Your routines, completions, and history are stored privately in your isolated PostgreSQL workspace.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="ob-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Display Name
            </label>
            <input
              id="ob-name"
              type="text"
              required
              maxLength={100}
              value={obName}
              onChange={(e) => setObName(e.target.value)}
              placeholder="Your name"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Account Workspace Type
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ACCOUNT_TIERS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setObTier(tier.id)}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    obTier === tier.id
                      ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tier.label}
                    </span>
                    {obTier === tier.id && <Check className="w-4 h-4 text-blue-600" />}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{tier.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Primary Focus Areas
            </span>
            <div className="flex flex-wrap gap-2">
              {FOCUS_GOALS_OPTIONS.map((goal) => {
                const selected = obGoals.includes(goal);
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => toggleGoal(goal)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    {goal}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="ob-tpl" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Optional: Start with a routine template (or leave blank)
            </label>
            <select
              id="ob-tpl"
              value={obTemplateId}
              onChange={(e) => setObTemplateId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Start fresh with an empty dashboard</option>
              {STARTER_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.title} ({tpl.activities.length} activities)
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={obAdaptive}
              onChange={(e) => setObAdaptive(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <div className="text-sm">
              <span className="font-medium text-slate-900 dark:text-slate-100 block">
                Enable Adaptive Discipline Engine
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Analyzes completion trends and suggests recovery plans for missed activities.
              </span>
            </div>
          </label>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={logout}
              className="text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Sign out
            </button>
            <button
              type="submit"
              disabled={obSaving || !obName.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {obSaving ? 'Saving...' : 'Enter DisciplineOS'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Case 3: Unauthenticated Sign-In / Registration screen
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
      } else {
        await registerWithEmail(name.trim() || 'Discipline User', email.trim(), password);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center items-center p-6">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <div className="flex flex-col justify-between p-8 rounded-2xl bg-slate-900 text-white border border-slate-800">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <BrandLogo size={34} />
              <span className="font-display font-semibold text-base tracking-tight">
                DisciplineOS
              </span>
            </div>
            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-balance leading-tight">
                Structured daily execution, verified by real completion math.
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Schedule recurring routines, track daily/weekly/monthly contribution rings, review 365-day heatmaps, and adapt when days go off-plan.
              </p>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-800 space-y-2 text-xs text-slate-400">
            <div className="flex items-center gap-2 text-slate-200">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Private PostgreSQL isolation per authenticated account</span>
            </div>
            <p>
              Historical activity logs stay immutable even when you refine future recurring schedules.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col justify-center space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {mode === 'login' ? 'Sign in to DisciplineOS' : 'Create your account'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sync routines, streaks, journal entries, and analytics across devices.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
            >
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="px-3 text-xs text-slate-400">or with email</span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label htmlFor="auth-pass" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Password
              </label>
              <input
                id="auth-pass"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
              className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
            >
              {mode === 'login' ? 'Need an account? Register' : 'Already registered? Sign in'}
            </button>
            <button
              type="button"
              onClick={enterSandboxMode}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline"
            >
              Preview Interactive Sandbox
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
