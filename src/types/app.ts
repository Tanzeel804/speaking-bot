export type NavSection =
  | 'dashboard'
  | 'practice'
  | 'history'
  | 'vocabulary'
  | 'grammar'
  | 'learning'
  | 'billing'
  | 'settings'
  | 'admin';

export interface UserProfile {
  id: number;
  ieltsId: string;
  email: string;
  fullName: string;
  targetBand: number;
  role: 'student' | 'owner_admin';
  emailVerified: boolean;
  isSuspended: boolean;
  freeTestsUsed: number;
  freeTestsRemaining: number;
  dailyGoalMinutes: number;
  preferredAccent: string;
  createdAt: string;
}

export interface SubscriptionInfo {
  plan: 'free' | 'premium_monthly' | 'premium_quarterly';
  status: 'active' | 'expired' | 'cancelled';
  isPremium: boolean;
  expiresAt: string | null;
}

export interface EmailNotificationItem {
  id: number;
  type: string;
  subject: string;
  bodyHtml: string;
  deliveryStatus: string;
  createdAt: string;
}

export interface AssessmentResult {
  id: number;
  sessionId: number;
  overallBand: number;
  fluencyBand: number;
  lexicalBand: number;
  grammarBand: number;
  pronunciationBand: number;
  summaryFeedback: string;
  fluencyFeedback: string;
  lexicalFeedback: string;
  grammarFeedback: string;
  pronunciationFeedback: string;
  grammarCorrectionsJson: Array<{
    original: string;
    corrected: string;
    explanation: string;
  }>;
  vocabularySuggestionsJson: Array<{
    basic: string;
    upgraded: string;
    example: string;
  }>;
  improvedSampleAnswersJson: Array<{
    question: string;
    improvedAnswer: string;
    targetBand: string;
  }>;
  strengthsJson: string[];
  weaknessesJson: string[];
  studyRecommendationsJson: string[];
  createdAt: string;
}

export interface SpeakingSession {
  id: number;
  mode: 'full_mock' | 'part_1' | 'part_2' | 'part_3';
  topic: string;
  cueCardJson: { prompt: string; bullets: string[] } | null;
  status: 'in_progress' | 'completed' | 'abandoned';
  currentPart: number;
  durationSeconds: number;
  isFreeCreditUsed: boolean;
  examinerPersona: string;
  startedAt: string;
  completedAt: string | null;
  assessment?: AssessmentResult | null;
}

export interface SpeakingTurn {
  id: number;
  sessionId: number;
  part: number;
  speaker: 'examiner' | 'candidate';
  text: string;
  turnIndex: number;
  createdAt: string;
}

export interface VocabularyItem {
  id: number;
  word: string;
  phonetic: string;
  partOfSpeech: string;
  category: string;
  bandLevel: string;
  meaning: string;
  synonymsJson: string[];
  antonymsJson: string[];
  collocationsJson: string[];
  exampleSentence: string;
  fillBlankPrompt: string;
  fillBlankAnswer: string;
  progress: {
    isSaved: boolean;
    status: 'learning' | 'weak' | 'mastered';
    correctCount: number;
    incorrectCount: number;
  } | null;
}

export interface GrammarExercise {
  id: number;
  topic: string;
  exerciseType: 'mcq' | 'error_correction';
  question: string;
  optionsJson: string[];
  correctAnswer: string;
  explanation: string;
  bandTip: string;
}

export interface LearningQuestion {
  id: number;
  part: number;
  topic: string;
  prompt: string;
  bulletPointsJson: string[] | null;
  followUpsJson: string[] | null;
  sampleBand7: string;
  sampleBand85: string;
  keyVocabularyJson: string[];
}

export interface SavedQuestion {
  id: number;
  questionId: number | null;
  customPrompt: string | null;
  part: number;
  topic: string;
  notes: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  plan: 'premium_monthly' | 'premium_quarterly';
  amountUsd: number;
  amountPkr: number;
  exchangeRateUsed: number;
  paymentMethod: string;
  transactionId: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  userIeltsId?: string;
  userEmail?: string;
  userName?: string;
  auditLogs?: Array<{
    id: number;
    action: string;
    note: string | null;
    createdAt: string;
  }>;
}

export interface PaymentInstructions {
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  easypaisa: string;
  jazzcash: string;
  instructions: string;
}

export interface PublicPricingData {
  exchangeRate: number;
  plans: Array<{
    id: string;
    name: string;
    priceUsd: number;
    pricePkr: number;
    durationLabel: string;
    limitLabel: string;
  }>;
  paymentInstructions: PaymentInstructions;
}
