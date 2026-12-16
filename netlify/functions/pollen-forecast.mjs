// Pollen levels for the BHW office area (Baltimore), for the myBHW home page.
//
// Privacy boundary: this function never receives a patient session, patient
// identifier, or patient location. It asks Google's Pollen API about one fixed
// area (the neighborhood around the BHW office, rounded to two decimals), so
// nothing sent to Google can point to a patient.
//
// Cost boundary: the Google key lives only in the Netlify env var
// GOOGLE_POLLEN_API_KEY. Results are cached here and on Netlify's CDN for a few
// hours (Google's Pollen terms allow forecast values to be cached for 24 hours),
// and any request with a query string is refused before Google is called, so
// page visits cannot run up Google calls.

import { asLambdaHandler } from "./_shared/lambda-adapter.mjs";

export const SCHEMA_VERSION = "bhw.pollen-forecast.v1";
export const BHW_POLLEN_AREA = Object.freeze({
  label: "Baltimore, near the BHW office",
  latitude: 39.31,
  longitude: -76.62,
});
export const POLLEN_SOURCE = "Includes pollen data from Google";

const GOOGLE_POLLEN_URL = "https://pollen.googleapis.com/v1/forecast:lookup";
const FRESH_MS = 3 * 60 * 60 * 1000; // refresh from Google at most every 3 hours
const STALE_LIMIT_MS = 20 * 60 * 60 * 1000; // stay well inside Google's 24-hour cache limit
const FORECAST_DAYS = 3;
const TYPE_ORDER = ["TREE", "GRASS", "WEED"];

const baseHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

function reply(status, body, cacheHeaders = { "Cache-Control": "no-store" }) {
  return new Response(JSON.stringify(body), { status, headers: { ...baseHeaders, ...cacheHeaders } });
}

function netlifyEnvironment() {
  const value = (name) => globalThis.Netlify?.env?.get?.(name) || process.env[name];
  return { GOOGLE_POLLEN_API_KEY: value("GOOGLE_POLLEN_API_KEY") };
}

function isoDate(date) {
  const year = Number(date?.year);
  const month = Number(date?.month);
  const day = Number(date?.day);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function cleanText(value, max = 60) {
  return String(value || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}

function indexValue(info) {
  const value = Number(info?.indexInfo?.value);
  return Number.isInteger(value) && value >= 0 && value <= 5 ? value : null;
}

// Keep only what the card shows. Google's own advice text is left out so the
// patient-facing guidance stays in BHW's reviewed wording.
export function shapePollenForecast(google, fetchedAt) {
  const days = (Array.isArray(google?.dailyInfo) ? google.dailyInfo : []).slice(0, FORECAST_DAYS).map((day) => {
    const types = (Array.isArray(day?.pollenTypeInfo) ? day.pollenTypeInfo : [])
      .filter((item) => TYPE_ORDER.includes(item?.code))
      .map((item) => ({
        code: item.code,
        name: cleanText(item.displayName, 20) || item.code,
        inSeason: item.inSeason === true,
        value: indexValue(item),
        category: indexValue(item) === null ? "" : cleanText(item.indexInfo.category, 20),
      }))
      .sort((a, b) => TYPE_ORDER.indexOf(a.code) - TYPE_ORDER.indexOf(b.code));
    const plants = (Array.isArray(day?.plantInfo) ? day.plantInfo : [])
      .filter((item) => item?.inSeason === true && (indexValue(item) ?? 0) >= 1)
      .map((item) => ({ name: cleanText(item.displayName, 30), value: indexValue(item), category: cleanText(item.indexInfo.category, 20) }))
      .filter((item) => item.name)
      .sort((a, b) => b.value - a.value)
      .slice(0, 3);
    return { date: isoDate(day?.date), types, plants };
  }).filter((day) => day.date);
  return {
    schemaVersion: SCHEMA_VERSION,
    available: days.length > 0,
    area: BHW_POLLEN_AREA.label,
    fetchedAt: new Date(fetchedAt).toISOString(),
    days,
    source: POLLEN_SOURCE,
  };
}

export function createPollenHandler({ environment = netlifyEnvironment, fetchImpl = fetch, now = Date.now } = {}) {
  let cached = null; // { payload, fetchedAt }

  async function fetchFromGoogle(key) {
    const url = new URL(GOOGLE_POLLEN_URL);
    url.searchParams.set("location.latitude", String(BHW_POLLEN_AREA.latitude));
    url.searchParams.set("location.longitude", String(BHW_POLLEN_AREA.longitude));
    url.searchParams.set("days", String(FORECAST_DAYS));
    url.searchParams.set("languageCode", "en");
    url.searchParams.set("plantsDescription", "false");
    // The key travels in a header so it stays out of URLs and request logs.
    const response = await fetchImpl(url.toString(), {
      method: "GET",
      headers: { "X-Goog-Api-Key": key, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`pollen provider returned ${response.status}`);
    return response.json();
  }

  function success(payload, fetchedAt) {
    const ageSeconds = Math.max(0, Math.floor((now() - fetchedAt) / 1000));
    const cdnSeconds = Math.max(60, Math.floor(FRESH_MS / 1000) - ageSeconds);
    return reply(200, payload, {
      "Cache-Control": "public, max-age=900",
      "Netlify-CDN-Cache-Control": `public, durable, s-maxage=${cdnSeconds}, stale-while-revalidate=3600`,
    });
  }

  return async function handlePollen(request) {
    if (!["GET", "HEAD"].includes(request.method)) return reply(405, { error: "method not allowed" });
    if (new URL(request.url).search) return reply(400, { error: "this endpoint takes no query" });

    const key = String(environment().GOOGLE_POLLEN_API_KEY || "").trim();
    if (!key) {
      return reply(200, { schemaVersion: SCHEMA_VERSION, available: false, reason: "not-configured", area: BHW_POLLEN_AREA.label });
    }

    const current = now();
    if (cached && current - cached.fetchedAt < FRESH_MS) return success(cached.payload, cached.fetchedAt);

    try {
      const payload = shapePollenForecast(await fetchFromGoogle(key), current);
      cached = { payload, fetchedAt: current };
      return success(payload, current);
    } catch {
      if (cached && current - cached.fetchedAt < STALE_LIMIT_MS) return success(cached.payload, cached.fetchedAt);
      return reply(503, { schemaVersion: SCHEMA_VERSION, available: false, reason: "unavailable", area: BHW_POLLEN_AREA.label });
    }
  };
}

const pollenHandler = createPollenHandler();
export default pollenHandler;
export const handler = asLambdaHandler(pollenHandler);

export const config = { path: "/api/pollen" };
