'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type);
  const lengthBuf = Buffer.alloc(4);
  const crcBuf = Buffer.alloc(4);
  lengthBuf.writeUInt32BE(data.length);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([lengthBuf, typeBuf, data, crcBuf]);
}

function renderIcon(size) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * stride + 1 + x * 4;
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;

      const dx = Math.max(Math.abs(u - 0.5) - 0.38, 0);
      const dy = Math.max(Math.abs(v - 0.5) - 0.38, 0);
      const inBadge = dx * dx + dy * dy <= 0.12 * 0.12;

      const inBar =
        (u > 0.23 && u < 0.37 && v > 0.56 && v < 0.76) ||
        (u > 0.43 && u < 0.57 && v > 0.41 && v < 0.76) ||
        (u > 0.63 && u < 0.77 && v > 0.24 && v < 0.76);

      const rgba = !inBadge
        ? [0, 0, 0, 0]
        : inBar
          ? [239, 250, 255, 255]
          : [19, 119, 178, 255];

      for (let c = 0; c < 4; c++) {
        raw[idx + c] = rgba[c];
      }
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA

  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [16, 48, 128]) {
  const target = path.join(__dirname, '../extension/icons', `icon${size}.png`);
  fs.writeFileSync(target, renderIcon(size));
}
