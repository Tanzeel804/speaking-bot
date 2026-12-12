import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { Modality, type LiveServerMessage } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { and, eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { speakingSessions, speakingTurns, users } from './src/db/schema.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { liveAi } from './src/lib/gemini.ts';
import { apiRouter } from './src/server/routes.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  app.use('/api', apiRouter);

  // Error handler for Multer / JSON parsing errors
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error('Server middleware error:', err);
      res.status(400).json({ error: err.message || 'Invalid request payload.' });
    },
  );

  const server = http.createServer(app);

  // Real-time Gemini Live API WebSocket bridge for live voice IELTS interviews
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', async (request, socket, head) => {
    const url = new URL(request.url || '/', `http://${request.headers.host}`);
    if (url.pathname !== '/ws/live-examiner') {
      return;
    }

    const token = url.searchParams.get('token');
    const sessionId = Number(url.searchParams.get('sessionId'));
    if (!token || !Number.isInteger(sessionId)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    try {
      const decoded = await adminAuth.verifyIdToken(token);
      const [dbUser] = await db
        .select()
        .from(users)
        .where(eq(users.uid, decoded.uid))
        .limit(1);

      if (!dbUser || dbUser.isSuspended || !dbUser.emailVerified) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      const [session] = await db
        .select()
        .from(speakingSessions)
        .where(
          and(
            eq(speakingSessions.id, sessionId),
            eq(speakingSessions.userId, dbUser.id),
          ),
        )
        .limit(1);

      if (!session || session.status === 'completed') {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, { dbUser, session });
      });
    } catch (err) {
      console.error('WebSocket auth failed:', err);
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  });

  wss.on(
    'connection',
    async (
      clientWs: WebSocket,
      ctx: {
        dbUser: typeof users.$inferSelect;
        session: typeof speakingSessions.$inferSelect;
      },
    ) => {
      const { dbUser, session } = ctx;
      let turnCounter = 100;
      let candidateBuffer = '';
      let examinerBuffer = '';
      let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

      const flushTranscript = async (speaker: 'candidate' | 'examiner', text: string) => {
        const clean = text.trim();
        if (!clean) return;
        turnCounter += 1;
        try {
          await db.insert(speakingTurns).values({
            sessionId: session.id,
            part: session.currentPart,
            speaker,
            text: clean,
            turnIndex: turnCounter,
          });
        } catch (err) {
          console.error('Failed to persist live turn:', err);
        }
      };

      try {
        const voiceName = dbUser.preferredAccent === 'Australian' ? 'Kore' : 'Charon';
        const cueInfo = session.cueCardJson
          ? `Part 2 Cue Card if reached: "${session.cueCardJson.prompt}" (${session.cueCardJson.bullets.join('; ')})`
          : '';

        liveSession = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            systemInstruction: `You are ${session.examinerPersona}, an official IELTS Speaking Examiner conducting a ${session.mode} interview with ${dbUser.fullName || 'the candidate'} on theme "${session.topic}". ${cueInfo}
Rules:
- Greet warmly and ask one concise IELTS question at a time.
- Remember all prior answers in this session and never ask a question whose answer the candidate already gave.
- Never correct grammar or vocabulary mid-interview.
- Ask natural follow-up questions across Part 1, Part 2, and Part 3 depending on mode (${session.mode}).`,
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                candidateBuffer += content.inputTranscription.text;
                clientWs.send(
                  JSON.stringify({
                    type: 'input_transcript',
                    text: content.inputTranscription.text,
                  }),
                );
              }
              if (content?.outputTranscription?.text) {
                examinerBuffer += content.outputTranscription.text;
                clientWs.send(
                  JSON.stringify({
                    type: 'output_transcript',
                    text: content.outputTranscription.text,
                  }),
                );
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'audio',
                      audio: part.inlineData.data,
                    }),
                  );
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ type: 'interrupted' }));
              }
              if (content?.turnComplete) {
                if (candidateBuffer.trim()) {
                  void flushTranscript('candidate', candidateBuffer);
                  candidateBuffer = '';
                }
                if (examinerBuffer.trim()) {
                  void flushTranscript('examiner', examinerBuffer);
                  examinerBuffer = '';
                }
                clientWs.send(JSON.stringify({ type: 'turn_complete' }));
              }
            },
            onerror: (err) => {
              console.error('Gemini Live error:', err);
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  message: 'Live voice session encountered a connection error.',
                }),
              );
            },
          },
        });

        clientWs.send(JSON.stringify({ type: 'ready' }));
      } catch (err) {
        console.error('Failed to connect Gemini Live session:', err);
        clientWs.send(
          JSON.stringify({
            type: 'error',
            message: 'Unable to initialize real-time Gemini Live audio.',
          }),
        );
        clientWs.close();
        return;
      }

      clientWs.on('message', (raw) => {
        if (!liveSession) return;
        try {
          const msg = JSON.parse(raw.toString()) as {
            type?: string;
            audio?: string;
            text?: string;
          };
          if (msg.type === 'audio' && msg.audio) {
            liveSession.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (msg.type === 'text' && msg.text) {
            liveSession.sendRealtimeInput({ text: msg.text });
          }
        } catch (err) {
          console.error('Malformed live client payload:', err);
        }
      });

      clientWs.on('close', () => {
        if (candidateBuffer.trim()) void flushTranscript('candidate', candidateBuffer);
        if (examinerBuffer.trim()) void flushTranscript('examiner', examinerBuffer);
        try {
          liveSession?.close();
        } catch {
          // ignore close errors
        }
      });
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`IELTS Speaking AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
