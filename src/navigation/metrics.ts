// Coordinates are relative to the full tab scene (including the system inset).
export function capsuleLayout(
  width: number,
  fontScale: number,
  safe: { left: number; right: number; bottom: number },
  hidden: boolean,
) {
  const available = Math.max(0, width - 2 * Math.max(safe.left, safe.right));
  const margin = Math.min(
    available < 360 ? 10 : 20,
    Math.max(0, (available - 254) / 2),
  );
  const barWidth = Math.min(480, available - 2 * margin);
  const padding = barWidth >= 254 ? 6 : 2;
  const trackWidth = Math.max(0, barWidth - 2 * (padding + 1));
  const slot = trackWidth / 5;
  // Fit the longest label (Calendar), including fallback fonts.
  const label = Math.min(slot < 60 ? 10 : 11, slot / 5);
  const scale = Math.max(1, Math.min(1.5, slot / (label * 4.8 || 1)));
  const height =
    64 + Math.ceil(16 * (Math.min(scale, Math.max(1, fontScale)) - 1));
  const bottom = safe.bottom + 12;
  return {
    width: barWidth,
    padding,
    slot,
    height,
    label,
    scale,
    bottom,
    hidden,
    inset: hidden ? 0 : bottom + height,
  };
}
