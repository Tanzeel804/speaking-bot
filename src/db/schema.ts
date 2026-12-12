import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const idSequences = pgTable('id_sequences', {
  name: text('name').primaryKey(),
  value: integer('value').notNull().default(0),
});

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    ieltsId: text('ielts_id').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default(''),
    targetBand: real('target_band').notNull().default(7.5),
    role: text('role').notNull().default('student'), // 'student' | 'owner_admin'
    emailVerified: boolean('email_verified').notNull().default(false),
    isSuspended: boolean('is_suspended').notNull().default(false),
    freeTestsUsed: integer('free_tests_used').notNull().default(0),
    dailyGoalMinutes: integer('daily_goal_minutes').notNull().default(20),
    preferredAccent: text('preferred_accent').notNull().default('British'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('users_email_idx').on(table.email),
    index('users_ielts_id_idx').on(table.ieltsId),
  ],
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    plan: text('plan').notNull().default('free'), // 'free' | 'premium_monthly' | 'premium_quarterly'
    status: text('status').notNull().default('active'), // 'active' | 'expired' | 'cancelled'
    startsAt: timestamp('starts_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('subscriptions_user_idx').on(table.userId)],
);

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    plan: text('plan').notNull(), // 'premium_monthly' | 'premium_quarterly'
    amountUsd: integer('amount_usd').notNull(),
    amountPkr: integer('amount_pkr').notNull(),
    exchangeRateUsed: real('exchange_rate_used').notNull(),
    paymentMethod: text('payment_method').notNull(), // 'bank_transfer' | 'easypaisa' | 'jazzcash' | 'other'
    transactionId: text('transaction_id').notNull(),
    screenshotFilename: text('screenshot_filename').notNull(),
    screenshotMime: text('screenshot_mime').notNull(),
    screenshotSize: integer('screenshot_size').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
    rejectionReason: text('rejection_reason'),
    reviewedBy: integer('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('payments_user_idx').on(table.userId),
    index('payments_status_idx').on(table.status),
  ],
);

export const paymentAuditLogs = pgTable(
  'payment_audit_logs',
  {
    id: serial('id').primaryKey(),
    paymentId: integer('payment_id')
      .references(() => payments.id, { onDelete: 'cascade' })
      .notNull(),
    adminUserId: integer('admin_user_id')
      .references(() => users.id)
      .notNull(),
    action: text('action').notNull(), // 'approved' | 'rejected'
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('payment_audit_logs_payment_idx').on(table.paymentId)],
);

export const speakingSessions = pgTable(
  'speaking_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mode: text('mode').notNull(), // 'full_mock' | 'part_1' | 'part_2' | 'part_3'
    topic: text('topic').notNull(),
    cueCardJson: jsonb('cue_card_json').$type<{
      prompt: string;
      bullets: string[];
    } | null>(),
    status: text('status').notNull().default('in_progress'), // 'in_progress' | 'completed' | 'abandoned'
    currentPart: integer('current_part').notNull().default(1),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    isFreeCreditUsed: boolean('is_free_credit_used').notNull().default(false),
    examinerPersona: text('examiner_persona').notNull().default('Dr. Alistair Finch'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('speaking_sessions_user_idx').on(table.userId)],
);

export const speakingTurns = pgTable(
  'speaking_turns',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .references(() => speakingSessions.id, { onDelete: 'cascade' })
      .notNull(),
    part: integer('part').notNull(), // 1 | 2 | 3
    speaker: text('speaker').notNull(), // 'examiner' | 'candidate'
    text: text('text').notNull(),
    turnIndex: integer('turn_index').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('speaking_turns_session_idx').on(table.sessionId)],
);

export const assessmentResults = pgTable(
  'assessment_results',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .references(() => speakingSessions.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    overallBand: real('overall_band').notNull(),
    fluencyBand: real('fluency_band').notNull(),
    lexicalBand: real('lexical_band').notNull(),
    grammarBand: real('grammar_band').notNull(),
    pronunciationBand: real('pronunciation_band').notNull(),
    summaryFeedback: text('summary_feedback').notNull(),
    fluencyFeedback: text('fluency_feedback').notNull(),
    lexicalFeedback: text('lexical_feedback').notNull(),
    grammarFeedback: text('grammar_feedback').notNull(),
    pronunciationFeedback: text('pronunciation_feedback').notNull(),
    grammarCorrectionsJson: jsonb('grammar_corrections_json')
      .$type<Array<{ original: string; corrected: string; explanation: string }>>()
      .notNull(),
    vocabularySuggestionsJson: jsonb('vocabulary_suggestions_json')
      .$type<Array<{ basic: string; upgraded: string; example: string }>>()
      .notNull(),
    improvedSampleAnswersJson: jsonb('improved_sample_answers_json')
      .$type<Array<{ question: string; improvedAnswer: string; targetBand: string }>>()
      .notNull(),
    strengthsJson: jsonb('strengths_json').$type<string[]>().notNull(),
    weaknessesJson: jsonb('weaknesses_json').$type<string[]>().notNull(),
    studyRecommendationsJson: jsonb('study_recommendations_json').$type<string[]>().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('assessment_results_user_idx').on(table.userId)],
);

