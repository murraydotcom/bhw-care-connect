// netlify/functions/patient-auth.js — passwordless patient sign-in via Stytch Email OTP.
//
// PHI note: this authenticates identity only. The 6-digit code, the email and
// the session token must never be written to logs, analytics, or an error
// tracker. The new portal links identity through the protected Google patient
// registry; legacy portal pages keep their transitional Notion family adapter.
//
// Environment variables (set in Netlify → Site settings → Environment):
//   STYTCH_PROJECT_ID   from the Stytch dashboard (API keys)
//   STYTCH_SECRET       from the Stytch dashboard (API keys) — server-side only
//   STYTCH_ENV          "test" | "live"  (default "test")
//   SESSION_SECRET      HMAC key for our own session token (already used by staff auth)
//
// DEMO mode (nothing emailed, any 6-digit code accepted) runs ONLY when the
// Stytch keys are absent AND ALLOW_DEMO_AUTH="1" is set — for local/preview use.
// Without that flag, missing keys FAIL CLOSED so production never grants access
// without real auth. Add the two keys and it becomes a real passwordless login;
// live keys (project-live-… / secret-live-…) auto-select the live Stytch API.
//
// Actions (POST JSON):
//   { action:"send",   email }                 -> { ok, methodId?, demo? }
//   { action:"verify", methodId, code, email } -> { ok, token, patient:{ name, email }, demo? }

const { sign, json, verify, queryDb, DB, P } = require("./_lib");
const { operationsBase, resolveGooglePatientIdentity } = require("./_shared/google-patient-registry.cjs");

