import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { KnowledgeStore, mergeMemory } from '../src/knowledge.ts';
import { formatOpportunities, NotionClient, pageToMemoryFact, pageToOpportunity, propertyToText, type NotionPage } from '../src/notion.ts';
import { teammateNote } from '../src/roles.ts';

const rt = (text: string) => [{ plain_text: text }];
const radarPage: NotionPage = {
  id: 'p1',
  properties: {
    Offer: { type: 'title', title: rt('AI Enablement Lead') },
    Company: { type: 'rich_text', rich_text: rt('Example Bank') },
    Score: { type: 'number', number: 9 },
    Status: { type: 'status', status: { name: 'To apply' } },
    Type: { type: 'select', select: { name: 'CDI' } },
    Market: { type: 'select', select: { name: 'France' } },
    Deadline: { type: 'date', date: { start: '2026-12-20' } },
    'CV variant': { type: 'select', select: { name: 'B AI Builder' } },
    'Why it fits': { type: 'rich_text', rich_text: rt('Claude Code and training') },
    Link: { type: 'url', url: 'https://example.com/job' },
  },
};

test('reads every Notion property type the team uses', () => {
  assert.equal(propertyToText({ type: 'multi_select', multi_select: [{ name: 'a' }, { name: 'b' }] }), 'a, b');
  assert.equal(propertyToText({ type: 'checkbox', checkbox: true }), 'yes');
  assert.equal(propertyToText(undefined), '');
  const o = pageToOpportunity(radarPage);
  assert.equal(o.offer, 'AI Enablement Lead');
  assert.equal(o.score, '9');
  assert.equal(o.status, 'To apply');
  const line = formatOpportunities([o]);
  assert.match(line, /AI Enablement Lead at Example Bank \| score 9\/10 \| status To apply \| CDI, France/);
  assert.match(line, /deadline 2026-12-20/);
  assert.equal(formatOpportunities([]), 'No open opportunities in the radar.');
});

test('radar query skips skipped/expired offers and sorts by score', async (t) => {
  const calls: { url: string; init: RequestInit }[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ results: [radarPage] }), { status: 200 });
  });
  const client = new NotionClient('secret-token');
  const items = await client.listOpportunities('radar-ds', 50);
  assert.equal(items.length, 1);
  assert.equal(calls[0]!.url, 'https://api.notion.com/v1/data_sources/radar-ds/query');
  const headers = calls[0]!.init.headers as Record<string, string>;
  assert.equal(headers.Authorization, 'Bearer secret-token');
  assert.equal(headers['Notion-Version'], '2025-09-03');
  const body = JSON.parse(String(calls[0]!.init.body));
  assert.equal(body.page_size, 25);
  assert.deepEqual(body.sorts, [{ property: 'Score', direction: 'descending' }]);
  assert.equal(body.filter.and.length, 2);
});

test('Notion errors surface as errors without leaking the token', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 401 }));
  await assert.rejects(new NotionClient('secret-token').listOpportunities('x'), (error: Error) => {
    assert.match(error.message, /HTTP 401/);
    assert.doesNotMatch(error.message, /secret-token/);
    return true;
  });
});

test('remembered facts are mirrored to Notion and shared facts are loaded', async (t) => {
  const posted: unknown[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/pages')) {
      posted.push(JSON.parse(String(init.body)));
      return new Response('{}', { status: 200 });
    }
    return new Response(
      JSON.stringify({
        results: [
          {
            id: 'm1',
            properties: {
              Fact: { type: 'title', title: rt('Naiim prefers Derja for casual chat.') },
              Category: { type: 'select', select: { name: 'preference' } },
              Agent: { type: 'select', select: { name: 'claude-project' } },
              'Learned on': { type: 'date', date: { start: '2026-12-14' } },
            },
          },
        ],
      }),
      { status: 200 },
    );
  });
  const dir = await mkdtemp(path.join(tmpdir(), 'mhaf-notion-'));
  const store = new KnowledgeStore(dir, { client: new NotionClient('t'), dataSourceId: 'mem-ds' });
  const text = await store.load();
  assert.match(text, /prefers Derja for casual chat/);
  // A fact another agent already saved in Notion is not saved twice.
  assert.equal((await store.remember('Naiim prefers Derja for casual chat.', 'preference', 'brand')).ok, false);
  assert.equal((await store.remember('Naiim will launch the AI team demo in January.', 'goal', 'advisor')).ok, true);
  assert.equal(posted.length, 1);
  const page = posted[0] as { parent: unknown; properties: Record<string, unknown> };
  assert.deepEqual(page.parent, { type: 'data_source_id', data_source_id: 'mem-ds' });
  assert.deepEqual(page.properties.Agent, { select: { name: 'advisor' } });
});

test('local memory still works when Notion is down', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('network down');
  });
  const dir = await mkdtemp(path.join(tmpdir(), 'mhaf-notion-down-'));
  const store = new KnowledgeStore(dir, { client: new NotionClient('t'), dataSourceId: 'mem-ds' });
  assert.equal(await store.load(), '');
  assert.equal((await store.remember('Naiim moved the Meet demo to next week.', 'decision', 'advisor')).ok, true);
  assert.match(await store.load(), /moved the Meet demo/);
});

test('merge keeps one copy of each fact, oldest first', () => {
  const merged = mergeMemory(
    [{ at: '2026-12-14T10:00:00Z', by: 'brand', category: 'brand', fact: 'A fact.' }],
    [
      { at: '2026-12-13', by: 'claude-project', category: 'goal', fact: 'a fact.' },
      { at: '2026-12-12', by: 'claude-project', category: 'goal', fact: 'Older fact.' },
    ],
  );
  assert.deepEqual(merged.map((m) => m.fact), ['Older fact.', 'A fact.']);
  assert.equal(pageToMemoryFact({ id: 'x', created_time: '2026-12-01T00:00:00Z', properties: {} }).learnedOn, '2026-12-01');
});

test('teammate notes are labelled so agents do not confuse them with the host', () => {
  assert.match(teammateNote('brand', '  Post a reel  today. ')!, /^\[Teammate Lina · Brand & Marketing .*not the host speaking\]: Post a reel today\.$/);
  assert.equal(teammateNote('boss', 'hi'), null);
  assert.equal(teammateNote('brand', '   '), null);
});
