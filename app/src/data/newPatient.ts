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
  /** Optional fill-on-screen version of the same form. */
  fillHref?: string
}

export const NEW_PATIENT_PACKET_HREF = '/forms/BHW-New-Patient-Packet.pdf'
/** Spanish edition of the same packet (BHW_Packet_ES_PRINT, Nov 23 2026). */
export const NEW_PATIENT_PACKET_ES_HREF = '/forms/BHW-Paquete-Nuevos-Pacientes-ES.pdf'
/** Built from Appendix G of the Policy Appendix Forms (controlled draft, Nov 18 2026). */
export const NEW_PATIENT_PACKET_ES_FILL_HREF = '/forms/BHW-Paquete-Nuevos-Pacientes-ES-Rellenable.pdf'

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
    fillHref: NEW_PATIENT_PACKET_ES_FILL_HREF,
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

/** One language's copy of a form: a print version, a fill-on-screen version, or both. */
export interface FormVersion {
  print?: string
  fill?: string
}

/** A single form offered in English, Spanish, or both. */
export interface FormLibraryItem {
  label: string
  labelEs?: string
  note: string
  en?: FormVersion
  es?: FormVersion
}

const F = (name: string) => `/forms/${name}.pdf`

/**
 * Individual forms, English and Spanish, from the practice's own form set
 * (Dec 3). Blank forms only. Print = to print and bring in; Fill = fill in
 * on screen, then print or save.
 */
export const FORM_LIBRARY: FormLibraryItem[] = [
  {
    label: 'Pre-visit questionnaire',
    labelEs: 'Cuestionario previo a la visita',
    note: 'Tell us what’s going on before your visit.',
    en: { print: F('BHW-Pre-Visit-Questionnaire-EN-Print'), fill: F('BHW-Pre-Visit-Questionnaire-EN-Fillable') },
    es: { print: F('BHW-Pre-Visit-Questionnaire-ES-Imprimir'), fill: F('BHW-Pre-Visit-Questionnaire-ES-Rellenable') },
  },
  {
    label: 'Mood & anxiety check-in (PHQ-9 and GAD-7)',
    labelEs: 'Chequeo de ánimo y ansiedad',
    note: 'A short check-in on mood and worry over the last two weeks.',
    en: { print: F('BHW-Mood-Check-In-EN-Print'), fill: F('BHW-Mood-Check-In-EN-Fillable') },
    es: { print: F('BHW-Mood-Check-In-ES-Imprimir'), fill: F('BHW-Mood-Check-In-ES-Rellenable') },
  },
  {
    label: 'Financial & consent authorization',
    labelEs: 'Autorización financiera y de consentimiento',
    note: 'Billing, insurance and consent to care. Please read, then sign.',
    en: { print: F('BHW-Financial-Consent-EN-Print'), fill: F('BHW-Financial-Consent-EN-Fillable') },
    es: { print: F('BHW-Financial-Consent-ES-Imprimir'), fill: F('BHW-Financial-Consent-ES-Rellenable') },
  },
  {
    label: 'Privacy notice acknowledgment',
    labelEs: 'Acuse de recibo del aviso de privacidad',
    note: 'Confirms you received our Notice of Privacy Practices.',
    en: { fill: F('BHW-NPP-Acknowledgment-EN-Fillable') },
    es: { print: F('BHW-NPP-Acknowledgment-ES-Imprimir'), fill: F('BHW-NPP-Acknowledgment-ES-Rellenable') },
  },
  {
    label: 'Notice of Privacy Practices',
    labelEs: 'Aviso de prácticas de privacidad',
    note: 'How we use and protect your health information, and your rights.',
    es: { print: F('BHW-Aviso-Practicas-Privacidad-ES') },
  },
  {
    label: 'Office policies',
    note: 'Hours, phone lines, and how we work together. Keep this copy.',
    en: { print: F('BHW-Office-Policies-EN') },
  },
  {
    label: 'Urgent visit check-in',
    note: 'For a same-day sick visit.',
    en: { print: F('BHW-Urgent-Visit-EN-Print'), fill: F('BHW-Urgent-Visit-EN-Fillable') },
  },
  {
    label: 'Controlled medications',
    labelEs: 'Medicamentos controlados',
    note: 'Only if you take, or are asking about, a controlled medication.',
    en: { print: F('BHW-Controlled-Medications-EN-Print'), fill: F('BHW-Controlled-Medications-EN-Fillable') },
    es: { print: F('BHW-Controlled-Medications-ES-Imprimir') },
  },
  {
    label: 'Substance use pre-visit questionnaire',
    labelEs: 'Cuestionario previo sobre uso de sustancias',
    note: 'Confidential. Only if your visit is about substance use care.',
    en: { print: F('BHW-SUD-Pre-Visit-EN-Print'), fill: F('BHW-SUD-Pre-Visit-EN-Fillable') },
    es: { print: F('BHW-SUD-Pre-Visit-ES-Imprimir'), fill: F('BHW-SUD-Pre-Visit-ES-Rellenable') },
  },
  {
    label: 'Substance use records consent (42 CFR Part 2)',
    labelEs: 'Consentimiento para registros de uso de sustancias',
    note: 'Lets us share substance use treatment records, only with the people you choose.',
    en: { print: F('BHW-Part2-Consent-EN-Print'), fill: F('BHW-Part2-Consent-EN-Fillable') },
    es: { print: F('BHW-Part2-Consent-ES-Imprimir'), fill: F('BHW-Part2-Consent-ES-Rellenable') },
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

