import express from 'express';
import fs from 'fs';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  assessmentResults,
  emailNotifications,
  grammarExercises,
  learningQuestions,
  paymentAuditLogs,
  payments,
  platformSettings,
  quizAttempts,
  savedQuestions,
  speakingSessions,
  speakingTurns,
  subscriptions,
  supportConversations,
  supportMessages,
  users,
  vocabularyItems,
  vocabularyProgress,
} from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';
import {
  getEffectiveSubscription,
  getOrCreateUser,
  getPlatformSettingsMap,
  hasAnyOwnerAdmin,
  searchUsersAdmin,
} from '../db/users.ts';
import {
  evaluateSpeakingTranscript,
  generateExaminerReply,
  generateHelpDeskReply,
  generateSpeechWav,
  transcribeAudioBase64,
} from '../lib/gemini.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { createRateLimiter } from './rateLimit.ts';
import {
  paymentScreenshotUpload,
  resolveConfinedScreenshotPath,
} from './uploads.ts';

export const apiRouter = express.Router();

const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 40,
  keyPrefix: 'ai',
});

const paymentLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'payment',
});

const FREE_LIFETIME_TEST_LIMIT = 10;

async function syncRequestUser(req: AuthRequest) {
  await ensureSeeded();
  const decoded = req.user!;
  return getOrCreateUser({
    uid: decoded.uid,
    email: decoded.email ?? '',
    emailVerified: Boolean(decoded.email_verified),
    fullName: typeof decoded.name === 'string' ? decoded.name : undefined,
  });
}

function requireVerifiedAndActive(user: typeof users.$inferSelect, res: express.Response): boolean {
  if (user.isSuspended) {
    res.status(403).json({
      error: 'ACCOUNT_SUSPENDED',
      message: 'Your account has been suspended by an administrator. Contact HelpDesk for review.',
    });
    return false;
  }
  if (!user.emailVerified) {
    res.status(403).json({
      error: 'EMAIL_NOT_VERIFIED',
      message: 'Please verify your email address before accessing IELTS practice and billing features.',
    });
    return false;
  }
  return true;
}

const requireAdmin = async (
  req: AuthRequest,
  res: express.Response,
  next: express.NextFunction,
): Promise<void> => {
  try {
    const dbUser = await syncRequestUser(req);
    if (dbUser.role !== 'owner_admin') {
      res.status(403).json({ error: 'Forbidden: Owner Admin access required.' });
      return;
    }
    (req as AuthRequest & { dbUser?: typeof users.$inferSelect }).dbUser = dbUser;
    next();
  } catch (err) {
    console.error('Admin check error:', err);
    res.status(500).json({ error: 'Failed to verify administrator permissions.' });
  }
};

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true });
});

apiRouter.get('/public/pricing', async (_req, res) => {
  try {
    await ensureSeeded();
    const settings = await getPlatformSettingsMap();
    const rate = Number.parseFloat(settings['usd_to_pkr_rate'] || '278.5') || 278.5;
    res.json({
      exchangeRate: rate,
      plans: [
        {
          id: 'free',
          name: 'Free Starter',
          priceUsd: 0,
          pricePkr: 0,
          durationLabel: 'Lifetime',
          limitLabel: '10 lifetime speaking tests',
        },
        {
          id: 'premium_monthly',
          name: 'Premium Monthly',
          priceUsd: 10,
          pricePkr: Math.round(10 * rate),
          durationLabel: '30 days',
          limitLabel: 'Unlimited speaking tests',
        },
        {
          id: 'premium_quarterly',
          name: 'Premium Three-Month',
          priceUsd: 30,
          pricePkr: Math.round(30 * rate),
          durationLabel: '90 days',
          limitLabel: 'Unlimited speaking tests',
        },
      ],
      paymentInstructions: {
        bankName: settings['payment_bank_name'] || '',
        accountTitle: settings['payment_account_title'] || '',
        accountNumber: settings['payment_account_number'] || '',
        easypaisa: settings['payment_easypaisa'] || '',
        jazzcash: settings['payment_jazzcash'] || '',
        instructions: settings['payment_instructions'] || '',
      },
    });
  } catch (error) {
    console.error('Public pricing error:', error);
    res.status(500).json({ error: 'Failed to load pricing details.' });
  }
});

apiRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    const sub = await getEffectiveSubscription(dbUser.id);
    const anyAdmin = await hasAnyOwnerAdmin();
    const notifications = await db
      .select()
      .from(emailNotifications)
      .where(eq(emailNotifications.userId, dbUser.id))
      .orderBy(desc(emailNotifications.createdAt))
      .limit(10);

    res.json({
      user: {
        id: dbUser.id,
        ieltsId: dbUser.ieltsId,
        email: dbUser.email,
        fullName: dbUser.fullName,
        targetBand: dbUser.targetBand,
        role: dbUser.role,
        emailVerified: dbUser.emailVerified,
        isSuspended: dbUser.isSuspended,
        freeTestsUsed: dbUser.freeTestsUsed,
        freeTestsRemaining: Math.max(0, FREE_LIFETIME_TEST_LIMIT - dbUser.freeTestsUsed),
        dailyGoalMinutes: dbUser.dailyGoalMinutes,
        preferredAccent: dbUser.preferredAccent,
        createdAt: dbUser.createdAt,
      },
      subscription: sub,
      canClaimInitialAdmin: !anyAdmin && !process.env.OWNER_ADMIN_EMAIL && dbUser.emailVerified,
      notifications,
    });
  } catch (error) {
    console.error('GET /api/me failed:', error);
    res.status(500).json({ error: 'Failed to load account profile.' });
  }
});

apiRouter.patch('/me/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    const { fullName, targetBand, dailyGoalMinutes, preferredAccent } = req.body as {
      fullName?: string;
      targetBand?: number;
      dailyGoalMinutes?: number;
      preferredAccent?: string;
    };

    const nextName =
      typeof fullName === 'string' && fullName.trim().length > 0
        ? fullName.trim().slice(0, 80)
        : dbUser.fullName;
    const nextBand =
      typeof targetBand === 'number' && targetBand >= 4 && targetBand <= 9
        ? Math.round(targetBand * 2) / 2
        : dbUser.targetBand;
    const nextGoal =
      typeof dailyGoalMinutes === 'number' && dailyGoalMinutes >= 5 && dailyGoalMinutes <= 180
        ? Math.round(dailyGoalMinutes)
        : dbUser.dailyGoalMinutes;
    const nextAccent =
      preferredAccent === 'British' || preferredAccent === 'Australian' || preferredAccent === 'North American'
        ? preferredAccent
        : dbUser.preferredAccent;

    const [updated] = await db
      .update(users)
      .set({
        fullName: nextName,
        targetBand: nextBand,
        dailyGoalMinutes: nextGoal,
        preferredAccent: nextAccent,
        updatedAt: new Date(),
      })
      .where(eq(users.id, dbUser.id))
      .returning();

    res.json({ user: updated });
  } catch (error) {
    console.error('PATCH /api/me/profile failed:', error);
    res.status(500).json({ error: 'Failed to update profile settings.' });
  }
});

