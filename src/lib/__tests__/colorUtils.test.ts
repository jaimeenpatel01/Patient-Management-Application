/**
 * Unit tests for src/lib/colorUtils.ts
 *
 * Tests cover:
 *   withAlpha — 6-digit and 3-digit hex, hash-optional input, alpha clamping,
 *               and the pass-through contract for non-hex input (which is what
 *               keeps a palette swap from crashing a screen).
 */

import { withAlpha } from '../colorUtils';

describe('withAlpha', () => {
  it('converts 6-digit hex to rgba', () => {
    expect(withAlpha('#4FBF7B', 0.3)).toBe('rgba(79, 191, 123, 0.3)');
  });

  it('expands 3-digit hex', () => {
    expect(withAlpha('#0F0', 0.5)).toBe('rgba(0, 255, 0, 0.5)');
  });

  it('accepts hex without a leading hash', () => {
    expect(withAlpha('4FBF7B', 0.3)).toBe('rgba(79, 191, 123, 0.3)');
  });

  it('is case insensitive', () => {
    expect(withAlpha('#4fbf7b', 0.3)).toBe(withAlpha('#4FBF7B', 0.3));
  });

  it('handles the extremes', () => {
    expect(withAlpha('#000000', 0)).toBe('rgba(0, 0, 0, 0)');
    expect(withAlpha('#FFFFFF', 1)).toBe('rgba(255, 255, 255, 1)');
  });

  it('clamps alpha into 0–1', () => {
    expect(withAlpha('#FFFFFF', 2)).toBe('rgba(255, 255, 255, 1)');
    expect(withAlpha('#FFFFFF', -1)).toBe('rgba(255, 255, 255, 0)');
  });

  // A token that is already rgba() must survive untouched rather than throw.
  it('passes through non-hex input unchanged', () => {
    expect(withAlpha('rgba(1, 2, 3, 0.4)', 0.2)).toBe('rgba(1, 2, 3, 0.4)');
    expect(withAlpha('transparent', 0.2)).toBe('transparent');
    expect(withAlpha('#12345', 0.2)).toBe('#12345');
    expect(withAlpha('', 0.2)).toBe('');
  });
});
