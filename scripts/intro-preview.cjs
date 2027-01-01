// Offline preview only. Node 24+, sharp 0.35 and @napi-rs/canvas.
const sharp = require("sharp");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const { mkdirSync, readFileSync } = require("node:fs");
const { geometry, frame, total } = require("../src/features/intro/motion.ts");

async function render() {
  const width = 360, height = 680;
  const g = geometry(width, height);
  const logo = await loadImage("assets/brand/days-splash.png");
  GlobalFonts.register(readFileSync("assets/Pretendard-Bold.otf"), "Pretendard");
  const ctx = createCanvas(width, height).getContext("2d");
  ctx.font = `bold ${g.fontSize}px Pretendard`;
  ctx.letterSpacing = "3px";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const frames = [];
  const interval = 20;
  for (let ms = 0; ms < total; ms += interval) {
    const pose = frame(ms);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#17181C";
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = pose.logo * pose.overlay;
    ctx.drawImage(logo, (width - g.image) / 2, (height - g.image) / 2, g.image, g.image);
    ctx.globalAlpha = pose.name * pose.overlay;
    ctx.fillStyle = "#FFF5EB";
    ctx.fillText("DAYS", width / 2 + 1.5, height / 2 + g.nameTop);
    frames.push(Buffer.from(ctx.getImageData(0, 0, width, height).data));
  }
  mkdirSync("docs/intro", { recursive: true });
  await sharp(Buffer.concat(frames), {
    raw: { width, height: height * frames.length, pageHeight: height, channels: 4 },
  })
    .gif({ delay: frames.map(() => interval), loop: 0, dither: 0, keepDuplicateFrames: true })
    .toFile("docs/intro/soft-fade.gif");
}
render().catch(error => { console.error(error); process.exitCode = 1; });