apiRouter.post('/me/claim-admin', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!dbUser.emailVerified) {
      res.status(403).json({ error: 'Verified email required to claim Owner Admin.' });
      return;
    }
    if (process.env.OWNER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Owner Admin is configured via server environment.' });
      return;
    }

    const claimed = await db.transaction(async (tx) => {
      const existingAdmins = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'owner_admin'))
        .limit(1);

      if (existingAdmins.length > 0) {
        return null;
      }

      const [promoted] = await tx
        .update(users)
        .set({ role: 'owner_admin', updatedAt: new Date() })
        .where(eq(users.id, dbUser.id))
        .returning();
      return promoted;
    });

    if (!claimed) {
      res.status(409).json({ error: 'An Owner Admin has already been assigned for this platform.' });
      return;
    }

    res.json({ user: claimed });
  } catch (error) {
    console.error('Claim admin error:', error);
    res.status(500).json({ error: 'Failed to claim Owner Admin role.' });
  }
});

apiRouter.get('/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const sub = await getEffectiveSubscription(dbUser.id);
    const sessions = await db
      .select()
      .from(speakingSessions)
      .where(eq(speakingSessions.userId, dbUser.id))
      .orderBy(desc(speakingSessions.startedAt))
      .limit(20);

    const assessments = await db
      .select()
      .from(assessmentResults)
      .where(eq(assessmentResults.userId, dbUser.id))
      .orderBy(desc(assessmentResults.createdAt))
      .limit(20);

    const assessmentBySession = new Map<number, typeof assessmentResults.$inferSelect>();
    for (const a of assessments) {
      assessmentBySession.set(a.sessionId, a);
    }

    const recentSessions = sessions.slice(0, 8).map((s) => ({
      ...s,
      assessment: assessmentBySession.get(s.id) ?? null,
    }));

    const completedAssessments = [...assessments].reverse();
    const latestAssessment = assessments[0] ?? null;

    const avgBand =
      assessments.length > 0
        ? Math.round(
            (assessments.reduce((acc, a) => acc + a.overallBand, 0) / assessments.length) * 2,
          ) / 2
        : null;

    const vocabStats = await db
      .select()
      .from(vocabularyProgress)
      .where(eq(vocabularyProgress.userId, dbUser.id));

    const recentQuizzes = await db
      .select()
      .from(quizAttempts)
      .where(eq(quizAttempts.userId, dbUser.id))
      .orderBy(desc(quizAttempts.createdAt))
      .limit(10);

    const vocabAttempts = recentQuizzes.filter((q) => q.quizType === 'vocabulary');
    const grammarAttempts = recentQuizzes.filter((q) => q.quizType === 'grammar');

    const totalCompletedTests = sessions.filter((s) => s.status === 'completed').length;
    const todayMinutes = sessions
      .filter((s) => {
        const d = new Date(s.startedAt);
        const now = new Date();
        return (
          d.getUTCFullYear() === now.getUTCFullYear() &&
          d.getUTCMonth() === now.getUTCMonth() &&
          d.getUTCDate() === now.getUTCDate()
        );
      })
      .reduce((acc, s) => acc + Math.max(1, Math.round(s.durationSeconds / 60)), 0);

    res.json({
      stats: {
        currentEstimatedBand: latestAssessment?.overallBand ?? avgBand,
        averageBand: avgBand,
        totalTestsCompleted: totalCompletedTests,
        freeTestsUsed: dbUser.freeTestsUsed,
        freeTestsRemaining: Math.max(0, FREE_LIFETIME_TEST_LIMIT - dbUser.freeTestsUsed),
        dailyGoalMinutes: dbUser.dailyGoalMinutes,
        todayPracticeMinutes: todayMinutes,
        vocabSavedCount: vocabStats.filter((v) => v.isSaved).length,
        vocabMasteredCount: vocabStats.filter((v) => v.status === 'mastered').length,
        vocabWeakCount: vocabStats.filter((v) => v.status === 'weak').length,
        grammarAccuracyPct:
          grammarAttempts.length > 0
            ? Math.round(
                (grammarAttempts.reduce((a, b) => a + b.score, 0) /
                  Math.max(1, grammarAttempts.reduce((a, b) => a + b.total, 0))) *
                  100,
              )
            : 0,
        vocabAccuracyPct:
          vocabAttempts.length > 0
            ? Math.round(
                (vocabAttempts.reduce((a, b) => a + b.score, 0) /
                  Math.max(1, vocabAttempts.reduce((a, b) => a + b.total, 0))) *
                  100,
              )
            : 0,
      },
      subscription: sub,
      recentSessions,
      bandSeries: completedAssessments.map((a, idx) => ({
        index: idx + 1,
        date: a.createdAt,
        overall: a.overallBand,
        fluency: a.fluencyBand,
        lexical: a.lexicalBand,
        grammar: a.grammarBand,
        pronunciation: a.pronunciationBand,
      })),
      strengths: latestAssessment?.strengthsJson ?? [],
      weaknesses: latestAssessment?.weaknessesJson ?? [],
    });
  } catch (error) {
    console.error('Dashboard load error:', error);
    res.status(500).json({ error: 'Failed to load dashboard overview.' });
  }
});

