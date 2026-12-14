# MHAF Live — AI Team Architecture

**Status (2026-12-14):** 7-agent AI Team in two teams (personal: Advisor, Brand & Marketing, Talent Manager, Opportunity Scout; product: Researcher, UX/UI Designer, Developer) with a shared private knowledge base and a `remember` tool for long-term memory, implemented behind `AI_TEAM_ENABLED`: worker with floor control and Gemini/Claude rotation with automatic fallback, host-only dispatch API, room UI button, AI badges and an in-room AI indicator. Unit-tested and build-checked; not yet tested in a live LiveKit room or deployed. See `ai-worker/README.md`.

**Product decision (2026-12-14):** start directly with the 3-agent team, not a single agent. Agents use a pipeline (STT → LLM → TTS) instead of Gemini Live realtime so Gemini and Claude can be swapped per agent and turns can be gated.
**Product decision:** Hybrid. Keep MHAF Live as the existing meeting platform and add AI Team as an opt-in workspace within it.
**Primary domain:** `meet.naiimbsili.com`
**Primary AI runtime provider:** Google Gemini (Gemini Live API), behind a provider-neutral server-side interface.
**Media layer:** LiveKit, with a separately deployable LiveKit Agents worker.

## 1. Executive summary

Extend MHAF Live with a virtual AI team that can join a LiveKit room as named participants, listen to a host under explicit consent, speak with distinct voices, and collaborate through a bounded orchestrator. Google Gemini is the primary language/reasoning and realtime multimodal provider for the initial implementation. Claude/Anthropic may be added later as an optional provider adapter; the domain model and orchestration layer must not depend on either vendor. LiveKit remains the media transport. Avatar rendering and any speech services not provided by the chosen Gemini/LiveKit path remain provider adapters.

The first release should support the host plus three AI agents:
- Researcher
- UX/UI Designer
- Developer

A Team Manager/Orchestrator coordinates turns and tasks; it should not be represented as an extra talking participant in the initial MVP.

## 2. Repository audit — verified facts

The current repository is a Next.js App Router application using React, TypeScript, Tailwind CSS, Radix UI, LiveKit client/server SDKs and Prisma.

Existing capabilities documented in the repository:
- Host authentication and dashboard.
- Public booking flow and time-zone-aware availability validation.
- Manual and instant meetings as distinct Meeting records.
- Room access checks and server-side LiveKit token issuance.
- LiveKit-powered room client.

Important persistence finding:
- Active bookings and meetings are stored by `src/lib/db/` in `data/mhaf_live_db.json`.
- Prisma/PostgreSQL is present, but is not the authoritative persistence layer for these flows.
- The JSON mutation lock is process-local and does not provide distributed transactions or multi-replica safety.
- Existing Booking and Meeting IDs, UIDs, source values and links must remain compatible during any migration.

Not currently delivered:
- AI agents in rooms.
- Speech transcription.
- AI summaries or action items.
- Production recording/archival.

These are constraints for implementation, not capabilities to advertise.

## 3. Target architecture

```text
MHAF Live (Next.js)
  ├── Existing scheduling, auth, calendar and room journeys
  └── AI Team workspace (opt-in)
        ├── Agent roster and meeting setup
        ├── Meeting controls and live transcript UI
        └── AI meeting API (authenticated server routes)
              ├── AI Orchestrator (turn manager + policy)
              │     ├── Provider-neutral model interface
              │     │     ├── Google Gemini Live adapter (primary)
              │     │     └── Claude adapter (optional future)
              │     ├── Agent profiles and task delegation
              │     └── Shared project context / task service
              ├── LiveKit integration
              │     ├── AI participant identity and token policy
              │     └── Room lifecycle / participant state
              ├── LiveKit Agents worker (separate service)
              ├── STT/TTS adapter where needed
              └── Avatar video adapter (later phase)

Persistence:
  PostgreSQL + Prisma (target durable source of truth)
  ├── AI agent definitions
  ├── AI meeting sessions and participants
  ├── messages / transcript segments (consent-gated)
  ├── tasks and decisions
  └── provider and retention metadata
```

