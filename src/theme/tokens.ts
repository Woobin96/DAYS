import brand from "@/constants/brand.json";
export const dark = {
  background: brand.midnight,
  surface: "#24272D",
  secondary: "#1B1E24",
  primary: "#FF9355",
  text: "#F7F7F5",
  muted: "#A0A4AE",
  border: "#343842",
  disabled: "#555962",
  blue: "#89B4FA",
  purple: "#CE9BFA",
  success: "#9ED8AA",
  warning: "#EAC47A",
  error: "#E57373",
  onPrimary: brand.midnight,
};
export const light: typeof dark = {
  background: "#F7F7F5",
  surface: "#FFFFFF",
  secondary: "#EEEEEC",
  primary: "#C45520",
  text: brand.midnight,
  muted: "#646872",
  border: "#E3E3E3",
  disabled: "#CFD0D3",
  blue: "#245DA6",
  purple: "#7943A8",
  success: "#24633B",
  warning: "#875500",
  error: "#B33131",
  onPrimary: "#FFFFFF",
};
export const spacing = [4, 8, 12, 16, 24, 32, 48] as const;
export const radius = { small: 8, medium: 12, large: 16, card: 20 };
export const typography = {
  display: [32, "Bold", "700"],
  h1: [28, "Bold", "700"],
  h2: [22, "SemiBold", "600"],
  h3: [18, "SemiBold", "600"],
  large: [16, "Medium", "500"],
  body: [14, "Regular", "400"],
  caption: [12, "Regular", "400"],
} as const;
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
// Slightly darker light-mode inks keep the small tab labels legible.
export const capsuleColors = {
  light: {
    surface: light.surface,
    border: "#E9E3DC",
    pill: "#FFE9DA",
    active: "#AA4818",
    inactive: "#6F6964",
    ripple: "#D9773926",
    shadow: "0px 4px 14px rgba(0,0,0,0.10)",
  },
  dark: {
    surface: "#24262C",
    border: "#35373D",
    pill: "#493125",
    active: dark.primary,
    inactive: "#A6A6AA",
    ripple: "#FF935526",
    shadow: "0px 4px 12px rgba(0,0,0,0.20)",
  },
} as const;
