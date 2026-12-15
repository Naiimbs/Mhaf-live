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

## Linked with Naiim's other agents (`src/notion.ts`)

With `NOTION_TOKEN` set (a Notion internal integration shared with both
databases):

- **AI Team Memory**: every fact saved with `remember` is also written to the
  Notion database `NOTION_MEMORY_DATA_SOURCE_ID`, and at join every agent
  reads the newest 100 facts from it. Naiim's Claude project agents use the
  same database through the Notion connector, so what one side learns, the
  other knows. Tick **Reviewed** once a fact is merged into the knowledge base.
- **Opportunities Radar**: Rim (and Amine, Hédi) can call
  `list_opportunities` to read the live radar (`NOTION_RADAR_DATA_SOURCE_ID`),
  best score first, skipping skipped/expired offers. Read only.
- If Notion is down, agents keep working from the local folder.

## Agents hear each other

After each answer, an agent sends its text to its teammates on the data
topic `mhaf.ai.said`. Teammates add it to their context, labelled as a
teammate (not the host), so the roundtable builds on what was said. This
never triggers a reply: agents still only answer the host.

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
npm test               # floor control, teams, memory, Notion, provider rotation, contract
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
| `NOTION_TOKEN` | No | Offline without it |
| `NOTION_RADAR_DATA_SOURCE_ID` | No | — |
| `NOTION_MEMORY_DATA_SOURCE_ID` | No | — |
| `AI_TEAM_MAX_TURNS_PER_AGENT` | No | `30` |
| `AI_TEAM_MAX_MINUTES` | No | `45` |

Keys live only in the worker's secret environment, never in the Next.js app
or the browser.

## Deploy

The **Deploy MHAF Live** workflow builds `ghcr.io/naiimbs/mhaf-ai-worker` and
runs it on the VPS as container `mhaf-ai-worker`, only if
`/opt/mhaf-live/ai-worker.env` exists. It publishes no ports and never touches
the app container.

**Setup from a phone (no SSH needed).** In GitHub, Settings → Secrets and
variables → Actions:

| Kind | Name | Required |
|---|---|---|
| Secret | `GOOGLE_API_KEY` | yes, this turns the setup on |
| Secret | `ANTHROPIC_API_KEY` | no (without it every agent uses Gemini) |
| Secret | `NOTION_TOKEN` | no (memory mirror + opportunities radar) |
| Variable | `NOTION_MEMORY_DATA_SOURCE_ID`, `NOTION_RADAR_DATA_SOURCE_ID` | with `NOTION_TOKEN` |
| Variable | `AI_LLM_PROVIDER` | no, default `rotate` |
| Variable | `AI_TEAM_ENABLED` | no, default `true` once `GOOGLE_API_KEY` exists |

Then run **Deploy MHAF Live**. The workflow writes `ai-worker.env` on the VPS
(LiveKit values are reused from the app's `.env`, nothing is printed), sets
`AI_TEAM_ENABLED` in the app `.env` (with a dated backup), creates
`/opt/mhaf-live/ai-knowledge` owned by UID 1000, and starts the worker. Without
`GOOGLE_API_KEY` it changes nothing.

Optional private knowledge files (`*.md`) can still be copied into
`/opt/mhaf-live/ai-knowledge` over SSH; without them the agents load the host's
facts from the Notion memory.

Then run **Deploy MHAF Live** again. Local alternative:

```bash
docker build -f ai-worker/Dockerfile -t mhaf-ai-worker .
docker run --env-file ai-worker/.env -v "$PWD/ai-worker/knowledge:/data/knowledge" mhaf-ai-worker
```

## Not done yet

- Not tested against a live LiveKit room or real Gemini/Claude keys.
- Rim reads the radar but does not search job boards herself; the
  opportunity agent fills the radar.
- Merging reviewed facts from AI Team Memory into the knowledge base files is
  still a manual (or Claude project) step.
- No transcript storage, summaries or avatars. Storing anything needs the
  consent and retention rules in `docs/ai-team-architecture.md` first.
- Tunisian Derja quality of STT/TTS must be checked by ear.
