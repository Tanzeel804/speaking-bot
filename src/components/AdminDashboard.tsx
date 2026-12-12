import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  XCircle,
  Eye,
  Search,
  ShieldAlert,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch, getAuthToken } from '../lib/firebase.ts';
import type { LearningQuestion, PaymentRecord } from '../types/app.ts';

interface AdminMetrics {
  totalUsers: number;
  verifiedUsers: number;
  unverifiedUsers: number;
  premiumUsers: number;
  freeUsers: number;
  pendingPayments: number;
  approvedPayments: number;
  rejectedPayments: number;
  totalSpeakingSessions: number;
  completedSpeakingSessions: number;
  revenueUsd: number;
  revenuePkr: number;
}

interface AdminUserRow {
  id: number;
  ieltsId: string;
  email: string;
  fullName: string;
  role: string;
  emailVerified: boolean;
  isSuspended: boolean;
  freeTestsUsed: number;
  subscription: {
    plan: string;
    status: string;
    expiresAt: string | null;
  };
}

export function AdminDashboard() {
  const [tab, setTab] = useState<'payments' | 'users' | 'settings' | 'content'>('payments');
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [questions, setQuestions] = useState<LearningQuestion[]>([]);

  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // New question form
  const [qPart, setQPart] = useState(1);
  const [qTopic, setQTopic] = useState('');
  const [qPrompt, setQPrompt] = useState('');
  const [qBand7, setQBand7] = useState('');
  const [qBand85, setQBand85] = useState('');

  const loadAll = async () => {
    const [ovRes, payRes, usrRes, learnRes] = await Promise.all([
      authFetch('/api/admin/overview'),
      authFetch('/api/admin/payments'),
      authFetch(`/api/admin/users?q=${encodeURIComponent(userSearch)}`),
      authFetch('/api/learning/questions'),
    ]);
    if (ovRes.ok) {
      const ov = await ovRes.json();
      setMetrics(ov.metrics);
      setSettings(ov.settings || {});
    }
    if (payRes.ok) {
      const p = await payRes.json();
      setPayments(p.payments || []);
    }
    if (usrRes.ok) {
      const u = await usrRes.json();
      setUsers(u.users || []);
    }
    if (learnRes.ok) {
      const l = await learnRes.json();
      setQuestions(l.questions || []);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSearchUsers = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch(`/api/admin/users?q=${encodeURIComponent(userSearch)}`);
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
    }
  };

  const handleViewScreenshot = async (paymentId: number) => {
    const token = await getAuthToken();
    const res = await fetch(`/api/admin/payments/${paymentId}/screenshot`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      setNotice('Unable to load payment screenshot.');
      return;
    }
    const blob = await res.blob();
    setScreenshotUrl(URL.createObjectURL(blob));
  };

  const handleReviewPayment = async (
    paymentId: number,
    decision: 'approved' | 'rejected',
  ) => {
    const res = await authFetch(`/api/admin/payments/${paymentId}/review`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        rejectionReason: decision === 'rejected' ? rejectReason : undefined,
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      setNotice(body.error || 'Failed to process payment review.');
      return;
    }
    setRejectingId(null);
    setRejectReason('');
    setNotice(
      decision === 'approved'
        ? 'Payment approved and Premium subscription activated.'
        : 'Payment rejected with reason recorded.',
    );
    await loadAll();
  };

  const handleUpdateUser = async (
    userId: number,
    patch: { isSuspended?: boolean; plan?: string },
  ) => {
    const res = await authFetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setNotice('User account updated.');
      await loadAll();
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      setNotice('Exchange rate and payment instructions updated.');
      await loadAll();
    }
  };

  const handleAddQuestion = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/questions', {
      method: 'POST',
      body: JSON.stringify({
        part: qPart,
        topic: qTopic,
        prompt: qPrompt,
        sampleBand7: qBand7,
        sampleBand85: qBand85,
      }),
    });
    if (res.ok) {
      setQTopic('');
      setQPrompt('');
      setQBand7('');
      setQBand85('');
      setNotice('Question added to Learning Centre.');
      await loadAll();
    }
  };

  const handleDeleteQuestion = async (id: number) => {
    await authFetch(`/api/admin/questions/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
          Owner Admin Console
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
          Platform Administration & Payment Verification
        </h1>
      </div>

      {notice && (
        <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 p-3 text-xs text-indigo-900 dark:text-indigo-200 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {metrics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">Registered Users</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {metrics.totalUsers}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {metrics.verifiedUsers} verified · {metrics.unverifiedUsers} unverified
            </p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">Plan Distribution</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {metrics.premiumUsers} Premium
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {metrics.freeUsers} Free tier accounts
            </p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">Manual Payments</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {metrics.pendingPayments} Pending
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {metrics.approvedPayments} approved · {metrics.rejectedPayments} rejected
            </p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">Verified Revenue</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white mt-1">
              ${metrics.revenueUsd.toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
              PKR {metrics.revenuePkr.toLocaleString()} · {metrics.completedSpeakingSessions} tests
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'payments', label: 'Payment Requests' },
          { id: 'users', label: 'Users & IELTS IDs' },
          { id: 'settings', label: 'Exchange Rate & Payment Info' },
          { id: 'content', label: 'Question Bank Manager' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
              tab === t.id
                ? 'bg-indigo-700 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Payments Verification Tab */}
      {tab === 'payments' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {payments.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 dark:text-slate-400">
              No payment requests yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {payments.map((p) => (
                <div key={p.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono-tabular text-indigo-700 dark:text-indigo-400">
                        {p.userIeltsId}
                      </span>{' '}
                      · {p.userName} ({p.userEmail})
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 font-mono-tabular">
                      {p.plan === 'premium_quarterly' ? 'Premium 3-Month' : 'Premium Monthly'} · ${p.amountUsd} (PKR{' '}
                      {p.amountPkr.toLocaleString()}) · {p.paymentMethod} · Ref: {p.transactionId}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Status: <strong className="uppercase">{p.status}</strong>
                      {p.rejectionReason ? ` — ${p.rejectionReason}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleViewScreenshot(p.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Receipt</span>
                    </button>

                    {p.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleReviewPayment(p.id, 'approved')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-xs font-medium text-white cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectingId(p.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-xs font-medium text-white cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}
                  </div>

                  {rejectingId === p.id && (
                    <div className="w-full lg:w-auto flex items-center gap-2 pt-2">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Enter rejection reason..."
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleReviewPayment(p.id, 'rejected')}
                        className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs cursor-pointer"
                      >
                        Confirm
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Users Search & Management Tab */}
      {tab === 'users' && (
        <div className="space-y-4">
          <form onSubmit={handleSearchUsers} className="flex gap-2 max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by IELTS-000001, email, or name..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-700 text-white text-xs font-medium cursor-pointer"
            >
              Search
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">IELTS ID</th>
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-5 py-3 font-medium">Free Tests</th>
                  <th className="px-5 py-3 font-medium">Plan</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3 font-mono-tabular font-semibold text-indigo-700 dark:text-indigo-400">
                      {u.ieltsId}
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{u.fullName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {u.email} · {u.emailVerified ? 'Verified' : 'Unverified'}
                        {u.isSuspended ? ' · SUSPENDED' : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3 font-mono-tabular">{u.freeTestsUsed} / 10</td>
                    <td className="px-5 py-3">
                      <select
                        value={u.subscription.plan}
                        onChange={(e) =>
                          void handleUpdateUser(u.id, { plan: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                      >
                        <option value="free">Free</option>
                        <option value="premium_monthly">Premium Monthly</option>
                        <option value="premium_quarterly">Premium 3-Month</option>
                      </select>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {u.role !== 'owner_admin' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateUser(u.id, { isSuspended: !u.isSuspended })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                            u.isSuspended
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          }`}
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>{u.isSuspended ? 'Unsuspend' : 'Suspend'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Configurable Exchange Rate & Payment Info */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Configurable Exchange Rate & Payment Accounts
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">USD to PKR Exchange Rate</label>
              <input
                type="number"
                step="0.1"
                value={settings['usd_to_pkr_rate'] || '278.5'}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, usd_to_pkr_rate: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Bank Name</label>
              <input
                type="text"
                value={settings['payment_bank_name'] || ''}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, payment_bank_name: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Account Title</label>
              <input
                type="text"
                value={settings['payment_account_title'] || ''}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, payment_account_title: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">IBAN / Account Number</label>
              <input
                type="text"
                value={settings['payment_account_number'] || ''}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, payment_account_number: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Easypaisa</label>
              <input
                type="text"
                value={settings['payment_easypaisa'] || ''}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, payment_easypaisa: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">JazzCash</label>
              <input
                type="text"
                value={settings['payment_jazzcash'] || ''}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, payment_jazzcash: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Payment Instructions</label>
            <textarea
              rows={3}
              value={settings['payment_instructions'] || ''}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, payment_instructions: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-sm font-medium text-white cursor-pointer"
          >
            Save Platform Configuration
          </button>
        </form>
      )}

      {/* Question Bank Content Manager */}
      {tab === 'content' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddQuestion}
            className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Add IELTS Question / Cue Card
            </h2>
            <select
              value={qPart}
              onChange={(e) => setQPart(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value={1}>Part 1 Interview</option>
              <option value={2}>Part 2 Cue Card</option>
              <option value={3}>Part 3 Discussion</option>
            </select>
            <input
              type="text"
              required
              value={qTopic}
              onChange={(e) => setQTopic(e.target.value)}
              placeholder="Topic (e.g., Remote Work)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              required
              value={qPrompt}
              onChange={(e) => setQPrompt(e.target.value)}
              placeholder="Question prompt..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={qBand7}
              onChange={(e) => setQBand7(e.target.value)}
              placeholder="Sample Band 7.0 answer"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={qBand85}
              onChange={(e) => setQBand85(e.target.value)}
              placeholder="Sample Band 8.5 answer"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-700 text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Question</span>
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
            {questions.map((q) => (
              <div key={q.id} className="p-4 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    Part {q.part} · {q.topic}
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5">
                    {q.prompt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteQuestion(q.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Screenshot Preview Modal */}
      {screenshotUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="max-w-2xl w-full rounded-2xl border border-slate-700 bg-slate-900 p-4 relative">
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(screenshotUrl);
                setScreenshotUrl(null);
              }}
              className="absolute right-4 top-4 p-2 rounded-lg bg-slate-800 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={screenshotUrl}
              alt="Payment Verification Receipt"
              className="max-h-[75vh] mx-auto rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
