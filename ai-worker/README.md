# MHAF Live — AI Team worker

A separately deployable LiveKit Agents worker that adds a virtual AI team to a
MHAF Live meeting. It does not run inside Next.js and changes nothing in
normal meetings: agents only join when the host presses **Add AI Team**.

## The teams

The host picks a team in the room: **My team** (default), **Product team** or **Everyone**.

| Agent | Team | Role | Voice |
|---|---|---|---|
| Amine | personal | Advisor: answers any question about any project; leads when nobody is named | Puck |
| Lina | personal | Marketing and personal brand | Leda |
| Hédi | personal | Talent manager: sells Naiim's services and skills | Orus |
| Rim | personal | Opportunity scout: jobs, missions, partnerships | Zephyr |
| Nour | product | Researcher; leads the product team | Kore |
| Yasmine | product | UX/UI Designer | Aoede |
| Karim | product | Developer | Charon |

Each agent is its own LiveKit participant (`kind=agent`, attribute
`mhaf.ai.role`). Pipeline per agent: Gemini STT → Gemini or Claude LLM →
Gemini TTS. In `rotate` mode agents alternate Gemini / Claude by speaking
order, and if the primary provider errors or times out (8 s), LiveKit's
`llm.FallbackAdapter` switches to the other one automatically.

## Knowledge and memory (`src/knowledge.ts`)

Every agent knows the same things about Naiim:

- At join, it reads every `*.md` file in `AI_TEAM_KNOWLEDGE_DIR` (copy the
  project's `knowledge-base/*.md` there) plus `learned.jsonl`.
- During the meeting, when Naiim states a new durable fact (a decision, a
  goal, a new client, a preference), the agent that answers calls its
  `remember` tool, which appends one line to `learned.jsonl`. Every agent
  reads it in the next meeting.
- Secret-looking text, duplicates and very short or long facts are refused.
- **This folder is private and must never be committed.** The repository is
  public; `knowledge/` is git-ignored and the Docker image keeps it on a
  volume (`/data/knowledge`).

## Who speaks (floor control, `src/floor.ts`)

- Agents listen **only to the host** (exact identity), never to guests or to
  each other, so agent-to-agent loops are impossible.
- Name an agent ("Lina, …", "يا هادي …", "Karim, …") → only that agent answers.
- Address the team ("Team…", "يا جماعة…", "l'équipe…") → roundtable, one agent
  at a time in a fixed order.
- Name nobody → Amine answers (Nour in the product team).
- Each agent has a budget (`AI_TEAM_MAX_TURNS_PER_AGENT`, `AI_TEAM_MAX_MINUTES`)
  and leaves the room when it is used up.

## How it is started

1. Host presses **Add AI Team** in the room (visible only when the server sets
   `AI_TEAM_ENABLED=true`).
2. `POST /api/meetings/[uid]/ai-team` checks the signed-in host owns the open
   meeting, then creates one LiveKit agent dispatch per role for agent name
   `mhaf-ai-team`, with metadata `{ role, hostIdentity, team, provider? }`; the request body takes
   `team: "personal" | "product" | "all"`.
3. This worker receives the jobs and joins. **Remove AI Team** calls `DELETE`
   on the same route, which cancels the dispatches and removes the agents.

## Local setup

```bash
cp .env.example .env   # fill in locally, never commit
npm install
npm test               # floor control, teams, memory, provider rotation, contract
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
| `AI_TEAM_KNOWLEDGE_DIR` | No | `./knowledge` (`/data/knowledge` in Docker) |
| `AI_TEAM_MAX_TURNS_PER_AGENT` | No | `30` |
| `AI_TEAM_MAX_MINUTES` | No | `45` |

Keys live only in the worker's secret environment, never in the Next.js app
or the browser.

## Deploy

```bash
docker build -f ai-worker/Dockerfile -t mhaf-ai-worker .
docker run --env-file ai-worker/.env -v /srv/mhaf-knowledge:/data/knowledge mhaf-ai-worker
```

## Not done yet

- Not tested against a live LiveKit room or real Gemini/Claude keys.
- Agents do not hear each other's answers yet (each only has the host's turns
  and its own replies in context).
- Rim cannot search live job boards from the meeting yet; she works from the
  knowledge base and what Naiim tells her.
- Learned facts stay on the worker's volume; syncing them back into the
  knowledge base files is manual for now.
- No transcript storage, summaries or avatars. Storing anything needs the
  consent and retention rules in `docs/ai-team-architecture.md` first.
- Tunisian Derja quality of STT/TTS must be checked by ear.
