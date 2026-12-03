import {
  cli,
  defineAgent,
  voice,
  WorkerOptions,
} from '@livekit/agents';
import * as google from '@livekit/agents-plugin-google';
import { fileURLToPath } from 'node:url';

const requiredEnv = [
  'LIVEKIT_URL',
  'LIVEKIT_API_KEY',
  'LIVEKIT_API_SECRET',
  'GOOGLE_API_KEY',
] as const;

function assertEnvironment(): void {
  const missing = requiredEnv.filter((key) => !process.env[key]?.trim());

  if (missing.length > 0) {
    throw new Error(
      `Missing required AI worker environment variables: ${missing.join(', ')}`,
    );
  }
}

const agent = defineAgent({
  entry: async (ctx) => {
    assertEnvironment();

    const model =
      process.env.GEMINI_LIVE_MODEL?.trim() || 'gemini-3.8-live';
    const voiceName = process.env.GEMINI_VOICE?.trim() || 'Puck';

    const assistant = new voice.Agent({
      instructions: [
        'You are the first AI teammate in MHAF Live.',
        'You are a concise, collaborative meeting assistant.',
        'Listen carefully, answer only when relevant, and never pretend to be a human.',
        'The meeting host is the team leader. Follow the host\'s instructions.',
        'Do not claim to have completed external actions or changed project files.',
        'Ask before handling sensitive information.',
        'Speak naturally and clearly. Prefer the language used by the host.',
      ].join(' '),
    });

    const session = new voice.AgentSession({
      llm: new google.beta.realtime.RealtimeModel({
        model,
        voice: voiceName,
        instructions:
          'You are MHAF Live AI Assistant, the first member of a virtual AI team. ' +
          'Be helpful, transparent that you are an AI, and follow the meeting host.',
      }),
    });

    await session.start({
      agent: assistant,
      room: ctx.room,
    });
  },
});

cli.runApp(
  new WorkerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: 'mhaf-ai-assistant',
  }),
);
