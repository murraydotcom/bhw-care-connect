import { PROGRAMS, SYSTEMS } from "./page-registry.mjs?v=interactive-atlas-1";

export const SESSION_KEY = "bhw_pt_session";
// Which record a parent is viewing: "self" or an opaque parent-link key.
export const RECORD_KEY = "bhw_pt_record";

const isLocalHost = ["localhost", "127.0.0.1"].includes(location.hostname);
const isNetlifyDraftHost = /^[a-z0-9-]+--bhw-care-connect\.netlify\.app$/i.test(location.hostname);

export const isLocalPreview = new URLSearchParams(location.search).get("preview") === "1"
  && (isLocalHost || isNetlifyDraftHost);

export function patientHref(path, id) {
  const url = new URL(path, location.origin);
  if (id) url.searchParams.set("id", id);
  if (isLocalPreview) url.searchParams.set("preview", "1");
  return `${url.pathname}${url.search}`;
}

function previewHealthBlueprint() {
  return {
    schemaVersion: "bhw.patient-health-blueprint.v1",
    document: {
      documentId: "SYN-PREVIEW-BLUEPRINT-0000",
      title: "My Health Blueprint",
      companionTitle: "My Integrated Lab Analysis",
      version: 1,
      generatedAt: "2026-09-20T15:00:00.000Z",
      clinicalOwner: "BHW Health Core",
      projectionTarget: "BHW Care Connect",
    },
    release: {
      status: "patient-shared",
      clinicalReviewStatus: "provider-approved",
      patientShareAuthorized: true,
      criticalSafetyClosed: true,
      signedContentHash: "0".repeat(64),
      notice: "Synthetic preview only. This is not a clinical record or patient instruction.",
      requiredForPatientRelease: [],
    },
    patient: {
      displayName: "Synthetic Patient",
      preferredName: "Synthetic",
      ageDisplay: "40 years",
      collectionDate: "2026-09-18",
      orderingClinician: "Synthetic Provider, CRNP",
      mainConcern: "This synthetic example connects energy, blood pressure, movement, recovery, and cardiovascular follow-up.",
      healthGoal: "Improve day-to-day energy and movement consistency.",
    },
    safety: {
      emergencyNotice: "Call 911 or seek urgent care for severe chest pain, trouble breathing, fainting, new weakness, confusion, uncontrolled bleeding, or another emergency.",
      medicationNotice: "Do not start, stop, or change a prescription based only on this page. Confirm medication changes with the prescribing clinician.",
      supplementNotice: "Supplements can interact with prescriptions and health conditions. Use only the product and dose reviewed by your care team.",
    },
    overview: {
      mainStory: "This synthetic Blueprint shows how Care Connect presents an exact provider-released plan. The example connects cardiovascular risk, kidney function, daily movement, and follow-up without treating one result in isolation.",
      patientGoals: ["Improve day-to-day energy.", "Build a sustainable movement routine."],
      whatMattersMost: [
        {
          level: "important",
          title: "Review cardiovascular risk as a pattern",
          summary: "Apolipoprotein B is interpreted alongside blood pressure, history, and the rest of the synthetic risk profile.",
          whyItMatters: "A single result does not determine the treatment plan.",
        },
        {
          level: "reassuring",
          title: "Kidney filtration is stable in this example",
          summary: "The synthetic eGFR supports the current blood-pressure and medication-safety review.",
          whyItMatters: "Kidney function is reviewed with blood pressure, fluid balance, and medication choices.",
        },
      ],
    },
    healthBlueprint: {
      // Provider-picked body-map areas, signed with the Blueprint. Made-up test values only.
      bodyMap: {
        version: 1,
        areas: [
          {
            areaId: "pancreas",
            side: "both",
            label: "Pancreas",
            goal: "Bring your A1c under 5.7% by your spring recheck.",
            labs: [
              { testName: "Hemoglobin A1c", value: 6.1, valueText: "", unit: "%", collectedAt: "2026-11-20", status: "needs-support", target: "Under 5.7%" },
              { testName: "Fasting glucose", value: 104, valueText: "", unit: "mg/dL", collectedAt: "2026-11-20", status: "needs-support", target: "70 to 99 mg/dL" },
            ],
          },
          {
            areaId: "heart",
            side: "both",
            label: "Heart",
            goal: "Lower your LDL with food and movement changes before your next lab draw.",
            labs: [
              { testName: "LDL cholesterol", value: 142, valueText: "", unit: "mg/dL", collectedAt: "2026-11-20", status: "needs-support", target: "Under 100 mg/dL" },
            ],
          },
          {
            areaId: "knees",
            side: "left",
            label: "Left knee",
            goal: "Walk 10 minutes after lunch without knee pain.",
            labs: [
              { testName: "Vitamin D, 25-hydroxy", value: 24, valueText: "", unit: "ng/mL", collectedAt: "2026-11-20", status: "needs-support", target: "50 to 80 ng/mL" },
            ],
          },
        ],
      },
      topPriorities: [
        { rank: 1, title: "Keep blood pressure in the shared target range", detail: "Use the clinician-reviewed home-reading technique and bring the trend to follow-up." },
        { rank: 2, title: "Build movement gradually", detail: "Advance only after the current interval is tolerated within the shared symptom limit." },
      ],
      stagedPlan: [{
        window: "This week",
        status: "Foundation",
        actions: ["Take medication as directed.", "Complete a 10-minute walk after lunch.", "Bring home readings to the next visit."],
        whyNow: "This synthetic stage starts with a small number of measurable actions.",
      }],
      careSections: [{
        title: "Movement and cardiovascular support",
        goal: "Build a repeatable routine without exceeding the clinician-shared symptom limit.",
        recommendations: ["Use the current 10-minute movement interval.", "Track tolerance and recovery."],
        safety: "New or worsening chest pain, fainting, severe shortness of breath, or neurologic symptoms need prompt evaluation.",
      }],
      trackingPlan: [{ measure: "Home blood-pressure pattern", method: "Use the reviewed technique and record the trend.", cadence: "As documented", owner: "Patient and BHW care team" }],
      repeatTesting: [{ test: "Provider-selected cardiovascular and kidney markers", why: "Review change over time.", when: "At the provider-approved interval", preparation: "Recommendation only; this Blueprint does not create a laboratory order." }],
      onePageTakeaway: {
        mainStory: "This synthetic Blueprint connects cardiovascular risk, kidney function, medication consistency, gradual movement, and follow-up.",
        doNow: ["Take medication as directed.", "Complete a 10-minute walk after lunch.", "Bring home readings to the next visit."],
        doNext: ["Review the blood-pressure and movement trends."],
        keepDoing: ["Use the shared home-reading technique."],
        followUp: "Review progress with the synthetic care team.",
      },
    },
    labAnalysis: {
      intro: "Synthetic provider-approved results and patient-facing explanations.",
      panels: [{
        id: "synthetic-cardiorenal",
        title: "Cardiovascular and kidney pattern",
        status: "Reviewed",
        summary: "These synthetic results are considered together with blood pressure, medication safety, and the care plan.",
        results: [
          { observationId: "SYN-APOB", name: "Apolipoprotein B", value: "92", unit: "mg/dL", labRange: "Individualized by risk", status: "Monitor", trend: "Not separately documented in this synthetic release", meaning: "This synthetic result is followed as part of the overall atherogenic-particle and cardiovascular-risk pattern, not interpreted alone." },
          { observationId: "SYN-EGFR", name: "Estimated GFR", value: "88", unit: "mL/min/1.73 m²", labRange: "Trend with clinical context", status: "Stable", trend: "Stable in this synthetic example", meaning: "This synthetic result is included because kidney filtration, fluid balance, blood pressure, and medication safety are reviewed together." },
        ],
      }],
      patternCrossChecks: [],
      bodyConnections: [],
    },
    followUp: {
      monitor: ["Home blood-pressure pattern", "Movement tolerance"],
      contactSooner: ["Contact the care team for new or worsening symptoms or difficulty tolerating the plan."],
      careTeam: "BHW Medical Group",
      contact: "Use the approved BHW Care Connect message or phone pathway.",
      nextReview: "2026-10-20",
    },
    provenance: {
      reviewedBy: "Synthetic Provider, CRNP",
      reviewedAt: "2026-09-20T14:00:00.000Z",
      legalRecordNotice: "Synthetic preview only. BHW Health Core retains the signed clinical artifact and auditable release record for real releases.",
    },
  };
}

