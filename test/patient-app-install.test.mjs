import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("myBHW manifest makes the portal installable within /patient/", () => {
  const manifest = JSON.parse(read("patient/manifest.webmanifest"));
  assert.equal(manifest.short_name, "myBHW");
  assert.equal(manifest.start_url, "/patient/");
  assert.equal(manifest.scope, "/patient/");
  assert.equal(manifest.display, "standalone");
  const sizes = manifest.icons.map((icon) => icon.sizes);
  assert.ok(sizes.includes("192x192") && sizes.includes("512x512"));
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  for (const icon of manifest.icons) {
    assert.ok(existsSync(new URL(`..${icon.src}`, import.meta.url)), `${icon.src} exists`);
  }
});

test("every portal page links the manifest, iPhone icon and install script", () => {
  for (const page of ["patient/index.html", "patient/program/index.html", "patient/system/index.html"]) {
    const html = read(page);
    assert.match(html, /<link rel="manifest" href="\/patient\/manifest\.webmanifest">/, page);
    assert.match(html, /<link rel="apple-touch-icon" href="\/patient\/assets\/apple-touch-icon\.png">/, page);
    assert.match(html, /<script type="module" src="\/patient\/app-install\.mjs"><\/script>/, page);
    assert.match(html, /id="install-tip"[^>]*hidden/, page);
  }
});

test("service worker never caches patient data or API traffic", () => {
  const sw = read("patient/sw.js");
  const precache = sw.match(/OFFLINE_ASSETS = \[([^\]]*)\]/)[1];
  assert.doesNotMatch(precache, /api|netlify|\.mjs|index\.html/);
  assert.match(sw, /request\.mode !== "navigate"\) return;/);
  assert.match(sw, /pathname\.startsWith\("\/patient\/"\)/);
  // Network responses are passed through, never written to the cache.
  assert.doesNotMatch(sw, /cache\.put\(/);
  assert.doesNotMatch(sw, /localStorage|indexedDB/);
});

test("service worker is served uncached so updates reach installed apps", () => {
  const toml = read("netlify.toml");
  assert.match(toml, /for = "\/patient\/sw\.js"[\s\S]*?Cache-Control = "no-cache"/);
  assert.match(toml, /for = "\/patient\/manifest\.webmanifest"[\s\S]*?application\/manifest\+json/);
});
