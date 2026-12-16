import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  BHW_POLLEN_AREA,
  createPollenHandler,
  shapePollenForecast,
} from "../netlify/functions/pollen-forecast.mjs";
import { PREVIEW_POLLEN, highestLevel, levelWord, loadPollen, pollenGuidance } from "../patient/pollen-card.mjs";

const google = {
  regionCode: "us",
  dailyInfo: [
    {
      date: { year: 2027, month: 4, day: 14 },
      pollenTypeInfo: [
        { code: "WEED", displayName: "Weed", inSeason: false },
        { code: "GRASS", displayName: "Grass", inSeason: true, indexInfo: { code: "UPI", value: 2, category: "Low" }, healthRecommendations: ["Google advice text"] },
        { code: "TREE", displayName: "Tree", inSeason: true, indexInfo: { code: "UPI", value: 4, category: "High" } },
      ],
      plantInfo: [
        { code: "OAK", displayName: "Oak", inSeason: true, indexInfo: { value: 4, category: "High" } },
        { code: "PINE", displayName: "Pine", inSeason: false, indexInfo: { value: 1, category: "Very Low" } },
        { code: "BIRCH", displayName: "Birch", inSeason: true, indexInfo: { value: 3, category: "Moderate" } },
        { code: "RAGWEED", displayName: "Ragweed", inSeason: false },
      ],
    },
    { date: { year: 2027, month: 4, day: 15 }, pollenTypeInfo: [{ code: "TREE", displayName: "Tree", inSeason: true, indexInfo: { value: 5, category: "Very High" } }] },
  ],
};

function okResponse(body) {
  return { ok: true, status: 200, async json() { return body; } };
}

test("shapes Google's forecast into the small card shape and drops Google's advice text", () => {
  const shaped = shapePollenForecast(google, Date.parse("2027-04-14T12:00:00Z"));
  assert.equal(shaped.available, true);
  assert.equal(shaped.area, BHW_POLLEN_AREA.label);
  assert.deepEqual(shaped.days[0].types.map((t) => [t.code, t.value]), [["TREE", 4], ["GRASS", 2], ["WEED", null]]);
  assert.deepEqual(shaped.days[0].plants.map((p) => p.name), ["Oak", "Birch"]);
  assert.equal(shaped.days[1].date, "2027-04-15");
  assert.ok(!JSON.stringify(shaped).includes("Google advice text"));
  assert.equal(shaped.source, "Includes pollen data from Google");
});

test("asks Google about the fixed office area only, with the key in a header, and caches", async () => {
  const calls = [];
  let clock = Date.parse("2027-04-14T12:00:00Z");
  const handle = createPollenHandler({
    environment: () => ({ GOOGLE_POLLEN_API_KEY: "test-key" }),
    fetchImpl: async (url, options) => { calls.push({ url, options }); return okResponse(google); },
    now: () => clock,
  });
  const first = await handle(new Request("https://mybhw.com/api/pollen", { headers: { Authorization: "Bearer patient-session" } }));
  assert.equal(first.status, 200);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0].url);
  assert.equal(url.origin + url.pathname, "https://pollen.googleapis.com/v1/forecast:lookup");
  assert.equal(url.searchParams.get("location.latitude"), "39.31");
  assert.equal(url.searchParams.get("location.longitude"), "-76.62");
  assert.equal(url.searchParams.get("key"), null, "key stays out of the URL");
  assert.equal(calls[0].options.headers["X-Goog-Api-Key"], "test-key");
  assert.ok(!JSON.stringify(calls[0].options.headers).includes("patient-session"), "no patient session goes to Google");
  assert.match(first.headers.get("Netlify-CDN-Cache-Control"), /s-maxage=\d+/);

  clock += 60 * 60 * 1000;
  await handle(new Request("https://mybhw.com/api/pollen"));
  assert.equal(calls.length, 1, "served from cache within 3 hours");

  clock += 3 * 60 * 60 * 1000;
  await handle(new Request("https://mybhw.com/api/pollen"));
  assert.equal(calls.length, 2, "refreshes after 3 hours");
});

test("refuses query strings and other methods before calling Google", async () => {
  let called = 0;
  const handle = createPollenHandler({
    environment: () => ({ GOOGLE_POLLEN_API_KEY: "test-key" }),
    fetchImpl: async () => { called += 1; return okResponse(google); },
  });
  assert.equal((await handle(new Request("https://mybhw.com/api/pollen?lat=1&lng=2"))).status, 400);
  assert.equal((await handle(new Request("https://mybhw.com/api/pollen", { method: "POST", body: "{}" }))).status, 405);
  assert.equal(called, 0);
});

test("reports not connected when the key is missing, and serves a recent copy if Google fails", async () => {
  const noKey = createPollenHandler({ environment: () => ({}), fetchImpl: async () => { throw new Error("should not call"); } });
  const body = await (await noKey(new Request("https://mybhw.com/api/pollen"))).json();
  assert.deepEqual([body.available, body.reason], [false, "not-configured"]);

  let fail = false;
  let clock = 0;
  const handle = createPollenHandler({
    environment: () => ({ GOOGLE_POLLEN_API_KEY: "k" }),
    fetchImpl: async () => { if (fail) throw new Error("down"); return okResponse(google); },
    now: () => clock,
  });
  await handle(new Request("https://mybhw.com/api/pollen"));
  fail = true;
  clock = 4 * 60 * 60 * 1000;
  assert.equal((await handle(new Request("https://mybhw.com/api/pollen"))).status, 200);
  clock = 21 * 60 * 60 * 1000;
  assert.equal((await handle(new Request("https://mybhw.com/api/pollen"))).status, 503, "no copy older than Google's 24-hour cache limit");
});

test("patient guidance uses measured wording and points back to the care team", () => {
  const texts = [null, 0, 1, 2, 3, 4, 5].map(pollenGuidance);
  for (const text of texts) {
    assert.doesNotMatch(text, /\b(never|always|all|every)\b/i);
  }
  assert.match(pollenGuidance(4), /443\.762\.5343/);
  assert.equal(levelWord(null), "Out of season");
  assert.equal(highestLevel(PREVIEW_POLLEN.days[0]), 4);
});

test("card sends nothing about the patient and uses sample data only in preview", async () => {
  let request;
  const payload = await loadPollen({ fetchImpl: async (url, options) => { request = { url, options }; return okResponse({ available: true, days: [] }); } });
  assert.equal(request.url, "/api/pollen");
  assert.ok(!JSON.stringify(request.options).match(/authorization|session/i));
  assert.equal(payload.available, true);
  assert.equal((await loadPollen({ preview: true })).sample, true);
});

test("pollen card is on the myBHW home page and the endpoint is routed", async () => {
  const html = await readFile(new URL("../patient/index.html", import.meta.url), "utf8");
  assert.match(html, /id="pollen-today"/);
  const toml = await readFile(new URL("../netlify.toml", import.meta.url), "utf8");
  assert.match(toml, /from = "\/api\/pollen"\s+to = "\/\.netlify\/functions\/pollen-forecast"/);
});