export function previewDashboard() {
  return {
    schemaVersion: "bhw.patient-portal.v1",
    generatedAt: new Date().toISOString(),
    patient: {
      preferredName: "Synthetic",
      firstName: "Synthetic",
      lastName: "Patient",
      bhwPatientId: "BHW0000",
      dateOfBirth: "1986-01-01",
      sexAtBirth: "Not specified",
      genderIdentity: "Not specified",
      pronouns: "Not specified",
      preferredLanguage: "English",
      phone: "(410) 555-0000",
      email: "synthetic.patient@example.test",
      address: "Synthetic address · Baltimore, MD 21218",
      insurance: [{
        payerName: "Synthetic Health Plan",
        planName: "Synthetic PPO",
        memberId: "SYNTHETIC-MEMBER-0000",
        groupNumber: "SYNTHETIC-GROUP",
        subscriberRelationship: "Self",
        effectiveDate: "2026-01-01",
        status: "Active",
      }],
      anatomyDisplay: "neutral",
      programs: PROGRAMS.map(({ id }) => id),
      allergies: [{ substance: "Penicillin (synthetic)", reaction: "Rash", severity: "Moderate", status: "Active" }],
      intolerances: [{ substance: "Lactose (synthetic)", reaction: "Digestive discomfort", severity: "Mild", status: "Active" }],
      specialists: [
        { name: "Synthetic Cardiology Team", specialty: "Cardiology", organization: "BHW synthetic network", status: "Active" },
        { name: "Synthetic Sleep Team", specialty: "Sleep medicine", organization: "BHW synthetic network", status: "Consulting" },
      ],
      verification: {
        schemaVersion: "bhw.patient-profile-verification.v1",
        overallStatus: "verified",
        clinicianReviewRequired: false,
        lastVerifiedAt: "2026-08-20T12:00:00.000Z",
        fields: {
          legalFirstName: "verified",
          legalLastName: "verified",
          preferredName: "verified",
          dateOfBirth: "verified",
          sexAtBirth: "verified",
          genderIdentity: "verified",
          pronouns: "verified",
          preferredLanguage: "verified",
          phone: "verified",
          email: "verified",
          address: "verified",
          insurance: "verified",
          allergies: "verified",
          intolerances: "verified",
          medications: "verified",
          supplements: "verified",
          specialists: "verified",
        },
      },
    },
    plan: {
      status: "ready-to-share",
      summary: "Your blood-pressure pattern is moving in the right direction. This week, your Blueprint connects medication consistency, gradual movement, recovery, and cardiovascular follow-up instead of treating each piece separately.",
      today: ["Take your medication as directed.", "Complete a 10-minute walk after lunch.", "Bring your home readings to your next visit."],
      priorities: ["Keep blood pressure in your target range.", "Build a consistent movement routine."],
      systems: [
        ...SYSTEMS.map((entry, index) => ({
          id: entry.id,
          label: entry.shortName,
          status: index === 0 ? "improving" : index === 1 ? "steady" : "shared",
          summary: index === 0
            ? "Your synthetic care team is watching blood-pressure patterns, exercise tolerance, and small-vessel health."
            : `Your synthetic Blueprint includes a clinician-shared ${entry.shortName.toLowerCase()} focus.`,
          focus: index === 0
            ? ["Review home blood-pressure technique", "Build gradual aerobic and resistance activity", "Discuss cardiovascular risk markers at follow-up"]
            : ["Review the patient-specific plan with your BHW care team", "Track the symptoms or measures your clinician selected"],
        })),
        {
          id: "renal-urinary",
          label: "Kidneys & urinary",
          eyebrow: "Renal / urinary",
          reviewStatus: "approved",
          status: "shared",
          summary: "Your clinician added kidney function and fluid balance because they influence blood pressure and medication decisions.",
          programContext: {
            "primary-care": "Kidney function, urine findings, fluid and electrolyte balance, blood-pressure regulation, and medication safety.",
            flow: "Kidney control of blood volume, sodium, fluid balance, blood pressure, and the safety of vascular interventions.",
          },
        },
      ],
    },
    blueprintMapping: {
      status: "clinician-reviewed",
      completedAt: new Date().toISOString(),
      items: [
        {
          id: "bp-pattern",
          reviewStatus: "approved",
          visibleToPatient: true,
          kind: "measurement",
          label: "Home blood-pressure pattern",
          status: "improving",
          primarySystemId: "cardiovascular",
          relatedSystemIds: ["renal-urinary", "neurological"],
          programIds: ["primary-care", "flow"],
          markers: { cardiovascular: { x: 46, y: 31 }, neurological: { x: 48, y: 18 } },
          physiologicalConnection: "Blood pressure reflects the interaction between the heart, blood vessels, kidneys, nervous system, medications, activity, and fluid balance.",
          intervention: "Continue the clinician-directed home-reading plan.",
          interventionDetail: "The trend—not one isolated number—is what your care team is using to adjust the Blueprint.",
          destination: "care-team-update",
        },
        {
          id: "standing-lightheadedness",
          reviewStatus: "approved",
          visibleToPatient: true,
          kind: "symptom",
          label: "Lightheadedness when standing",
          status: "monitoring",
          primarySystemId: "cardiovascular",
          relatedSystemIds: ["neurological", "musculoskeletal"],
          programIds: ["flow"],
          markers: { cardiovascular: { x: 65, y: 24 }, neurological: { x: 64, y: 18 }, musculoskeletal: { x: 67, y: 68 } },
          physiologicalConnection: "Standing shifts blood toward the legs. Vascular tone, heart rate, circulating volume, the calf-muscle pump, and autonomic signaling work together to preserve brain perfusion.",
          intervention: "Hydration, clinician-directed sodium guidance, standing readings, and graded recumbent movement.",
          interventionDetail: "Your symptom and measurement trends determine whether the intervention is helping.",
          destination: "care-team-update",
        },
        {
          id: "movement-tolerance",
          reviewStatus: "approved",
          visibleToPatient: true,
          kind: "intervention",
          label: "Gradual movement tolerance",
          status: "active",
          primarySystemId: "musculoskeletal",
          relatedSystemIds: ["cardiovascular", "respiratory"],
          programIds: ["primary-care", "flow"],
          markers: { musculoskeletal: { x: 39, y: 67 }, cardiovascular: { x: 37, y: 67 }, respiratory: { x: 38, y: 39 } },
          physiologicalConnection: "Muscle contraction supports venous return while gradual activity helps the cardiovascular and respiratory systems adapt without exceeding the clinician-set symptom limit.",
          intervention: "Complete the current 10-minute movement interval if symptoms remain within the shared limit.",
          interventionDetail: "The plan advances only after the current level is tolerated.",
        },
        {
          id: "brain-fog-standing",
          reviewStatus: "approved",
          visibleToPatient: true,
          kind: "symptom",
          label: "Brain fog after standing",
          status: "monitoring",
          primarySystemId: "neurological",
          relatedSystemIds: ["cardiovascular"],
          programIds: ["flow"],
          markers: { neurological: { x: 46, y: 17 }, cardiovascular: { x: 45, y: 18 } },
          physiologicalConnection: "The neurological symptoms are being interpreted alongside standing blood pressure, heart rate, vascular tone, and cerebral blood-flow demands rather than as an isolated complaint.",
          intervention: "Pair symptom timing with the standing-reading series.",
          interventionDetail: "That pairing helps the care team see whether symptoms and physiology change together.",
        },
        {
          id: "task-initiation",
          reviewStatus: "approved",
          visibleToPatient: true,
          kind: "symptom",
          label: "Task initiation becomes harder with fatigue",
          status: "shared",
          primarySystemId: "neurological",
          relatedSystemIds: ["endocrine"],
          programIds: ["charmed-minds"],
          markers: { neurological: { x: 60, y: 20 }, endocrine: { x: 59, y: 29 } },
          physiologicalConnection: "Executive function depends on cognitive energy, working memory, sleep, sensory load, and the ability to make the first action visible.",
          intervention: "Use a written next action and a three-minute visible start.",
          interventionDetail: "This supports initiation without treating a neurodivergent processing pattern as a motivation problem.",
        },
        {
          id: "sleep-mood-energy",
          reviewStatus: "approved",
          visibleToPatient: true,
          kind: "symptom",
          label: "Sleep disruption changes mood and energy",
          status: "active",
          primarySystemId: "neurological",
          relatedSystemIds: ["endocrine", "respiratory"],
          programIds: ["mind-mood"],
          markers: { neurological: { x: 37, y: 20 }, endocrine: { x: 37, y: 29 }, respiratory: { x: 38, y: 33 } },
          physiologicalConnection: "Sleep timing, breathing, stress-hormone rhythms, medication response, and mood symptoms are being reviewed as one connected pattern.",
          intervention: "Track sleep timing with the daily mood and energy check-in.",
          interventionDetail: "Your care team can compare those patterns before changing the plan.",
          destination: "medication-request",
        },
        {
          id: "kidney-bp-link",
          reviewStatus: "approved",
          visibleToPatient: true,
          kind: "lab",
          label: "Kidney function in the blood-pressure plan",
          status: "steady",
          primarySystemId: "renal-urinary",
          relatedSystemIds: ["cardiovascular"],
          programIds: ["primary-care", "flow"],
          physiologicalConnection: "The kidneys influence sodium, fluid balance, vascular signaling, and blood pressure while also determining the safety of several medication choices.",
          intervention: "Continue trend review with blood pressure and medication monitoring.",
          destination: "lab",
        },
      ],
    },
    healthBlueprint: previewHealthBlueprint(),
    labs: [
      {
        id: "synthetic-apob",
        name: "Apolipoprotein B",
        value: "92",
        unit: "mg/dL",
        referenceRange: "individualized by risk",
        status: "monitoring",
        interpretation: {
          summary: "This synthetic result is being followed as part of the overall atherogenic-particle and cardiovascular-risk pattern, not interpreted alone.",
          connection: "Health360 will supply the individualized interpretation; the patient portal displays the clinician-shared explanation and its connected systems.",
        },
      },
      {
        id: "synthetic-egfr",
        name: "Estimated GFR",
        value: "88",
        unit: "mL/min/1.73 m²",
        referenceRange: "trend with clinical context",
        status: "steady",
        interpretation: {
          summary: "This synthetic result is included because kidney filtration, fluid balance, blood pressure, and medication safety are being reviewed together.",
          connection: "The completed Blueprint maps it primarily to the renal system and secondarily to cardiovascular care.",
        },
      },
    ],
    medications: [
      {
        name: "Synthetic medication",
        clinicalStatus: "active",
        instructions: "Take one tablet each morning as directed.",
        request: { status: "sent-to-pharmacy", message: "Your synthetic refill request was reviewed and sent to the pharmacy." },
      },
    ],
    supplements: [{
      name: "Synthetic vitamin D",
      dose: "1 synthetic tablet",
      frequency: "Daily",
      clinicalStatus: "active",
      instructions: "Patient-reported synthetic supplement for portal testing.",
    }],
    requests: [{
      type: "referral",
      status: "referral-sent",
      message: "Your synthetic cardiology referral was sent. This does not mean an appointment is scheduled.",
      destinationName: "Synthetic Cardiology Team",
      specialty: "Cardiology",
      organization: "BHW synthetic network",
      phone: "(410) 555-0100",
      statusChangedAt: "2026-08-20T14:00:00.000Z",
    }],
  };
}

