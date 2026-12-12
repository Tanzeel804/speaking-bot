import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const defaultHeaders = {
  'User-Agent': 'aistudio-build',
};

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: defaultHeaders },
});

export const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: defaultHeaders },
});

export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: defaultHeaders },
});

export interface ExaminerTurnInput {
  mode: 'full_mock' | 'part_1' | 'part_2' | 'part_3';
  currentPart: number;
  topic: string;
  cueCard?: { prompt: string; bullets: string[] } | null;
  candidateName: string;
  examinerPersona: string;
  history: Array<{ part: number; speaker: 'examiner' | 'candidate'; text: string }>;
  candidateMessage: string;
}

export interface ExaminerTurnOutput {
  examinerReply: string;
  nextPart: number;
  shouldConclude: boolean;
  cueCard?: { prompt: string; bullets: string[] } | null;
}

export async function generateExaminerReply(input: ExaminerTurnInput): Promise<ExaminerTurnOutput> {
  const partCounts = {
    1: input.history.filter((h) => h.part === 1 && h.speaker === 'candidate').length,
    2: input.history.filter((h) => h.part === 2 && h.speaker === 'candidate').length,
    3: input.history.filter((h) => h.part === 3 && h.speaker === 'candidate').length,
  };

  const systemInstruction = `You are ${input.examinerPersona}, an experienced official IELTS Speaking Examiner conducting an authentic IELTS Speaking assessment with candidate "${input.candidateName || 'Candidate'}".

STRICT EXAMINER RULES:
1. Remember EVERY detail the candidate already shared in the conversation history. NEVER repeat a question or ask for information the candidate already gave (e.g., if they said "My name is Tanzeel Ahmed, you can call me Tanzeel", do NOT ask "What should I call you?"—acknowledge naturally and move to the next question).
2. NEVER correct grammar, vocabulary, or pronunciation during the test. Maintain warm, neutral, professional examiner demeanor.
3. Ask ONE clear question or give ONE concise transition at a time (2-3 sentences max).
4. Current mode: "${input.mode}". Current part: Part ${input.currentPart}. Main topic theme: "${input.topic}".
   Candidate turns completed so far: Part 1 = ${partCounts[1]}, Part 2 = ${partCounts[2]}, Part 3 = ${partCounts[3]}.
5. Test flow rules:
   - For "part_1": Ask 4-5 familiar introductory and topic questions with natural follow-ups, then set shouldConclude=true.
   - For "part_2": Present the cue card clearly ("Here is your topic card... You have one minute to prepare, then speak for one to two minutes."), then after the candidate delivers their long turn (1-2 turns), ask 1 brief rounding-off question and set shouldConclude=true.
   - For "part_3": Ask 4-5 abstract, analytical discussion questions connected to the topic and the candidate's previous answers, then set shouldConclude=true.
   - For "full_mock":
     * Part 1 (3-4 candidate turns): Greeting/identity check + familiar questions. When ready to transition, set nextPart=2 and introduce the Part 2 cue card.
     * Part 2 (1-2 candidate turns): Candidate gives 1-2 minute talk on the cue card. After their long turn, ask at most 1 brief closing question or transition directly to nextPart=3.
     * Part 3 (3-4 candidate turns): Analytical follow-up questions referencing what they spoke about in Part 2. After 3-4 Part 3 turns, conclude warmly ("Thank you, that is the end of the speaking test.") and set shouldConclude=true.
${input.cueCard ? `Assigned Part 2 Cue Card: "${input.cueCard.prompt}" | Bullets: ${input.cueCard.bullets.join('; ')}` : ''}`;

  const formattedHistory = input.history
    .map((h) => `[Part ${h.part}] ${h.speaker === 'examiner' ? 'Examiner' : 'Candidate'}: ${h.text}`)
    .join('\n');

  const prompt = `${formattedHistory ? `Conversation so far:\n${formattedHistory}\n\n` : ''}Latest candidate message: "${input.candidateMessage}"

Respond strictly as JSON matching the schema.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          examinerReply: {
            type: Type.STRING,
            description: 'The spoken response from the IELTS examiner.',
          },
          nextPart: {
            type: Type.INTEGER,
            description: 'The IELTS Speaking part number after this examiner turn (1, 2, or 3).',
          },
          shouldConclude: {
            type: Type.BOOLEAN,
            description: 'True only when the speaking test has reached its natural conclusion.',
          },
        },
        required: ['examinerReply', 'nextPart', 'shouldConclude'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    examinerReply?: string;
    nextPart?: number;
    shouldConclude?: boolean;
  };

  const nextPart =
    parsed.nextPart && [1, 2, 3].includes(parsed.nextPart) ? parsed.nextPart : input.currentPart;

  return {
    examinerReply:
      parsed.examinerReply ||
      'Thank you. Could you tell me a bit more about your perspective on that?',
    nextPart,
    shouldConclude: Boolean(parsed.shouldConclude),
    cueCard: input.cueCard ?? null,
  };
}

export async function generateSpeechWav(text: string, voiceName = 'Charon'): Promise<string | null> {
  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text,
            speechMetadata: {
              style: 'Measured, articulate, calm official IELTS speaking examiner',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;
}

export async function transcribeAudioBase64(base64Audio: string, mimeType: string): Promise<string> {
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Audio,
          },
        },
        {
          text: 'Transcribe the spoken English audio verbatim without adding commentary.',
        },
      ],
    },
  });
  return (response.text ?? '').trim();
}

export interface AssessmentOutput {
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
  grammarCorrections: Array<{ original: string; corrected: string; explanation: string }>;
  vocabularySuggestions: Array<{ basic: string; upgraded: string; example: string }>;
  improvedSampleAnswers: Array<{ question: string; improvedAnswer: string; targetBand: string }>;
  strengths: string[];
  weaknesses: string[];
  studyRecommendations: string[];
}

function roundToHalfBand(n: number): number {
  const clamped = Math.max(4.0, Math.min(9.0, n));
  return Math.round(clamped * 2) / 2;
}

export async function evaluateSpeakingTranscript(
  mode: string,
  topic: string,
  turns: Array<{ part: number; speaker: string; text: string }>,
): Promise<AssessmentOutput> {
  const transcriptText = turns
    .map((t) => `[Part ${t.part}] ${t.speaker.toUpperCase()}: ${t.text}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Evaluate this IELTS Speaking (${mode}, Topic: ${topic}) transcript strictly according to the 4 official IELTS Speaking Band Descriptors (Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation).

Note: Because audio acoustic features may be approximated from transcript pacing, hesitation markers, and phrasing clarity, provide a realistic estimated Pronunciation score and clearly explain what delivery habits to refine.

Transcript:
${transcriptText}`,
    config: {
      systemInstruction:
        'You are a senior IELTS Speaking Examiner and Assessment Auditor. Score strictly and constructively on the 0.5 IELTS band scale (e.g., 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5). Base every correction and suggestion directly on phrases the candidate actually said in the transcript.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          fluencyBand: { type: Type.NUMBER },
          lexicalBand: { type: Type.NUMBER },
          grammarBand: { type: Type.NUMBER },
          pronunciationBand: { type: Type.NUMBER },
          summaryFeedback: { type: Type.STRING },
          fluencyFeedback: { type: Type.STRING },
          lexicalFeedback: { type: Type.STRING },
          grammarFeedback: { type: Type.STRING },
          pronunciationFeedback: { type: Type.STRING },
          grammarCorrections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                original: { type: Type.STRING },
                corrected: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: ['original', 'corrected', 'explanation'],
            },
          },
          vocabularySuggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                basic: { type: Type.STRING },
                upgraded: { type: Type.STRING },
                example: { type: Type.STRING },
              },
              required: ['basic', 'upgraded', 'example'],
            },
          },
          improvedSampleAnswers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                improvedAnswer: { type: Type.STRING },
                targetBand: { type: Type.STRING },
              },
              required: ['question', 'improvedAnswer', 'targetBand'],
            },
          },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
          studyRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'fluencyBand',
          'lexicalBand',
          'grammarBand',
          'pronunciationBand',
          'summaryFeedback',
          'fluencyFeedback',
          'lexicalFeedback',
          'grammarFeedback',
          'pronunciationFeedback',
          'grammarCorrections',
          'vocabularySuggestions',
          'improvedSampleAnswers',
          'strengths',
          'weaknesses',
          'studyRecommendations',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Omit<
    AssessmentOutput,
    'overallBand'
  >;

  const fluencyBand = roundToHalfBand(parsed.fluencyBand ?? 6.0);
  const lexicalBand = roundToHalfBand(parsed.lexicalBand ?? 6.0);
  const grammarBand = roundToHalfBand(parsed.grammarBand ?? 6.0);
  const pronunciationBand = roundToHalfBand(parsed.pronunciationBand ?? 6.0);
  const overallBand = roundToHalfBand(
    (fluencyBand + lexicalBand + grammarBand + pronunciationBand) / 4,
  );

  return {
    ...parsed,
    overallBand,
    fluencyBand,
    lexicalBand,
    grammarBand,
    pronunciationBand,
  };
}

export async function generateHelpDeskReply(
  userMessage: string,
  history: Array<{ sender: string; message: string }>,
  userContext: { ieltsId: string; plan: string; freeTestsRemaining: number },
): Promise<string> {
  const knowledgeBase = `Platform: IELTS Speaking AI
User Account ID: ${userContext.ieltsId}
Current Plan: ${userContext.plan}
Free Lifetime Tests Remaining: ${userContext.freeTestsRemaining} out of 10

Key Platform Rules & Navigation:
1. Speaking Studio (/practice): Conducts Part 1, Part 2 (1-min prep + 1-2 min speaking cue card), Part 3, and Full Mock Tests with real-time voice or voice-to-text mode. Official 4-criteria band estimates (Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation) are generated after the test. Note: Scores are AI estimates, not official IELTS results.
2. Free Plan: Every registered user gets exactly 10 lifetime free speaking tests (never resets monthly). Once all 10 are used, users can upgrade on the Billing & Plans tab.
3. Premium Plans: Premium Monthly ($10 / 30 days) and Premium Three-Month ($30 / 90 days) unlock unlimited speaking tests (subject to fair-use controls) and a Premium badge. Approximate PKR pricing is dynamically computed using the platform's current USD-to-PKR rate.
4. Manual Payment Submission: Go to Billing & Plans -> choose Monthly or 3-Month plan -> transfer via Bank Transfer, Easypaisa, or JazzCash -> enter Transaction ID and upload receipt screenshot. Status stays "Pending" until reviewed and approved by the Owner Admin.
5. Vocabulary Centre, Grammar Practice, Learning Centre, and Test History are accessible anytime from the left sidebar.
6. Account Settings lets users update their display name, target band, daily goal, preferred examiner accent, and password reset.`;

  const historyText = history
    .slice(-8)
    .map((m) => `${m.sender === 'user' ? 'Student' : 'HelpDesk'}: ${m.message}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `${historyText ? `Recent conversation:\n${historyText}\n\n` : ''}Student question: "${userMessage}"`,
    config: {
      systemInstruction: `You are the IELTS Speaking AI HelpDesk Support Specialist. Help students navigate the platform, understand Free vs Premium plans, submit manual payments, troubleshoot microphone/account issues, and locate study modules. Be concise, accurate, polite, and never make up non-existent features.\n\nKnowledge Base:\n${knowledgeBase}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return (
    response.text?.trim() ||
    'I can help you with speaking tests, billing & manual payment verification, or navigating the study modules. What would you like to check?'
  );
}
