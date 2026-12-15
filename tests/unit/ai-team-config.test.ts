import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_TEAM_PROFILES,
  AI_TEAM_ROLES,
  aiProfileFromAttributes,
  buildDispatchMetadata,
  isAiTeamEnabled,
  parseAiTeamRequest,
  toLiveKitApiUrl,
} from "../../src/lib/ai-team/config.ts";

test("AI Team is off unless explicitly enabled", () => {
  assert.equal(isAiTeamEnabled({}), false);
  assert.equal(isAiTeamEnabled({ AI_TEAM_ENABLED: "false" }), false);
  assert.equal(isAiTeamEnabled({ AI_TEAM_ENABLED: "TRUE" }), true);
});

test("converts LiveKit room URLs to API URLs", () => {
  assert.equal(toLiveKitApiUrl("wss://project.livekit.cloud"), "https://project.livekit.cloud");
  assert.equal(toLiveKitApiUrl("ws://127.0.0.1:7880"), "http://127.0.0.1:7880");
});

test("defaults to the personal team and validates the host identity", () => {
  const ok = parseAiTeamRequest({ hostIdentity: "host_h1_abc-123" }, "h1");
  assert.equal(ok.ok, true);
  if (ok.ok) assert.deepEqual(ok.request.roles, ["advisor", "brand", "talent", "scout"]);

  assert.equal(parseAiTeamRequest({ hostIdentity: "host_h2_abc" }, "h1").ok, false);
  assert.equal(parseAiTeamRequest({ hostIdentity: "attendee_abc" }, "h1").ok, false);
  assert.equal(parseAiTeamRequest({ hostIdentity: "host_h1_a b" }, "h1").ok, false);
  assert.equal(parseAiTeamRequest({}, "h1").ok, false);
});

test("validates roles and provider", () => {
  const subset = parseAiTeamRequest({ hostIdentity: "host_h1_x", roles: ["developer", "researcher"] }, "h1");
  assert.equal(subset.ok, true);
  if (subset.ok) assert.deepEqual(subset.request.roles, ["researcher", "developer"]);
  assert.equal(parseAiTeamRequest({ hostIdentity: "host_h1_x", roles: ["boss"] }, "h1").ok, false);
  assert.equal(parseAiTeamRequest({ hostIdentity: "host_h1_x", roles: [] }, "h1").ok, false);
  assert.equal(parseAiTeamRequest({ hostIdentity: "host_h1_x", provider: "openai" }, "h1").ok, false);
  const claude = parseAiTeamRequest({ hostIdentity: "host_h1_x", provider: "claude" }, "h1");
  assert.equal(claude.ok && claude.request.provider, "claude");
});

test("dispatch metadata matches the worker contract", () => {
  const metadata = JSON.parse(
    buildDispatchMetadata({ hostIdentity: "host_h1_x", roles: ["researcher", "designer"], provider: "rotate" }, "designer")
  );
  assert.deepEqual(metadata, {
    role: "designer",
    hostIdentity: "host_h1_x",
    team: ["researcher", "designer"],
    provider: "rotate",
  });
});

test("team presets", () => {
  const product = parseAiTeamRequest({ hostIdentity: "host_h1_x", team: "product" }, "h1");
  assert.equal(product.ok && product.request.roles.join(","), "researcher,designer,developer");
  const all = parseAiTeamRequest({ hostIdentity: "host_h1_x", team: "all" }, "h1");
  assert.equal(all.ok && all.request.roles.length, 7);
  assert.equal(parseAiTeamRequest({ hostIdentity: "host_h1_x", team: "sales" }, "h1").ok, false);
});

test("every AI role has a name and a job title in both languages", () => {
  for (const role of AI_TEAM_ROLES) {
    const profile = AI_TEAM_PROFILES[role];
    assert.ok(profile.name.length > 1, role);
    assert.ok(profile.title.en.length > 1 && profile.title.fr.length > 1, role);
  }
});

test("AI tile profile comes from the role attribute and ignores humans", () => {
  assert.deepEqual(aiProfileFromAttributes({ "mhaf.ai.role": "brand" }), { name: "Lina", title: "Brand & Marketing" });
  assert.deepEqual(aiProfileFromAttributes({ "mhaf.ai.role": "advisor" }, "fr"), {
    name: "Amine",
    title: "Conseiller & chef d'équipe",
  });
  assert.equal(aiProfileFromAttributes({}), null);
  assert.equal(aiProfileFromAttributes(undefined), null);
  assert.equal(aiProfileFromAttributes({ "mhaf.ai.role": "toString" }), null);
});
