import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Mic,
  BookOpen,
  BarChart3,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { PublicPricingData } from '../types/app.ts';
import { ThemeToggle } from './ThemeToggle.tsx';

interface LandingPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const FAQS = [
  {
    q: 'How closely does the AI examiner follow the official IELTS Speaking format?',
    a: 'Every Full Mock Test follows the exact three-part sequence: Part 1 familiar interview (4–5 minutes equivalent), Part 2 cue card with a 1-minute preparation timer and 1–2 minute speaking window, and Part 3 analytical discussion linked directly to your Part 2 responses.',
  },
  {
    q: 'Are the band scores official IELTS results?',
    a: 'No. Scores are AI-generated estimates calibrated against the four official IELTS Speaking descriptors (Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, and Pronunciation). They provide reliable diagnostic guidance, not official British Council or IDP certificates.',
  },
  {
    q: 'How does the 10 free speaking tests limit work?',
    a: 'Each newly registered user receives 10 lifetime free speaking sessions tracked securely in our database. Unlike monthly trials, these 10 tests do not expire and let you evaluate full mock tests or individual parts before upgrading.',
  },
  {
    q: 'How do manual payments and PKR pricing work?',
    a: 'Premium Monthly ($10 for 30 days) and Premium Three-Month ($30 for 90 days) show live approximate Pakistani Rupee (PKR) equivalents calculated from the platform exchange rate. After transferring via Bank Transfer, Easypaisa, or JazzCash, submit your transaction ID and receipt screenshot for Owner Admin approval.',
  },
];