The AI runtime should run as a separately deployable worker/service, not as a long-lived process inside a Next.js request handler. Next.js authenticates the host, authorizes the meeting and issues short-lived, narrowly scoped credentials or signed internal job requests. The worker joins the LiveKit room using server-only credentials. Validate the current LiveKit Agents and Gemini Live integration versions with a minimal proof of concept before committing to a worker language/runtime.

## 4. Runtime responsibilities

### Orchestrator

- Accept only authenticated host requests and authorized room events.
- Maintain a finite state machine: idle → listening → deciding → agent-speaking → waiting → ended.
- Select one agent per speaking turn unless the host explicitly requests a structured roundtable.
- Enforce a turn queue, maximum response duration, cancellation and per-meeting budget.
- Prevent agent-to-agent infinite loops; use a finite maximum number of follow-up turns.
- Record decisions and tasks only after they are emitted by an agent and accepted according to product policy.
- Never let an agent execute arbitrary code, access secrets, or perform external side effects without explicit tool authorization.

### Agent profiles

Each agent profile contains a stable ID, display name, role, system instructions, enabled tools, voice profile key, avatar profile key, language preferences and status. Provider secrets and raw credentials are never stored in profile JSON or sent to the browser.

### Model provider boundary

Define typed, provider-neutral capabilities for text/reasoning, realtime audio/video input where supported, streaming output, cancellation, usage reporting and structured tool calls. Gemini Live is the first adapter and should use supported Google/LiveKit SDK integration rather than a bespoke media protocol where practical. Keep provider-specific session configuration inside the adapter. Claude is optional and must not be required for the MVP. Do not assume model feature parity across providers.

### LiveKit participant

An AI participant is a distinct server-controlled participant identity. The worker publishes audio and, in a later phase, an avatar video track. The browser displays participant metadata and speaking state from trusted room events. Do not simulate a real human camera feed or label a static illustration as live video.

### Voice and avatar providers

Evaluate the Gemini Live audio capabilities and LiveKit Agents integration first. Keep STT, TTS and avatar rendering behind interfaces so that a specialist provider can be selected if Gemini's supported voices/languages, latency, privacy, retention or cost do not meet requirements. Explicitly test Tunisian Arabic/Modern Standard Arabic, French and English; do not assume language quality. Compare data processing terms, retention, streaming support and total cost before selection.

## 5. Data model proposal

Do not add these models to the live schema until the persistence audit and migration plan are approved.

Suggested entities:
- `AiAgent`: owner/workspace, stable key, name, role, instruction version, enabled tools, voice/avatar provider references, active flag.
- `AiMeetingSession`: existing Meeting relation/UID, host, status, consent state, started/ended timestamps, runtime version and usage limits.
- `AiMeetingParticipant`: session, agent, LiveKit identity, join/leave timestamps, participant state.
- `AiMessage`: session, speaker type/id, text, sequence, timestamps, visibility and retention metadata.
- `AiTask`: session/project, owner agent, title, description, status, priority, approval state and timestamps.
- `AiDecision`: session, decision text, proposer, host approval state and timestamps.
- `AiConsentEvent`: session, participant, consent purpose, policy version, choice and timestamp.
- `AiProviderUsage`: session, provider/model, input/output usage, duration and cost estimate; never store secrets.

Keep the existing Meeting and Booking identifiers intact. Avoid duplicating meeting lifecycle state. Add relations only after confirming the current TypeScript domain and Prisma migration history.

## 6. Security, privacy and operational requirements

- Host authorization must be checked server-side for every AI session, task and transcript read/write.
- AI worker credentials must be separate from browser credentials and scoped to a single room/session.
- Keep Google AI/Gemini API keys, optional Anthropic keys, LiveKit API secrets and STT/TTS credentials in server-side deployment secrets.
- Add rate limits, concurrency limits, per-meeting budgets and provider timeouts.
- Require explicit consent before transcription or recording; show a persistent in-room indicator and allow participants to withdraw where applicable.
- Define transcript/audio/video retention, deletion, export and access rules before enabling persistence.
- Redact secrets and unnecessary personal data from logs.
- Use signed/idempotent webhooks for room lifecycle events.
- Do not enable multi-replica writes until transactional persistence and distributed rate limiting/idempotency are verified.

