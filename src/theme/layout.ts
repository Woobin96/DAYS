import { spacing } from "./tokens.ts";
export function pageMetrics(
  width: number,
  fontScale: number,
  safe: { left: number; right: number },
) {
  const available = width - safe.left - safe.right;
  return {
    gutter:
      available < 360 ? spacing[3] : available < 600 ? spacing[4] : spacing[6],
    wide: available >= 800 * Math.max(1, fontScale),
    narrow: available < 320 || fontScale > 1.25,
    compact: available < 360 || fontScale > 1.25,
  };
}
