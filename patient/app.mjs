import { mountPatientMessages } from './messages.mjs?v=messaging-2';
import { returnedLabPanels, renderVisitSummaries } from './visit-handoffs.mjs?v=handoffs-1';
import { renderBlueprintTasks } from './blueprint-tasks.mjs';
import { areaPicturePosition, bodyMapDots, findBodyArea, patientWatchedLabs, picturePointToLayer } from "./body-areas.mjs?v=provider-dots-2";
import { getProgramSystemContext, resolveProgramId, visiblePrograms, visibleSystems } from "./page-registry.mjs?v=interactive-atlas-1";
import { SESSION_KEY, formatStatus, isLocalPreview, loadPortalDashboard, node, patientHref, portalRecords, switchPortalRecord, viewingLinkedChild } from "./portal-data.mjs?v=parent-switch-2";
import {
  collectNutritionQuestionnaire,
  handleNutritionQuestionnaireAction,
  mergeNutritionQuestionnaireModules,
  populateNutritionQuestionnaire,
  renderNutritionQuestionnaire,
  updateNutritionQuestionnaireVisibility,
} from "./nutrition-questionnaire-v14.mjs?v=care-connect-2";
import { NUTRITION_PREVIEW_CONTRACT } from "./nutrition-preview-contract.mjs?v=care-connect-2";
import {
  blueprintLabPanels,
  blueprintPlanView,
  releasedHealthBlueprint,
} from "./health-blueprint-contract.mjs?v=care-connect-1";
import { CHECKIN_PROGRAM_IDS, createVitalsSubmitHandler } from "./vitals-form.mjs?v=checkin-bridge-2";

const auth = { mode: "email", sent: false, methodId: null };
const PREVIEW_STATE_KEY = "bhw_patient_blueprint_preview_state_v2";
const NUTRITION_PREVIEW_STATE_KEY = "bhw_patient_nutrition_preview_state_v1";
// A care-team link (mybhw.com/patient?invite=…) waits here through sign-in. It opens
// nothing by itself: the server checks it against the signed-in patient first.
const PENDING_INVITE_KEY = "bhw_patient_pending_invite_v1";
const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,64}$/;
const PROGRAM_MARKS = {
  "primary-care": "/hm-assets/bhw-emblem.png",
  "mind-mood": "/assets/mind-mood-logo.png",
  "charmed-minds": "/assets/charmed-minds-logo.png",
  flow: "/assets/brand/flow.png",
};
const $ = (id) => document.getElementById(id);
let messagingView = null;
let currentDashboard = null;
let currentPlan = null;
let sharedSystems = [];
let activeProgramId = null;
let activeSystemId = null;
let activeMappingId = null;
let atlasPopoverOpen = false;
let interactionState = loadInteractionState();
let profileSubmissionKey = null;
let nutritionContract = null;
let nutritionQuestionnaire = null;
let nutritionIntake = null;
let nutritionLoading = false;
let vitalsCloudSave = null;

function patientFirstName(patient = {}) {
  return String(patient.preferredName || patient.firstName || "").trim();
}

function fullCheckinHref(programId = activeProgramId) {
  const url = new URL("/bhw-checkin.html", location.origin);
  url.searchParams.set("program", CHECKIN_PROGRAM_IDS[programId] || "primary");
  url.searchParams.set("return", "portal");
  if (isLocalPreview) url.searchParams.set("preview", "1");
  return `${url.pathname}${url.search}`;
}

function updateCheckinLinks(programId) {
  const href = fullCheckinHref(programId);
  document.querySelectorAll("[data-checkin-link]").forEach((link) => { link.href = href; });
}

function readableDate(value) {
  if (!value) return "";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString([], { year: "numeric", month: "long", day: "numeric" });
}

function renderDemographics(patient = {}) {
  const target = $("patient-demographics");
  target.replaceChildren();
  const patientId = [patient.bhwPatientId, patient.patientId, patient.mrn]
    .map((value) => String(value || "").trim().toUpperCase())
    .find((value) => /^BHW\d{4}$/.test(value));
  const name = String(patient.legalName || [patient.firstName, patient.lastName].filter(Boolean).join(" ") || patient.name || "").trim();
  const fields = [
    ["Name", name],
    ["Preferred name", patient.preferredName],
    ["BHW patient ID", patientId],
    ["Date of birth", readableDate(patient.dateOfBirth || patient.dob)],
    ["Sex assigned at birth", patient.sexAtBirth],
    ["Gender identity", patient.genderIdentity || patient.gender],
    ["Pronouns", patient.pronouns],
    ["Preferred language", patient.preferredLanguage || patient.language],
    ["Phone", patient.phone],
    ["Email", patient.email],
    ["Address", typeof patient.address === "string" ? patient.address : patient.address?.formatted],
  ].filter(([, value]) => String(value || "").trim());
  if (!fields.length) {
    target.append(node("div", "profile-empty", "Demographic information has not been shared in this portal view yet."));
    return;
  }
  fields.forEach(([label, value]) => {
    const row = node("div", "profile-fact");
    row.append(node("dt", "", label), node("dd", "", String(value)));
    target.append(row);
  });
}

function clinicalItems(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === "string") return value.split(/[;\n]+/).map((entry) => entry.trim()).filter(Boolean);
  return value ? [value] : [];
}

function renderClinicalList(targetId, value, emptyMessage, type) {
  const target = $(targetId);
  target.replaceChildren();
  const items = clinicalItems(value);
  if (!items.length) {
    target.append(node("p", "profile-empty", emptyMessage));
    return;
  }
  items.forEach((item) => {
    const card = node("article", `clinical-entry clinical-entry-${type}`);
    if (typeof item === "string") {
      card.append(node("strong", "", item));
    } else {
      const title = type === "specialist"
        ? item.name || item.specialty || "Specialist"
        : item.substance || item.name || "Recorded item";
      const details = type === "specialist"
        ? [item.specialty, item.organization || item.practice, item.phone].filter(Boolean)
        : [item.reaction, item.severity].filter(Boolean);
      const head = node("div", "clinical-entry-head");
      head.append(node("strong", "", title));
      if (item.status) head.append(node("span", "chip", formatStatus(item.status)));
      card.append(head);
      if (details.length) card.append(node("p", "", details.join(" · ")));
      if (item.lastVisit || item.nextVisit) {
        const dates = [item.lastVisit ? `Last visit ${readableDate(item.lastVisit)}` : "", item.nextVisit ? `Next visit ${readableDate(item.nextVisit)}` : ""].filter(Boolean);
        card.append(node("small", "", dates.join(" · ")));
      }
    }
    target.append(card);
  });
}

function renderInsurance(value) {
  const target = $("patient-insurance");
  target.replaceChildren();
  const items = clinicalItems(value);
  if (!items.length) {
    target.append(node("p", "profile-empty", "No insurance information is currently shared in this portal view."));
    return;
  }
  items.forEach((coverage) => {
    const card = node("article", "clinical-entry clinical-entry-insurance");
    if (typeof coverage === "string") card.append(node("strong", "", coverage));
    else {
      const head = node("div", "clinical-entry-head");
      head.append(node("strong", "", coverage.payerName || coverage.planName || "Insurance coverage"));
      if (coverage.status) head.append(node("span", "chip", formatStatus(coverage.status)));
      card.append(head);
      const details = [coverage.planName, coverage.memberId ? `Member ${coverage.memberId}` : "", coverage.groupNumber ? `Group ${coverage.groupNumber}` : ""].filter(Boolean);
      if (details.length) card.append(node("p", "", details.join(" · ")));
      const subscriber = [coverage.subscriberRelationship, coverage.effectiveDate ? `Effective ${readableDate(coverage.effectiveDate)}` : ""].filter(Boolean);
      if (subscriber.length) card.append(node("small", "", subscriber.join(" · ")));
    }
    target.append(card);
  });
}

function renderMedicationProfileList(targetId, value, label) {
  const target = $(targetId);
  target.replaceChildren();
  const items = clinicalItems(value);
  if (!items.length) {
    target.append(node("p", "profile-empty", `No ${label} are currently shared in this portal view.`));
    return;
  }
  items.forEach((entry) => {
    const card = node("article", "clinical-entry clinical-entry-medication");
    if (typeof entry === "string") card.append(node("strong", "", entry));
    else {
      const head = node("div", "clinical-entry-head");
      head.append(node("strong", "", entry.name || "Recorded item"));
      if (entry.clinicalStatus || entry.status) head.append(node("span", "chip", formatStatus(entry.clinicalStatus || entry.status)));
      card.append(head);
      const details = [entry.dose, entry.frequency, entry.instructions].filter(Boolean);
      if (details.length) card.append(node("p", "", details.join(" · ")));
    }
    target.append(card);
  });
}

const REFERRAL_TERMINAL_STATUSES = new Set(["completed", "referral-completed", "closed", "closed-without-scheduling", "cancelled"]);

function activeReferrals(requests = []) {
  return (Array.isArray(requests) ? requests : []).filter((request) => {
    const type = String(request?.type || "").toLowerCase().replace(/[_ ]+/g, "-");
    const status = String(request?.status || "").toLowerCase().replace(/[_ ]+/g, "-");
    return type === "referral" && !REFERRAL_TERMINAL_STATUSES.has(status);
  });
}

function renderActiveReferrals(requests = []) {
  const target = $("patient-referrals");
  target.replaceChildren();
  const referrals = activeReferrals(requests);
  if (!referrals.length) {
    target.append(node("p", "profile-empty", "No active patient-visible referral is currently shared here. This does not mean a referral is absent from your clinical record."));
    return;
  }
  referrals.forEach((referral) => {
    const card = node("article", "clinical-entry clinical-entry-referral");
    const head = node("div", "clinical-entry-head");
    head.append(
      node("strong", "", referral.destinationName || referral.specialty || referral.organization || "Referral in progress"),
      node("span", "chip", formatStatus(referral.status)),
    );
    card.append(head);
    const details = [referral.specialty, referral.organization, referral.phone].filter(Boolean);
    if (details.length) card.append(node("p", "", details.join(" · ")));
    if (referral.message) card.append(node("p", "referral-message", referral.message));
    if (referral.statusChangedAt) card.append(node("small", "", `Updated ${readableDate(referral.statusChangedAt)}`));
    target.append(card);
  });
}

