# MHAF Live — Gemini Live Worker (Proof of Concept)

This is a separately deployable LiveKit Agents worker. It does not run inside
Next.js request handlers and does not change existing booking or meeting flows.

## Requirements

- Node.js 24 or later
- A LiveKit project with server-side API credentials
- A Google AI Studio API key with Gemini API access

## Local setup

```bash
cp .env.example .env
# Fill in the values in .env locally. Never commit this file.
npm install
npm run dev
```

The worker validates all required environment variables before starting a
session. The Google key is read only from `GOOGLE_API_KEY`; it is never sent
to the browser or written to the repository.

## Runtime configuration

| Variable | Required | Default |
|---|---:|---|
| `LIVEKIT_URL` | Yes | — |
| `LIVEKIT_API_KEY` | Yes | — |
| `LIVEKIT_API_SECRET` | Yes | — |
| `GOOGLE_API_KEY` | Yes | — |
| `GEMINI_LIVE_MODEL` | No | `gemini-3.8-live` |
| `GEMINI_VOICE` | No | `Puck` |

Configure these values in the worker's own secret/environment settings when
deploying. Do not add them to the Next.js public environment or GitHub.

## Current scope

- One Gemini Live voice participant named by the worker as `mhaf-ai-assistant`.
- The worker accepts jobs dispatched to the `mhaf-ai-assistant` agent name.
- No automatic dispatch from the Next.js application is enabled yet.
- No transcript persistence, recording, summaries, action tools, multi-agent
  orchestration, avatar video, or production deployment is included.
- Existing MHAF Live rooms remain unchanged unless an AI worker job is
  explicitly dispatched to a room.

## Next integration gates

1. Configure LiveKit and Gemini secrets in a non-production worker environment.
2. Start this worker and dispatch it to a dedicated test room.
3. Verify join/leave, audio input/output, interruption, reconnect and shutdown.
4. Validate Tunisian Arabic, MSA, French and English quality and latency.
5. Only then add authenticated host-only dispatch controls to the MHAF Live UI.

## Troubleshooting

- Missing environment variable errors mean the worker has not received one of
  the required server-side secrets.
- A worker that starts but never joins a room is waiting for a LiveKit job;
  starting the worker alone does not add it to every room.
- Do not solve credential errors by hardcoding keys into this repository.
