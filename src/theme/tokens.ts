export const brandColors = {
  accent: "#FF9355",
  midnight: "#17181C",
  ivory: "#FFF5EB",
};
const { accent, midnight, ivory } = brandColors;
export const dark = {
  background: midnight,
  surface: "#212227",
  elevated: "#2B2C32",
  secondary: "#292A30",
  text: "#FAF7F2",
  textSecondary: "#D4D1CB",
  muted: "#B2AFAE",
  border: "#393A40",
  calendarBackground: midnight,
  calendarWeek: "#393B42",
  calendarDay: "#2F3137",
  accent,
  primary: accent,
  selected: "#482F22",
  onPrimary: midnight,
  disabled: "#5F6067",
  blue: "#89B4FA",
  purple: "#CE9BFA",
  success: "#9ED8AA",
  warning: "#EAC47A",
  error: "#FF9590",
  scrim: "#08090DB8",
  paper: "#302720",
};
export const light: typeof dark = {
  background: "#FCFBF8",
  surface: "#FFFFFF",
  elevated: "#FFFFFF",
  secondary: "#F0EEE9",
  text: midnight,
  textSecondary: "#494846",
  muted: "#676461",
  border: "#E4E1DA",
  calendarBackground: "#FAF9F6",
  calendarWeek: "#DDDAD4",
  calendarDay: "#E8E5DF",
  accent,
  primary: "#A44212",
  selected: "#FFE5D1",
  onPrimary: "#FFFFFF",
  disabled: "#C4C1BA",
  blue: "#245DA6",
  purple: "#7943A8",
  success: "#24633B",
  warning: "#805200",
  error: "#AE3038",
  scrim: "#17181C70",
  paper: ivory,
};
export const spacing = [4, 8, 12, 16, 20, 24, 32, 40, 48] as const;
export const radius = { small: 6, medium: 10, large: 12, card: 16 };
export const motion = { micro: 150, change: 210, screen: 260 };
export const typography = {
  display: [32, "SemiBold", "600"],
  h1: [28, "SemiBold", "600"],
  h2: [22, "SemiBold", "600"],
  h3: [18, "SemiBold", "600"],
  large: [16, "Medium", "500"],
  body: [15, "Regular", "400"],
  caption: [13, "Regular", "400"],
  label: [13, "SemiBold", "600"],
} as const;
// Saved swatches also appear in editors, so keep the original palette stable.
export const swatches = [
  dark.primary,
  "#F29CB5",
  "#BDA5F8",
  dark.blue,
  dark.success,
  dark.warning,
  "#F28B82",
] as const;
export const inkColors = { dark: "#101116", light: "#FFFFFF" };
