import test from "node:test";
import assert from "node:assert/strict";
import { dark, light, brandColors } from "../src/theme/tokens.ts";
import { pageMetrics } from "../src/theme/layout.ts";

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}
function legible(ink, paper) {
  const a = luminance(ink),
    b = luminance(paper);
  assert.ok(
    (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
    ink + " / " + paper,
  );
}
test("Light and dark reading surfaces, selections and actions keep 4.5:1 contrast", () => {
  for (const c of [light, dark]) {
    for (const bg of [
      c.background,
      c.surface,
      c.elevated,
      c.secondary,
      c.paper,
    ])
      for (const text of [
        c.text,
        c.textSecondary,
        c.muted,
        c.primary,
        c.error,
        c.success,
        c.warning,
      ])
        legible(text, bg);
    legible(c.primary, c.selected);
    legible(c.onPrimary, c.primary);
    legible(brandColors.midnight, c.accent);
  }
});
test("Safe width and text scale determine column count on a fold or rotation", () => {
  const flat = { left: 0, right: 0 };
  assert.deepEqual(pageMetrics(320, 1, flat), {
    gutter: 16,
    narrow: false,
    compact: true,
    wide: false,
  });
  assert.equal(pageMetrics(280, 1, flat).narrow, true);
  assert.equal(pageMetrics(390, 1, flat).gutter, 20);
  assert.equal(pageMetrics(820, 1, { left: 24, right: 16 }).wide, false);
  assert.equal(pageMetrics(820, 1, flat).wide, true);
  assert.equal(pageMetrics(1024, 1.5, flat).wide, false);
  assert.equal(pageMetrics(1280, 1.5, flat).wide, true);
});
