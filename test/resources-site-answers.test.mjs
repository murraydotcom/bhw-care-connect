// Amaris's Dec 3 answers for the public site: the sample picks stay hidden, brands are
// listed by name with no links, handouts show only when a file exists, and the
// "Not accepted" insurance line is gone. No patient data here.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("the sample Ask NP Am picks and codes are off", async () => {
  const { config } = await import("../app/src/config.ts");
  assert.equal(config.showRecommendations, false);
  assert.equal(config.showAffiliateCodes, false);
  const page = await read("../app/src/pages/ResourcesPage.tsx");
  assert.match(page, /config\.showRecommendations && \(/);
});

test("partner brands are listed by name only, with no links", async () => {
  const { PARTNER_BRANDS } = await import("../app/src/data/resources.ts");
  assert.deepEqual([...PARTNER_BRANDS].sort(), ["Nordic Naturals", "Pure Encapsulations", "Thorne"]);
  for (const brand of PARTNER_BRANDS) assert.equal(typeof brand, "string");
  const page = await read("../app/src/pages/ResourcesPage.tsx");
  const section = page.slice(page.indexOf('id="brands-title"'), page.indexOf("</section>", page.indexOf('id="brands-title"')));
  assert.ok(section.length > 0);
  assert.doesNotMatch(section, /href=/);
});

test("handouts show only when a file exists", async () => {
  const page = await read("../app/src/pages/ResourcesPage.tsx");
  assert.match(page, /HANDOUTS\.filter\(\(handout\) => handout\.href\)/);
  assert.match(page, /handouts\.length > 0 && \(/);
});

test("the promo makes no counts or discount-code claims", async () => {
  const promo = await read("../app/src/components/ResourcesPromo.tsx");
  assert.doesNotMatch(promo, /picks'|files'|discount codes/);
});

test("the New Patients page no longer lists plans we don't accept", async () => {
  const data = await import("../app/src/data/newPatient.ts");
  assert.equal("PLANS_NOT_ACCEPTED" in data, false);
  const page = await read("../app/src/pages/NewPatientsPage.tsx");
  assert.doesNotMatch(page, /Not accepted/);
});

test("the affiliate disclosure says plainly that BHW earns from partner links", async () => {
  const { LEGAL_PAGES } = await import("../app/src/data/legal.ts");
  const text = JSON.stringify(LEGAL_PAGES["affiliate-disclosure"]);
  assert.match(text, /BHW earns a commission/);
  assert.doesNotMatch(text, /may earn/);
});

test("the New Patients page links the printable new patient packet", async () => {
  const { existsSync, statSync } = await import("node:fs");
  const { FORMS, NEW_PATIENT_PACKET_HREF } = await import("../app/src/data/newPatient.ts");
  assert.equal(FORMS[0].href, NEW_PATIENT_PACKET_HREF);
  const file = new URL(`../app/public${NEW_PATIENT_PACKET_HREF}`, import.meta.url);
  assert.ok(existsSync(file), "packet PDF is in app/public");
  assert.ok(statSync(file).size > 100_000);
  const page = await read("../app/src/pages/NewPatientsPage.tsx");
  assert.doesNotMatch(page, /Downloadable forms are on the way/);
});

test("Meet the care team shows as coming soon, not a dead link", async () => {
  const footer = await read("../app/src/components/SiteFooter.tsx");
  assert.match(footer, /\{ label: 'Meet the care team' \}/);
  assert.doesNotMatch(footer, /href: '#'/);
  assert.match(footer, /Coming soon/);
});
