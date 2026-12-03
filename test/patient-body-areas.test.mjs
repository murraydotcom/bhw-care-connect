import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  AREA_PICTURE_POSITIONS,
  BODY_AREAS,
  areaPicturePosition,
  bodyMapDots,
  findBodyArea,
  patientWatchedLabs,
  picturePointToLayer,
} from "../patient/body-areas.mjs";
import { CORE_SYSTEM_IDS, SYSTEMS } from "../patient/page-registry.mjs";

// The area list agreed with Health Core / Cell Up for healthBlueprint.bodyMap.
const SHARED_AREA_IDS = [
  "brain", "eyes", "ears", "mouth", "throat", "thyroid", "lungs", "heart", "breasts", "stomach", "liver",
  "gallbladder", "pancreas", "gut", "kidneys", "adrenals", "bladder", "reproductive", "skin", "blood-vessels",
  "blood", "bones", "spine", "shoulders", "hips", "knees", "hands", "feet", "muscles", "nerves",
  "immune-system", "whole-body",
];

test("the area list matches the one Health Core signs", () => {
  assert.deepEqual(BODY_AREAS.map((entry) => entry.id), SHARED_AREA_IDS);
  for (const entry of BODY_AREAS) assert.ok(entry.systemIds.length >= 1 && entry.label.length > 2, entry.id);
});

test("every area but whole-body has a spot on at least one body picture its systems use", () => {
  const pictureFor = Object.fromEntries(SYSTEMS.map((system) => [system.id, system.asset]));
  for (const entry of BODY_AREAS.filter((item) => item.id !== "whole-body")) {
    const drawn = entry.systemIds.some((systemId) => areaPicturePosition(pictureFor[systemId], entry.id));
    assert.ok(drawn, `${entry.id} has no spot on any picture for ${entry.systemIds.join(", ")}`);
  }
  for (const [picture, spots] of Object.entries(AREA_PICTURE_POSITIONS)) {
    assert.ok(existsSync(new URL(`../patient/assets/${picture}`, import.meta.url)), `${picture} is missing`);
    for (const [areaId, spot] of Object.entries(spots)) {
      assert.ok(findBodyArea(areaId), `${picture} names unknown area ${areaId}`);
      assert.ok(spot.x > 0 && spot.x < 100 && spot.y > 0 && spot.y < 100, `${areaId} is off ${picture}`);
    }
  }
});

test("the patient's left side mirrors a paired area; unpaired areas never mirror", () => {
  assert.deepEqual(areaPicturePosition("system-musculoskeletal-v1.png", "knees", "right"), { x: 44, y: 70 });
  assert.deepEqual(areaPicturePosition("system-musculoskeletal-v1.png", "knees", "left"), { x: 56, y: 70 });
  assert.deepEqual(areaPicturePosition("./assets/system-cardiovascular-cutout-v1.png?v=2", "heart", "left"), { x: 51, y: 26 });
  // Back view: the patient's right knee is on the viewer's right.
  assert.ok(areaPicturePosition("system-musculoskeletal-posterior-v1.png", "knees", "right").x > 50);
  assert.equal(areaPicturePosition("program-charmed-brain-profile.png", "brain"), null);
});

test("a spot on the picture maps onto the dot layer for a letterboxed picture", () => {
  const picture = { naturalWidth: 100, naturalHeight: 200, box: { left: 0, top: 0, width: 400, height: 400 } };
  const layer = { left: 0, top: 0, width: 400, height: 400 };
  assert.deepEqual(picturePointToLayer({ x: 50, y: 50 }, picture, layer), { x: 50, y: 50 });
  assert.deepEqual(picturePointToLayer({ x: 0, y: 0 }, picture, layer), { x: 25, y: 0 });
  assert.deepEqual(picturePointToLayer({ x: 100, y: 25 }, picture, layer), { x: 75, y: 25 });
  assert.deepEqual(picturePointToLayer({ x: 50, y: 50 }, picture, { left: 100, top: 100, width: 200, height: 200 }), { x: 50, y: 50 });
  assert.equal(picturePointToLayer({ x: 50, y: 50 }, { naturalWidth: 0, naturalHeight: 0, box: picture.box }, layer), null);
});

