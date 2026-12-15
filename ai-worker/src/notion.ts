/**
 * Minimal Notion API client for the AI Team (no SDK dependency).
 *
 * - Opportunities Radar: Rim reads the live opportunities the opportunity
 *   agent stores in Notion.
 * - AI Team Memory: facts learned in meetings are mirrored to a Notion
 *   database, so Naiim's other agents (Claude project threads, which use the
 *   Notion connector) see them, and facts they save there reach the meeting.
 *
 * Everything is optional: without NOTION_TOKEN the team works offline from
 * the local knowledge folder. Database ids come from the environment.
 */

const NOTION_API = 'https://api.notion.com/v1';

type NotionProperty = Record<string, unknown> & { type?: string };
export interface NotionPage {
  id: string;
  url?: string;
  created_time?: string;
  properties: Record<string, NotionProperty>;
}

function plainText(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value
    .map((part) => (part && typeof part === 'object' && 'plain_text' in part ? String((part as { plain_text: unknown }).plain_text) : ''))
    .join('')
    .trim();
}

/** Turns any Notion property into a short readable string. */
export function propertyToText(prop: NotionProperty | undefined): string {
  if (!prop || typeof prop.type !== 'string') return '';
  const value = prop[prop.type] as unknown;
  switch (prop.type) {
    case 'title':
    case 'rich_text':
      return plainText(value);
    case 'select':
    case 'status':
      return value && typeof value === 'object' && 'name' in value ? String((value as { name: unknown }).name) : '';
    case 'multi_select':
      return Array.isArray(value) ? value.map((option) => String((option as { name?: unknown }).name ?? '')).filter(Boolean).join(', ') : '';
    case 'number':
      return typeof value === 'number' ? String(value) : '';
    case 'url':
    case 'email':
    case 'phone_number':
      return typeof value === 'string' ? value : '';
    case 'checkbox':
      return value === true ? 'yes' : 'no';
    case 'date':
      return value && typeof value === 'object' && 'start' in value ? String((value as { start: unknown }).start ?? '') : '';
    default:
      return '';
  }
}

export interface Opportunity {
  offer: string;
  company: string;
  score: string;
  status: string;
  type: string;
  market: string;
  family: string;
  location: string;
  deadline: string;
  cvVariant: string;
  whyItFits: string;
  gap: string;
  link: string;
}

export function pageToOpportunity(page: NotionPage): Opportunity {
  const p = page.properties;
  return {
    offer: propertyToText(p['Offer']),
    company: propertyToText(p['Company']),
    score: propertyToText(p['Score']),
    status: propertyToText(p['Status']),
    type: propertyToText(p['Type']),
    market: propertyToText(p['Market']),
    family: propertyToText(p['Family']),
    location: propertyToText(p['Location']),
    deadline: propertyToText(p['Deadline']),
    cvVariant: propertyToText(p['CV variant']),
    whyItFits: propertyToText(p['Why it fits']),
    gap: propertyToText(p['Gap']),
    link: propertyToText(p['Link']),
  };
}

/** One line per opportunity, compact enough to put in a spoken-answer prompt. */
export function formatOpportunities(items: Opportunity[]): string {
  if (items.length === 0) return 'No open opportunities in the radar.';
  return items
    .map((o) =>
      [
        `${o.offer}${o.company ? ` at ${o.company}` : ''}`,
        o.score && `score ${o.score}/10`,
        o.status && `status ${o.status}`,
        [o.type, o.market, o.location].filter(Boolean).join(', '),
        o.deadline && `deadline ${o.deadline}`,
        o.cvVariant && `CV ${o.cvVariant}`,
        o.whyItFits && `fits: ${o.whyItFits}`,
        o.gap && `gap: ${o.gap}`,
      ]
        .filter(Boolean)
        .join(' | '),
    )
    .join('\n');
}

export interface MemoryFact {
  fact: string;
  category: string;
  agent: string;
  learnedOn: string;
}

export function pageToMemoryFact(page: NotionPage): MemoryFact {
  const p = page.properties;
  return {
    fact: propertyToText(p['Fact']),
    category: propertyToText(p['Category']) || 'other',
    agent: propertyToText(p['Agent']) || 'unknown',
    learnedOn: propertyToText(p['Learned on']) || (page.created_time ?? '').slice(0, 10),
  };
}

export class NotionClient {
  private readonly token: string;
  private readonly version: string;
  private readonly timeoutMs: number;

  constructor(token: string, version = '2025-09-03', timeoutMs = 6_000) {
    this.token = token;
    this.version = version;
    this.timeoutMs = timeoutMs;
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${NOTION_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Notion-Version': this.version,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Notion API ${method} ${path} failed with HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  }

  async queryDataSource(dataSourceId: string, body: Record<string, unknown>): Promise<NotionPage[]> {
    const result = await this.request<{ results: NotionPage[] }>('POST', `/data_sources/${dataSourceId}/query`, body);
    return result.results ?? [];
  }

  /** Open opportunities (not skipped or expired), best score first. */
  async listOpportunities(dataSourceId: string, limit = 10): Promise<Opportunity[]> {
    const pages = await this.queryDataSource(dataSourceId, {
      page_size: Math.min(Math.max(limit, 1), 25),
      filter: {
        and: [
          { property: 'Status', status: { does_not_equal: 'Skipped' } },
          { property: 'Status', status: { does_not_equal: 'Expired' } },
        ],
      },
      sorts: [{ property: 'Score', direction: 'descending' }],
    });
    return pages.map(pageToOpportunity);
  }

  /** Newest facts from the AI Team Memory database. */
  async listMemory(dataSourceId: string, limit = 100): Promise<MemoryFact[]> {
    const pages = await this.queryDataSource(dataSourceId, {
      page_size: Math.min(limit, 100),
      sorts: [{ timestamp: 'created_time', direction: 'descending' }],
    });
    return pages.map(pageToMemoryFact).filter((fact) => fact.fact).reverse();
  }

  async addMemory(dataSourceId: string, fact: MemoryFact): Promise<void> {
    await this.request('POST', '/pages', {
      parent: { type: 'data_source_id', data_source_id: dataSourceId },
      properties: {
        Fact: { title: [{ text: { content: fact.fact } }] },
        Category: { select: { name: fact.category } },
        Agent: { select: { name: fact.agent } },
        'Learned on': { date: { start: fact.learnedOn } },
      },
    });
  }
}
