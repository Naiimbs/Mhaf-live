import assert from 'node:assert/strict';
import test from 'node:test';
import { decideFloor, parseAddressing, TurnBudget } from '../src/floor.ts';
import { parseDispatchMetadata, primaryProvider, providerOrder } from '../src/dispatch.ts';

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
  assert.deepEqual(decideFloor('developer', addressing, 'researcher'), { respond: true, waitFor: [] });
  assert.equal(decideFloor('researcher', addressing, 'researcher').respond, false);
  assert.equal(decideFloor('designer', addressing, 'researcher').respond, false);
});

test('roundtable speaks one agent at a time in order', () => {
  const team = parseAddressing('Team, ideas?');
  assert.deepEqual(decideFloor('researcher', team, null), { respond: true, waitFor: [] });
  assert.deepEqual(decideFloor('designer', team, null), { respond: true, waitFor: ['researcher'] });
  assert.deepEqual(decideFloor('developer', team, null), { respond: true, waitFor: ['researcher', 'designer'] });
});

test('roundtable skips agents that are not in the room', () => {
  const team = parseAddressing('everyone?');
  assert.deepEqual(decideFloor('developer', team, null, ['researcher', 'developer']), { respond: true, waitFor: ['researcher'] });
});

test('unaddressed speech goes to the lead agent only, or nobody', () => {
  const none = parseAddressing('Okay, next topic.');
  assert.equal(decideFloor('researcher', none, 'researcher').respond, true);
  assert.equal(decideFloor('developer', none, 'researcher').respond, false);
  assert.equal(decideFloor('researcher', none, null).respond, false);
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
