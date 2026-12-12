import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { GrammarExercise } from '../types/app.ts';

export function GrammarPractice() {
  const [exercises, setExercises] = useState<GrammarExercise[]>([]);
  const [selectedTopic, setSelectedTopic] = useState('All');
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [result, setResult] = useState<{
    score: number;
    total: number;
    details: Array<{
      questionId: number;
      prompt: string;
      userAnswer: string;
      correctAnswer: string;
      isCorrect: boolean;
      explanation: string;
      bandTip: string;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch('/api/grammar')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setExercises(data.exercises || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const topics = useMemo(
    () => ['All', ...Array.from(new Set(exercises.map((e) => e.topic)))],
    [exercises],
  );

  const visibleExercises = useMemo(
    () =>
      selectedTopic === 'All'
        ? exercises
        : exercises.filter((e) => e.topic === selectedTopic),
    [exercises, selectedTopic],
  );

  const handleSubmit = async () => {
    const payload = visibleExercises.map((ex) => ({
      exerciseId: ex.id,
      userAnswer: answers[ex.id] || '',
    }));
    const res = await authFetch('/api/grammar/submit', {
      method: 'POST',
      body: JSON.stringify({ topic: selectedTopic, answers: payload }),
    });
    if (res.ok) {
      setResult(await res.json());
    }
  };

  if (loading) {
    return <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Grammar Range & Accuracy Lab
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Drill tenses, articles, prepositions, complex sentences, subject-verb agreement, and error correction.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {topics.map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => {
              setSelectedTopic(topic);
              setResult(null);
              setAnswers({});
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
              selectedTopic === topic
                ? 'bg-indigo-700 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {topic}
          </button>
        ))}
      </div>

      {!result ? (
        <div className="space-y-4">
          {visibleExercises.map((ex, idx) => (
            <div
              key={ex.id}
              className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ex.topic} · {ex.exerciseType === 'error_correction' ? 'Error Correction' : 'Multiple Choice'}
              </p>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                {idx + 1}. {ex.question}
              </p>
              <div className="space-y-2">
                {ex.optionsJson.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [ex.id]: opt }))}
                    className={`w-full text-left px-4 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer ${
                      answers[ex.id] === opt
                        ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {visibleExercises.length > 0 && (
            <button
              type="button"
              onClick={handleSubmit}
              className="px-6 py-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-sm font-medium text-white cursor-pointer"
            >
              Check Grammar Answers
            </button>
          )}
        </div>
      ) : (
        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                Grammar Score: {result.score} / {result.total}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Review each explanation and IELTS examiner tip below.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setAnswers({});
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Set</span>
            </button>
          </div>

          <div className="space-y-3">
            {result.details.map((d) => (
              <div
                key={d.questionId}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5"
              >
                <div className="flex items-start gap-2">
                  {d.isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{d.prompt}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Correct answer:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {d.correctAnswer}
                      </strong>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{d.explanation}</p>
                    <p className="text-xs text-indigo-700 dark:text-indigo-400">
                      Examiner Tip: {d.bandTip}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
