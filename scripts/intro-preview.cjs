// Offline motion study. Use Node 24+ and sharp 0.35. No device data or app screenshots.
const sharp = require("sharp");
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const { mkdirSync, readFileSync } = require("node:fs");
const { geometry, frame } = require("../src/features/intro/motion.ts");

const width = 360, height = 680, g = geometry(width, height);
const bg = [23,24,28], ivory = [255,245,235];
const raw = { width, height, channels: 3 };

async function render() {
  mkdirSync("docs/intro", { recursive: true });
  const { data, info } = await sharp("assets/brand/intro-d.png").ensureAlpha()
    .raw().toBuffer({ resolveWithObject: true });
  GlobalFonts.register(readFileSync("assets/Pretendard-Bold.otf"), "Pretendard");
  const context = createCanvas(150,40).getContext("2d");
  context.font = "bold 27px Pretendard";
  context.letterSpacing = "3px";
  context.textAlign = "center";
  context.fillText("DAYS", 76, 26);
  const label = context.getImageData(0,0,150,40);
  const frames = [];
  for (let ms = 0; ms < 3000; ms += 20) {
    const pose = frame(ms, Math.min(1850, Math.max(0, ms - 300)), g);
    const angle = pose.rotation * Math.PI / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const pixels = Buffer.alloc(width * height * 3);
    pixels.fill(Buffer.from(bg));
    for (let y = -170; y < 130; y++) {
      for (let x = -90; x < width / 2; x++) {
        const i = ((height/2+y)*width+width/2+x)*3;
        const color = [0,0,0];
        for (let sx=0; sx<4; sx++) for (let sy=0; sy<4; sy++) {
          const u = x + (sx+0.5)/4, v = y + (sy+0.5)/4;
          // Inverse projection of the rotating plane around its centre.
          const d = cos - u * sin / g.perspective;
          const px = Math.floor((0.5 + u / (pose.scale*d*g.size)) * info.width);
          const py = Math.floor((0.5 + v*cos / (pose.scale*d*g.size)) * info.height);
          const j = (py*info.width+px)*4;
          const a = d > 0 && px>=0 && py>=0 && px<info.width && py<info.height ? data[j+3]/255 : 0;
          const dot = pose.visible && ((u-pose.x)/(1+pose.squash))**2 +
            ((v-pose.y)/(1-pose.squash))**2 <= g.radius**2;
          for (let c=0;c<3;c++) color[c] += dot ? ivory[c] : a ? data[j+c]*a+bg[c]*(1-a) : bg[c];
        }
        const lx = x + Math.floor(label.width/2);
        const ly = y - Math.round(g.size*.55 + 8*(1-pose.reveal));
        const alpha = lx>=0 && ly>=0 && lx<label.width && ly<label.height ?
          pose.reveal * label.data[(ly*label.width+lx)*4+3]/255 : 0;
        for (let c=0;c<3;c++) pixels[i+c] = Math.round(bg[c] + pose.opacity *
          ((1-alpha)*color[c]/16+alpha*ivory[c]-bg[c]));
      }
    }
    frames.push(pixels);
  }
  await sharp(Buffer.concat(frames), {raw:{...raw, height:height*frames.length, pageHeight:height}})
    .gif({delay:frames.map(() => 20), loop:0, dither:0, keepDuplicateFrames:true})
    .toFile("docs/intro/turn-and-bounce.gif");
}
render().catch(error => { console.error(error); process.exitCode=1; });
