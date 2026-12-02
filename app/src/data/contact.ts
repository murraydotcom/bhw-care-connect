/**
 * Every place the practice's real-world details appear. Change them here.
 */
const securePatientPortalEnabled = import.meta.env?.VITE_SECURE_PATIENT_PORTAL_ENABLED === 'true'

export interface ContactDetails {
  practice: string
  brand: string
  street: string
  cityStateZip: string
  phone: string
  phoneHref: string
  fax: string
  afterHoursPhone: string
  afterHoursPhoneHref: string
  hours: string
  frontDeskHours: string
  openStatus: string
  newsUpdated: string
  crisisLine: string
  baltimoreCrisisResponse: string
  portalUrl: string
  blueprintUrl: string
}

export type PublicSiteInformation = Partial<Pick<ContactDetails,
  'street' | 'cityStateZip' | 'phone' | 'fax' | 'hours' | 'frontDeskHours' | 'openStatus'>>

export const CONTACT: ContactDetails = {
  practice: 'BHW Medical Group',
  brand: 'Baltimore Healthcare & Wellness',
  street: '2131 Maryland Ave',
  cityStateZip: 'Baltimore, MD 21218',
  phone: '443.762.5343',
  phoneHref: 'tel:+14437625343',
  fax: '833.258.3941',
  /** The BHW Urgent Line, for patients after office hours. */
  afterHoursPhone: '240.936.8216',
  afterHoursPhoneHref: 'tel:+12409368216',
  hours: 'Mon–Fri 9:30–4:00',
  frontDeskHours: '9:30–4:00',
  /**
   * Shown in the masthead status pill. Worked out from the posted hours in
   * Baltimore time (see officeStatus below) unless CrewHQ publishes its own
   * wording, for example on a holiday.
   */
  openStatus: '',
  /** Heading above the announcement list; a date is added once CrewHQ publishes. */
  newsUpdated: 'From the office',
  crisisLine: '988',
  baltimoreCrisisResponse: '(410) 433-5175',
  /**
   * The Patient Care Portal — patients sign in here, then land on their
   * profile, care plan, and programs. The Personal Health Blueprint is what
   * they see inside once signed in. Same page, two doors.
   */
  portalUrl: securePatientPortalEnabled ? '/patient/' : 'bhw-patient-portal-mockup.html?next=dashboard',
  blueprintUrl: securePatientPortalEnabled ? '/patient/' : 'bhw-patient-portal-mockup.html',
}

/**
 * The program's own page inside the secure portal. Signed-in patients land on
 * their program; everyone else gets the real myBHW sign-in, never the legacy
 * design-prototype pages.
 */
export function programPageUrl(portalId: string, legacyHref: string): string {
  return securePatientPortalEnabled
    ? `/patient/program/?id=${encodeURIComponent(portalId)}`
    : legacyHref
}

/** Posted office hours, Baltimore time. Day 0 is Sunday; times are minutes after midnight. */
/** Matches the New Patient Packet: Monday to Friday, 9:30 AM to 4:00 PM. */
const WEEKDAY: [number, number] = [9 * 60 + 30, 16 * 60]
const OFFICE_HOURS: Record<number, [number, number] | undefined> = {
  1: WEEKDAY,
  2: WEEKDAY,
  3: WEEKDAY,
  4: WEEKDAY,
  5: WEEKDAY,
}
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function clock(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const h12 = h % 12 || 12
  return m ? `${h12}:${String(m).padStart(2, '0')}` : `${h12}:00`
}

/** "Open now · until 4:00", "Opens today at 9:30" or "Closed now · opens Mon 9:30". */
export function officeStatus(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => parts.find((part) => part.type === type)?.value || ''
  const day = DAY_NAMES.indexOf(get('weekday'))
  const minutes = Number(get('hour')) * 60 + Number(get('minute'))
  if (day < 0 || !Number.isFinite(minutes)) return ''

  const today = OFFICE_HOURS[day]
  if (today && minutes >= today[0] && minutes < today[1]) return `Open now · until ${clock(today[1])}`
  if (today && minutes < today[0]) return `Opens today at ${clock(today[0])}`
  for (let step = 1; step <= 7; step++) {
    const next = (day + step) % 7
    const hours = OFFICE_HOURS[next]
    if (hours) return `Closed now · opens ${step === 1 ? 'tomorrow' : DAY_NAMES[next]} ${clock(hours[0])}`
  }
  return ''
}

CONTACT.openStatus = officeStatus()

const PUBLIC_KEYS: (keyof PublicSiteInformation)[] = [
  'street',
  'cityStateZip',
  'phone',
  'fax',
  'hours',
  'frontDeskHours',
  'openStatus',
]

/** Apply only the public, approved fields the Website Content contract allows. */
export function applyPublicSiteInformation(
  values: PublicSiteInformation = {},
  publishedAt = '',
) {
  for (const key of PUBLIC_KEYS) {
    const value = typeof values[key] === 'string' ? values[key]!.trim().slice(0, 500) : ''
    if (value) CONTACT[key] = value
  }

  const phoneDigits = CONTACT.phone.replace(/\D/g, '')
  if (phoneDigits.length === 10) CONTACT.phoneHref = `tel:+1${phoneDigits}`
  else if (phoneDigits.length === 11 && phoneDigits.startsWith('1')) CONTACT.phoneHref = `tel:+${phoneDigits}`

  const updated = Date.parse(publishedAt)
  if (Number.isFinite(updated)) {
    const date = new Date(updated).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'America/New_York',
    })
    CONTACT.newsUpdated = `From the office · updated ${date}`
  }
}
