/**
 * Floor control for the AI Team: decides which agent may answer the host's
 * latest turn. Every agent process runs the same pure function on the same
 * host utterance, so they agree without a central coordinator.
 *
 * Rules (bounded by design):
 * - Agents only listen to the host, never to each other: no agent-to-agent loops.
 * - Named agent(s) answer; the others stay silent.
 * - "Team"/"الفريق"/"équipe" -> roundtable, one agent at a time in `order`.
 * - Nobody named -> only the lead agent answers (or nobody, if leadRole is null).
 */
import { ROLES, TEAM_ALIASES, type RoleId } from './roles.ts';

export type Addressing =
  | { kind: 'direct'; roles: RoleId[] }
  | { kind: 'team' }
  | { kind: 'none' };

const ARABIC_PREFIXES = ['يا', 'و', 'ل', 'ال', 'يال', 'بال'];

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKC')
    // Strip Arabic diacritics and tatweel.
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[.,!?;:"'«»()\[\]،؟]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(text: string): string[] {
  return normalize(text).split(' ').filter(Boolean);
}

function stripArabicPrefix(token: string): string[] {
  const variants = [token];
  for (const prefix of ARABIC_PREFIXES) {
    if (token.startsWith(prefix) && token.length > prefix.length + 1) {
      variants.push(token.slice(prefix.length));
    }
  }
  return variants;
}

function mentions(text: string, alias: string): boolean {
  const normalizedAlias = normalize(alias);
  if (normalizedAlias.includes(' ')) {
    return ` ${normalize(text)} `.includes(` ${normalizedAlias} `);
  }
  return tokens(text).some((token) => stripArabicPrefix(token).includes(normalizedAlias));
}

export function parseAddressing(text: string): Addressing {
  const named = ROLES.filter((role) => role.aliases.some((alias) => mentions(text, alias))).map(
    (role) => role.id,
  );
  if (named.length > 0) return { kind: 'direct', roles: named };
  if (TEAM_ALIASES.some((alias) => mentions(text, alias))) return { kind: 'team' };
  return { kind: 'none' };
}

export interface FloorDecision {
  respond: boolean;
  /** Agents with a lower order that must finish speaking before this one starts. */
  waitFor: RoleId[];
}

export function decideFloor(
  self: RoleId,
  addressing: Addressing,
  leadRole: RoleId | null,
  activeRoles: readonly RoleId[] = ROLES.map((role) => role.id),
): FloorDecision {
  const ordered = ROLES.filter((role) => activeRoles.includes(role.id));
  let speakers: RoleId[];
  switch (addressing.kind) {
    case 'direct':
      speakers = ordered.filter((role) => addressing.roles.includes(role.id)).map((role) => role.id);
      break;
    case 'team':
      speakers = ordered.map((role) => role.id);
      break;
    default:
      speakers = leadRole && activeRoles.includes(leadRole) ? [leadRole] : [];
  }
  const index = speakers.indexOf(self);
  if (index === -1) return { respond: false, waitFor: [] };
  return { respond: true, waitFor: speakers.slice(0, index) };
}

/** Per-agent spend guard: caps answered turns and session minutes. */
export class TurnBudget {
  private turns = 0;
  private readonly startedAt: number;
  private readonly maxTurns: number;
  private readonly maxMinutes: number;

  constructor(maxTurns: number, maxMinutes: number, now: number = Date.now()) {
    this.maxTurns = maxTurns;
    this.maxMinutes = maxMinutes;
    this.startedAt = now;
  }

  /** Returns true and consumes one turn if the budget allows another answer. */
  tryConsume(now: number = Date.now()): boolean {
    if (this.exhausted(now)) return false;
    this.turns += 1;
    return true;
  }

  exhausted(now: number = Date.now()): boolean {
    return this.turns >= this.maxTurns || now - this.startedAt >= this.maxMinutes * 60_000;
  }

  get used(): number {
    return this.turns;
  }
}
