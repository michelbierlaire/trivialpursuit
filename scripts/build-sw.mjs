/* global Buffer */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { join } from "node:path";

function chunk(name, data) {
  const type = Buffer.from(name),
    body = Buffer.concat([type, data]);
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const size = Buffer.alloc(4),
    check = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  check.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([size, body, check]);
}
function icon(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const colors = [
    [206, 154, 70],
    [182, 105, 99],
    [90, 140, 156],
    [136, 151, 103],
    [175, 124, 161],
    [211, 181, 113],
  ];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5,
        dy = (y + 0.5) / size - 0.5,
        r = Math.hypot(dx, dy);
      const angle =
        (Math.atan2(dy, dx) + Math.PI * 2 + Math.PI / 6) % (Math.PI * 2);
      const c =
        r < 0.12
          ? [246, 241, 229]
          : r < 0.15 || Math.abs(r - 0.37) < 0.01
            ? [213, 188, 136]
            : r < 0.36 && r > 0.22
              ? colors[Math.floor(angle / (Math.PI / 3))]
              : [38, 62, 53];
      const i = y * (size * 3 + 1) + 1 + x * 3;
      raw.set(c, i);
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
for (const s of [180, 192, 512])
  await writeFile(
    join("dist", s === 180 ? "apple-touch-icon.png" : `icon-${s}.png`),
    icon(s),
  );
const list = (await readdir("dist", { recursive: true, withFileTypes: true }))
  .filter(
    (f) =>
      f.isFile() && !f.name.startsWith(".") && f.name !== "service-worker.js",
  )
  .map((f) => join(f.parentPath, f.name).replace(/^dist\//, ""))
  .sort();
const template = await readFile("scripts/service-worker.js", "utf8");
const hash = createHash("sha256").update(template);
for (const file of list)
  hash.update(file).update(await readFile(join("dist", file)));
await writeFile(
  "dist/service-worker.js",
  template
    .replace('"__VERSION__"', JSON.stringify(hash.digest("hex")))
    .replace('["__FILES__"]', JSON.stringify(["./", ...list])),
);
