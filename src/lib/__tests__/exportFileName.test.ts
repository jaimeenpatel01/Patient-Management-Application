import {
  slugifyFileNamePart,
  invoiceFileName,
  patientSummaryFileName,
  attendanceEventFileName,
  dataExportFileName,
} from '../exportFileName';

// A fixed "today" so the fallbacks are assertable. Local noon, so no timezone
// can roll the date back a day.
const TODAY = new Date(2026, 2, 14, 12, 0, 0);

describe('slugifyFileNamePart', () => {
  it('joins words with hyphens', () => {
    expect(slugifyFileNamePart('Rahul Sharma', 'Patient')).toBe('Rahul-Sharma');
  });

  it('drops characters that break a file:// path', () => {
    expect(slugifyFileNamePart('Dr. R/K #2 (100%)', 'Patient')).toBe('Dr-R-K-2-100');
  });

  it('folds accents to ASCII rather than dropping the letter', () => {
    expect(slugifyFileNamePart('José Álvarez', 'Patient')).toBe('Jose-Alvarez');
  });

  it('trims leading and trailing separators', () => {
    expect(slugifyFileNamePart('  --Anita--  ', 'Patient')).toBe('Anita');
  });

  it('caps the length without leaving a trailing hyphen', () => {
    const slug = slugifyFileNamePart('a'.repeat(38) + ' bcdef', 'Patient');
    expect(slug).toBe('a'.repeat(38));
    expect(slug.length).toBeLessThanOrEqual(40);
  });

  it('keeps a word that ends exactly on the cap', () => {
    expect(slugifyFileNamePart('a'.repeat(40) + ' bcdef', 'Patient')).toBe('a'.repeat(40));
  });

  it('hard-cuts a single word with no earlier boundary', () => {
    expect(slugifyFileNamePart('a'.repeat(50), 'Patient')).toBe('a'.repeat(40));
  });

  it('falls back when nothing printable survives', () => {
    expect(slugifyFileNamePart('राहुल शर्मा', 'Patient')).toBe('Patient');
    expect(slugifyFileNamePart('', 'Patient')).toBe('Patient');
    expect(slugifyFileNamePart(null, 'Patient')).toBe('Patient');
    expect(slugifyFileNamePart(undefined, 'Patient')).toBe('Patient');
  });
});

describe('invoiceFileName', () => {
  it('names the file after the invoice, the patient and the payment date', () => {
    expect(invoiceFileName('INV-6A1B2C3D', 'Rahul Sharma', '2026-01-09', TODAY)).toBe(
      'INV-6A1B2C3D-Rahul-Sharma-2026-01-09.pdf'
    );
  });

  it('falls back to today when the payment has no date', () => {
    expect(invoiceFileName('INV-6A1B2C3D', 'Rahul Sharma', null, TODAY)).toBe(
      'INV-6A1B2C3D-Rahul-Sharma-2026-03-14.pdf'
    );
  });

  it('keeps only the date when the stored value carries a time', () => {
    expect(invoiceFileName('INV-1', 'A B', '2026-01-09T18:30:00Z', TODAY)).toBe(
      'INV-1-A-B-2026-01-09.pdf'
    );
  });

  it('still produces a usable name for an unnamed patient', () => {
    expect(invoiceFileName('INV-1', '', '2026-01-09', TODAY)).toBe('INV-1-Patient-2026-01-09.pdf');
  });
});

describe('patientSummaryFileName', () => {
  it('names the file after the patient and the day it was generated', () => {
    expect(patientSummaryFileName('Rahul Sharma', TODAY)).toBe('Rahul-Sharma-Summary-2026-03-14.pdf');
  });
});

describe('attendanceEventFileName', () => {
  it('names the event after the patient and the visit date', () => {
    expect(attendanceEventFileName('Rahul Sharma', '2026-01-09', TODAY)).toBe(
      'Rahul-Sharma-Visit-2026-01-09.ics'
    );
  });
});

describe('dataExportFileName', () => {
  it('names each dataset and format', () => {
    expect(dataExportFileName('patients', 'csv', TODAY)).toBe('PhysioDesk-Patients-2026-03-14.csv');
    expect(dataExportFileName('payments', 'pdf', TODAY)).toBe('PhysioDesk-Payments-2026-03-14.pdf');
    expect(dataExportFileName('attendance', 'csv', TODAY)).toBe('PhysioDesk-Attendance-2026-03-14.csv');
  });
});