function renderPatientProfile(patient = {}, requests = [], medications = [], supplements = []) {
  const verification = patient.verification || {};
  const fieldStatus = verification.fields || {};
  renderProfileVerification(verification);
  renderDemographics(patient);
  renderInsurance(patient.insurance);
  renderClinicalList("patient-allergies", patient.allergies, profileEmptyCopy("allergies", fieldStatus.allergies), "allergy");
  renderClinicalList("patient-intolerances", patient.intolerances, profileEmptyCopy("intolerances", fieldStatus.intolerances), "intolerance");
  renderClinicalList("patient-specialists", patient.specialists, profileEmptyCopy("specialists", fieldStatus.specialists), "specialist");
  renderMedicationProfileList("patient-medication-profile", medications, "medications");
  renderMedicationProfileList("patient-supplements", supplements, "supplements");
  renderActiveReferrals(requests);
}

const PROFILE_STATUS_LABELS = {
  verified: "Verified",
  "not-reviewed": "Not yet reviewed",
  "changes-pending": "Changes awaiting review",
  "needs-information": "More information needed",
  "partially-verified": "Partially verified",
};

function profileStatusLabel(value) {
  return PROFILE_STATUS_LABELS[value] || "Not yet reviewed";
}

function sectionVerificationStatus(fields, names) {
  const statuses = names.map((name) => fields?.[name] || "not-reviewed");
  if (statuses.includes("needs-information")) return "needs-information";
  if (statuses.includes("changes-pending")) return "changes-pending";
  if (statuses.every((status) => status === "verified")) return "verified";
  if (statuses.some((status) => status === "verified")) return "partially-verified";
  return "not-reviewed";
}

function renderVerificationBadge(id, status) {
  const target = $(id);
  if (!target) return;
  target.textContent = profileStatusLabel(status);
  target.dataset.status = status;
}

function renderProfileVerification(verification = {}) {
  const fields = verification.fields || {};
  renderVerificationBadge("profile-overall-status", verification.overallStatus || "not-reviewed");
  renderVerificationBadge("demographics-verification", sectionVerificationStatus(fields, ["legalFirstName", "legalLastName", "preferredName", "dateOfBirth", "sexAtBirth", "genderIdentity", "pronouns", "preferredLanguage", "phone", "email", "address"]));
  renderVerificationBadge("insurance-verification", fields.insurance || "not-reviewed");
  renderVerificationBadge("allergies-verification", fields.allergies || "not-reviewed");
  renderVerificationBadge("intolerances-verification", fields.intolerances || "not-reviewed");
  renderVerificationBadge("specialists-verification", fields.specialists || "not-reviewed");
  renderVerificationBadge("medications-verification", fields.medications || "not-reviewed");
  renderVerificationBadge("supplements-verification", fields.supplements || "not-reviewed");
}

function profileEmptyCopy(field, status) {
  const label = field === "specialists" ? "specialists" : field;
  if (status === "verified") return `No ${label} are currently recorded in the verified profile.`;
  if (status === "changes-pending") return `Your submitted ${label} changes are awaiting clinician review.`;
  if (status === "needs-information") return `Your care team needs more information before confirming ${label}.`;
  return `${label[0].toUpperCase()}${label.slice(1)} have not been reviewed yet.`;
}

function clinicalEditorLines(value, type) {
  return clinicalItems(value).map((item) => {
    if (typeof item === "string") return item;
    if (type === "specialist") return [item.name, item.specialty, item.organization || item.practice, item.phone].filter(Boolean).join(" | ");
    if (type === "insurance") return [item.payerName || item.payer, item.planName || item.plan, item.memberId, item.groupNumber, item.subscriberRelationship, item.status].filter(Boolean).join(" | ");
    if (["medication", "supplement"].includes(type)) return [item.name, item.dose || item.instructions, item.clinicalStatus || item.status].filter(Boolean).join(" | ");
    return [item.substance || item.name, item.reaction, item.severity].filter(Boolean).join(" | ");
  }).filter(Boolean).join("\n");
}

function prepareProfileForm() {
  const patient = currentDashboard?.patient || {};
  $("profile-first-name").value = patient.firstName || "";
  $("profile-last-name").value = patient.lastName || "";
  $("profile-preferred-name").value = patient.preferredName || "";
  $("profile-date-of-birth").value = patient.dateOfBirth || "";
  $("profile-sex-at-birth").value = patient.sexAtBirth || "";
  $("profile-gender-identity").value = patient.genderIdentity || "";
  $("profile-pronouns").value = patient.pronouns || "";
  $("profile-language").value = patient.preferredLanguage || "";
  $("profile-phone").value = patient.phone || "";
  $("profile-email").value = patient.email || "";
  $("profile-address").value = typeof patient.address === "string" ? patient.address : patient.address?.formatted || "";
  $("profile-insurance").value = clinicalEditorLines(patient.insurance, "insurance");
  $("profile-allergies").value = clinicalEditorLines(patient.allergies, "allergy");
  $("profile-intolerances").value = clinicalEditorLines(patient.intolerances, "intolerance");
  $("profile-medications").value = clinicalEditorLines(currentDashboard?.medications, "medication");
  $("profile-supplements").value = clinicalEditorLines(currentDashboard?.supplements, "supplement");
  $("profile-specialists").value = clinicalEditorLines(patient.specialists, "specialist");
  $("profile-reason").value = "";
  for (const id of ["profile-no-insurance", "profile-no-allergies", "profile-no-intolerances", "profile-no-medications", "profile-no-supplements", "profile-no-specialists"]) $(id).checked = false;
  const pending = patient.verification?.pendingRequest;
  $("profile-form-status").textContent = pending?.status === "pending-review"
    ? "Your previous correction request is saved and awaiting clinician review."
    : pending?.status === "needs-information"
      ? "Your care team needs more information. Update the applicable fields and send again."
      : isLocalPreview
        ? "Preview only: synthetic changes stay on this device."
        : "Nothing has been submitted yet.";
}

function parseClinicalLines(value, type) {
  return String(value || "").split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const parts = line.split("|").map((part) => part.trim());
    if (type === "specialist") {
      const [name, specialty, organization, phone] = parts;
      return Object.fromEntries(Object.entries({ name, specialty, organization, phone }).filter(([, entry]) => entry));
    }
    if (type === "insurance") {
      const [payerName, planName, memberId, groupNumber, subscriberRelationship, status] = parts;
      return Object.fromEntries(Object.entries({ payerName, planName, memberId, groupNumber, subscriberRelationship, status }).filter(([, entry]) => entry));
    }
    if (["medication", "supplement"].includes(type)) {
      const [name, instructions, status] = parts;
      return Object.fromEntries(Object.entries({ name, instructions, status }).filter(([, entry]) => entry));
    }
    const [substance, reaction, severity] = parts;
    return Object.fromEntries(Object.entries({ substance, reaction, severity }).filter(([, entry]) => entry));
  });
}

function profileChangesFromForm() {
  const patient = currentDashboard?.patient || {};
  const changes = {};
  const scalars = [
    ["legalFirstName", $("profile-first-name").value, patient.firstName],
    ["legalLastName", $("profile-last-name").value, patient.lastName],
    ["preferredName", $("profile-preferred-name").value, patient.preferredName],
    ["dateOfBirth", $("profile-date-of-birth").value, patient.dateOfBirth],
    ["sexAtBirth", $("profile-sex-at-birth").value, patient.sexAtBirth],
    ["genderIdentity", $("profile-gender-identity").value, patient.genderIdentity],
    ["pronouns", $("profile-pronouns").value, patient.pronouns],
    ["preferredLanguage", $("profile-language").value, patient.preferredLanguage],
    ["phone", $("profile-phone").value, patient.phone],
    ["email", $("profile-email").value, patient.email],
    ["address", $("profile-address").value, typeof patient.address === "string" ? patient.address : patient.address?.formatted],
  ];
  for (const [field, raw, currentValue] of scalars) {
    const value = raw.trim();
    if (value !== String(currentValue || "").trim()) changes[field] = value;
  }
  const lists = [
    ["insurance", "profile-insurance", "profile-no-insurance", "insurance", patient.insurance],
    ["allergies", "profile-allergies", "profile-no-allergies", "allergy", patient.allergies],
    ["intolerances", "profile-intolerances", "profile-no-intolerances", "intolerance", patient.intolerances],
    ["medications", "profile-medications", "profile-no-medications", "medication", currentDashboard?.medications],
    ["supplements", "profile-supplements", "profile-no-supplements", "supplement", currentDashboard?.supplements],
    ["specialists", "profile-specialists", "profile-no-specialists", "specialist", patient.specialists],
  ];
  for (const [field, inputId, emptyId, type, currentValue] of lists) {
    const raw = $(inputId).value.trim();
    const confirmedEmpty = $(emptyId).checked;
    const current = parseClinicalLines(clinicalEditorLines(currentValue, type), type);
    if (!raw && !confirmedEmpty && current.length) throw new Error(`Select the no-${field} confirmation if you intend to clear that list.`);
    const next = confirmedEmpty ? [] : parseClinicalLines(raw, type);
    if (confirmedEmpty || JSON.stringify(next) !== JSON.stringify(current)) changes[field] = next;
  }
  return changes;
}

