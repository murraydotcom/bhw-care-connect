// Parent switch: a parent sees their own record and a linked child's record.
// Every person, contact and record here is made up.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createPatientPortalHandler } from "../netlify/functions/patient-portal.mjs";
import { verifyCareConnectPatientSession } from "../netlify/functions/_shared/patient-session.mjs";

const require = createRequire(import.meta.url);
const { resolveGooglePatientIdentity } = require("../netlify/functions/_shared/google-patient-registry.cjs");

const NOW = Date.parse("2026-12-03T15:00:00.000Z");
const PAST = "2026-11-01T12:00:00.000Z";
const SESSION_SECRET = "synthetic-session-secret";
const PATIENT_SECRET = "synthetic-health-core-patient-secret";
const ENV = {
  SESSION_SECRET,
  HEALTH_CORE_API_URL: "https://health-core.synthetic.test/",
  CARE_CONNECT_PATIENT_TOKEN_SECRET: PATIENT_SECRET,
};
const SELF_AUTH = {
  schemaVersion: "bhw.patient-portal-access.v1",
  accessType: "self",
  proxyAccessAllowed: false,
  pilotCohort: "primary-care-adult-v1",
  programs: ["primary"],
  portalAccessStatus: "active",
  preferredChannel: "email",
  verifiedChannel: "email",
  contactVerifiedAt: PAST,
  consentedAt: PAST,
  portalInvitedAt: PAST,
  authorizationUpdatedAt: PAST,
};
function childLink(overrides = {}) {
  return {
    schemaVersion: "bhw.patient-guardian-link.v1",
    accessType: "proxy",
    accessLevel: "full",
    linkId: "GL-0123456789ab",
    bhwPatientId: "BHW0001",
    preferredName: "Synthetic Child",
    relationship: "parent",
    linkStatus: "active",
    preferredChannel: "email",
    verifiedChannel: "email",
    contactVerifiedAt: PAST,
    consentedAt: PAST,
    portalInvitedAt: PAST,
    endsAt: "2036-05-01T00:00:00.000Z",
    authorizationUpdatedAt: PAST,
    ...overrides,
  };
}

function sessionToken(claims) {
  const payload = Buffer.from(JSON.stringify({ kind: "patient", patientAuthVersion: 2, exp: NOW + 60_000, ...claims })).toString("base64url");
  return `${payload}.${crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url")}`;
}

function decode(token) {
  const [payload, signature] = token.split(".");
  assert.equal(signature, crypto.createHmac("sha256", PATIENT_SECRET).update(payload).digest("base64url"));
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
}

function dashboardFetch(calls) {
  return async (url, options) => {
    calls.push({ url, claims: decode(options.headers.Authorization.replace("Bearer ", "")) });
    return Response.json({ ok: true, dashboard: { schemaVersion: "bhw.patient-portal.v1", patient: { preferredName: "Synthetic" } } });
  };
}

const request = (token, record) => new Request(
  `https://care.synthetic.test/api/patient-portal/dashboard${record ? `?record=${record}` : ""}`,
  { headers: { Authorization: `Bearer ${token}` } },
);

test("registry adapter returns a parent's linked child and drops any link that is not fully current", async () => {
  const environment = {
    OPERATIONS_CLOUD_API_URL: "https://operations.synthetic.test",
    CARE_CONNECT_PATIENT_IDENTITY_SECRET: "synthetic-identity-secret",
  };
  const linkedRecords = [
    childLink(),
    childLink({ linkId: "GL-aaaaaaaaaaaa", bhwPatientId: "BHW0002", endsAt: "2026-01-01T00:00:00.000Z" }),
    childLink({ linkId: "GL-bbbbbbbbbbbb", bhwPatientId: "BHW0003", accessType: "self" }),
    childLink({ linkId: "not-a-link", bhwPatientId: "BHW0004" }),
    childLink({ linkId: "GL-cccccccccccc", bhwPatientId: "BHW0005", verifiedChannel: "sms" }),
  ];
  const parentOnly = await resolveGooglePatientIdentity({ email: "parent@example.test", dateOfBirth: "1985-02-03" }, {
    environment,
    fetchImpl: async () => Response.json({ ok: true, patient: { bhwPatientId: "", preferredName: "Synthetic", linkedRecords } }),
  });
  assert.equal(parentOnly.bhwPatientId, "");
  assert.equal(parentOnly.portalAuthorization, null);
  assert.deepEqual(parentOnly.linkedRecords.map((record) => record.bhwPatientId), ["BHW0001"]);

  const both = await resolveGooglePatientIdentity({ email: "parent@example.test", dateOfBirth: "1985-02-03" }, {
    environment,
    fetchImpl: async () => Response.json({ ok: true, patient: { bhwPatientId: "BHW0000", preferredName: "Synthetic", portalAuthorization: SELF_AUTH, linkedRecords: [childLink()] } }),
  });
  assert.equal(both.bhwPatientId, "BHW0000");
  assert.equal(both.linkedRecords.length, 1);

  await assert.rejects(resolveGooglePatientIdentity({ email: "parent@example.test", dateOfBirth: "1985-02-03" }, {
    environment,
    fetchImpl: async () => Response.json({ ok: true, patient: { bhwPatientId: "", linkedRecords: [childLink({ endsAt: PAST })] } }),
  }), (error) => error.status === 502);
});

