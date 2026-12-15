import assert from 'node:assert/strict';
import test from 'node:test';
import { decideFloor, parseAddressing, TurnBudget } from '../src/floor.ts';
import { parseDispatchMetadata, primaryProvider, providerOrder } from '../src/dispatch.ts';
import { buildInstructions, defaultLeadRole, TEAMS } from '../src/roles.ts';

const PRODUCT = TEAMS.product;

test('a named agent is addressed directly (EN, FR, Derja)', () => {
  assert.deepEqual(parseAddressing('Karim, can we build this in a week?'), { kind: 'direct', roles: ['developer'] });
  assert.deepEqual(parseAddressing('Yasmine, tu peux revoir le parcours ?'), { kind: 'direct', roles: ['designer'] });
  assert.deepEqual(parseAddressing('يا نور شنوة رايك في السوق؟'), { kind: 'direct', roles: ['researcher'] });
  assert.deepEqual(parseAddressing('ياكريم قداش تاخذ وقت؟'), { kind: 'direct', roles: ['developer'] });
});

test('several named agents and the whole team', () => {
  assert.deepEqual(parseAddressing('Nour and Karim, any risks?'), { kind: 'direct', roles: ['researcher', 'developer'] });
  assert.deepEqual(parseAddressing('Team, what do you think?'), { kind: 'team' });
  assert.deepEqual(parseAddressing('شنوة رايكم يا جماعة؟'), { kind: 'team' });
  assert.deepEqual(parseAddressing("Qu'en pense l'équipe ?"), { kind: 'team' });
  assert.deepEqual(parseAddressing('Let us start the meeting.'), { kind: 'none' });
});

test('aliases do not match inside other words', () => {
  assert.deepEqual(parseAddressing('the uix library and the devops pipeline'), { kind: 'none' });
});

test('only addressed agents respond', () => {
  const addressing = parseAddressing('Karim, is this feasible?');
  assert.deepEqual(decideFloor('developer', addressing, 'researcher', PRODUCT), { respond: true, waitFor: [] });
  assert.equal(decideFloor('researcher', addressing, 'researcher', PRODUCT).respond, false);
  assert.equal(decideFloor('designer', addressing, 'researcher', PRODUCT).respond, false);
});

test('roundtable speaks one agent at a time in order', () => {
  const team = parseAddressing('Team, ideas?');
  assert.deepEqual(decideFloor('researcher', team, null, PRODUCT), { respond: true, waitFor: [] });
  assert.deepEqual(decideFloor('designer', team, null, PRODUCT), { respond: true, waitFor: ['researcher'] });
  assert.deepEqual(decideFloor('developer', team, null, PRODUCT), { respond: true, waitFor: ['researcher', 'designer'] });
});

test('roundtable skips agents that are not in the room', () => {
  const team = parseAddressing('everyone?');
  assert.deepEqual(decideFloor('developer', team, null, ['researcher', 'developer']), { respond: true, waitFor: ['researcher'] });
});

test('unaddressed speech goes to the lead agent only, or nobody', () => {
  const none = parseAddressing('Okay, next topic.');
  assert.equal(decideFloor('researcher', none, 'researcher', PRODUCT).respond, true);
  assert.equal(decideFloor('developer', none, 'researcher', PRODUCT).respond, false);
  assert.equal(decideFloor('researcher', none, null, PRODUCT).respond, false);
});

test('budget caps turns and minutes', () => {
  const budget = new TurnBudget(2, 10, 0);
  assert.equal(budget.tryConsume(1000), true);
  assert.equal(budget.tryConsume(2000), true);
  assert.equal(budget.tryConsume(3000), false);
  const timed = new TurnBudget(100, 1, 0);
  assert.equal(timed.tryConsume(59_000), true);
  assert.equal(timed.tryConsume(61_000), false);
});

test('rotate alternates Gemini and Claude, always with the other as fallback', () => {
  assert.equal(primaryProvider('rotate', 0), 'gemini');
  assert.equal(primaryProvider('rotate', 1), 'claude');
  assert.equal(primaryProvider('rotate', 2), 'gemini');
  assert.equal(primaryProvider('claude', 0), 'claude');
  assert.deepEqual(providerOrder('claude'), ['claude', 'gemini']);
});

