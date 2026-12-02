// Body areas a provider can pick for the Health Blueprint body map.
//
// The provider picks named areas at Blueprint sign-off in Cell Up. Health Core
// sends only signed, released areas, inside the released Blueprint at
// healthBlueprint.bodyMap (schema bhw.patient-health-blueprint.v1). The area id
// list is shared with Health Core; myBHW owns where each area sits on each body
// picture, so providers never type coordinates and a picture can be redrawn
// without re-signing a plan.
//
// Picture spots are percentages of the picture itself (0,0 = top-left of the
// image file). For paired areas every stored spot is the patient's RIGHT side:
// the viewer's left on a front view, the viewer's right on the back view. The
// patient's left side is drawn by mirroring the spot.

import { CORE_SYSTEM_IDS } from "./page-registry.mjs";

const area = (id, label, systemIds, { paired = false } = {}) => Object.freeze({ id, label, systemIds: Object.freeze(systemIds), paired });

// systemIds[0] is the system the area is listed under first; the area is also
// listed under the other systems named. whole-body is listed everywhere.
export const BODY_AREAS = Object.freeze([
  area("brain", "Brain", ["neurological"]),
  area("eyes", "Eyes", ["neurological"], { paired: true }),
  area("ears", "Ears", ["neurological"], { paired: true }),
  area("mouth", "Mouth", ["digestive"]),
  area("throat", "Throat", ["respiratory", "digestive"]),
  area("thyroid", "Thyroid", ["endocrine"]),
  area("lungs", "Lungs", ["respiratory"], { paired: true }),
  area("heart", "Heart", ["cardiovascular"]),
  area("breasts", "Breasts", ["endocrine", "immune-lymphatic"], { paired: true }),
  area("stomach", "Stomach", ["digestive"]),
  area("liver", "Liver", ["digestive"]),
  area("gallbladder", "Gallbladder", ["digestive"]),
  area("pancreas", "Pancreas", ["endocrine", "digestive"]),
  area("gut", "Gut", ["digestive"]),
  area("kidneys", "Kidneys", ["renal-urinary", "cardiovascular"], { paired: true }),
  area("adrenals", "Adrenal glands", ["endocrine"], { paired: true }),
  area("bladder", "Bladder", ["renal-urinary", "cardiovascular"]),
  area("reproductive", "Reproductive organs", ["endocrine"]),
  area("skin", "Skin", ["immune-lymphatic"]),
  area("blood-vessels", "Blood vessels", ["cardiovascular"]),
  area("blood", "Blood", ["cardiovascular", "immune-lymphatic"]),
  area("bones", "Bones", ["musculoskeletal"]),
  area("spine", "Spine", ["musculoskeletal", "neurological"]),
  area("shoulders", "Shoulders", ["musculoskeletal"], { paired: true }),
  area("hips", "Hips", ["musculoskeletal"], { paired: true }),
  area("knees", "Knees", ["musculoskeletal"], { paired: true }),
  area("hands", "Hands", ["musculoskeletal"], { paired: true }),
  area("feet", "Feet", ["musculoskeletal"], { paired: true }),
  area("muscles", "Muscles", ["musculoskeletal"]),
  area("nerves", "Nerves", ["neurological"]),
  area("immune-system", "Immune system", ["immune-lymphatic"]),
  area("whole-body", "Whole body", [...CORE_SYSTEM_IDS]),
]);

const point = (x, y) => Object.freeze({ x, y });

// Where each area sits on each body picture, in percent of the picture.
// An area missing from a picture is listed under that system but not drawn.
export const AREA_PICTURE_POSITIONS = Object.freeze({
  "system-cardiovascular-cutout-v1.png": Object.freeze({
    heart: point(51, 26),
    "blood-vessels": point(50, 38),
    blood: point(62, 36),
    kidneys: point(44, 36),
    bladder: point(50, 47),
  }),
  "system-respiratory-v1.png": Object.freeze({
    throat: point(50, 12),
    lungs: point(43, 29),
  }),
  "system-digestive-v1.png": Object.freeze({
    mouth: point(50, 11),
    throat: point(50, 15),
    stomach: point(54, 33),
    liver: point(44, 33),
    gallbladder: point(46, 37),
    pancreas: point(51, 39),
    gut: point(49, 47),
  }),
  "system-neurological-v1.png": Object.freeze({
    brain: point(50, 3),
    eyes: point(48, 7),
    ears: point(46.5, 8),
    spine: point(50, 30),
    nerves: point(34, 43),
  }),
  "system-endocrine-v1.png": Object.freeze({
    thyroid: point(50, 17),
    breasts: point(43, 25),
    adrenals: point(46, 37),
    pancreas: point(51, 41),
    reproductive: point(50, 53),
  }),
  "system-immune-lymphatic-v1.png": Object.freeze({
    "immune-system": point(51, 24),
    breasts: point(43, 25),
    blood: point(43, 60),
    skin: point(35, 40),
  }),
  "system-musculoskeletal-v1.png": Object.freeze({
    spine: point(49, 37),
    shoulders: point(40, 20),
    hips: point(45, 49),
    knees: point(44, 70),
    hands: point(32, 52),
    feet: point(43, 95),
    bones: point(44, 60),
    muscles: point(56, 60),
  }),
  // Back view: the patient's right side is on the viewer's right.
  "system-musculoskeletal-posterior-v1.png": Object.freeze({
    spine: point(49, 30),
    shoulders: point(59, 22),
    hips: point(56, 48),
    knees: point(58, 70),
    hands: point(70, 51),
    feet: point(58, 93),
    bones: point(42, 60),
    muscles: point(56, 60),
  }),
});

