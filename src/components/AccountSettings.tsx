import { useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, Shield } from 'lucide-react';
import { authFetch, requestPasswordReset } from '../lib/firebase.ts';
import type { EmailNotificationItem, UserProfile } from '../types/app.ts';

interface AccountSettingsProps {
  user: UserProfile;
  canClaimInitialAdmin: boolean;
  notifications: EmailNotificationItem[];
  onRefreshUser: () => void;
}

export function AccountSettings({
  user,
  canClaimInitialAdmin,
  notifications,
  onRefreshUser,
}: AccountSettingsProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [targetBand, setTargetBand] = useState(user.targetBand);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(user.dailyGoalMinutes);
  const [preferredAccent, setPreferredAccent] = useState(user.preferredAccent);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await authFetch('/api/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          targetBand,
          dailyGoalMinutes,
          preferredAccent,
        }),
      });
      if (res.ok) {
        setNotice('Profile preferences saved.');
        onRefreshUser();
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    setNotice(null);
    try {
      await requestPasswordReset(user.email);
      setNotice(`Password reset link sent to ${user.email}.`);
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Password reset applies to email/password accounts.',
      );
    }
  };

  const handleClaimAdmin = async () => {
    setClaiming(true);
    setNotice(null);
    try {
      const res = await authFetch('/api/me/claim-admin', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || 'Unable to claim Owner Admin role.');
        return;
      }
      setNotice('Owner Admin workspace claimed. Admin Console is now unlocked in your sidebar.');
      onRefreshUser();
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Profile & Account Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Permanent candidate identity, study targets, examiner accent, and account notifications.
        </p>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Permanent Identity Summary */}
      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Permanent IELTS ID</p>
          <p className="font-mono-tabular text-lg font-bold text-indigo-700 dark:text-indigo-400 mt-0.5">
            {user.ieltsId}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Registered Email</p>
          <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5 truncate">
            {user.email}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Account Verification</p>
          <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
            {user.emailVerified ? 'Verified Account' : 'Verification Pending'} · {user.role === 'owner_admin' ? 'Owner Admin' : 'Student'}
          </p>
        </div>
      </div>

      {/* Editable Profile Form */}
      <form
        onSubmit={handleSave}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5"
      >
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Preparation Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Target IELTS Band
            </label>
            <select
              value={targetBand}
              onChange={(e) => setTargetBand(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
            >
              {[5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0].map((b) => (
                <option key={b} value={b}>
                  Band {b.toFixed(1)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Daily Practice Goal (minutes)
            </label>
            <input
              type="number"
              min={5}
              max={180}
              value={dailyGoalMinutes}
              onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Preferred Examiner Accent
            </label>
            <select
              value={preferredAccent}
              onChange={(e) => setPreferredAccent(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="British">British (Dr. Alistair Finch)</option>
              <option value="Australian">Australian (Dr. Claire Bennett)</option>
              <option value="North American">North American</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-sm font-medium text-white cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>

          <button
            type="button"
            onClick={handlePasswordReset}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Send Password Reset Email</span>
          </button>
        </div>
      </form>

      {/* One-time Initial Owner Admin Bootstrap (only shown if no admin exists yet and env OWNER_ADMIN_EMAIL is unset) */}
      {canClaimInitialAdmin && user.role !== 'owner_admin' && (
        <div className="p-6 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Initialize Owner Admin Workspace
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                No Owner Admin has been claimed yet. Claiming locks this setup permanently to your verified account so you can review payments and manage content.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClaimAdmin}
            disabled={claiming}
            className="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-xs font-medium text-white whitespace-nowrap cursor-pointer shrink-0"
          >
            {claiming ? 'Claiming...' : 'Claim Owner Admin'}
          </button>
        </div>
      )}

      {/* Account Email Notification Log */}
      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Account Notifications
        </h2>
        {notifications.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No notifications recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {notifications.map((n) => (
              <div key={n.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{n.subject}</p>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {new Date(n.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Type: {n.type.replace('_', ' ')}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
