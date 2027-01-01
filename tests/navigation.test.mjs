import test from "node:test";
import assert from "node:assert/strict";
import { capsuleLayout, liquidFrame } from "../src/navigation/metrics.ts";

const safe = { left: 0, right: 0, bottom: 0 };
test("capsule uses a single system inset and leaves only scroll clearance when hidden", () => {
  for (const bottom of [0, 16, 34, 48]) {
    const edges = { ...safe, bottom };
    const bar = capsuleLayout(390, 1, edges, false);
    assert.equal(bar.width, 350);
    assert.equal(bar.height, 64);
    assert.equal(bar.bottom, bottom + 12);
    assert.equal(bar.inset, bottom + 76);
    assert.equal(capsuleLayout(390, 1, edges, true).inset, 0);
  }
});
test("five equal targets stay inside safe edges across folds, resizes and font scales", () => {
  for (const width of [254, 280, 320, 359, 360, 390, 520, 740, 1280, 320]) {
    for (const font of [0.85, 1, 1.3, 2]) {
      const left = width > 520 ? 48 : 0;
      const bar = capsuleLayout(width, font, { ...safe, left }, false);
      assert.ok(bar.width <= 480 && (width - bar.width) / 2 >= left);
      assert.equal(bar.width, 5 * bar.slot + 2 * (bar.padding + 1));
      assert.ok(bar.slot >= 48 && bar.height - 2 * (bar.padding + 1) >= 48);
      assert.ok(bar.label * bar.scale * 4.8 <= bar.slot + 0.001);
    }
  }
  assert.equal(capsuleLayout(900, 2, safe, false).height, 72);
  assert.equal(capsuleLayout(900, 1, safe, false).width, 480);
});

test("floating margins, circular resting positions and safe edges survive resize", () => {
  for (const width of [280, 320, 344, 390, 520, 768, 1280]) {
    const { width: bar, slot, diameter } = capsuleLayout(width, 1, safe, false);
    assert.equal(bar, Math.min(480, Math.max(254, width - 40)));
    assert.ok(diameter >= 48 && diameter <= slot && diameter <= 50);
    for (let i = 0; i < 5; i++) {
      assert.deepEqual(liquidFrame(i, i, slot, diameter), {
        translateX: i * slot,
        scaleX: 1,
        scaleY: 1,
      });
    }
  }
});
test("liquid stretch mirrors direction and stays on the track during rapid reversals", () => {
  const { slot, diameter } = capsuleLayout(390, 1, safe, false);
  const forward = liquidFrame(1.75, 1.5, slot, diameter);
  const reverse = liquidFrame(2.25, 2.5, slot, diameter);
  assert.equal(forward.translateX + reverse.translateX, 4 * slot);
  assert.ok(forward.scaleX > 1 && forward.scaleY < 1);
  assert.equal(forward.scaleX, reverse.scaleX);
  for (const [head, tail] of [
    [4, 0],
    [0, 4],
    [4.03, 3.9],
    [-0.1, 0.15],
    [2.5, 1.9],
  ]) {
    const { translateX, scaleX } = liquidFrame(head, tail, slot, diameter);
    const center = translateX + slot / 2;
    assert.ok(scaleX <= 1.56);
    assert.ok(
      center >= (diameter * scaleX) / 2 &&
        center + (diameter * scaleX) / 2 <= slot * 5,
    );
  }
});
