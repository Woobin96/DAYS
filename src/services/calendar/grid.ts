export function gridMetrics(
  available: number | undefined,
  weeks: number,
  fontScale: number,
  spacing: "wide" | "normal" | "dense",
) {
  const scale = Math.min(1.5, Math.max(1, fontScale));
  const header = Math.ceil(26 * scale);
  const date = Math.ceil(24 * scale) + 2;
  const step =
    Math.ceil({ wide: 20, normal: 18, dense: 16 }[spacing] * scale) +
    (spacing === "wide" ? 3 : 2);
  // The list already excludes the safe-area top and fixed month selector.
  const height =
    available === undefined
      ? date + 4 * step + 1
      : Math.max(
          date + 2 * step + 1,
          Math.floor((available - header - 2) / weeks),
        );
  const capacity = Math.floor((height - date - 1) / step);
  return { header, date, step, height, capacity };
}
