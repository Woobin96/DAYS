// Offline preview only. Node 24+, sharp 0.35 and @napi-rs/canvas.
const sharp = require("sharp");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const { mkdirSync, readFileSync } = require("node:fs");
const { geometry, frame, revealMs, exitMs } = require("../src/features/intro/motion.ts");
const { brandColors } = require("../src/theme/tokens.ts");

async function render() {
  const home = await loadImage("docs/redesign/screens/dark-home.png");
  const { width, height } = home;
  const g = geometry(width, height);
  const logo = await loadImage("assets/brand/days-splash.png");
  GlobalFonts.register(readFileSync("assets/Pretendard-Bold.otf"), "Pretendard");
  const ctx = createCanvas(width, height).getContext("2d");
  ctx.font = `bold ${g.fontSize}px Pretendard`;
  ctx.letterSpacing = "3px";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  mkdirSync("docs/intro", { recursive: true });

  for (const [name, ready] of [["soft-fade", revealMs], ["early-ready", 160]]) {
    const frames = [], delay = [];
    const end = ready + exitMs;
    for (let ms = 0; ms <= end;) {
      const pose = frame(Math.min(ms, ready));
      const crossfade = Math.max(0, (ms - ready) / exitMs);
      ctx.fillStyle = brandColors.midnight;
      ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(pose.scale, pose.scale);
      ctx.globalAlpha = pose.opacity;
      ctx.drawImage(logo, -g.image / 2, -g.groupHeight / 2 - g.padding, g.image, g.image);
      ctx.fillStyle = brandColors.ivory;
      ctx.fillText("DAYS", 1.5, (g.groupHeight - g.lineHeight) / 2);
      ctx.restore();
      ctx.globalAlpha = crossfade;
      ctx.drawImage(home, 0, 0);
      ctx.globalAlpha = 1;
      frames.push(Buffer.from(ctx.getImageData(0, 0, width, height).data));
      // The 1s on the destination only separates GIF loops.
      const step = ms === end ? 1000 : ms < ready ? 20 : 30;
      delay.push(step);
      ms += step;
    }
    await sharp(Buffer.concat(frames), {
      raw: { width, height: height * frames.length, pageHeight: height, channels: 4 },
    })
      .gif({ delay, loop: 0, dither: 0, keepDuplicateFrames: true })
      .toFile(`docs/intro/${name}.gif`);
  }
}
render().catch(error => { console.error(error); process.exitCode = 1; });
