# MHAF Live — Claude Code Project Guide

## Product direction

MHAF Live is the existing scheduling and real-time video meeting application. The planned AI Team capability must be added as an opt-in workspace/module inside the existing product. Preserve normal meetings and all existing host/guest journeys.

## Verified repository facts

- Next.js App Router, React 19, TypeScript, Tailwind CSS, Radix UI.
- LiveKit is the existing real-time media layer. Server-side code issues room access tokens.
- Current routes include public booking, host dashboard, meeting creation, room access and LiveKit connection details.
- Active bookings and meetings are persisted in `src/lib/db/` to `data/mhaf_live_db.json`.
- Prisma/PostgreSQL exists in the repository but is NOT currently the authoritative store for bookings and meetings.
- The JSON store uses an in-process lock only. It is not safe for multi-process or multi-replica transactional booking writes.
- Existing room UIDs and Booking–Meeting relationships must remain compatible.
- Transcription, recording, AI summaries and AI action items are not currently released capabilities.

Read these documents before making architecture or persistence changes:
- `docs/architecture.md`
- `docs/data-model.md`
- `docs/database-persistence-strategy.md`
- `docs/implementation-roadmap.md`
- `docs/ai-team-architecture.md`

## Non-negotiable engineering rules

1. Do not modify `master`; work on a focused feature branch and open a pull request.
2. Do not replace or remove existing meeting, booking, authentication, calendar or LiveKit behavior.
3. Do not claim Prisma is the active source of truth until the JSON-to-PostgreSQL migration is implemented, tested and explicitly cut over.
4. Do not deploy, run production migrations, modify production secrets, or touch production data.
5. Never read, print, commit, or expose real `.env` values, credentials, tokens, meeting links or personal data.
6. Keep Google AI/Gemini, optional Anthropic and LiveKit secrets server-side. Never prefix secrets with `NEXT_PUBLIC_`.
7. Treat transcription, recording and AI-generated meeting data as personal data. Require explicit participant consent, visible indicators, access controls, retention and deletion behavior before enabling them.
8. Use bounded agent turns, explicit turn ownership and cancellation. Never allow uncontrolled agent-to-agent loops or overlapping TTS streams.
9. Validate all client input on the server and enforce host/room authorization on every AI meeting endpoint.
10. Add tests for each behavior change. Run the relevant unit tests and production build when a local runtime is available. State clearly when tests could not be run.

## Preferred implementation sequence

1. Audit the existing route, auth, room and persistence contracts.
2. Design the additive AI Team module and threat model.
3. Stabilize durable persistence before introducing production AI meeting state.
4. Implement a provider-neutral AI runtime boundary; integrate Google Gemini as the primary runtime provider using the LiveKit-supported Gemini Live/Agents path where validated. Keep Claude/Anthropic as an optional future adapter, not a required dependency.
5. Add AI participants to existing LiveKit rooms only after room authorization and lifecycle are tested.
6. Add transcription/TTS and avatar video as separate provider adapters; evaluate Arabic, French and English quality, latency, privacy and cost before selecting speech/avatar vendors.
7. Add the UI only after API contracts and states are defined.
8. Keep all AI functionality opt-in and isolated from normal meetings.

## Claude Code workflow

- Claude Code is a development assistant only; it is not the production AI runtime.
- Use the specialized subagents in `.claude/agents/` for bounded research, UX, implementation and QA tasks.
- Ask before destructive operations or production-impacting actions.
- Before editing, summarize files to change and acceptance criteria.
- Prefer small, reviewable commits and preserve existing conventions.
