# MHAF Live — AI Team Architecture

**Status:** Proposed architecture and implementation gate; no AI meeting runtime is delivered by this document.
**Product decision:** Hybrid. Keep MHAF Live as the existing meeting platform and add AI Team as an opt-in workspace within it.
**Primary domain:** `meet.naiimbsili.com`

## 1. Executive summary

Extend MHAF Live with a virtual AI team that can join a LiveKit room as named participants, listen to a host under explicit consent, speak with distinct voices, and collaborate through a bounded orchestrator. Claude is the language/reasoning provider. LiveKit remains the media transport. Avatar rendering, speech-to-text (STT), and text-to-speech (TTS) are provider adapters rather than assumptions embedded in the domain model.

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
              │     ├── Claude provider adapter
              │     ├── Agent profiles and task delegation
              │     └── Shared project context / task service
              ├── LiveKit integration
              │     ├── AI participant identity and token policy
              │     └── Room lifecycle / participant state
              ├── STT adapter
              ├── TTS adapter
              └── Avatar video adapter (later phase)

Persistence:
  PostgreSQL + Prisma (target durable source of truth)
  ├── AI agent definitions
  ├── AI meeting sessions and participants
  ├── messages / transcript segments (consent-gated)
  ├── tasks and decisions
  └── provider and retention metadata
```

The AI runtime should run as a separately deployable worker/service, not as a long-lived process inside a Next.js request handler. Next.js authenticates the host, authorizes the meeting and issues short-lived, narrowly scoped credentials or signed internal job requests. The worker joins the LiveKit room using server-only credentials.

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

### LiveKit participant

An AI participant is a distinct server-controlled participant identity. The worker publishes audio and, in a later phase, an avatar video track. The browser displays participant metadata and speaking state from trusted room events. Do not simulate a real human camera feed or label a static illustration as live video.

### Voice and avatar providers

Keep STT, TTS and avatar rendering behind interfaces. Choose providers after comparing language coverage (Arabic, French and English), latency, streaming support, data processing terms, retention, pricing and LiveKit integration. No provider is selected by this architecture document.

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
- Keep Anthropic API keys, LiveKit API secrets and STT/TTS credentials in server-side deployment secrets.
- Add rate limits, concurrency limits, per-meeting budgets and provider timeouts.
- Require explicit consent before transcription or recording; show a persistent in-room indicator and allow participants to withdraw where applicable.
- Define transcript/audio/video retention, deletion, export and access rules before enabling persistence.
- Redact secrets and unnecessary personal data from logs.
- Use signed/idempotent webhooks for room lifecycle events.
- Do not enable multi-replica writes until transactional persistence and distributed rate limiting/idempotency are verified.

## 7. Staged implementation plan

### Phase 0 — Foundation (this branch)
- Establish Claude Code repository guidance and specialist agent profiles.
- Record verified architecture, boundaries, acceptance gates and provider decisions.
- No runtime behavior or production deployment changes.

### Phase 1 — Persistence and domain readiness
- Inventory every active JSON-store operation and caller.
- Reconcile Prisma schema with current TypeScript entities and migration history.
- Design additive migrations and an idempotent import preserving IDs/UIDs.
- Add transactional booking conflict constraints and cross-process concurrency tests.
- Verify backup/restore and explicit failure behavior before cutover.
- Require maintainer approval before production data migration.

### Phase 2 — AI backend foundation
- Add server-only Claude provider adapter with typed input/output and timeout handling.
- Add agent profile registry, orchestrator state machine and bounded turn queue.
- Add authenticated AI meeting session APIs and audit events.
- Unit/integration test authorization, cancellation, budgets, rate limits and loop prevention.

### Phase 3 — LiveKit AI participant
- Implement a separately deployable LiveKit Agents worker.
- Join a room as an AI participant with least-privilege identity and server-only credentials.
- Implement audio publish, speaking state, reconnect and clean shutdown.
- Test host-only controls and room expiry.

### Phase 4 — Speech and meeting intelligence
- Select STT/TTS providers after language, privacy, latency and pricing review.
- Add consent UI and transcript lifecycle.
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

1. Which STT/TTS provider meets Arabic, French and English requirements with acceptable latency and data terms?
2. Should AI audio be streamed through LiveKit Agents worker or a custom media pipeline? Prefer the supported LiveKit Agents path after a minimal proof of concept.
3. Which avatar provider can publish a real-time video track into the same LiveKit room?
4. What are the meeting duration, concurrency and monthly spend limits?
5. What retention policy applies to transcripts, messages and generated tasks?

## 10. Reference documentation

- MHAF Live current architecture: `docs/architecture.md`
- Active data model: `docs/data-model.md`
- Database migration strategy: `docs/database-persistence-strategy.md`
- Implementation roadmap: `docs/implementation-roadmap.md`
- Claude Code subagents: https://docs.anthropic.com/en/docs/claude-code/sub-agents
- LiveKit Agents: https://docs.livekit.io/agents/
- LiveKit server SDK: https://docs.livekit.io/
