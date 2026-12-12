import { useEffect, useMemo, useState } from 'react';
import { Bookmark, CheckCircle2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { LearningQuestion, SavedQuestion } from '../types/app.ts';

const PRONUNCIATION_DRILLS = [
  {
    title: 'Word Stress on Multi-Syllable Academic Nouns',
    focus: 'ecoNOmics vs eCONomy · photoGRAPHic vs PHOtograph',
    guide:
      'Shift primary stress cleanly before suffixes like -ic, -tion, and -ity. Flat syllable timing lowers Pronunciation clarity even when individual consonants are accurate.',
  },
  {
    title: 'Sentence Stress & Contrastive Emphasis in Part 3',
    focus: 'Emphasize contrasting ideas ("WHILE highways ease bottlenecks temporarily, RAIL invests for decades.")',
    guide:
      'Use falling pitch on completed clauses and slight rising pitch when introducing a concession or alternative viewpoint.',
  },
  {
    title: 'Linking & Consonant Clusters Without Dropping Endings',
    focus: 'walked across · asked about · public transport',
    guide:
      'Avoid dropping final -ed or -s endings in connected speech, as omitted endings can look like tense or plural grammar errors.',
  },
];

const STUDY_PLANS = [
  {
    title: '7-Day Speaking Fluency Sprint',
    daily: '25 mins / day',
    steps: [
      'Day 1–2: Part 1 rapid extension drills (answer + 1 concrete example + 1 reason).',
      'Day 3–4: Part 2 60-second bullet outlining + 2-minute timed recordings.',
      'Day 5–6: Part 3 concession & comparison structures ("Whereas...", "To a large extent...").',
      'Day 7: Full Mock Test & criterion gap review.',
    ],
  },
  {
    title: '30-Day Band 7.5+ Mastery Plan',
    daily: '30 mins / day',
    steps: [
      'Week 1: Core Part 1 fluency & eliminating filler hesitation.',
      'Week 2: Academic collocations & Part 2 narrative storytelling.',
      'Week 3: Complex clauses, conditionals, and Part 3 analytical reasoning.',
      'Week 4: Weekly full mock exams & targeted weak-word revision.',
    ],
  },
];

export function LearningCentre() {
  const [questions, setQuestions] = useState<LearningQuestion[]>([]);
  const [saved, setSaved] = useState<SavedQuestion[]>([]);
  const [tab, setTab] = useState<'part1' | 'part2' | 'part3' | 'pronunciation' | 'plans'>('part1');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch('/api/learning/questions')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setQuestions(data.questions || []);
          setSaved(data.saved || []);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const savedQuestionIds = useMemo(
    () => new Set(saved.map((s) => s.questionId).filter(Boolean)),
    [saved],
  );

  const handleSave = async (q: LearningQuestion) => {
    if (savedQuestionIds.has(q.id)) return;
    const res = await authFetch('/api/learning/save-question', {
      method: 'POST',
      body: JSON.stringify({
        questionId: q.id,
        customPrompt: q.prompt,
        part: q.part,
        topic: q.topic,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setSaved((prev) => [data.saved, ...prev]);
    }
  };

  const partQuestions = useMemo(() => {
    const p = tab === 'part1' ? 1 : tab === 'part2' ? 2 : 3;
    return questions.filter((q) => q.part === p);
  }, [questions, tab]);

  if (loading) {
    return <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          IELTS Learning Centre
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Curated Part 1–3 question banks, Band 7.0 vs Band 8.5 sample answers, pronunciation drills, and daily study plans.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: 'part1', label: 'Part 1 Bank' },
          { id: 'part2', label: 'Part 2 Cue Cards' },
          { id: 'part3', label: 'Part 3 Analytical' },
          { id: 'pronunciation', label: 'Pronunciation & Tips' },
          { id: 'plans', label: 'Study Plans & Challenges' },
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

      {(tab === 'part1' || tab === 'part2' || tab === 'part3') && (
        <div className="space-y-5">
          {partQuestions.map((q) => {
            const isSaved = savedQuestionIds.has(q.id);
            return (
              <div
                key={q.id}
                className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Part {q.part} · {q.topic}
                    </p>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-1">
                      {q.prompt}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSave(q)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer shrink-0 ${
                      isSaved
                        ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>
                </div>

                {q.bulletPointsJson && q.bulletPointsJson.length > 0 && (
                  <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    {q.bulletPointsJson.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Sample Answer · Band 7.0
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {q.sampleBand7}
                    </p>
                  </div>
                  <div className="p-4 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60">
                    <p className="text-xs font-semibold text-indigo-800 dark:text-indigo-300 mb-1.5">
                      Sample Answer · Band 8.5
                    </p>
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {q.sampleBand85}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Key vocabulary: {q.keyVocabularyJson.join(' · ')}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'pronunciation' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PRONUNCIATION_DRILLS.map((d) => (
            <div
              key={d.title}
              className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{d.title}</h3>
              <p className="text-xs font-mono-tabular text-indigo-700 dark:text-indigo-400">
                {d.focus}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{d.guide}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {STUDY_PLANS.map((plan) => (
            <div
              key={plan.title}
              className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
            >
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{plan.daily}</p>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {plan.title}
                </h3>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {plan.steps.map((s) => (
                  <li key={s} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
