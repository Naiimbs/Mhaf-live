# Claude Code Task — MHAF Live AI Team Foundation

Use this task in Claude Code after checking out the `feat/ai-team-foundation` branch. Claude Code is the coding assistant for this workflow; Google Gemini is the proposed primary runtime model provider.

## Role

Act as a Senior Software Architect and AI Multi-Agent Systems Engineer working on the existing MHAF Live repository.

## Objective

Extend MHAF Live as a Hybrid product: preserve normal scheduling/video meetings and add an opt-in AI Team workspace. The initial AI Team target is one host plus three AI participants (Researcher, UX/UI Designer, Developer), coordinated by a non-speaking Team Manager/Orchestrator. Use Google Gemini Live as the primary AI runtime provider through a provider-neutral server-side interface. Claude/Anthropic is optional for a later adapter and must not be a required dependency.

## Mandatory first action: audit only

1. Read `CLAUDE.md`.
2. Read `docs/ai-team-architecture.md` and the current architecture, data model, persistence strategy and roadmap.
3. Inspect the actual source for:
   - Authentication and host authorization.
   - Meeting creation and room UID resolution.
   - LiveKit token issuance and room client.
   - JSON store interfaces and all callers.
   - Prisma schema and migration history.
   - Tests and environment variable validation.
4. Produce an audit with:
   - Verified modules and route paths.
   - Exact service contracts and reusable code.
   - Persistence and migration gaps.
   - Security/privacy threat model.
   - Files to add/change in each phase.
   - Test and rollout plan.
   - A minimal Gemini Live + LiveKit Agents proof-of-concept plan, including SDK/version compatibility and language/latency checks.
5. Do not edit files during this first audit.

## After audit

Wait for maintainer approval before implementation. Do not treat this prompt as approval to migrate production data, deploy, rotate secrets or enable transcription/recording.

When approved, implement in small pull-request-ready phases:
- Phase 1: persistence and domain readiness.
- Phase 2: provider-neutral AI interface, Gemini Live adapter and bounded orchestrator.
- Phase 3: LiveKit AI participant worker using the validated Gemini integration.
- Phase 4: consent-gated speech/transcript flow, summaries and tasks.
- Phase 5: provider-backed avatar video and UI.

## Hard constraints

- Never modify the default branch directly.
- Do not break existing booking, calendar, authentication or room flows.
- Do not silently switch from JSON to PostgreSQL.
- Preserve existing booking/meeting IDs and room UIDs.
- Keep Gemini, optional Anthropic and LiveKit secrets server-side.
- Require consent and retention/deletion policy before storing transcripts or recordings.
- No arbitrary code execution or external side effects by agents without explicit tool permissions.
- No unbounded agent-to-agent loops; use a turn queue, cancellation and per-meeting budgets.
- Add tests and report which commands actually ran.
- Never deploy or run production migrations without separate explicit approval.

## Expected output

First return the audit only. Include source references by path and line where possible. Clearly mark every claim as verified, inferred or proposed.
