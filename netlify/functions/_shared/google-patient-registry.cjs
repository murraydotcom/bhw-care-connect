function serviceError(status, message) {
  return Object.assign(new Error(message), { status });
}

function operationsBase(value) {
  try {
    const url = new URL(String(value || ""));
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return "";
    return url.href.replace(/\/$/, "");
  } catch {
    return "";
  }
}

async function resolveGooglePatientIdentity(input, {
  environment = process.env,
  fetchImpl = fetch,
} = {}) {
  const base = operationsBase(environment.OPERATIONS_CLOUD_API_URL);
  const secret = String(environment.CARE_CONNECT_PATIENT_IDENTITY_SECRET || "");
  if (!base || !secret) {
    throw serviceError(503, "Patient sign-in is not connected to the BHW patient registry yet.");
  }
  const response = await fetchImpl(`${base}/v1/patient-identity/resolve`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      "X-BHW-Client-Id": String(environment.CARE_CONNECT_CLIENT_ID || "care-connect"),
    },
    body: JSON.stringify({
      ...(input.email ? { verifiedEmail: String(input.email).trim().toLowerCase() } : {}),
      ...(input.phone ? { verifiedPhone: String(input.phone).trim() } : {}),
      dateOfBirth: String(input.dateOfBirth || ""),
    }),
    signal: AbortSignal.timeout(8000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 403) {
      throw serviceError(403, "We could not securely match this sign-in to one BHW patient record. Please call the office for help.");
    }
    if (response.status === 429) {
      throw serviceError(429, "Sign-in matching is temporarily locked. Please try again later or call the office.");
    }
    if (response.status === 503) {
      throw serviceError(503, "Patient portal access is not available right now. Please call the office for help.");
    }
    throw serviceError(502, "The BHW patient registry could not be reached. Please try again.");
  }
  const now = Date.now();
  const bhwPatientId = String(body.patient?.bhwPatientId || "").toUpperCase();
  const linkedRecords = validGuardianLinkedRecords(body.patient?.linkedRecords, now);
  if (!bhwPatientId && !linkedRecords.length) {
    throw serviceError(502, "The BHW patient registry returned an invalid match.");
  }
  if (bhwPatientId && !/^BHW\d{4}$/.test(bhwPatientId)) {
    throw serviceError(502, "The BHW patient registry returned an invalid match.");
  }
  let portalAuthorization = null;
  if (bhwPatientId) {
    portalAuthorization = body.patient?.portalAuthorization;
    if (!validSelfAuthorization(portalAuthorization, now)) {
      throw serviceError(502, "The BHW patient registry did not return a current patient portal authorization.");
    }
  }
  return {
    bhwPatientId,
    preferredName: String(body.patient?.preferredName || (bhwPatientId ? "Patient" : "Parent")).trim().slice(0, 100) || "Patient",
    portalAuthorization,
    linkedRecords: linkedRecords.filter((record) => record.bhwPatientId !== bhwPatientId),
  };
}

function pastTime(value, now) {
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) && parsed <= now;
}

function validSelfAuthorization(authorization, now) {
  return Boolean(authorization
    && authorization.schemaVersion === "bhw.patient-portal-access.v1"
    && authorization.accessType === "self"
    && authorization.proxyAccessAllowed === false
    && authorization.pilotCohort === "primary-care-adult-v1"
    && authorization.portalAccessStatus === "active"
    && Array.isArray(authorization.programs)
    && authorization.programs.includes("primary")
    && ["email", "sms"].includes(authorization.preferredChannel)
    && authorization.verifiedChannel === authorization.preferredChannel
    && pastTime(authorization.contactVerifiedAt, now)
    && pastTime(authorization.consentedAt, now)
    && pastTime(authorization.portalInvitedAt, now)
    && pastTime(authorization.authorizationUpdatedAt, now));
}

const GUARDIAN_LINK_SCHEMA_VERSION = "bhw.patient-guardian-link.v1";
const GUARDIAN_RELATIONSHIPS = ["parent", "legal-guardian", "authorized-caregiver"];

// A parent's access to a linked child's record. Every field must be present and
// current, or the record is dropped (never trusted partially).
// "full" is for a child under 13; "teen-limited" leaves a teen's confidential
// care out. Health Core decides the view from the child's age either way.
const GUARDIAN_ACCESS_LEVELS = ["full", "teen-limited"];

function validGuardianLink(record, now) {
  if (!record || typeof record !== "object") return null;
  const bhwPatientId = String(record.bhwPatientId || "").toUpperCase();
  const endsAt = new Date(record.endsAt).getTime();
  const valid = record.schemaVersion === GUARDIAN_LINK_SCHEMA_VERSION
    && record.accessType === "proxy"
    && GUARDIAN_ACCESS_LEVELS.includes(record.accessLevel)
    && /^GL-[a-f0-9]{12}$/.test(String(record.linkId || ""))
    && /^BHW\d{4}$/.test(bhwPatientId)
    && GUARDIAN_RELATIONSHIPS.includes(record.relationship)
    && record.linkStatus === "active"
    && ["email", "sms"].includes(record.preferredChannel)
    && record.verifiedChannel === record.preferredChannel
    && pastTime(record.contactVerifiedAt, now)
    && pastTime(record.consentedAt, now)
    && pastTime(record.portalInvitedAt, now)
    && pastTime(record.authorizationUpdatedAt, now)
    && Number.isFinite(endsAt) && endsAt > now;
  if (!valid) return null;
  return {
    schemaVersion: GUARDIAN_LINK_SCHEMA_VERSION,
    accessType: "proxy",
    accessLevel: record.accessLevel,
    linkId: record.linkId,
    bhwPatientId,
    preferredName: String(record.preferredName || "Child").trim().slice(0, 100) || "Child",
    relationship: record.relationship,
    linkStatus: "active",
    preferredChannel: record.preferredChannel,
    verifiedChannel: record.verifiedChannel,
    contactVerifiedAt: record.contactVerifiedAt,
    consentedAt: record.consentedAt,
    portalInvitedAt: record.portalInvitedAt,
    endsAt: record.endsAt,
    authorizationUpdatedAt: record.authorizationUpdatedAt,
  };
}

function validGuardianLinkedRecords(records, now) {
  if (!Array.isArray(records)) return [];
  const seen = new Set();
  const valid = [];
  for (const record of records.slice(0, 10)) {
    const link = validGuardianLink(record, now);
    if (!link || seen.has(link.bhwPatientId)) continue;
    seen.add(link.bhwPatientId);
    valid.push(link);
  }
  return valid;
}

module.exports = { operationsBase, resolveGooglePatientIdentity, validGuardianLink, validSelfAuthorization };