test('dispatch metadata is validated', () => {
  const parsed = parseDispatchMetadata(JSON.stringify({ role: 'designer', hostIdentity: 'host_abc_123', team: ['researcher', 'designer', 'bogus'] }));
  assert.equal(parsed.role, 'designer');
  assert.deepEqual(parsed.team, ['researcher', 'designer']);
  assert.throws(() => parseDispatchMetadata(JSON.stringify({ role: 'boss', hostIdentity: 'host_a' })), /unknown role/);
  assert.throws(() => parseDispatchMetadata(JSON.stringify({ role: 'designer', hostIdentity: 'attendee_x' })), /host identity/);
  assert.throws(() => parseDispatchMetadata('{oops'), /JSON/);
});

test('accepts the metadata MHAF Live sends (contract with src/lib/ai-team/config.ts)', async () => {
  const { buildDispatchMetadata } = await import('../../src/lib/ai-team/config.ts');
  const parsed = parseDispatchMetadata(
    buildDispatchMetadata({ hostIdentity: 'host_h1_x', roles: ['researcher', 'developer'] }, 'developer'),
  );
  assert.equal(parsed.role, 'developer');
  assert.equal(parsed.hostIdentity, 'host_h1_x');
  assert.deepEqual(parsed.team, ['researcher', 'developer']);
});

test('personal team: each agent answers to its name and the advisor leads', () => {
  assert.deepEqual(parseAddressing('Lina, what should I post this week?'), { kind: 'direct', roles: ['brand'] });
  assert.deepEqual(parseAddressing('يا هادي كيفاش نبيع خدماتي؟'), { kind: 'direct', roles: ['talent'] });
  assert.deepEqual(parseAddressing('ريم فما عروض جديدة؟'), { kind: 'direct', roles: ['scout'] });
  assert.deepEqual(parseAddressing('يا أمين شنوة رايك؟'), { kind: 'direct', roles: ['advisor'] });
  assert.deepEqual(parseAddressing('I want to build an AI agent for my site'), { kind: 'none' });
  const personal = TEAMS.personal;
  assert.equal(defaultLeadRole(personal), 'advisor');
  assert.equal(defaultLeadRole(PRODUCT), 'researcher');
  const none = parseAddressing('How is my week looking?');
  assert.equal(decideFloor('advisor', none, 'advisor', personal).respond, true);
  assert.equal(decideFloor('brand', none, 'advisor', personal).respond, false);
  const roundtable = parseAddressing('Team, ideas?');
  assert.deepEqual(decideFloor('scout', roundtable, 'advisor', personal), { respond: true, waitFor: ['advisor', 'brand', 'talent'] });
});

test('all seven agents can join together', () => {
  assert.equal(TEAMS.all.length, 7);
  const metadata = parseDispatchMetadata(JSON.stringify({ role: 'brand', hostIdentity: 'host_h1_x', team: TEAMS.all }));
  assert.equal(metadata.leadRole, 'advisor');
  const product = parseDispatchMetadata(JSON.stringify({ role: 'designer', hostIdentity: 'host_h1_x', team: PRODUCT }));
  assert.equal(product.leadRole, 'researcher');
  const silent = parseDispatchMetadata(JSON.stringify({ role: 'designer', hostIdentity: 'host_h1_x', team: PRODUCT, leadRole: null }));
  assert.equal(silent.leadRole, null);
});

test('instructions name the teammates and the host', () => {
  const text = buildInstructions('talent', TEAMS.personal);
  assert.match(text, /Hédi/);
  assert.match(text, /Amine · Advisor/);
  assert.doesNotMatch(text, /Karim/);
  assert.match(text, /Naiim/);
});

test('tile names in MHAF Live match the worker role names (contract with src/lib/ai-team/config.ts)', async () => {
  const { AI_TEAM_PROFILES } = await import('../../src/lib/ai-team/config.ts');
  const { getRole } = await import('../src/roles.ts');
  for (const [roleId, profile] of Object.entries(AI_TEAM_PROFILES)) {
    assert.equal(getRole(roleId as never)?.name, (profile as { name: string }).name, roleId);
  }
});
