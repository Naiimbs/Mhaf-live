import assert from "node:assert/strict";
import { after, test } from "node:test";
import { buildHostCancellationEmailContent, sendBookingCancelledByHostEmail } from "../../src/lib/email/mailer.ts";

const smtpEnv = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"] as const;
const previousValues = new Map(smtpEnv.map((key) => [key, process.env[key]]));
for (const key of smtpEnv) delete process.env[key];
after(() => {
  for (const key of smtpEnv) {
    const value = previousValues.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("host cancellation email tells the guest in French with the host time zone", () => {
  const content = buildHostCancellationEmailContent({
    attendeeName: "Sami",
    meetingTitle: "Diagnostic",
    hostName: "Naiim",
    startTime: new Date("2026-12-16T13:00:00Z"),
    timezone: "Africa/Tunis",
  });
  assert.match(content.subject, /^Réunion annulée : Diagnostic/);
  assert.match(content.message, /Naiim a annulé votre réunion/);
  assert.match(content.start, /14:00/);
  assert.match(content.start, /\(Africa\/Tunis\)$/);
  assert.match(content.text, /^Bonjour Sami/);
});

test("host cancellation email can be sent in English", () => {
  const content = buildHostCancellationEmailContent({
    attendeeName: "Ana",
    meetingTitle: "Intro call",
    hostName: "Naiim",
    startTime: new Date("2026-12-16T13:00:00Z"),
    locale: "en",
    timezone: "UTC",
  });
  assert.match(content.subject, /^Meeting cancelled: Intro call/);
  assert.equal(content.rebookLabel, "Pick another time");
});

test("host cancellation email refuses to send when SMTP credentials are missing", async () => {
  await assert.rejects(
    sendBookingCancelledByHostEmail({
      to: "guest@example.test",
      attendeeName: "Guest",
      meetingTitle: "Test",
      hostName: "Host",
      startTime: new Date("2030-01-01T10:00:00Z"),
    }),
    /Email delivery is not configured/
  );
});
