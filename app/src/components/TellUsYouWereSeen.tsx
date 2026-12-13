import { useId, useState, type FormEvent } from 'react'
import { CONTACT } from '../data/contact'
import { createTriageSubmissionId, submitVisitNotice } from '../lib/submit'
import styles from './TellUsYouWereSeen.module.css'

const PLACES = ['Emergency room', 'Urgent care', 'Admitted to hospital', 'Another office']
const WHENS = ['Today', 'Yesterday', 'This week', 'Longer ago']

const WHY = [
  'Best within 48 hours of going home — sooner if you were admitted.',
  'Bring or photograph your discharge summary and any new prescriptions.',
  'Most insurers cover a transition-of-care visit at no cost to you.',
]

type Status = 'idle' | 'sending' | 'sent' | 'error' | 'incomplete'

/** Transition-of-care heads-up after an ER, urgent care or hospital visit. */
export function TellUsYouWereSeen() {
  const [name, setName] = useState('')
  const [dob, setDob] = useState('')
  const [place, setPlace] = useState('')
  const [when, setWhen] = useState('')
  const [note, setNote] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  // Kept while the answers stay the same, so a retry can't create a second request.
  const [submissionId, setSubmissionId] = useState(createTriageSubmissionId)

  const edited = () => {
    setStatus('idle')
    setSubmissionId(createTriageSubmissionId())
  }

  const placeLabelId = useId()
  const whenLabelId = useId()
  const noteId = useId()
  const nameId = useId()
  const dobId = useId()

  const sending = status === 'sending'

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending || status === 'sent') return
    if (!name.trim() || !dob.trim() || !place) {
      setStatus('incomplete')
      return
    }
    setStatus('sending')
    try {
      await submitVisitNotice({
        submissionId,
        name: name.trim(),
        dob: dob.trim(),
        place,
        when,
        note,
        submittedAt: new Date().toISOString(),
      })
      setStatus('sent')
    } catch {
      setStatus('error')
    }
  }

  const label =
    status === 'sent' ? 'Got it — thank you' : sending ? 'Sending…' : 'Let my care team know'

  const noteLine =
    status === 'sent'
      ? 'A nurse will request your records and call about a follow-up, usually the next business day.'
      : status === 'error'
        ? `That didn’t send. Call ${CONTACT.phone} and we’ll take it down for you.`
        : status === 'incomplete'
          ? 'Add your name, date of birth, and where you were seen so we can find your chart.'
          : `Goes to your clinical care team. For anything urgent right now, call ${CONTACT.phone}.`

  return (
    <section className={styles.section} aria-labelledby="tell-us-title">
      <div>
        <p className={styles.eyebrow}>After a hospital or urgent care visit</p>
        <h3 className={styles.title} id="tell-us-title">
          Tell us you were seen
        </h3>
        <p className={styles.body}>
          Records don’t always reach us, and when they do it can take a week. A two-line heads-up
          lets us pull your discharge paperwork, restart or stop the right medications, and get you
          a follow-up before anything unravels.
        </p>
        <ul className={styles.list}>
          {WHY.map((item) => (
            <li className={styles.item} key={item}>
              <span className={styles.dot} aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <form className={styles.card} onSubmit={onSubmit}>
        <div className={styles.identity}>
          <div className={styles.group}>
            <label className={styles.groupLabel} htmlFor={nameId}>
              Your full name
            </label>
            <input
              id={nameId}
              className={styles.input}
              value={name}
              autoComplete="name"
              placeholder="As it appears on your chart"
              onChange={(event) => {
                setName(event.target.value)
                edited()
              }}
            />
          </div>
          <div className={styles.group}>
            <label className={styles.groupLabel} htmlFor={dobId}>
              Date of birth
            </label>
            <input
              id={dobId}
              className={styles.input}
              value={dob}
              autoComplete="bday"
              placeholder="MM / DD / YYYY"
              onChange={(event) => {
                setDob(event.target.value)
                edited()
              }}
            />
          </div>
        </div>

        <div className={styles.group} role="group" aria-labelledby={placeLabelId}>
          <span className={styles.groupLabel} id={placeLabelId}>
            Where were you seen?
          </span>
          <div className={styles.options}>
            {PLACES.map((option) => (
              <button
                key={option}
                type="button"
                className={styles.option}
                aria-pressed={place === option}
                onClick={() => {
                  setPlace(place === option ? '' : option)
                  edited()
                }}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.group} role="group" aria-labelledby={whenLabelId}>
          <span className={styles.groupLabel} id={whenLabelId}>
            When?
          </span>
          <div className={styles.options}>
            {WHENS.map((option) => (
              <button
                key={option}
                type="button"
                className={styles.option}
                aria-pressed={when === option}
                onClick={() => {
                  setWhen(when === option ? '' : option)
                  edited()
                }}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.group}>
          <label className={styles.groupLabel} htmlFor={noteId}>
            Which hospital or clinic, and what for?
          </label>
          <textarea
            id={noteId}
            className={styles.textarea}
            rows={3}
            value={note}
            placeholder="Sinai ER for chest pain, sent home with a new inhaler"
            onChange={(event) => {
              setNote(event.target.value)
              edited()
            }}
          />
        </div>

        <button type="submit" className={styles.submit} disabled={sending}>
          {label}
        </button>
        <p
          className={`${styles.note} ${status === 'error' || status === 'incomplete' ? styles.noteError : ''}`}
          role="status"
        >
          {noteLine}
        </p>
      </form>
    </section>
  )
}
