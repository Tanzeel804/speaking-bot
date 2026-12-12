import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Square,
  Send,
  Volume2,
  Video,
  VideoOff,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  PhoneOff,
  Radio,
} from 'lucide-react';
import { authFetch, getAuthToken } from '../lib/firebase.ts';
import type {
  AssessmentResult,
  NavSection,
  SpeakingSession,
  SpeakingTurn,
  SubscriptionInfo,
  UserProfile,
} from '../types/app.ts';
import { CriteriaBreakdownBars } from './Charts.tsx';

interface SpeakingStudioProps {
  user: UserProfile;
  subscription: SubscriptionInfo;
  onUserUpdated: () => void;
  onNavigate: (section: NavSection) => void;
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export function SpeakingStudio({
  user,
  subscription,
  onUserUpdated,
  onNavigate,
}: SpeakingStudioProps) {
  const [mode, setMode] = useState<'full_mock' | 'part_1' | 'part_2' | 'part_3'>('full_mock');
  const [interfaceType, setInterfaceType] = useState<'structured' | 'live_voice'>('structured');
  const [topicInput, setTopicInput] = useState('');
  const [session, setSession] = useState<SpeakingSession | null>(null);
  const [turns, setTurns] = useState<SpeakingTurn[]>([]);
  const [assessment, setAssessment] = useState<AssessmentResult | null>(null);

  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [answerText, setAnswerText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [examinerSpeaking, setExaminerSpeaking] = useState(false);

  // Part 2 timers (60s prep + 120s talk)
  const [prepSecondsLeft, setPrepSecondsLeft] = useState<number | null>(null);
  const [talkSecondsElapsed, setTalkSecondsElapsed] = useState(0);
  const [cueScratchpad, setCueScratchpad] = useState('');

  // Live Gemini WebSocket voice state
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string>('');
  const [liveCandidateCaption, setLiveCandidateCaption] = useState('');
  const [liveExaminerCaption, setLiveExaminerCaption] = useState('');

  const sessionStartRef = useRef<number>(Date.now());
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);

  // Live WebSocket refs
  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const liveMicStreamRef = useRef<MediaStream | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const isMutedRef = useRef<boolean>(false);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // Part 2 preparation timer
  useEffect(() => {
    if (prepSecondsLeft === null || prepSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setPrepSecondsLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [prepSecondsLeft]);

  // Part 2 speaking timer
  useEffect(() => {
    if (!session || session.currentPart !== 2 || prepSecondsLeft !== 0 || session.status === 'completed') {
      return;
    }
    const timer = window.setInterval(() => {
      setTalkSecondsElapsed((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session, prepSecondsLeft]);

  // Start/stop optional candidate video preview
  const toggleVideoPreview = async () => {
    if (videoEnabled) {
      videoStreamRef.current?.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
      setVideoEnabled(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      videoStreamRef.current = stream;
      setVideoEnabled(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setError('Camera permission was declined or unavailable.');
    }
  };

  useEffect(() => {
    return () => {
      cleanupLiveAudio();
      videoStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const cleanupLiveAudio = () => {
    try {
      wsRef.current?.close();
    } catch {}
    wsRef.current = null;
    try {
      inputAudioCtxRef.current?.close();
    } catch {}
    inputAudioCtxRef.current = null;
    try {
      outputAudioCtxRef.current?.close();
    } catch {}
    outputAudioCtxRef.current = null;
    liveMicStreamRef.current?.getTracks().forEach((t) => t.stop());
    liveMicStreamRef.current = null;
    setLiveConnected(false);
  };

  const playWavBase64 = (base64: string | null) => {
    if (!base64 || isMutedRef.current) return;
    try {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      const audio = new Audio(`data:audio/wav;base64,${base64}`);
      audioPlayerRef.current = audio;
      setExaminerSpeaking(true);
      audio.onended = () => setExaminerSpeaking(false);
      audio.onerror = () => setExaminerSpeaking(false);
      void audio.play().catch(() => setExaminerSpeaking(false));
    } catch {
      setExaminerSpeaking(false);
    }
  };

  const connectLiveVoiceSession = async (sessionId: number) => {
    try {
      setLiveStatus('Connecting live voice examiner...');
      const token = await getAuthToken();
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(
        `${proto}//${window.location.host}/ws/live-examiner?token=${encodeURIComponent(token)}&sessionId=${sessionId}`,
      );
      wsRef.current = ws;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      nextPlayTimeRef.current = outputCtx.currentTime;

      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      liveMicStreamRef.current = micStream;

      const source = inputCtx.createMediaStreamSource(micStream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        if (ws.readyState !== WebSocket.OPEN || isMutedRef.current) return;
        const floatData = e.inputBuffer.getChannelData(0);
        const base64Pcm = pcmFloat32ToBase64(floatData);
        ws.send(JSON.stringify({ type: 'audio', audio: base64Pcm }));
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data) as {
          type: string;
          audio?: string;
          text?: string;
          message?: string;
        };
        if (msg.type === 'ready') {
          setLiveConnected(true);
          setLiveStatus('Live examiner connected — speak naturally');
          ws.send(
            JSON.stringify({
              type: 'text',
              text: 'Please begin the IELTS speaking interview now.',
            }),
          );
        } else if (msg.type === 'audio' && msg.audio && !isMutedRef.current) {
          setExaminerSpeaking(true);
          const float32 = base64PcmToFloat32(msg.audio);
          const buf = outputCtx.createBuffer(1, float32.length, 24000);
          buf.getChannelData(0).set(float32);
          const srcNode = outputCtx.createBufferSource();
          srcNode.buffer = buf;
          srcNode.connect(outputCtx.destination);
          const startAt = Math.max(outputCtx.currentTime, nextPlayTimeRef.current);
          srcNode.start(startAt);
          nextPlayTimeRef.current = startAt + buf.duration;
          srcNode.onended = () => {
            if (outputCtx.currentTime >= nextPlayTimeRef.current - 0.05) {
              setExaminerSpeaking(false);
            }
          };
        } else if (msg.type === 'input_transcript' && msg.text) {
          setLiveCandidateCaption((prev) => prev + msg.text);
        } else if (msg.type === 'output_transcript' && msg.text) {
          setLiveExaminerCaption((prev) => prev + msg.text);
        } else if (msg.type === 'turn_complete') {
          setLiveCandidateCaption((c) => {
            if (c.trim()) {
              setTurns((prev) => [
                ...prev,
                {
                  id: Date.now(),
                  sessionId,
                  part: session?.currentPart || 1,
                  speaker: 'candidate',
                  text: c.trim(),
                  turnIndex: prev.length + 1,
                  createdAt: new Date().toISOString(),
                },
              ]);
            }
            return '';
          });
          setLiveExaminerCaption((e) => {
            if (e.trim()) {
              setTurns((prev) => [
                ...prev,
                {
                  id: Date.now() + 1,
                  sessionId,
                  part: session?.currentPart || 1,
                  speaker: 'examiner',
                  text: e.trim(),
                  turnIndex: prev.length + 2,
                  createdAt: new Date().toISOString(),
                },
              ]);
            }
            return '';
          });
        } else if (msg.type === 'error') {
          setError(msg.message || 'Live voice stream interrupted.');
        }
      };

      ws.onclose = () => {
        setLiveConnected(false);
        setLiveStatus('Live audio stream ended');
      };
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not initialize microphone for real-time voice mode. You can continue in structured voice-to-text mode.',
      );
      cleanupLiveAudio();
      setInterfaceType('structured');
    }
  };

  const handleStartTest = async () => {
    setError(null);
    setLimitReached(false);
    setAssessment(null);
    setStarting(true);

    try {
      const res = await authFetch('/api/speaking/start', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          topic: topicInput.trim() || undefined,
        }),
      });

      const body = await res.json();
      if (res.status === 402 && body.error === 'FREE_LIMIT_REACHED') {
        setLimitReached(true);
        return;
      }
      if (!res.ok) {
        throw new Error(body.message || body.error || 'Could not start speaking session.');
      }

      setSession(body.session);
      setTurns([body.initialTurn]);
      sessionStartRef.current = Date.now();
      setPrepSecondsLeft(body.session.currentPart === 2 ? 60 : null);
      setTalkSecondsElapsed(0);
      setCueScratchpad('');
      onUserUpdated();

      if (interfaceType === 'live_voice') {
        await connectLiveVoiceSession(body.session.id);
      } else {
        playWavBase64(body.audioBase64);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start test.');
    } finally {
      setStarting(false);
    }
  };

  const handleSendAnswer = async (textOverride?: string) => {
    if (!session) return;
    const text = (textOverride ?? answerText).trim();
    if (!text) return;

    setSending(true);
    setError(null);
    const optimisticTurn: SpeakingTurn = {
      id: Date.now(),
      sessionId: session.id,
      part: session.currentPart,
      speaker: 'candidate',
      text,
      turnIndex: turns.length + 1,
      createdAt: new Date().toISOString(),
    };
    setTurns((prev) => [...prev, optimisticTurn]);
    setAnswerText('');

    try {
      const res = await authFetch(`/api/speaking/${session.id}/turn`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Examiner reply failed.');
      }

      setTurns((prev) => [...prev, body.examinerTurn]);
      const prevPart = session.currentPart;
      setSession((prev) => (prev ? { ...prev, currentPart: body.nextPart } : prev));

      if (prevPart !== 2 && body.nextPart === 2) {
        setPrepSecondsLeft(60);
        setTalkSecondsElapsed(0);
      } else if (body.nextPart !== 2) {
        setPrepSecondsLeft(null);
      }

      playWavBase64(body.audioBase64);

      if (body.shouldConclude) {
        await handleFinishAndEvaluate();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send response.');
    } finally {
      setSending(false);
    }
  };

  const startRecordingAnswer = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) return;
        setIsTranscribing(true);
        try {
          const reader = new FileReader();
          const base64: string = await new Promise((resolve, reject) => {
            reader.onloadend = () => {
              const res = String(reader.result || '');
              resolve(res.split(',')[1] || '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const res = await authFetch('/api/speaking/transcribe', {
            method: 'POST',
            body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
          });
          const data = await res.json();
          if (res.ok && data.transcript) {
            setAnswerText((prev) => (prev ? `${prev} ${data.transcript}` : data.transcript));
          } else {
            setError(data.error || 'Could not transcribe recording.');
          }
        } catch {
          setError('Transcription request failed.');
        } finally {
          setIsTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setError('Microphone permission is required to record voice responses.');
    }
  };

  const stopRecordingAnswer = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleFinishAndEvaluate = async () => {
    if (!session) return;
    cleanupLiveAudio();
    setCompleting(true);
    setError(null);
    try {
      const durationSeconds = Math.round((Date.now() - sessionStartRef.current) / 1000);
      const res = await authFetch(`/api/speaking/${session.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ durationSeconds }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Unable to generate assessment.');
      }
      setSession(body.session);
      setAssessment(body.assessment);
      onUserUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assessment failed.');
    } finally {
      setCompleting(false);
    }
  };

  const examinerImage =
    user.preferredAccent === 'Australian'
      ? '/src/assets/images/examiner_australian_female_1797053700903.jpg'
      : '/src/assets/images/examiner_british_male_1797053702268.jpg';

  // Upgrade gate if 10 free lifetime tests are exhausted
  if (limitReached || (!subscription.isPremium && user.freeTestsRemaining <= 0 && !session)) {
    return (
      <div className="max-w-2xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
          Lifetime Free Allowance Completed · 10 / 10 Used
        </p>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-2">
          Upgrade to Continue Speaking Practice
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-3 leading-relaxed">
          You have completed all 10 lifetime free speaking sessions included with your account. Choose Premium Monthly ($10 / 30 days) or Premium Three-Month ($30 / 90 days) for unlimited mock interviews.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('billing')}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 px-6 py-3 text-sm font-medium text-white cursor-pointer"
        >
          <span>View Plans & Submit Payment</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  // Post-Test Assessment View
  if (assessment && session) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Completed Diagnostic Report · {session.mode.replace('_', ' ')} · {session.topic}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
              Estimated Overall Band {assessment.overallBand.toFixed(1)}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => {
              setSession(null);
              setTurns([]);
              setAssessment(null);
            }}
            className="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-sm font-medium text-white cursor-pointer whitespace-nowrap"
          >
            Start Another Practice
          </button>
        </div>

        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          Important notice: These band scores are AI-generated diagnostic estimates calibrated against public IELTS descriptors and are not official IELTS results.
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
              4 Official Criterion Breakdown
            </h2>
            <CriteriaBreakdownBars
              fluency={assessment.fluencyBand}
              lexical={assessment.lexicalBand}
              grammar={assessment.grammarBand}
              pronunciation={assessment.pronunciationBand}
            />
            <p className="mt-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {assessment.summaryFeedback}
            </p>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {[
              { title: 'Fluency & Coherence', band: assessment.fluencyBand, body: assessment.fluencyFeedback },
              { title: 'Lexical Resource', band: assessment.lexicalBand, body: assessment.lexicalFeedback },
              { title: 'Grammatical Range & Accuracy', band: assessment.grammarBand, body: assessment.grammarFeedback },
              { title: 'Pronunciation & Delivery', band: assessment.pronunciationBand, body: assessment.pronunciationFeedback },
            ].map((c) => (
              <div
                key={c.title}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{c.title}</h3>
                  <span className="font-mono-tabular text-sm font-semibold text-indigo-700 dark:text-indigo-400">
                    Band {c.band.toFixed(1)}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {c.body}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Grammar Corrections */}
        {assessment.grammarCorrectionsJson.length > 0 && (
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
              Grammar Mistakes & Corrections
            </h2>
            <div className="space-y-3">
              {assessment.grammarCorrectionsJson.map((g, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                >
                  <p className="text-rose-700 dark:text-rose-400 line-through">{g.original}</p>
                  <p className="text-emerald-700 dark:text-emerald-400 font-medium mt-1">
                    {g.corrected}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{g.explanation}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Vocabulary Suggestions & Improved Answers */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
              Vocabulary Upgrades
            </h2>
            <div className="space-y-3">
              {assessment.vocabularySuggestionsJson.map((v, idx) => (
                <div key={idx} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    <span className="text-slate-500">{v.basic}</span> →{' '}
                    <span className="text-indigo-700 dark:text-indigo-400">{v.upgraded}</span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{v.example}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
              Personalized Study Plan
            </h2>
            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              {assessment.studyRecommendationsJson.map((rec, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {assessment.improvedSampleAnswersJson.length > 0 && (
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
              Improved Sample Answers
            </h2>
            <div className="space-y-4">
              {assessment.improvedSampleAnswersJson.map((sample, idx) => (
                <div key={idx} className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {sample.question} · Target {sample.targetBand}
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200 mt-2 leading-relaxed">
                    {sample.improvedAnswer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Pre-Test Setup View
  if (!session) {
    return (
      <div className="max-w-4xl space-y-6">
        <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {subscription.isPremium
              ? 'Premium Unlimited Access'
              : `${user.freeTestsRemaining} of 10 lifetime free tests remaining`}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
            AI Speaking Examination Studio
          </h1>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Select Test Format
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'full_mock', label: 'Full Mock (1–3)' },
                  { id: 'part_1', label: 'Part 1 Interview' },
                  { id: 'part_2', label: 'Part 2 Cue Card' },
                  { id: 'part_3', label: 'Part 3 Discussion' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id as typeof mode)}
                    className={`px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                      mode === opt.id
                        ? 'border-indigo-700 dark:border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Voice Interface Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setInterfaceType('structured')}
                  className={`px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                    interfaceType === 'structured'
                      ? 'border-indigo-700 dark:border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Push-to-Talk + Transcript
                </button>
                <button
                  type="button"
                  onClick={() => setInterfaceType('live_voice')}
                  className={`px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                    interfaceType === 'live_voice'
                      ? 'border-indigo-700 dark:border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Live Audio Stream
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Optional Focus Topic (leave blank for random IELTS theme)
              </label>
              <input
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="e.g., Urban Architecture, Remote Work, Education"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <button
              type="button"
              onClick={handleStartTest}
              disabled={starting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 px-5 py-3 text-sm font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Mic className="w-4 h-4" />
              <span>{starting ? 'Preparing Examiner Room...' : 'Begin Speaking Examination'}</span>
            </button>
          </div>

          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between">
            <div className="flex items-center gap-4">
              <img
                src={examinerImage}
                alt="IELTS Speaking Examiner Portrait"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
              />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Assigned Examiner · {user.preferredAccent} English
                </p>
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  {user.preferredAccent === 'Australian' ? 'Dr. Claire Bennett' : 'Dr. Alistair Finch'}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>1. Your examiner remembers everything you mention during the interview and never repeats answered questions.</p>
              <p>2. Corrections are intentionally withheld mid-interview so you speak naturally under realistic exam conditions.</p>
              <p>3. Completing the test generates your full 4-criterion score breakdown, phrase corrections, and Band 8.5 rewrites.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active Examination Room
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            Part {session.currentPart} of 3 · {session.mode.replace('_', ' ')} · {session.topic}
          </p>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-0.5">
            Interview with {session.examinerPersona}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {isMuted ? <MicOff className="w-3.5 h-3.5 text-rose-600" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{isMuted ? 'Muted' : 'Audio On'}</span>
          </button>

          <button
            type="button"
            onClick={toggleVideoPreview}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {videoEnabled ? <Video className="w-3.5 h-3.5 text-indigo-600" /> : <VideoOff className="w-3.5 h-3.5" />}
            <span>{videoEnabled ? 'Camera On' : 'Camera Off'}</span>
          </button>

          <button
            type="button"
            onClick={handleFinishAndEvaluate}
            disabled={completing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>{completing ? 'Scoring Test...' : 'End & Evaluate'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Examiner + Candidate Video/Audio Stage */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex items-center gap-4">
              <img
                src={examinerImage}
                alt={session.examinerPersona}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {session.examinerPersona}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {examinerSpeaking
                    ? 'Examiner speaking...'
                    : liveConnected
                      ? liveStatus
                      : 'Listening for candidate response'}
                </p>
                {liveConnected && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 mt-2">
                    <Radio className="w-3.5 h-3.5" />
                    <span>Live Audio Stream Active</span>
                  </p>
                )}
              </div>
            </div>

            {videoEnabled && (
              <div className="mt-4 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-video">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover -scale-x-100"
                />
              </div>
            )}
          </div>

          {/* Part 2 Cue Card Panel */}
          {session.currentPart === 2 && session.cueCardJson && (
            <div className="p-5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                  Part 2 Cue Card
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {prepSecondsLeft !== null && prepSecondsLeft > 0
                    ? `Prep: 00:${String(prepSecondsLeft).padStart(2, '0')}`
                    : `Speaking: ${Math.floor(talkSecondsElapsed / 60)}:${String(
                        talkSecondsElapsed % 60,
                      ).padStart(2, '0')} / 02:00`}
                </span>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {session.cueCardJson.prompt}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">You should say:</p>
                <ul className="mt-1.5 space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                  {session.cueCardJson.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>

              {prepSecondsLeft !== null && prepSecondsLeft > 0 && (
                <button
                  type="button"
                  onClick={() => setPrepSecondsLeft(0)}
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Skip remaining prep time & begin speaking
                </button>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Private Preparation Notes
                </label>
                <textarea
                  rows={3}
                  value={cueScratchpad}
                  onChange={(e) => setCueScratchpad(e.target.value)}
                  placeholder="Jot down keywords and structure before speaking..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}
        </div>

        {/* Transcript & Response Controls */}
        <div className="lg:col-span-7 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden min-h-[480px]">
          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[440px]">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col ${
                  turn.speaker === 'candidate' ? 'items-end' : 'items-start'
                }`}
              >
                <span className="text-[11px] text-slate-400 mb-1">
                  {turn.speaker === 'examiner' ? session.examinerPersona : user.fullName || 'You'} · Part {turn.part}
                </span>
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    turn.speaker === 'candidate'
                      ? 'bg-indigo-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {turn.text}
                </div>
              </div>
            ))}

            {(liveExaminerCaption || liveCandidateCaption) && (
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                {liveExaminerCaption && <p>Examiner: {liveExaminerCaption}</p>}
                {liveCandidateCaption && <p>You: {liveCandidateCaption}</p>}
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
            <div className="flex items-center gap-2">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecordingAnswer}
                  disabled={isTranscribing || sending || liveConnected}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <Mic className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{isTranscribing ? 'Transcribing audio...' : 'Record Voice Answer'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecordingAnswer}
                  className="inline-flex items-center gap-2 rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop Recording</span>
                </button>
              )}

              <span className="text-xs text-slate-500 dark:text-slate-400">
                {liveConnected
                  ? 'Speak directly into your microphone'
                  : 'Record voice or edit transcript below before sending'}
              </span>
            </div>

            <div className="flex gap-2">
              <textarea
                rows={2}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendAnswer();
                  }
                }}
                placeholder="Your spoken transcript or typed response..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <button
                type="button"
                onClick={() => void handleSendAnswer()}
                disabled={sending || !answerText.trim()}
                className="px-4 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                aria-label="Send response"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
