import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const sizes = [16, 48, 128];
const iconDir = path.join(__dirname, '..', 'public', 'icon');

const crc32 = (data) => {
  let crc = 0xFFFFFFFF;
  const table = [];

  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c;
  }

  for (let i = 0; i < data.length; i++) {
    crc = table[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
  }

  return crc ^ 0xFFFFFFFF;
};

const createChunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuffer = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeBuffer, data]);
  const crc = crc32(crcData);

  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc >>> 0, 0);

  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
};

const createBookIconPNG = (size) => {
  const header = Buffer.from([
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
  ]);

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(size, 0);
  ihdrData.writeUInt32BE(size, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 6;
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  const ihdrChunk = createChunk('IHDR', ihdrData);

  const rawData = [];
  const padding = Math.max(1, Math.floor(size * 0.1));
  const cornerRadius = Math.max(1, Math.floor(size * 0.15));
  const spineWidth = Math.max(2, Math.floor(size * 0.12));
  
  const redR = 255;
  const redG = 36;
  const redB = 66;
  
  const darkR = 200;
  const darkG = 28;
  const darkB = 52;
  
  const whiteR = 255;
  const whiteG = 255;
  const whiteB = 255;
  
  const pageR = 248;
  const pageG = 248;
  const pageB = 248;

  for (let y = 0; y < size; y++) {
    rawData.push(0);
    for (let x = 0; x < size; x++) {
      const inPadding = x < padding || x >= size - padding || y < padding || y >= size - padding;
      
      const inBookCover = x >= padding + spineWidth && x < size - padding && 
                          y >= padding && y < size - padding;
      
      const inSpine = x >= padding && x < padding + spineWidth && 
                      y >= padding && y < size - padding;
      
      const inPage = x >= size - padding - Math.floor(size * 0.08) && x < size - padding - 2 &&
                     y >= padding + Math.floor(size * 0.05) && y < size - padding - Math.floor(size * 0.05);
      
      const leftCorner = x - (padding + spineWidth);
      const rightCorner = (size - padding - 1) - x;
      const topCorner = y - padding;
      const bottomCorner = (size - padding - 1) - y;
      
      const inTopLeftCorner = leftCorner < cornerRadius && topCorner < cornerRadius;
      const inTopRightCorner = rightCorner < cornerRadius && topCorner < cornerRadius;
      const inBottomLeftCorner = leftCorner < cornerRadius && bottomCorner < cornerRadius;
      const inBottomRightCorner = rightCorner < cornerRadius && bottomCorner < cornerRadius;
      
      let inRoundedCover = inBookCover;
      
      if (inTopLeftCorner) {
        const dist = Math.sqrt(leftCorner * leftCorner + topCorner * topCorner);
        inRoundedCover = dist < cornerRadius;
      }
      if (inTopRightCorner) {
        const dist = Math.sqrt(rightCorner * rightCorner + topCorner * topCorner);
        inRoundedCover = inRoundedCover && dist < cornerRadius;
      }
      if (inBottomLeftCorner) {
        const dist = Math.sqrt(leftCorner * leftCorner + bottomCorner * bottomCorner);
        inRoundedCover = inRoundedCover && dist < cornerRadius;
      }
      if (inBottomRightCorner) {
        const dist = Math.sqrt(rightCorner * rightCorner + bottomCorner * bottomCorner);
        inRoundedCover = inRoundedCover && dist < cornerRadius;
      }
      
      let r = 0, g = 0, b = 0, a = 0;
      
      if (inPadding) {
        a = 0;
      } else if (inSpine) {
        r = darkR;
        g = darkG;
        b = darkB;
        a = 255;
      } else if (inPage) {
        r = pageR;
        g = pageG;
        b = pageB;
        a = 255;
      } else if (inRoundedCover) {
        r = redR;
        g = redG;
        b = redB;
        a = 255;
      } else {
        a = 0;
      }
      
      rawData.push(r, g, b, a);
    }
  }

  const compressedData = zlib.deflateSync(Buffer.from(rawData));
  const idatChunk = createChunk('IDAT', compressedData);

  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([header, ihdrChunk, idatChunk, iendChunk]);
};

if (!fs.existsSync(iconDir)) {
  fs.mkdirSync(iconDir, { recursive: true });
}

sizes.forEach(size => {
  const png = createBookIconPNG(size);
  const filePath = path.join(iconDir, `${size}.png`);
  fs.writeFileSync(filePath, png);
  console.log(`Created ${filePath}`);
});

console.log('Book icons generated successfully!');
