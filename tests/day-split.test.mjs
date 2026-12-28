import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function checkPNG(path, size, type) {
  const file = readFileSync(path);
  assert.equal(file.toString("hex", 0, 8), "89504e470d0a1a0a", path);
  assert.equal(file.readUInt32BE(16), size, path);
  assert.equal(file.readUInt32BE(20), size, path);
  assert.equal(file[25], type, path);
}

test("DAY SPLIT launchers are opaque RGB, layers and in-app marks use alpha", () => {
  const png = (name, type, size = 1024) =>
    checkPNG("assets/brand/days-" + name + ".png", size, type);
  for (const name of ["icon", "adaptive-background"]) png(name, 2);
  for (const name of [
    "adaptive-foreground",
    "monochrome",
    "notification",
    "splash",
  ])
    png(name, 6);
  for (const name of ["light", "dark"]) png(name, 6, 256);
});

test("DAY SPLIT web links and manifest icons resolve to the requested PNG sizes", () => {
  const root = "public/day-split/";
  const html = readFileSync("public/index.html", "utf8");
  for (const file of [
    "site.webmanifest",
    "icon-180.png",
    "favicon-16.png",
    "favicon-32.png",
    "favicon-48.png",
  ])
    assert.ok(html.includes('href="/day-split/' + file + '"'));
  for (const size of [16, 32, 48])
    checkPNG(root + "favicon-" + size + ".png", size, 6);
  checkPNG(root + "icon-180.png", 180, 2);
  const { icons } = JSON.parse(readFileSync(root + "site.webmanifest", "utf8"));
  for (const size of [192, 512]) {
    const icon = icons.find((i) => i.sizes === size + "x" + size);
    checkPNG(root + icon.src, size, 2);
  }
});
