import crypto from "node:crypto";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DEFAULT_CHECK_URL, createPatientInviteHandler } from "../netlify/functions/patient-invite.mjs";

const NOW = Date.parse("2026-12-12T14:00:00.000Z");
const SESSION_SECRET = "synthetic-session-secret";
const CHECK_SECRET = "synthetic-check-secret";
const ENV = { SESSION_SECRET, NUTRITION_INVITE_CHECK_SECRET: CHECK_SECRET };
const INVITE = "A".repeat(43);
const url = "https://care.synthetic.test/api/patient-portal/invite";

function sessionToken(overrides = {}) {
  const claims = {
    kind: "patient", patientAuthVersion: 2,
    bhwPatientId: "BHW0000",
    schemaVersion: "bhw.patient-portal-access.v1",
    accessType: "self",
    proxyAccessAllowed: false,
    pilotCohort: "primary-care-adult-v1",
    programs: ["primary"],
    portalAccessStatus: "active",
    preferredChannel: "email",
    verifiedChannel: "email",
    contactVerifiedAt: new Date(NOW).toISOString(),
    consentedAt: new Date(NOW).toISOString(),
    portalInvitedAt: new Date(NOW).toISOString(),
    authorizationUpdatedAt: new Date(NOW).toISOString(),
    exp: NOW + 60_000,
    ...overrides,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function post(body = { invite: INVITE }, token = sessionToken()) {
  return new Request(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function crewHq(answer, calls = []) {
  return async (target, options) => {
    calls.push({ target, options });
    return Response.json(answer);
  };
}

const usableAnswer = {
  usable: true,
  patientId: "BHW0000",
  expiresAt: new Date(NOW + 3600_000).toISOString(),
  kind: "nutrition-questionnaire-v1.4",
};

test("a good link for the signed-in patient opens the nutrition questionnaire", async () => {
  const calls = [];
  const handler = createPatientInviteHandler({ environment: ENV, now: () => NOW, fetchImpl: crewHq(usableAnswer, calls) });
  const response = await handler(post());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, usable: true, destination: "nutrition-intelligence", expiresAt: usableAnswer.expiresAt });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].target, DEFAULT_CHECK_URL);
  assert.equal(calls[0].options.headers["x-bhw-invite-check"], CHECK_SECRET);
  assert.deepEqual(JSON.parse(calls[0].options.body), { action: "check", token: INVITE });
});

test("a link for another patient looks the same as an expired one", async () => {
  const other = createPatientInviteHandler({ environment: ENV, now: () => NOW, fetchImpl: crewHq({ ...usableAnswer, patientId: "BHW1234" }) });
  const expired = createPatientInviteHandler({ environment: ENV, now: () => NOW, fetchImpl: crewHq({ usable: false }) });
  const a = await (await other(post())).json();
  const b = await (await expired(post())).json();
  assert.equal(a.usable, false);
  assert.deepEqual(a, b);
  assert.doesNotMatch(JSON.stringify(a), /BHW1234/);
});

test("the link needs a signed-in patient, and a past expiry is refused here too", async () => {
  const handler = createPatientInviteHandler({ environment: ENV, now: () => NOW, fetchImpl: crewHq(usableAnswer) });
  assert.equal((await handler(post({ invite: INVITE }, "not-a-session"))).status, 401);
  assert.equal((await handler(post({ invite: INVITE }, sessionToken({ exp: NOW - 1 })))).status, 401);
  assert.equal((await handler(post({ invite: INVITE }, sessionToken({ bhwPatientId: "" })))).status, 409);

  const late = createPatientInviteHandler({ environment: ENV, now: () => NOW, fetchImpl: crewHq({ ...usableAnswer, expiresAt: new Date(NOW - 1).toISOString() }) });
  assert.equal((await (await late(post())).json()).usable, false);
});

test("a malformed link never reaches CrewHQ, and an unknown form type opens nothing", async () => {
  const calls = [];
  const handler = createPatientInviteHandler({ environment: ENV, now: () => NOW, fetchImpl: crewHq(usableAnswer, calls) });
  const body = await (await handler(post({ invite: "short" }))).json();
  assert.equal(body.usable, false);
  assert.equal(calls.length, 0);

  const odd = createPatientInviteHandler({ environment: ENV, now: () => NOW, fetchImpl: crewHq({ ...usableAnswer, kind: "something-else-v1" }) });
  assert.equal((await (await odd(post())).json()).usable, false);
});

test("the check stays off until both sites share the check secret, and CrewHQ errors fail closed", async () => {
  const off = createPatientInviteHandler({ environment: { SESSION_SECRET }, now: () => NOW, fetchImpl: crewHq(usableAnswer) });
  assert.equal((await off(post())).status, 503);

  const insecure = createPatientInviteHandler({ environment: { ...ENV, NUTRITION_INVITE_CHECK_URL: "http://crewhq.example.test/check" }, now: () => NOW, fetchImpl: crewHq(usableAnswer) });
  assert.equal((await insecure(post())).status, 503);

  const down = createPatientInviteHandler({ environment: ENV, now: () => NOW, fetchImpl: async () => new Response("no", { status: 401 }) });
  const response = await down(post());
  assert.equal(response.status, 502);
  assert.equal((await response.json()).usable, undefined);
});

test("the patient page keeps the link through sign-in and clears it from the address bar", async () => {
  const [html, app] = await Promise.all([
    readFile(new URL("../patient/index.html", import.meta.url), "utf8"),
    readFile(new URL("../patient/app.mjs", import.meta.url), "utf8"),
  ]);
  assert.match(html, /id="invite-notice"/);
  assert.match(app, /searchParams\.delete\("invite"\)/);
  assert.match(app, /history\.replaceState/);
  assert.match(app, /\/api\/patient-portal\/invite/);
  assert.match(app, /sessionStorage\.removeItem\(PENDING_INVITE_KEY\)/);
  assert.match(app, /Sign in to open what your care team sent you\./);
});
