import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Functions here also export a Lambda-style `handler`, so Netlify serves them
// only at /.netlify/functions/NAME and their `config.path` isn't used. Each
// /api/patient-portal/* address the patient page calls needs its own redirect.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("every patient-portal address the patient page calls is routed in netlify.toml", () => {
  const app = read("patient/app.mjs");
  const toml = read("netlify.toml");
  const used = [...new Set([...app.matchAll(/["'`](\/api\/patient-portal\/[a-z-]+)/g)].map((m) => m[1]))];
  assert.ok(used.includes("/api/patient-portal/invite"));
  for (const path of used) {
    assert.match(toml, new RegExp(`from = "${path.replace(/[/-]/g, "\\$&")}"\\s*\\n\\s*to = "/\\.netlify/functions/[a-z-]+"`), `${path} has no redirect`);
  }
});

test("the invite address goes to the patient-invite function", () => {
  assert.match(read("netlify.toml"), /from = "\/api\/patient-portal\/invite"\s*\n\s*to = "\/\.netlify\/functions\/patient-invite"/);
});
