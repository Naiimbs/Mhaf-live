# MHAF Live — AI Team worker

A separately deployable LiveKit Agents worker that adds a virtual AI team to a
MHAF Live meeting. It does not run inside Next.js and changes nothing in
normal meetings: agents only join when the host presses **Add AI Team**.

## The team

| Agent | Role | Voice | Default LLM in `rotate` mode |
|---|---|---|---|
| Nour | Researcher | Kore | Gemini (fallback Claude) |
| Yasmine | UX/UI Designer | Aoede | Claude (fallback Gemini) |
| Karim | Developer | Charon | Gemini (fallback Claude) |

Each agent is its own LiveKit participant (`kind=agent`, attribute
`mhaf.ai.role`). Pipeline per agent: Gemini STT → Gemini or Claude LLM →
Gemini TTS. If the primary provider errors or times out (8 s), LiveKit's
`llm.FallbackAdapter` switches to the other one automatically.

## Who speaks (floor control, `src/floor.ts`)

- Agents listen **only to the host** (exact identity), never to guests or to
  each other, so agent-to-agent loops are impossible.
- Name an agent ("Karim, …", "يا نور …", "Yasmine, …") → only that agent answers.
- Address the team ("Team…", "يا جماعة…", "l'équipe…") → roundtable, one agent
  at a time in order Nour → Yasmine → Karim.
- Name nobody → only the lead agent answers (`AI_TEAM_LEAD_ROLE`).
- Each agent has a budget (`AI_TEAM_MAX_TURNS_PER_AGENT`, `AI_TEAM_MAX_MINUTES`)
  and leaves the room when it is used up.

## How it is started

1. Host presses **Add AI Team** in the room (visible only when the server sets
   `AI_TEAM_ENABLED=true`).
2. `POST /api/meetings/[uid]/ai-team` checks the signed-in host owns the open
   meeting, then creates one LiveKit agent dispatch per role for agent name
   `mhaf-ai-team`, with metadata `{ role, hostIdentity, team, provider? }`.
3. This worker receives the jobs and joins. **Remove AI Team** calls `DELETE`
   on the same route, which cancels the dispatches and removes the agents.

## Local setup

```bash
cp .env.example .env   # fill in locally, never commit
npm install
npm test               # floor control, budget, provider rotation, contract
npm run typecheck
npm run dev
```

Node.js 24 is required to run the worker (it runs TypeScript directly).

## Environment

| Variable | Required | Default |
|---|---:|---|
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Yes | — |
| `GOOGLE_API_KEY` | Yes | — |
| `ANTHROPIC_API_KEY` | No | Gemini-only team without it |
| `AI_LLM_PROVIDER` | No | `rotate` (`gemini`, `claude`) |
| `GEMINI_MODEL` | No | `gemini-3.5-flash` |
| `CLAUDE_MODEL` | No | `claude-opus-5-5` |
| `GEMINI_STT_MODEL` | No | `gemini-3.5-transcribe-live` |
| `GEMINI_TTS_MODEL` | No | `gemini-3.8-flash-tts` |
| `AI_TEAM_LEAD_ROLE` | No | `researcher` |
| `AI_TEAM_MAX_TURNS_PER_AGENT` | No | `30` |
| `AI_TEAM_MAX_MINUTES` | No | `45` |

Keys live only in the worker's secret environment, never in the Next.js app
or the browser.

## Deploy

```bash
docker build -f ai-worker/Dockerfile -t mhaf-ai-worker .
docker run --env-file ai-worker/.env mhaf-ai-worker
```

## Not done yet

- Not tested against a live LiveKit room or real Gemini/Claude keys.
- Agents do not hear each other's answers yet (each only has the host's turns
  and its own replies in context).
- No transcript storage, summaries or avatars. Storing anything needs the
  consent and retention rules in `docs/ai-team-architecture.md` first.
- Tunisian Derja quality of STT/TTS must be checked by ear.
