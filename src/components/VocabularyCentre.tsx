import { useEffect, useMemo, useState } from 'react';
import { Bookmark, CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { VocabularyItem } from '../types/app.ts';

export function VocabularyCentre() {
  const [items, setItems] = useState<VocabularyItem[]>([]);
  const [filter, setFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'browse' | 'quiz'>('browse');
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [quizResult, setQuizResult] = useState<{
    score: number;
    total: number;
    details: Array<{
      questionId: number;
      prompt: string;
      userAnswer: string;
      correctAnswer: string;
      isCorrect: boolean;
      explanation: string;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadVocab = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/vocabulary');
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadVocab();
  }, []);

  const categories = useMemo(() => {
    const base = ['All', 'Saved Notebook', 'Weak Revision'];
    const dynamic = Array.from(new Set(items.map((i) => i.category)));
    return [...base, ...dynamic];
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'Saved Notebook' && !item.progress?.isSaved) return false;
      if (filter === 'Weak Revision' && item.progress?.status !== 'weak') return false;
      if (
        !['All', 'Saved Notebook', 'Weak Revision'].includes(filter) &&
        item.category !== filter
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.word.toLowerCase().includes(q) ||
          item.meaning.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, filter, search]);

  const toggleSave = async (item: VocabularyItem) => {
    const nextSaved = !item.progress?.isSaved;
    const res = await authFetch('/api/vocabulary/save', {
      method: 'POST',
      body: JSON.stringify({ vocabId: item.id, isSaved: nextSaved }),
    });
    if (res.ok) {
      setItems((prev) =>
        prev.map((v) =>
          v.id === item.id
            ? {
                ...v,
                progress: {
                  isSaved: nextSaved,
                  status: v.progress?.status || 'learning',
                  correctCount: v.progress?.correctCount || 0,
                  incorrectCount: v.progress?.incorrectCount || 0,
                },
              }
            : v,
        ),
      );
    }
  };

  const quizPool = useMemo(() => {
    const base = filteredItems.length >= 3 ? filteredItems : items;
    return base.slice(0, 6);
  }, [filteredItems, items]);

  const handleSubmitQuiz = async () => {
    const payload = quizPool.map((item) => ({
      vocabId: item.id,
      userAnswer: quizAnswers[item.id] || '',
      prompt: item.fillBlankPrompt,
    }));

    const res = await authFetch('/api/vocabulary/quiz-submit', {
      method: 'POST',
      body: JSON.stringify({ topic: filter, answers: payload }),
    });
    if (res.ok) {
      const data = await res.json();
      setQuizResult(data);
      await loadVocab();
    }
  };

  if (loading) {
    return <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Vocabulary Learning Centre
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Academic lexicon, collocations, phrasal verbs, synonyms/antonyms, and personal notebook revision.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode('browse');
              setQuizResult(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'browse'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Study Library
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('quiz');
              setQuizAnswers({});
              setQuizResult(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'quiz'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Interactive Quiz
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filter === cat
                  ? 'bg-indigo-700 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter words or meanings..."
          className="w-full md:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
        />
      </div>

      {mode === 'browse' ? (
        filteredItems.length === 0 ? (
          <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
            No vocabulary items match this filter yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredItems.map((item) => {
              const saved = Boolean(item.progress?.isSaved);
              return (
                <div
                  key={item.id}
                  className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.category} · {item.partOfSpeech} · {item.bandLevel}
                          {item.progress?.status === 'weak' ? ' · Needs revision' : ''}
                          {item.progress?.status === 'mastered' ? ' · Mastered' : ''}
                        </p>
                        <h3 className="text-xl font-semibold text-slate-900 dark:text-white mt-1">
                          {item.word}{' '}
                          <span className="text-xs font-mono-tabular font-normal text-slate-500">
                            {item.phonetic}
                          </span>
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleSave(item)}
                        aria-label="Toggle personal vocabulary notebook"
                        className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                          saved
                            ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-400'
                            : 'border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-sm text-slate-700 dark:text-slate-200 mt-3">{item.meaning}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 italic">
                      “{item.exampleSentence}”
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                    <p>
                      <span className="font-medium text-slate-800 dark:text-slate-200">Synonyms:</span>{' '}
                      {item.synonymsJson.join(', ')}
                    </p>
                    <p>
                      <span className="font-medium text-slate-800 dark:text-slate-200">Antonyms:</span>{' '}
                      {item.antonymsJson.join(', ')}
                    </p>
                    <p>
                      <span className="font-medium text-slate-800 dark:text-slate-200">Collocations:</span>{' '}
                      {item.collocationsJson.join(', ')}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="max-w-3xl p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-6">
          {!quizResult ? (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Fill-in-the-Blank & Contextual Usage Quiz
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Select the exact word or collocation from the options to complete each academic sentence.
                </p>
              </div>

              <div className="space-y-5">
                {quizPool.map((item, idx) => {
                  const distractors = items
                    .filter((other) => other.id !== item.id)
                    .slice(0, 3)
                    .map((other) => other.fillBlankAnswer);
                  const options = [item.fillBlankAnswer, ...distractors].sort();
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {idx + 1}. {item.fillBlankPrompt}
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setQuizAnswers((prev) => ({ ...prev, [item.id]: opt }))
                            }
                            className={`px-3 py-2 rounded-lg text-xs font-medium border text-left cursor-pointer ${
                              quizAnswers[item.id] === opt
                                ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleSubmitQuiz}
                className="px-5 py-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-sm font-medium text-white cursor-pointer"
              >
                Submit & Grade Quiz
              </button>
            </>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white font-mono-tabular">
                    Score: {quizResult.score} / {quizResult.total}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Missed items have been added to Weak Revision in your notebook automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuizResult(null);
                    setQuizAnswers({});
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Try Again</span>
                </button>
              </div>

              <div className="space-y-3">
                {quizResult.details.map((d) => (
                  <div
                    key={d.questionId}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  >
                    <div className="flex items-start gap-2">
                      {d.isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {d.prompt}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          Your answer: <strong>{d.userAnswer || 'Skipped'}</strong> · Correct:{' '}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {d.correctAnswer}
                          </strong>
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {d.explanation}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
