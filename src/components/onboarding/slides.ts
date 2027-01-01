import type React from 'react';

import {
  DataHero,
  DocumentsHero,
  PaymentsHero,
  ReportsHero,
  SettingsHero,
  SummaryHero,
  WelcomeHero,
} from './OnboardingHeroes';

/**
 * The first-run walkthrough, in order.
 *
 * Seven slides, weighted to what a doctor cannot see from the tab bar — the
 * patient, attendance, appointment and payment lists are on screen the moment
 * the app opens, so none of them gets a slide of its own.
 *
 * `id` is the React key. `eyebrow` is absent only on the welcome slide, which
 * leads with the brand rather than a section label.
 */
export interface OnboardingSlide {
  id: string;
  eyebrow?: string;
  headline: string;
  body: string;
  Hero: React.ComponentType;
}

export const ONBOARDING_SLIDES: readonly OnboardingSlide[] = [
  {
    id: 'welcome',
    headline: 'Your whole clinic,\nin one app.',
    body: 'Patients, consultations, documents, courses, payments and GST invoices. Here is a quick tour — including the parts you will not spot from the home screen.',
    Hero: WelcomeHero,
  },
  {
    id: 'documents',
    eyebrow: 'DOCUMENTS',
    headline: 'X-rays and reports,\non the file.',
    body: 'Upload MRIs, prescriptions, progress photos and exercise sheets straight onto the patient. Stored privately, opened through a secure link.',
    Hero: DocumentsHero,
  },
  {
    id: 'summary',
    eyebrow: 'PATIENT SUMMARY',
    headline: 'A full history,\nin one tap.',
    body: 'Details, every visit and every payment, generated as a PDF you can print or hand to a referring doctor.',
    Hero: SummaryHero,
  },
  {
    id: 'payments',
    eyebrow: 'PAYMENTS & INVOICES',
    headline: 'Record it.\nInvoice it.',
    body: 'Cash or UPI; paid, pending or partial. Then a GST invoice on your clinic letterhead, ready to share as a PDF.',
    Hero: PaymentsHero,
  },
  {
    id: 'reports',
    eyebrow: 'REPORTS',
    headline: 'See how the\npractice is doing.',
    body: 'Six months of revenue, new against returning patients, sessions per patient, your busiest patients and your most common diagnoses.',
    Hero: ReportsHero,
  },
  {
    id: 'data',
    eyebrow: 'YOUR DATA',
    headline: 'Works offline.\nLeaves when you ask.',
    body: 'Record home visits with no signal and everything syncs when you are back. Export patients, payments or attendance whenever you like.',
    Hero: DataHero,
  },
  {
    id: 'settings',
    eyebrow: 'SET UP ONCE',
    headline: 'Make it yours,\nthen forget it.',
    body: 'Your clinic details and GSTIN feed every invoice. Theme, profile and password all sit in one place.',
    Hero: SettingsHero,
  },
];

export const ONBOARDING_SLIDE_COUNT = ONBOARDING_SLIDES.length;