function applyPendingProfileRequest(request, savedAt) {
  const patient = currentDashboard.patient;
  patient.verification ||= { fields: {} };
  patient.verification.overallStatus = "changes-pending";
  patient.verification.pendingRequest = {
    requestId: request.requestId,
    status: request.status || "pending-review",
    fields: request.fields || [],
    submittedAt: savedAt,
  };
  for (const field of request.fields || []) patient.verification.fields[field] = "changes-pending";
  renderPatientProfile(patient, currentDashboard.requests, currentDashboard.medications, currentDashboard.supplements);
}

async function submitProfileChanges(event) {
  event.preventDefault();
  if (viewingLinkedChild()) {
    $("profile-form-status").textContent = CHILD_UPDATES_NOTE;
    return;
  }
  const button = $("profile-submit-button");
  const status = $("profile-form-status");
  let changes;
  try {
    changes = profileChangesFromForm();
  } catch (error) {
    status.textContent = error.message;
    return;
  }
  if (!Object.keys(changes).length) {
    status.textContent = "No changes were entered.";
    return;
  }
  button.disabled = true;
  profileSubmissionKey ||= `profile:${crypto.randomUUID()}`;
  try {
    if (isLocalPreview) {
      const savedAt = new Date().toISOString();
      const request = { requestId: "PVR-SYNTHETIC-PREVIEW", status: "pending-review", fields: Object.keys(changes) };
      applyPendingProfileRequest(request, savedAt);
      status.textContent = "Preview only · not saved. This temporary screen state clears when the preview reloads; no BHW record or staff queue changed.";
      profileSubmissionKey = null;
      return;
    }
    const token = sessionStorage.getItem(SESSION_KEY);
    if (!token) throw new Error("Please sign in again.");
    status.textContent = "Saving your correction request to BHW Cloud…";
    const response = await fetch("/api/patient-portal/profile-change-requests", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": profileSubmissionKey,
      },
      body: JSON.stringify({ changes, reason: $("profile-reason").value.trim() }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.ok !== true) {
      if (body.saved) {
        status.textContent = `Saved to BHW Cloud at ${formatSavedTime(body.savedAt)}. The staff review queue was not confirmed; use Send again without changing the form.`;
        return;
      }
      throw new Error(body.error || "The correction request was not saved.");
    }
    applyPendingProfileRequest(body.request, body.savedAt);
    status.textContent = `Saved to BHW Cloud at ${formatSavedTime(body.savedAt)}. Your BHW clinician review is pending.`;
    profileSubmissionKey = null;
  } catch (error) {
    status.textContent = `Not saved. ${error.message || "Please try again."}`;
  } finally {
    button.disabled = false;
  }
}

