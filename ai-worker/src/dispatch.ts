/** Parsing and validation of the dispatch metadata sent by MHAF Live. */
import { defaultLeadRole, getRole, type ProviderId, type RoleId } from './roles.ts';

export type ProviderMode = ProviderId | 'rotate';

export interface DispatchMetadata {
  role: RoleId;
  /** Exact LiveKit identity of the host the agent listens to. */
  hostIdentity: string;
  /** Roles dispatched into this room (used for roundtable ordering). */
  team: RoleId[];
  provider?: ProviderMode;
  /** Who answers when nobody is named; null = nobody. */
  leadRole: RoleId | null;
}

export function parseDispatchMetadata(raw: string | undefined): DispatchMetadata {
  let value: unknown;
  try {
    value = JSON.parse(raw || '{}');
  } catch {
    throw new Error('AI dispatch metadata is not valid JSON.');
  }
  const data = value as Record<string, unknown>;
  const role = typeof data.role === 'string' ? getRole(data.role) : undefined;
  if (!role) throw new Error('AI dispatch metadata has an unknown role.');
  if (typeof data.hostIdentity !== 'string' || !/^host_[\w-]+$/.test(data.hostIdentity)) {
    throw new Error('AI dispatch metadata must name the host identity.');
  }
  const team = Array.isArray(data.team)
    ? data.team.filter((id): id is RoleId => typeof id === 'string' && Boolean(getRole(id)))
    : [role.id];
  const provider =
    data.provider === 'gemini' || data.provider === 'claude' || data.provider === 'rotate'
      ? data.provider
      : undefined;
  const fullTeam = team.includes(role.id) ? team : [...team, role.id];
  let leadRole: RoleId | null = defaultLeadRole(fullTeam);
  if (data.leadRole === null) leadRole = null;
  else if (typeof data.leadRole === 'string' && getRole(data.leadRole) && fullTeam.includes(data.leadRole as RoleId)) {
    leadRole = data.leadRole as RoleId;
  }
  return { role: role.id, hostIdentity: data.hostIdentity, team: fullTeam, provider, leadRole };
}

/**
 * Picks the primary LLM provider for a role. In "rotate" mode the team
 * alternates Gemini / Claude by speaking order, so one meeting uses both;
 * the other provider is always kept as automatic fallback.
 */
export function primaryProvider(mode: ProviderMode, order: number): ProviderId {
  if (mode === 'rotate') return order % 2 === 0 ? 'gemini' : 'claude';
  return mode;
}

export function providerOrder(primary: ProviderId): [ProviderId, ProviderId] {
  return primary === 'gemini' ? ['gemini', 'claude'] : ['claude', 'gemini'];
}
