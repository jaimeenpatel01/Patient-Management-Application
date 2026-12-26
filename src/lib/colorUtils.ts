/**
 * Colour helpers for building theme-derived tints at runtime.
 *
 * These exist so components can derive a translucent variant of a palette
 * colour instead of hardcoding an rgba() literal. A hardcoded tint is a
 * silent theming bug: it keeps the light palette's RGB in dark mode, where it
 * either disappears into the surface or glares against it.
 */

/** Expands #abc to #aabbcc and strips the leading hash. Returns null if unparseable. */
function normalizeHex(hex: string): string | null {
  const raw = hex.trim().replace(/^#/, '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  return /^[0-9a-fA-F]{6}$/.test(full) ? full : null;
}

/**
 * Returns `color` as an `rgba()` string at the given alpha.
 *
 * Anything that isn't a 3- or 6-digit hex is returned unchanged — palette
 * values that are already `rgba()` pass through rather than throwing, so a
 * token swap can never crash a screen.
 *
 * @param alpha 0–1; clamped.
 */
export function withAlpha(color: string, alpha: number): string {
  const full = normalizeHex(color);
  if (!full) return color;

  const n = parseInt(full, 16);
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
