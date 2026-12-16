// "Pollen today" card on the myBHW home page.
// Reads /api/pollen, which reports one fixed area around the BHW office. The
// browser sends nothing about the patient: no session token, no location.

export const POLLEN_ENDPOINT = "/api/pollen";
export const POLLEN_SOURCE = "Includes pollen data from Google";

const LEVEL_WORDS = ["None", "Very low", "Low", "Moderate", "High", "Very high"];

// Made-up spring levels so the card can be reviewed on a draft preview.
export const PREVIEW_POLLEN = Object.freeze({
  schemaVersion: "bhw.pollen-forecast.v1",
  available: true,
  sample: true,
  area: "Baltimore, near the BHW office",
  fetchedAt: "2027-04-14T12:00:00.000Z",
  source: POLLEN_SOURCE,
  days: [
    { date: "2027-04-14", types: [
      { code: "TREE", name: "Tree", inSeason: true, value: 4, category: "High" },
      { code: "GRASS", name: "Grass", inSeason: true, value: 2, category: "Low" },
      { code: "WEED", name: "Weed", inSeason: false, value: null, category: "" },
    ], plants: [
      { name: "Oak", value: 4, category: "High" },
      { name: "Birch", value: 3, category: "Moderate" },
      { name: "Maple", value: 2, category: "Low" },
    ] },
    { date: "2027-04-15", types: [
      { code: "TREE", name: "Tree", inSeason: true, value: 5, category: "Very High" },
      { code: "GRASS", name: "Grass", inSeason: true, value: 2, category: "Low" },
      { code: "WEED", name: "Weed", inSeason: false, value: null, category: "" },
    ], plants: [] },
    { date: "2027-04-16", types: [
      { code: "TREE", name: "Tree", inSeason: true, value: 3, category: "Moderate" },
      { code: "GRASS", name: "Grass", inSeason: true, value: 1, category: "Very Low" },
      { code: "WEED", name: "Weed", inSeason: false, value: null, category: "" },
    ], plants: [] },
  ],
});

export function levelWord(value) {
  return Number.isInteger(value) && value >= 0 && value <= 5 ? LEVEL_WORDS[value] : "Out of season";
}

export function highestLevel(day) {
  const values = (day?.types || []).map((type) => type.value).filter((value) => Number.isInteger(value));
  return values.length ? Math.max(...values) : null;
}

// BHW wording for the patient. Measured language only; the patient's own
// allergy plan from the care team comes first.
export function pollenGuidance(level) {
  if (level === null || level <= 1) {
    return "Pollen is low or out of season around Baltimore right now. People who are very sensitive may still notice mild symptoms.";
  }
  if (level === 2) {
    return "Pollen is low today. If you are very sensitive to pollen, you may notice mild symptoms outdoors.";
  }
  if (level === 3) {
    return "Pollen is moderate today. If allergies bother you, it may help to keep windows closed, rinse off and change clothes after time outside, and follow the allergy plan from your BHW care team.";
  }
  return "Pollen is high today. If allergies bother you, consider shorter stretches outdoors, especially on dry, windy days, keeping windows closed, and following the allergy plan from your BHW care team. If your symptoms are getting worse, send us a message or call 443.762.5343.";
}

function dayLabel(isoDate, index) {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  const date = new Date(`${isoDate}T12:00:00`);
  return Number.isNaN(date.getTime()) ? isoDate : date.toLocaleDateString([], { weekday: "long" });
}

export async function loadPollen({ preview = false, fetchImpl = globalThis.fetch } = {}) {
  if (preview) return PREVIEW_POLLEN;
  try {
    const response = await fetchImpl(POLLEN_ENDPOINT, { headers: { Accept: "application/json" } });
    const body = await response.json().catch(() => null);
    if (body && typeof body === "object") return body;
  } catch {
    // fall through to the unavailable state below
  }
  return { available: false, reason: "unavailable" };
}

function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function levelMeter(value) {
  const meter = el("span", "pollen-meter");
  meter.setAttribute("aria-hidden", "true");
  for (let step = 1; step <= 5; step += 1) {
    const pip = el("span", "pollen-pip");
    if (Number.isInteger(value) && step <= value) pip.dataset.on = String(value);
    meter.append(pip);
  }
  return meter;
}

export function renderPollenCard(root, payload) {
  if (!root) return;
  const body = root.querySelector("[data-pollen-body]");
  const status = root.querySelector("[data-pollen-status]");
  if (!body || !status) return;
  body.replaceChildren();
  root.dataset.state = payload?.available ? "ready" : (payload?.reason || "unavailable");

  if (!payload?.available || !Array.isArray(payload.days) || !payload.days.length) {
    status.textContent = payload?.reason === "not-configured"
      ? "Pollen levels are not connected yet. Check back soon."
      : "Pollen levels are not available right now. Please check again later.";
    return;
  }

  const today = payload.days[0];
  const level = highestLevel(today);
  status.textContent = payload.sample ? "Sample levels for this preview only. Not today's real forecast." : "";

  const headline = el("p", "pollen-headline");
  headline.dataset.level = String(level ?? 0);
  headline.append(el("strong", "", level === null ? "Out of season" : levelWord(level)), el("span", "", " overall today"));
  body.append(headline);

  const list = el("ul", "pollen-types");
  for (const type of today.types || []) {
    const item = el("li", "pollen-type");
    item.append(el("span", "pollen-type-name", type.name), levelMeter(type.value), el("span", "pollen-type-level", levelWord(type.value)));
    item.setAttribute("aria-label", `${type.name} pollen: ${levelWord(type.value)}`);
    list.append(item);
  }
  body.append(list);

  if (today.plants?.length) {
    body.append(el("p", "pollen-plants", `Highest today: ${today.plants.map((plant) => `${plant.name} (${levelWord(plant.value).toLowerCase()})`).join(", ")}.`));
  }

  body.append(el("p", "pollen-guidance", pollenGuidance(level)));

  if (payload.days.length > 1) {
    const outlook = el("ol", "pollen-outlook");
    outlook.setAttribute("aria-label", "Pollen outlook");
    payload.days.forEach((day, index) => {
      const item = el("li");
      item.append(el("span", "", dayLabel(day.date, index)), el("strong", "", levelWord(highestLevel(day))));
      outlook.append(item);
    });
    body.append(outlook);
  }

  const fine = el("p", "fine pollen-area", `Levels are for ${payload.area || "the Baltimore area"}, not your exact location, and can change during the day. If you have trouble breathing, call 911.`);
  body.append(fine);

  const attribution = el("p", "pollen-attribution");
  attribution.append(el("span", "", `Source: ${payload.source || POLLEN_SOURCE}`), el("span", "google-maps-text", "Google Maps"));
  body.append(attribution);
}

export async function mountPollenCard(root, { preview = false, fetchImpl } = {}) {
  if (!root) return null;
  const payload = await loadPollen({ preview, fetchImpl });
  renderPollenCard(root, payload);
  return payload;
}
