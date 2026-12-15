import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkFact, KnowledgeStore, parseMemory, presenceNote, PRIVACY_RULES, renderKnowledge } from '../src/knowledge.ts';

test('rejects empty, too long, duplicate and secret-looking facts', () => {
  const existing = [{ at: '2026-12-14T00:00:00Z', by: 'advisor', category: 'goal' as const, fact: 'Naiim targets Tunisia and Europe first.' }];
  assert.equal(checkFact('', 'goal', existing).ok, false);
  assert.equal(checkFact('x'.repeat(600), 'goal', existing).ok, false);
  assert.equal(checkFact('naiim targets tunisia and europe first.', 'goal', existing).ok, false);
  assert.equal(checkFact('His GitHub token is ghp_123', 'other', existing).ok, false);
  assert.equal(checkFact('The API key is AIzaSyD1234567890abc', 'other', existing).ok, false);
  const ok = checkFact('  Naiim   launched the MHAF Meet AI team in December 2026. ', 'nonsense', existing);
  assert.deepEqual(ok, { ok: true, fact: 'Naiim launched the MHAF Meet AI team in December 2026.', category: 'other' });
});

test('memory survives a corrupt line', () => {
  const entries = parseMemory('{"at":"2026-12-14","by":"brand","category":"brand","fact":"Posts in Derja do best."}\n{broken\n');
  assert.equal(entries.length, 1);
  assert.equal(entries[0]!.category, 'brand');
});

test('knowledge and learned facts are shared through the directory', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'mhaf-knowledge-'));
  await writeFile(path.join(dir, '01-identity.md'), '# Identity\nNaiim Bsili, Product Engineer & AI Builder.');
  await writeFile(path.join(dir, 'notes.txt'), 'ignored');
  const brand = new KnowledgeStore(dir);
  assert.equal((await brand.remember('Naiim wants to post three reels per week.', 'brand', 'brand')).ok, true);
  assert.equal((await brand.remember('Naiim wants to post three reels per week.', 'brand', 'talent')).ok, false);

  const advisor = new KnowledgeStore(dir);
  const text = await advisor.load();
  assert.match(text, /Product Engineer & AI Builder/);
  assert.match(text, /three reels per week/);
  assert.doesNotMatch(text, /ignored/);
  assert.equal((await readFile(path.join(dir, 'learned.jsonl'), 'utf8')).trim().split('\n').length, 1);
});

test('missing knowledge directory is not an error', async () => {
  const store = new KnowledgeStore(path.join(tmpdir(), 'does-not-exist-mhaf'));
  assert.equal(await store.load(), '');
});

test('long knowledge keeps the newest learned facts', () => {
  const docs = [{ name: 'big.md', text: 'a'.repeat(200_000) }];
  const text = renderKnowledge(docs, [{ at: '2026-12-14T00:00:00Z', by: 'scout', category: 'opportunity', fact: 'Newest fact.' }]);
  assert.ok(text.length < 121_000);
  assert.match(text, /Newest fact\./);
});

test('privacy rules cover paused projects and react to guests', () => {
  assert.match(PRIVACY_RULES, /paused/);
  assert.match(presenceNote(2), /2 guest\(s\).*off limits/);
  assert.match(presenceNote(0), /alone/);
});
