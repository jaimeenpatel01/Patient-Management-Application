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
 * `id` is both the React key and the i18n namespace: `onboarding.<id>.headline`.
 * `hasEyebrow` is false only for the welcome slide, which leads with the brand
 * rather than a section label.
 */
export interface OnboardingSlide {
  id: string;
  hasEyebrow: boolean;
  Hero: React.ComponentType;
}

export const ONBOARDING_SLIDES: readonly OnboardingSlide[] = [
  { id: 'welcome', hasEyebrow: false, Hero: WelcomeHero },
  { id: 'documents', hasEyebrow: true, Hero: DocumentsHero },
  { id: 'summary', hasEyebrow: true, Hero: SummaryHero },
  { id: 'payments', hasEyebrow: true, Hero: PaymentsHero },
  { id: 'reports', hasEyebrow: true, Hero: ReportsHero },
  { id: 'data', hasEyebrow: true, Hero: DataHero },
  { id: 'settings', hasEyebrow: true, Hero: SettingsHero },
];

export const ONBOARDING_SLIDE_COUNT = ONBOARDING_SLIDES.length;