function blueprintSummary(plan = {}) {
  return String(plan.summary || plan.mainStory || "").trim();
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function blankInteractionState() {
  return { version: 1, date: todayKey(), completed: [], checkin: null, vitals: null, updatedAt: null };
}

function loadInteractionState() {
  if (!isLocalPreview) return blankInteractionState();
  try {
    const parsed = JSON.parse(localStorage.getItem(PREVIEW_STATE_KEY) || "null");
    if (!parsed || parsed.version !== 1) return blankInteractionState();
    if (parsed.date !== todayKey()) parsed.completed = [];
    return { ...blankInteractionState(), ...parsed, date: todayKey() };
  } catch {
    return blankInteractionState();
  }
}

function formatSavedTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function setPersistence(message, state = "not-saved") {
  document.querySelectorAll("[data-persistence-copy]").forEach((target) => {
    target.textContent = message;
    target.dataset.state = state;
  });
}

function reflectPersistence() {
  if (!isLocalPreview) {
    if (vitalsCloudSave) {
      const review = vitalsCloudSave.reviewConfirmed ? "clinician review pending" : "review notice not confirmed";
      setPersistence(`Vital signs saved to BHW Cloud · ${review}`, vitalsCloudSave.reviewConfirmed ? "cloud-saved" : "saved-review-pending");
    } else {
      setPersistence("Vital signs use secure check-in · daily-path selections are not saved", "not-saved");
    }
    return;
  }
  if (interactionState.updatedAt) {
    setPersistence(`Saved on this device only · ${formatSavedTime(interactionState.updatedAt)}`, "device");
  } else {
    setPersistence("Preview data · not saved", "not-saved");
  }
}

function persistInteractionState() {
  if (!isLocalPreview) {
    reflectPersistence();
    return false;
  }
  interactionState.updatedAt = new Date().toISOString();
  localStorage.setItem(PREVIEW_STATE_KEY, JSON.stringify(interactionState));
  reflectPersistence();
  return true;
}

function setStatus(message) {
  $("login-status").textContent = message;
}

function empty(target, message) {
  target.replaceChildren(node("p", "empty", message));
}

function appendBlueprintList(target, title, values) {
  const items = (Array.isArray(values) ? values : []).filter(Boolean);
  if (!items.length) return;
  target.append(node("h3", "", title));
  const list = node("ul", "actions");
  items.forEach((value) => list.append(node("li", "", String(value))));
  target.append(list);
}

function renderBlueprintDetails(target, healthBlueprint) {
  const blueprint = releasedHealthBlueprint(healthBlueprint);
  if (!blueprint) return;
  const metadata = node("div", "blueprint-release-metadata");
  const version = Number(blueprint.document?.version);
  const reviewedAt = readableDate(blueprint.provenance?.reviewedAt || blueprint.document?.generatedAt);
  [
    Number.isFinite(version) ? `Version ${version}` : "",
    blueprint.provenance?.reviewedBy ? `Reviewed by ${blueprint.provenance.reviewedBy}` : "",
    reviewedAt ? `Released ${reviewedAt}` : "",
  ].filter(Boolean).forEach((value) => metadata.append(node("span", "", value)));
  target.append(metadata);

  appendBlueprintList(target, "Your goals", blueprint.overview?.patientGoals);

  const matters = Array.isArray(blueprint.overview?.whatMattersMost) ? blueprint.overview.whatMattersMost : [];
  if (matters.length) {
    target.append(node("h3", "", "What matters most"));
    const grid = node("div", "blueprint-detail-grid");
    matters.forEach((matter) => {
      const item = node("article", "blueprint-detail-card");
      item.append(node("strong", "", matter.title || "Finding reviewed with your care team"));
      if (matter.summary) item.append(node("p", "", matter.summary));
      if (matter.whyItMatters) item.append(node("p", "blueprint-detail-note", matter.whyItMatters));
      grid.append(item);
    });
    target.append(grid);
  }

  const priorities = Array.isArray(blueprint.healthBlueprint?.topPriorities) ? blueprint.healthBlueprint.topPriorities : [];
  if (priorities.length) {
    target.append(node("h3", "", "First priorities"));
    const list = node("ol", "blueprint-priority-list");
    priorities.forEach((priority) => {
      const item = node("li");
      item.append(node("strong", "", priority.title || `Priority ${priority.rank || ""}`));
      if (priority.detail && priority.detail !== priority.title) item.append(node("p", "", priority.detail));
      list.append(item);
    });
    target.append(list);
  }

  const stages = Array.isArray(blueprint.healthBlueprint?.stagedPlan) ? blueprint.healthBlueprint.stagedPlan : [];
  if (stages.length) {
    target.append(node("h3", "", "Your staged plan"));
    stages.forEach((stage) => {
      const section = node("section", "blueprint-stage");
      const heading = node("div", "blueprint-stage-heading");
      heading.append(node("strong", "", stage.status || "Provider-approved stage"), node("span", "chip", stage.window || "Timing in your signed plan"));
      section.append(heading);
      appendBlueprintList(section, "Actions", stage.actions);
      if (stage.whyNow) section.append(node("p", "blueprint-detail-note", stage.whyNow));
      target.append(section);
    });
  }

  const careSections = Array.isArray(blueprint.healthBlueprint?.careSections) ? blueprint.healthBlueprint.careSections : [];
  if (careSections.length) {
    target.append(node("h3", "", "Care plan"));
    careSections.forEach((care) => {
      const section = node("section", "blueprint-care-section");
      section.append(node("strong", "", care.title || "Care-plan section"));
      if (care.goal) section.append(node("p", "", care.goal));
      appendBlueprintList(section, "Recommendations", care.recommendations);
      if (care.safety) section.append(node("p", "blueprint-safety-note", care.safety));
      target.append(section);
    });
  }

  appendBlueprintList(
    target,
    "What to track",
    (blueprint.healthBlueprint?.trackingPlan || []).map((item) => [item.measure, item.method].filter(Boolean).join(" — ")),
  );
  appendBlueprintList(
    target,
    "Repeat testing discussed",
    (blueprint.healthBlueprint?.repeatTesting || []).map((item) => [item.test, item.when, item.preparation].filter(Boolean).join(" — ")),
  );
  appendBlueprintList(target, "Contact the care team sooner if", blueprint.followUp?.contactSooner);

  const safety = [blueprint.safety?.medicationNotice, blueprint.safety?.supplementNotice].filter(Boolean);
  safety.forEach((message) => target.append(node("p", "blueprint-safety-note", message)));
}

function renderPlan(plan, healthBlueprint = null) {
  const target = $("plan");
  target.replaceChildren();
  if (!plan) return empty(target, "Your care team has not shared a Health Blueprint yet.");
  const summary = blueprintSummary(plan);
  if (summary) target.append(node("p", "section-intro", summary));
  if (plan.today?.length) {
    target.append(node("h3", "", "What to do now"));
    const list = node("ul", "actions");
    plan.today.forEach((action) => list.append(node("li", "", action)));
    target.append(list);
  }
  if (!releasedHealthBlueprint(healthBlueprint) && plan.priorities?.length) {
    target.append(node("h3", "", "First priorities"));
    const list = node("ul", "actions");
    plan.priorities.forEach((action) => list.append(node("li", "", action)));
    target.append(list);
  }
  renderBlueprintDetails(target, healthBlueprint);
}

function renderTodayPath(plan) {
  const actions = plan?.today || [];
  const target = $("today-path");
  target.replaceChildren();
  $("blueprint-summary").textContent = blueprintSummary(plan) || "Your care team has not shared a Health Blueprint summary yet.";

  actions.forEach((action, index) => {
    const button = node("button", "path-item");
    button.type = "button";
    const actionId = `today-${index}`;
    const completed = interactionState.completed.includes(actionId);
    button.setAttribute("aria-pressed", String(completed));
    button.append(node("span", "path-item-marker", "✓"), node("span", "path-item-copy", action));
    button.addEventListener("click", () => {
      if (!isLocalPreview) {
        setPersistence("Not saved · secure BHW Cloud write connection required", "not-saved");
        return;
      }
      const selected = new Set(interactionState.completed);
      selected.has(actionId) ? selected.delete(actionId) : selected.add(actionId);
      interactionState.completed = [...selected];
      persistInteractionState();
      renderTodayPath(currentPlan);
    });
    target.append(button);
  });

  const done = actions.filter((_, index) => interactionState.completed.includes(`today-${index}`)).length;
  $("today-progress").textContent = `${done} of ${actions.length}`;
  $("path-progress-bar").style.width = actions.length ? `${Math.round(done / actions.length * 100)}%` : "0%";

  const priorities = $("priority-chips");
  priorities.replaceChildren();
  (plan?.priorities || []).forEach((priority) => priorities.append(node("span", "priority-chip", priority)));
  renderRecentSignals();
}

function summarizeVitals(vitals) {
  if (!vitals) return "";
  const values = [];
  if (vitals.systolic && vitals.diastolic) values.push(`BP ${vitals.systolic}/${vitals.diastolic}`);
  if (vitals.pulse) values.push(`Pulse ${vitals.pulse} bpm`);
  if (vitals.weight) values.push(`Weight ${vitals.weight} lb`);
  if (vitals.oxygen) values.push(`Oxygen ${vitals.oxygen}%`);
  if (vitals.temperature) values.push(`Temperature ${vitals.temperature}°F`);
  return values.join(" · ");
}

function renderRecentSignals() {
  const target = $("recent-signals");
  target.replaceChildren();
  if (interactionState.checkin) {
    const item = node("div", "recent-signal");
    item.append(node("strong", "", "Latest check-in"), node("span", "", `${interactionState.checkin.overall} · Energy: ${interactionState.checkin.energy}`));
    target.append(item);
  }
  if (interactionState.vitals) {
    const item = node("div", "recent-signal");
    item.append(node("strong", "", "Latest vital signs"), node("span", "", `${summarizeVitals(interactionState.vitals)} · Recorded ${new Date(interactionState.vitals.recordedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}`));
    target.append(item);
  }
  if (!target.childElementCount) {
    const item = node("div", "recent-signal");
    item.append(node("strong", "", "Your next signal"), node("span", "", "A check-in or measurement begins the pattern."));
    target.append(item);
  }
}

function renderMedications(medications) {
  const target = $("medications");
  target.replaceChildren();
  if (!medications?.length) return empty(target, "No medications are available in this view.");
  medications.forEach((medication) => {
    const item = node("article", "item");
    const head = node("div", "item-head");
    head.append(node("h3", "", medication.name), node("span", "chip", formatStatus(medication.clinicalStatus)));
    item.append(head);
    if (medication.instructions) item.append(node("p", "", medication.instructions));
    const details = [medication.strengthForm, medication.dose, medication.route, medication.frequency].filter(Boolean).join(' · ');
    if (details) item.append(node('p', '', details));
    if (medication.refill?.eligible && /^[a-f0-9]{64}$/.test(medication.refill.reference || '')) {
      const link = node('a', 'quiet-action', 'Request a refill');
      link.href = '/bhw-care-card.html?medication=' + encodeURIComponent(medication.refill.reference);
      item.append(link);
    }
    if (medication.reportedUse) item.append(node('p', '', `Provider-verified reported use: ${medication.reportedUse}`));
    if (medication.request) {
      const request = node("div", "request");
      request.append(node("strong", "", formatStatus(medication.request.status)), node("p", "", medication.request.message));
      item.append(request);
    }
    target.append(item);
  });
}

function renderRequests(requests) {
  const target = $("requests");
  target.replaceChildren();
  const otherRequests = (Array.isArray(requests) ? requests : []).filter((request) => !activeReferrals([request]).length);
  if (!otherRequests.length) return empty(target, "No other patient-visible requests are open.");
  otherRequests.forEach((request) => {
    const item = node("article", "item");
    const head = node("div", "item-head");
    head.append(node("h3", "", formatStatus(request.type)), node("span", "chip", formatStatus(request.status)));
    item.append(head, node("p", "", request.message));
    target.append(item);
  });
}

function renderLabs(panels) {
  const target = $("labs");
  target.replaceChildren();
  if (!panels?.length) return empty(target, "No individualized laboratory interpretation has been shared in this view yet.");
  panels.forEach((panel) => {
    const panelElement = node("section", "lab-panel");
    const panelHeading = node("header", "lab-panel-heading");
    const panelTitle = node("div");
    panelTitle.append(node("p", "eyebrow", panel.source === 'returned-laboratory-report' ? 'Returned laboratory result' : panel.source === "released-health-blueprint" ? "Released Blueprint analysis" : "Clinician-shared result"));
    panelTitle.append(node("h3", "", panel.title));
    panelHeading.append(panelTitle, node("span", "chip", formatStatus(panel.status)));
    panelElement.append(panelHeading);
    if (panel.summary) panelElement.append(node("p", "lab-panel-summary", panel.summary));
    const results = node("div", "lab-panel-results");
    panel.results.forEach((lab) => {
      const item = node("article", "lab-result");
      const button = node("button", "lab-result-button");
      button.type = "button";
      button.setAttribute("aria-expanded", "false");
      const heading = node("span", "lab-result-heading");
      heading.append(node("strong", "", lab.name), node("span", "chip", formatStatus(lab.status)));
      button.append(
        heading,
        node("span", "lab-result-value", `${lab.value}${lab.unit ? ` ${lab.unit}` : ""}`),
        node("span", "lab-result-range", lab.labRange ? `Laboratory reference ${lab.labRange}` : "Patient-specific interpretation available"),
      );
      const interpretation = node("div", "lab-interpretation");
      interpretation.hidden = true;
      interpretation.append(
        node("span", "insight-eyebrow", panel.source === 'returned-laboratory-report' ? 'Result and provider review status' : panel.source === "released-health-blueprint" ? "From your provider-approved Health Blueprint" : "From the earlier portal result view"),
        node("p", "", lab.meaning || "Your care team has not shared an individualized interpretation yet."),
      );
      if (lab.trend) interpretation.append(node("p", "lab-connection", `Trend: ${lab.trend}`));
      if (lab.connection) interpretation.append(node("p", "lab-connection", lab.connection));
      button.addEventListener("click", () => {
        const expanded = button.getAttribute("aria-expanded") === "true";
        button.setAttribute("aria-expanded", String(!expanded));
        interpretation.hidden = expanded;
      });
      item.append(button, interpretation);
      results.append(item);
    });
    panelElement.append(results);
    target.append(panelElement);
  });
}

function applyProgramTheme(program) {
  const studio = document.querySelector(".blueprint-studio");
  if (!studio || !program) return;
  studio.dataset.program = program.id;
  studio.style.setProperty("--program-ink", program.theme?.ink || "#102a3b");
  studio.style.setProperty("--program-accent", program.theme?.accent || "#82b6b6");
  studio.style.setProperty("--program-glow", program.theme?.glow || "#bdd8dc");
  studio.style.setProperty("--program-signal", program.theme?.signal || "#e6c98a");
}

function selectProgram(id) {
  const programs = visiblePrograms(currentDashboard);
  const resolved = resolveProgramId(id);
  const program = programs.find((entry) => entry.id === resolved) || programs[0];
  if (!program) return;
  atlasPopoverOpen = false;
  activeProgramId = program.id;
  updateCheckinLinks(program.id);
  applyProgramTheme(program);
  $("atlas-program-name").textContent = program.name;
  $("atlas-coordinate-program").textContent = program.name;
  document.querySelectorAll(".program-selector").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.programId === program.id));
  });
  if (activeSystemId && sharedSystems.length) selectSystem(activeSystemId, true);
}

function renderPrograms(dashboard) {
  const target = $("programs");
  target.replaceChildren();
  const programs = visiblePrograms(dashboard);
  if (!programs.length) return empty(target, "No BHW program page is assigned to your care space yet.");
  const requested = resolveProgramId(new URLSearchParams(location.search).get("p"));
  activeProgramId = programs.some((entry) => entry.id === requested) ? requested : (programs.find((entry) => entry.id === "primary-care")?.id || programs[0].id);
  programs.forEach((program, index) => {
    const card = node("article", `program-card program-${program.id}`);
    const selector = node("button", "program-selector");
    selector.type = "button";
    selector.dataset.programId = program.id;
    selector.setAttribute("aria-pressed", "false");
    selector.setAttribute("aria-label", `View the Health Blueprint through ${program.name}`);
    const mark = node("img", "program-mark");
    mark.src = PROGRAM_MARKS[program.id];
    mark.alt = "";
    const copy = node("div");
    copy.append(node("span", "program-index", String(index + 1).padStart(2, "0")), node("p", "eyebrow", program.eyebrow), node("h4", "", program.name));
    selector.append(mark, copy, node("span", "program-lens-copy", "Use this lens"));
    selector.addEventListener("click", () => selectProgram(program.id));
    const link = node("a", "program-page-link", "Open full program page →");
    link.href = patientHref("/patient/program/", program.id);
    link.setAttribute("aria-label", `Open the full ${program.name} page`);
    card.append(selector, link);
    target.append(card);
  });
  selectProgram(activeProgramId);
}