## 7. Staged implementation plan

### Phase 0 — Foundation and worker proof of concept (this branch)
- Establish repository guidance, specialist agent profiles and provider boundaries.
- Add an isolated Node.js LiveKit Agents worker using the Google Gemini Live plugin.
- Read Google and LiveKit credentials only from worker environment variables.
- Keep the worker opt-in: no automatic room dispatch, host UI changes, persistence changes or production deployment.
- Validate the worker in a dedicated test room before integrating it with authenticated host controls.

### Phase 1 — Persistence and domain readiness
- Inventory every active JSON-store operation and caller.
- Reconcile Prisma schema with current TypeScript entities and migration history.
- Design additive migrations and an idempotent import preserving IDs/UIDs.
- Add transactional booking conflict constraints and cross-process concurrency tests.
- Verify backup/restore and explicit failure behavior before cutover.
- Require maintainer approval before production data migration.

### Phase 2 — AI backend foundation
- Add server-only provider-neutral model interfaces and a Google Gemini Live adapter with typed input/output, streaming and timeout/cancellation handling.
- Add agent profile registry, orchestrator state machine and bounded turn queue.
- Add authenticated AI meeting session APIs and audit events.
- Unit/integration test authorization, cancellation, budgets, rate limits and loop prevention.
- Keep Claude/Anthropic as an optional future adapter; do not add it as a required runtime dependency.

### Phase 3 — LiveKit AI participant
- Extend and validate the isolated worker in a dedicated test room before host-facing dispatch.
- Implement authenticated, host-authorized dispatch from MHAF Live only after the worker proof of concept passes.
- Join a room as an AI participant with least-privilege identity and server-only credentials.
- Implement audio publish, speaking state, reconnect and clean shutdown.
- Test host-only controls and room expiry.

### Phase 4 — Speech and meeting intelligence
- Validate Gemini Live audio input/output for target languages and real-time latency.
- Add consent UI and transcript lifecycle; if an external STT/TTS service is needed, select it through the adapter boundary.
- Add summaries, decisions and action items with host review/approval.

### Phase 5 — Video avatars and product UI
- Add provider-backed avatar video track and lip-sync.
- Add AI Team setup, participant roster, turn controls, transcript and task panel.
- Test mobile, accessibility, network interruption and reduced-motion behavior.

## 8. MVP acceptance criteria

- Normal MHAF Live meetings remain unchanged when AI Team is not enabled.
- Host can create an AI Team session only for a meeting they own or are authorized to manage.
- Exactly one AI participant can publish speech at a time.
- Host can interrupt, mute, remove or end an AI participant.
- Agents cannot start unbounded agent-to-agent conversations.
- All provider secrets remain server-side.
- AI messages and tasks are associated with the correct meeting/session.
- Transcription is disabled until consent is explicitly recorded.
- Unit, integration and end-to-end tests cover authorization, turn-taking, failure/reconnect and cleanup.
- Production deployment remains a separate, manually approved release.

## 9. Open decisions before runtime implementation

1. Which Gemini Live model/API configuration meets latency, language, quality and cost requirements?
2. Does the validated LiveKit Agents Gemini integration cover all required realtime audio flows, or is a custom media bridge needed?
3. Should any separate STT/TTS provider be used for improved Arabic/French/English quality?
4. Which avatar provider can publish a real-time video track into the same LiveKit room?
5. What are the meeting duration, concurrency and monthly spend limits?
6. What retention policy applies to transcripts, messages and generated tasks?

## 10. Reference documentation

- MHAF Live current architecture: `docs/architecture.md`
- Active data model: `docs/data-model.md`
- Database migration strategy: `docs/database-persistence-strategy.md`
- Implementation roadmap: `docs/implementation-roadmap.md`
- Claude Code subagents: https://docs.anthropic.com/en/docs/claude-code/sub-agents
- Gemini Live API: https://ai.google.dev/gemini-api/docs/live
- LiveKit Agents: https://docs.livekit.io/agents/
- LiveKit Gemini integration: https://docs.livekit.io/agents/integrations/realtime/gemini/
- LiveKit server SDK: https://docs.livekit.io/
