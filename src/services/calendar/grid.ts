export function gridMetrics(
  available: number | undefined,
  weeks: number,
  fontScale: number,
  spacing: "wide" | "normal" | "dense",
) {
  const scale = Math.min(1.5, Math.max(1, fontScale));
  const header = Math.ceil(30 * scale);
  const date = Math.ceil(24 * scale) + 6;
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

// A single press target can straddle a month boundary. Split only its paint,
// keeping the title on the current month when the start is outside the month.
export function monthParts(dates: string[], left: number, right: number, month?: string) {
  const parts: { outside: boolean; days: number }[] = [];
  for (let i = left; i <= right; i++) {
    const outside = month !== undefined && dates[i].slice(0, 7) !== month;
    const last = parts.at(-1);
    if (last && last.outside === outside) last.days++;
    else parts.push({ outside, days: 1 });
  }
  return parts;
}
