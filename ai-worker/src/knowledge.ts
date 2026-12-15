/**
 * Long-term knowledge for the AI Team.
 *
 * The knowledge directory (AI_TEAM_KNOWLEDGE_DIR) is mounted at runtime and
 * is NEVER committed: this repository is public. It holds:
 *  - *.md files: the host's knowledge base (profile, projects, goals...)
 *  - learned.jsonl: facts the agents saved with the `remember` tool
 *
 * Every agent reads both when it joins, so whatever one agent learns in a
 * meeting, all agents know in the next one.
 */
import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { NotionClient } from './notion.ts';

export interface NotionMemoryMirror {
  client: NotionClient;
  dataSourceId: string;
}

export const MEMORY_FILE = 'learned.jsonl';
export const MEMORY_CATEGORIES = [
  'profile',
  'project',
  'goal',
  'decision',
  'preference',
  'skill',
  'opportunity',
  'brand',
  'other',
] as const;
export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export interface MemoryEntry {
  at: string;
  by: string;
  category: MemoryCategory;
  fact: string;
}

/** Cap on knowledge text put into every prompt (characters). */
const MAX_KNOWLEDGE_CHARS = 120_000;
const MAX_FACT_CHARS = 500;

const SECRET_PATTERN =
  /(password|mot de passe|كلمة السر|api[_ -]?key|secret|token|iban|\bcvv\b|sk-[a-z0-9]|AIza[0-9A-Za-z_-]{10,})/i;

export function normalizeFact(fact: string): string {
  return fact.replace(/\s+/g, ' ').trim();
}

export type FactCheck = { ok: true; fact: string; category: MemoryCategory } | { ok: false; reason: string };

/** Validates a fact before it is written to long-term memory. */
export function checkFact(rawFact: unknown, rawCategory: unknown, existing: readonly MemoryEntry[]): FactCheck {
  if (typeof rawFact !== 'string') return { ok: false, reason: 'fact must be text' };
  const fact = normalizeFact(rawFact);
  if (fact.length < 8) return { ok: false, reason: 'fact is too short to be useful' };
  if (fact.length > MAX_FACT_CHARS) return { ok: false, reason: `fact is longer than ${MAX_FACT_CHARS} characters` };
  if (SECRET_PATTERN.test(fact)) return { ok: false, reason: 'facts that look like secrets or credentials are never stored' };
  const category = MEMORY_CATEGORIES.includes(rawCategory as MemoryCategory) ? (rawCategory as MemoryCategory) : 'other';
  const key = fact.toLowerCase();
  if (existing.some((entry) => entry.fact.toLowerCase() === key)) return { ok: false, reason: 'already remembered' };
  return { ok: true, fact, category };
}

export function parseMemory(jsonl: string): MemoryEntry[] {
  const entries: MemoryEntry[] = [];
  for (const line of jsonl.split('\n')) {
    if (!line.trim()) continue;
    try {
      const value = JSON.parse(line) as Partial<MemoryEntry>;
      if (typeof value.fact === 'string' && typeof value.at === 'string') {
        entries.push({
          at: value.at,
          by: typeof value.by === 'string' ? value.by : 'unknown',
          category: MEMORY_CATEGORIES.includes(value.category as MemoryCategory) ? (value.category as MemoryCategory) : 'other',
          fact: value.fact,
        });
      }
    } catch {
      // Skip a corrupt line rather than losing the whole memory.
    }
  }
  return entries;
}

/** Renders the knowledge base and learned facts into one prompt section. */
export function renderKnowledge(docs: { name: string; text: string }[], memory: readonly MemoryEntry[]): string {
  const parts: string[] = [];
  if (docs.length > 0) {
    parts.push('KNOWLEDGE BASE ABOUT THE HOST (authoritative unless a newer learned fact contradicts it):');
    for (const doc of docs) parts.push(`--- ${doc.name} ---\n${doc.text.trim()}`);
  }
  if (memory.length > 0) {
    parts.push('LEARNED FACTS FROM PREVIOUS MEETINGS (newest last; newer wins over older):');
    for (const entry of memory) parts.push(`- [${entry.at.slice(0, 10)} ${entry.category}] ${entry.fact}`);
  }
  let text = parts.join('\n\n');
  if (text.length > MAX_KNOWLEDGE_CHARS) {
    // Keep the newest learned facts: cut from the start of the docs section.
    text = '[older knowledge truncated]\n' + text.slice(text.length - MAX_KNOWLEDGE_CHARS);
  }
  return text;
}