// ---- Patient Index helpers (guardian / dependent resolution) -----------------
// A child is linked to a parent by the child's "Guardian Email" (an existing
// field on the Patient Index) matching the parent's login email — no separate
// relation needed.
function ageFromDob(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  const t = new Date();
  let a = t.getFullYear() - d.getFullYear();
  const m = t.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && t.getDate() < d.getDate())) a--;
  return a;
}
function readEmail(pg, prop) {
  const e = (pg.properties || {})[prop || "Email"];
  if (!e) return "";
  return String(e.email || P.text(e) || "").trim().toLowerCase();
}
const phoneDigits = (s) => String(s || "").replace(/\D/g, "");
// Read a phone_number (or text) property off a Master List row as bare digits.
function readPhone(pg, prop) {
  const f = (pg.properties || {})[prop || "Phone"];
  if (!f) return "";
  return phoneDigits(f.phone_number || P.text(f) || "");
}
function readDob(pg) {
  return String((pg.properties || {})["DOB"]?.date?.start || "").slice(0, 10);
}
// Normalize a user-entered phone to E.164 for Stytch (US default). Returns "" if
// it clearly isn't a phone so the caller can fall back to email.
function normalizePhone(raw) {
  const d = phoneDigits(raw);
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d[0] === "1") return "+" + d;
  if (String(raw || "").trim().startsWith("+") && d.length >= 8) return "+" + d;
  return "";
}
function shapePatient(pg) {
  const p = pg.properties || {};
  const dob = p["DOB"]?.date?.start || "";
  return {
    id: pg.id,
    name: P.title(p["Patient Name"]) || "Patient",
    dob,
    age: ageFromDob(dob),
    relationship: P.sel(p["Patient Relationship"]) || "",
    programs: P.multi(p["Program Enrollment"]),
    mrn: P.text(p["MRN / Member ID"]) || P.text(p["Patient Ctl No"]) || P.text(p["MRN"]) || "",
    gender: P.sel(p["Gender"]) || "",
    payer: P.sel(p["Payer"]) || "",
    medicaidMco: P.sel(p["Medicaid MCO"]) || "",
    allergies: P.text(p["Allergies"]) || "",
    chronicCount: P.num(p["Chronic Conditions Count"]),
    bhRisk: P.sel(p["BH Risk Tier"]) || "",
    lastVisit: p["Last Visit Date"]?.date?.start || p["Last Visit"]?.date?.start || "",
    nextVisit: p["Next Visit"]?.date?.start || "",
    seen12mo: P.check(p["Seen in last 12 months"]),
    patientPage: p["Patient Page"]?.url || "",
  };
}
function bhwPatientId(value) {
  const normalized = String(value || "").trim().toUpperCase();
  return /^BHW\d{4}$/.test(normalized) ? normalized : null;
}
function shapeMed(pg) {
  const p = pg.properties || {};
  return {
    name: P.title(p["Medication"]),
    dose: P.text(p["Dose"]),
    schedule: P.text(p["Schedule"]),
    route: P.sel(p["Route"]),
    status: P.sel(p["Status"]) || "Active",
    prescriber: P.text(p["Prescriber"]),
  };
}
// The Master List keeps a free-text meds snapshot ("chart is source of truth").
// Parse it (one med per line or comma) into rows for display.
function parseMedsText(text) {
  return String(text || "")
    .split(/[\n;,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => ({ name: line, status: "Active" }));
}
// Structured Medications DB rows for a patient, else the Master List snapshot.
async function medsFor(pg) {
  try {
    const rows = await queryDb(DB.medications, { property: "Patient", relation: { contains: pg.id } });
    const structured = rows.map(shapeMed).filter((m) => m.status !== "Stopped");
    if (structured.length) return structured;
  } catch {
    /* fall through to snapshot */
  }
  return parseMedsText(P.text((pg.properties || {})["Medications"]));
}
// Match the verified login (email OR phone) to the Patients Master List.
// Dependents = records whose Guardian Email / Guardian Phone is this login, so a
// patient with no email can still be reached by phone, and a child with neither
// is reached through a caregiver by either channel.
async function loadFamily({ email, phone, dob }) {
  try {
    const dig = phone ? phoneDigits(phone).slice(-10) : "";
    const dobOk = (pg) => !dob || readDob(pg) === dob;   // DOB tie-breaker for shared contact
    const matchSelf = (pg) =>
      (email ? readEmail(pg, "Email") === email : !!dig && readPhone(pg, "Phone").slice(-10) === dig) && dobOk(pg);
    const matchDep = (pg) =>
      email
        ? readEmail(pg, "Guardian Email") === email
        : !!dig && readPhone(pg, "Guardian Phone").slice(-10) === dig;
    // Same canonical DB the provider console (console-data.js) uses.
    const all = await queryDb(process.env.MASTER_DB_ID || DB.masterList);
    const selfPg = all.find(matchSelf);
    const depPgs = all.filter(matchDep);
    if (!selfPg && !depPgs.length) return null;
    const shape = async (pg) => {
      const base = shapePatient(pg);
      base.meds = await medsFor(pg);
      return base;
    };
    const fallbackName = email ? email.split("@")[0] : phone || "Patient";
    const patient = selfPg ? await shape(selfPg) : { name: fallbackName, email, phone, meds: [] };
    const dependents = [];
    for (const pg of depPgs) dependents.push(await shape(pg));
    return { patient, dependents };
  } catch {
    return null;
  }
}
async function loadMeds(patientId) {
  const rows = await queryDb(DB.medications, { property: "Patient", relation: { contains: patientId } });
  return rows.map(shapeMed).filter((m) => m.status !== "Stopped");
}
// Shown on the preview (and any time the Master List has no match) so the
// guardian switcher and medications section are demonstrable without live data.
function demoMeds() {
  return [
    { name: "Iron bisglycinate", dose: "25 mg", schedule: "Every other morning with vitamin C", status: "Active" },
    { name: "Vitamin D3", dose: "2,000 IU", schedule: "Daily with your largest meal", status: "Active" },
  ];
}
function demoFamily(email) {
  return {
    patient: {
      name: "Synthetic Patient", relationship: "Self", email, age: 40, dob: "1986-01-01",
      mrn: "BHW0000", gender: "Unknown", payer: "Synthetic Plan", medicaidMco: "",
      programs: ["Primary Care"], allergies: "Synthetic fixture", chronicCount: 0, bhRisk: "",
      lastVisit: "2026-07-14", nextVisit: "2026-09-20", seen12mo: true, meds: demoMeds(),
    },
    dependents: [
      { name: "Synthetic Dependent", age: 9, relationship: "Child", gender: "Unknown", payer: "Synthetic Plan",
        programs: ["Primary Care"], allergies: "Synthetic fixture", lastVisit: "2026-06-30",
        nextVisit: "2026-09-15", meds: [
          { name: "Cetirizine", dose: "5 mg", schedule: "Once daily for allergies", status: "Active" },
          { name: "Multivitamin (kids)", dose: "1 gummy", schedule: "Daily with breakfast", status: "Active" },
        ] },
    ],
    demo: true,
  };
}

const HAS_STYTCH = !!(process.env.STYTCH_PROJECT_ID && process.env.STYTCH_SECRET);
// Demo mode (accepts any 6-digit code, returns a sample family) is for local /
// preview use ONLY. It requires BOTH no Stytch keys AND an explicit opt-in flag,
// so production without keys fails closed instead of granting access to anyone.
const DEMO_MODE = !HAS_STYTCH && process.env.ALLOW_DEMO_AUTH === "1";
// Use the live API when live keys are present (project-live-… / secret-live-…)
// or STYTCH_ENV is explicitly "live" — so pasting in live keys can't silently
// keep authenticating against Stytch's test environment.
const STYTCH_LIVE =
  process.env.STYTCH_ENV === "live" ||
  /-live-/.test(process.env.STYTCH_PROJECT_ID || "") ||
  /-live-/.test(process.env.STYTCH_SECRET || "");
const STYTCH_BASE = (STYTCH_LIVE ? "https://api.stytch.com" : "https://test.stytch.com") + "/v1";

function stytchAuthHeader() {
  const basic = Buffer.from(
    `${process.env.STYTCH_PROJECT_ID}:${process.env.STYTCH_SECRET}`
  ).toString("base64");
  return `Basic ${basic}`;
}

async function stytch(path, payload) {
  const res = await fetch(`${STYTCH_BASE}${path}`, {
    method: "POST",
    headers: { Authorization: stytchAuthHeader(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "").trim());
const TTL_MS = 12 * 60 * 60 * 1000; // 12h session

function syntheticPortalAuthorization(channel) {
  const now = new Date().toISOString();
  return {
    schemaVersion: "bhw.patient-portal-access.v1",
    accessType: "self",
    proxyAccessAllowed: false,
    pilotCohort: "primary-care-adult-v1",
    programs: ["primary"],
    portalAccessStatus: "active",
    preferredChannel: channel,
    verifiedChannel: channel,
    contactVerifiedAt: now,
    consentedAt: now,
    portalInvitedAt: now,
    authorizationUpdatedAt: now,
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "POST only" });
  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "Bad JSON" });
  }
  const email = String(body.email || "").trim().toLowerCase();
  // A phone login is used when no email is supplied (patients without email).
  const phone = email ? "" : normalizePhone(body.phone);

  try {
    // Fail closed: if real auth isn't configured and demo isn't explicitly
    // enabled, refuse sign-in rather than granting access to anyone.
    if (!HAS_STYTCH && !DEMO_MODE && (body.action === "send" || body.action === "verify")) {
      return json(503, { error: "Patient sign-in isn’t available right now — please call the office." });
    }

    // ---- send a code (email or SMS) ---------------------------------------
    if (body.action === "send") {
      const googlePortal = body.portalContract === "google-v1";
      if (googlePortal && !DEMO_MODE
        && String(process.env.PATIENT_PORTAL_PILOT_ENABLED || "false").trim().toLowerCase() !== "true") {
        return json(503, { error: "Patient portal access is not available right now — please call the office." });
      }
      if (googlePortal
        && (!operationsBase(process.env.OPERATIONS_CLOUD_API_URL) || !process.env.CARE_CONNECT_PATIENT_IDENTITY_SECRET)) {
        return json(503, { error: "Patient sign-in is not connected to the BHW patient registry yet." });
      }
      if (phone) {
        if (DEMO_MODE) return json(200, { ok: true, demo: true, channel: "sms" });
        const r = await stytch("/otps/sms/login_or_create", { phone_number: phone });
        if (!r.ok)
          return json(502, { error: r.data.error_message || "Could not text the code — try again." });
        return json(200, { ok: true, methodId: r.data.phone_id, channel: "sms" });
      }
      if (!isEmail(email)) return json(400, { error: "Enter a valid email or phone number." });
      if (DEMO_MODE) return json(200, { ok: true, demo: true, channel: "email" });
      const r = await stytch("/otps/email/login_or_create", { email });
      if (!r.ok)
        return json(502, { error: r.data.error_message || "Could not send the code — try again." });
      return json(200, { ok: true, methodId: r.data.email_id, channel: "email" });
    }

    // ---- verify the code ---------------------------------------------------
    if (body.action === "verify") {
      const code = String(body.code || "").trim();
      if (!/^\d{6}$/.test(code)) return json(400, { error: "Enter the 6-digit code." });

      if (HAS_STYTCH) {
        if (!body.methodId) return json(400, { error: "Start again — request a new code." });
        // Stytch authenticates email and SMS OTP through the same endpoint by method_id.
        const r = await stytch("/otps/authenticate", { method_id: body.methodId, code });
        if (!r.ok)
          return json(401, { error: r.data.error_message || "That code didn't match or has expired." });
        // Bind the contact to the exact method Stytch just authenticated, not
        // another contact supplied by the browser or attached to the same user.
        const method = r.data.method_id;
        const contacts = phone ? r.data.user?.phone_numbers : r.data.user?.emails;
        const matches = Array.isArray(contacts) ? contacts.filter((contact) =>
          (phone ? contact.phone_id : contact.email_id) === method
          && contact.verified === true
          && (phone ? normalizePhone(contact.phone_number) === phone
            : String(contact.email || "").trim().toLowerCase() === email)
        ) : [];
        if (!method || method !== body.methodId || matches.length !== 1) {
          return json(401, { error: "We could not verify this sign-in. Please request a new code." });
        }
      }
      // (DEMO mode — no Stytch keys — accepts any 6-digit code above.)

      // The new portal resolves only a unique direct-contact + DOB match in the
      // migrated Google registry. Legacy pages retain their current family
      // adapter until the explicit portal release flag is enabled.
      const idKey = phone ? { phone } : { email };
      const idLabel = email || phone;
      const dob = /^\d{4}-\d{2}-\d{2}$/.test(body.dob || "") ? body.dob : "";
      const googlePortal = body.portalContract === "google-v1";
      if (googlePortal && !DEMO_MODE
        && String(process.env.PATIENT_PORTAL_PILOT_ENABLED || "false").trim().toLowerCase() !== "true") {
        return json(503, { error: "Patient portal access is not available right now — please call the office." });
      }
      let family;
      if (googlePortal) {
        if (DEMO_MODE) {
          family = demoFamily(idLabel);
          family.dependents = [];
          family.patient.portalAuthorization = syntheticPortalAuthorization(phone ? "sms" : "email");
        } else {
          const match = await resolveGooglePatientIdentity({ ...idKey, dateOfBirth: dob });
          family = {
            patient: {
              name: match.preferredName,
              mrn: match.bhwPatientId,
              portalAuthorization: match.portalAuthorization,
            },
            // Children this parent may view, each checked by the registry
            // (under 13, verified parent contact and DOB, consent on file).
            proxyLinks: match.linkedRecords || [],
            dependents: [],
          };
        }
      } else {
        family = await loadFamily({ ...idKey, dob });
        if (!family) {
          family = DEMO_MODE
            ? demoFamily(idLabel)
            : { patient: { name: phone ? idLabel : email.split("@")[0], email, phone }, dependents: [] };
        }
      }
      const demo = DEMO_MODE || !!family.demo;
      const dependentIds = (family.dependents || []).map((d) => d.id).filter(Boolean);

      let token = null;
      if (process.env.SESSION_SECRET) {
        token = sign({
          kind: "patient",
          patientAuthVersion: 2,
          email,
          phone,
          patientId: family.patient.id || null,
          bhwPatientId: bhwPatientId(family.patient.mrn),
          ...(googlePortal ? {
            ...(family.patient.portalAuthorization || {}),
            patientName: family.patient.name,
            proxyLinks: family.proxyLinks || [],
          } : {}),
          dependentIds,
          demo,
          exp: Date.now() + TTL_MS,
        });
      }
      const patient = googlePortal
        ? { name: family.patient.name, linkedRecords: (family.proxyLinks || []).length }
        : family.patient;
      const dependents = googlePortal ? [] : family.dependents || [];
      return json(200, { ok: true, token, patient, dependents, demo });
    }

    // ---- medications for a patient (self or a linked dependent) -------------
    if (body.action === "meds") {
      const sess = body.token ? verify(body.token) : null;
      if (!sess || sess.kind !== "patient" || sess.patientAuthVersion !== 2 || !Number.isFinite(sess.exp) || sess.exp <= Date.now()) {
        return json(401, { error: "Please sign in again." });
      }
      // Preview credentials must never query a real medication collection.
      if (sess.demo) {
        if (DEMO_MODE && !body.patientId && !sess.patientId) return json(200, { ok: true, meds: demoMeds(), demo: true });
        return json(403, { error: "Preview access cannot read patient medications." });
      }
      const pid = body.patientId || (sess && sess.patientId) || null;
      if (!pid || typeof pid !== "string") return json(409, { error: "Your patient record is not linked. Please use your myBHW care space." });
      const dependentIds = Array.isArray(sess.dependentIds) ? sess.dependentIds : [];
      if (sess.patientId !== pid && !dependentIds.includes(pid)) {
        return json(403, { error: "Not authorized for that record." });
      }
      try {
        return json(200, { ok: true, meds: await loadMeds(pid) });
      } catch {
        return json(502, { error: "Your medications could not be loaded. Please try again." });
      }
    }

    return json(400, { error: "Unknown action" });
  } catch (err) {
    const status = [400, 401, 403, 429, 502, 503].includes(Number(err?.status)) ? Number(err.status) : 500;
    return json(status, { error: status === 500 ? "Patient sign-in is unavailable right now." : err.message });
  }
};
