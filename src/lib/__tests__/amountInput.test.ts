import {
  FALLBACK_QUICK_AMOUNTS,
  MAX_AMOUNT_DIGITS,
  applyAmountKey,
  formatAmountDisplay,
  suggestQuickAmounts,
} from '../amountInput';

describe('applyAmountKey', () => {
  it('appends a digit', () => {
    expect(applyAmountKey('', '5')).toBe('5');
    expect(applyAmountKey('5', '0')).toBe('50');
    expect(applyAmountKey('50', '00')).toBe('5000');
  });

  it('ignores a leading zero', () => {
    expect(applyAmountKey('', '0')).toBe('');
    expect(applyAmountKey('', '00')).toBe('');
  });

  it('allows zeros once there is a figure to hang them on', () => {
    expect(applyAmountKey('1', '0')).toBe('10');
  });

  it('deletes the last character', () => {
    expect(applyAmountKey('500', 'delete')).toBe('50');
    expect(applyAmountKey('5', 'delete')).toBe('');
    expect(applyAmountKey('', 'delete')).toBe('');
  });

  it('stops at the digit cap', () => {
    const atCap = '9'.repeat(MAX_AMOUNT_DIGITS);
    expect(applyAmountKey(atCap, '9')).toBe(atCap);

    // '00' is rejected whole rather than half-applied.
    const oneShort = '9'.repeat(MAX_AMOUNT_DIGITS - 1);
    expect(applyAmountKey(oneShort, '00')).toBe(oneShort);
  });

  it('keeps paise on a record that already has them', () => {
    expect(applyAmountKey('500.5', '0')).toBe('500.50');
    expect(applyAmountKey('500.50', '0')).toBe('500.50');
    expect(applyAmountKey('500.5', 'delete')).toBe('500.');
  });

  it('ignores anything that is not a digit run', () => {
    expect(applyAmountKey('500', '.')).toBe('500');
    expect(applyAmountKey('500', 'x')).toBe('500');
    expect(applyAmountKey('500', '')).toBe('500');
  });
});

describe('formatAmountDisplay', () => {
  it('groups rupees the Indian way', () => {
    expect(formatAmountDisplay('')).toBe('');
    expect(formatAmountDisplay('500')).toBe('500');
    expect(formatAmountDisplay('1234')).toBe('1,234');
    expect(formatAmountDisplay('12345')).toBe('12,345');
    expect(formatAmountDisplay('120000')).toBe('1,20,000');
    expect(formatAmountDisplay('1234567')).toBe('12,34,567');
  });

  it('keeps a decimal tail as typed', () => {
    expect(formatAmountDisplay('1234.5')).toBe('1,234.5');
    expect(formatAmountDisplay('500.')).toBe('500.');
  });
});

describe('suggestQuickAmounts', () => {
  it('falls back when there is no history', () => {
    expect(suggestQuickAmounts([])).toEqual(FALLBACK_QUICK_AMOUNTS);
  });

  it('offers the most-used fees, in rising order', () => {
    const history = [500, 500, 500, 300, 300, 1200, 800, 800];
    expect(suggestQuickAmounts(history)).toEqual([300, 500, 800, 1200]);
  });

  it('drops the rarest when there are more than asked for', () => {
    const history = [500, 500, 300, 300, 800, 800, 1200, 1200, 150];
    expect(suggestQuickAmounts(history, 2)).toEqual([300, 500]);
  });

  it('skips amounts the keypad could not type', () => {
    expect(suggestQuickAmounts([500.5, 0, -100, NaN, 500])).toEqual([500]);
  });
});
