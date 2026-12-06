import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ASSETS_DIR = path.resolve(__dirname, '../assets');

// CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Signed distance to rounded box centered at (cx, cy) with half-sizes (hx, hy) and radius r
function sdRoundedBox(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - hx + r;
  const qy = Math.abs(py - cy) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// Distance from point P to segment AB
function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? clamp((wx * vx + wy * vy) / lenSq) : 0;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

// Point in convex/simple polygon test (ray casting)
function pointInPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1];
    const xj = pts[j][0], yj = pts[j][1];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToPolyEdges(px, py, pts) {
  let minD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = distToSegment(px, py, a[0], a[1], b[0], b[1]);
    if (d < minD) minD = d;
  }
  return minD;
}

function blendOver(dst, r, g, b, a) {
  const alpha = clamp(a);
  if (alpha <= 0) return;
  const inv = 1 - alpha;
  dst[0] = r * alpha + dst[0] * inv;
  dst[1] = g * alpha + dst[1] * inv;
  dst[2] = b * alpha + dst[2] * inv;
  dst[3] = alpha + dst[3] * inv;
}

function renderIcon(size) {
  const out = Buffer.alloc(size * size * 4);
  const cx = 0.5;
  const cy = 0.5;

  // 8-axis radar polygon (HLTV superstar profile)
  const radarRadii = [0.32, 0.27, 0.30, 0.25, 0.29, 0.26, 0.31, 0.28];
  const radarPts = radarRadii.map((rad, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 8;
    return [cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad];
  });

  // 8-axis outer octagon rings
  const ringRadii = [0.34, 0.23, 0.12];
  const rings = ringRadii.map((rad) =>
    Array.from({ length: 8 }, (_, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 8;
      return [cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad];
    })
  );

  // Trophy cup polygon (centered cleanly)
  const trophyCup = [
    [0.37, 0.34],
    [0.63, 0.34],
    [0.59, 0.51],
    [0.54, 0.57],
    [0.46, 0.57],
    [0.41, 0.51],
  ];
  const trophyStem = [
    [0.475, 0.565],
    [0.525, 0.565],
    [0.535, 0.655],
    [0.465, 0.655],
  ];
  const trophyBase = [
    [0.39, 0.655],
    [0.61, 0.655],
    [0.63, 0.705],
    [0.37, 0.705],
  ];

  // Star at top of trophy cup
  const starPts = [];
  const starCx = 0.5;
  const starCy = 0.445;
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? 0.058 : 0.025;
    starPts.push([starCx + Math.cos(ang) * rad, starCy + Math.sin(ang) * rad]);
  }

  // Supersampling 2x2 per pixel for crisp anti-aliasing
  const ss = 2;
  const invSS = 1 / (ss * ss);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let accR = 0, accG = 0, accB = 0, accA = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size;
          const v = (y + (sy + 0.5) / ss) / size;

          const pix = [0, 0, 0, 0];

          // 1. Rounded dark navy badge background
          const dBox = sdRoundedBox(u, v, 0.5, 0.5, 0.46, 0.46, 0.14);
          const bgAlpha = 1 - smoothstep(-0.004, 0.004, dBox);
          if (bgAlpha > 0) {
            const distC = Math.hypot(u - 0.5, v - 0.44);
            const t = clamp(distC / 0.62);
            // Rich navy radial gradient (#172554 -> #0b1120)
            const br = 24 * (1 - t) + 11 * t;
            const bg = 39 * (1 - t) + 17 * t;
            const bb = 78 * (1 - t) + 32 * t;
            blendOver(pix, br, bg, bb, bgAlpha);

            // Subtle gold ambient glow behind trophy
            const glow = Math.exp(-distC * distC * 12) * 0.24;
            blendOver(pix, 245, 158, 11, glow * bgAlpha);

            // 2. Radar axis spokes
            for (let i = 0; i < 8; i++) {
              const ang = -Math.PI / 2 + (i * Math.PI * 2) / 8;
              const ex = cx + Math.cos(ang) * 0.34;
              const ey = cy + Math.sin(ang) * 0.34;
              const ds = distToSegment(u, v, cx, cy, ex, ey);
              const sa = (1 - smoothstep(0.0025, 0.0055, ds)) * 0.32 * bgAlpha;
              if (sa > 0) blendOver(pix, 148, 163, 184, sa);
            }

            // 3. Concentric octagon radar rings
            for (let ri = 0; ri < rings.length; ri++) {
              const dr = distToPolyEdges(u, v, rings[ri]);
              const ra = (1 - smoothstep(0.0025, 0.006, dr)) * (ri === 0 ? 0.5 : 0.3) * bgAlpha;
              if (ra > 0) blendOver(pix, 148, 163, 184, ra);
            }

            // 4. Cyan/Sky radar data polygon fill + bright stroke
            const inRadar = pointInPoly(u, v, radarPts);
            if (inRadar) {
              blendOver(pix, 56, 189, 248, 0.22 * bgAlpha);
            }
            const dRadarEdge = distToPolyEdges(u, v, radarPts);
            const radarStroke = (1 - smoothstep(0.005, 0.011, dRadarEdge)) * 0.92 * bgAlpha;
            if (radarStroke > 0) {
              blendOver(pix, 56, 189, 248, radarStroke);
            }

            // Radar vertex dots
            for (const pt of radarPts) {
              const dv = Math.hypot(u - pt[0], v - pt[1]);
              const va = (1 - smoothstep(0.012, 0.018, dv)) * bgAlpha;
              if (va > 0) blendOver(pix, 186, 230, 253, va);
            }

            // 5. Trophy handles (left and right arcs)
            const dLeftHandle = Math.abs(Math.hypot((u - 0.37) / 0.85, v - 0.425) - 0.068);
            const leftMask = u < 0.385 && v > 0.355 && v < 0.495;
            if (leftMask) {
              const ha = (1 - smoothstep(0.009, 0.015, dLeftHandle)) * bgAlpha;
              if (ha > 0) blendOver(pix, 245, 158, 11, ha);
            }
            const dRightHandle = Math.abs(Math.hypot((u - 0.63) / 0.85, v - 0.425) - 0.068);
            const rightMask = u > 0.615 && v > 0.355 && v < 0.495;
            if (rightMask) {
              const ha = (1 - smoothstep(0.009, 0.015, dRightHandle)) * bgAlpha;
              if (ha > 0) blendOver(pix, 245, 158, 11, ha);
            }

            // 6. Gold Trophy silhouette (cup + stem + base) with subtle vertical sheen
            const goldGrad = clamp((v - 0.34) / 0.37);
            const gr = 253 * (1 - goldGrad) + 217 * goldGrad;
            const gg = 224 * (1 - goldGrad) + 119 * goldGrad;
            const gb = 71 * (1 - goldGrad) + 6 * goldGrad;

            const inCup = pointInPoly(u, v, trophyCup);
            const inStem = pointInPoly(u, v, trophyStem);
            const inBase = pointInPoly(u, v, trophyBase);
            const dCup = distToPolyEdges(u, v, trophyCup);
            const dStem = distToPolyEdges(u, v, trophyStem);
            const dBase = distToPolyEdges(u, v, trophyBase);

            if (inCup || inStem || inBase) {
              // Dark drop shadow edge & metallic fill
              blendOver(pix, gr, gg, gb, bgAlpha);
            } else {
              const dTrophy = Math.min(dCup, dStem, dBase);
              const ta = (1 - smoothstep(0.0, 0.006, dTrophy)) * bgAlpha;
              if (ta > 0) blendOver(pix, gr, gg, gb, ta);
            }

            // Top rim highlight on cup
            const dRim = distToSegment(u, v, 0.365, 0.34, 0.635, 0.34);
            const rimA = (1 - smoothstep(0.005, 0.012, dRim)) * bgAlpha;
            if (rimA > 0) blendOver(pix, 254, 249, 195, rimA);

            // Dark navy star cutout inside cup for high contrast
            if (pointInPoly(u, v, starPts)) {
              blendOver(pix, 15, 23, 42, 0.92 * bgAlpha);
            }

            // 7. Outer golden border rim
            const borderDist = Math.abs(dBox + 0.014);
            const borderA = (1 - smoothstep(0.006, 0.013, borderDist)) * 0.9 * bgAlpha;
            if (borderA > 0) {
              const bt = clamp((u + v) * 0.5);
              blendOver(pix, 251 * (1 - bt) + 217 * bt, 191 * (1 - bt) + 119 * bt, 36 * (1 - bt) + 6 * bt, borderA);
            }
          }

          accR += pix[0];
          accG += pix[1];
          accB += pix[2];
          accA += pix[3];
        }
      }

      const idx = (y * size + x) * 4;
      out[idx] = Math.round(clamp(accR * invSS, 0, 255));
      out[idx + 1] = Math.round(clamp(accG * invSS, 0, 255));
      out[idx + 2] = Math.round(clamp(accB * invSS, 0, 255));
      out[idx + 3] = Math.round(clamp(accA * invSS * 255, 0, 255));
    }
  }
  return out;
}

function buildIcoFromPngs(entries) {
  // ICONDIR header (6 bytes) + ICONDIRENTRY (16 bytes each) + PNG payloads
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // palette colors
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

function main() {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  const sizes = [16, 32, 48, 64, 128, 256];
  const entries = sizes.map((size) => {
    const rgba = renderIcon(size);
    const png = encodePng(size, size, rgba);
    return { size, png };
  });

  const png256 = entries.find((e) => e.size === 256).png;
  const pngPath = path.join(ASSETS_DIR, 'icon.png');
  const icoPath = path.join(ASSETS_DIR, 'icon.ico');

  fs.writeFileSync(pngPath, png256);
  fs.writeFileSync(icoPath, buildIcoFromPngs(entries));

  console.log(`Generated ${pngPath} (${png256.length} bytes)`);
  console.log(`Generated ${icoPath} (${fs.statSync(icoPath).size} bytes, ${sizes.join('/')}px)`);
}

main();