test("signed sessions keep only current child links, and a broken self record is never rescued by a child link", () => {
  const parentOnly = verifyCareConnectPatientSession(sessionToken({
    bhwPatientId: null,
    proxyLinks: [childLink(), childLink({ linkId: "GL-dddddddddddd", bhwPatientId: "BHW0006", endsAt: new Date(NOW - 1).toISOString() })],
  }), SESSION_SECRET, NOW);
  assert.equal(parentOnly.bhwPatientId, "");
  assert.deepEqual(parentOnly.proxyLinks.map((link) => link.bhwPatientId), ["BHW0001"]);

  const both = verifyCareConnectPatientSession(sessionToken({ bhwPatientId: "BHW0000", ...SELF_AUTH, proxyLinks: [childLink(), childLink({ bhwPatientId: "BHW0000", linkId: "GL-eeeeeeeeeeee" })] }), SESSION_SECRET, NOW);
  assert.deepEqual(both.proxyLinks.map((link) => link.bhwPatientId), ["BHW0001"], "a link to the parent's own record is dropped");

  assert.equal(verifyCareConnectPatientSession(sessionToken({ bhwPatientId: "BHW0000", ...SELF_AUTH, accessType: "proxy", proxyLinks: [childLink()] }), SESSION_SECRET, NOW), null);
});

test("parent switch opens the parent's own record by default and the child's record only by its link key", async () => {
  const calls = [];
  const handler = createPatientPortalHandler({ environment: ENV, fetchImpl: dashboardFetch(calls), now: () => NOW });
  const token = sessionToken({ bhwPatientId: "BHW0000", patientName: "Synthetic", ...SELF_AUTH, proxyLinks: [childLink()] });

  const own = await handler(request(token));
  assert.equal(own.status, 200);
  const ownBody = await own.json();
  assert.equal(calls[0].url, "https://health-core.synthetic.test/v1/patient-portal/BHW0000/dashboard");
  assert.equal(calls[0].claims.accessType, "self");
  assert.deepEqual(ownBody.viewing, { key: "self", name: "Synthetic", accessType: "self" });
  assert.deepEqual(ownBody.records.map((record) => record.key), ["self", "GL-0123456789ab"]);
  assert.doesNotMatch(JSON.stringify(ownBody), /BHW\d{4}/, "record IDs never reach the browser");

  const child = await handler(request(token, "GL-0123456789ab"));
  assert.equal(child.status, 200);
  const childBody = await child.json();
  assert.equal(calls[1].url, "https://health-core.synthetic.test/v1/patient-portal/BHW0001/dashboard");
  assert.equal(calls[1].claims.accessType, "proxy");
  assert.equal(calls[1].claims.schemaVersion, "bhw.patient-guardian-link.v1");
  assert.equal(calls[1].claims.linkId, "GL-0123456789ab");
  assert.equal(calls[1].claims.exp - calls[1].claims.iat, 60);
  assert.equal(childBody.viewing.accessType, "proxy");
  assert.equal(childBody.viewing.name, "Synthetic Child");
  assert.doesNotMatch(JSON.stringify(childBody), /BHW\d{4}/);

  assert.equal((await handler(request(token, "GL-ffffffffffff"))).status, 403);
  assert.equal((await handler(request(token, "BHW0001"))).status, 400);
  assert.equal(calls.length, 2, "unknown or raw record IDs never reach Health Core");
});

test("a parent who is not a patient lands on their child's record and cannot reach any other", async () => {
  const calls = [];
  const handler = createPatientPortalHandler({ environment: ENV, fetchImpl: dashboardFetch(calls), now: () => NOW });
  const token = sessionToken({ bhwPatientId: null, patientName: "Synthetic", proxyLinks: [childLink()] });
  const response = await handler(request(token));
  assert.equal(response.status, 200);
  assert.equal(calls[0].url, "https://health-core.synthetic.test/v1/patient-portal/BHW0001/dashboard");
  assert.equal((await handler(request(token, "self"))).status, 403);

  const noLinks = sessionToken({ bhwPatientId: null, proxyLinks: [childLink({ endsAt: PAST })] });
  assert.equal((await handler(request(noLinks))).status, 409);
});

