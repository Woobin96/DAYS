export const modes = ["system", "light", "dark"] as const;
export type Mode = (typeof modes)[number];
export function parseMode(value: unknown): Mode {
  return modes.find((mode) => mode === value) ?? "system";
}
