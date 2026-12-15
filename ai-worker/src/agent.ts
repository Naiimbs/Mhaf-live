/**
 * MHAF Live AI Team worker.
 *
 * MHAF Live dispatches this agent once per role (Researcher, Designer,
 * Developer) into a meeting room. Each job is its own LiveKit participant
 * with its own voice. Every agent:
 *  - listens only to the host (exact identity from dispatch metadata),
 *  - transcribes with Gemini STT, thinks with Gemini or Claude (with automatic
 *    fallback to the other provider), speaks with Gemini TTS,
 *  - answers only when the floor rules in floor.ts give it the turn,
 *  - stops after its turn/minute budget.
 */
import {
  cli,
  defineAgent,
  llm,
  voice,
  type JobContext,
  type JobProcess,
  WorkerOptions,
} from '@livekit/agents';
import * as anthropic from '@livekit/agents-plugin-anthropic';
import * as google from '@livekit/agents-plugin-google';
import * as silero from '@livekit/agents-plugin-silero';
import { RoomEvent } from '@livekit/rtc-node';
import { fileURLToPath } from 'node:url';
import { parseDispatchMetadata, primaryProvider, providerOrder, type ProviderMode } from './dispatch.ts';
import { decideFloor, parseAddressing, TurnBudget } from './floor.ts';
import { KnowledgeStore, MEMORY_CATEGORIES, MEMORY_RULES, presenceNote, PRIVACY_RULES } from './knowledge.ts';
import { formatOpportunities, NotionClient } from './notion.ts';
import { buildInstructions, getRole, teammateNote, type ProviderId, type RoleId } from './roles.ts';

const AGENT_NAME = 'mhaf-ai-team';
const ROLE_ATTRIBUTE = 'mhaf.ai.role';
const AGENT_STATE_ATTRIBUTE = 'lk.agent.state';
const BUSY_STATES = new Set(['thinking', 'speaking']);
/** Agents share what they said with each other on this data-stream topic. */
const TEAM_TOPIC = 'mhaf.ai.said';
/** Roles that may read the live Opportunities Radar. */
const RADAR_ROLES: RoleId[] = ['scout', 'advisor', 'talent'];

function env(name: string, fallback?: string): string {
  const value = process.env[name]?.trim();
  if (value) return value;
  if (fallback !== undefined) return fallback;
  throw new Error(`Missing required AI worker environment variable: ${name}`);
}

function assertEnvironment(): void {
  for (const name of ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'GOOGLE_API_KEY']) env(name);
}

function providerModeFromEnv(): ProviderMode {
  const mode = env('AI_LLM_PROVIDER', 'rotate');
  if (mode === 'gemini' || mode === 'claude' || mode === 'rotate') return mode;
  throw new Error('AI_LLM_PROVIDER must be gemini, claude or rotate.');
}

function buildProviderLlm(provider: ProviderId): llm.LLM | null {
  if (provider === 'claude') {
    // Claude is optional: without a key the team runs on Gemini only.
    if (!process.env.ANTHROPIC_API_KEY?.trim()) return null;
    return new anthropic.LLM({ model: env('CLAUDE_MODEL', 'claude-opus-5-5'), maxTokens: 1024 });
  }
  return new google.LLM({ model: env('GEMINI_MODEL', 'gemini-3.5-flash'), maxOutputTokens: 1024 });
}

