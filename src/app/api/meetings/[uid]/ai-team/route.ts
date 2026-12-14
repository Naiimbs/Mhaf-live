import { NextRequest, NextResponse } from "next/server";
import { AgentDispatchClient, RoomServiceClient } from "livekit-server-sdk";
import { db } from "@/lib/db";
import { getCurrentHost } from "@/lib/auth/session";
import { resolveLiveKitSettings } from "@/lib/livekit/config";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  AI_TEAM_AGENT_NAME,
  buildDispatchMetadata,
  isAiTeamEnabled,
  parseAiTeamRequest,
  toLiveKitApiUrl,
} from "@/lib/ai-team/config";

type RouteContext = { params: Promise<{ uid: string }> };

const noStore = { "Cache-Control": "no-store, max-age=0" };

/** Shared checks: feature flag, signed-in host who owns this open meeting, LiveKit config. */
async function authorize(uid: string) {
  if (!isAiTeamEnabled(process.env)) {
    return { error: NextResponse.json({ error: "AI Team is not enabled on this server." }, { status: 404 }) };
  }
  const host = await getCurrentHost();
  if (!host) {
    return { error: NextResponse.json({ error: "Sign in as the meeting host." }, { status: 401 }) };
  }
  const rate = checkRateLimit(`ai-team:${host.id}`, 10, 60_000);
  if (!rate.allowed) {
    return {
      error: NextResponse.json(
        { error: "Too many AI Team requests. Please wait." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      ),
    };
  }

  const [booking, meeting] = await Promise.all([db.getBookingByUid(uid), db.getMeetingByUid(uid)]);
  const hostId = booking?.hostId || meeting?.hostId;
  // Same 404 for "missing" and "not yours", so room UIDs cannot be probed.
  if (!hostId || hostId !== host.id) {
    return { error: NextResponse.json({ error: "Meeting not found." }, { status: 404 }) };
  }
  if (booking?.status === "CANCELLED" || meeting?.status === "CANCELLED") {
    return { error: NextResponse.json({ error: "This meeting has been cancelled." }, { status: 403 }) };
  }
  const expiry = await db.isRoomExpired(uid);
  if (expiry.expired) {
    return { error: NextResponse.json({ error: "This meeting room is closed." }, { status: 410 }) };
  }

  const liveKit = resolveLiveKitSettings(process.env);
  if (!liveKit.ok) {
    return { error: NextResponse.json({ error: liveKit.error }, { status: 503 }) };
  }
  const { url, apiKey, apiSecret } = liveKit.settings;
  const apiUrl = toLiveKitApiUrl(url);
  return {
    host,
    dispatchClient: new AgentDispatchClient(apiUrl, apiKey, apiSecret),
    roomClient: new RoomServiceClient(apiUrl, apiKey, apiSecret),
  };
}

/** Add the AI Team (one LiveKit agent dispatch per role) to the host's meeting. */
export async function POST(request: NextRequest, context: RouteContext) {
  const { uid } = await context.params;
  const auth = await authorize(uid);
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => ({}));
  const parsed = parseAiTeamRequest(body, auth.host.id);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const existing = (await auth.dispatchClient.listDispatch(uid)).filter(
      (dispatch) => dispatch.agentName === AI_TEAM_AGENT_NAME
    );
    if (existing.length > 0) {
      return NextResponse.json({ status: "already_active", dispatches: existing.length }, { headers: noStore });
    }
    const created = await Promise.all(
      parsed.request.roles.map((role) =>
        auth.dispatchClient.createDispatch(uid, AI_TEAM_AGENT_NAME, {
          metadata: buildDispatchMetadata(parsed.request, role),
        })
      )
    );
    return NextResponse.json(
      { status: "dispatched", roles: parsed.request.roles, dispatches: created.length },
      { status: 201, headers: noStore }
    );
  } catch (error) {
    console.error("[ai-team] dispatch failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not add the AI Team to this meeting." }, { status: 502 });
  }
}

/** Remove the AI Team: cancel dispatches and disconnect any AI participant. */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { uid } = await context.params;
  const auth = await authorize(uid);
  if ("error" in auth) return auth.error;

  try {
    const dispatches = (await auth.dispatchClient.listDispatch(uid)).filter(
      (dispatch) => dispatch.agentName === AI_TEAM_AGENT_NAME
    );
    await Promise.all(dispatches.map((dispatch) => auth.dispatchClient.deleteDispatch(dispatch.id, uid)));

    const participants = await auth.roomClient.listParticipants(uid).catch(() => []);
    const aiParticipants = participants.filter((participant) => participant.attributes?.["mhaf.ai.role"]);
    await Promise.all(
      aiParticipants.map((participant) => auth.roomClient.removeParticipant(uid, participant.identity).catch(() => undefined))
    );
    return NextResponse.json(
      { status: "removed", dispatches: dispatches.length, participants: aiParticipants.length },
      { headers: noStore }
    );
  } catch (error) {
    console.error("[ai-team] remove failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not remove the AI Team." }, { status: 502 });
  }
}
