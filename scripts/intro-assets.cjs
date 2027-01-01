// Offline only. Use sharp from the design toolchain, never the app runtime.
const sharp = require("sharp");
// Only the transparent native splash needs generation. The complete DAY SPLIT
// mark comes directly from days-splash.png.
sharp({ create: { width: 288, height: 288, channels: 4, background: "#00000000" } })
  .png().toFile("assets/brand/intro-blank.png")
  .catch((error) => { console.error(error); process.exitCode = 1; });
