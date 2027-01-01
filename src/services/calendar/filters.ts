const types = ["DAYS", "커플", "Google Calendar", "D-Day", "Task"] as const;
export type Source = (typeof types)[number];

export function availableSources(paired: boolean) {
  return types.filter((s) => paired || s !== "커플");
}

// Keep legacy single-source values and the per-user storage key.
export function readSources(raw: string | null, paired = true) {
  const available = availableSources(paired);
  const values = raw?.split("|");
  const selected = available.filter((s) => values?.includes(s));
  return selected.length && values?.every((s) => types.includes(s as Source))
    ? selected
    : available;
}

export function encodeSources(selected: Source[], paired: boolean) {
  const available = availableSources(paired);
  const chosen = available.filter((s) => selected.includes(s));
  return !chosen.length || chosen.length === available.length
    ? "전체"
    : chosen.join("|");
}

export function eventSource(selected: Source[]) {
  const local = selected.includes("DAYS");
  const remote = selected.includes("Google Calendar");
  // Only suppress linked local copies when also displaying their Google versions.
  return local && remote
    ? "전체"
    : local
      ? "DAYS"
      : remote
        ? "Google Calendar"
        : "";
}