let dashboardPromise;

// The records this sign-in may view, and which one is on screen.
export const portalRecords = { viewing: null, records: [] };

function storedRecordKey() {
  const key = sessionStorage.getItem(RECORD_KEY) || "";
  return key === "self" || /^GL-[a-f0-9]{12}$/.test(key) ? key : "";
}

export function viewingLinkedChild() {
  return portalRecords.viewing?.accessType === "proxy" || /^GL-/.test(storedRecordKey());
}

export function switchPortalRecord(key) {
  if (key === "self" || /^GL-[a-f0-9]{12}$/.test(String(key || ""))) sessionStorage.setItem(RECORD_KEY, key);
  else sessionStorage.removeItem(RECORD_KEY);
  dashboardPromise = null;
}

// Made-up family for the preview only: the synthetic patient and one synthetic child.
const PREVIEW_CHILD_KEY = "GL-000000000000";
function previewRecords(key) {
  const records = [
    { key: "self", name: "Synthetic", accessType: "self" },
    { key: PREVIEW_CHILD_KEY, name: "Synthetic Child", accessType: "proxy", relationship: "parent" },
  ];
  const viewing = records.find((record) => record.key === key) || records[0];
  return { viewing, records };
}

export function previewChildDashboard() {
  const dashboard = previewDashboard();
  return {
    ...dashboard,
    patient: {
      ...dashboard.patient,
      preferredName: "Synthetic Child",
      firstName: "Synthetic Child",
      lastName: "Patient",
      bhwPatientId: "BHW0000",
      dateOfBirth: "2018-05-01",
      email: "",
      phone: "",
      insurance: (dashboard.patient.insurance || []).map((plan) => ({ ...plan, subscriberRelationship: "Child" })),
    },
    healthBlueprint: null,
    plan: null,
    labs: [],
    labReports: [],
    medications: [],
    supplements: [],
    requests: [],
  };
}

