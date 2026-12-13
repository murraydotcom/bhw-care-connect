// The public Care Connect hub must never tell a patient something happened
// when it did not: no false "sent", no "open now" at midnight, no sample
// announcements on the live site, and no links into design prototypes.
// Synthetic data only.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("office status follows the posted hours in Baltimore time", async () => {
  const { officeStatus } = await import("../app/src/data/contact.ts");
  const at = (iso) => officeStatus(new Date(iso));
  assert.equal(at("2026-12-02T15:00:00Z"), "Open now · until 4:00"); // Wed 10:00 ET
  assert.equal(at("2026-12-02T14:15:00Z"), "Opens today at 9:30"); // Wed 9:15 AM ET
  assert.equal(at("2026-12-02T21:30:00Z"), "Closed now · opens tomorrow 9:30"); // Wed 4:30 PM ET
  assert.equal(at("2026-12-04T19:00:00Z"), "Open now · until 4:00"); // Fri 2:00 PM ET
  assert.equal(at("2026-12-04T21:30:00Z"), "Closed now · opens Mon 9:30"); // Fri 4:30 PM ET
  assert.equal(at("2026-12-06T15:00:00Z"), "Closed now · opens tomorrow 9:30"); // Sun
  assert.equal(at("2026-12-07T12:00:00Z"), "Opens today at 9:30"); // Mon 7:00 AM ET
  assert.equal(at("2026-07-06T20:15:00Z"), "Closed now · opens tomorrow 9:30"); // Mon 4:15 PM EDT
  const { CONTACT } = await import("../app/src/data/contact.ts");
  assert.equal(CONTACT.hours, "Mon–Fri 9:30–4:00"); // New Patient Packet hours
  assert.equal(CONTACT.afterHoursPhoneHref, "tel:+12409368216"); // BHW Urgent Line
});

test("program links never point at the legacy design-prototype pages when the secure portal is on", async () => {
  const [contact, programs, footer, cards] = await Promise.all([
    read("../app/src/data/contact.ts"),
    read("../app/src/data/programs.ts"),
    read("../app/src/components/SiteFooter.tsx"),
    read("../app/src/components/ProgramCards.tsx"),
  ]);
  assert.match(contact, /\/patient\/program\/\?id=\$\{encodeURIComponent\(portalId\)\}/);
  for (const id of ["primary-care", "mind-mood", "charmed-minds", "flow"]) {
    assert.match(programs, new RegExp(`programPageUrl\\('${id}'`));
  }
  assert.doesNotMatch(footer, /bhw-[a-z-]+\.html/);
  assert.match(footer, /PROGRAMS\.map/);
  assert.match(cards, /Patients: open your program page/);
});

test("sample announcements and a fixed open sign stay out of the live site", async () => {
  const [contact, masthead] = await Promise.all([
    read("../app/src/data/contact.ts"),
    read("../app/src/components/Masthead.tsx"),
  ]);
  assert.match(masthead, /import\.meta\.env\.DEV \? NEWS : \[\]/);
  assert.doesNotMatch(contact, /openStatus: 'Open now/);
  assert.doesNotMatch(contact, /updated Jul 30/);
});

test("Tell us you were seen goes through the patient-request intake on the clinical queue", async () => {
  const { submitVisitNotice, visitNoticeSummary } = await import("../app/src/lib/submit.ts");
  const previousFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true, reference: "REQ-SYN-0001" }), { status: 200 });
  };
  try {
    const receipt = await submitVisitNotice({
      submissionId: "care-connect:synthetic-visit-0001",
      name: "Test Patient",
      dob: "01/01/1970",
      place: "Urgent care",
      when: "Yesterday",
      note: "Synthetic test note",
      submittedAt: "2026-12-02T12:00:00.000Z",
    });
    assert.equal(receipt.reference, "REQ-SYN-0001");
  } finally {
    globalThis.fetch = previousFetch;
  }
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/patient-requests");
  assert.equal(calls[0].body.route, "clinical");
  assert.equal(calls[0].body.submissionId, "care-connect:synthetic-visit-0001");
  assert.equal(calls[0].body.name, "Test Patient");
  assert.equal(calls[0].body.dob, "01/01/1970");
  assert.match(calls[0].body.summary, /^Transition of care/);
  assert.match(calls[0].body.summary, /Where: Urgent care\. When: Yesterday\. Patient note: Synthetic test note/);
  assert.equal(
    visitNoticeSummary({ place: "", when: "", note: " " }),
    "Transition of care: patient reports being seen outside BHW (Tell us you were seen). Where: not given. When: not given. Patient note: none",
  );
});

test("visit notice and review forms fail closed instead of faking a receipt", async () => {
  const [submit, form] = await Promise.all([
    read("../app/src/lib/submit.ts"),
    read("../app/src/components/TellUsYouWereSeen.tsx"),
  ]);
  assert.doesNotMatch(submit, /settle\(null\)/);
  const review = submit.slice(submit.indexOf("export async function submitReview"));
  assert.match(review, /if \(!import\.meta\.env\.DEV\) throw error/);
  assert.match(form, /!name\.trim\(\) \|\| !dob\.trim\(\) \|\| !place/);
  assert.match(form, /useState\(createTriageSubmissionId\)/);
});