function approvedBlueprintMappings() {
  const mapping = currentDashboard?.blueprintMapping;
  const providerDots = bodyMapDots(releasedHealthBlueprint(currentDashboard?.healthBlueprint));
  if (!mapping || !["clinician-reviewed", "completed", "approved", "ready-to-share"].includes(mapping.status)) return providerDots;
  return [...providerDots, ...(mapping.items || [])].filter((item) => item?.visibleToPatient !== false && ["approved", "clinician-reviewed", "shared"].includes(item?.reviewStatus));
}

function mappingMatches(item, systemId, programId) {
  const systems = [item.primarySystemId, ...(item.relatedSystemIds || [])].filter(Boolean);
  const programs = (item.programIds || []).map(resolveProgramId).filter(Boolean);
  return systems.includes(systemId) && (!programs.length || programs.includes(programId));
}

function destinationFor(item) {
  return {
    medication: "#medication-requests",
    "medication-request": "#medication-requests",
    "care-team-update": "#care-team-updates",
    lab: "#lab-results",
  }[item.destination] || "";
}

function populateInsight(target, item) {
  target.replaceChildren();
  if (!item) {
    target.append(node("p", "empty-insight", "No patient-specific symptom or intervention has been shared for this program and system yet."));
    return;
  }
  const head = node("div", "selected-insight-head");
  head.append(node("span", "insight-eyebrow", item.kind || "Blueprint connection"), node("span", "chip", formatStatus(item.status || "shared")));
  target.append(head, node("h4", "", item.label));
  const area = item.bodyAreaId ? findBodyArea(item.bodyAreaId) : null;
  if (area) {
    const side = area.paired && ["left", "right"].includes(item.bodySide) ? `${item.bodySide} side` : "";
    target.append(node("p", "insight-area", `Area: ${area.label}${side ? `, ${side}` : ""}`));
  }
  const labs = patientWatchedLabs(item.watchedLabs);
  if (labs.length) {
    const block = node("div", "insight-labs");
    block.append(node("span", "insight-eyebrow", "Labs your provider is watching"));
    const list = node("ul");
    labs.forEach((lab) => {
      const row = node("li");
      row.append(node("strong", "", lab.name));
      if (lab.value) row.append(node("span", "insight-lab-value", [lab.value, lab.unit].filter(Boolean).join(" ")));
      if (lab.goal) row.append(node("span", "insight-lab-goal", `Goal: ${lab.goal}`));
      if (lab.collectedOn) row.append(node("span", "insight-lab-date", `Drawn ${formatLabDate(lab.collectedOn)}`));
      list.append(row);
    });
    block.append(list);
    target.append(block);
  }
  const goal = typeof item.goal === "string" ? item.goal.trim().slice(0, 240) : "";
  if (goal) {
    const goalBlock = node("div", "insight-goal");
    goalBlock.append(node("span", "insight-eyebrow", "Your goal"), node("strong", "", goal));
    target.append(goalBlock);
  }
  const note = typeof item.providerNote === "string" ? item.providerNote.trim().slice(0, 400) : "";
  if (note) target.append(node("p", "insight-note", note));
  if (item.physiologicalConnection) target.append(node("p", "", item.physiologicalConnection));
  if (item.intervention) {
    const intervention = node("div", "intervention-connection");
    intervention.append(node("span", "insight-eyebrow", "What your plan is doing"), node("strong", "", item.intervention));
    if (item.interventionDetail) intervention.append(node("p", "", item.interventionDetail));
    target.append(intervention);
  }
  const destination = destinationFor(item);
  if (destination) {
    const copy = item.destination === "lab" ? "Open the related lab interpretation →" : item.destination?.startsWith("medication") ? "Open Medication Request profile →" : "Open care-team updates →";
    const link = node("a", "insight-destination", copy);
    link.href = destination;
    target.append(link);
  }
}

function renderSelectedInsight(item) {
  populateInsight($("selected-insight"), item);
}

function closeAtlasPopover(restoreFocus = false) {
  atlasPopoverOpen = false;
  const popover = $("atlas-popover");
  popover.hidden = true;
  document.querySelectorAll(".atlas-callout").forEach((marker) => {
    marker.setAttribute("aria-expanded", "false");
    if (restoreFocus && marker.dataset.mappingId === activeMappingId) marker.focus();
  });
}

function renderAtlasPopover(item, system, items) {
  const popover = $("atlas-popover");
  popover.replaceChildren();
  if (!atlasPopoverOpen || !item) {
    popover.hidden = true;
    return;
  }
  const position = mappingPosition(item, system.id);
  popover.dataset.side = position?.x > 55 ? "left" : "right";

  const header = node("div", "atlas-popover-head");
  const heading = node("div");
  heading.append(
    node("span", "atlas-popover-label", "System atlas · Clinician shared"),
    node("strong", "", `Connection ${String(items.indexOf(item) + 1).padStart(2, "0")} of ${String(items.length).padStart(2, "0")}`),
  );
  const close = node("button", "atlas-popover-close", "Close");
  close.type = "button";
  close.setAttribute("aria-label", "Close Blueprint connection");
  close.addEventListener("click", () => closeAtlasPopover(true));
  header.append(heading, close);

  const program = visiblePrograms(currentDashboard).find((entry) => entry.id === activeProgramId);
  const context = node("p", "atlas-popover-context");
  context.append("Viewed through ", node("strong", "", program?.name || "your program"), " · ", system.shortName || system.name);
  const content = node("div", "selected-insight atlas-popover-content");
  populateInsight(content, item);
  popover.append(header, context, content);
  popover.hidden = false;
  popover.scrollIntoView({ block: "center", behavior: "auto" });
}

function formatLabDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function pictureFileName(source) {
  return String(source || "").split(/[?#]/)[0].split("/").pop();
}

// Places a provider-picked dot by its named body area on the picture that is
// showing. Returns null when this picture has no spot for that area.
function areaLayerPosition(areaId, systemId, side = "both") {
  const area = findBodyArea(areaId);
  const system = sharedSystems.find((entry) => entry.id === systemId);
  if (!area || !system) return null;
  const asset = systemAsset(system);
  const onPicture = areaPicturePosition(asset, area.id, side);
  if (!onPicture) return null;
  const image = $("active-system-image");
  const layer = $("atlas-callouts");
  const ready = image && layer && !image.hidden && image.complete && image.naturalWidth > 0 && pictureFileName(image.currentSrc || image.src) === pictureFileName(asset);
  const placed = ready
    ? picturePointToLayer(
      onPicture,
      { naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight, box: { left: image.offsetLeft, top: image.offsetTop, width: image.offsetWidth, height: image.offsetHeight } },
      { left: layer.offsetLeft, top: layer.offsetTop, width: layer.offsetWidth, height: layer.offsetHeight },
    )
    : null;
  return placed ? { ...placed, areaId: area.id } : { ...onPicture, areaId: area.id, pending: true };
}

function placeAreaMarkers() {
  const system = sharedSystems.find((entry) => entry.id === activeSystemId);
  if (!system) return;
  document.querySelectorAll(".atlas-callout[data-area-id]").forEach((marker) => {
    const position = areaLayerPosition(marker.dataset.areaId, system.id, marker.dataset.areaSide);
    if (!position || position.pending) {
      marker.hidden = true;
      return;
    }
    marker.style.left = `${position.x}%`;
    marker.style.top = `${position.y}%`;
    marker.dataset.side = position.x > 55 ? "left" : "right";
    marker.hidden = false;
  });
}

function mappingPosition(item, systemId) {
  if (item.bodyAreaId) {
    const areaPosition = areaLayerPosition(item.bodyAreaId, systemId, item.bodySide);
    if (areaPosition) return areaPosition;
  }
  const position = item.markers?.[systemId] || item.marker;
  if (!position || !Number.isFinite(Number(position.x)) || !Number.isFinite(Number(position.y))) return null;
  return { x: Math.min(94, Math.max(6, Number(position.x))), y: Math.min(88, Math.max(10, Number(position.y))) };
}

function renderSystemMappings(system) {
  const items = approvedBlueprintMappings().filter((item) => mappingMatches(item, system.id, activeProgramId));
  if (!items.some((item) => item.id === activeMappingId)) activeMappingId = items[0]?.id || null;
  const callouts = $("atlas-callouts");
  callouts.replaceChildren();
  items.forEach((item, index) => {
    const position = mappingPosition(item, system.id);
    if (!position) return;
    const marker = node("button", `atlas-callout atlas-callout-${item.kind || "connection"}`, String(index + 1).padStart(2, "0"));
    marker.type = "button";
    marker.style.left = `${position.x}%`;
    marker.style.top = `${position.y}%`;
    marker.dataset.side = position.x > 55 ? "left" : "right";
    marker.dataset.mappingId = item.id;
    if (position.areaId) {
      marker.dataset.areaId = position.areaId;
      marker.dataset.areaSide = item.bodySide || "both";
      marker.hidden = Boolean(position.pending);
    }
    marker.setAttribute("aria-label", `${item.label}: open Blueprint connection`);
    marker.setAttribute("aria-pressed", String(item.id === activeMappingId));
    marker.setAttribute("aria-controls", "atlas-popover");
    marker.setAttribute("aria-expanded", String(atlasPopoverOpen && item.id === activeMappingId));
    marker.addEventListener("click", () => {
      activeMappingId = item.id;
      atlasPopoverOpen = true;
      renderSystemMappings(system);
    });
    callouts.append(marker);
  });
  const list = $("system-insights");
  list.replaceChildren();
  items.forEach((item, index) => {
    const button = node("button", "insight-row");
    button.type = "button";
    button.setAttribute("aria-pressed", String(item.id === activeMappingId));
    button.append(node("span", "insight-number", String(index + 1).padStart(2, "0")), node("span", "insight-row-copy", item.label), node("span", "insight-kind", item.kind || "connection"));
    button.addEventListener("click", () => {
      activeMappingId = item.id;
      atlasPopoverOpen = true;
      renderSystemMappings(system);
    });
    list.append(button);
  });
  const selected = items.find((item) => item.id === activeMappingId);
  renderSelectedInsight(selected);
  renderAtlasPopover(selected, system, items);
}

function systemAsset(system) {
  const anatomyDisplay = String(currentDashboard?.patient?.anatomyDisplay || "neutral").toLowerCase();
  const assets = system.patientRecord?.assets || system.assets || {};
  const programAsset = system.patientRecord?.programAssets?.[activeProgramId];
  return programAsset || assets[anatomyDisplay] || assets.neutral || system.patientRecord?.asset || system.asset || "";
}

function prepareTransparentImage(image) {
  delete image.dataset.bhwBackgroundExtracted;
  if (window.BHWTransparentAnatomy) window.BHWTransparentAnatomy.prepare(image);
  else image.addEventListener("load", () => window.BHWTransparentAnatomy?.prepare(image), { once: true });
}

function selectSystem(id, immediate = false) {
  const system = sharedSystems.find((entry) => entry.id === id) || sharedSystems[0];
  if (!system) return;
  atlasPopoverOpen = false;
  activeSystemId = system.id;
  document.querySelectorAll(".system-node").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.systemId === system.id)));
  $("active-system-eyebrow").textContent = system.eyebrow;
  $("active-system-title").textContent = system.shortName;
  $("active-system-status").textContent = formatStatus(system.patientRecord?.status);
  $("active-system-summary").textContent = getProgramSystemContext(activeProgramId, system.id, system.patientRecord) || system.patientRecord?.summary || system.overview;
  const detailLink = $("active-system-link");
  detailLink.hidden = !system.href;
  if (system.href) detailLink.href = patientHref(system.href);
  renderSystemMappings(system);
  const image = $("active-system-image");
  const placeholder = $("atlas-image-placeholder");
  const asset = systemAsset(system);
  const applyImage = () => {
    image.hidden = !asset;
    placeholder.hidden = Boolean(asset);
    if (!asset) {
      image.classList.remove("is-changing");
      return;
    }
    image.src = asset.startsWith("/") ? asset : `./assets/${asset}`;
    image.alt = `${system.name} anatomy selected in your Health Blueprint`;
    prepareTransparentImage(image);
    image.addEventListener("load", () => {
      image.classList.remove("is-changing");
      placeAreaMarkers();
    }, { once: true });
    if (image.complete && image.naturalWidth > 0) placeAreaMarkers();
  };
  if (immediate) applyImage();
  else {
    image.classList.add("is-changing");
    window.setTimeout(applyImage, 130);
  }
}

