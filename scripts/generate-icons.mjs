import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 255) {
  return v < min ? min : v > max ? max : v;
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size;
  const radius = s * 0.2;

  function setPixel(x, y, r, g, b, a = 255) {
    const idx = (y * s + x) * 4;
    buf[idx] = clamp(Math.round(r));
    buf[idx + 1] = clamp(Math.round(g));
    buf[idx + 2] = clamp(Math.round(b));
    buf[idx + 3] = clamp(Math.round(a));
  }

  function blendPixel(x, y, r, g, b, alpha) {
    if (alpha <= 0) return;
    const idx = (y * s + x) * 4;
    const inv = 1 - alpha;
    buf[idx] = clamp(Math.round(buf[idx] * inv + r * alpha));
    buf[idx + 1] = clamp(Math.round(buf[idx + 1] * inv + g * alpha));
    buf[idx + 2] = clamp(Math.round(buf[idx + 2] * inv + b * alpha));
  }

  // Signed distance to rounded rect
  function sdRoundRect(px, py, cx, cy, hw, hh, r) {
    const dx = Math.abs(px - cx) - (hw - r);
    const dy = Math.abs(py - cy) - (hh - r);
    const ox = Math.max(dx, 0);
    const oy = Math.max(dy, 0);
    return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - r;
  }

  const cx = s * 0.5;
  const cy = s * 0.5;
  const outerHalf = s * 0.47;

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const dOuter = sdRoundRect(px, py, cx, cy, outerHalf, outerHalf, radius);
      if (dOuter > 1) {
        setPixel(x, y, 0, 0, 0, 0);
        continue;
      }

      const aa = clamp(1 - dOuter, 0, 1);

      // Chrome outer rim vs dark brushed faceplate
      const rim = sdRoundRect(px, py, cx, cy, s * 0.435, s * 0.435, s * 0.165);
      const diag = (px + py) / (2 * s);
      const brush = Math.sin(y * 1.4) * 3;

      let r, g, b;
      if (rim > 0) {
        // Metallic chrome gradient
        const sheen = 140 + Math.sin(diag * Math.PI * 2.2) * 58 + (1 - y / s) * 38;
        r = sheen + 6;
        g = sheen + 4;
        b = sheen + 2;
      } else {
        // Brushed dark gunmetal chassis
        const base = 26 + (1 - y / s) * 16 + brush;
        r = base + 4;
        g = base + 1;
        b = base - 2;
      }

      setPixel(x, y, r, g, b, aa * 255);

      // Inner recessed radio dial glass window (upper half)
      const dialCx = cx;
      const dialCy = s * 0.37;
      const dialHw = s * 0.35;
      const dialHh = s * 0.14;
      const dDial = sdRoundRect(px, py, dialCx, dialCy, dialHw, dialHh, s * 0.03);
      if (dDial < 0) {
        // Warm amber backlit dial glass
        const distFromCenter = Math.abs(px - dialCx) / dialHw;
        const glow = Math.max(0, 1 - distFromCenter * 0.75);
        const glassR = mix(22, 62, glow);
        const glassG = mix(14, 34, glow);
        const glassB = mix(10, 16, glow);
        blendPixel(x, y, glassR, glassG, glassB, 0.96);

        // Dial baseline
        if (Math.abs(py - (dialCy + dialHh * 0.15)) < Math.max(1, s * 0.008)) {
          blendPixel(x, y, 255, 186, 82, 0.85);
        }

        // Frequency scale ticks
        const relX = (px - (dialCx - dialHw * 0.82)) / (dialHw * 1.64);
        if (relX >= 0 && relX <= 1 && py > dialCy - dialHh * 0.52 && py < dialCy + dialHh * 0.14) {
          const tickPos = relX * 14;
          const frac = Math.abs(tickPos - Math.round(tickPos));
          if (frac < 0.09) {
            const isMajor = Math.round(tickPos) % 2 === 0;
            if (isMajor || py > dialCy - dialHh * 0.25) {
              blendPixel(x, y, 255, 200, 108, isMajor ? 0.92 : 0.6);
            }
          }
        }

        // Glowing orange-red tuning needle at ~63%
        const needleX = dialCx + dialHw * 0.24;
        const needleDist = Math.abs(px - needleX);
        if (needleDist < s * 0.014) {
          blendPixel(x, y, 255, 72, 28, 0.98);
        } else if (needleDist < s * 0.04) {
          blendPixel(x, y, 255, 110, 40, (1 - needleDist / (s * 0.04)) * 0.45);
        }
      } else if (dDial < s * 0.012) {
        // Chrome bezel around dial window
        blendPixel(x, y, 195, 198, 204, 0.78);
      }

      // Dual rotary knobs in lower section
      for (const kx of [s * 0.27, s * 0.73]) {
        const ky = s * 0.7;
        const kr = s * 0.115;
        const dist = Math.hypot(px - kx, py - ky);
        if (dist <= kr) {
          const angle = Math.atan2(py - ky, px - kx);
          const edge = dist / kr;
          if (edge > 0.8) {
            // Knurled chrome outer ring
            const knurl = Math.sin(angle * 24) * 22;
            const ringShade = 175 + knurl + Math.cos(angle - 0.8) * 30;
            blendPixel(x, y, ringShade, ringShade, ringShade + 4, 1);
          } else {
            // Dark rubberized/metallic inner cap
            const cap = 42 + Math.cos(angle - 0.9) * 14;
            blendPixel(x, y, cap, cap, cap + 3, 1);
          }
          // Indicator notch on knob
          const targetAngle = kx < cx ? -2.2 : -0.8;
          const diffAngle = Math.abs(Math.atan2(Math.sin(angle - targetAngle), Math.cos(angle - targetAngle)));
          if (edge > 0.25 && edge < 0.75 && diffAngle < 0.14) {
            blendPixel(x, y, 255, 152, 56, 0.95);
          }
        }
      }

      // Center 4 mechanical preset plungers between knobs
      for (let i = 0; i < 4; i++) {
        const bx = s * (0.415 + i * 0.0566);
        const by = s * 0.7;
        const dBtn = sdRoundRect(px, py, bx, by, s * 0.021, s * 0.042, s * 0.008);
        if (dBtn < 0) {
          const isLit = i === 1;
          const shade = isLit ? [232, 138, 44] : [156, 160, 168];
          const verticalHighlight = mix(0.75, 1.15, 1 - (py - (by - s * 0.042)) / (s * 0.084));
          blendPixel(x, y, shade[0] * verticalHighlight, shade[1] * verticalHighlight, shade[2] * verticalHighlight, 0.95);
        }
      }
    }
  }

  return encodePng(size, size, buf);
}

const root = process.cwd();
fs.mkdirSync(path.join(root, 'build'), { recursive: true });
fs.mkdirSync(path.join(root, 'public'), { recursive: true });

fs.writeFileSync(path.join(root, 'build', 'icon.png'), renderIcon(512));
fs.writeFileSync(path.join(root, 'public', 'icon-512.png'), renderIcon(512));
fs.writeFileSync(path.join(root, 'public', 'icon-192.png'), renderIcon(192));
fs.writeFileSync(path.join(root, 'public', 'apple-touch-icon.png'), renderIcon(180));

console.log('Generated ChromeDial PNG icons in build/ and public/.');
