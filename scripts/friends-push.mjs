// Build the static and extension assets from the original 32px idle sprites.
import { PNG } from "pngjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ids } from "../src/services/friends/registry.ts";

const dir = "public/friends-push/v1";
mkdirSync(dir, { recursive: true });
for (const id of ids) {
  const src = PNG.sync.read(readFileSync("assets/friends/" + id + ".png"));
  const png = new PNG({ width: 128, height: 128 });
  const scale = png.width / src.width;
  if (src.height !== src.width || !Number.isInteger(scale)) throw Error(id);
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const at =
        (Math.floor(y / scale) * src.width + Math.floor(x / scale)) * 4;
      src.data.copy(png.data, (y * png.width + x) * 4, at, at + 4);
    }
  }
  writeFileSync(
    dir + "/" + id + ".png",
    PNG.sync.write(png, { deflateLevel: 9 }),
  );
}