/** Primary provider first, the other one as automatic fallback. */
function buildLlm(primary: ProviderId): llm.LLM {
  const llms = providerOrder(primary)
    .map(buildProviderLlm)
    .filter((model): model is llm.LLM => model !== null);
  if (llms.length === 0) throw new Error('No LLM provider is configured.');
  if (llms.length === 1) return llms[0]!;
  // Gemini rejects request deadlines under 10 s ("Minimum allowed deadline is 10s").
  return new llm.FallbackAdapter({ llms, attemptTimeout: 15 });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Roundtable: wait until every teammate that speaks before us has had its
 * turn (seen busy, then back to listening), with a hard upper bound.
 */
async function waitForTeammates(ctx: JobContext, roles: RoleId[], maxWaitMs = 45_000): Promise<void> {
  if (roles.length === 0) return;
  const deadline = Date.now() + maxWaitMs;
  const seenBusy = new Set<RoleId>();
  let quietSince: number | null = null;
  // Give earlier agents a moment to start thinking before we judge them idle.
  await sleep(700);
  while (Date.now() < deadline) {
    let anyBusy = false;
    for (const participant of ctx.room.remoteParticipants.values()) {
      const role = participant.attributes[ROLE_ATTRIBUTE] as RoleId | undefined;
      if (!role || !roles.includes(role)) continue;
      if (BUSY_STATES.has(participant.attributes[AGENT_STATE_ATTRIBUTE] ?? '')) {
        seenBusy.add(role);
        anyBusy = true;
      }
    }
    if (anyBusy) {
      quietSince = null;
    } else {
      quietSince ??= Date.now();
      const allDone = roles.every((role) => seenBusy.has(role));
      // Done when each earlier agent spoke and finished, or nobody started for 4s.
      if ((allDone && Date.now() - quietSince > 600) || Date.now() - quietSince > 4_000) return;
    }
    await sleep(250);
  }
}

interface TeamAgentOptions {
  ctx: JobContext;
  role: RoleId;
  team: RoleId[];
  leadRole: RoleId | null;
  budget: TurnBudget;
  instructions: string;
}

class TeamAgent extends voice.Agent {
  private readonly opts: TeamAgentOptions;
  private leaving = false;

  constructor(opts: TeamAgentOptions & { knowledge: KnowledgeStore; radar?: { client: NotionClient; dataSourceId: string } }) {
    const { knowledge, role, radar } = opts;
    const radarTools =
      radar && RADAR_ROLES.includes(role)
        ? {
            list_opportunities: llm.tool({
              description:
                "Read Naiim's live Opportunities Radar (jobs, missions, partnerships found by his opportunity agent), best score first.",
              parameters: {
                type: 'object',
                properties: { limit: { type: 'number', description: 'How many offers, 1 to 15. Default 8.' } },
                additionalProperties: false,
              },
              execute: async (args: { limit?: unknown }) => {
                const limit = typeof args.limit === 'number' ? Math.min(Math.max(Math.round(args.limit), 1), 15) : 8;
                try {
                  return formatOpportunities(await radar.client.listOpportunities(radar.dataSourceId, limit));
                } catch (error) {
                  console.warn('[ai-team] radar unavailable:', error instanceof Error ? error.message : error);
                  return 'The Opportunities Radar is not reachable right now.';
                }
              },
            }),
          }
        : undefined;
    super({
      instructions: opts.instructions,
      tools: {
        ...(radarTools ?? {}),
        remember: llm.tool({
          description:
            'Save one new durable fact about the host (Naiim) to long-term memory, shared with the whole AI team for future meetings.',
          parameters: {
            type: 'object',
            properties: {
              fact: { type: 'string', description: 'One short, self-contained sentence in English.' },
              category: { type: 'string', enum: [...MEMORY_CATEGORIES] },
            },
            required: ['fact', 'category'],
            additionalProperties: false,
          },
          execute: async (args: { fact?: unknown; category?: unknown }) => {
            const result = await knowledge.remember(args.fact, args.category, role);
            return result.ok ? 'Saved to long-term memory.' : `Not saved: ${result.reason}.`;
          },
        }),
      },
    });
    this.opts = opts;
  }

  override async onUserTurnCompleted(_chatCtx: llm.ChatContext, newMessage: llm.ChatMessage): Promise<void> {
    const text = newMessage.textContent ?? '';
    const { role, leadRole, team, budget, ctx } = this.opts;
    const decision = decideFloor(role, parseAddressing(text), leadRole, team);
    if (!decision.respond) throw new voice.StopResponse();
    if (!budget.tryConsume()) {
      void this.leaveMeeting();
      throw new voice.StopResponse();
    }
    await waitForTeammates(ctx, decision.waitFor);
  }

  private async leaveMeeting(): Promise<void> {
    if (this.leaving) return;
    this.leaving = true;
    await this.session.say('I have reached my time limit for this meeting. Goodbye.', { allowInterruptions: false });
    this.opts.ctx.shutdown('ai-team budget exhausted');
  }
}

const agent = defineAgent({
  prewarm: async (proc: JobProcess) => {
    proc.userData.vad = await silero.VAD.load();
  },
  entry: async (ctx: JobContext) => {
    assertEnvironment();
    const metadata = parseDispatchMetadata(ctx.job.metadata);
    const role = getRole(metadata.role)!;
    const mode = metadata.provider ?? providerModeFromEnv();
    const primary = primaryProvider(mode, role.order);
    const leadRole = metadata.leadRole;
    const notionToken = process.env.NOTION_TOKEN?.trim();
    const notion = notionToken ? new NotionClient(notionToken, env('NOTION_VERSION', '2025-09-03')) : undefined;
    const memoryDataSourceId = process.env.NOTION_MEMORY_DATA_SOURCE_ID?.trim();
    const radarDataSourceId = process.env.NOTION_RADAR_DATA_SOURCE_ID?.trim();
    const knowledge = new KnowledgeStore(
      env('AI_TEAM_KNOWLEDGE_DIR', './knowledge'),
      notion && memoryDataSourceId ? { client: notion, dataSourceId: memoryDataSourceId } : undefined,
    );
    const radar = notion && radarDataSourceId ? { client: notion, dataSourceId: radarDataSourceId } : undefined;
    const knowledgeText = await knowledge.load();
    const baseInstructions = [buildInstructions(role.id, metadata.team), PRIVACY_RULES, MEMORY_RULES, knowledgeText]
      .filter(Boolean)
      .join('\n\n');
    const guestCount = () =>
      [...ctx.room.remoteParticipants.values()].filter(
        (p) => p.identity !== metadata.hostIdentity && !p.attributes[ROLE_ATTRIBUTE] && !p.identity.startsWith('agent-'),
      ).length;
    const instructions = `${baseInstructions}\n\n${presenceNote(guestCount())}`;
    const budget = new TurnBudget(
      Number(env('AI_TEAM_MAX_TURNS_PER_AGENT', '30')),
      Number(env('AI_TEAM_MAX_MINUTES', '45')),
    );

    await ctx.connect();
    await ctx.room.localParticipant?.setAttributes({ [ROLE_ATTRIBUTE]: role.id, 'mhaf.ai.provider': primary });

    const session = new voice.AgentSession({
      vad: ctx.proc.userData.vad as silero.VAD,
      stt: new google.beta.GeminiSTT({ model: env('GEMINI_STT_MODEL', 'gemini-3.5-transcribe-live') }),
      llm: buildLlm(primary),
      tts: new google.beta.TTS({ model: env('GEMINI_TTS_MODEL', 'gemini-3.8-flash-tts'), voiceName: role.voice }),
    });

    const teamAgent = new TeamAgent({ ctx, role: role.id, team: metadata.team, leadRole, budget, instructions, knowledge, radar });
    // Keep the privacy rule accurate when guests join or leave.
    const refreshPresence = () => {
      void teamAgent.updateInstructions(`${baseInstructions}\n\n${presenceNote(guestCount())}`).catch(() => undefined);
    };
    ctx.room.on(RoomEvent.ParticipantConnected, refreshPresence);
    ctx.room.on(RoomEvent.ParticipantDisconnected, refreshPresence);
    ctx.room.on(RoomEvent.ParticipantAttributesChanged, refreshPresence);

    await session.start({
      agent: teamAgent,
      room: ctx.room,
      inputOptions: { participantIdentity: metadata.hostIdentity, closeOnDisconnect: true },
    });

    // Shared context: tell teammates what this agent said, and hear what they said.
    const teammateIdentities = () =>
      [...ctx.room.remoteParticipants.values()].filter((p) => p.attributes[ROLE_ATTRIBUTE]).map((p) => p.identity);
    session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (event) => {
      const item = event.item;
      if (item.type !== 'message' || item.role !== 'assistant' || item.interrupted) return;
      const text = item.textContent?.trim();
      const destinationIdentities = teammateIdentities();
      if (!text || destinationIdentities.length === 0) return;
      void ctx.room.localParticipant
        ?.sendText(text, { topic: TEAM_TOPIC, destinationIdentities, attributes: { role: role.id } })
        .catch(() => undefined);
    });
    ctx.room.registerTextStreamHandler(TEAM_TOPIC, (reader) => {
      void (async () => {
        const text = await reader.readAll();
        const fromRole = reader.info.attributes?.role ?? '';
        if (fromRole === role.id || !metadata.team.includes(fromRole as RoleId)) return;
        const note = teammateNote(fromRole, text);
        if (!note) return;
        const chatCtx = teamAgent.chatCtx.copy();
        chatCtx.addMessage({ role: 'user', content: note });
        await teamAgent.updateChatCtx(chatCtx);
      })().catch((error: unknown) => console.warn('[ai-team] teammate note failed:', error instanceof Error ? error.message : error));
    });
  },
});

export default agent;

cli.runApp(
  new WorkerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: AGENT_NAME,
  }),
);
