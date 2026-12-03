// Every browser module in the patient portal must parse. One syntax error stops
// the whole portal script, so the sign-in form falls back to a plain page reload.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../patient/", import.meta.url));

for (const file of readdirSync(dir).filter((f) => f.endsWith(".mjs"))) {
  test(`patient/${file} parses`, () => {
    assert.doesNotThrow(() => execFileSync(process.execPath, ["--check", dir + file], { stdio: "pipe" }));
  });
}

test("test patient dashboard still carries the provider-picked body map", async () => {
  globalThis.location ??= new URL("http://localhost/patient/?preview=1");
  globalThis.sessionStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.localStorage ??= globalThis.sessionStorage;
  const { previewDashboard } = await import("../patient/portal-data.mjs");
  const areas = previewDashboard().healthBlueprint.healthBlueprint.bodyMap.areas;
  assert.deepEqual(areas.map((a) => a.areaId), ["pancreas", "heart", "knees"]);
});
