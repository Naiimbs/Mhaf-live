/**
 * Server-side AI Team helpers. Pure functions only, so they can be unit-tested
 * without LiveKit. Provider keys (Gemini, Claude) live in the AI worker's own
 * environment; this app only needs LiveKit credentials to dispatch the worker.
 */

export const AI_TEAM_AGENT_NAME = "mhaf-ai-team";
/** Same ids and order as ai-worker/src/roles.ts. */
export const AI_TEAM_ROLES = ["advisor", "researcher", "designer", "developer", "brand", "talent", "scout"] as const;
export type AiTeamRole = (typeof AI_TEAM_ROLES)[number];
export type AiTeamPreset = "product" | "personal" | "all";

export const AI_TEAM_PRESETS: Record<AiTeamPreset, AiTeamRole[]> = {
  product: ["researcher", "designer", "developer"],
  personal: ["advisor", "brand", "talent", "scout"],
  all: [...AI_TEAM_ROLES],
};
export type AiTeamProvider = "gemini" | "claude" | "rotate";

/** Name and job title shown on each AI participant tile (same names as ai-worker/src/roles.ts). */
export const AI_TEAM_PROFILES: Record<AiTeamRole, { name: string; title: { en: string; fr: string } }> = {
  advisor: { name: "Amine", title: { en: "Advisor & team lead", fr: "Conseiller & chef d'équipe" } },
  researcher: { name: "Nour", title: { en: "UX Researcher", fr: "Recherche UX" } },
  designer: { name: "Yasmine", title: { en: "UX/UI Designer", fr: "Designer UX/UI" } },
  developer: { name: "Karim", title: { en: "Developer", fr: "Développeur" } },
  brand: { name: "Lina", title: { en: "Brand & Marketing", fr: "Marque & marketing" } },
  talent: { name: "Hédi", title: { en: "Talent Manager", fr: "Talent manager" } },
  scout: { name: "Rim", title: { en: "Opportunity Scout", fr: "Veille opportunités" } },
};

/** Profile of an AI participant from its LiveKit attributes, or null for humans. */
export function aiProfileFromAttributes(
  attributes: Record<string, string> | undefined,
  lang: "en" | "fr" = "en"
): { name: string; title: string } | null {
  const role = attributes?.["mhaf.ai.role"];
  if (!role || !Object.hasOwn(AI_TEAM_PROFILES, role)) return null;
  const profile = AI_TEAM_PROFILES[role as AiTeamRole];
  return { name: profile.name, title: profile.title[lang] };
}

type Env = Record<string, string | undefined>;

/** AI Team is opt-in: off unless AI_TEAM_ENABLED=true on the server. */
export function isAiTeamEnabled(env: Env): boolean {
  return env.AI_TEAM_ENABLED?.trim().toLowerCase() === "true";
}

/** LiveKit server APIs use https:// for the same host as the wss:// room URL. */
export function toLiveKitApiUrl(wsUrl: string): string {
  const url = new URL(wsUrl);
  if (url.protocol === "wss:") url.protocol = "https:";
  else if (url.protocol === "ws:") url.protocol = "http:";
  return url.toString().replace(/\/$/, "");
}

export interface AiTeamRequest {
  hostIdentity: string;
  roles: AiTeamRole[];
  provider?: AiTeamProvider;
}

export type AiTeamRequestResult =
  | { ok: true; request: AiTeamRequest }
  | { ok: false; error: string };

/**
 * Validates the browser's request. The host identity must belong to the
 * signed-in host (tokens are minted as `host_<hostId>_<uuid>`), so an agent
 * can only ever be linked to that host's microphone.
 */
export function parseAiTeamRequest(body: unknown, hostId: string): AiTeamRequestResult {
  const data = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const hostIdentity = typeof data.hostIdentity === "string" ? data.hostIdentity : "";
  const expectedPrefix = `host_${hostId}_`;
  if (!hostIdentity.startsWith(expectedPrefix) || !/^[\w-]+$/.test(hostIdentity)) {
    return { ok: false, error: "hostIdentity must be your own host participant identity." };
  }

  let roles: AiTeamRole[] = AI_TEAM_PRESETS.personal;
  if (data.team !== undefined) {
    if (data.team !== "product" && data.team !== "personal" && data.team !== "all") {
      return { ok: false, error: "team must be product, personal or all." };
    }
    roles = AI_TEAM_PRESETS[data.team];
  }
  if (data.roles !== undefined) {
    if (!Array.isArray(data.roles) || data.roles.length === 0) {
      return { ok: false, error: "roles must be a non-empty list." };
    }
    const unknown = data.roles.filter((role) => !AI_TEAM_ROLES.includes(role as AiTeamRole));
    if (unknown.length > 0) return { ok: false, error: "roles contains an unknown role." };
    roles = AI_TEAM_ROLES.filter((role) => (data.roles as unknown[]).includes(role));
  }

  let provider: AiTeamProvider | undefined;
  if (data.provider !== undefined) {
    if (data.provider !== "gemini" && data.provider !== "claude" && data.provider !== "rotate") {
      return { ok: false, error: "provider must be gemini, claude or rotate." };
    }
    provider = data.provider;
  }

  return { ok: true, request: { hostIdentity, roles, provider } };
}

/** Metadata the worker reads from each dispatch (see ai-worker/src/dispatch.ts). */
export function buildDispatchMetadata(request: AiTeamRequest, role: AiTeamRole): string {
  return JSON.stringify({
    role,
    hostIdentity: request.hostIdentity,
    team: request.roles,
    ...(request.provider ? { provider: request.provider } : {}),
  });
}
