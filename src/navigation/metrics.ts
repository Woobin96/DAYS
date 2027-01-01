// Coordinates are relative to the full tab scene (including the system inset).
export function capsuleLayout(
  width: number,
  fontScale: number,
  safe: { left: number; right: number; bottom: number },
  hidden: boolean,
) {
  const available = Math.max(0, width - 2 * Math.max(safe.left, safe.right));
  const margin = Math.min(20, Math.max(0, (available - 254) / 2));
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
  const diameter = Math.min(slot, height - 2 * (padding + 1));
  return {
    width: barWidth,
    padding,
    slot,
    diameter,
    height,
    label,
    scale,
    bottom,
    hidden,
    inset: hidden ? 0 : bottom + height,
  };
}

/** The faster spring pulls the leading edge in either direction. */
export function liquidFrame(
  head: number,
  tail: number,
  slot: number,
  diameter: number,
) {
  "worklet";
  const center = Math.max(0, Math.min(4, (head + tail) / 2));
  const separation = Math.abs(head - tail) * slot;
  const edgeRoom = Math.min(center, 4 - center) * slot;
  const stretch =
    diameter > 0
      ? Math.min(0.56, (separation * 1.6) / diameter, (2 * edgeRoom) / diameter)
      : 0;
  return {
    translateX: center * slot,
    scaleX: 1 + stretch,
    scaleY: 1 - stretch * 0.1,
  };
}
