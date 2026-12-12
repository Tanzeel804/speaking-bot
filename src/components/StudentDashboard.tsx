import { useEffect, useState } from 'react';
import { ArrowRight, Mic, BookOpen, CheckCircle2, AlertCircle } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { NavSection, SpeakingSession, SubscriptionInfo, UserProfile } from '../types/app.ts';
import { BandProgressionChart } from './Charts.tsx';

interface DashboardData {
  stats: {
    currentEstimatedBand: number | null;
    averageBand: number | null;
    totalTestsCompleted: number;
    freeTestsUsed: number;
    freeTestsRemaining: number;
    dailyGoalMinutes: number;
    todayPracticeMinutes: number;
    vocabSavedCount: number;
    vocabMasteredCount: number;
    vocabWeakCount: number;
    grammarAccuracyPct: number;
    vocabAccuracyPct: number;
  };
  subscription: SubscriptionInfo;
  recentSessions: SpeakingSession[];
  bandSeries: Array<{
    index: number;
    date: string;
    overall: number;
    fluency: number;
    lexical: number;
    grammar: number;
    pronunciation: number;
  }>;
  strengths: string[];
  weaknesses: string[];
}

interface StudentDashboardProps {
  user: UserProfile;
  onNavigate: (section: NavSection, sessionId?: number) => void;
}

export function StudentDashboard({ user, onNavigate }: StudentDashboardProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    authFetch('/api/dashboard')
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || body.error || 'Failed to load dashboard');
        }
        return res.json();
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-6 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-100">
            Dashboard Unavailable
          </h3>
          <p className="text-xs text-rose-700 dark:text-rose-300 mt-1">{error}</p>
        </div>
      </div>
    );
  }

  const { stats, subscription, recentSessions, bandSeries, strengths, weaknesses } = data;
  const goalPct = Math.min(
    100,
    Math.round((stats.todayPracticeMinutes / Math.max(1, stats.dailyGoalMinutes)) * 100),
  );

  return (
    <div className="space-y-8">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            Candidate {user.ieltsId} · Target Band {user.targetBand.toFixed(1)} ·{' '}
            {subscription.isPremium
              ? subscription.plan === 'premium_quarterly'
                ? 'Premium Three-Month Active'
                : 'Premium Monthly Active'
              : 'Free Plan'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            Welcome back, {user.fullName || 'Candidate'}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 px-5 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>Start Speaking Test</span>
          </button>
        </div>
      </div>

      {/* 4-column KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Estimated IELTS Band
          </p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white mt-2">
            {stats.currentEstimatedBand !== null ? stats.currentEstimatedBand.toFixed(1) : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {stats.averageBand !== null
              ? `Session average ${stats.averageBand.toFixed(1)} (AI estimate)`
              : 'Complete a mock test to estimate'}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tests Completed
          </p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white mt-2">
            {stats.totalTestsCompleted}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Full mocks & individual part drills
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {subscription.isPremium ? 'Subscription Status' : 'Remaining Free Tests'}
          </p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white mt-2">
            {subscription.isPremium ? 'Unlimited' : `${stats.freeTestsRemaining} / 10`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {subscription.isPremium && subscription.expiresAt
              ? `Renews/Expires ${new Date(subscription.expiresAt).toLocaleDateString()}`
              : stats.freeTestsRemaining === 0
                ? 'Lifetime free limit reached'
                : 'Lifetime free test allowance'}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Daily Practice Goal
          </p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white mt-2">
            {stats.todayPracticeMinutes} / {stats.dailyGoalMinutes}m
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-indigo-700 dark:bg-indigo-500"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Analytics + Strengths/Weaknesses Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Band Score Progression
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Diagnostic band estimates across completed speaking sessions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              View all history
            </button>
          </div>
          <BandProgressionChart data={bandSeries} />
        </div>

        <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Strengths & Priority Areas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Derived from your most recent examiner diagnostic
            </p>

            {strengths.length === 0 && weaknesses.length === 0 ? (
              <div className="mt-6 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Complete a speaking session to generate personalized criterion strengths and targeted improvement priorities.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {strengths.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1.5">
                      Observed Strengths
                    </p>
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {strengths.slice(0, 3).map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {weaknesses.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-400 mb-1.5">
                      Focus Areas
                    </p>
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {weaknesses.slice(0, 3).map((w, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Vocabulary Quiz</p>
              <p className="font-mono-tabular text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                {stats.vocabAccuracyPct}% · {stats.vocabMasteredCount} mastered
              </p>
              <button
                type="button"
                onClick={() => onNavigate('vocabulary')}
                className="text-xs text-indigo-700 dark:text-indigo-400 hover:underline mt-1 cursor-pointer"
              >
                Open Vocabulary
              </button>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Grammar Accuracy</p>
              <p className="font-mono-tabular text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                {stats.grammarAccuracyPct}%
              </p>
              <button
                type="button"
                onClick={() => onNavigate('grammar')}
                className="text-xs text-indigo-700 dark:text-indigo-400 hover:underline mt-1 cursor-pointer"
              >
                Practice Grammar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Practice Sessions */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Recent Speaking Sessions
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('learning')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Open Learning Centre</span>
          </button>
        </div>

        {recentSessions.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No practice sessions recorded yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Begin your first mock interview to receive a full transcript and 4-criterion band estimate.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('practice')}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <span>Launch Speaking Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {recentSessions.map((session) => (
              <div
                key={session.id}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {session.topic}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {session.mode.replace('_', ' ')} · {new Date(session.startedAt).toLocaleDateString()} ·{' '}
                    {session.status === 'completed'
                      ? `${Math.max(1, Math.round(session.durationSeconds / 60))} min`
                      : 'In progress'}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
                    {session.assessment
                      ? `Band ${session.assessment.overallBand.toFixed(1)}`
                      : 'Pending score'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('history', session.id)}
                    className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Review
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
