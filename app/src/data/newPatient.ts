/**
 * Content for the New Patients page. The insurance lists are the practice's
 * real accepted-plans sheet. FORMS is a PLACEHOLDER list — wire each to a real
 * PDF (or an online form) when the documents are ready.
 */

export const STEPS = [
  {
    num: '01',
    title: 'Reach out',
    body: "Call us or use Just Ask to tell us what you need. We'll help you pick the right program and book your first visit.",
  },
  {
    num: '02',
    title: 'Insurance & coverage',
    body: 'Share your insurance and we’ll verify it before your visit. Paying out of pocket? Ask about our sliding-fee discount.',
  },
  {
    num: '03',
    title: 'Your first visit',
    body: 'Bring the essentials below, and plan for about an hour so we can get the full picture.',
  },
] as const

/** What to bring to a first visit. */
export const WHAT_TO_BRING = [
  'A photo ID (driver’s license or state ID)',
  'Your insurance card(s)',
  'A list of your current medications and doses — or bring the bottles',
  'The names of your current doctors and your pharmacy',
  'Any recent test results or records you already have',
  'Your copay, if your plan has one',
  'For a minor: a parent or legal guardian',
] as const

/** First-visit prep tips. */
export const FIRST_VISIT_PREP = [
  'Arrive about 15 minutes early to finish paperwork — or fill your forms out ahead of time.',
  'Plan for roughly an hour for your first appointment.',
  'For a telehealth visit, test your camera and mic and find a quiet, private spot.',
  'Jot down your questions and your main concern so nothing gets missed.',
  'You’re welcome to bring someone with you.',
] as const

/**
 * New-patient paperwork. The packet is the practice's printable PDF
 * (BHW_Packet_EN_PRINT, Nov 23 2026 edition, blank form). Entries without an
 * `href` render as "coming soon".
 */
export interface PatientForm {
  label: string
  note: string
  href?: string
}

export const NEW_PATIENT_PACKET_HREF = '/forms/BHW-New-Patient-Packet.pdf'
/** Spanish edition of the same packet (BHW_Packet_ES_PRINT, Nov 23 2026). */
export const NEW_PATIENT_PACKET_ES_HREF = '/forms/BHW-Paquete-Nuevos-Pacientes-ES.pdf'
/** Built from Appendix G of the Policy Appendix Forms (controlled draft, Nov 18 2026). */
export const RELEASE_OF_INFO_HREF = '/forms/BHW-Release-of-Information.pdf'

export const FORMS: PatientForm[] = [
  {
    label: 'New patient packet (PDF, 17 pages)',
    note: 'Registration and insurance, our privacy notice, consents, office policies, and your medical history.',
    href: NEW_PATIENT_PACKET_HREF,
  },
  {
    label: 'Paquete para nuevos pacientes, en español (PDF, 18 páginas)',
    note: 'El mismo paquete en español: registro y seguro, aviso de privacidad, consentimientos, políticas e historial médico.',
    href: NEW_PATIENT_PACKET_ES_HREF,
  },
  {
    label: 'Authorization to release records (PDF, 1 page)',
    note: 'Lets your previous providers send your records to us, or lets us share yours with someone you choose.',
    href: RELEASE_OF_INFO_HREF,
  },
  {
    label: 'Sliding-fee discount application',
    note: 'Only if you’re paying out of pocket and want to apply.',
  },
]

/** From the practice's "We accept the following insurance plans" sheet. */
export const PLANS_ACCEPTED = [
  'Maryland Medicaid',
  'Maryland Medicare',
  'UnitedHealthcare — Community Health Plan',
  'UnitedHealthcare — Commercial',
  'CareFirst — Commercial (BlueCross BlueShield)',
  'CareFirst — Community Health Plan & Medicare Advantage',
  'Humana',
  'Alterwood Advantage',
  'Aetna Medicare Advantage',
  'Maryland Physicians Care',
  'Cigna Healthcare',
] as const

