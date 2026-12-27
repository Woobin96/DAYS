// Draw original pixel tiles from discrete layers. Run from the repo root with Node 24+.
import { crc32, deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  friends,
  ids,
  poses,
  secret,
} from "../src/services/friends/registry.ts";

const ink = "3B2437",
  milk = "FFF3DC",
  blush = "FF8983",
  gold = "FFBA35",
  mint = "97F2D2";
const shade = {
  momo: "BE5929",
  dubu: "83513D",
  bini: "D67FA6",
  bam: "784733",
  pipi: "EE9239",
  peng: "354663",
  foxy: "AB442D",
  mung: "47977B",
  bit: "536787",
  phoenix: "D75C39",
  draco: "52957B",
  ghosty: "B6A8DC",
};
const light = {
  momo: "FFC174",
  dubu: "E8BB8A",
  bini: "FFD8E7",
  bam: "D59A70",
  pipi: "FFF08D",
  peng: "8395B4",
  foxy: "FFAC61",
  mung: "C6FFE5",
  bit: "C3D7ED",
  phoenix: "FFCF6E",
  draco: "B1E4BF",
  ghosty: "FFF9F3",
};
function tile(id, pose, f) {
  const outline =
    { phoenix: "A44932", draco: "395B50", ghosty: "74718C" }[id] ?? ink;
  const cells = Array.from({ length: 32 }, () => Array(32).fill(null));
  const fur = friends[id][3].slice(1),
    dark = shade[id],
    hi = light[id];
  const step = [0, 1, 0, -1][f];
  const party = ["HAPPY", "COMPLETE", "DDAY"].includes(pose);
  const move = pose === "BUSY" || party;
  const rest = pose === "SLEEP" || pose === "EMPTY";
  const lift = party ? [0, 2, 3, 1][f] : move ? f % 2 : 0;
  const dx =
    pose === "COMPLETE" || pose === "ERROR" || (id === "peng" && move)
      ? step
      : 0;
  let dy = -Math.min(lift, id === "bini" || id === "bam" ? 1 : 3);
  if (rest) dy = 0;
  function dot(x, y, color) {
    if (cells[y + dy] && x + dx >= 0 && x + dx < 32)
      cells[y + dy][x + dx] = color;
  }
  function rect(x, y, w, h, color) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) dot(x + i, y + j, color);
  }
  // Horizontal runs, described by inclusive silhouette widths.
  function shape(cx, top, widths, fill) {
    widths.forEach((w, j) => rect(cx - Math.floor(w / 2), top + j, w, 1, fill));
  }
  function patch(x, y, w, h, fill) {
    rect(x + 1, y, w - 2, h, fill);
    rect(x, y + 1, w, h - 2, fill);
  }
  function paw(x, y, color) {
    patch(x - 1, y - 1, 6, 6, ink);
    patch(x, y, 4, 4, color);
    rect(x + 1, y, 2, 1, hi);
  }
  const wave = pose === "MORNING" || party;
  const wobble = f === 1 || f === 3 ? 1 : 0;
  if (id === "momo" || id === "dubu") {
    const tail = id === "momo" ? fur : dark;
    patch(21, 24, 7, 4, tail);
    patch(25, 19 - step, 4, 8 + step, tail);
    patch(24, 18 - step, 4, 4, id === "momo" ? milk : hi);
    rect(25, 22 - step, 4, 1, dark);
  }
  if (id === "foxy") {
    shape(5, 14 - step, [3, 5, 6, 7, 8, 9, 9, 9, 9, 8, 7, 6, 4], fur);
    shape(5, 15 - step, [3, 5, 6, 7, 8, 5], milk);
    rect(6, 25 - step, 6, 3, dark);
  }
  if (id === "phoenix") {
    const flame = pose === "MORNING" || party ? "FFAD32" : "F65C32";
    // Bent crest, feathered wings and a little three-colour fire tail.
    dy = Math.max(-2, dy);
    shape(25, 16 - step, [1, 2, 3, 4, 5, 6, 7, 7, 6, 6, 5, 3], flame);
    shape(25, 20 - step, [1, 2, 3, 4, 5, 4, 3], hi);
    for (const x of [10, 18]) patch(x, 26, 5, 4, dark);
    shape(
      16,
      6,
      [
        6, 12, 16, 18, 18, 20, 20, 20, 20, 20, 20, 20, 18, 18, 18, 18, 16, 16,
        14, 12, 8, 6,
      ],
      fur,
    );
    shape(16, 16, [6, 10, 12, 12, 12, 12, 12, 12, 10, 8, 6], hi);
    shape(16, 3, [1, 4, 6, 7, 6, 4, 2], flame);
    patch(17, 2, 3, 4, flame);
    rect(16, 4, 2, 4, hi);
    rect(14, 6, 2, 2, hi);
    for (const side of [-1, 1]) {
      const wing = wave ? 12 + step : rest ? 6 : 9;
      const top = wave ? 13 + step : 19;
      shape(
        16 + wing * side,
        top,
        wave ? [5, 5, 4, 5, 4, 3, 4, 3, 2] : [2, 4, 5, 5, 5, 4, 3],
        dark,
      );
      shape(
        16 + wing * side,
        top,
        wave ? [4, 4, 3, 4, 3, 2, 3, 2] : [2, 4, 4, 4, 3, 2],
        hi,
      );
      rect(15 + wing * side, top + 1, 2, 2, milk);
    }
    rect(13, 9, 6, 1, hi);
    rect(15, 10, 2, 1, hi);
  } else if (id === "draco") {
    const horn = "E9D89B";
    patch(19, 24, 9, 4, dark);
    patch(25, 19 - step, 5, 8 + step, fur);
    shape(27, 16 - step, [2, 4, 5, 4, 3], horn);
    for (const side of [-1, 1]) {
      const x = 16 + side * (wave ? 12 : 10);
      const y = wave ? 12 + step : 16;
      shape(x, y, [2, 3, 4, 5, 6, 7, 7, 6, 5, 4], dark);
      shape(x, y + 3, [1, 2, 3, 4, 5, 4], horn);
    }
    patch(8, 16, 16, 12, fur);
    patch(11, 19, 10, 9, milk);
    for (const y of [22, 25]) rect(12, y, 8, 1, horn);
    for (const x of [8, 18]) patch(x, 26, 6, 4, dark);
    shape(
      16,
      6,
      [8, 14, 16, 18, 20, 20, 20, 20, 20, 20, 20, 18, 16, 14, 10],
      fur,
    );
    for (const x of [8, 21]) {
      rect(x, 4, 3, 4, horn);
      rect(x + 1, 3, 1, 2, horn);
      rect(x, 7, 3, 1, "E7A171");
      rect(x + 1, 9, 2, 1, hi);
    }
    shape(16, 4, [1, 3, 5, 3, 1], dark);
    patch(11, 15, 10, 4, hi);
    paw(wave ? 5 : 7, wave ? 18 - step : 21, fur);
    paw(wave ? 23 : 21, wave ? 18 + step : 21, fur);
    if (rest) patch(13, 25, 10, 4, hi);
  } else if (id === "ghosty") {
    dy = rest ? 2 : dy - step;
    shape(
      16,
      5,
      [
        6, 10, 14, 16, 18, 18, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20,
        22, 22, 22,
      ],
      fur,
    );
    shape(
      16,
      7,
      [6, 10, 14, 16, 16, 18, 18, 18, 18, 18, 18, 18, 18, 16, 16, 14],
      hi,
    );
    for (const x of [5, 13, 21]) {
      const y = rest ? 22 : 22 + (x === 13 ? -step : step);
      patch(x, y, 6, 6, dark);
      patch(x, y, 6, 5, fur);
    }
    patch(3, wave ? 12 + step : 17, 6, 5, fur);
    patch(23, wave ? 12 - step : 17, 6, 5, fur);
    star(15, 22, "B6A8DC");
    star(25, 7 - step, "B6A8DC");
    rect(7, 20, 2, 3, hi);
  } else if (id === "mung") {
    const top = 9 + (rest ? 2 : 0) + step;
    shape(16, top, [7, 11, 15, 17, 19, 19, 21, 21], fur);
    patch(5, top + 7, 22, 22 - top, fur);
    patch(3, 22, 26, 6, fur);
    rect(6, 27, 20, 2, dark);
    patch(10, top + 2, 5, 3, light.mung);
    rect(8, top + 5, 2, 2, milk);
    rect(5, 24, 1, 2, hi);
    rect(25, 24, 2, 2, hi);
    dy += step;
  } else {
    const bird = id === "peng" || id === "pipi";
    const foot = bird ? gold : id === "foxy" ? ink : dark;
    for (const x of [9, 18])
      patch(
        x,
        26 - (move && (x === 9 ? step > 0 : step < 0) ? 1 : 0),
        5,
        4,
        foot,
      );
    patch(8, 17, 16, 11, fur);
    rect(10, 27, 12, 1, dark);
    if (id !== "pipi") patch(11, 18, 10, 9, milk);
    if (id === "bit") {
      patch(9, 19, 14, 9, fur);
      rect(11, 22, 10, 4, dark);
      for (let i = 0; i < 3; i++)
        rect(12 + i * 3, 23, 2, 2, i === f % 3 ? milk : mint);
    }
    if (rest) dy += wobble;
    if (id === "momo" || id === "foxy") {
      for (let i = 0; i < 7; i++) {
        const y = 4 + i + (id === "momo" ? 1 : 0);
        rect(6, y, 2 + i, 1, fur);
        rect(24 - i, y, 2 + i, 1, fur);
        if (i > 1) {
          rect(7, y, i - 1, 1, id === "momo" ? blush : milk);
          rect(26 - i, y, i - 1, 1, id === "momo" ? blush : milk);
        }
      }
    }
    if (id === "bini") {
      for (const x of [9, 18]) {
        patch(x, 2, 5, 11, fur);
        patch(x + 1, 4, 3, 7, blush);
        if (wobble) patch(x + (x === 9 ? -1 : 1), 2, 5, 4, hi);
      }
    }
    if (id === "bam") {
      for (const x of [5, 20]) {
        patch(x, 5, 7, 7, dark);
        patch(x + 1, 6, 5, 5, hi);
      }
    }
    if (id === "pipi") {
      rect(15, 5, 2, 5, fur);
      patch(12 + step, 4, 4, 3, fur);
      patch(16 + step, 5, 4, 3, fur);
    }
    if (id === "bit") {
      rect(15, 4, 2, 5, dark);
      patch(14, 3, 4, 4, f % 2 ? gold : mint);
      patch(3, 12, 26, 6, dark);
      patch(5, 8, 22, 13, fur);
      rect(7, 8, 18, 1, hi);
      patch(7, 10, 18, 9, ink);
      patch(8, 11, 16, 7, mint);
    } else {
      const y = id === "bini" ? 9 : 7;
      shape(
        16,
        y,
        [10, 14, 18, 20, 20, 22, 22, 22, 22, 22, 20, 18, 14, 10],
        fur,
      );
      rect(12, y, 8, 1, hi);
      rect(10, y + 1, 3, 1, hi);
      if (id === "momo") {
        rect(15, 7, 2, 4, dark);
        for (const x of [12, 19]) rect(x, 8, 1, 2, dark);
        for (const x of [5, 24]) {
          rect(x, 14, 3, 1, dark);
          rect(x, 17, 3, 1, dark);
        }
      }
      if (id === "dubu") {
        for (const x of [3, 23]) {
          patch(x, 9, 6, 9 + step, dark);
          rect(x + 1, 10, 2, 4, shade.bam);
        }
      }
      if (id === "peng") {
        patch(8, 12, 8, 9, milk);
        patch(16, 12, 8, 9, milk);
        rect(11, 17, 10, 6, milk);
      }
      if (id === "foxy")
        shape(16, 16, [24, 22, 20, 16, 12, 10, 8, 6, 4, 2], milk);
      if (!bird) patch(12, id === "bini" ? 17 : 15, 8, 5, milk);
    }
    const arms = wave ? 17 - wobble : move ? 20 + step : 21;
    if (bird || wave) {
      rect(6, arms + 1, 3, 2, fur);
      rect(23, arms + 1, 3, 2, fur);
    }
    if (id === "peng") rect(11, arms + 1, 10, 2, milk);
    paw(bird || wave ? 4 : 7, arms, id === "dubu" ? hi : fur);
    paw(
      bird || wave ? 24 : 21,
      pose === "MORNING" ? 20 + step : arms - (move ? step : 0),
      fur,
    );
  }
  const eye = id === "mung" ? 18 : id === "bini" ? 15 : 13;
  if (secret(id) && pose === "BUSY") {
    rect(10, 11, 3, 1, outline);
    rect(19, 11, 3, 1, outline);
  }
  const look = pose === "UPCOMING" ? 1 : pose === "OFFLINE" ? -1 : 0;
  for (const x of [11, 19]) {
    if (party) {
      rect(x - 1, eye, 1, 2, ink);
      rect(x, eye - 1, 2, 1, ink);
      dot(x + 2, eye, ink);
    } else if (
      pose === "SLEEP" ||
      (pose === "IDLE" && f === 1) ||
      (pose === "EMPTY" && f === 2)
    )
      rect(x - 1, eye + 1, 4, 1, ink);
    else
      rect(
        x + look,
        eye - (pose === "ERROR" ? 1 : 0),
        2,
        pose === "ERROR" ? 3 : 2,
        ink,
      );
    rect(x === 11 ? 8 : 21, eye + 2, 3, 1, blush);
  }
  if (id === "peng" || id === "pipi" || id === "phoenix") {
    rect(14, eye + 2, 4, 2, "FF9633");
    rect(15, eye + 4, 2, 1, dark);
  } else {
    if (id !== "mung" && id !== "bit") rect(15, eye + 2, 2, 1, ink);
    if (party || pose === "ERROR") {
      rect(14, eye + 2, 4, 3, ink);
      rect(15, eye + 4, 2, 1, blush);
    } else {
      rect(15, eye + 4, 2, 1, ink);
      dot(14, eye + 3, ink);
      dot(17, eye + 3, ink);
    }
  }
  dy = 0;
  function star(x, y, c) {
    rect(x - 1, y, 3, 1, c);
    rect(x, y - 2, 1, 5, c);
    dot(x, y, milk);
  }
  if (party || pose === "MORNING") {
    star(3, 6 + step, gold);
    star(27, 5 - step, pose === "DDAY" ? blush : gold);
    if (pose === "COMPLETE")
      for (const x of [6, 14, 22]) rect(x, 1 + f, 2, 2, mint);
    if (pose === "DDAY") {
      rect(13, 3, 6, 2, blush);
      rect(14, 5, 4, 1, blush);
      rect(15, 6, 2, 1, blush);
      dot(14, 2, blush);
      dot(17, 2, blush);
    }
  }
  if (pose === "UPCOMING") {
    patch(20, 20, 10, 10, ink);
    patch(21, 21, 8, 8, milk);
    rect(24, 22, 1, 4, dark);
    rect(24, 25, 3, 1, dark);
    dot(25 + step, 23, blush);
  }
  if (pose === "MORNING" && id === "mung") patch(23, 17 + step, 5, 5, hi);
  if (pose === "BUSY") {
    rect(1, 11 + step, 4, 1, gold);
    rect(1, 14 + step, 2, 1, gold);
  }
  if (pose === "SLEEP") {
    rect(24, 2 + wobble, 5, 1, hi);
    rect(24, 6 + wobble, 5, 1, hi);
    for (let i = 1; i <= 3; i++) dot(28 - i, 2 + i + wobble, hi);
  }
  if (pose === "LOADING")
    for (let i = 0; i < 3; i++)
      rect(12 + 3 * i, 2, 2, 2, i === f % 3 ? gold : milk);
  if (pose === "OFFLINE") {
    patch(21, 3, 8, 3, "ABBAD1");
    patch(23, 2, 4, 4, "ABBAD1");
    rect(24, 7 + wobble, 1, 2, "8CCEE2");
  }
  if (pose === "ERROR") {
    rect(26, 2 + wobble, 2, 4, blush);
    rect(26, 7 + wobble, 2, 2, blush);
  }
  if (pose === "EMPTY") {
    patch(24, 23, 5, 4, hi);
    rect(25, 23, 3, 1, milk);
  }
  // One-pixel contour follows the union of all body parts.
  return cells.map((row, y) =>
    row.map(
      (value, x) =>
        value ||
        (cells[y - 1]?.[x] || cells[y + 1]?.[x] || row[x - 1] || row[x + 1]
          ? outline
          : null),
    ),
  );
}
function png(path, grid, scale = 1) {
  const u32 = (n) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(n);
    return b;
  };
  function chunk(tag, data) {
    const bytes = Buffer.concat([Buffer.from(tag), data]);
    return Buffer.concat([u32(data.length), bytes, u32(crc32(bytes))]);
  }
  const header = Buffer.concat([
    u32(grid[0].length * scale),
    u32(grid.length * scale),
    Buffer.from([8, 6, 0, 0, 0]),
  ]);
  const scanlines = [];
  for (const row of grid) {
    const scan = Buffer.alloc(1 + row.length * scale * 4);
    row.forEach((color, i) => {
      if (color)
        for (let k = 0; k < scale; k++)
          scan.writeUInt32BE(
            parseInt(color + "FF", 16),
            1 + 4 * (i * scale + k),
          );
    });
    for (let j = 0; j < scale; j++) scanlines.push(scan);
  }
  writeFileSync(
    path,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(Buffer.concat(scanlines))),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}
function across(tiles) {
  return tiles[0].map((_, y) => tiles.flatMap((t) => t[y]));
}
const dir = "assets/friends";
mkdirSync(dir, { recursive: true });
const native = "plugins/days-widget/res/drawable-nodpi";
for (const id of ids) {
  const rows = poses.map((p) => [0, 1, 2, 3].map((f) => tile(id, p, f)));
  if (secret(id))
    png(
      dir + "/" + id + "-locked.png",
      rows[0][0].map((row) => row.map((c) => (c ? "50515A" : null))),
    );
  png(dir + "/" + id + ".png", rows[0][0]);
  png(dir + "/" + id + "-frames.png", rows.flatMap(across), 3);
  png(
    native + "/days_friend_" + id + ".png",
    rows.flatMap((row) => row[0]),
  );
}
png(native + "/days_friend_sample.png", tile("momo", "IDLE", 0), 3);
png(
  "docs/friends.png",
  poses.flatMap((p) => across(ids.map((id) => tile(id, p, 0)))),
  3,
);