export function LandingPage({ theme, onToggleTheme, onOpenAuth }: LandingPageProps) {
  const [pricing, setPricing] = useState<PublicPricingData | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | 'contact' | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);
  const [studyImgError, setStudyImgError] = useState(false);

  useEffect(() => {
    fetch('/api/public/pricing')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setPricing(data);
      })
      .catch(() => {});
  }, []);

  const monthlyPlan = pricing?.plans.find((p) => p.id === 'premium_monthly');
  const quarterlyPlan = pricing?.plans.find((p) => p.id === 'premium_quarterly');
  const rate = pricing?.exchangeRate ?? 278.5;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            IELTS Speaking AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#features"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#format"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Test Format
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-xs sm:text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Free Practice
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split Section */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400 mb-3">
                Academic IELTS Preparation · Parts 1, 2 & 3
              </p>
              <h1
                className="font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', lineHeight: 1.08 }}
              >
                Speak with an adaptive IELTS examiner before test day.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Conduct realistic voice interviews that remember what you said, hold corrections until the test ends, and score all four official criteria with phrase-level feedback.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 px-6 py-3 text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Start Free Practice</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Sign In to Dashboard
                </button>
              </div>

              <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
                Includes 10 lifetime free speaking sessions · Permanent IELTS candidate ID · Full transcript & band archive
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900 relative">
                {!heroImgError ? (
                  <img
                    src="/src/assets/images/hero_speaking_studio_1797053700826.jpg"
                    alt="Quiet sunlit academic speaking assessment studio with studio microphone"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-900 dark:to-slate-800">
                    <Mic className="w-10 h-10 text-indigo-700 dark:text-indigo-400 mb-3" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      IELTS Speaking Assessment Studio
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-column summary strip below hero split */}
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-200 dark:border-slate-800 pt-8">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                10 Tests
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Free lifetime speaking evaluations on signup
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                4 Criteria
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Fluency, Lexical, Grammar & Pronunciation bands
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                1 + 2 Min
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Authentic Part 2 cue card preparation & talk timers
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                Live Voice
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Real-time audio interview & verbatim transcripts
              </p>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400 mb-2">
                Platform Architecture
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                Every stage of IELTS Speaking preparation in one workspace.
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                  <Mic className="w-5 h-5 text-indigo-700 dark:text-indigo-400 mb-3" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Memory-Aware AI Examiner
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    Remembers details you already shared, asks relevant follow-up questions, and avoids interrupting during your speaking turns.
                  </p>
                </div>

                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                  <BarChart3 className="w-5 h-5 text-indigo-700 dark:text-indigo-400 mb-3" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Post-Test Band Diagnostics
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    Receives 0.5-increment band estimates for all four official criteria plus line-by-line grammar corrections and vocabulary upgrades.
                  </p>
                </div>

                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                  <BookOpen className="w-5 h-5 text-indigo-700 dark:text-indigo-400 mb-3" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Vocabulary & Grammar Labs
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    Practice academic collocations, phrasal verbs, tenses, and complex clauses with automatic weak-word notebook revision.
                  </p>
                </div>

                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                  <ShieldCheck className="w-5 h-5 text-indigo-700 dark:text-indigo-400 mb-3" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Permanent Candidate Archive
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    Every user receives a permanent IELTS ID, full transcript history, saved cue cards, and longitudinal band progress charts.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 overflow-hidden">
                <div className="h-60 overflow-hidden bg-slate-200 dark:bg-slate-800">
                  {!studyImgError ? (
                    <img
                      src="/src/assets/images/learning_centre_study_1797053701472.jpg"
                      alt="IELTS Speaking study notebook and acoustic headphones"
                      referrerPolicy="no-referrer"
                      onError={() => setStudyImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <BookOpen className="w-10 h-10 text-slate-400" />
                    </div>
                  )}
                </div>
                <div className="p-6">
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                    Learning Centre · Band 7.0 vs Band 8.5 Models
                  </p>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Compare how phrasing shifts between Band 7.0 and Band 8.5
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    Explore curated Part 1, Part 2 cue cards, and Part 3 banks with side-by-side model answers and collocation highlights.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works & Official Test Format */}
        <section id="format" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400 mb-2">
                How It Works
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                Structured like the real examination room.
              </h2>
              <div className="mt-8 space-y-6">
                {[
                  {
                    num: '01.',
                    title: 'Register & Receive Your IELTS ID',
                    desc: 'Verify your email and receive a permanent candidate identifier (such as IELTS-000001) with 10 free full speaking tests.',
                  },
                  {
                    num: '02.',
                    title: 'Enter the Live Voice or Transcript Studio',
                    desc: 'Select Full Mock Test or target Part 1, Part 2, or Part 3 individually with British or Australian examiner voices.',
                  },
                  {
                    num: '03.',
                    title: 'Complete Uninterrupted Turns',
                    desc: 'Speak naturally via microphone or real-time voice streaming while the examiner adapts follow-up questions to your responses.',
                  },
                  {
                    num: '04.',
                    title: 'Review 4-Criteria Assessment & Practice Weaknesses',
                    desc: 'Inspect estimated criterion bands, upgraded Band 8.5 phrasings, and drill weak vocabulary and grammar items.',
                  },
                ].map((step) => (
                  <div key={step.num} className="flex gap-4">
                    <span className="font-mono-tabular text-sm font-semibold text-indigo-700 dark:text-indigo-400 shrink-0 pt-0.5">
                      {step.num}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {step.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Part 1 · 4–5 Minutes · Introduction & Interview
                </p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Familiar Everyday Topics
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  The examiner confirms your name and asks natural questions on hometown, work, study, reading, or daily routines—adjusting follow-ups based on what you actually say.
                </p>
              </div>

              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Part 2 · 3–4 Minutes · Individual Long Turn
                </p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Cue Card with 1-Minute Prep Timer
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  You receive a structured topic card with four bullet prompts, a 60-second preparation countdown with private scratchpad notes, and a 1–2 minute speaking timer.
                </p>
              </div>

              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Part 3 · 4–5 Minutes · Two-Way Discussion
                </p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Abstract & Analytical Follow-Ups
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  Builds directly upon your Part 2 answer with deeper societal, policy, and comparative questions designed to test Band 7.5–9.0 reasoning.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400 mb-2">
                Transparent Plans
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Start with 10 free lifetime tests, upgrade when ready.
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                Approximate Pakistani Rupee pricing is computed dynamically at the current platform rate (1 USD ≈ PKR {rate.toFixed(2)}).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Free Plan */}
              <div className="p-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    For first-time candidates
                  </p>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mt-1">
                    Free Starter
                  </h3>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white">
                      $0
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      · Lifetime allowance
                    </span>
                  </div>
                  <ul className="mt-6 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                    <li>10 lifetime AI speaking tests (never expires)</li>
                    <li>Full Part 1, 2 & 3 mock assessments</li>
                    <li>4-criterion band estimates & transcripts</li>
                    <li>Vocabulary, Grammar & Learning Centre</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="mt-8 w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Start Free Practice
                </button>
              </div>

              {/* Monthly Plan */}
              <div className="p-7 rounded-2xl border-2 border-indigo-700 dark:border-indigo-500 bg-white dark:bg-slate-900 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                    For active exam preparation
                  </p>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mt-1">
                    Premium Monthly
                  </h3>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white">
                      $10
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      / 30 days · ≈ PKR {(monthlyPlan?.pricePkr ?? Math.round(10 * rate)).toLocaleString()}
                    </span>
                  </div>
                  <ul className="mt-6 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                    <li>Unlimited AI speaking tests for 30 days</li>
                    <li>Live real-time audio examiner sessions</li>
                    <li>Full grammar corrections & Band 8.5 rewrites</li>
                    <li>Premium member account status</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="mt-8 w-full py-2.5 px-4 rounded-lg bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-sm font-medium text-white transition-colors cursor-pointer"
                >
                  Choose Monthly Plan
                </button>
              </div>

              {/* Three-Month Plan */}
              <div className="p-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    For thorough 90-day mastery
                  </p>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mt-1">
                    Premium Three-Month
                  </h3>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white">
                      $30
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      / 90 days · ≈ PKR {(quarterlyPlan?.pricePkr ?? Math.round(30 * rate)).toLocaleString()}
                    </span>
                  </div>
                  <ul className="mt-6 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                    <li>Unlimited AI speaking tests for 90 days</li>
                    <li>Full longitudinal score comparisons</li>
                    <li>Priority manual receipt verification</li>
                    <li>All vocabulary, grammar & study plans</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="mt-8 w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Choose 3-Month Plan
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="max-w-4xl mx-auto px-6 py-16 lg:py-20">
          <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-8">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left py-1 cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-medium text-slate-900 dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              IELTS Speaking AI
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              AI band scores are diagnostic practice estimates and are not official IELTS results.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setLegalModal('contact')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Terms of Service
            </button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </div>
      </footer>

      {legalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 relative">
            <button
              type="button"
              onClick={() => setLegalModal(null)}
              aria-label="Close dialog"
              className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-3 capitalize">
              {legalModal === 'privacy'
                ? 'Privacy Policy'
                : legalModal === 'terms'
                  ? 'Terms of Service'
                  : 'Contact Support'}
            </h3>
            <div className="text-sm text-slate-600 dark:text-slate-300 space-y-3 leading-relaxed">
              {legalModal === 'privacy' && (
                <p>
                  IELTS Speaking AI stores your speaking transcripts, criterion feedback, vocabulary notebook, and payment verification screenshots privately per account. Payment receipts are strictly restricted to authorized Owner Admin verification and never shared publicly.
                </p>
              )}
              {legalModal === 'terms' && (
                <p>
                  Free accounts include exactly 10 lifetime speaking tests. Premium subscriptions ($10/30 days or $30/90 days) activate after manual payment verification and automatically revert to Free status upon expiry. AI scores are educational estimates, not official IELTS certifications.
                </p>
              )}
              {legalModal === 'contact' && (
                <p>
                  For account assistance, payment receipt inquiries, or technical support, sign in and open the floating HelpDesk widget at the bottom-right corner of the workspace, or email support@ieltsspeakingai.app.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
