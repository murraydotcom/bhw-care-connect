// The footer's patient and legal pages: every live link opens a real page,
// a page shows the draft banner until it is approved, and the wording keeps the facts patients rely on.
// No patient data here.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("every footer link to a legal page names a page that exists", async () => {
  const { LEGAL_PAGES, isLegalSlug } = await import("../app/src/data/legal.ts");
  const footer = await read("../app/src/components/SiteFooter.tsx");
  const used = [...footer.matchAll(/legalHref\('([a-z-]+)'/g)].map((m) => m[1]);
  assert.ok(used.length >= 7);
  for (const slug of used) assert.ok(isLegalSlug(slug), `${slug} has no page`);
  for (const [slug, page] of Object.entries(LEGAL_PAGES)) {
    assert.equal(page.slug, slug);
    assert.ok(page.sections.length > 0);
  }
  assert.ok(!isLegalSlug("toString"), "object prototype keys are not pages");
});

test("cookie preferences points at the cookies section of the privacy policy", async () => {
  const { LEGAL_PAGES, legalHref } = await import("../app/src/data/legal.ts");
  assert.equal(legalHref("privacy", "cookies"), "#/privacy?section=cookies");
  assert.ok(LEGAL_PAGES.privacy.sections.some((s) => s.id === "cookies"));
});

test("only a page still marked draft shows the draft banner", async () => {
  const { LEGAL_PAGES } = await import("../app/src/data/legal.ts");
  const page = await read("../app/src/pages/LegalPage.tsx");
  assert.match(page, /content\.status === 'draft'/);
  // Amaris reviewed the first six on December 2, 2026. The last three wait on her review.
  const drafts = ["terms", "accessibility", "affiliate-disclosure"];
  for (const p of Object.values(LEGAL_PAGES)) {
    if (drafts.includes(p.slug)) {
      assert.equal(p.status, "draft", p.slug);
      assert.match(p.effective, /not yet in effect/, p.slug);
    } else {
      assert.equal(p.status, "approved", p.slug);
      assert.doesNotMatch(p.effective, /Draft/, p.slug);
    }
  }
});

test("no footer legal link is left pointing nowhere", async () => {
  const footer = await read("../app/src/components/SiteFooter.tsx");
  const legal = footer.slice(footer.indexOf("LEGAL_LINKS"), footer.indexOf("interface SiteFooterProps"));
  assert.doesNotMatch(legal, /href: '#'/);
});

test("the resource library's disclosure links to the full affiliate page", async () => {
  const map = await read("../app/src/components/resources/BodyMap.tsx");
  assert.match(map, /legalHref\('affiliate-disclosure'\)/);
  const { LEGAL_PAGES } = await import("../app/src/data/legal.ts");
  assert.match(JSON.stringify(LEGAL_PAGES["affiliate-disclosure"]), /commission/);
});

test("the Good Faith Estimate keeps the federal thresholds and contacts", async () => {
  const { LEGAL_PAGES } = await import("../app/src/data/legal.ts");
  const text = JSON.stringify(LEGAL_PAGES["good-faith-estimate"]);
  for (const fact of ["$400", "120 calendar days", "1 business day", "www.cms.gov/nosurprises", "1-800-985-3059"]) {
    assert.ok(text.includes(fact), fact);
  }
});

test("the notice keeps its effective date, Part 2 section and CRISP opt-out", async () => {
  const { LEGAL_PAGES } = await import("../app/src/data/legal.ts");
  const npp = LEGAL_PAGES["notice-of-privacy-practices"];
  assert.equal(npp.effective, "Effective November 23, 2026");
  const text = JSON.stringify(npp);
  assert.match(text, /42 CFR Part 2/);
  assert.match(text, /1-877-952-7477/);
  assert.match(text, /1-877-696-6775/);
});

test("the nondiscrimination page names the civil rights coordinator", async () => {
  const { LEGAL_PAGES } = await import("../app/src/data/legal.ts");
  assert.match(JSON.stringify(LEGAL_PAGES.nondiscrimination), /Civil Rights Coordinator, Margaret Wilkins/);
});

test("the router recognizes the legal pages", async () => {
  const route = await read("../app/src/lib/useHashRoute.ts");
  assert.match(route, /if \(isLegalSlug\(slug\)\) return slug/);
});