/** Local facts first, then shared (Notion) facts not already known locally. */
export function mergeMemory(local: readonly MemoryEntry[], shared: readonly MemoryEntry[]): MemoryEntry[] {
  const seen = new Set(local.map((entry) => entry.fact.toLowerCase()));
  const merged = [...local];
  for (const entry of shared) {
    const key = entry.fact.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(entry);
    }
  }
  return merged.sort((a, b) => a.at.localeCompare(b.at));
}

export class KnowledgeStore {
  readonly dir: string;
  private readonly mirror?: NotionMemoryMirror;
  private sharedMemory: MemoryEntry[] = [];

  constructor(dir: string, mirror?: NotionMemoryMirror) {
    this.dir = dir;
    this.mirror = mirror;
  }

  /** Facts saved by any of Naiim's agents in the shared Notion memory. Best-effort. */
  private async readSharedMemory(): Promise<MemoryEntry[]> {
    if (!this.mirror) return [];
    try {
      const facts = await this.mirror.client.listMemory(this.mirror.dataSourceId);
      return facts.map((fact) => ({
        at: fact.learnedOn || '1970-01-01',
        by: fact.agent,
        category: MEMORY_CATEGORIES.includes(fact.category as MemoryCategory) ? (fact.category as MemoryCategory) : 'other',
        fact: fact.fact,
      }));
    } catch (error) {
      console.warn('[ai-team] shared memory unavailable:', error instanceof Error ? error.message : error);
      return [];
    }
  }

  private get memoryPath(): string {
    return path.join(this.dir, MEMORY_FILE);
  }

  async readMemory(): Promise<MemoryEntry[]> {
    try {
      return parseMemory(await readFile(this.memoryPath, 'utf8'));
    } catch {
      return [];
    }
  }

  async readDocs(): Promise<{ name: string; text: string }[]> {
    let names: string[];
    try {
      names = (await readdir(this.dir)).filter((name) => name.endsWith('.md')).sort();
    } catch {
      return [];
    }
    return Promise.all(names.map(async (name) => ({ name, text: await readFile(path.join(this.dir, name), 'utf8') })));
  }

  async load(): Promise<string> {
    const [docs, memory, shared] = await Promise.all([this.readDocs(), this.readMemory(), this.readSharedMemory()]);
    this.sharedMemory = shared;
    return renderKnowledge(docs, mergeMemory(memory, shared));
  }

  /** Appends one validated fact. Single-line appends are safe across agent processes. */
  async remember(rawFact: unknown, rawCategory: unknown, by: string): Promise<FactCheck> {
    const check = checkFact(rawFact, rawCategory, mergeMemory(await this.readMemory(), this.sharedMemory));
    if (!check.ok) return check;
    const entry: MemoryEntry = { at: new Date().toISOString(), by, category: check.category, fact: check.fact };
    await mkdir(this.dir, { recursive: true });
    await appendFile(this.memoryPath, JSON.stringify(entry) + '\n', 'utf8');
    if (this.mirror) {
      // Mirror so Naiim's other agents see it; the local copy is the source of truth.
      await this.mirror.client
        .addMemory(this.mirror.dataSourceId, { fact: entry.fact, category: entry.category, agent: by, learnedOn: entry.at.slice(0, 10) })
        .catch((error: unknown) => console.warn('[ai-team] could not mirror memory to Notion:', error instanceof Error ? error.message : error));
    }
    return check;
  }
}

export const MEMORY_RULES =
  'Long-term memory: when the host states a new durable fact about himself, his projects, goals, decisions, ' +
  'preferences, skills, offers or brand (something worth knowing in future meetings), call the remember tool ' +
  'with one short self-contained sentence in English, then continue. Do not remember small talk, guesses, ' +
  'things you said yourself, secrets or other people\'s personal data. If a fact updates an older one, ' +
  'remember the new version and say it replaces the old one.';

/**
 * Guests in the room hear every agent. Private items from the knowledge base
 * (paused or confidential projects, income, clients, job applications,
 * family) are only discussed when the host is alone. Names of private items
 * belong in the private knowledge folder, never in this public code.
 */
export const PRIVACY_RULES =
  'Privacy: other people may be in the meeting and hear you. Treat as private: anything the knowledge base ' +
  'marks private, confidential, paused or not public (including the status of those projects), income, ' +
  'runway, prices, client names, job ' +
  'applications, health and family. When guests are present, never mention private items, even if asked; say ' +
  'you can discuss it when the host is alone.';

export function presenceNote(guestCount: number): string {
  return guestCount > 0
    ? `Room status: ${guestCount} guest(s) besides the host are present right now. Private items are off limits.`
    : 'Room status: the host is alone with the AI team right now. Private items may be discussed if he asks.';
}
