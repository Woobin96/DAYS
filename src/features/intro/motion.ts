export const revealMs = 400;
export const exitMs = 150;

// The opaque rows of days-splash.png span 204..819 in the 1024px square.
// Centre the visible symbol and line of text together, ignoring transparent padding.
export function geometry(width: number, height: number) {
  const size = Math.min(width * 0.36, height * 0.32, 196);
  const image = size * 1.38;
  const padding = image * (204 / 1024);
  const lineHeight = Math.ceil(size * 0.26);
  const groupHeight = image / 2 - padding + size * 0.55 + lineHeight;
  return { image, padding, groupHeight, lineHeight, fontSize: size * 0.21 };
}

// The preview and the UI worklet share this quadratic ease-out curve.
export function frame(elapsed: number) {
  "worklet";
  const t = Math.min(1, Math.max(0, elapsed / revealMs));
  const opacity = 1 - (1 - t) ** 2;
  return { opacity, scale: 0.97 + 0.03 * opacity };
}
