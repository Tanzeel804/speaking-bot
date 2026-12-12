import { useEffect, useState } from 'react';
import { ArrowLeft, Bookmark, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { SavedQuestion, SpeakingSession, SpeakingTurn } from '../types/app.ts';
import { BandProgressionChart, CriteriaBreakdownBars } from './Charts.tsx';

interface TestHistoryViewProps {
  initialSessionId?: number | null;
}

export function TestHistoryView({ initialSessionId = null }: TestHistoryViewProps) {
  const [sessions, setSessions] = useState<SpeakingSession[]>([]);
  const [savedQuestions, setSavedQuestions] = useState<SavedQuestion[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(initialSessionId);
  const [detail, setDetail] = useState<{
    session: SpeakingSession;
    turns: SpeakingTurn[];
    assessment: SpeakingSession['assessment'];
  } | null>(null);
  const [compareA, setCompareA] = useState<number | null>(null);
  const [compareB, setCompareB] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [histRes, learnRes] = await Promise.all([
        authFetch('/api/speaking/history'),
        authFetch('/api/learning/questions'),
      ]);
      if (histRes.ok) {
        const h = await histRes.json();
        setSessions(h.sessions || []);
        const completed = (h.sessions || []).filter((s: SpeakingSession) => s.assessment);
        if (completed.length >= 2) {
          setCompareA(completed[0].id);
          setCompareB(completed[1].id);
        }
      }
      if (learnRes.ok) {
        const l = await learnRes.json();
        setSavedQuestions(l.saved || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (!selectedSessionId) {
      setDetail(null);
      return;
    }
    authFetch(`/api/speaking/${selectedSessionId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setDetail(d);
      });
  }, [selectedSessionId]);

  const handleBookmarkQuestion = async (turn: SpeakingTurn, topic: string) => {
    const res = await authFetch('/api/learning/save-question', {
      method: 'POST',
      body: JSON.stringify({
        customPrompt: turn.text,
        part: turn.part,
        topic,
      }),
    });
    if (res.ok) {
      const body = await res.json();
      setSavedQuestions((prev) => [body.saved, ...prev]);
    }
  };

  const handleRemoveSaved = async (id: number) => {
    await authFetch(`/api/learning/save-question/${id}`, { method: 'DELETE' });
    setSavedQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  if (loading) {
    return <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  if (detail) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => setSelectedSessionId(null)}
          className="inline-flex items-center gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Test History</span>
        </button>

        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {detail.session.mode.replace('_', ' ')} · {new Date(detail.session.startedAt).toLocaleString()}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {detail.session.topic}
          </h1>
        </div>

        {detail.assessment && (
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Estimated Overall Band {detail.assessment.overallBand.toFixed(1)}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                AI diagnostic estimate (non-official)
              </span>
            </div>
            <CriteriaBreakdownBars
              fluency={detail.assessment.fluencyBand}
              lexical={detail.assessment.lexicalBand}
              grammar={detail.assessment.grammarBand}
              pronunciation={detail.assessment.pronunciationBand}
            />
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {detail.assessment.summaryFeedback}
            </p>
          </div>
        )}

        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Session Transcript
          </h2>
          <div className="space-y-3">
            {detail.turns.map((turn) => (
              <div
                key={turn.id}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-start justify-between gap-4"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {turn.speaker === 'examiner' ? 'Examiner' : 'Candidate'} · Part {turn.part}
                  </p>
                  <p className="text-sm text-slate-900 dark:text-slate-100 mt-1">{turn.text}</p>
                </div>
                {turn.speaker === 'examiner' && (
                  <button
                    type="button"
                    onClick={() => void handleBookmarkQuestion(turn, detail.session.topic)}
                    title="Save question"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-400 cursor-pointer shrink-0"
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const completedSessions = sessions.filter((s) => s.assessment);
  const series = [...completedSessions]
    .reverse()
    .map((s, idx) => ({
      index: idx + 1,
      date: s.startedAt,
      overall: s.assessment!.overallBand,
      fluency: s.assessment!.fluencyBand,
      lexical: s.assessment!.lexicalBand,
      grammar: s.assessment!.grammarBand,
      pronunciation: s.assessment!.pronunciationBand,
    }));

  const sessionA = completedSessions.find((s) => s.id === compareA);
  const sessionB = completedSessions.find((s) => s.id === compareB);

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Test History & Progress Tracking
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Inspect full transcripts, compare attempt scores side-by-side, and revisit bookmarked prompts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            Longitudinal Band Trajectory
          </h2>
          <BandProgressionChart data={series} />
        </div>

        <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
            Compare Two Attempts
          </h2>
          {completedSessions.length < 2 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complete at least two scored speaking sessions to compare criterion improvements side-by-side.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={compareA ?? ''}
                  onChange={(e) => setCompareA(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  {completedSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.id} · {s.topic.slice(0, 18)}
                    </option>
                  ))}
                </select>
                <select
                  value={compareB ?? ''}
                  onChange={(e) => setCompareB(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  {completedSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.id} · {s.topic.slice(0, 18)}
                    </option>
                  ))}
                </select>
              </div>
              {sessionA?.assessment && sessionB?.assessment && (
                <div className="space-y-2 text-xs">
                  {[
                    ['Overall', sessionA.assessment.overallBand, sessionB.assessment.overallBand],
                    ['Fluency', sessionA.assessment.fluencyBand, sessionB.assessment.fluencyBand],
                    ['Lexical', sessionA.assessment.lexicalBand, sessionB.assessment.lexicalBand],
                    ['Grammar', sessionA.assessment.grammarBand, sessionB.assessment.grammarBand],
                    ['Pronunciation', sessionA.assessment.pronunciationBand, sessionB.assessment.pronunciationBand],
                  ].map(([label, a, b]) => (
                    <div
                      key={String(label)}
                      className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span className="text-slate-600 dark:text-slate-300">{label}</span>
                      <div className="font-mono-tabular flex items-center gap-4">
                        <span>{Number(a).toFixed(1)}</span>
                        <span className="text-slate-400">vs</span>
                        <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                          {Number(b).toFixed(1)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sessions Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            All Speaking Sessions
          </h2>
        </div>
        {sessions.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 dark:text-slate-400">No tests recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-6 py-3 font-medium">Topic</th>
                  <th className="px-6 py-3 font-medium">Format</th>
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium text-right">Band</th>
                  <th className="px-6 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-white">
                      {s.topic}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                      {s.mode.replace('_', ' ')}
                    </td>
                    <td className="px-6 py-3.5 text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      {new Date(s.startedAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                      {s.assessment ? s.assessment.overallBand.toFixed(1) : '—'}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedSessionId(s.id)}
                        className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Open Transcript
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Saved Questions */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
          Saved Questions ({savedQuestions.length})
        </h2>
        {savedQuestions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Bookmark examiner prompts during transcript review or from the Learning Centre to revisit them here.
          </p>
        ) : (
          <div className="space-y-2.5">
            {savedQuestions.map((sq) => (
              <div
                key={sq.id}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Part {sq.part} · {sq.topic}
                  </p>
                  <p className="text-sm text-slate-900 dark:text-white mt-0.5">
                    {sq.customPrompt || 'Saved question prompt'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveSaved(sq.id)}
                  aria-label="Remove saved question"
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