function renderSystems(dashboard) {
  const target = $("systems");
  target.replaceChildren();
  sharedSystems = visibleSystems(dashboard);
  if (!sharedSystems.length) {
    empty(target, "Your shared Blueprint does not include a registered body-system page yet.");
    return;
  }
  sharedSystems.forEach((system) => {
    const button = node("button", "system-node");
    button.type = "button";
    button.dataset.systemId = system.id;
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", `Show ${system.name} in the body atlas`);
    const asset = systemAsset(system);
    const visual = asset ? node("img") : node("span", "system-node-placeholder", system.shortName.slice(0, 2).toUpperCase());
    if (asset) {
      visual.src = asset.startsWith("/") ? asset : `./assets/${asset}`;
      visual.alt = "";
      prepareTransparentImage(visual);
    }
    button.append(visual, node("span", "", system.shortName));
    button.addEventListener("click", () => selectSystem(system.id));
    target.append(button);
  });
  selectSystem(sharedSystems[0].id, true);
}

function nutritionSavedLabel(value, prefix) {
  const date = new Date(value || "");
  return Number.isNaN(date.getTime()) ? prefix : `${prefix} · ${date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`;
}

function setNutritionState(message, state = "not-saved") {
  const status = $("nutrition-save-state");
  status.textContent = message;
  status.dataset.state = state;
}

function updateNutritionProgress() {
  if (!nutritionQuestionnaire) return;
  const container = $("nutrition-questionnaire");
  const { questionnaireResponses } = collectNutritionQuestionnaire(container, nutritionQuestionnaire);
  const answered = Object.keys(questionnaireResponses).length;
  const visible = [...container.querySelectorAll(".question-card")].filter((card) => !card.hidden).length;
  $("nutrition-progress-count").textContent = `${answered} answered · ${visible} currently shown`;
}

function applyNutritionContract(contract, intake = null) {
  nutritionContract = contract;
  nutritionQuestionnaire = mergeNutritionQuestionnaireModules(
    contract.questionnaire,
    contract.giPatternScreen,
    contract.kidneyQuestionnaire,
  );
  nutritionIntake = intake;
  const container = $("nutrition-questionnaire");
  container.innerHTML = renderNutritionQuestionnaire(nutritionQuestionnaire);
  if (intake?.questionnaireResponses) populateNutritionQuestionnaire(container, nutritionQuestionnaire, intake);
  else updateNutritionQuestionnaireVisibility(container, nutritionQuestionnaire);
  $("nutrition-questionnaire-form").hidden = false;
  $("nutrition-load-status").hidden = true;
  updateNutritionProgress();
  if (intake?.savedAt) {
    const prefix = isLocalPreview ? "Saved on this device only" : "Saved to BHW Cloud";
    setNutritionState(nutritionSavedLabel(intake.savedAt, prefix), isLocalPreview ? "device-only" : "cloud-saved");
    $("nutrition-form-message").textContent = intake.status === "submitted-for-clinician-reconciliation"
      ? isLocalPreview ? "Preview only—this was not sent to a care team." : "Submitted for BHW clinician reconciliation."
      : "Your saved progress is ready when you return.";
  } else {
    setNutritionState("Not saved", "not-saved");
  }
}

function nutritionLoadFailure(message) {
  const status = $("nutrition-load-status");
  status.hidden = false;
  status.replaceChildren(
    node("strong", "", "Nutrition questionnaire temporarily unavailable"),
    node("span", "", message),
  );
  const retry = node("button", "quiet-action", "Try again");
  retry.type = "button";
  retry.addEventListener("click", () => loadNutritionIntake(true));
  status.append(retry);
}

