/**
 * The maths behind the amount keypad on the Record Payment screen.
 *
 * The screen types rupees through its own keypad rather than the OS keyboard,
 * so the "what does this key do" rule lives here, where it can be tested
 * without React Native.
 *
 * The amount is carried as a **string** all the way to `Number(amount)` at
 * save time, exactly as the old text field did, so an empty field stays
 * distinguishable from a zero.
 */

/** ₹99,99,999 — past any single physiotherapy payment, short of overflowing the display. */
export const MAX_AMOUNT_DIGITS = 7;

/** Paise, where a record already has them. The keypad can't type a decimal point. */
const MAX_DECIMALS = 2;

/** Shown to a doctor who hasn't recorded a payment yet, so the row is never empty. */
export const FALLBACK_QUICK_AMOUNTS = [300, 500, 800, 1000];

/**
 * Applies one keypad press. `key` is a run of digits ('7', '00') or 'delete'.
 * Anything else, or a press that would overflow, leaves the value alone.
 */
export function applyAmountKey(value: string, key: string): string {
  if (key === 'delete') return value.slice(0, -1);
  if (!/^\d+$/.test(key)) return value;

  // ₹0 is not a payment and "007" is not a number anyone means, so a leading
  // zero is simply ignored rather than typed and then cleaned up at save time.
  if (value === '' && /^0+$/.test(key)) return value;

  const next = value + key;
  const [whole, decimals] = next.split('.');
  if (whole.length > MAX_AMOUNT_DIGITS) return value;
  if (decimals !== undefined && decimals.length > MAX_DECIMALS) return value;

  return next;
}

/**
 * Groups the rupees the Indian way — 1,20,000, not 120,000 — and keeps any
 * decimal tail exactly as it was typed, so a half-typed "500." still reads back.
 */
export function formatAmountDisplay(value: string): string {
  if (!value) return '';

  const [whole, decimals] = value.split('.');
  const grouped = groupIndian(whole);

  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}

function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;

  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);

  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
}

/**
 * The quick-amount chips: this doctor's own most-used fees, commonest first,
 * then laid out in rising order so the row reads like a price list.
 *
 * Only whole rupees are offered, because that is all the keypad can type —
 * a chip the person could not have reached any other way would be a trap.
 */
export function suggestQuickAmounts(amounts: number[], count = 4): number[] {
  const tally = new Map<number, number>();

  for (const amount of amounts) {
    if (!Number.isInteger(amount) || amount <= 0) continue;
    tally.set(amount, (tally.get(amount) ?? 0) + 1);
  }

  if (tally.size === 0) return FALLBACK_QUICK_AMOUNTS.slice(0, count);

  return [...tally.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, count)
    .map(([amount]) => amount)
    .sort((a, b) => a - b);
}