test("watched labs keep only plain display fields from the Health Core shape", () => {
  const labs = patientWatchedLabs([
    { testName: "Free T3", value: 2.6, valueText: "", unit: "pg/mL", collectedAt: "2026-11-20T09:00:00Z", status: "needs-support", target: "3.2 to 4.2 pg/mL", findingId: "secret" },
    { testName: "Ferritin", value: null, valueText: "<5", unit: "ng/mL", collectedAt: "Nov 20" },
    { testName: "" },
    "not a lab",
  ]);
  assert.deepEqual(labs, [
    { name: "Free T3", value: "2.6", unit: "pg/mL", collectedOn: "2026-11-20", goal: "3.2 to 4.2 pg/mL" },
    { name: "Ferritin", value: "<5", unit: "ng/mL", collectedOn: "", goal: "" },
  ]);
  assert.deepEqual(patientWatchedLabs(null), []);
});

test("signed body-map areas become dots; unknown areas, duplicates and extras are dropped", () => {
  const areas = [
    { areaId: "thyroid", side: "both", label: "Thyroid", goal: "Reach your target range", labs: [{ testName: "TSH", value: 3.1, unit: "mIU/L" }] },
    { areaId: "knees", side: "left", goal: "Walk without pain", labs: [] },
    { areaId: "thyroid", side: "both" },
    { areaId: "made-up-area" },
    { areaId: "heart", side: "left" },
    ...Array.from({ length: 12 }, () => ({ areaId: "skin" })),
  ];
  const dots = bodyMapDots({ healthBlueprint: { bodyMap: { version: 1, areas } } });
  assert.deepEqual(dots.map((dot) => dot.id), ["body-map-thyroid-both", "body-map-knees-left", "body-map-heart-both", "body-map-skin-both"]);
  assert.equal(dots[0].primarySystemId, "endocrine");
  assert.equal(dots[0].watchedLabs[0].name, "TSH");
  assert.equal(dots[1].label, "Knees, left side");
  assert.equal(dots[1].bodySide, "left");
  assert.deepEqual(bodyMapDots(null), []);
  assert.deepEqual(bodyMapDots({ healthBlueprint: {} }), []);
  const whole = bodyMapDots({ healthBlueprint: { bodyMap: { areas: [{ areaId: "whole-body" }] } } })[0];
  assert.deepEqual([whole.primarySystemId, ...whole.relatedSystemIds], [...CORE_SYSTEM_IDS]);
});

test("the test patient's Blueprint carries a body map with known areas", () => {
  const source = readFileSync(new URL("../patient/portal-data.mjs", import.meta.url), "utf8");
  assert.match(source, /bodyMap: \{/);
  const ids = [...source.matchAll(/areaId: "([a-z-]+)"/g)].map((match) => match[1]);
  assert.ok(ids.length >= 2);
  for (const id of ids) assert.ok(findBodyArea(id), id);
});

test("the portal draws dots only from a released Blueprint and shows labs and goal", () => {
  const app = readFileSync(new URL("../patient/app.mjs", import.meta.url), "utf8");
  assert.match(app, /bodyMapDots\(releasedHealthBlueprint\(currentDashboard\?\.healthBlueprint\)\)/);
  assert.match(app, /if \(item\.bodyAreaId\)/);
  assert.match(app, /Labs your provider is watching/);
  assert.match(app, /"Your goal"/);
  assert.match(app, /placeAreaMarkers\(\)/);
  const css = readFileSync(new URL("../patient/styles.css", import.meta.url), "utf8");
  assert.match(css, /\.atlas-callout\[hidden\] \{ display: none; \}/);
});