async function loadNutritionIntake(force = false) {
  if (nutritionLoading || (nutritionQuestionnaire && !force)) return;
  nutritionLoading = true;
  const status = $("nutrition-load-status");
  status.hidden = false;
  status.textContent = "Loading your nutrition questionnaire…";
  $("nutrition-questionnaire-form").hidden = true;
  try {
    if (isLocalPreview) {
      let intake = null;
      try { intake = JSON.parse(localStorage.getItem(NUTRITION_PREVIEW_STATE_KEY) || "null"); } catch { intake = null; }
      applyNutritionContract(NUTRITION_PREVIEW_CONTRACT, intake);
      return;
    }
    const token = sessionStorage.getItem(SESSION_KEY);
    if (!token) throw new Error("Please sign in again to load the questionnaire.");
    const response = await fetch("/api/patient-portal/nutrition-intake", {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.ok !== true) throw new Error(body.error || "The questionnaire could not be loaded.");
    applyNutritionContract(body, body.intake || null);
  } catch (error) {
    nutritionLoadFailure(error.message || "Please try again.");
  } finally {
    nutritionLoading = false;
  }
}

function setNutritionBusy(busy) {
  $("nutrition-save-button").disabled = busy;
  $("nutrition-submit-button").disabled = busy;
}

async function saveNutritionIntake(action) {
  if (!nutritionQuestionnaire || !nutritionContract) return;
  if (viewingLinkedChild()) {
    $("nutrition-form-message").textContent = CHILD_UPDATES_NOTE;
    return;
  }
  const submit = action === "submit";
  const { questionnaireResponses } = collectNutritionQuestionnaire($("nutrition-questionnaire"), nutritionQuestionnaire);
  if (submit && !Object.keys(questionnaireResponses).length) {
    $("nutrition-form-message").textContent = "Answer at least one question before submitting.";
    return;
  }
  const payload = {
    action,
    expectedRevision: Number(nutritionIntake?.revision) || 0,
    questionnaireVersion: nutritionContract.questionnaire.version,
    questionnaireModuleVersions: nutritionQuestionnaire.module_versions || {},
    questionnaireResponses,
  };
  setNutritionBusy(true);
  setNutritionState("Saving…", "saving");
  $("nutrition-form-message").textContent = submit ? "Submitting for clinician reconciliation…" : "Saving your progress…";
  try {
    if (isLocalPreview) {
      const savedAt = new Date().toISOString();
      nutritionIntake = {
        schemaVersion: "bhw.patient-reported-nutrition-intake.preview.v1",
        questionnaireVersion: payload.questionnaireVersion,
        questionnaireModuleVersions: payload.questionnaireModuleVersions,
        questionnaireResponses,
        answerCount: Object.keys(questionnaireResponses).length,
        revision: payload.expectedRevision + 1,
        status: submit ? "submitted-preview-only" : "in-progress-preview-only",
        savedAt,
      };
      localStorage.setItem(NUTRITION_PREVIEW_STATE_KEY, JSON.stringify(nutritionIntake));
      setNutritionState(nutritionSavedLabel(savedAt, "Saved on this device only"), "device-only");
      $("nutrition-form-message").textContent = submit
        ? "Preview only—saved on this device, but not sent to a care team."
        : "Preview progress saved on this device only.";
      return;
    }
    const token = sessionStorage.getItem(SESSION_KEY);
    if (!token) throw new Error("Please sign in again before saving.");
    const response = await fetch("/api/patient-portal/nutrition-intake", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (body.saved === true && body.intake) {
      nutritionIntake = body.intake;
      setNutritionState(nutritionSavedLabel(body.savedAt, "Saved to BHW Cloud"), "cloud-saved");
      $("nutrition-form-message").textContent = body.error || "Saved to BHW Cloud; clinician review notification needs another attempt.";
      return;
    }
    if (!response.ok || body.ok !== true || body.readBackVerified !== true) throw new Error(body.error || "Your questionnaire was not saved.");
    nutritionIntake = body.intake;
    setNutritionState(nutritionSavedLabel(body.savedAt, "Saved to BHW Cloud"), "cloud-saved");
    $("nutrition-form-message").textContent = submit
      ? "Submitted for BHW clinician reconciliation. Your answers remain patient-reported until reviewed."
      : "Progress saved to BHW Cloud. You can safely return later.";
  } catch (error) {
    setNutritionState("Not saved", "not-saved");
    $("nutrition-form-message").textContent = error.message || "Your questionnaire was not saved. Please try again.";
  } finally {
    setNutritionBusy(false);
    updateNutritionProgress();
  }
}

function renderBlueprintRelease(healthBlueprint) {
  const release = releasedHealthBlueprint(healthBlueprint);
  const target = $("blueprint-release-status");
  const printTarget = $("released-blueprint-print");
  printTarget.replaceChildren();
  document.querySelectorAll("[data-print-blueprint]").forEach((button) => {
    button.disabled = !release;
    button.setAttribute("aria-disabled", String(!release));
    button.title = release ? "Print the exact provider-approved Blueprint shown in this care space" : "A provider-approved Blueprint has not been released to this care space yet";
  });
  target.replaceChildren();
  target.dataset.state = release ? "released" : "not-released";
  if (!release) {
    target.append(
      node("strong", "", "Released Blueprint not available"),
      node("span", "", "This view may still show earlier clinician-shared portal information. Printing stays locked until Health Core supplies a provider-approved, safety-closed patient release."),
    );
    return;
  }
  const version = Number(release.document?.version);
  target.append(
    node("strong", "", isLocalPreview ? "Synthetic released-Blueprint preview" : "Provider-approved Blueprint released"),
    node("span", "", [
      Number.isFinite(version) ? `Version ${version}` : "",
      release.provenance?.reviewedBy ? `reviewed by ${release.provenance.reviewedBy}` : "",
      readableDate(release.provenance?.reviewedAt || release.document?.generatedAt),
    ].filter(Boolean).join(" · ")),
  );
}

function renderPrintableBlueprint(healthBlueprint) {
  const blueprint = releasedHealthBlueprint(healthBlueprint);
  if (!blueprint) return false;
  const target = $("released-blueprint-print");
  target.replaceChildren();
  const heading = node("header", "blueprint-print-heading");
  heading.append(
    node("p", "eyebrow", "BHW Medical Group · myBHW"),
    node("h1", "", blueprint.document?.title || "My Health Blueprint"),
    node("p", "", blueprint.release?.notice || "Provider-approved patient release"),
  );
  const patient = node("dl", "blueprint-print-patient");
  [
    ["Patient", blueprint.patient?.displayName],
    ["Age", blueprint.patient?.ageDisplay],
    ["Laboratory collection", readableDate(blueprint.patient?.collectionDate)],
    ["Ordering clinician", blueprint.patient?.orderingClinician],
  ].filter(([, value]) => value).forEach(([label, value]) => {
    patient.append(node("dt", "", label), node("dd", "", value));
  });
  target.append(heading, patient);
  const summary = blueprint.healthBlueprint?.onePageTakeaway?.mainStory || blueprint.overview?.mainStory;
  if (summary) target.append(node("p", "blueprint-print-story", summary));
  renderBlueprintDetails(target, blueprint);

  const panels = blueprintLabPanels(blueprint);
  if (panels.length) {
    target.append(node("h2", "", blueprint.document?.companionTitle || "My Integrated Lab Analysis"));
    panels.forEach((panel) => {
      const section = node("section", "blueprint-print-lab-panel");
      section.append(node("h3", "", panel.title));
      if (panel.summary) section.append(node("p", "", panel.summary));
      panel.results.forEach((result) => {
        const item = node("article", "blueprint-print-result");
        item.append(
          node("strong", "", result.name),
          node("span", "", `${result.value}${result.unit ? ` ${result.unit}` : ""}`),
          node("small", "", [result.status, result.labRange ? `Laboratory reference ${result.labRange}` : ""].filter(Boolean).join(" · ")),
        );
        if (result.meaning) item.append(node("p", "", result.meaning));
        section.append(item);
      });
      target.append(section);
    });
  }
  if (blueprint.safety?.emergencyNotice) target.append(node("p", "blueprint-emergency-notice", blueprint.safety.emergencyNotice));
  target.append(node("footer", "blueprint-print-footer", blueprint.provenance?.legalRecordNotice || "BHW Health Core retains the signed clinical artifact and release record."));
  return true;
}

function printReleasedBlueprint() {
  const blueprint = releasedHealthBlueprint(currentDashboard?.healthBlueprint);
  if (!renderPrintableBlueprint(blueprint)) return;
  window.print();
}

const TEEN_LIMITED_NOTE = "For teens, some care stays private between them and their provider, so this view shows part of their record.";
const CHILD_UPDATES_NOTE = "Switch back to your own record to make changes. Updates for your child go through the office for now.";

function renderRecordSwitcher() {
  const target = $("record-switcher");
  if (!target) return;
  const { viewing, records } = portalRecords;
  const proxy = viewing?.accessType === "proxy";
  document.body.dataset.viewing = proxy ? "proxy" : "self";
  target.replaceChildren();
  if (!viewing || (records.length < 2 && !proxy)) {
    target.hidden = true;
    return;
  }
  target.hidden = false;
  const heading = node("p", "eyebrow", "Whose record?");
  const choices = node("div", "record-switcher-choices");
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", "Whose record");
  for (const record of records) {
    const button = node("button", "record-choice", record.accessType === "self" ? `${record.name || "Me"} (me)` : record.name || "Child");
    button.type = "button";
    button.setAttribute("aria-pressed", String(record.key === viewing.key));
    button.addEventListener("click", () => openRecord(record.key));
    choices.append(button);
  }
  target.append(heading, choices);
  if (proxy) {
    const teenNote = viewing.scope === "teen-limited" ? ` ${TEEN_LIMITED_NOTE}` : "";
    const banner = node("p", "record-switcher-banner", `You're viewing ${viewing.name || "your child"}'s record as their parent. ${CHILD_UPDATES_NOTE.replace("Switch back to your own record to make changes. ", "")}${teenNote}`);
    banner.setAttribute("role", "status");
    target.append(banner);
    const self = records.find((record) => record.accessType === "self");
    if (self) {
      const back = node("button", "quiet-action", "Back to my record");
      back.type = "button";
      back.addEventListener("click", () => openRecord(self.key));
      target.append(back);
    }
  }
}

async function openRecord(key) {
  if (key === portalRecords.viewing?.key) return;
  switchPortalRecord(key);
  const target = $("record-switcher");
  target?.setAttribute("aria-busy", "true");
  try {
    renderDashboard(await loadPortalDashboard());
    window.scrollTo({ top: 0 });
  } catch (error) {
    setStatus(error.message || "That record could not be opened.");
  } finally {
    target?.removeAttribute("aria-busy");
  }
}

function renderDashboard(dashboard) {
  currentDashboard = dashboard;
  renderRecordSwitcher();
  const healthBlueprint = releasedHealthBlueprint(dashboard.healthBlueprint);
  currentPlan = blueprintPlanView(healthBlueprint, dashboard.plan);
  document.body.classList.add("portal-open");
  const firstName = patientFirstName(dashboard.patient);
  $("preferred-name").textContent = firstName || "Patient";
  const generated = new Date(dashboard.generatedAt);
  $("updated").textContent = Number.isNaN(generated.getTime()) ? "" : `Blueprint updated ${generated.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`;
  renderPatientProfile(dashboard.patient, dashboard.requests, dashboard.medications, dashboard.supplements);
  renderBlueprintRelease(healthBlueprint);
  renderPrograms(dashboard);
  renderSystems(dashboard);
  renderPlan(currentPlan, healthBlueprint);
  renderTodayPath(currentPlan);
  renderLabs([...returnedLabPanels(dashboard.labReports), ...blueprintLabPanels(healthBlueprint, dashboard.labs)]);
  renderVisitSummaries($('visit-summaries'), dashboard.visitSummaries);
  renderBlueprintTasks($('blueprint-tasks'), dashboard.blueprintTasks);
  renderMedications(dashboard.medications);
  renderRequests(dashboard.requests);
  reflectPersistence();
  $("login-view").hidden = true;
  $("dashboard-view").hidden = false;
  messagingView?.clear();
  messagingView = null;
  if (viewingLinkedChild()) return;
  void loadNutritionIntake();
  messagingView = mountPatientMessages({ root:$('patient-messages'), getToken:()=>sessionStorage.getItem(SESSION_KEY), isPreview:isLocalPreview,
    onExpired:()=>{ sessionStorage.removeItem(SESSION_KEY); $('dashboard-view').hidden=true; $('login-view').hidden=false; } });
}

function openDialog(id) {
  const dialog = $(id);
  if (!dialog) return;
  if (viewingLinkedChild() && ["vitals-dialog", "profile-dialog"].includes(id)) {
    return;
  }
  const status = id === "vitals-dialog" ? $("vitals-status") : null;
  if (id === "vitals-dialog" && (!$("vital-recorded-at").value || ["cloud-saved", "device-only"].includes(status.dataset.state))) {
    const clock = new Date();
    $("vital-recorded-at").value = new Date(clock.getTime() - clock.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }
  if (status && !status.textContent) status.textContent = isLocalPreview ? "Preview only: use synthetic information. Nothing has been saved yet." : "Nothing has been saved yet. Measurements use your secure BHW check-in connection.";
  if (id === "profile-dialog") prepareProfileForm();
  dialog.showModal();
}

function closeDialog(button) {
  button.closest("dialog")?.close();
}

const submitVitals = createVitalsSubmitHandler({
  isPreview: isLocalPreview,
  getProgramId: () => activeProgramId,
  getSessionToken: () => sessionStorage.getItem(SESSION_KEY),
  savePreview: (values) => {
    interactionState.vitals = { ...values, recordedAt: new Date(values.recordedAt || Date.now()).toISOString() };
    persistInteractionState();
    renderRecentSignals();
    return interactionState.updatedAt;
  },
  onSaved: (values, savedAt, reviewConfirmed, recordedAt) => {
    // Cloud readings remain ephemeral in this view; never persist them in
    // the preview browser store or send them to the operations queue.
    interactionState.vitals = { ...values, recordedAt };
    vitalsCloudSave = { savedAt, reviewConfirmed };
    renderRecentSignals();
    reflectPersistence();
  },
});

function identityPayload() {
  const value = $("identity").value.trim();
  return auth.mode === "phone" ? { phone: value } : { email: value.toLowerCase() };
}

async function submitLogin(event) {
  event.preventDefault();
  const button = $("submit-button");
  const identity = $("identity").value.trim();
  const dob = $("dob").value;
  if (auth.mode === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity)) return setStatus("Enter a valid email address.");
  if (auth.mode === "phone" && identity.replace(/\D/g, "").length < 10) return setStatus("Enter a valid mobile number.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return setStatus("Enter your date of birth.");

  button.disabled = true;
  try {
    if (!auth.sent) {
      setStatus("Sending your BHW sign-in code…");
      const response = await fetch("/.netlify/functions/patient-auth", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", portalContract: "google-v1", ...identityPayload(), dob }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The code could not be sent.");
      auth.sent = true;
      auth.methodId = body.methodId || null;
      $("code-field").hidden = false;
      $("mode-button").hidden = true;
      $("identity").readOnly = true;
      $("dob").readOnly = true;
      $("submit-button").textContent = "Open my care space";
      $("code").focus();
      setStatus(body.demo ? "Preview mode: enter any 6 digits." : `Enter the code sent by ${auth.mode === "phone" ? "text." : "email."}`);
      return;
    }

    const code = $("code").value.trim();
    if (!/^\d{6}$/.test(code)) throw new Error("Enter the 6-digit code.");
    setStatus("Opening your private care space…");
    const response = await fetch("/.netlify/functions/patient-auth", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", portalContract: "google-v1", methodId: auth.methodId, code, dob, ...identityPayload() }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.token) throw new Error(body.error || "That code did not match.");
    sessionStorage.setItem(SESSION_KEY, body.token);
    switchPortalRecord("");
    let dashboard;
    try {
      dashboard = await loadPortalDashboard();
    } catch (error) {
      if (await openInviteOnly()) return;
      throw error;
    }
    openRequestedCarePage(dashboard);
  } catch (error) {
    setStatus(error.message || "Please try again.");
  } finally {
    button.disabled = false;
  }
}

function toggleMode() {
  if (auth.sent) return;
  auth.mode = auth.mode === "email" ? "phone" : "email";
  const phone = auth.mode === "phone";
  $("identity-label").textContent = phone ? "Mobile number" : "Email";
  $("identity").type = phone ? "tel" : "email";
  $("identity").autocomplete = phone ? "tel" : "email";
  $("identity").placeholder = phone ? "(410) 555-0123" : "you@example.com";
  $("identity").value = "";
  $("submit-button").textContent = phone ? "Text my code" : "Email my code";
  $("mode-button").textContent = phone ? "Have an email? Use it instead" : "No email? Use a mobile number";
  setStatus("");
}

function signOut() {
  messagingView?.clear();
  sessionStorage.removeItem(SESSION_KEY);
  switchPortalRecord("");
  location.reload();
}

function capturePendingInvite() {
  const url = new URL(location.href);
  const token = url.searchParams.get("invite");
  if (token === null) return false;
  url.searchParams.delete("invite");
  // Take the link token out of the address bar and history right away.
  history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
  if (!INVITE_TOKEN_PATTERN.test(token)) return false;
  sessionStorage.setItem(PENDING_INVITE_KEY, token);
  return true;
}

function showInviteNotice(message, state) {
  const notice = $("invite-notice");
  notice.textContent = message;
  notice.dataset.state = state;
  notice.hidden = false;
}

async function openPendingInvite() {
  const invite = sessionStorage.getItem(PENDING_INVITE_KEY);
  if (!invite || isLocalPreview) return;
  // One try per link: the token leaves this browser before the check runs.
  sessionStorage.removeItem(PENDING_INVITE_KEY);
  try {
    const response = await fetch("/api/patient-portal/invite", {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionStorage.getItem(SESSION_KEY) || ""}`, "Content-Type": "application/json" },
      body: JSON.stringify({ invite }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.ok !== true) throw new Error(body.error || "We couldn't open your link right now.");
    if (!body.usable) {
      showInviteNotice(body.message || "This link has expired or doesn't match this account.", "unusable");
      return false;
    }
    if (body.destination === "nutrition-intelligence") {
      showInviteNotice("Your care team sent you the nutrition questionnaire. It's below, and you can save and finish later.", "usable");
      const section = $("nutrition-intelligence");
      section.scrollIntoView({ block: "start" });
      $("nutrition-intelligence-title").setAttribute("tabindex", "-1");
      $("nutrition-intelligence-title").focus({ preventScroll: true });
      return true;
    }
    return false;
  } catch (error) {
    showInviteNotice(error.message || "We couldn't open your link right now.", "unusable");
    return false;
  }
}

// When the rest of the care space can't load yet, a care-team link to the
// nutrition questionnaire still opens on its own. The server checks the link
// against the signed-in patient first; nothing else of the care space shows.
async function openInviteOnly() {
  if (isLocalPreview || !sessionStorage.getItem(PENDING_INVITE_KEY) || !sessionStorage.getItem(SESSION_KEY)) return false;
  document.body.classList.add("portal-open", "invite-only");
  $("login-view").hidden = true;
  $("dashboard-view").hidden = false;
  const opened = await openPendingInvite();
  $("nutrition-intelligence").hidden = !opened;
  if (opened) void loadNutritionIntake();
  return true;
}

function openRequestedCarePage(dashboard) {
  // Only this fixed internal destination is accepted; never redirect to arbitrary query URLs.
  const requested = new URLSearchParams(location.search).get("next") || "";
  if (requested === "care-card") {
    location.replace('/bhw-care-card.html');
    return;
  }
  const checkinProgram = requested.match(/^checkin-(primary|mind|charmed|flow)$/)?.[1];
  if (checkinProgram) {
    location.replace(`/bhw-checkin.html?program=${encodeURIComponent(checkinProgram)}&return=portal`);
    return;
  }
  renderDashboard(dashboard);
  void openPendingInvite();
}

$("login-form").addEventListener("submit", submitLogin);
$("mode-button").addEventListener("click", toggleMode);
$("signout-button").addEventListener("click", signOut);
$("vitals-form").addEventListener("submit", (event) => {
  if (viewingLinkedChild()) {
    event.preventDefault();
    $("vitals-status").textContent = CHILD_UPDATES_NOTE;
    return;
  }
  return submitVitals(event);
});
$("profile-form").addEventListener("submit", submitProfileChanges);
$("nutrition-questionnaire").addEventListener("input", () => {
  if (!nutritionQuestionnaire) return;
  updateNutritionQuestionnaireVisibility($("nutrition-questionnaire"), nutritionQuestionnaire);
  updateNutritionProgress();
});
$("nutrition-questionnaire").addEventListener("change", () => {
  if (!nutritionQuestionnaire) return;
  updateNutritionQuestionnaireVisibility($("nutrition-questionnaire"), nutritionQuestionnaire);
  updateNutritionProgress();
});
$("nutrition-questionnaire").addEventListener("click", (event) => {
  if (nutritionQuestionnaire && handleNutritionQuestionnaireAction(event, $("nutrition-questionnaire"), nutritionQuestionnaire)) updateNutritionProgress();
});
$("nutrition-save-button").addEventListener("click", () => saveNutritionIntake("save-progress"));
$("nutrition-submit-button").addEventListener("click", () => saveNutritionIntake("submit"));
document.querySelectorAll("[data-print-blueprint]").forEach((button) => button.addEventListener("click", printReleasedBlueprint));
document.querySelectorAll("[data-open-dialog]").forEach((button) => button.addEventListener("click", () => openDialog(button.dataset.openDialog)));
document.querySelectorAll("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => closeDialog(button)));
let areaResizeFrame = 0;
window.addEventListener("resize", () => {
  window.cancelAnimationFrame(areaResizeFrame);
  areaResizeFrame = window.requestAnimationFrame(placeAreaMarkers);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && atlasPopoverOpen) closeAtlasPopover(true);
});

const hasPendingInvite = capturePendingInvite();

if (isLocalPreview) {
  loadPortalDashboard().then(renderDashboard);
} else if (sessionStorage.getItem(SESSION_KEY)) {
  setStatus("Opening your private care space…");
  loadPortalDashboard().then(openRequestedCarePage).catch(async (error) => {
    if (sessionStorage.getItem(SESSION_KEY) && await openInviteOnly()) return;
    sessionStorage.removeItem(SESSION_KEY);
    setStatus(error.message || "Please sign in again.");
  });
}
if (hasPendingInvite && !isLocalPreview && !sessionStorage.getItem(SESSION_KEY)) {
  setStatus("Sign in to open what your care team sent you.");
}
