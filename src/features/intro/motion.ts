// Use one clock so the symbol and wordmark stay in sync across JS stalls.
const logoEnd = 600;
const nameStart = 200;
const nameEnd = 760;
export const revealEnd = nameEnd + 160;
export const total = revealEnd + 280;

export function geometry(width: number, height: number) {
  const size = Math.min(width * 0.36, height * 0.32, 196);
  // days-splash.png includes the dot and a larger transparent margin than intro-d.
  return { image: size * 1.38, nameTop: size * 0.55, fontSize: size * 0.21 };
}

function fade(ms: number, start: number, end: number) {
  "worklet";
  const t = Math.min(1, Math.max(0, (ms - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

export function frame(ms: number) {
  "worklet";
  return {
    logo: fade(ms, 0, logoEnd),
    name: fade(ms, nameStart, nameEnd),
    overlay: 1 - fade(ms, revealEnd, total),
  };
}
