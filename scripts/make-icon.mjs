import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const size = 256;
const raw = Buffer.alloc((size * 4 + 1) * size);

for (let y = 0; y < size; y++) {
  const rowStart = y * (size * 4 + 1);
  raw[rowStart] = 0; // filter none
  for (let x = 0; x < size; x++) {
    const px = rowStart + 1 + x * 4;
    const dx = x - size / 2;
    const dy = y - size / 2;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const inRing = dist > 78 && dist < 90;
    const inCenter = dist < 34;

    // Dark obsidian background with gold ring & center nib accent
    if (inRing || inCenter) {
      raw[px] = 229;     // R
      raw[px + 1] = 184; // G
      raw[px + 2] = 75;  // B
      raw[px + 3] = 255; // A
    } else {
      raw[px] = 14;
      raw[px + 1] = 15;
      raw[px + 2] = 20;
      raw[px + 3] = 255;
    }
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const compressed = zlib.deflateSync(raw);
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', compressed),
  chunk('IEND', Buffer.alloc(0)),
]);

fs.mkdirSync('build', { recursive: true });
fs.writeFileSync(path.join('build', 'icon.png'), png);
console.log('Generated build/icon.png');
