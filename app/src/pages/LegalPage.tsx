import { useEffect } from 'react'
import { CONTACT } from '../data/contact'
import type { LegalPageContent } from '../data/legal'
import styles from './LegalPage.module.css'

interface LegalPageProps {
  content: LegalPageContent
  onBack: () => void
}

/** `#/privacy?section=cookies` → "cookies" */
function sectionFromHash(): string | null {
  const query = window.location.hash.split('?')[1]
  return query ? new URLSearchParams(query).get('section') : null
}

export function LegalPage({ content, onBack }: LegalPageProps) {
  const titleId = `legal-${content.slug}-title`

  // Jump to `?section=` once the page has rendered (and again if the footer
  // link changes only the section). Runs after the router's scroll-to-top.
  useEffect(() => {
    const jump = () =>
      requestAnimationFrame(() => {
        const id = sectionFromHash()
        if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' })
      })
    jump()
    window.addEventListener('hashchange', jump)
    return () => window.removeEventListener('hashchange', jump)
  }, [content.slug])

  return (
    <main className="page" id="main">
      <div className={styles.backRow}>
        <button type="button" className={styles.back} onClick={onBack}>
          ← Back to Care Connect
        </button>
      </div>

      <article className={styles.article} aria-labelledby={titleId}>
        <header className={styles.hero}>
          <p className={styles.eyebrow}>{content.eyebrow}</p>
          <h1 className={styles.heroTitle} id={titleId}>
            {content.title}
          </h1>
          <p className={styles.heroBody}>{content.summary}</p>
          <p className={styles.effective}>{content.effective}</p>
          {content.status === 'draft' && (
            <p className={styles.draft} role="note">
              Draft for BHW review. This page has not been approved yet.
            </p>
          )}
        </header>

        {content.sections.map((section) => (
          <section
            className={styles.section}
            key={section.heading}
            id={section.id}
            aria-label={section.heading}
          >
            <h2 className={styles.h2}>{section.heading}</h2>
            {section.paragraphs?.map((text) => (
              <p className={styles.body} key={text.slice(0, 40)}>
                {text}
              </p>
            ))}
            {section.bullets && (
              <ul className={styles.list}>
                {section.bullets.map((text) => (
                  <li className={styles.item} key={text.slice(0, 40)}>
                    {text}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <p className={styles.contact}>
          Questions? Call <a href={CONTACT.phoneHref}>{CONTACT.phone}</a> or ask at the front desk.
        </p>
      </article>
    </main>
  )
}
