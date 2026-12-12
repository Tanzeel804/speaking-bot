import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  LayoutDashboard,
  Mic,
  History,
  BookA,
  SpellCheck,
  GraduationCap,
  CreditCard,
  Settings,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { auth, authFetch, logOut, resendVerificationEmail } from './lib/firebase.ts';
import type {
  EmailNotificationItem,
  NavSection,
  SubscriptionInfo,
  UserProfile,
} from './types/app.ts';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { StudentDashboard } from './components/StudentDashboard.tsx';
import { SpeakingStudio } from './components/SpeakingStudio.tsx';
import { TestHistoryView } from './components/TestHistoryView.tsx';
import { VocabularyCentre } from './components/VocabularyCentre.tsx';
import { GrammarPractice } from './components/GrammarPractice.tsx';
import { LearningCentre } from './components/LearningCentre.tsx';
import { BillingPayments } from './components/BillingPayments.tsx';
import { AccountSettings } from './components/AccountSettings.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { HelpDeskWidget } from './components/HelpDeskWidget.tsx';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('ielts_theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo>({
    plan: 'free',
    status: 'active',
    isPremium: false,
    expiresAt: null,
  });
  const [canClaimInitialAdmin, setCanClaimInitialAdmin] = useState(false);
  const [notifications, setNotifications] = useState<EmailNotificationItem[]>([]);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [section, setSection] = useState<NavSection>('dashboard');
  const [historySessionId, setHistorySessionId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('ielts_theme', theme);
    } catch {
      // ignore storage restrictions
    }
  }, [theme]);

  const loadAccount = useCallback(async () => {
    if (!auth.currentUser) {
      setProfile(null);
      return;
    }
    setProfileError(null);
    try {
      const res = await authFetch('/api/me');
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to sync user profile');
      }
      const data = await res.json();
      setProfile(data.user);
      setSubscription(data.subscription);
      setCanClaimInitialAdmin(Boolean(data.canClaimInitialAdmin));
      setNotifications(data.notifications || []);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to load account.');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user) {
        await loadAccount();
      } else {
        setProfile(null);
      }
    });
    return () => unsub();
  }, [loadAccount]);

  const handleNavigate = (next: NavSection, sessionId?: number) => {
    setSection(next);
    setHistorySessionId(sessionId ?? null);
    setMobileMenuOpen(false);
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setVerifyNotice(null);
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    await loadAccount();
    if (!auth.currentUser.emailVerified) {
      setVerifyNotice('Email is still unverified. Please click the link sent to your inbox first.');
    }
  };

  const handleResendVerification = async () => {
    setVerifyNotice(null);
    try {
      await resendVerificationEmail();
      setVerifyNotice('Verification email resent! Please check your inbox and spam folder.');
    } catch (err) {
      setVerifyNotice(err instanceof Error ? err.message : 'Failed to resend verification email.');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading IELTS Speaking AI...</p>
      </div>
    );
  }

  // Unauthenticated Landing Page
  if (!fbUser) {
    return (
      <>
        <LandingPage
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
        />
        {authModalMode && (
          <AuthModal
            initialMode={authModalMode}
            onClose={() => setAuthModalMode(null)}
            onSuccess={() => setAuthModalMode(null)}
          />
        )}
      </>
    );
  }

  // Loading synchronized PostgreSQL user record
  if (!profile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 text-center">
        {profileError ? (
          <div className="max-w-md rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-6 space-y-3">
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">
              Account Sync Error
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">{profileError}</p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void loadAccount()}
                className="px-4 py-2 rounded-lg bg-indigo-700 text-white text-xs font-medium cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => void logOut()}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Synchronizing your candidate workspace...
          </p>
        )}
      </div>
    );
  }

  // Email Verification Gate
  if (!profile.emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-5 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center">
            <MailCheck className="w-6 h-6 text-indigo-700 dark:text-indigo-400" />
          </div>
          <div>
            <p className="font-mono-tabular text-xs font-semibold text-indigo-700 dark:text-indigo-400">
              Assigned ID: {profile.ieltsId}
            </p>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1">
              Verify your email to begin
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
              We sent a verification link to <strong>{profile.email}</strong>. Verify your inbox to unlock your 10 free IELTS speaking tests.
            </p>
          </div>

          {verifyNotice && (
            <p className="text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 p-3 rounded-lg">
              {verifyNotice}
            </p>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleCheckVerification}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 px-4 py-2.5 text-sm font-medium text-white cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>I&apos;ve Verified — Continue</span>
            </button>
            <button
              type="button"
              onClick={handleResendVerification}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 pt-2 cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Suspended Account Gate
  if (profile.isSuspended) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Account Suspended
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Account <strong>{profile.ieltsId}</strong> is currently suspended by the platform administrator. Please contact support for assistance.
          </p>
          <button
            type="button"
            onClick={() => void logOut()}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium cursor-pointer"
          >
            Sign Out
          </button>
        </div>
        <HelpDeskWidget />
      </div>
    );
  }

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'practice', label: 'AI Speaking Studio', icon: Mic },
    { id: 'history', label: 'Test History', icon: History },
    { id: 'vocabulary', label: 'Vocabulary Centre', icon: BookA },
    { id: 'grammar', label: 'Grammar Practice', icon: SpellCheck },
    { id: 'learning', label: 'Learning Centre', icon: GraduationCap },
    { id: 'billing', label: 'Billing & Plans', icon: CreditCard },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ];

  if (profile.role === 'owner_admin') {
    navItems.push({ id: 'admin', label: 'Owner Admin', icon: ShieldCheck });
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            IELTS Speaking AI
          </span>
          <p className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {profile.ieltsId} · {subscription.isPremium ? 'Premium' : 'Free'}
          </p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <ThemeToggle
              theme={theme}
              onToggle={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            />
            <button
              type="button"
              onClick={() => void logOut()}
              aria-label="Sign out"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 lg:hidden flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <span className="font-display text-base font-bold text-slate-900 dark:text-white whitespace-nowrap">
            IELTS Speaking AI
          </span>
          <div className="flex items-center gap-2">
            <ThemeToggle
              compact
              theme={theme}
              onToggle={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium cursor-pointer ${
                    section === item.id
                      ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => void logOut()}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-rose-600 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        )}

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 pb-24">
          {section === 'dashboard' && (
            <StudentDashboard user={profile} onNavigate={handleNavigate} />
          )}
          {section === 'practice' && (
            <SpeakingStudio
              user={profile}
              subscription={subscription}
              onUserUpdated={() => void loadAccount()}
              onNavigate={handleNavigate}
            />
          )}
          {section === 'history' && (
            <TestHistoryView initialSessionId={historySessionId} />
          )}
          {section === 'vocabulary' && <VocabularyCentre />}
          {section === 'grammar' && <GrammarPractice />}
          {section === 'learning' && <LearningCentre />}
          {section === 'billing' && <BillingPayments user={profile} />}
          {section === 'settings' && (
            <AccountSettings
              user={profile}
              canClaimInitialAdmin={canClaimInitialAdmin}
              notifications={notifications}
              onRefreshUser={() => void loadAccount()}
            />
          )}
          {section === 'admin' && profile.role === 'owner_admin' && (
            <AdminDashboard />
          )}
        </main>
      </div>

      <HelpDeskWidget />
    </div>
  );
}
