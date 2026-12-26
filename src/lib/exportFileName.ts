/**
 * Names for the files the app generates and hands to the share sheet.
 *
 * `Print.printToFileAsync` writes its PDF under a random cache name
 * (`.../Print/3f1e9a2c-0b44-4e71.pdf`), and that is the name the share target
 * offers and the name the doctor is left with in Downloads or a WhatsApp
 * thread. Every generated file is therefore renamed to say what it holds, who
 * it is about and when it was made, with the date last in `YYYY-MM-DD` so a
 * folder listing sorts chronologically.
 *
 * Names stay on ASCII letters, digits and hyphens. The path is concatenated
 * into a `file://` URI before it is written and shared, and spaces, `#`, `%`
 * and `?` break that; a name that reduces to nothing (a patient recorded in
 * Devanagari, say) falls back to a generic word rather than an empty segment.
 */
import { toLocalDateString } from './formatters';

/** Long enough to stay recognisable, short enough for any download manager. */
const MAX_PART_LENGTH = 40;

const COMBINING_MARKS = /[̀-ͯ]/g;
const NON_FILENAME_CHARS = /[^a-zA-Z0-9]+/g;
const LEADING_ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

/** Reduces free text (a patient's name, an invoice number) to one safe segment. */
export function slugifyFileNamePart(value: string | null | undefined, fallback: string): string {
  const slug = String(value ?? '')
    // Decompose accents so "José" survives as "Jose" rather than "Jos".
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .replace(NON_FILENAME_CHARS, '-')
    .replace(/^-+|-+$/g, '');
  return truncate(slug) || fallback;
}

/** Caps a slug, dropping a word the cut left half-finished where it can. */
function truncate(slug: string): string {
  if (slug.length <= MAX_PART_LENGTH) return slug;
  const cut = slug.slice(0, MAX_PART_LENGTH);
  if (slug[MAX_PART_LENGTH] === '-') return cut;
  const lastSeparator = cut.lastIndexOf('-');
  // A single word longer than the cap has nothing to fall back to.
  return lastSeparator > 0 ? cut.slice(0, lastSeparator) : cut;
}

/** The record's own date when it has one, else today — never an empty segment. */
function dateStamp(value: string | null | undefined, today: Date): string {
  const match = LEADING_ISO_DATE.exec(value ?? '');
  return match ? match[0] : toLocalDateString(today);
}

/** `INV-6A1B2C3D-Rahul-Sharma-2026-03-14.pdf` */
export function invoiceFileName(
  invoiceNumber: string,
  patientName: string | null | undefined,
  paymentDate: string | null | undefined,
  today: Date = new Date()
): string {
  const number = slugifyFileNamePart(invoiceNumber, 'Invoice');
  const patient = slugifyFileNamePart(patientName, 'Patient');
  return `${number}-${patient}-${dateStamp(paymentDate, today)}.pdf`;
}

/** `Rahul-Sharma-Summary-2026-03-14.pdf` */
export function patientSummaryFileName(
  patientName: string | null | undefined,
  today: Date = new Date()
): string {
  return `${slugifyFileNamePart(patientName, 'Patient')}-Summary-${toLocalDateString(today)}.pdf`;
}

/** `Rahul-Sharma-Visit-2026-03-14.ics` */
export function attendanceEventFileName(
  patientName: string | null | undefined,
  attendanceDate: string | null | undefined,
  today: Date = new Date()
): string {
  const patient = slugifyFileNamePart(patientName, 'Patient');
  return `${patient}-Visit-${dateStamp(attendanceDate, today)}.ics`;
}

export type ExportDataset = 'patients' | 'payments' | 'attendance';

const DATASET_LABELS: Record<ExportDataset, string> = {
  patients: 'Patients',
  payments: 'Payments',
  attendance: 'Attendance',
};

/**
 * `PhysioDesk-Patients-2026-03-14.csv` — a whole-dataset export lands among a
 * doctor's other downloads, so it carries the app name as well as the dataset.
 */
export function dataExportFileName(
  dataset: ExportDataset,
  format: 'csv' | 'pdf',
  today: Date = new Date()
): string {
  return `PhysioDesk-${DATASET_LABELS[dataset]}-${toLocalDateString(today)}.${format}`;
}