export function findBodyArea(areaId) {
  return BODY_AREAS.find((entry) => entry.id === areaId) || null;
}

function assetFileName(asset) {
  return String(asset || "").split(/[?#]/)[0].split("/").pop();
}

// Where a named area sits on the picture that is showing, or null when that
// picture has no spot for it. side is "left", "right" or "both" (the patient's
// side); a single dot is drawn for "both".
export function areaPicturePosition(asset, areaId, side = "both") {
  const positions = AREA_PICTURE_POSITIONS[assetFileName(asset)];
  const position = positions?.[areaId];
  if (!position) return null;
  const mirror = Boolean(findBodyArea(areaId)?.paired) && side === "left";
  return { x: mirror ? 100 - position.x : position.x, y: position.y };
}

// Converts a point given in percent of the picture into percent of the dot
// layer, for a picture drawn with object-fit: contain. All boxes are plain
// { left, top, width, height } in the same pixel space.
export function picturePointToLayer(position, picture, layer) {
  const { naturalWidth, naturalHeight, box } = picture;
  if (!position || !naturalWidth || !naturalHeight || !box?.width || !box?.height || !layer?.width || !layer?.height) return null;
  const scale = Math.min(box.width / naturalWidth, box.height / naturalHeight);
  const drawnWidth = naturalWidth * scale;
  const drawnHeight = naturalHeight * scale;
  const drawnLeft = box.left + (box.width - drawnWidth) / 2;
  const drawnTop = box.top + (box.height - drawnHeight) / 2;
  const x = drawnLeft + (position.x / 100) * drawnWidth;
  const y = drawnTop + (position.y / 100) * drawnHeight;
  return {
    x: ((x - layer.left) / layer.width) * 100,
    y: ((y - layer.top) / layer.height) * 100,
  };
}

const text = (value, max = 160) => (typeof value === "string" ? value.trim().slice(0, max) : typeof value === "number" && Number.isFinite(value) ? String(value) : "");

const isoDay = (value) => {
  const day = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "";
};

// Keeps only the lab fields myBHW shows, as plain text. Accepts the Health
// Core body-map lab shape (testName, valueText, collectedAt, target).
export function patientWatchedLabs(labs) {
  if (!Array.isArray(labs)) return [];
  return labs
    .map((lab) => ({
      name: text(lab?.testName ?? lab?.name, 80),
      value: text(lab?.valueText, 24) || text(lab?.value, 24),
      unit: text(lab?.unit, 16),
      collectedOn: isoDay(lab?.collectedAt ?? lab?.collectedOn),
      goal: text(lab?.target ?? lab?.goal, 80),
    }))
    .filter((lab) => lab.name)
    .slice(0, 8);
}

const SIDES = new Set(["left", "right", "both"]);

// Turns the signed body map in a released Blueprint into body-map dots.
// Pass a Blueprint that has already passed the release check.
export function bodyMapDots(releasedBlueprint) {
  const areas = releasedBlueprint?.healthBlueprint?.bodyMap?.areas;
  if (!Array.isArray(areas)) return [];
  const seen = new Set();
  return areas.slice(0, 12).flatMap((entry) => {
    const known = findBodyArea(entry?.areaId);
    if (!known) return [];
    const side = known.paired && SIDES.has(entry.side) ? entry.side : "both";
    const id = `body-map-${known.id}-${side}`;
    if (seen.has(id)) return [];
    seen.add(id);
    return [{
      id,
      reviewStatus: "approved",
      visibleToPatient: true,
      kind: "lab",
      status: "shared",
      label: text(entry.label, 80) || (side === "both" ? known.label : `${known.label}, ${side} side`),
      primarySystemId: known.systemIds[0],
      relatedSystemIds: known.systemIds.slice(1),
      bodyAreaId: known.id,
      bodySide: side,
      watchedLabs: patientWatchedLabs(entry.labs),
      goal: text(entry.goal, 240),
    }];
  });
}
