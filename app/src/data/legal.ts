/**
 * The footer's patient and legal pages.
 *
 * Wording comes from BHW's own patient-facing documents wherever one exists:
 * the Notice of Privacy Practices, Office Policies and Your Rights &
 * Responsibilities sections of the New Patient Packet (effective
 * November 23, 2026). The Good Faith Estimate page follows the federal
 * No Surprises Act notice. The website Privacy Policy is new and describes
 * what mybhw.com itself collects.
 *
 * Every page carries `status`. While a page is 'draft' it shows a review
 * banner, so a page nobody has approved never reads as final.
 */
import { CONTACT } from './contact.ts'

export type LegalSlug =
  | 'privacy'
  | 'notice-of-privacy-practices'
  | 'good-faith-estimate'
  | 'nondiscrimination'
  | 'patient-rights'
  | 'request-records'
  | 'terms'
  | 'accessibility'
  | 'affiliate-disclosure'

export interface LegalSection {
  id?: string
  heading: string
  paragraphs?: string[]
  bullets?: string[]
}

export interface LegalPageContent {
  slug: LegalSlug
  eyebrow: string
  title: string
  summary: string
  status: 'draft' | 'approved'
  effective: string
  sections: LegalSection[]
}

const OFFICE = `${CONTACT.practice}, ${CONTACT.street}, ${CONTACT.cityStateZip}`
const PHONE = CONTACT.phone
const OCR_COMPLAINTS =
  'U.S. Department of Health and Human Services, Office for Civil Rights, 200 Independence Avenue S.W., Washington, D.C. 20201; 1-877-696-6775; www.hhs.gov/ocr/privacy/hipaa/complaints/'