// ========================
// SPEAKING EXAMINER ROUTES
// ========================
apiRouter.post('/speaking/start', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const { mode = 'full_mock', topic, examinerPersona } = req.body as {
      mode?: 'full_mock' | 'part_1' | 'part_2' | 'part_3';
      topic?: string;
      examinerPersona?: string;
    };

    if (!['full_mock', 'part_1', 'part_2', 'part_3'].includes(mode)) {
      res.status(400).json({ error: 'Invalid speaking test mode.' });
      return;
    }

    const sub = await getEffectiveSubscription(dbUser.id);

    // Pick a Part 2 cue card from DB for Part 2 / Full Mock
    const part2Cards = await db
      .select()
      .from(learningQuestions)
      .where(eq(learningQuestions.part, 2));
    const chosenCard =
      part2Cards.length > 0
        ? part2Cards[Math.floor(Math.random() * part2Cards.length)]
        : null;

    const chosenTopic = topic?.trim() || chosenCard?.topic || 'Education, Work & Everyday Life';
    const persona =
      examinerPersona ||
      (dbUser.preferredAccent === 'Australian'
        ? 'Dr. Claire Bennett'
        : 'Dr. Alistair Finch');

    const cueCard =
      mode === 'part_2' || mode === 'full_mock'
        ? {
            prompt:
              chosenCard?.prompt ||
              'Describe a skill you learned outside of a traditional classroom.',
            bullets: chosenCard?.bulletPointsJson || [
              'What the skill was and when you learned it',
              'How you went about practicing it',
              'What challenges you encountered',
              'And explain why it remains useful to you today',
            ],
          }
        : null;

    // Atomic server-enforced limit check and credit deduction inside PostgreSQL transaction
    const txResult = await db.transaction(async (tx) => {
      const [lockedUser] = await tx
        .select()
        .from(users)
        .where(eq(users.id, dbUser.id))
        .for('update');

      if (!sub.isPremium && lockedUser.freeTestsUsed >= FREE_LIFETIME_TEST_LIMIT) {
        return { limitReached: true as const };
      }

      // Reasonable anti-abuse limit for unlimited premium: max 30 tests in 24h
      if (sub.isPremium) {
        const recentCountRes = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(speakingSessions)
          .where(
            and(
              eq(speakingSessions.userId, lockedUser.id),
              sql`${speakingSessions.startedAt} > now() - interval '24 hours'`,
            ),
          );
        if ((recentCountRes[0]?.count ?? 0) >= 30) {
          return { fairUseLimit: true as const };
        }
      } else {
        await tx
          .update(users)
          .set({
            freeTestsUsed: sql`${users.freeTestsUsed} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(users.id, lockedUser.id));
      }

      const initialPart =
        mode === 'part_2' ? 2 : mode === 'part_3' ? 3 : 1;

      const [session] = await tx
        .insert(speakingSessions)
        .values({
          userId: lockedUser.id,
          mode,
          topic: chosenTopic,
          cueCardJson: cueCard,
          status: 'in_progress',
          currentPart: initialPart,
          isFreeCreditUsed: !sub.isPremium,
          examinerPersona: persona,
        })
        .returning();

      return { limitReached: false as const, session };
    });

    if ('limitReached' in txResult && txResult.limitReached) {
      res.status(402).json({
        error: 'FREE_LIMIT_REACHED',
        message:
          'You have completed all 10 lifetime free speaking tests. Upgrade to Premium Monthly ($10) or Three-Month ($30) to continue.',
      });
      return;
    }

    if ('fairUseLimit' in txResult && txResult.fairUseLimit) {
      res.status(429).json({
        error: 'FAIR_USE_LIMIT',
        message: 'Daily fair-use cap of 30 mock tests reached. Please resume tomorrow.',
      });
      return;
    }

    const session = txResult.session;
    const candidateName = dbUser.fullName || 'Candidate';

    let openingLine = '';
    if (mode === 'full_mock') {
      openingLine = `Good day. My name is ${persona}, and I will be your IELTS Speaking examiner today. Could you tell me your full name and what you would like me to call you?`;
    } else if (mode === 'part_1') {
      openingLine = `Welcome to Part 1 practice. Let us begin with a familiar topic: ${chosenTopic}. Where are you currently living, and what do you enjoy most about your neighbourhood?`;
    } else if (mode === 'part_2') {
      openingLine = `Welcome to Part 2. I am going to give you a topic card: "${cueCard?.prompt}". You have one minute to prepare your notes, and then please speak for one to two minutes.`;
    } else {
      openingLine = `Welcome to Part 3 analytical discussion on ${chosenTopic}. To start, how have public expectations around this topic shifted over the past decade?`;
    }

    const [firstTurn] = await db
      .insert(speakingTurns)
      .values({
        sessionId: session.id,
        part: session.currentPart,
        speaker: 'examiner',
        text: openingLine,
        turnIndex: 1,
      })
      .returning();

    let audioBase64: string | null = null;
    try {
      const voiceName = dbUser.preferredAccent === 'Australian' ? 'Kore' : 'Charon';
      audioBase64 = await generateSpeechWav(openingLine, voiceName);
    } catch (ttsErr) {
      console.warn('TTS optional audio generation skipped:', ttsErr);
    }

    res.json({
      session,
      initialTurn: firstTurn,
      audioBase64,
      candidateName,
      freeTestsRemaining: Math.max(
        0,
        FREE_LIFETIME_TEST_LIMIT - (dbUser.freeTestsUsed + (!sub.isPremium ? 1 : 0)),
      ),
    });
  } catch (error) {
    console.error('Start speaking session failed:', error);
    res.status(500).json({ error: 'Failed to start speaking session.' });
  }
});

apiRouter.post('/speaking/transcribe', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const { audioBase64, mimeType = 'audio/webm' } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ error: 'Missing audio payload.' });
      return;
    }

    const transcript = await transcribeAudioBase64(audioBase64, mimeType);
    res.json({ transcript });
  } catch (error) {
    console.error('Audio transcription failed:', error);
    res.status(500).json({ error: 'Failed to transcribe voice audio.' });
  }
});

apiRouter.post('/speaking/tts', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const { text } = req.body as { text?: string };
    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const voiceName = dbUser.preferredAccent === 'Australian' ? 'Kore' : 'Charon';
    const audioBase64 = await generateSpeechWav(text.trim(), voiceName);
    res.json({ audioBase64 });
  } catch (error) {
    console.error('TTS generation failed:', error);
    res.status(500).json({ error: 'Failed to synthesize examiner speech.' });
  }
});

apiRouter.post('/speaking/:id/turn', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const sessionId = Number(req.params.id);
    if (!Number.isInteger(sessionId)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }

    const [session] = await db
      .select()
      .from(speakingSessions)
      .where(and(eq(speakingSessions.id, sessionId), eq(speakingSessions.userId, dbUser.id)))
      .limit(1);

    if (!session) {
      res.status(404).json({ error: 'Speaking session not found.' });
      return;
    }
    if (session.status === 'completed') {
      res.status(400).json({ error: 'This speaking session is already completed.' });
      return;
    }

    const { text, partOverride } = req.body as { text?: string; partOverride?: number };
    const candidateText = text?.trim();
    if (!candidateText) {
      res.status(400).json({ error: 'Candidate answer cannot be empty.' });
      return;
    }

    const existingTurns = await db
      .select()
      .from(speakingTurns)
      .where(eq(speakingTurns.sessionId, sessionId))
      .orderBy(speakingTurns.turnIndex);

    const activePart =
      partOverride && [1, 2, 3].includes(partOverride) ? partOverride : session.currentPart;

    const nextIndex = (existingTurns[existingTurns.length - 1]?.turnIndex ?? 0) + 1;

    await db.insert(speakingTurns).values({
      sessionId,
      part: activePart,
      speaker: 'candidate',
      text: candidateText,
      turnIndex: nextIndex,
    });

    const examinerOutput = await generateExaminerReply({
      mode: session.mode as 'full_mock' | 'part_1' | 'part_2' | 'part_3',
      currentPart: activePart,
      topic: session.topic,
      cueCard: session.cueCardJson,
      candidateName: dbUser.fullName || 'Candidate',
      examinerPersona: session.examinerPersona,
      history: existingTurns.map((t) => ({
        part: t.part,
        speaker: t.speaker as 'examiner' | 'candidate',
        text: t.text,
      })),
      candidateMessage: candidateText,
    });

    const [examinerTurn] = await db
      .insert(speakingTurns)
      .values({
        sessionId,
        part: examinerOutput.nextPart,
        speaker: 'examiner',
        text: examinerOutput.examinerReply,
        turnIndex: nextIndex + 1,
      })
      .returning();

    await db
      .update(speakingSessions)
      .set({ currentPart: examinerOutput.nextPart })
      .where(eq(speakingSessions.id, sessionId));

    let audioBase64: string | null = null;
    try {
      const voiceName = dbUser.preferredAccent === 'Australian' ? 'Kore' : 'Charon';
      audioBase64 = await generateSpeechWav(examinerOutput.examinerReply, voiceName);
    } catch (ttsErr) {
      console.warn('TTS optional turn audio failed:', ttsErr);
    }

    res.json({
      examinerTurn,
      nextPart: examinerOutput.nextPart,
      shouldConclude: examinerOutput.shouldConclude,
      cueCard: session.cueCardJson,
      audioBase64,
    });
  } catch (error) {
    console.error('Speaking turn failed:', error);
    res.status(500).json({ error: 'Failed to process examiner turn.' });
  }
});

apiRouter.post('/speaking/:id/complete', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const sessionId = Number(req.params.id);
    if (!Number.isInteger(sessionId)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }

    const [session] = await db
      .select()
      .from(speakingSessions)
      .where(and(eq(speakingSessions.id, sessionId), eq(speakingSessions.userId, dbUser.id)))
      .limit(1);

    if (!session) {
      res.status(404).json({ error: 'Speaking session not found.' });
      return;
    }

    const existingAssessment = await db
      .select()
      .from(assessmentResults)
      .where(eq(assessmentResults.sessionId, sessionId))
      .limit(1);

    if (existingAssessment.length > 0) {
      res.json({ session, assessment: existingAssessment[0] });
      return;
    }

    const turns = await db
      .select()
      .from(speakingTurns)
      .where(eq(speakingTurns.sessionId, sessionId))
      .orderBy(speakingTurns.turnIndex);

    const candidateTurns = turns.filter((t) => t.speaker === 'candidate');
    if (candidateTurns.length === 0) {
      res.status(400).json({
        error: 'Please record or submit at least one spoken response before completing assessment.',
      });
      return;
    }

    const { durationSeconds = 120 } = req.body as { durationSeconds?: number };

    const evaluation = await evaluateSpeakingTranscript(
      session.mode,
      session.topic,
      turns.map((t) => ({ part: t.part, speaker: t.speaker, text: t.text })),
    );

    const [savedAssessment] = await db
      .insert(assessmentResults)
      .values({
        sessionId,
        userId: dbUser.id,
        overallBand: evaluation.overallBand,
        fluencyBand: evaluation.fluencyBand,
        lexicalBand: evaluation.lexicalBand,
        grammarBand: evaluation.grammarBand,
        pronunciationBand: evaluation.pronunciationBand,
        summaryFeedback: evaluation.summaryFeedback,
        fluencyFeedback: evaluation.fluencyFeedback,
        lexicalFeedback: evaluation.lexicalFeedback,
        grammarFeedback: evaluation.grammarFeedback,
        pronunciationFeedback: evaluation.pronunciationFeedback,
        grammarCorrectionsJson: evaluation.grammarCorrections,
        vocabularySuggestionsJson: evaluation.vocabularySuggestions,
        improvedSampleAnswersJson: evaluation.improvedSampleAnswers,
        strengthsJson: evaluation.strengths,
        weaknessesJson: evaluation.weaknesses,
        studyRecommendationsJson: evaluation.studyRecommendations,
      })
      .returning();

    const [updatedSession] = await db
      .update(speakingSessions)
      .set({
        status: 'completed',
        durationSeconds: Math.max(10, Math.round(durationSeconds)),
        completedAt: new Date(),
      })
      .where(eq(speakingSessions.id, sessionId))
      .returning();

    res.json({ session: updatedSession, assessment: savedAssessment });
  } catch (error) {
    console.error('Complete speaking assessment failed:', error);
    res.status(500).json({ error: 'Failed to generate IELTS band assessment.' });
  }
});

apiRouter.get('/speaking/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const sessions = await db
      .select()
      .from(speakingSessions)
      .where(eq(speakingSessions.userId, dbUser.id))
      .orderBy(desc(speakingSessions.startedAt));

    const results = await db
      .select()
      .from(assessmentResults)
      .where(eq(assessmentResults.userId, dbUser.id));

    const resultMap = new Map<number, typeof assessmentResults.$inferSelect>();
    for (const r of results) {
      resultMap.set(r.sessionId, r);
    }

    res.json({
      sessions: sessions.map((s) => ({
        ...s,
        assessment: resultMap.get(s.id) ?? null,
      })),
    });
  } catch (error) {
    console.error('Fetch history error:', error);
    res.status(500).json({ error: 'Failed to load test history.' });
  }
});

apiRouter.get('/speaking/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const sessionId = Number(req.params.id);
    if (!Number.isInteger(sessionId)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }

    const [session] = await db
      .select()
      .from(speakingSessions)
      .where(and(eq(speakingSessions.id, sessionId), eq(speakingSessions.userId, dbUser.id)))
      .limit(1);

    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }

    const turns = await db
      .select()
      .from(speakingTurns)
      .where(eq(speakingTurns.sessionId, sessionId))
      .orderBy(speakingTurns.turnIndex);

    const [assessment] = await db
      .select()
      .from(assessmentResults)
      .where(eq(assessmentResults.sessionId, sessionId))
      .limit(1);

    res.json({ session, turns, assessment: assessment ?? null });
  } catch (error) {
    console.error('Fetch session detail failed:', error);
    res.status(500).json({ error: 'Failed to load session transcript.' });
  }
});

// ========================
// VOCABULARY LEARNING CENTRE
// ========================
apiRouter.get('/vocabulary', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const items = await db.select().from(vocabularyItems).orderBy(vocabularyItems.id);
    const progress = await db
      .select()
      .from(vocabularyProgress)
      .where(eq(vocabularyProgress.userId, dbUser.id));

    const progressMap = new Map<number, typeof vocabularyProgress.$inferSelect>();
    for (const p of progress) {
      progressMap.set(p.vocabId, p);
    }

    const attempts = await db
      .select()
      .from(quizAttempts)
      .where(and(eq(quizAttempts.userId, dbUser.id), eq(quizAttempts.quizType, 'vocabulary')))
      .orderBy(desc(quizAttempts.createdAt))
      .limit(10);

    res.json({
      items: items.map((item) => ({
        ...item,
        progress: progressMap.get(item.id) ?? null,
      })),
      attempts,
    });
  } catch (error) {
    console.error('Fetch vocabulary failed:', error);
    res.status(500).json({ error: 'Failed to load vocabulary centre.' });
  }
});

apiRouter.post('/vocabulary/save', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const { vocabId, isSaved } = req.body as { vocabId?: number; isSaved?: boolean };
    if (!vocabId || !Number.isInteger(vocabId)) {
      res.status(400).json({ error: 'Invalid vocabulary item ID.' });
      return;
    }

    const [row] = await db
      .insert(vocabularyProgress)
      .values({
        userId: dbUser.id,
        vocabId,
        isSaved: Boolean(isSaved),
        status: 'learning',
      })
      .onConflictDoUpdate({
        target: [vocabularyProgress.userId, vocabularyProgress.vocabId],
        set: { isSaved: Boolean(isSaved), lastReviewedAt: new Date() },
      })
      .returning();

    res.json({ progress: row });
  } catch (error) {
    console.error('Toggle vocabulary save failed:', error);
    res.status(500).json({ error: 'Failed to update personal vocabulary notebook.' });
  }
});

apiRouter.post('/vocabulary/quiz-submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const { topic = 'Mixed Vocabulary', answers } = req.body as {
      topic?: string;
      answers?: Array<{ vocabId: number; userAnswer: string; prompt: string }>;
    };

    if (!Array.isArray(answers) || answers.length === 0) {
      res.status(400).json({ error: 'Quiz answers are required.' });
      return;
    }

    const allVocab = await db.select().from(vocabularyItems);
    const vocabMap = new Map<number, typeof vocabularyItems.$inferSelect>();
    for (const v of allVocab) vocabMap.set(v.id, v);

    let score = 0;
    const details: Array<{
      questionId: number;
      prompt: string;
      userAnswer: string;
      correctAnswer: string;
      isCorrect: boolean;
      explanation: string;
    }> = [];

    for (const ans of answers) {
      const item = vocabMap.get(ans.vocabId);
      if (!item) continue;
      const normalizedUser = ans.userAnswer.trim().toLowerCase();
      const normalizedCorrect = item.fillBlankAnswer.trim().toLowerCase();
      const isCorrect = normalizedUser === normalizedCorrect;
      if (isCorrect) score += 1;

      details.push({
        questionId: item.id,
        prompt: ans.prompt || item.fillBlankPrompt,
        userAnswer: ans.userAnswer,
        correctAnswer: item.fillBlankAnswer,
        isCorrect,
        explanation: `${item.word} (${item.partOfSpeech}): ${item.meaning} Example: "${item.exampleSentence}"`,
      });

      const existingProg = await db
        .select()
        .from(vocabularyProgress)
        .where(
          and(
            eq(vocabularyProgress.userId, dbUser.id),
            eq(vocabularyProgress.vocabId, item.id),
          ),
        )
        .limit(1);

      const prevCorrect = existingProg[0]?.correctCount ?? 0;
      const prevIncorrect = existingProg[0]?.incorrectCount ?? 0;
      const nextCorrect = prevCorrect + (isCorrect ? 1 : 0);
      const nextIncorrect = prevIncorrect + (isCorrect ? 0 : 1);
      const nextStatus = isCorrect
        ? nextCorrect >= 2
          ? 'mastered'
          : 'learning'
        : 'weak';

      await db
        .insert(vocabularyProgress)
        .values({
          userId: dbUser.id,
          vocabId: item.id,
          isSaved: existingProg[0]?.isSaved ?? !isCorrect,
          status: nextStatus,
          correctCount: nextCorrect,
          incorrectCount: nextIncorrect,
          lastReviewedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [vocabularyProgress.userId, vocabularyProgress.vocabId],
          set: {
            status: nextStatus,
            correctCount: nextCorrect,
            incorrectCount: nextIncorrect,
            lastReviewedAt: new Date(),
          },
        });
    }

    const [attempt] = await db
      .insert(quizAttempts)
      .values({
        userId: dbUser.id,
        quizType: 'vocabulary',
        topic,
        score,
        total: details.length,
        detailsJson: details.map((d) => ({
          questionId: d.questionId,
          prompt: d.prompt,
          userAnswer: d.userAnswer,
          correctAnswer: d.correctAnswer,
          isCorrect: d.isCorrect,
        })),
      })
      .returning();

    res.json({ attempt, score, total: details.length, details });
  } catch (error) {
    console.error('Submit vocabulary quiz failed:', error);
    res.status(500).json({ error: 'Failed to grade vocabulary quiz.' });
  }
});

// ========================
// GRAMMAR PRACTICE ROUTES
// ========================
apiRouter.get('/grammar', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const exercises = await db.select().from(grammarExercises).orderBy(grammarExercises.id);
    const attempts = await db
      .select()
      .from(quizAttempts)
      .where(and(eq(quizAttempts.userId, dbUser.id), eq(quizAttempts.quizType, 'grammar')))
      .orderBy(desc(quizAttempts.createdAt))
      .limit(10);

    res.json({ exercises, attempts });
  } catch (error) {
    console.error('Fetch grammar failed:', error);
    res.status(500).json({ error: 'Failed to load grammar exercises.' });
  }
});

apiRouter.post('/grammar/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const { topic = 'All Grammar Topics', answers } = req.body as {
      topic?: string;
      answers?: Array<{ exerciseId: number; userAnswer: string }>;
    };

    if (!Array.isArray(answers) || answers.length === 0) {
      res.status(400).json({ error: 'Answers are required.' });
      return;
    }

    const allEx = await db.select().from(grammarExercises);
    const exMap = new Map<number, typeof grammarExercises.$inferSelect>();
    for (const ex of allEx) exMap.set(ex.id, ex);

    let score = 0;
    const details: Array<{
      questionId: number;
      prompt: string;
      userAnswer: string;
      correctAnswer: string;
      isCorrect: boolean;
      explanation: string;
      bandTip: string;
    }> = [];

    for (const ans of answers) {
      const ex = exMap.get(ans.exerciseId);
      if (!ex) continue;
      const isCorrect = ans.userAnswer.trim() === ex.correctAnswer.trim();
      if (isCorrect) score += 1;
      details.push({
        questionId: ex.id,
        prompt: ex.question,
        userAnswer: ans.userAnswer,
        correctAnswer: ex.correctAnswer,
        isCorrect,
        explanation: ex.explanation,
        bandTip: ex.bandTip,
      });
    }

    const [attempt] = await db
      .insert(quizAttempts)
      .values({
        userId: dbUser.id,
        quizType: 'grammar',
        topic,
        score,
        total: details.length,
        detailsJson: details.map((d) => ({
          questionId: d.questionId,
          prompt: d.prompt,
          userAnswer: d.userAnswer,
          correctAnswer: d.correctAnswer,
          isCorrect: d.isCorrect,
        })),
      })
      .returning();

    res.json({ attempt, score, total: details.length, details });
  } catch (error) {
    console.error('Submit grammar quiz failed:', error);
    res.status(500).json({ error: 'Failed to grade grammar quiz.' });
  }
});

// ========================
// LEARNING CENTRE & SAVED QUESTIONS
// ========================
apiRouter.get('/learning/questions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const questions = await db
      .select()
      .from(learningQuestions)
      .orderBy(learningQuestions.part, learningQuestions.id);

    const saved = await db
      .select()
      .from(savedQuestions)
      .where(eq(savedQuestions.userId, dbUser.id))
      .orderBy(desc(savedQuestions.createdAt));

    res.json({ questions, saved });
  } catch (error) {
    console.error('Fetch learning centre failed:', error);
    res.status(500).json({ error: 'Failed to load learning centre.' });
  }
});

apiRouter.post('/learning/save-question', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const { questionId, customPrompt, part = 1, topic = 'General', notes = '' } = req.body as {
      questionId?: number;
      customPrompt?: string;
      part?: number;
      topic?: string;
      notes?: string;
    };

    const [saved] = await db
      .insert(savedQuestions)
      .values({
        userId: dbUser.id,
        questionId: questionId ?? null,
        customPrompt: customPrompt ?? null,
        part,
        topic,
        notes,
      })
      .returning();

    res.json({ saved });
  } catch (error) {
    console.error('Save question failed:', error);
    res.status(500).json({ error: 'Failed to save question.' });
  }
});

apiRouter.delete('/learning/save-question/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    const savedId = Number(req.params.id);
    if (!Number.isInteger(savedId)) {
      res.status(400).json({ error: 'Invalid saved question ID.' });
      return;
    }

    await db
      .delete(savedQuestions)
      .where(and(eq(savedQuestions.id, savedId), eq(savedQuestions.userId, dbUser.id)));

    res.json({ ok: true });
  } catch (error) {
    console.error('Delete saved question failed:', error);
    res.status(500).json({ error: 'Failed to remove saved question.' });
  }
});

// ========================
// MANUAL PAYMENTS & BILLING
// ========================
apiRouter.get('/payments/my', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    if (!requireVerifiedAndActive(dbUser, res)) return;

    const sub = await getEffectiveSubscription(dbUser.id);
    const settings = await getPlatformSettingsMap();
    const rate = Number.parseFloat(settings['usd_to_pkr_rate'] || '278.5') || 278.5;

    const myPayments = await db
      .select({
        id: payments.id,
        plan: payments.plan,
        amountUsd: payments.amountUsd,
        amountPkr: payments.amountPkr,
        exchangeRateUsed: payments.exchangeRateUsed,
        paymentMethod: payments.paymentMethod,
        transactionId: payments.transactionId,
        status: payments.status,
        rejectionReason: payments.rejectionReason,
        reviewedAt: payments.reviewedAt,
        createdAt: payments.createdAt,
      })
      .from(payments)
      .where(eq(payments.userId, dbUser.id))
      .orderBy(desc(payments.createdAt));

    res.json({
      subscription: sub,
      exchangeRate: rate,
      paymentInstructions: {
        bankName: settings['payment_bank_name'] || '',
        accountTitle: settings['payment_account_title'] || '',
        accountNumber: settings['payment_account_number'] || '',
        easypaisa: settings['payment_easypaisa'] || '',
        jazzcash: settings['payment_jazzcash'] || '',
        instructions: settings['payment_instructions'] || '',
      },
      payments: myPayments,
    });
  } catch (error) {
    console.error('Load my payments failed:', error);
    res.status(500).json({ error: 'Failed to load billing details.' });
  }
});

apiRouter.post(
  '/payments/submit',
  requireAuth,
  paymentLimiter,
  paymentScreenshotUpload.single('screenshot'),
  async (req: AuthRequest, res) => {
    try {
      const dbUser = await syncRequestUser(req);
      if (!requireVerifiedAndActive(dbUser, res)) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return;
      }

      const { plan, paymentMethod, transactionId } = req.body as {
        plan?: string;
        paymentMethod?: string;
        transactionId?: string;
      };

      if (plan !== 'premium_monthly' && plan !== 'premium_quarterly') {
        if (req.file) fs.unlink(req.file.path, () => {});
        res.status(400).json({ error: 'Please select a valid Premium plan.' });
        return;
      }

      if (!transactionId || transactionId.trim().length < 4) {
        if (req.file) fs.unlink(req.file.path, () => {});
        res.status(400).json({ error: 'Please enter a valid transaction reference ID.' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Payment receipt screenshot image is required.' });
        return;
      }

      const settings = await getPlatformSettingsMap();
      const rate = Number.parseFloat(settings['usd_to_pkr_rate'] || '278.5') || 278.5;
      const amountUsd = plan === 'premium_monthly' ? 10 : 30;
      const amountPkr = Math.round(amountUsd * rate);

      const [created] = await db
        .insert(payments)
        .values({
          userId: dbUser.id,
          plan,
          amountUsd,
          amountPkr,
          exchangeRateUsed: rate,
          paymentMethod: paymentMethod || 'bank_transfer',
          transactionId: transactionId.trim(),
          screenshotFilename: req.file.filename,
          screenshotMime: req.file.mimetype,
          screenshotSize: req.file.size,
          status: 'pending',
        })
        .returning({
          id: payments.id,
          plan: payments.plan,
          amountUsd: payments.amountUsd,
          amountPkr: payments.amountPkr,
          paymentMethod: payments.paymentMethod,
          transactionId: payments.transactionId,
          status: payments.status,
          createdAt: payments.createdAt,
        });

      res.json({ payment: created });
    } catch (error) {
      console.error('Submit payment failed:', error);
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(500).json({ error: 'Failed to submit manual payment verification request.' });
    }
  },
);

// ========================
// HELPDESK CHATBOT ROUTES
// ========================
apiRouter.get('/helpdesk', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    let [conv] = await db
      .select()
      .from(supportConversations)
      .where(eq(supportConversations.userId, dbUser.id))
      .orderBy(desc(supportConversations.updatedAt))
      .limit(1);

    if (!conv) {
      [conv] = await db
        .insert(supportConversations)
        .values({ userId: dbUser.id, subject: 'Platform HelpDesk' })
        .returning();

      await db.insert(supportMessages).values({
        conversationId: conv.id,
        sender: 'assistant',
        message: `Hello ${dbUser.fullName || 'there'}! Welcome to IELTS Speaking AI HelpDesk. Your permanent ID is ${dbUser.ieltsId}. Ask me anything about mock tests, Free vs Premium plans, manual payments, or study modules.`,
      });
    }

    const messages = await db
      .select()
      .from(supportMessages)
      .where(eq(supportMessages.conversationId, conv.id))
      .orderBy(supportMessages.id);

    res.json({ conversation: conv, messages });
  } catch (error) {
    console.error('HelpDesk load failed:', error);
    res.status(500).json({ error: 'Failed to load HelpDesk conversation.' });
  }
});

apiRouter.post('/helpdesk/message', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  try {
    const dbUser = await syncRequestUser(req);
    const { message } = req.body as { message?: string };
    const cleanMsg = message?.trim();
    if (!cleanMsg) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    let [conv] = await db
      .select()
      .from(supportConversations)
      .where(eq(supportConversations.userId, dbUser.id))
      .orderBy(desc(supportConversations.updatedAt))
      .limit(1);

    if (!conv) {
      [conv] = await db
        .insert(supportConversations)
        .values({ userId: dbUser.id, subject: 'Platform HelpDesk' })
        .returning();
    }

    const history = await db
      .select()
      .from(supportMessages)
      .where(eq(supportMessages.conversationId, conv.id))
      .orderBy(supportMessages.id);

    const [userMsg] = await db
      .insert(supportMessages)
      .values({
        conversationId: conv.id,
        sender: 'user',
        message: cleanMsg,
      })
      .returning();

    const sub = await getEffectiveSubscription(dbUser.id);
    const replyText = await generateHelpDeskReply(
      cleanMsg,
      history.map((m) => ({ sender: m.sender, message: m.message })),
      {
        ieltsId: dbUser.ieltsId,
        plan: sub.plan,
        freeTestsRemaining: Math.max(0, FREE_LIFETIME_TEST_LIMIT - dbUser.freeTestsUsed),
      },
    );

    const [assistantMsg] = await db
      .insert(supportMessages)
      .values({
        conversationId: conv.id,
        sender: 'assistant',
        message: replyText,
      })
      .returning();

    await db
      .update(supportConversations)
      .set({ updatedAt: new Date() })
      .where(eq(supportConversations.id, conv.id));

    res.json({ userMessage: userMsg, assistantMessage: assistantMsg });
  } catch (error) {
    console.error('HelpDesk reply failed:', error);
    res.status(500).json({ error: 'Failed to generate HelpDesk response.' });
  }
});

// ========================
// OWNER ADMIN ROUTES
// ========================
apiRouter.get('/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const allUsers = await db.select().from(users);
    const activeSubs = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.status, 'active'));

    const allPayments = await db.select().from(payments);
    const allSessions = await db.select().from(speakingSessions);
    const settings = await getPlatformSettingsMap();

    const premiumUserIds = new Set(
      activeSubs
        .filter((s) => s.plan !== 'free' && (!s.expiresAt || s.expiresAt > new Date()))
        .map((s) => s.userId),
    );

    const approvedPayments = allPayments.filter((p) => p.status === 'approved');
    const revenueUsd = approvedPayments.reduce((acc, p) => acc + p.amountUsd, 0);
    const revenuePkr = approvedPayments.reduce((acc, p) => acc + p.amountPkr, 0);

    res.json({
      metrics: {
        totalUsers: allUsers.length,
        verifiedUsers: allUsers.filter((u) => u.emailVerified).length,
        unverifiedUsers: allUsers.filter((u) => !u.emailVerified).length,
        premiumUsers: premiumUserIds.size,
        freeUsers: allUsers.length - premiumUserIds.size,
        pendingPayments: allPayments.filter((p) => p.status === 'pending').length,
        approvedPayments: approvedPayments.length,
        rejectedPayments: allPayments.filter((p) => p.status === 'rejected').length,
        totalSpeakingSessions: allSessions.length,
        completedSpeakingSessions: allSessions.filter((s) => s.status === 'completed').length,
        revenueUsd,
        revenuePkr,
      },
      settings,
    });
  } catch (error) {
    console.error('Admin overview failed:', error);
    res.status(500).json({ error: 'Failed to load admin metrics.' });
  }
});

apiRouter.get('/admin/users', requireAuth, requireAdmin, async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const foundUsers = await searchUsersAdmin(q);

    const activeSubs = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.status, 'active'));

    const subMap = new Map<number, typeof subscriptions.$inferSelect>();
    for (const s of activeSubs) {
      if (s.plan !== 'free' || !subMap.has(s.userId)) {
        subMap.set(s.userId, s);
      }
    }

    res.json({
      users: foundUsers.map((u) => ({
        ...u,
        subscription: subMap.get(u.id) ?? { plan: 'free', status: 'active', expiresAt: null },
      })),
    });
  } catch (error) {
    console.error('Admin user search failed:', error);
    res.status(500).json({ error: 'Failed to search users.' });
  }
});

apiRouter.patch('/admin/users/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const targetUserId = Number(req.params.id);
    if (!Number.isInteger(targetUserId)) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const { isSuspended, plan } = req.body as {
      isSuspended?: boolean;
      plan?: 'free' | 'premium_monthly' | 'premium_quarterly';
    };

    const [targetUser] = await db
      .select()
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!targetUser) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (typeof isSuspended === 'boolean' && targetUser.role !== 'owner_admin') {
      await db
        .update(users)
        .set({ isSuspended, updatedAt: new Date() })
        .where(eq(users.id, targetUserId));
    }

    if (plan && ['free', 'premium_monthly', 'premium_quarterly'].includes(plan)) {
      await db
        .update(subscriptions)
        .set({ status: 'cancelled' })
        .where(and(eq(subscriptions.userId, targetUserId), eq(subscriptions.status, 'active')));

      const expiresAt =
        plan === 'premium_monthly'
          ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
          : plan === 'premium_quarterly'
            ? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
            : null;

      await db.insert(subscriptions).values({
        userId: targetUserId,
        plan,
        status: 'active',
        expiresAt,
      });
    }

    const [updated] = await db.select().from(users).where(eq(users.id, targetUserId));
    const sub = await getEffectiveSubscription(targetUserId);

    res.json({ user: updated, subscription: sub });
  } catch (error) {
    console.error('Admin update user failed:', error);
    res.status(500).json({ error: 'Failed to update user account.' });
  }
});

apiRouter.get('/admin/payments', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        payment: payments,
        userIeltsId: users.ieltsId,
        userEmail: users.email,
        userName: users.fullName,
      })
      .from(payments)
      .innerJoin(users, eq(payments.userId, users.id))
      .orderBy(desc(payments.createdAt));

    const logs = await db
      .select()
      .from(paymentAuditLogs)
      .orderBy(desc(paymentAuditLogs.createdAt));

    const logsByPayment = new Map<number, Array<typeof paymentAuditLogs.$inferSelect>>();
    for (const log of logs) {
      const arr = logsByPayment.get(log.paymentId) || [];
      arr.push(log);
      logsByPayment.set(log.paymentId, arr);
    }

    res.json({
      payments: rows.map((r) => ({
        ...r.payment,
        userIeltsId: r.userIeltsId,
        userEmail: r.userEmail,
        userName: r.userName,
        auditLogs: logsByPayment.get(r.payment.id) ?? [],
      })),
    });
  } catch (error) {
    console.error('Admin payments list failed:', error);
    res.status(500).json({ error: 'Failed to load payments.' });
  }
});

apiRouter.get('/admin/payments/:id/screenshot', requireAuth, requireAdmin, async (req, res) => {
  try {
    const paymentId = Number(req.params.id);
    if (!Number.isInteger(paymentId)) {
      res.status(400).json({ error: 'Invalid payment ID.' });
      return;
    }

    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);

    if (!payment) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }

    const safePath = resolveConfinedScreenshotPath(payment.screenshotFilename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Screenshot file not found.' });
      return;
    }

    res.setHeader('Content-Type', payment.screenshotMime);
    res.sendFile(safePath);
  } catch (error) {
    console.error('Serve payment screenshot failed:', error);
    res.status(500).json({ error: 'Failed to retrieve payment screenshot.' });
  }
});

apiRouter.post('/admin/payments/:id/review', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const adminUser = (req as AuthRequest & { dbUser?: typeof users.$inferSelect }).dbUser!;
    const paymentId = Number(req.params.id);
    if (!Number.isInteger(paymentId)) {
      res.status(400).json({ error: 'Invalid payment ID.' });
      return;
    }

    const { decision, rejectionReason } = req.body as {
      decision?: 'approved' | 'rejected';
      rejectionReason?: string;
    };

    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be approved or rejected.' });
      return;
    }

    if (decision === 'rejected' && (!rejectionReason || !rejectionReason.trim())) {
      res.status(400).json({ error: 'Please provide a rejection reason.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [payment] = await tx
        .select()
        .from(payments)
        .where(eq(payments.id, paymentId))
        .for('update');

      if (!payment) {
        return { notFound: true as const };
      }

      const [nextPayment] = await tx
        .update(payments)
        .set({
          status: decision,
          rejectionReason: decision === 'rejected' ? rejectionReason!.trim() : null,
          reviewedBy: adminUser.id,
          reviewedAt: new Date(),
        })
        .where(eq(payments.id, paymentId))
        .returning();

      await tx.insert(paymentAuditLogs).values({
        paymentId,
        adminUserId: adminUser.id,
        action: decision,
        note: decision === 'rejected' ? rejectionReason!.trim() : `Activated ${payment.plan}`,
      });

      if (decision === 'approved') {
        await tx
          .update(subscriptions)
          .set({ status: 'cancelled' })
          .where(
            and(
              eq(subscriptions.userId, payment.userId),
              eq(subscriptions.status, 'active'),
            ),
          );

        const durationDays = payment.plan === 'premium_quarterly' ? 90 : 30;
        const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);

        await tx.insert(subscriptions).values({
          userId: payment.userId,
          plan: payment.plan,
          status: 'active',
          expiresAt,
        });

        await tx.insert(emailNotifications).values({
          userId: payment.userId,
          type: 'payment_approved',
          subject: 'Premium Subscription Activated — IELTS Speaking AI',
          bodyHtml: `<div style="font-family:sans-serif;padding:24px;"><h2>Payment Approved</h2><p>Your manual payment (Ref: <strong>${payment.transactionId}</strong>) for <strong>${
            payment.plan === 'premium_quarterly' ? 'Premium Three-Month' : 'Premium Monthly'
          }</strong> has been approved.</p><p>Your Premium access is active until ${expiresAt.toDateString()}.</p></div>`,
          deliveryStatus: 'recorded',
        });
      } else {
        await tx.insert(emailNotifications).values({
          userId: payment.userId,
          type: 'payment_rejected',
          subject: 'Payment Verification Update — IELTS Speaking AI',
          bodyHtml: `<div style="font-family:sans-serif;padding:24px;"><h2>Payment Verification Declined</h2><p>Your manual payment submission (Ref: <strong>${payment.transactionId}</strong>) could not be approved.</p><p><strong>Reason:</strong> ${rejectionReason!.trim()}</p><p>You may submit a corrected receipt from Billing & Plans.</p></div>`,
          deliveryStatus: 'recorded',
        });
      }

      return { notFound: false as const, payment: nextPayment };
    });

    if (updated.notFound) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }

    res.json({ payment: updated.payment });
  } catch (error) {
    console.error('Payment review failed:', error);
    res.status(500).json({ error: 'Failed to process payment review.' });
  }
});

apiRouter.patch('/admin/settings', requireAuth, requireAdmin, async (req, res) => {
  try {
    const updates = req.body as Record<string, string>;
    const allowedKeys = new Set([
      'usd_to_pkr_rate',
      'payment_bank_name',
      'payment_account_title',
      'payment_account_number',
      'payment_easypaisa',
      'payment_jazzcash',
      'payment_instructions',
    ]);

    for (const [key, value] of Object.entries(updates)) {
      if (!allowedKeys.has(key) || typeof value !== 'string') continue;
      if (key === 'usd_to_pkr_rate') {
        const parsed = Number.parseFloat(value);
        if (!Number.isFinite(parsed) || parsed <= 0) continue;
      }
      await db
        .insert(platformSettings)
        .values({ key, value: value.trim(), updatedAt: new Date() })
        .onConflictDoUpdate({
          target: platformSettings.key,
          set: { value: value.trim(), updatedAt: new Date() },
        });
    }

    const settings = await getPlatformSettingsMap();
    res.json({ settings });
  } catch (error) {
    console.error('Update admin settings failed:', error);
    res.status(500).json({ error: 'Failed to update platform settings.' });
  }
});

apiRouter.post('/admin/questions', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { part, topic, prompt, bulletPoints, followUps, sampleBand7, sampleBand85, keyVocabulary } =
      req.body as {
        part?: number;
        topic?: string;
        prompt?: string;
        bulletPoints?: string[];
        followUps?: string[];
        sampleBand7?: string;
        sampleBand85?: string;
        keyVocabulary?: string[];
      };

    if (!part || ![1, 2, 3].includes(part) || !topic?.trim() || !prompt?.trim()) {
      res.status(400).json({ error: 'Part (1, 2, or 3), topic, and prompt are required.' });
      return;
    }

    const [created] = await db
      .insert(learningQuestions)
      .values({
        part,
        topic: topic.trim(),
        prompt: prompt.trim(),
        bulletPointsJson: Array.isArray(bulletPoints) ? bulletPoints : null,
        followUpsJson: Array.isArray(followUps) ? followUps : null,
        sampleBand7: sampleBand7?.trim() || 'Sample response under review.',
        sampleBand85: sampleBand85?.trim() || 'Band 8.5 model response under review.',
        keyVocabularyJson: Array.isArray(keyVocabulary) ? keyVocabulary : [],
      })
      .returning();

    res.json({ question: created });
  } catch (error) {
    console.error('Create learning question failed:', error);
    res.status(500).json({ error: 'Failed to add learning question.' });
  }
});

apiRouter.delete('/admin/questions/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const qid = Number(req.params.id);
    if (!Number.isInteger(qid)) {
      res.status(400).json({ error: 'Invalid question ID.' });
      return;
    }
    await db.delete(learningQuestions).where(eq(learningQuestions.id, qid));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete learning question failed:', error);
    res.status(500).json({ error: 'Failed to delete learning question.' });
  }
});