export const learningQuestions = pgTable('learning_questions', {
  id: serial('id').primaryKey(),
  part: integer('part').notNull(), // 1 | 2 | 3
  topic: text('topic').notNull(),
  prompt: text('prompt').notNull(),
  bulletPointsJson: jsonb('bullet_points_json').$type<string[] | null>(),
  followUpsJson: jsonb('follow_ups_json').$type<string[] | null>(),
  sampleBand7: text('sample_band_7').notNull(),
  sampleBand85: text('sample_band_85').notNull(),
  keyVocabularyJson: jsonb('key_vocabulary_json').$type<string[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const savedQuestions = pgTable(
  'saved_questions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id').references(() => learningQuestions.id, {
      onDelete: 'cascade',
    }),
    customPrompt: text('custom_prompt'),
    part: integer('part').notNull().default(1),
    topic: text('topic').notNull().default('General'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('saved_questions_user_idx').on(table.userId)],
);

export const vocabularyItems = pgTable('vocabulary_items', {
  id: serial('id').primaryKey(),
  word: text('word').notNull().unique(),
  phonetic: text('phonetic').notNull(),
  partOfSpeech: text('part_of_speech').notNull(),
  category: text('category').notNull(),
  bandLevel: text('band_level').notNull().default('Band 7.5+'),
  meaning: text('meaning').notNull(),
  synonymsJson: jsonb('synonyms_json').$type<string[]>().notNull(),
  antonymsJson: jsonb('antonyms_json').$type<string[]>().notNull(),
  collocationsJson: jsonb('collocations_json').$type<string[]>().notNull(),
  exampleSentence: text('example_sentence').notNull(),
  fillBlankPrompt: text('fill_blank_prompt').notNull(),
  fillBlankAnswer: text('fill_blank_answer').notNull(),
});

export const vocabularyProgress = pgTable(
  'vocabulary_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    vocabId: integer('vocab_id')
      .references(() => vocabularyItems.id, { onDelete: 'cascade' })
      .notNull(),
    isSaved: boolean('is_saved').notNull().default(false),
    status: text('status').notNull().default('learning'), // 'learning' | 'weak' | 'mastered'
    correctCount: integer('correct_count').notNull().default(0),
    incorrectCount: integer('incorrect_count').notNull().default(0),
    lastReviewedAt: timestamp('last_reviewed_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('vocab_progress_user_vocab_idx').on(table.userId, table.vocabId),
  ],
);

export const grammarExercises = pgTable('grammar_exercises', {
  id: serial('id').primaryKey(),
  topic: text('topic').notNull(),
  exerciseType: text('exercise_type').notNull(), // 'mcq' | 'error_correction'
  question: text('question').notNull(),
  optionsJson: jsonb('options_json').$type<string[]>().notNull(),
  correctAnswer: text('correct_answer').notNull(),
  explanation: text('explanation').notNull(),
  bandTip: text('band_tip').notNull(),
});

export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    quizType: text('quiz_type').notNull(), // 'vocabulary' | 'grammar'
    topic: text('topic').notNull(),
    score: integer('score').notNull(),
    total: integer('total').notNull(),
    detailsJson: jsonb('details_json')
      .$type<Array<{ questionId: number; prompt: string; userAnswer: string; correctAnswer: string; isCorrect: boolean }>>()
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('quiz_attempts_user_idx').on(table.userId)],
);

export const supportConversations = pgTable(
  'support_conversations',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    subject: text('subject').notNull().default('Platform Support'),
    status: text('status').notNull().default('open'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('support_conversations_user_idx').on(table.userId)],
);

export const supportMessages = pgTable(
  'support_messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => supportConversations.id, { onDelete: 'cascade' })
      .notNull(),
    sender: text('sender').notNull(), // 'user' | 'assistant'
    message: text('message').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('support_messages_conv_idx').on(table.conversationId)],
);

export const emailNotifications = pgTable(
  'email_notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(), // 'welcome_verification' | 'payment_approved' | 'payment_rejected'
    subject: text('subject').notNull(),
    bodyHtml: text('body_html').notNull(),
    deliveryStatus: text('delivery_status').notNull().default('recorded'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('email_notifications_user_idx').on(table.userId)],
);
