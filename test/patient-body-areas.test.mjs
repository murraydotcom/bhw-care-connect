import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  AREA_PICTURE_POSITIONS,
  BODY_AREAS,
  areaPicturePosition,
  bodyAreaFor,
  findBodyArea,
  patientWatchedLabs,
  picturePointToLayer,
} from "../patient/body-areas.mjs";
import { CORE_SYSTEM_IDS, SYSTEMS } from "../patient/page-registry.mjs";

test("every core body system has a fixed list of named areas with unique ids", () => {
  const seen = new Set();
  for (const systemId of CORE_SYSTEM_IDS) {
    const areas = BODY_AREAS[systemId];
    assert.ok(Array.isArray(areas) && areas.length >= 4, `${systemId} needs named areas`);
    for (const area of areas) {
      assert.match(area.id, /^[a-z][a-z-]+$/);
      assert.ok(area.label.length > 2);
      assert.ok(!seen.has(area.id), `${area.id} is used by more than one system`);
      seen.add(area.id);
    }
  }
});

test("every area has a spot on its system's default body picture, inside the picture", () => {
  for (const system of SYSTEMS.filter((entry) => CORE_SYSTEM_IDS.includes(entry.id))) {
    assert.ok(existsSync(new URL(`../patient/assets/${system.asset}`, import.meta.url)), `${system.asset} is missing`);
    for (const area of BODY_AREAS[system.id]) {
      const spot = areaPicturePosition(system.asset, area.id);
      assert.ok(spot, `${area.id} has no spot on ${system.asset}`);
      assert.ok(spot.x > 0 && spot.x < 100 && spot.y > 0 && spot.y < 100, `${area.id} is off the picture`);
    }
  }
  for (const [picture, spots] of Object.entries(AREA_PICTURE_POSITIONS)) {
    assert.ok(existsSync(new URL(`../patient/assets/${picture}`, import.meta.url)), `${picture} is missing`);
    for (const areaId of Object.keys(spots)) assert.ok(findBodyArea(areaId), `${picture} names unknown area ${areaId}`);
  }
});

test("an area only belongs to its own system, and pictures without a spot draw no dot", () => {
  assert.equal(bodyAreaFor("endocrine", "pancreas-endocrine")?.label, "Pancreas (blood sugar)");
  assert.equal(bodyAreaFor("cardiovascular", "pancreas-endocrine"), null);
  assert.equal(findBodyArea("heart")?.systemId, "cardiovascular");
  assert.deepEqual(areaPicturePosition("./assets/system-cardiovascular-cutout-v1.png?v=2", "heart"), { x: 51, y: 26 });
  assert.equal(areaPicturePosition("program-charmed-brain-profile.png", "brain"), null);
});

test("a spot on the picture maps onto the dot layer for a letterboxed picture", () => {
  // A tall 100x200 picture drawn into a 400x400 box is 200x400, centred: drawn from x=100 to x=300.
  const picture = { naturalWidth: 100, naturalHeight: 200, box: { left: 0, top: 0, width: 400, height: 400 } };
  const layer = { left: 0, top: 0, width: 400, height: 400 };
  assert.deepEqual(picturePointToLayer({ x: 50, y: 50 }, picture, layer), { x: 50, y: 50 });
  assert.deepEqual(picturePointToLayer({ x: 0, y: 0 }, picture, layer), { x: 25, y: 0 });
  assert.deepEqual(picturePointToLayer({ x: 100, y: 25 }, picture, layer), { x: 75, y: 25 });
  // A dot layer inset from the picture's box.
  const inset = { left: 100, top: 100, width: 200, height: 200 };
  assert.deepEqual(picturePointToLayer({ x: 50, y: 50 }, picture, inset), { x: 50, y: 50 });
  assert.equal(picturePointToLayer({ x: 50, y: 50 }, { naturalWidth: 0, naturalHeight: 0, box: picture.box }, layer), null);
});

test("watched labs keep only plain display fields", () => {
  const labs = patientWatchedLabs([
    { name: "Hemoglobin A1c", value: 6.1, unit: "%", collectedOn: "2026-11-20", goal: "Under 5.7%", diagnosisCode: "R73.03", resultId: "secret" },
    { name: "", value: "1" },
    { name: "Bad date", value: "2", collectedOn: "Nov 20" },
    "not a lab",
  ]);
  assert.deepEqual(labs, [
    { name: "Hemoglobin A1c", value: "6.1", unit: "%", collectedOn: "2026-11-20", goal: "Under 5.7%" },
    { name: "Bad date", value: "2", unit: "", collectedOn: "", goal: "" },
  ]);
  assert.deepEqual(patientWatchedLabs(null), []);
});

test("the test patient's provider-picked dots name real areas in their own system", () => {
  const source = readFileSync(new URL("../patient/portal-data.mjs", import.meta.url), "utf8");
  const dots = [...source.matchAll(/primarySystemId: "([a-z-]+)",\s+bodyAreaId: "([a-z-]+)"/g)];
  assert.ok(dots.length >= 2, "the test patient should show provider-picked dots");
  for (const [, systemId, areaId] of dots) assert.ok(bodyAreaFor(systemId, areaId), `${areaId} is not an area of ${systemId}`);
  assert.match(source, /watchedLabs: \[/);
});

test("the portal places area dots from the picture, shows labs and goal, and hides unplaced dots", () => {
  const app = readFileSync(new URL("../patient/app.mjs", import.meta.url), "utf8");
  assert.match(app, /from "\.\/body-areas\.mjs/);
  assert.match(app, /if \(item\.bodyAreaId\)/);
  assert.match(app, /Labs your provider is watching/);
  assert.match(app, /"Your goal"/);
  assert.match(app, /placeAreaMarkers\(\)/);
  const css = readFileSync(new URL("../patient/styles.css", import.meta.url), "utf8");
  assert.match(css, /\.atlas-callout\[hidden\] \{ display: none; \}/);
});
