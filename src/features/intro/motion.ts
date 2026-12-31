export const duration = {
  SIDE_VIEW: 300, TURN_AND_BOUNCE: 1850, IMPACT: 100,
  SETTLE: 200, BRAND_REVEAL: 350, EXIT: 200,
};

export function geometry(width: number, height: number) {
  // days-symbol.svg: translate(60 60) scale(1.38) translate(-66 -59)
  const size = Math.min(width * 0.36, height * 0.32, 196);
  const unit = size * 1.38 / 120;
  const radius = 7 * unit;
  const x = (86 - 66) * unit;
  return {
    size, radius, x, y: (30 - 59) * unit, logoHeight: 70 * unit,
    travel: width / 2 + radius + 1 - x, perspective: size * 5,
  };
}

export function bounce(ms: number) {
  "worklet";
  const first = ms < 650;
  const second = ms < 1250;
  const t = first ? ms / 650 : second ? (ms - 650) / 600 : (ms - 1250) / 600;
  const height = first ? 0.85 : second ? 0.55 : 0.30;
  const distance = first ? 1 - 0.45 * t : second ? 0.55 - 0.35 * t : 0.2 * (1 - t);
  const contact = Math.min(Math.abs(ms - 650), Math.abs(ms - 1250));
  const squash = Math.max(0, 1 - contact / 28);
  return { distance, rise: 4 * height * t * (1 - t), squash };
}

export function frame(ms: number, dotMs: number, g: ReturnType<typeof geometry>) {
  "worklet";
  const turn = Math.min(1, Math.max(0, (ms - 300) / 1850));
  const impact = Math.min(1, Math.max(0, (ms - 2150) / 100));
  const settle = Math.min(1, Math.max(0, (ms - 2250) / 200));
  const reveal = 1 - Math.pow(1 - Math.min(1, Math.max(0, (ms - 2450) / 350)), 3);
  const dot = bounce(dotMs);
  const squash = 0.12 * (dot.squash + impact * (1 - settle) ** 3);
  const scale = settle === 1 ? 1 : settle > 0
    ? settle < 0.4
      ? 0.98 + 0.035 * Math.sin(settle * Math.PI / 0.8)
      : 1 + 0.015 * (1 + Math.cos((settle - 0.4) * Math.PI / 0.6)) / 2
    : 1 - 0.02 * impact;
  return {
    rotation: 43 * (1 + Math.cos(turn * Math.PI)), scale,
    x: g.x + dot.distance * g.travel, y: g.y - dot.rise * g.logoHeight,
    squash, visible: ms >= 300, reveal, opacity: 1 - Math.max(0, ms - 2800) / 200,
  };
}
