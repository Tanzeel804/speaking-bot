import { useEffect, useState, type FormEvent } from 'react';
import { Upload, CheckCircle2, AlertCircle, Clock, XCircle } from 'lucide-react';
import { authFetch, getAuthToken } from '../lib/firebase.ts';
import type {
  PaymentInstructions,
  PaymentRecord,
  SubscriptionInfo,
  UserProfile,
} from '../types/app.ts';

interface BillingPaymentsProps {
  user: UserProfile;
}

export function BillingPayments({ user }: BillingPaymentsProps) {
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [exchangeRate, setExchangeRate] = useState<number>(278.5);
  const [instructions, setInstructions] = useState<PaymentInstructions | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPlan, setSelectedPlan] = useState<'premium_monthly' | 'premium_quarterly'>(
    'premium_monthly',
  );
  const [paymentMethod, setPaymentMethod] = useState<'bank_transfer' | 'easypaisa' | 'jazzcash'>(
    'bank_transfer',
  );
  const [transactionId, setTransactionId] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadBilling = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/payments/my');
      if (res.ok) {
        const data = await res.json();
        setSubscription(data.subscription);
        setExchangeRate(data.exchangeRate);
        setInstructions(data.paymentInstructions);
        setPayments(data.payments || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBilling();
  }, []);

  const handleSubmitPayment = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!screenshotFile) {
      setFeedback({ type: 'err', text: 'Please attach a clear screenshot of your payment receipt.' });
      return;
    }

    setSubmitting(true);
    try {
      const token = await getAuthToken();
      const formData = new FormData();
      formData.append('plan', selectedPlan);
      formData.append('paymentMethod', paymentMethod);
      formData.append('transactionId', transactionId.trim());
      formData.append('screenshot', screenshotFile);

      const res = await fetch('/api/payments/submit', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Payment submission failed.');
      }

      setTransactionId('');
      setScreenshotFile(null);
      setFeedback({
        type: 'ok',
        text: 'Payment receipt submitted! Status is Pending until verified and approved by the Owner Admin.',
      });
      await loadBilling();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit payment.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  const usdPrice = selectedPlan === 'premium_monthly' ? 10 : 30;
  const pkrApprox = Math.round(usdPrice * exchangeRate);

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Plans & Manual Payment Verification
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Manage your subscription, view PKR equivalents, and submit payment proof for admin verification.
          </p>
        </div>

        <div className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
          <p className="text-slate-500 dark:text-slate-400">Current Plan</p>
          <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
            {subscription?.isPremium
              ? subscription.plan === 'premium_quarterly'
                ? 'Premium Three-Month'
                : 'Premium Monthly'
              : `Free Starter (${user.freeTestsRemaining}/10 tests left)`}
          </p>
          {subscription?.isPremium && subscription.expiresAt && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
              Expires {new Date(subscription.expiresAt).toLocaleDateString()}
            </p>
          )}
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[
          {
            id: 'premium_monthly' as const,
            name: 'Premium Monthly',
            usd: 10,
            days: 30,
            desc: 'Unlimited speaking mock tests for 30 days with full 4-criterion diagnostics.',
          },
          {
            id: 'premium_quarterly' as const,
            name: 'Premium Three-Month',
            usd: 30,
            days: 90,
            desc: 'Unlimited speaking mock tests for 90 days across your entire exam prep cycle.',
          },
        ].map((plan) => {
          const active = selectedPlan === plan.id;
          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => setSelectedPlan(plan.id)}
              className={`p-6 rounded-xl border text-left transition-colors cursor-pointer ${
                active
                  ? 'border-2 border-indigo-700 dark:border-indigo-500 bg-white dark:bg-slate-900'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-semibold text-slate-900 dark:text-white">
                  {plan.name}
                </span>
                <span className="font-mono-tabular text-xs font-medium text-indigo-700 dark:text-indigo-400">
                  {plan.days} Days
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white">
                  ${plan.usd}
                </span>
                <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  ≈ PKR {Math.round(plan.usd * exchangeRate).toLocaleString()} (1 USD = {exchangeRate})
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">{plan.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Payment Instructions & Manual Submission Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Payment Instructions
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {instructions?.instructions}
          </p>
          <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Bank Name: </span>
              <span className="font-medium text-slate-900 dark:text-white">
                {instructions?.bankName}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Account Title: </span>
              <span className="font-medium text-slate-900 dark:text-white">
                {instructions?.accountTitle}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">IBAN / Account: </span>
              <span className="font-mono-tabular font-medium text-slate-900 dark:text-white">
                {instructions?.accountNumber}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Easypaisa: </span>
              <span className="font-mono-tabular font-medium text-slate-900 dark:text-white">
                {instructions?.easypaisa}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">JazzCash: </span>
              <span className="font-mono-tabular font-medium text-slate-900 dark:text-white">
                {instructions?.jazzcash}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2">
            Premium activates only after Owner Admin approval of your transaction reference and receipt screenshot.
          </p>
        </div>

        <form
          onSubmit={handleSubmitPayment}
          className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Submit Payment Proof (${usdPrice} / ≈ PKR {pkrApprox.toLocaleString()})
          </h2>

          {feedback && (
            <div
              className={`rounded-lg border p-3 text-xs flex items-start gap-2 ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                  : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as 'bank_transfer' | 'easypaisa' | 'jazzcash')
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="bank_transfer">Bank Transfer / IBFT</option>
                <option value="easypaisa">Easypaisa</option>
                <option value="jazzcash">JazzCash</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Transaction / Reference ID
              </label>
              <input
                type="text"
                required
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="e.g., TXN-94827104"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Receipt Screenshot (PNG, JPEG, or WebP · Max 5MB)
            </label>
            <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer hover:border-indigo-600">
              <Upload className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <span>{screenshotFile ? screenshotFile.name : 'Choose payment receipt screenshot'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setScreenshotFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-sm font-medium text-white cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Uploading Receipt...' : 'Submit for Manual Verification'}
          </button>
        </form>
      </div>

      {/* Payment History Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Payment History
          </h2>
        </div>

        {payments.length === 0 ? (
          <p className="p-6 text-xs text-slate-500 dark:text-slate-400">
            No manual payment requests submitted yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-6 py-3 font-medium">Plan</th>
                  <th className="px-6 py-3 font-medium">Transaction ID</th>
                  <th className="px-6 py-3 font-medium text-right">Amount</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-6 py-3.5 text-slate-900 dark:text-white">
                      {p.plan === 'premium_quarterly' ? 'Premium 3-Month' : 'Premium Monthly'}
                    </td>
                    <td className="px-6 py-3.5 font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                      {p.transactionId}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono-tabular text-xs text-slate-900 dark:text-white">
                      ${p.amountUsd} (PKR {p.amountPkr.toLocaleString()})
                    </td>
                    <td className="px-6 py-3.5 text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        {p.status === 'approved' && (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Approved
                            </span>
                          </>
                        )}
                        {p.status === 'pending' && (
                          <>
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              Pending Review
                            </span>
                          </>
                        )}
                        {p.status === 'rejected' && (
                          <>
                            <XCircle className="w-3.5 h-3.5 text-rose-600" />
                            <span className="text-rose-700 dark:text-rose-400 font-medium">
                              Rejected{p.rejectionReason ? `: ${p.rejectionReason}` : ''}
                            </span>
                          </>
                        )}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                      {new Date(p.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
