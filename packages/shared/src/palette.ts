/**
 * The locked palette: "Apollo" by AdamCYounis, 46 colours.
 *
 * This is not an arbitrary choice — every opaque pixel in the source tileset
 * already falls inside this palette, so locking to it means generated art and
 * handmade art are quantised to the same target. Ramps are grouped six-wide,
 * dark to light, which is what the quantiser in M3 will use to pick shades.
 */

export const RAMPS = {
  blue: ['#172038', '#253a5e', '#3c5e8b', '#4f8fba', '#73bed3', '#a4dddb'],
  green: ['#19332d', '#25562e', '#468232', '#75a743', '#a8ca58', '#d0da91'],
  bark: ['#4d2b32', '#7a4841', '#ad7757', '#c09473', '#d7b594', '#e7d5b3'],
  amber: ['#341c27', '#602c2c', '#884b2b', '#be772b', '#de9e41', '#e8c170'],
  ember: ['#241527', '#411d31', '#752438', '#a53030', '#cf573c', '#da863e'],
  violet: ['#1e1d39', '#402751', '#7a367b', '#a23e8c', '#c65197', '#df84a5'],
  grey: ['#090a14', '#10141f', '#151d28', '#202e37', '#394a50', '#577277', '#819796', '#a8b5b2', '#c7cfcc', '#ebede9'],
} as const;

export type RampName = keyof typeof RAMPS;

export const PALETTE: readonly string[] = Object.values(RAMPS).flat();

/** Shade 0 is darkest. Indices clamp rather than wrap, so shade(r, 99) is the lightest. */
export function shade(ramp: RampName, index: number): string {
  const r = RAMPS[ramp];
  return r[Math.max(0, Math.min(r.length - 1, Math.round(index)))];
}

export function hexToInt(hex: string): number {
  return parseInt(hex.slice(1), 16);
}

/** Nearest palette colour by squared RGB distance. Used to keep any stray colour in-style. */
export function quantise(hex: string): string {
  const target = hexToInt(hex);
  const [tr, tg, tb] = [(target >> 16) & 255, (target >> 8) & 255, target & 255];
  let best = PALETTE[0];
  let bestDist = Infinity;
  for (const candidate of PALETTE) {
    const c = hexToInt(candidate);
    const dr = ((c >> 16) & 255) - tr;
    const dg = ((c >> 8) & 255) - tg;
    const db = (c & 255) - tb;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}