test("sign-in puts the registry's checked child links into the parent's session", async () => {
  const saved = { ...process.env };
  Object.assign(process.env, {
    STYTCH_PROJECT_ID: "project-test-synthetic",
    STYTCH_SECRET: "secret-test-synthetic",
    PATIENT_PORTAL_PILOT_ENABLED: "true",
    OPERATIONS_CLOUD_API_URL: "https://operations.synthetic.test",
    CARE_CONNECT_PATIENT_IDENTITY_SECRET: "synthetic-identity-secret",
    SESSION_SECRET,
  });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("stytch.com")) {
      return Response.json({ method_id: "email-test-synthetic", user: { emails: [{ email_id: "email-test-synthetic", email: "parent@example.test", verified: true }] } });
    }
    return Response.json({ ok: true, patient: { bhwPatientId: "", preferredName: "Synthetic", linkedRecords: [childLink()] } });
  };
  try {
    const { handler } = require("../netlify/functions/patient-auth.js");
    const response = await handler({
      httpMethod: "POST",
      body: JSON.stringify({ action: "verify", portalContract: "google-v1", methodId: "email-test-synthetic", code: "123456", email: "parent@example.test", dob: "1985-02-03" }),
    });
    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body);
    assert.equal(body.patient.linkedRecords, 1);
    const session = verifyCareConnectPatientSession(body.token, SESSION_SECRET);
    assert.equal(session.bhwPatientId, "");
    assert.deepEqual(session.proxyLinks.map((link) => link.linkId), ["GL-0123456789ab"]);
  } finally {
    globalThis.fetch = realFetch;
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});

test("while a parent views a child's record, actions that save to the parent's own record are hidden and blocked", () => {
  const html = readFileSync(new URL("../patient/index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../patient/app.mjs", import.meta.url), "utf8");
  const css = readFileSync(new URL("../patient/styles.css", import.meta.url), "utf8");
  const detail = readFileSync(new URL("../patient/detail-app.mjs", import.meta.url), "utf8");
  assert.match(html, /id="record-switcher"/);
  assert.match(app, /Whose record\?/);
  assert.match(app, /Back to my record/);
  for (const guard of ["submitProfileChanges", "saveNutritionIntake", "vitals-form"]) {
    assert.match(app, new RegExp(`${guard}[\\s\\S]{0,200}viewingLinkedChild\\(\\)`), `${guard} is blocked in parent view`);
  }
  assert.match(app, /if \(viewingLinkedChild\(\)\) return;\n  void loadNutritionIntake/, "messages and nutrition stay on the parent's own record");
  assert.match(css, /body\[data-viewing="proxy"\] #patient-messages/);
  assert.match(detail, /viewingLinkedChild\(\)[\s\S]{0,200}Check-ins for your child go through the office/);
});

test("a teen's limited link carries through sign-in to Health Core, and the portal tells the parent some care is private", async () => {
  const teen = childLink({ accessLevel: "teen-limited", linkId: "GL-abcdefabcdef", bhwPatientId: "BHW0002", preferredName: "Synthetic Teen" });
  const parentOnly = await resolveGooglePatientIdentity({ email: "parent@example.test", dateOfBirth: "1985-02-03" }, {
    environment: { OPERATIONS_CLOUD_API_URL: "https://operations.synthetic.test", CARE_CONNECT_PATIENT_IDENTITY_SECRET: "synthetic-identity-secret" },
    fetchImpl: async () => Response.json({ ok: true, patient: { bhwPatientId: "", linkedRecords: [teen, childLink({ linkId: "GL-999999999999", bhwPatientId: "BHW0003", accessLevel: "everything" })] } }),
  });
  assert.deepEqual(parentOnly.linkedRecords.map((record) => [record.bhwPatientId, record.accessLevel]), [["BHW0002", "teen-limited"]]);

  const calls = [];
  const handler = createPatientPortalHandler({
    environment: ENV,
    fetchImpl: async (url, options) => {
      calls.push({ url, claims: decode(options.headers.Authorization.replace("Bearer ", "")) });
      return Response.json({ ok: true, dashboard: { schemaVersion: "bhw.patient-portal.v1", viewScope: "teen-limited", patient: { preferredName: "Synthetic" } } });
    },
    now: () => NOW,
  });
  const token = sessionToken({ bhwPatientId: null, patientName: "Synthetic", proxyLinks: parentOnly.linkedRecords });
  const body = await (await handler(request(token, "GL-abcdefabcdef"))).json();
  assert.equal(calls[0].claims.accessLevel, "teen-limited");
  assert.equal(body.viewing.scope, "teen-limited");
  assert.match(readFileSync(new URL("../patient/app.mjs", import.meta.url), "utf8"), /some care stays private between them and their provider/);
});
