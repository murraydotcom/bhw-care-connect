import {
  signHealthCorePatientToken,
  signHealthCoreProxyToken,
  verifyCareConnectPatientSession,
} from "./_shared/patient-session.mjs";
import { asLambdaHandler } from "./_shared/lambda-adapter.mjs";

const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, private",
  "X-Content-Type-Options": "nosniff",
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers });

function netlifyEnvironment() {
  const value = (name) => globalThis.Netlify?.env?.get?.(name) || process.env[name];
  return {
    SESSION_SECRET: value("SESSION_SECRET"),
    HEALTH_CORE_API_URL: value("HEALTH_CORE_API_URL"),
    CARE_CONNECT_PATIENT_TOKEN_SECRET: value("CARE_CONNECT_PATIENT_TOKEN_SECRET"),
  };
}

function healthCoreBaseUrl(value) {
  try {
    const url = new URL(value);
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    if (url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) return null;
    return url.href.replace(/\/$/, "");
  } catch {
    return null;
  }
}

export function createPatientPortalHandler({
  environment = netlifyEnvironment,
  fetchImpl = fetch,
  now = Date.now,
} = {}) {
  return async function patientPortal(request) {
    if (request.method !== "GET") return json(405, { ok: false, error: "GET only" });
    const env = typeof environment === "function" ? environment() : environment;
    const baseUrl = healthCoreBaseUrl(env.HEALTH_CORE_API_URL);
    if (!env.SESSION_SECRET || !env.CARE_CONNECT_PATIENT_TOKEN_SECRET || !baseUrl) {
      return json(503, { ok: false, error: "The patient dashboard is not available right now." });
    }

    const sessionToken = String(request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const session = verifyCareConnectPatientSession(sessionToken, env.SESSION_SECRET, now());
    if (!session) return json(401, { ok: false, error: "Please sign in again." });
    // Whose record: the patient's own, or a child linked to this parent.
    // The browser only ever sees opaque keys, never BHW record IDs.
    const choices = [
      ...(session.bhwPatientId ? [{
        record: { key: "self", name: String(session.patientName || "You").slice(0, 100), accessType: "self" },
        bhwPatientId: session.bhwPatientId,
      }] : []),
      ...(session.proxyLinks || []).map((link) => ({
        record: {
          key: link.linkId,
          name: String(link.preferredName || "Child").slice(0, 100),
          accessType: "proxy",
          relationship: link.relationship,
        },
        bhwPatientId: link.bhwPatientId,
        link,
      })),
    ];
    if (!choices.length) {
      return json(409, { ok: false, error: "We verified you, but your dashboard is not linked yet. Please call the office for help." });
    }
    const requested = String(new URL(request.url).searchParams.get("record") || "").trim();
    if (requested && requested !== "self" && !/^GL-[a-f0-9]{12}$/.test(requested)) {
      return json(400, { ok: false, error: "Choose a record from your list." });
    }
    const chosen = requested ? choices.find((choice) => choice.record.key === requested) : choices[0];
    if (!chosen) return json(403, { ok: false, error: "Not authorized for that record." });
    const viewing = chosen.record;
    const records = choices.map((choice) => choice.record);

    let upstreamToken;
    try {
      upstreamToken = viewing.accessType === "self"
        ? signHealthCorePatientToken(session, env.CARE_CONNECT_PATIENT_TOKEN_SECRET, now())
        : signHealthCoreProxyToken(
            chosen.link,
            env.CARE_CONNECT_PATIENT_TOKEN_SECRET,
            now(),
          );
    } catch {
      return json(403, { ok: false, error: "Please sign in again." });
    }
    try {
      const response = await fetchImpl(
        `${baseUrl}/v1/patient-portal/${encodeURIComponent(chosen.bhwPatientId)}/dashboard`,
        {
          method: "GET",
          redirect: 'error',
          cache: 'no-store',
          headers: { Authorization: `Bearer ${upstreamToken}`, Accept: "application/json" },
          signal: AbortSignal.timeout(8000),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.ok !== true || !body?.dashboard) {
        if (response.status === 404) return json(404, { ok: false, error: "Your dashboard is not ready yet." });
        return json(502, { ok: false, error: "The patient dashboard could not be loaded." });
      }
      // Health Core marks a teen's limited view; the portal tells the parent.
      const shownAs = viewing.accessType === "proxy" && body.dashboard.viewScope === "teen-limited"
        ? { ...viewing, scope: "teen-limited" } : viewing;
      return json(200, { ok: true, dashboard: body.dashboard, viewing: shownAs, records });
    } catch {
      return json(502, { ok: false, error: "The patient dashboard could not be loaded." });
    }
  };
}

const patientPortalHandler = createPatientPortalHandler();
export default patientPortalHandler;
export const handler = asLambdaHandler(patientPortalHandler);

export const config = { path: "/api/patient-portal/dashboard" };
