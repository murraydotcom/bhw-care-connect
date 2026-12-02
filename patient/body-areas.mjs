// Fixed list of body areas a provider can pick for a Health Blueprint dot.
//
// The provider picks a named area at Blueprint sign-off (Cell Up / Health Core).
// The signed, released Blueprint carries only the area id. myBHW looks the id up
// here and places the dot on whichever body picture is showing, so providers
// never type coordinates and a picture can be redrawn without re-signing plans.
//
// Picture coordinates are percentages of the picture itself (0,0 = top-left of
// the image file, 100,100 = bottom-right), measured on the files in
// patient/assets. Left and right are as the viewer sees the picture, so the
// patient's left side is on the viewer's right.

const area = (id, label) => Object.freeze({ id, label });

export const BODY_AREAS = Object.freeze({
  cardiovascular: Object.freeze([
    area("heart", "Heart"),
    area("aorta-chest", "Main artery in the chest"),
    area("carotid-neck", "Neck arteries"),
    area("brain-circulation", "Blood flow to the brain"),
    area("abdominal-aorta", "Main artery in the belly"),
    area("legs-circulation", "Leg circulation"),
  ]),
  respiratory: Object.freeze([
    area("upper-airway", "Nose and throat"),
    area("trachea", "Windpipe"),
    area("right-lung", "Right lung"),
    area("left-lung", "Left lung"),
    area("diaphragm", "Breathing muscle (diaphragm)"),
  ]),
  digestive: Object.freeze([
    area("liver", "Liver"),
    area("stomach", "Stomach"),
    area("pancreas-digestive", "Pancreas"),
    area("small-intestine", "Small intestine"),
    area("colon", "Large intestine"),
  ]),
  neurological: Object.freeze([
    area("brain", "Brain"),
    area("brainstem", "Brainstem"),
    area("spinal-cord", "Spinal cord"),
    area("peripheral-nerves-arms", "Nerves in the arms and hands"),
    area("peripheral-nerves-legs", "Nerves in the legs and feet"),
  ]),
  endocrine: Object.freeze([
    area("pituitary", "Pituitary gland"),
    area("thyroid", "Thyroid"),
    area("adrenals", "Adrenal glands"),
    area("pancreas-endocrine", "Pancreas (blood sugar)"),
    area("reproductive-glands", "Reproductive glands"),
  ]),
  "immune-lymphatic": Object.freeze([
    area("neck-lymph-nodes", "Neck lymph nodes"),
    area("thymus", "Thymus"),
    area("spleen", "Spleen"),
    area("armpit-lymph-nodes", "Underarm lymph nodes"),
    area("groin-lymph-nodes", "Groin lymph nodes"),
    area("bone-marrow", "Bone marrow"),
  ]),
  musculoskeletal: Object.freeze([
    area("spine", "Spine"),
    area("shoulders", "Shoulders"),
    area("hips", "Hips"),
    area("knees", "Knees"),
    area("hands-wrists", "Hands and wrists"),
    area("feet-ankles", "Feet and ankles"),
  ]),
});

const point = (x, y) => Object.freeze({ x, y });

// Where each area sits on each body picture, in percent of the picture.
export const AREA_PICTURE_POSITIONS = Object.freeze({
  "system-cardiovascular-cutout-v1.png": Object.freeze({
    heart: point(51, 26),
    "aorta-chest": point(50, 17),
    "carotid-neck": point(47, 13),
    "brain-circulation": point(50, 4),
    "abdominal-aorta": point(50, 38),
    "legs-circulation": point(38, 70),
  }),
  "system-respiratory-v1.png": Object.freeze({
    "upper-airway": point(50, 9),
    trachea: point(50, 17),
    "right-lung": point(43, 29),
    "left-lung": point(57, 29),
    diaphragm: point(50, 38),
  }),
  "system-digestive-v1.png": Object.freeze({
    liver: point(44, 33),
    stomach: point(54, 33),
    "pancreas-digestive": point(51, 39),
    "small-intestine": point(49, 47),
    colon: point(57, 45),
  }),
  "system-neurological-v1.png": Object.freeze({
    brain: point(50, 3),
    brainstem: point(50, 9),
    "spinal-cord": point(50, 30),
    "peripheral-nerves-arms": point(34, 43),
    "peripheral-nerves-legs": point(44, 72),
  }),
  "system-endocrine-v1.png": Object.freeze({
    pituitary: point(50, 6),
    thyroid: point(50, 17),
    adrenals: point(46, 37),
    "pancreas-endocrine": point(51, 41),
    "reproductive-glands": point(50, 53),
  }),
  "system-immune-lymphatic-v1.png": Object.freeze({
    "neck-lymph-nodes": point(46, 13),
    thymus: point(51, 24),
    spleen: point(56, 35),
    "armpit-lymph-nodes": point(41, 21),
    "groin-lymph-nodes": point(45, 51),
    "bone-marrow": point(43, 60),
  }),
  "system-musculoskeletal-v1.png": Object.freeze({
    spine: point(49, 37),
    shoulders: point(40, 20),
    hips: point(45, 49),
    knees: point(44, 70),
    "hands-wrists": point(32, 52),
    "feet-ankles": point(43, 95),
  }),
  "system-musculoskeletal-posterior-v1.png": Object.freeze({
    spine: point(49, 30),
    shoulders: point(41, 22),
    hips: point(44, 48),
    knees: point(42, 70),
    "hands-wrists": point(30, 51),
    "feet-ankles": point(42, 93),
  }),
});

export function bodyAreasFor(systemId) {
  return BODY_AREAS[systemId] || [];
}

export function bodyAreaFor(systemId, areaId) {
  return bodyAreasFor(systemId).find((entry) => entry.id === areaId) || null;
}

export function findBodyArea(areaId) {
  for (const [systemId, areas] of Object.entries(BODY_AREAS)) {
    const match = areas.find((entry) => entry.id === areaId);
    if (match) return { systemId, ...match };
  }
  return null;
}

function assetFileName(asset) {
  return String(asset || "").split(/[?#]/)[0].split("/").pop();
}

// Where a named area sits on the picture that is showing, or null when that
// picture has no position for it (the dot is then listed but not drawn).
export function areaPicturePosition(asset, areaId) {
  const positions = AREA_PICTURE_POSITIONS[assetFileName(asset)];
  const position = positions?.[areaId];
  return position ? { x: position.x, y: position.y } : null;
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
    x: Math.min(100, Math.max(0, ((x - layer.left) / layer.width) * 100)),
    y: Math.min(100, Math.max(0, ((y - layer.top) / layer.height) * 100)),
  };
}

const text = (value, max = 160) => (typeof value === "string" ? value.trim().slice(0, max) : typeof value === "number" && Number.isFinite(value) ? String(value) : "");

// Keeps only the lab fields myBHW shows, as plain text.
export function patientWatchedLabs(labs) {
  if (!Array.isArray(labs)) return [];
  return labs
    .map((lab) => ({
      name: text(lab?.name, 80),
      value: text(lab?.value, 24),
      unit: text(lab?.unit, 16),
      collectedOn: /^\d{4}-\d{2}-\d{2}$/.test(String(lab?.collectedOn || "")) ? lab.collectedOn : "",
      goal: text(lab?.goal, 80),
    }))
    .filter((lab) => lab.name)
    .slice(0, 8);
}
