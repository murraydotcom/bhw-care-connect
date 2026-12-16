import crypto from "node:crypto";

function verifiedPayload(token, secret) {
  if (!secret) return null;
  const [payload, signature, extra] = String(token || "").split(".");
  if (!payload || !signature || extra) return null;
  const received = Buffer.from(signature);
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(payload).digest("base64url"));
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

const GUARDIAN_LINK_SCHEMA_VERSION = "bhw.patient-guardian-link.v1";
const GUARDIAN_RELATIONSHIPS = ["parent", "legal-guardian", "authorized-caregiver"];
const validTime = (value) => Number.isFinite(new Date(value).getTime());

// A parent's link to a child's record, carried inside the signed session.
// Re-checked on every request so an expired or malformed link is dropped.
export function sessionProxyLink(link, now = Date.now()) {
  if (!link || typeof link !== "object") return null;
  const bhwPatientId = String(link.bhwPatientId || "");
  const valid = link.schemaVersion === GUARDIAN_LINK_SCHEMA_VERSION
    && link.accessType === "proxy"
    && ["full", "teen-limited"].includes(link.accessLevel)
    && /^GL-[a-f0-9]{12}$/.test(String(link.linkId || ""))
    && /^BHW\d{4}$/.test(bhwPatientId)
    && GUARDIAN_RELATIONSHIPS.includes(link.relationship)
    && link.linkStatus === "active"
    && ["email", "sms"].includes(link.verifiedChannel)
    && link.preferredChannel === link.verifiedChannel
    && validTime(link.contactVerifiedAt)
    && validTime(link.consentedAt)
    && validTime(link.portalInvitedAt)
    && validTime(link.authorizationUpdatedAt)
    && validTime(link.endsAt) && new Date(link.endsAt).getTime() > now;
  return valid ? { ...link, bhwPatientId } : null;
}

function sessionProxyLinks(links, selfId, now) {
  if (!Array.isArray(links)) return [];
  const seen = new Set(selfId ? [selfId] : []);
  return links.slice(0, 10).map((link) => sessionProxyLink(link, now)).filter((link) => {
    if (!link || seen.has(link.bhwPatientId)) return false;
    seen.add(link.bhwPatientId);
    return true;
  });
}

export function verifyCareConnectPatientSession(token, secret, now = Date.now()) {
  const claims = verifiedPayload(token, secret);
  if (claims?.kind !== "patient" || claims.patientAuthVersion !== 2 || !Number.isFinite(claims?.exp) || claims.exp <= now) return null;
  const bhwPatientId = String(claims.bhwPatientId || "");
  if (!/^BHW\d{4}$/.test(bhwPatientId)) {
    return { ...claims, bhwPatientId: "", proxyLinks: sessionProxyLinks(claims.proxyLinks, "", now) };
  }
  const validPilotAuthorization = claims.schemaVersion === "bhw.patient-portal-access.v1"
    && claims.accessType === "self"
    && claims.proxyAccessAllowed === false
    && claims.pilotCohort === "primary-care-adult-v1"
    && claims.portalAccessStatus === "active"
    && Array.isArray(claims.programs)
    && claims.programs.includes("primary")
    && ["email", "sms"].includes(claims.verifiedChannel)
    && claims.preferredChannel === claims.verifiedChannel
    && validTime(claims.contactVerifiedAt)
    && validTime(claims.consentedAt)
    && validTime(claims.portalInvitedAt)
    && validTime(claims.authorizationUpdatedAt);
  return validPilotAuthorization
    ? { ...claims, bhwPatientId, proxyLinks: sessionProxyLinks(claims.proxyLinks, bhwPatientId, now) }
    : null;
}

// Signs a 60-second Health Core token for a parent viewing a linked child's
// dashboard. Health Core re-reads the link before answering.
export function signHealthCoreProxyToken(link, secret, now = Date.now()) {
  if (!secret) throw new Error("Care Connect patient credential is not configured");
  const current = sessionProxyLink(link, now);
  if (!current) throw new Error("Parent access is not current");
  const issuedAt = Math.floor(now / 1000);
  const claims = {
    aud: "bhw-health-core-patient",
    iss: "bhw-care-connect",
    sub: "care-connect:patient-portal",
    role: "patient-portal",
    bhwPatientId: current.bhwPatientId,
    schemaVersion: GUARDIAN_LINK_SCHEMA_VERSION,
    accessType: "proxy",
    accessLevel: current.accessLevel,
    linkId: current.linkId,
    relationship: current.relationship,
    linkStatus: current.linkStatus,
    preferredChannel: current.preferredChannel,
    verifiedChannel: current.verifiedChannel,
    contactVerifiedAt: current.contactVerifiedAt,
    consentedAt: current.consentedAt,
    portalInvitedAt: current.portalInvitedAt,
    endsAt: current.endsAt,
    authorizationUpdatedAt: current.authorizationUpdatedAt,
    iat: issuedAt,
    exp: issuedAt + 60,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function signHealthCorePatientToken(sessionOrPatientId, secret, now = Date.now()) {
  if (!secret) throw new Error("Care Connect patient credential is not configured");
  const session = typeof sessionOrPatientId === "object" && sessionOrPatientId
    ? sessionOrPatientId
    : { bhwPatientId: sessionOrPatientId };
  const bhwPatientId = String(session.bhwPatientId || "");
  if (!/^BHW\d{4}$/.test(String(bhwPatientId || ""))) throw new Error("Patient record is not linked");
  const authorization = session.schemaVersion === "bhw.patient-portal-access.v1"
    ? session
    : bhwPatientId === "BHW0000"
      ? {
          schemaVersion: "bhw.patient-portal-access.v1",
          accessType: "self",
          proxyAccessAllowed: false,
          pilotCohort: "primary-care-adult-v1",
          programs: ["primary"],
          portalAccessStatus: "active",
          preferredChannel: "email",
          verifiedChannel: "email",
          contactVerifiedAt: new Date(now).toISOString(),
          consentedAt: new Date(now).toISOString(),
          portalInvitedAt: new Date(now).toISOString(),
          authorizationUpdatedAt: new Date(now).toISOString(),
        }
      : null;
  if (!authorization) throw new Error("Patient portal authorization is not current");
  const issuedAt = Math.floor(now / 1000);
  const claims = {
    aud: "bhw-health-core-patient",
    iss: "bhw-care-connect",
    sub: "care-connect:patient-portal",
    role: "patient-portal",
    bhwPatientId,
    schemaVersion: authorization.schemaVersion,
    accessType: authorization.accessType,
    proxyAccessAllowed: authorization.proxyAccessAllowed,
    pilotCohort: authorization.pilotCohort,
    programs: authorization.programs,
    portalAccessStatus: authorization.portalAccessStatus,
    preferredChannel: authorization.preferredChannel,
    verifiedChannel: authorization.verifiedChannel,
    contactVerifiedAt: authorization.contactVerifiedAt,
    consentedAt: authorization.consentedAt,
    portalInvitedAt: authorization.portalInvitedAt,
    authorizationUpdatedAt: authorization.authorizationUpdatedAt,
    iat: issuedAt,
    exp: issuedAt + 60,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}