export const LEGAL_PAGES: Record<LegalSlug, LegalPageContent> = {
  privacy: {
    slug: 'privacy',
    eyebrow: 'Legal',
    title: 'Website Privacy Policy',
    summary:
      'What mybhw.com collects when you use it, why, and who sees it. Your health information is also protected by our Notice of Privacy Practices.',
    status: 'approved',
    effective: 'Effective December 3, 2026',
    sections: [
      {
        heading: 'Who we are',
        paragraphs: [
          `This website, mybhw.com (BHW Care Connect and the myBHW patient portal), is run by Baltimore Healthcare and Wellness, ${OFFICE}. In this policy, “we” and “BHW” mean our practice and its programs.`,
          'This policy covers the website. How we use and protect your health information as your care team is explained in our Notice of Privacy Practices, which also applies to anything you send us through this site.',
        ],
      },
      {
        heading: 'What we collect',
        bullets: [
          'What you type into a form: your name, date of birth, the message you write, and the choices you pick (for example, “Refill” or “Urgent care”).',
          'For portal sign-in: the email address or phone number you use, so we can send you a one-time code.',
          'If you leave a review: your rating and comment, and a name or contact detail only if you choose to give one.',
          'Basic technical information every website receives, such as your device’s IP address and browser type, kept in our hosting provider’s logs for security and troubleshooting.',
        ],
      },
      {
        heading: 'How we use it',
        bullets: [
          'To route your request to the right person on your care team and answer it.',
          'To match a message to your chart so we can act on it.',
          'To sign you in to the patient portal securely.',
          'To keep the site working and safe.',
        ],
        paragraphs: [
          'We do not sell your information. We do not use it for advertising, and we do not share it with advertisers or data brokers.',
        ],
      },
      {
        heading: 'Who we share it with',
        paragraphs: [
          'Your messages go to BHW staff who need them to care for you. We also use a small number of service providers to run the site: the company that hosts it, the service that sends portal sign-in codes, and the secure systems where we keep requests and records. They may only use your information to provide that service to us, and must protect it as the law requires.',
          'We may also share information when the law requires it, as described in our Notice of Privacy Practices.',
        ],
      },
      {
        id: 'cookies',
        heading: 'Cookies and browser storage',
        paragraphs: [
          'This site does not use advertising or tracking cookies, and it does not run third-party analytics.',
          'Your browser stores a few small settings on your own device, such as whether you chose the light or dark look, and the portal keeps you signed in for your session. You can clear these at any time in your browser’s settings. Because there are no tracking cookies, there are no cookie preferences to set.',
        ],
      },
      {
        heading: 'Keeping it secure',
        paragraphs: [
          'The site uses an encrypted (HTTPS) connection. The portal uses one-time sign-in codes instead of passwords. No system is perfectly secure, so please do not use this site for emergencies or for anything that cannot wait. In an emergency, call 911.',
        ],
      },
      {
        heading: 'Children',
        paragraphs: [
          'This site is meant for patients and for parents or guardians acting for a patient. A parent or guardian should send requests for a child under 18.',
        ],
      },
      {
        heading: 'Your choices',
        paragraphs: [
          'You can ask to see or correct the information you sent us, or ask questions about this policy, by contacting our Privacy Officer. Your rights over your health record are described in the Notice of Privacy Practices.',
        ],
      },
      {
        heading: 'Changes to this policy',
        paragraphs: [
          'If we change this policy, we will post the new version here with its effective date.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: [`Privacy Officer: Amaris Murray, CRNP. ${OFFICE}. Phone ${PHONE}. Fax ${CONTACT.fax}.`],
      },
    ],
  },

  'notice-of-privacy-practices': {
    slug: 'notice-of-privacy-practices',
    eyebrow: 'Legal',
    title: 'Notice of Privacy Practices',
    summary:
      'This notice describes how health information about you, including substance use disorder (SUD) records, may be used and disclosed, your rights with respect to your health information, and how to file a complaint. You may have additional rights under other laws. Please review it carefully.',
    status: 'approved',
    effective: 'Effective November 23, 2026',
    sections: [
      {
        heading: 'About this notice',
        paragraphs: [
          'We understand that health information about you is personal, and we are committed to protecting it. This notice applies to Baltimore Healthcare and Wellness, BHW Medical Group, and to our providers and staff. It explains how we may use and share your health information, what your rights are, and what we are required to do. “Health information” means what you tell us, what we learn from your care, and records of your visits, tests, medications, and payments.',
          `Privacy Officer: Amaris Murray, CRNP. Questions or complaints: ${OFFICE}. Phone ${PHONE}. Fax ${CONTACT.fax}.`,
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'When it comes to your health information, you have certain rights. This section explains your rights and some of our responsibilities to help you.',
        ],
        bullets: [
          'Get a copy of your health record. You can ask to see or get a paper or electronic copy of your medical record and other health information we have about you. Ask us how. We will give you a copy or a summary, usually within 30 days of your request, and we may charge a reasonable, cost-based fee. You can also ask us to send a copy directly to another person you name.',
          'Ask us to correct your record. If you think information in your record is incorrect or incomplete, ask us to correct it. We may say “no” to your request, but we will tell you why in writing within 60 days.',
          'Request confidential communications. You can ask us to contact you in a specific way (for example, at a particular phone number) or to send mail to a different address. We will say “yes” to all reasonable requests.',
          'Ask us to limit what we use or share. You can ask us not to use or share certain health information for treatment, payment, or our operations. We are not required to agree, and we may say “no” if it would affect your care. If you pay for a service or health care item out of pocket in full, you can ask us not to share that information with your health insurer for payment or our operations, and we will say “yes” unless a law requires us to share it.',
          'Get a list of those with whom we have shared information. You can ask for a list (an “accounting”) of the times we have shared your health information in the six years before the date you ask, who we shared it with, and why. We will include all disclosures except those for treatment, payment, and health care operations, and certain others (such as ones you asked us to make). We will give you one accounting a year for free, but will charge a reasonable, cost-based fee if you ask for another within 12 months.',
          'Get a copy of this notice. You can ask for a paper copy of this notice at any time, even if you agreed to receive it electronically. We will give you a paper copy promptly.',
          'Choose someone to act for you. If you have given someone medical power of attorney, or if someone is your legal guardian, that person can exercise your rights and make choices about your health information. We will make sure the person has this authority and can act for you before we take any action.',
          `File a complaint if you feel your rights are violated. You can complain to us by contacting our Privacy Officer. You can also file a complaint with the ${OCR_COMPLAINTS}. We will not retaliate against you for filing a complaint.`,
        ],
      },
      {
        heading: 'Your choices',
        paragraphs: [
          'For certain health information, you can tell us your choices about what we share. If you have a clear preference for how we share your information in the situations below, talk to us. Tell us what you want us to do, and we will follow your instructions.',
        ],
        bullets: [
          'Share information with your family, close friends, or others involved in your care or payment for your care.',
          'Share information in a disaster relief situation.',
        ],
      },
      {
        heading: 'When we need your written permission',
        paragraphs: [
          'If you are not able to tell us your preference, for example if you are unconscious, we may go ahead and share your information if we believe it is in your best interest. We may also share your information when needed to lessen a serious and imminent threat to health or safety.',
          'In these cases we never share your information unless you give us written permission:',
        ],
        bullets: ['Marketing purposes.', 'Sale of your information.', 'Most sharing of psychotherapy notes.'],
      },
      {
        heading: 'Our uses and disclosures',
        paragraphs: ['How do we typically use or share your health information? We typically use or share it in these ways:'],
        bullets: [
          'Treat you. We can use your health information and share it with other professionals who are treating you. Example: a doctor treating you for an injury asks another doctor about your overall health. We also review your medication history and your controlled-medication history (see the Maryland section below).',
          'Run our organization. We can use and share your health information to run our practice, improve your care, check the quality of our services, train our staff, and contact you when necessary, for example to remind you of appointments.',
          'Bill for your services. We can use and share your health information to bill and get payment from health plans or other entities. Example: we give information about you to your health insurance plan so it will pay for your services.',
        ],
      },
      {
        heading: 'Other ways we may use or share your information',
        paragraphs: [
          'We are allowed or required to share your information in other ways, usually in ways that contribute to the public good, such as public health and research. We have to meet many conditions in the law before we can share your information for these purposes.',
        ],
        bullets: [
          'Help with public health and safety issues: preventing disease, helping with product recalls, reporting adverse reactions to medications, reporting suspected abuse, neglect, or domestic violence, and preventing or reducing a serious threat to anyone’s health or safety.',
          'Do research. We can use or share your information for health research, with the privacy safeguards the law requires.',
          'Comply with the law. We will share information about you if state or federal laws require it, including with the Department of Health and Human Services if it wants to see that we are complying with federal privacy law.',
          'Respond to organ and tissue donation requests. We can share health information about you with organ procurement organizations.',
          'Work with a medical examiner or funeral director when an individual dies.',
          'Address workers’ compensation, law enforcement, and other government requests. We can use or share health information about you for workers’ compensation claims; for law enforcement purposes or with a law enforcement official; with health oversight agencies for activities authorized by law; and for special government functions such as military, national security, and presidential protective services.',
          'Respond to lawsuits and legal actions. We can share health information about you in response to a court or administrative order, or in response to a subpoena.',
        ],
      },
      {
        heading: 'Maryland: CRISP and state law',
        paragraphs: [
          'We take part in CRISP, Maryland’s state-designated health information exchange (HIE). Through CRISP, providers who are treating you can securely see certain health information we hold about you, and we can see information from your other providers, so your care is faster, safer, and better coordinated.',
          'You may opt out of having your information shared through CRISP by calling 1-877-952-7477 or visiting www.crisphealth.org. If you opt out, your providers will not be able to see your information through CRISP. Public health reporting and controlled-substance prescription information reported to the Maryland Prescription Drug Monitoring Program (PDMP) remain available to providers as the law requires.',
          'For controlled medications, we review your prescription history in the PDMP, as Maryland law requires.',
          'Maryland law, including the Maryland Confidentiality of Medical Records Act, and other laws may protect your information more than HIPAA does. When they do, we follow the stricter law.',
        ],
      },
      {
        heading: 'Substance use disorder (SUD) treatment records',
        paragraphs: [
          'BHW provides substance use disorder (SUD) services. Federal law (42 CFR Part 2, or “Part 2”) protects the privacy of SUD treatment records, and BHW follows Part 2 for them. Part 2 is stricter than HIPAA in some ways. When it is, we follow Part 2. This section describes those added protections. Everything else in this notice also applies to your SUD records.',
        ],
        bullets: [
          'Legal proceedings. Your SUD treatment records, and testimony describing what they contain, cannot be used or shared in any civil, criminal, administrative, or legislative proceeding against you unless you give specific written consent, or a court issues an order after you have been told about the request and have had a chance to be heard. A court order must come with a subpoena or similar legal demand.',
          'Treatment, payment, and health care operations. With your written consent, we may use and share these records for treatment, payment, and health care operations. You may give one consent that covers all of these uses and disclosures going forward. Records shared this way may be shared again by the people who receive them as HIPAA allows, and may no longer be protected by Part 2, but never for a proceeding against you described above.',
          'Other uses need your written consent. Anything not described in this notice needs your written consent. Example: we need your written consent before we tell your employer, your family, or a friend that you receive SUD services. You can cancel (revoke) a consent in writing at any time. This does not undo sharing that already happened.',
          'Without your consent. Part 2 allows us to use or share SUD records without your consent only in limited cases: a medical emergency; with staff who need the information to care for you inside our program; with our business associates and service organizations that help us run our practice, under agreements that protect your records; reporting suspected child abuse or neglect as state law requires; a crime on our premises or against our staff; audits and program evaluation; research that follows the law’s safeguards; public health reporting that does not identify you; a cause-of-death report; and a court order that meets Part 2’s requirements.',
          'Your SUD rights. You can ask us to restrict how these records are used and shared for treatment, payment, and health care operations. We may say no, but if you pay for a service in full out of pocket and ask us not to tell your health plan, we will say yes unless the law requires otherwise. You can ask for a list of certain disclosures of your SUD records (including the last 3 years of electronic-record disclosures, and disclosures made through an intermediary), get a paper or electronic copy of this notice, and talk with our Privacy Officer about it.',
          `Complaints. You can file a complaint with us or with the U.S. Secretary of Health and Human Services (${OCR_COMPLAINTS}). We will not retaliate against you for filing a complaint.`,
          'Breaches. If your SUD records are involved in a breach, we will notify you as the law requires.',
        ],
      },
      {
        heading: 'Our responsibilities',
        bullets: [
          'We are required by law to maintain the privacy and security of your protected health information.',
          'We will let you know promptly if a breach occurs that may have compromised the privacy or security of your information.',
          'We must follow the duties and privacy practices described in this notice and give you a copy of it.',
          'We will not use or share your information other than as described here unless you tell us we can in writing. If you tell us we can, you may change your mind at any time. Let us know in writing if you change your mind.',
          'We can change the terms of this notice, and the changes will apply to all information we have about you. The new notice will be available on request, in our office, and on this website, and we will ask you to acknowledge it at your next visit.',
        ],
      },
      {
        heading: 'Language help and nondiscrimination',
        paragraphs: [
          `BHW Medical Group provides free language assistance services (such as qualified interpreters and information in other languages) and free aids and services for people with disabilities (such as qualified sign-language interpreters and written information in other formats). Ask any member of our crew or call ${PHONE}. We do not discriminate on the basis of race, color, national origin, sex, age, or disability.`,
        ],
      },
    ],
  },

  'good-faith-estimate': {
    slug: 'good-faith-estimate',
    eyebrow: 'Billing',
    title: 'Your right to a Good Faith Estimate',
    summary:
      'You have the right to receive a “Good Faith Estimate” explaining how much your medical care will cost.',
    status: 'approved',
    effective: 'Effective December 3, 2026',
    sections: [
      {
        heading: 'Who gets one',
        paragraphs: [
          'Under the law, health care providers need to give patients who don’t have insurance, or who are not using insurance, an estimate of the bill for medical items and services.',
        ],
        bullets: [
          'You have the right to receive a Good Faith Estimate for the total expected cost of any non-emergency items or services. This includes related costs like medical tests, prescription drugs, equipment, and hospital fees.',
          'Make sure your health care provider gives you a Good Faith Estimate in writing at least 1 business day before your medical service or item. You can also ask your health care provider, and any other provider you choose, for a Good Faith Estimate before you schedule an item or service.',
          'If you receive a bill that is at least $400 more than your Good Faith Estimate, you can dispute the bill.',
          'Make sure to save a copy or picture of your Good Faith Estimate.',
        ],
      },
      {
        heading: 'When BHW gives you one',
        bullets: [
          'If you schedule a visit at least 3 business days ahead, we give you your estimate within 1 business day of scheduling.',
          'If you schedule at least 10 business days ahead, we give it to you within 3 business days of scheduling.',
          'If you ask for an estimate without scheduling, we give it to you within 3 business days of your request.',
        ],
      },
      {
        heading: 'How to ask',
        paragraphs: [
          `Call us at ${PHONE}, ask at the front desk, or tell us through Just Ask on this site. Let us know if you are not using insurance for a visit. If paying out of pocket is hard, ask about our sliding-fee discount.`,
        ],
      },
      {
        heading: 'If your bill is higher than your estimate',
        paragraphs: [
          'If your bill is at least $400 more than your Good Faith Estimate, you can start a dispute with the federal government within 120 calendar days of the date on your bill. Call us first. We will look at the difference with you.',
          'For questions or more information about your right to a Good Faith Estimate, visit www.cms.gov/nosurprises or call 1-800-985-3059.',
        ],
      },
    ],
  },

  nondiscrimination: {
    slug: 'nondiscrimination',
    eyebrow: 'Legal',
    title: 'Nondiscrimination & Language Assistance',
    summary: 'Discrimination is against the law. Language help and disability aids are free.',
    status: 'approved',
    effective: 'Effective December 3, 2026',
    sections: [
      {
        heading: 'Our commitment',
        paragraphs: [
          'BHW Medical Group complies with applicable federal civil rights laws and does not discriminate on the basis of race, color, national origin, sex, age, or disability. We do not exclude people or treat them differently because of these.',
        ],
      },
      {
        heading: 'Free help we provide',
        bullets: [
          'Qualified interpreters, at no cost to you. You do not have to use a family member to interpret.',
          'Information written in other languages.',
          'Qualified sign-language interpreters and written information in other formats, such as large print, for people with disabilities.',
          'Accommodations for a disability. Tell us when you book and we will arrange it.',
        ],
        paragraphs: [`To ask for any of these, tell any member of our crew or call ${PHONE}. Se habla español.`],
      },
      {
        heading: 'If you think we treated you unfairly',
        paragraphs: [
          `If you believe we failed to provide these services or discriminated against you, you can file a grievance with our Civil Rights Coordinator, Margaret Wilkins: ${OFFICE}. Phone ${PHONE}. Fax ${CONTACT.fax}. You can file in person, by mail, or by fax. If you need help filing, we will help you.`,
          'You can also file a civil rights complaint with the U.S. Department of Health and Human Services, Office for Civil Rights, online at ocrportal.hhs.gov, by mail at 200 Independence Avenue S.W., Washington, D.C. 20201, or by phone at 1-800-368-1019 (TDD 800-537-7697).',
        ],
      },
    ],
  },

  'patient-rights': {
    slug: 'patient-rights',
    eyebrow: 'Patients',
    title: 'Patient Rights & Responsibilities',
    summary: 'How we work together.',
    status: 'approved',
    effective: 'From the BHW Office Policies, November 2026',
    sections: [
      {
        heading: 'Your rights',
        paragraphs: [
          'You have the right to respectful, culturally sensitive care; to privacy; to understand your diagnosis and options and to ask questions; to see your records; to refuse treatment; and to share a concern with us.',
          'Qualified interpreters and accommodations for a disability are free. If you do not have insurance or choose not to use it, you have the right to a Good Faith Estimate of expected charges before your visit.',
        ],
      },
      {
        heading: 'Your responsibilities',
        paragraphs: [
          'We ask you to share accurate and complete information, follow your plan or tell us when you cannot, keep or cancel appointments, and treat our crew and other patients with respect. We do not tolerate threats, harassment, or violence.',
        ],
      },
      {
        heading: 'A concern about your care',
        paragraphs: [`Tell any member of our crew, send it through Just Ask, or call ${PHONE}.`],
      },
    ],
  },

  'request-records': {
    slug: 'request-records',
    eyebrow: 'Patients',
    title: 'Request your records',
    summary: 'You can see or get a copy of your medical record, or have it sent to someone you name.',
    status: 'approved',
    effective: 'From the BHW Notice of Privacy Practices',
    sections: [
      {
        heading: 'What you can ask for',
        bullets: [
          'A paper or electronic copy of your medical record and other health information we have about you.',
          'A copy sent directly to another person you name, such as a new doctor.',
          'A correction, if you think something in your record is incorrect or incomplete.',
        ],
      },
      {
        heading: 'How to ask',
        paragraphs: [
          `Call ${PHONE}, ask at the front desk, or send a request through Just Ask (choose “Something else” and write “Records request”). We will confirm who you are before we release anything.`,
          'To have records from your previous providers sent to us, ask for our Authorization to Release Records form.',
        ],
      },
      {
        heading: 'How long it takes',
        paragraphs: [
          'We will give you a copy or a summary, usually within 30 days of your request, and we may charge a reasonable, cost-based fee. If we say no to a correction, we will tell you why in writing within 60 days.',
        ],
      },
    ],
  },
  terms: {
    slug: 'terms',
    eyebrow: 'Legal',
    title: 'Terms of Use',
    summary: 'The ground rules for using mybhw.com, BHW Care Connect and the myBHW patient portal.',
    status: 'approved',
    effective: 'Effective December 3, 2026',
    sections: [
      {
        heading: 'Using this site',
        paragraphs: [
          `This website, mybhw.com, is run by Baltimore Healthcare and Wellness, ${OFFICE}. By using it, you agree to these terms. If you do not agree, please do not use the site, and call us at ${PHONE} instead.`,
        ],
      },
      {
        heading: 'Not for emergencies',
        paragraphs: [
          'Messages sent through this site are not watched around the clock. Do not use the site for anything urgent. In an emergency, call 911. For the Suicide & Crisis Lifeline, call or text 988.',
          `After hours, call the BHW Urgent Line at ${CONTACT.afterHoursPhone}.`,
        ],
      },
      {
        heading: 'Not medical advice',
        paragraphs: [
          'Information on this site, including handouts, recommendations and resource lists, is general education. It is not medical advice for you and does not replace a visit with your clinician. Using the site does not by itself make you a BHW patient.',
        ],
      },
      {
        heading: 'Your patient portal account',
        bullets: [
          'Use only your own account, or one you are legally allowed to use for someone else, such as a child or a person you are guardian for.',
          'Keep the email or phone number you sign in with secure. Do not share your one-time sign-in codes with anyone.',
          'Tell us right away if you think someone else has used your account.',
          'Give us accurate information, and let us know when it changes.',
        ],
      },
      {
        heading: 'What you may not do',
        bullets: [
          'Use the site for anything unlawful, or to harass or threaten anyone.',
          'Try to get into accounts, records or parts of the site that are not yours.',
          'Interfere with the site, overload it, or copy it with automated tools.',
          'Send information you know is false.',
        ],
      },
      {
        heading: 'Our content',
        paragraphs: [
          'The text, handouts, images, logos and design on this site belong to BHW or the people who licensed them to us. You may print or save pages for your own personal use. Please ask us before you copy or share them for any other purpose.',
        ],
      },
      {
        heading: 'Links to other sites',
        paragraphs: [
          'Some pages link to sites run by others, such as community programs or companies whose products we recommend. We do not control those sites, and their own terms and privacy policies apply. Our Affiliate Disclosure explains when we may benefit from a link.',
        ],
      },
      {
        heading: 'Availability and changes',
        paragraphs: [
          'We work to keep the site accurate and running, but it may sometimes be unavailable or out of date. We may change or stop parts of the site at any time. If we change these terms, we will post the new version here with its effective date.',
        ],
      },
      {
        heading: 'Your privacy',
        paragraphs: [
          'Our Website Privacy Policy explains what the site collects. Our Notice of Privacy Practices explains how we protect your health information.',
        ],
      },
      {
        heading: 'Questions',
        paragraphs: [`Call ${PHONE}, or write to us at ${OFFICE}.`],
      },
    ],
  },

  accessibility: {
    slug: 'accessibility',
    eyebrow: 'Legal',
    title: 'Accessibility Statement',
    summary: 'We want everyone to be able to use mybhw.com, including people with disabilities.',
    status: 'approved',
    effective: 'Effective December 3, 2026',
    sections: [
      {
        heading: 'Our goal',
        paragraphs: [
          'We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.1 at level AA across mybhw.com, BHW Care Connect and the myBHW patient portal. We test as we build and fix problems as we find them.',
        ],
      },
      {
        heading: 'What we have built in',
        bullets: [
          'A “Skip to content” link, and pages you can use with a keyboard alone.',
          'Labels on every form field, and buttons that tell screen readers when they are switched on.',
          'Status messages that screen readers announce as they change.',
          'A light and a dark look, and less motion for people who turn on “reduce motion” in their device settings.',
          'Pages that fit phones and tablets without sideways scrolling.',
        ],
      },
      {
        heading: 'What we are still working on',
        bullets: [
          'The body map in the resource library uses a temporary figure. Every area it shows is also listed in text.',
          'Some handouts are PDFs that may not read well with every screen reader. Ask us and we will give you the same information in another format.',
        ],
      },
      {
        heading: 'Other ways to reach us',
        paragraphs: [
          `If any part of the site does not work for you, you can do the same thing by phone at ${PHONE}, or in person at the front desk. Free sign-language interpreters, large print and other aids are available. See our Nondiscrimination & Language Assistance page.`,
        ],
      },
      {
        heading: 'Tell us about a problem',
        paragraphs: [
          `If something on the site is hard to use, call ${PHONE} or send a note through Just Ask and choose “Something else”. Tell us the page and what went wrong. We will get back to you within 2 business days.`,
        ],
      },
    ],
  },

  'affiliate-disclosure': {
    slug: 'affiliate-disclosure',
    eyebrow: 'Legal',
    title: 'Affiliate Disclosure',
    summary: 'When NP Am recommends a product or service, here is how any discount codes and partner links work.',
    status: 'approved',
    effective: 'Effective December 3, 2026',
    sections: [
      {
        heading: 'Partner links and discount codes',
        paragraphs: [
          'Some of the products and services in the Ask NP Am resource library come with a discount code or a partner link. When you buy through one of these links, BHW earns a commission or another benefit from that company. Using the code does not cost you more, and often saves you money.',
        ],
      },
      {
        heading: 'How we choose what to recommend',
        bullets: [
          'We recommend only what we would suggest to our own patients and families.',
          'A partnership never decides what we recommend. Many items on the list earn us nothing.',
          'Where a store brand, generic or free option works just as well, we say so.',
        ],
      },
      {
        heading: 'Your care comes first',
        paragraphs: [
          'You never have to buy anything we recommend, and choosing not to will never affect your care. A recommendation on this site is general education, not advice for you. Ask your clinician before starting a supplement or product, especially if you take medicines.',
        ],
      },
      {
        heading: 'Questions',
        paragraphs: [`If you want to know whether a specific link or code benefits BHW, ask us at ${PHONE}.`],
      },
    ],
  },
}

export function isLegalSlug(slug: string): slug is LegalSlug {
  return Object.prototype.hasOwnProperty.call(LEGAL_PAGES, slug)
}

export const legalHref = (slug: LegalSlug, anchor?: string) => `#/${slug}${anchor ? `?section=${anchor}` : ''}`
