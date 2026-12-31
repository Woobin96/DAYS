// Offline only. Use sharp from the design toolchain, never the app runtime.
const sharp = require("sharp");
const { readFileSync } = require("node:fs");
const svg = readFileSync("assets/brand/days-symbol.svg", "utf8");
const body = svg.replace(/<circle\b[^>]*\/>/, "");
if (body === svg) throw Error("DAY SPLIT point missing");
Promise.all([
  sharp(Buffer.from(body), { density: 432 }).png().toFile("assets/brand/intro-d.png"),
  // Avoid an additional launcher mark on the system splash.
  sharp({ create: { width: 288, height: 288, channels: 4, background: "#00000000" } })
    .png().toFile("assets/brand/intro-blank.png"),
]).catch((error) => { console.error(error); process.exitCode = 1; });
