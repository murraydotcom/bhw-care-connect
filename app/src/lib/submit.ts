import type { RouteKey } from '../data/triage'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  THE ONE PLACE PATIENT MESSAGES LEAVE THIS APP
 * ─────────────────────────────────────────────────────────────────────────────
 *
 *  Just Ask leaves the browser only through the same-origin Netlify function,
 *  which holds the server-side Care Connect credential and forwards to the
 *  Google-native intake. "Tell us you were seen" uses that same intake on the
 *  clinical queue.
 *
 *  Before wiring a real endpoint, please note:
 *
 *  • Everything these forms collect is PHI — name, date of birth, symptoms,
 *    medications. It must only be sent to a service covered by a signed BAA,
 *    over TLS. That rules out plain form-mail relays, generic webhook catchers,
 *    analytics tools, and any third party you haven't papered.
 *  • Don't log the payload to a browser console, an error tracker, or an
 *    access log in production. `logForDevelopment` below is dev-only for that
 *    reason.
 *  • The page already tells patients this isn't monitored around the clock.
 *    Whatever queue receives these has to be watched during the hours the
 *    masthead advertises, or the copy needs to change.
 */

export interface TriageSubmission {
  /** Stable across retries so the server can safely replay one request. */
  submissionId: string
  /** Which queue the message routed to. */
  route: RouteKey
  routeLabel: string
  /** What the patient typed in the Just Ask box. */
  freeText: string
  /** Field id → answer, for the intake questions plus this route's questions. */
  answers: Record<string, string>
  /** Patient's name / DOB pulled from the intake fields. */
  name?: string
  dob?: string
  /** Human-readable one-line summary, composed with the real field labels. */
  summary?: string
  submittedAt: string
}

export interface TriageReceipt {
  /** Shown back to the patient so they can reference it when they call. */
  reference: string
}

export interface VisitNotice {
  /** Stable across retries of the same notice so the server can replay it safely. */
  submissionId: string
  name: string
  dob: string
  place: string
  when: string
  note: string
  submittedAt: string
}

function logForDevelopment(label: string, payload: unknown) {
  if (import.meta.env?.DEV) {
    console.info(`[BHW Care Connect] ${label} (stub — nothing was sent)`, payload)
  }
}

/** Simulates the round trip so loading states are exercised in the demo. */
function settle<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), 350))
}

export function createTriageSubmissionId(): string {
  const uuid = globalThis.crypto?.randomUUID?.()
  const fallback = `${Date.now()}-${Math.random().toString(36).slice(2, 14)}`
  return `care-connect:${uuid || fallback}`
}

/**
 * Send a Just Ask message to the care team. Posts to the triage-intake function
 * (which creates the shared patient request, triage task, inbound communication,
 * and metadata-only audit records). Production fails closed if delivery cannot
 * be confirmed; only local Vite development uses a synthetic receipt.
 */
export async function submitTriage(submission: TriageSubmission): Promise<TriageReceipt> {
  logForDevelopment('triage submission', submission)
  try {
    const res = await fetch('/api/patient-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submission),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.reference) {
      throw new Error(typeof data.error === 'string' ? data.error : 'The care team did not receive this request.')
    }
    return { reference: data.reference }
  } catch (error) {
    if (!import.meta.env.DEV) throw error
  }
  return settle({ reference: 'REQ-BHW0000-LOCAL' })
}

/** One-line staff summary for a transition-of-care heads-up. */
export function visitNoticeSummary(notice: Pick<VisitNotice, 'place' | 'when' | 'note'>): string {
  return [
    'Transition of care: patient reports being seen outside BHW (Tell us you were seen).',
    `Where: ${notice.place || 'not given'}.`,
    `When: ${notice.when || 'not given'}.`,
    `Patient note: ${notice.note.trim() || 'none'}`,
  ].join(' ')
}

/**
 * "Tell us you were seen" — a heads-up after an ER, urgent care or hospital
 * visit. It goes through the same signed patient-request intake as Just Ask,
 * on the clinical queue, so it reaches a real person. Production fails closed:
 * the patient sees an error and the office phone number, never a false "sent".
 */
export async function submitVisitNotice(notice: VisitNotice): Promise<TriageReceipt> {
  logForDevelopment('transition-of-care notice', notice)
  return submitTriage({
    submissionId: notice.submissionId,
    route: 'clinical',
    routeLabel: 'Transition of care',
    freeText: notice.note,
    answers: { place: notice.place, when: notice.when, note: notice.note },
    name: notice.name,
    dob: notice.dob,
    summary: visitNoticeSummary(notice),
    submittedAt: notice.submittedAt,
  })
}

export interface ReviewSubmission {
  rating: number
  comment: string
  name?: string
  contact?: string
  /** Which surface the review came from. */
  source: 'Care Connect' | 'Patient Portal'
}

export interface ReviewReceipt {
  /** The practice's Google review link, to offer as a one-tap follow-up. */
  googleUrl: string
  /** Notion record id, so a Google-button tap can flag the record. */
  reviewId: string | null
}

const REVIEW_ENDPOINT = '/.netlify/functions/submit-review'

/**
 * Send a patient rating + comment to the Patient Reviews store. Production
 * fails closed so a patient never sees "sent" for a review that was not saved;
 * only local development (no function) resolves with the built-in Google link.
 */
export async function submitReview(review: ReviewSubmission): Promise<ReviewReceipt> {
  logForDevelopment('patient review', review)
  try {
    const res = await fetch(REVIEW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(review),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok !== false) {
      return { googleUrl: data.googleUrl, reviewId: data.reviewId ?? null }
    }
    throw new Error(typeof data.error === 'string' ? data.error : 'The review was not saved.')
  } catch (error) {
    if (!import.meta.env.DEV) throw error
  }
  return settle({ googleUrl: 'https://share.google/cQNnl8gbsXqKB7oGM', reviewId: null })
}

/** Flag that the patient tapped through to Google (best-effort, non-blocking). */
export function markRoutedToGoogle(reviewId: string): void {
  try {
    void fetch(REVIEW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'routed', id: reviewId }),
      keepalive: true,
    })
  } catch {
    /* best-effort */
  }
}
