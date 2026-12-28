// Offline asset export only. Run from the project root with playwright-core and Chrome.
const { chromium } = require("playwright-core");
const { readFileSync, writeFileSync } = require("node:fs");

const root = "assets/brand/";
const web = "public/day-split/";
const logo = readFileSync(root + "days-logo.svg", "utf8");
const square = logo.replace(/rx="[^"]+"/, "");
const [bg, body, hole, split, dot] = logo.match(
  /<(?:rect|path|circle)\b[^>]*\/>/g,
);
const recolor = (shape, color) =>
  shape.replace(/fill="[^"]+"/, 'fill="' + color + '"');
const midnight = bg.match(/fill="([^"]+)"/)[1];
const wrap = (content) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
  content +
  "</svg>";

// Mask both negative spaces before painting the point. Do not overlap two cuts with XOR.
function symbol(scale, mode = "dark") {
  const mono = mode === "mono";
  const point = mono
    ? recolor(dot, "white")
    : mode === "light"
      ? recolor(dot, midnight)
      : dot;
  return wrap(`
  <defs><mask id="cuts" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">
    <rect width="120" height="120" fill="white"/>
    ${recolor(hole, "black")}${recolor(split, "black")}
  </mask></defs>
  <g transform="translate(60 60) scale(${scale}) translate(-66 -59)">
    <g mask="url(#cuts)">${mono ? recolor(body, "white") : body}</g>
    ${point}
  </g>`);
}

async function render() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    async function png(file, svg, size = 1024, alpha = true) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(
        "<style>body{margin:0}svg{display:block;width:100%}</style>" + svg,
      );
      await page.screenshot({ path: file + ".png", omitBackground: alpha });
    }
    writeFileSync(root + "days-symbol.svg", symbol(1.38) + "\n");
    await png(root + "days-icon", square, 1024, false);
    await png(
      root + "days-adaptive-background",
      wrap(bg.replace(/rx="[^"]+"/, "")),
      1024,
      false,
    );
    // 66dp safe circle on a 108dp adaptive layer.
    await png(root + "days-adaptive-foreground", symbol(0.71));
    await png(root + "days-monochrome", symbol(0.71, "mono"));
    await png(root + "days-notification", symbol(1.38, "mono"));
    await png(root + "days-splash", symbol(1));
    for (const theme of ["light", "dark"])
      await png(root + "days-" + theme, symbol(1.38, theme), 256);
    for (const size of [16, 32, 48])
      await png(web + "favicon-" + size, logo, size);
    for (const size of [180, 192, 512])
      await png(web + "icon-" + size, square, size, false);
  } finally {
    await browser.close();
  }
}
render().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
