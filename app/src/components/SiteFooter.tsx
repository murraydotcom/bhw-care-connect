import { skylineTagline } from '../assets'
import { CONTACT } from '../data/contact'
import { legalHref } from '../data/legal'
import { PROGRAMS } from '../data/programs'
import styles from './SiteFooter.module.css'

const CARE_LINKS: { label: string; href: string }[] = [
  ...PROGRAMS.map((program) => ({
    label: program.key === 'mm' ? 'Mind & Mood' : program.name,
    href: program.href,
  })),
  { label: 'Meet the care team', href: '#' },
]

const PATIENT_LINKS: { label: string; href: string }[] = [
  { label: 'Personal Health Blueprint', href: CONTACT.blueprintUrl },
  { label: 'New patient forms', href: '#/new-patients' },
  { label: 'Billing & insurance', href: '#/new-patients' },
  { label: 'Good Faith Estimate', href: legalHref('good-faith-estimate') },
  { label: 'Request your records', href: legalHref('request-records') },
]

// Pages still waiting on their wording keep href "#" until BHW supplies it.
const LEGAL_LINKS: { label: string; href: string }[] = [
  { label: 'Privacy Policy', href: legalHref('privacy') },
  { label: 'Notice of Privacy Practices (HIPAA)', href: legalHref('notice-of-privacy-practices') },
  { label: 'Terms of Use', href: '#' },
  { label: 'Accessibility Statement', href: '#' },
  { label: 'Nondiscrimination & Language Assistance', href: legalHref('nondiscrimination') },
  { label: 'Patient Rights & Responsibilities', href: legalHref('patient-rights') },
  { label: 'Affiliate disclosure', href: '#' },
  { label: 'Cookie preferences', href: legalHref('privacy', 'cookies') },
]

interface SiteFooterProps {
  onOpenResources: () => void
}

export function SiteFooter({ onOpenResources }: SiteFooterProps) {
  return (
    <footer className={styles.footer}>
      <div className={styles.columns}>
        <div className={styles.column}>
          <p className={styles.practice}>{CONTACT.practice}</p>
          <p className={`${styles.detail} ${styles.address}`}>
            {CONTACT.street}
            <br />
            {CONTACT.cityStateZip}
          </p>
          <p className={styles.detail}>
            Phone {CONTACT.phone}
            <br />
            Fax {CONTACT.fax}
          </p>
          <p className={styles.detail}>{CONTACT.hours}</p>
        </div>

        <div className={styles.column}>
          <p className={styles.columnHead}>Care</p>
          {CARE_LINKS.map(({ label, href }) => (
            <a className={styles.link} href={href} key={label}>
              {label}
            </a>
          ))}
        </div>

        <div className={styles.column}>
          <p className={styles.columnHead}>Patients</p>
          {PATIENT_LINKS.map(({ label, href }) => (
            <a className={styles.link} href={href} key={label}>
              {label}
            </a>
          ))}
          <button type="button" className={styles.link} onClick={onOpenResources}>
            Resource library
          </button>
        </div>

        <div className={styles.legalColumn}>
          <p className={`${styles.columnHead} ${styles.legalHead}`}>Legal</p>
          {LEGAL_LINKS.map(({ label, href }) => (
            <a className={styles.link} href={href} key={label}>
              {label}
            </a>
          ))}
        </div>
      </div>

      <div className={styles.fineprintWrap}>
        <p className={styles.fineprint}>
          This site is for communication with established BHW patients. Nothing here is medical
          advice, and messages sent through it are not monitored around the clock — in an emergency
          call 911, or {CONTACT.crisisLine} for the Suicide &amp; Crisis Lifeline. Language
          assistance and auxiliary aids are available free of charge; ask the front desk or call{' '}
          {CONTACT.phone}.
        </p>
        <div className={styles.copyright}>
          <span>
            © {new Date().getFullYear()} {CONTACT.brand} / {CONTACT.practice}. All rights reserved.
          </span>
          <span>Discrimination is against the law. Se habla español.</span>
        </div>
      </div>

      <img className={styles.skyline} src={skylineTagline} alt="" aria-hidden="true" />
    </footer>
  )
}
