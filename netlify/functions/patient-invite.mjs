// /api/patient-portal/invite — opens a care-team invite link after sign-in.
//
// A CrewHQ nutrition invite email links to mybhw.com/patient?invite=TOKEN. The
// browser keeps the token through sign-in, then asks this function whether the
// link is still good for the signed-in patient. This function never trusts the
// link alone: the patient has to be signed in, and the invite's BHW Patient ID
// has to match the signed-in patient's own ID. Any other answer comes back as
// "not usable" with the same message, so a link can't be used to learn whose it
// is or whether it exists.
//
// Environment (Netlify → Site settings → Environment):
//   SESSION_SECRET                 already used by patient sign-in
//   NUTRITION_INVITE_CHECK_SECRET  shared with CrewHQ; the same value is set there
//   NUTRITION_INVITE_CHECK_URL     optional; defaults to the CrewHQ function
import { verifyCareConnectPatientSession } from "./_shared/patient-session.mjs";
import { asLambdaHandler } from "./_shared/lambda-adapter.mjs";

export const DEFAULT_CHECK_URL = "https://crewhq.bhwmedical.org/.netlify/functions/nutrition-invite";
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,64}$/;
const NOT_USABLE = "This link has expired or doesn't match this account. Your care space is open, and you can call the office at 443.762.5343 for a new link.";
const DESTINATIONS = { "nutrition-questionnaire": "nutrition-intelligence" };

const responseHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, private",
  "X-Content-Type-Options": "nosniff",
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: responseHeaders });

function environmentFromNetlify() {
  const value = (name) => globalThis.Netlify?.env?.get?.(name) || process.env[name];
  return {
    SESSION_SECRET: value("SESSION_SECRET"),
    NUTRITION_INVITE_CHECK_SECRET: value("NUTRITION_INVITE_CHECK_SECRET"),
    NUTRITION_INVITE_CHECK_URL: value("NUTRITION_INVITE_CHECK_URL"),
  };
}

function checkUrl(value) {
  try {
    const url = new URL(value || DEFAULT_CHECK_URL);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function destinationFor(kind) {
  const family = String(kind || "").replace(/-v[\d.]+$/, "");
  return DESTINATIONS[family] || null;
}

export function createPatientInviteHandler({
  environment = environmentFromNetlify,
  fetchImpl = fetch,
  now = Date.now,
} = {}) {
  return async function patientInvite(request) {
    if (request.method !== "POST") return json(405, { ok: false, error: "POST only" });
    const env = typeof environment === "function" ? environment() : environment;
    const upstream = checkUrl(env.NUTRITION_INVITE_CHECK_URL);
    if (!env.SESSION_SECRET || !env.NUTRITION_INVITE_CHECK_SECRET || !upstream) {
      return json(503, { ok: false, error: "Care team links aren't switched on yet. Your care space is open as usual." });
    }

    const sessionToken = String(request.headers.get("authorization") || "").slice(0, 5000).replace(/^Bearer\s+/i, "");
    const session = verifyCareConnectPatientSession(sessionToken, env.SESSION_SECRET, now());
    if (!session) return json(401, { ok: false, error: "Please sign in again." });
    if (!session.bhwPatientId) return json(409, { ok: false, error: "Your patient profile is not linked yet." });

    let body;
    try { body = JSON.parse((await request.text()).slice(0, 2000) || "{}"); } catch { body = {}; }
    const token = String(body.invite || "").trim();
    if (!TOKEN_PATTERN.test(token)) return json(200, { ok: true, usable: false, message: NOT_USABLE });

    let result;
    try {
      const response = await fetchImpl(upstream, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-bhw-invite-check": env.NUTRITION_INVITE_CHECK_SECRET },
        body: JSON.stringify({ action: "check", token }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new Error(`check returned ${response.status}`);
      result = await response.json();
    } catch {
      return json(502, { ok: false, error: "We couldn't check your link right now. Your care space is open, and you can try the link again in a few minutes." });
    }

    const destination = destinationFor(result?.kind);
    const matches = result?.usable === true
      && String(result.patientId || "").toUpperCase() === session.bhwPatientId
      && Date.parse(result.expiresAt) > now()
      && destination;
    if (!matches) return json(200, { ok: true, usable: false, message: NOT_USABLE });
    return json(200, { ok: true, usable: true, destination, expiresAt: result.expiresAt });
  };
}

const patientInviteHandler = createPatientInviteHandler();
export default patientInviteHandler;
export const handler = asLambdaHandler(patientInviteHandler);
export const config = { path: "/api/patient-portal/invite" };