async function fetchDashboard(token, key) {
  const url = key ? `/api/patient-portal/dashboard?record=${encodeURIComponent(key)}` : "/api/patient-portal/dashboard";
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

export async function loadPortalDashboard() {
  if (dashboardPromise) return dashboardPromise;
  dashboardPromise = (async () => {
    if (isLocalPreview) {
      const choice = previewRecords(storedRecordKey());
      Object.assign(portalRecords, choice);
      return choice.viewing.accessType === "proxy" ? previewChildDashboard() : previewDashboard();
    }
    const token = sessionStorage.getItem(SESSION_KEY);
    if (!token) throw new Error("SIGN_IN_REQUIRED");
    const key = storedRecordKey();
    let { response, body } = await fetchDashboard(token, key);
    if (key && (response.status === 403 || response.status === 400)) {
      // The chosen record is no longer available (for example, a link ended).
      sessionStorage.removeItem(RECORD_KEY);
      ({ response, body } = await fetchDashboard(token, ""));
    }
    if (!response.ok || !body.dashboard) {
      if (response.status === 401 || response.status === 403) sessionStorage.removeItem(SESSION_KEY);
      throw new Error(body.error || "The care space could not be loaded.");
    }
    portalRecords.viewing = body.viewing || { key: "self", name: "", accessType: "self" };
    portalRecords.records = Array.isArray(body.records) ? body.records : [portalRecords.viewing];
    return body.dashboard;
  })();
  try {
    return await dashboardPromise;
  } catch (error) {
    dashboardPromise = null;
    throw error;
  }
}

export function formatStatus(value) {
  const labels = {
    active: "Active", "on-hold": "On hold", stopped: "Stopped", completed: "Completed",
    cancelled: "Cancelled", unknown: "Confirm with care team", received: "Received",
    "clinical-review": "Clinical review", "needs-information": "Needs information",
    "waiting-on-payer": "Waiting on insurance", "sent-to-pharmacy": "Sent to pharmacy",
    ready: "Ready", improving: "Improving", steady: "Steady", shared: "Shared", monitoring: "Monitoring",
    "needs-attention": "Needs attention", "not-assessed": "Not assessed",
  };
  return labels[value] || String(value || "Update").replaceAll("-", " ");
}

export function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
