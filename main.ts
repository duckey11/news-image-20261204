// THE WORLD — Friday 4 December 2026 front page.
// Draws a broadsheet front page (1024x1024 PNG) summing up the day's world
// news: 36 dated stories, 13 small vector scenes, a regions strip, a UTC
// timeline and a date-check audit box. Stdlib only, no network, deterministic.
//
// Run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Writes: <output dir>/entry.png  (1024x1024, PNG, <= 1 MiB)

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import * as crypto from "node:crypto";

const W = 1024;
const H = 1024;

// Palette: paper white, black ink, navy blue, brick red, muted gold.
const PAPER: RGB = [253, 252, 246];
const INK: RGB = [20, 20, 20];
const NAVY: RGB = [29, 63, 115];
const RED: RGB = [176, 58, 46];
const GOLD: RGB = [192, 138, 30];
const PANEL: RGB = [242, 239, 228];
const GRAY: RGB = [122, 120, 112];
const WHITE: RGB = [255, 255, 255];

type RGB = [number, number, number];

// ---------------------------------------------------------------------------
// 5x7 bitmap font. Each glyph is 7 rows of 5 bits ("#" = ink, "." = empty).
// Hand-written from the classic 5x7 pattern; covers A-Z, a-z, 0-9 and the
// punctuation this page needs.
// ---------------------------------------------------------------------------
const FONT: Record<string, string[]> = {
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  a: [".....", ".....", "01110", "00001", "01111", "10001", "01111"],
  b: ["10000", "10000", "11110", "10001", "10001", "10001", "11110"],
  c: [".....", ".....", "01110", "10000", "10000", "10001", "01110"],
  d: ["00001", "00001", "01111", "10001", "10001", "10001", "01111"],
  e: [".....", ".....", "01110", "10001", "11111", "10000", "01110"],
  f: ["00110", "01000", "01000", "11110", "01000", "01000", "01000"],
  g: [".....", "01111", "10001", "10001", "01111", "00001", "01110"],
  h: ["10000", "10000", "11110", "10001", "10001", "10001", "10001"],
  i: ["00100", ".....", "01100", "00100", "00100", "00100", "01110"],
  j: ["00010", ".....", "00110", "00010", "00010", "10010", "01100"],
  k: ["10000", "10000", "10010", "10100", "11000", "10100", "10010"],
  l: ["01100", "00100", "00100", "00100", "00100", "00100", "01110"],
  m: [".....", ".....", "11010", "10101", "10101", "10101", "10101"],
  n: [".....", ".....", "11110", "10001", "10001", "10001", "10001"],
  o: [".....", ".....", "01110", "10001", "10001", "10001", "01110"],
  p: [".....", "11110", "10001", "10001", "11110", "10000", "10000"],
  q: [".....", "01111", "10001", "10001", "01111", "00001", "00001"],
  r: [".....", ".....", "10110", "11001", "10000", "10000", "10000"],
  s: [".....", ".....", "01111", "10000", "01110", "00001", "11110"],
  t: ["01000", "01000", "11110", "01000", "01000", "01000", "00110"],
  u: [".....", ".....", "10001", "10001", "10001", "10011", "01101"],
  v: [".....", ".....", "10001", "10001", "10001", "01010", "00100"],
  w: [".....", ".....", "10001", "10101", "10101", "10101", "01010"],
  x: [".....", ".....", "10001", "01010", "00100", "01010", "10001"],
  y: [".....", ".....", "10001", "10001", "01111", "00001", "01110"],
  z: [".....", ".....", "11111", "00010", "00100", "01000", "11111"],
};

// Digits and punctuation (same 5x7 grid).
Object.assign(FONT, {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ".": [".....", ".....", ".....", ".....", ".....", "01100", "01100"],
  ",": [".....", ".....", ".....", ".....", "01100", "00100", "01000"],
  ":": [".....", "01100", "01100", ".....", "01100", "01100", "....."],
  ";": [".....", "01100", "01100", ".....", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", ".....", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", ".....", "00100"],
  "'": ["00100", "00100", "01000", ".....", ".....", ".....", "....."],
  '"': ["01010", "01010", ".....", ".....", ".....", ".....", "....."],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "-": [".....", ".....", ".....", "01110", ".....", ".....", "....."],
  "—": [".....", ".....", ".....", "11111", ".....", ".....", "....."],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "+": [".....", "00100", "00100", "11111", "00100", "00100", "....."],
  "=": [".....", ".....", "11111", ".....", "11111", ".....", "....."],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "*": [".....", "10101", "01110", "11111", "01110", "10101", "....."],
  "#": ["01010", "01010", "11111", "01010", "11111", "01010", "01010"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "@": ["01110", "10001", "10111", "10101", "10110", "10000", "01110"],
  _: [".....", ".....", ".....", ".....", ".....", ".....", "11111"],
  "•": [".....", "00100", "01110", "01110", "01110", "00100", "....."],
  "<": ["00010", "00100", "01000", "10000", "01000", "00100", "00010"],
  ">": ["01000", "00100", "00010", "00001", "00010", "00100", "01000"],
  "[": ["01110", "01000", "01000", "01000", "01000", "01000", "01110"],
  "]": ["01110", "00010", "00010", "00010", "00010", "00010", "01110"],
  "~": [".....", ".....", "01001", "10110", ".....", ".....", "....."],
  "^": ["00100", "01010", "10001", ".....", ".....", ".....", "....."],
  "|": ["00100", "00100", "00100", "00100", "00100", "00100", "00100"],
  "\\": ["10000", "01000", "01000", "00100", "00010", "00010", "00001"],
  "`": ["00100", "01000", ".....", ".....", ".....", ".....", "....."],
  "{": ["00110", "01000", "01000", "11100", "01000", "01000", "00110"],
  "}": ["01100", "00010", "00010", "00111", "00010", "00010", "01100"],
});

// ---------------------------------------------------------------------------
// Framebuffer: plain RGB byte array, origin top-left.
// ---------------------------------------------------------------------------
const px = new Uint8Array(W * H * 3);

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(xx, yy, c);
  }
}

function drawRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let xx = x; xx < x + w; xx++) {
    setPixel(xx, y, c);
    setPixel(xx, y + h - 1, c);
  }
  for (let yy = y; yy < y + h; yy++) {
    setPixel(x, yy, c);
    setPixel(x + w - 1, yy, c);
  }
}

function hline(x0: number, x1: number, y: number, c: RGB): void {
  for (let x = x0; x <= x1; x++) setPixel(x, y, c);
}

// Bresenham line; thick draws a small filled square at each step.
function line(x0: number, y0: number, x1: number, y1: number, c: RGB, thick = 1): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    if (thick <= 1) setPixel(x, y, c);
    else fillRect(x - Math.floor(thick / 2), y - Math.floor(thick / 2), thick, thick, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function polyline(pts: Array<[number, number]>, c: RGB, thick = 1): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], c, thick);
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = cy - r; y <= cy + r; y++) {
    const dx = Math.floor(Math.sqrt(Math.max(0, r * r - (y - cy) * (y - cy))));
    for (let x = cx - dx; x <= cx + dx; x++) setPixel(x, y, c);
  }
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 360; a += 4) {
    const t = (a * Math.PI) / 180;
    setPixel(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
  }
}

// Filled triangle by scanline interpolation.
function fillTriangle(
  ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: RGB,
): void {
  const minY = Math.min(ay, by, cy);
  const maxY = Math.max(ay, by, cy);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: Array<[number, number, number, number]> = [
      [ax, ay, bx, by],
      [bx, by, cx, cy],
      [cx, cy, ax, ay],
    ];
    for (const [x0, y0, x1, y1] of edges) {
      if ((y0 <= y && y < y1) || (y1 <= y && y < y0)) {
        xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
      }
    }
    if (xs.length >= 2) {
      const lo = Math.min(...xs);
      const hi = Math.max(...xs);
      for (let x = Math.ceil(lo); x <= Math.floor(hi); x++) setPixel(x, y, c);
    }
  }
}

// ---------------------------------------------------------------------------
// Text: draw one glyph scaled, measure, draw strings, greedy word wrap.
// Advance per character is 5*scale + 1 (5 glyph + 1 pixel gap).
// ---------------------------------------------------------------------------
function charAdvance(scale: number): number {
  return 5 * scale + 1;
}

function textWidth(text: string, scale: number): number {
  if (text.length === 0) return 0;
  return text.length * charAdvance(scale) - scale;
}

function drawText(x: number, y: number, text: string, scale: number, c: RGB): number {
  let cx = x;
  for (const ch of text) {
    const g = FONT[ch] ?? FONT["?"];
    for (let r = 0; r < 7; r++) {
      const row = g[r];
      for (let col = 0; col < 5; col++) {
        if (row[col] === "1") {
          fillRect(cx + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += charAdvance(scale);
  }
  return cx - x - scale;
}

function drawTextCentered(cx: number, y: number, text: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, c);
}

function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, scale) <= maxWidth || cur === "") {
      cur = trial;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// PNG encoder, written from scratch: signature, IHDR, one IDAT (zlib
// deflate of filter-0 scanlines), IEND. No ancillary chunks, so the output
// is byte-for-byte deterministic for the same pixels.
// ---------------------------------------------------------------------------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(w: number, h: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(
      raw,
      y * (1 + w * 3) + 1,
    );
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type 2 = RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Vector scenes. Each draws inside a 64x50 box at (ox, oy) using only the
// primitives above (rects, circles, lines, triangles). One scene per story.
// ---------------------------------------------------------------------------
type Scene = (ox: number, oy: number) => void;

const SCENES: Array<{ num: string; draw: Scene }> = [
  {
    num: "01",
    draw: (ox, oy) => {
      // Mall roof + incoming missile (story 01, Kyiv).
      fillRect(ox + 6, oy + 22, 40, 22, NAVY);
      fillTriangle(ox + 4, oy + 22, ox + 48, oy + 22, ox + 26, oy + 10, RED);
      fillRect(ox + 22, oy + 32, 8, 12, PAPER);
      line(ox + 54, oy + 4, ox + 40, oy + 18, RED, 3);
      fillTriangle(ox + 54, oy + 2, ox + 58, oy + 10, ox + 50, oy + 8, GOLD);
      fillCircle(ox + 38, oy + 20, 3, RED);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "02",
    draw: (ox, oy) => {
      // Opera house with dome (story 02, Kyiv opera house).
      fillRect(ox + 8, oy + 28, 48, 16, NAVY);
      fillCircle(ox + 32, oy + 28, 13, NAVY);
      fillRect(ox + 8, oy + 28, 48, 4, NAVY);
      fillRect(ox + 18, oy + 28, 3, 16, PAPER);
      fillRect(ox + 30, oy + 28, 3, 16, PAPER);
      fillRect(ox + 42, oy + 28, 3, 16, PAPER);
      fillRect(ox + 29, oy + 36, 6, 8, GOLD);
      fillCircle(ox + 54, oy + 10, 3, RED);
      line(ox + 54, oy + 13, ox + 54, oy + 22, RED, 2);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "03",
    draw: (ox, oy) => {
      // Refinery towers on fire (story 03, TANECO).
      fillRect(ox + 8, oy + 16, 10, 28, INK);
      fillRect(ox + 24, oy + 22, 10, 22, INK);
      fillRect(ox + 40, oy + 28, 12, 16, GRAY);
      fillTriangle(ox + 8, oy + 16, ox + 18, oy + 16, ox + 13, oy + 4, RED);
      fillTriangle(ox + 24, oy + 22, ox + 34, oy + 22, ox + 29, oy + 12, GOLD);
      fillCircle(ox + 13, oy + 2, 2, GRAY);
      fillCircle(ox + 20, oy + 6, 2, GRAY);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "04",
    draw: (ox, oy) => {
      // Parliament benches in a semicircle (story 04, India).
      for (let r = 0; r < 3; r++) {
        const rad = 10 + r * 7;
        for (let a = 200; a <= 340; a += 6) {
          const t = (a * Math.PI) / 180;
          setPixel(
            Math.round(ox + 32 + rad * Math.cos(t)),
            Math.round(oy + 42 + rad * Math.sin(t) * 0.7),
            NAVY,
          );
        }
      }
      fillRect(ox + 28, oy + 34, 8, 8, RED);
      fillRect(ox + 22, oy + 42, 20, 3, GOLD);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "07",
    draw: (ox, oy) => {
      // Earthquake crack through the ground (story 07, Corum).
      fillRect(ox + 8, oy + 12, 14, 32, NAVY);
      fillRect(ox + 40, oy + 18, 14, 26, NAVY);
      fillRect(ox + 11, oy + 16, 8, 6, PAPER);
      fillRect(ox + 43, oy + 22, 8, 6, PAPER);
      polyline(
        [
          [ox + 28, oy + 2],
          [ox + 24, oy + 12],
          [ox + 32, oy + 20],
          [ox + 26, oy + 30],
          [ox + 32, oy + 40],
          [ox + 28, oy + 46],
        ],
        RED,
        2,
      );
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "08",
    draw: (ox, oy) => {
      // Chess board, game 7 (story 08, Gukesh vs Sindarov).
      drawRect(ox + 14, oy + 6, 36, 36, INK);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if ((r + c) % 2 === 0) fillRect(ox + 14 + c * 9, oy + 6 + r * 9, 9, 9, INK);
        }
      }
      fillCircle(ox + 18, oy + 10, 3, RED);
      fillCircle(ox + 45, oy + 37, 3, GOLD);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "09",
    draw: (ox, oy) => {
      // Computer chip (story 09, Nvidia).
      fillRect(ox + 18, oy + 12, 28, 26, INK);
      fillRect(ox + 24, oy + 18, 16, 14, GOLD);
      fillRect(ox + 29, oy + 22, 6, 6, RED);
      for (let i = 0; i < 4; i++) {
        hline(ox + 6, ox + 17, oy + 16 + i * 6, NAVY);
        hline(ox + 47, ox + 58, oy + 16 + i * 6, NAVY);
      }
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "10",
    draw: (ox, oy) => {
      // Judge's gavel (story 10, Supreme Court).
      line(ox + 12, oy + 40, ox + 44, oy + 14, INK, 3);
      fillRect(ox + 40, oy + 6, 20, 11, RED);
      fillRect(ox + 38, oy + 4, 24, 3, RED);
      fillRect(ox + 8, oy + 42, 30, 4, GOLD);
      line(ox + 52, oy + 22, ox + 58, oy + 16, NAVY, 1);
      line(ox + 56, oy + 26, ox + 60, oy + 22, NAVY, 1);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "19",
    draw: (ox, oy) => {
      // Humanoid robot (story 19, China robot rules).
      line(ox + 32, oy + 6, ox + 32, oy + 2, INK, 1);
      fillCircle(ox + 32, oy + 2, 2, RED);
      fillRect(ox + 22, oy + 8, 20, 13, NAVY);
      fillRect(ox + 26, oy + 12, 3, 3, RED);
      fillRect(ox + 35, oy + 12, 3, 3, RED);
      fillRect(ox + 29, oy + 17, 6, 2, PAPER);
      fillRect(ox + 20, oy + 23, 24, 15, INK);
      fillRect(ox + 28, oy + 27, 8, 6, GOLD);
      line(ox + 20, oy + 26, ox + 10, oy + 32, INK, 2);
      line(ox + 44, oy + 26, ox + 54, oy + 32, INK, 2);
      fillRect(ox + 24, oy + 40, 5, 5, NAVY);
      fillRect(ox + 35, oy + 40, 5, 5, NAVY);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "22",
    draw: (ox, oy) => {
      // El Nino sun over waves (story 22, climate).
      fillCircle(ox + 32, oy + 14, 9, GOLD);
      for (let a = 0; a < 360; a += 45) {
        const t = (a * Math.PI) / 180;
        line(
          ox + 32 + Math.round(12 * Math.cos(t)),
          oy + 14 + Math.round(12 * Math.sin(t)),
          ox + 32 + Math.round(16 * Math.cos(t)),
          oy + 14 + Math.round(16 * Math.sin(t)),
          GOLD,
          2,
        );
      }
      polyline(
        [
          [ox + 6, oy + 34],
          [ox + 16, oy + 30],
          [ox + 26, oy + 34],
          [ox + 36, oy + 30],
          [ox + 46, oy + 34],
          [ox + 58, oy + 30],
        ],
        NAVY,
        2,
      );
      polyline(
        [
          [ox + 6, oy + 42],
          [ox + 16, oy + 38],
          [ox + 26, oy + 42],
          [ox + 36, oy + 38],
          [ox + 46, oy + 42],
          [ox + 58, oy + 38],
        ],
        NAVY,
        2,
      );
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "26",
    draw: (ox, oy) => {
      // Electric car with lightning bolt (story 26, Korea EV plan).
      fillTriangle(ox + 14, oy + 24, ox + 50, oy + 24, ox + 20, oy + 14, RED);
      fillTriangle(ox + 20, oy + 14, ox + 50, oy + 24, ox + 42, oy + 14, RED);
      fillRect(ox + 8, oy + 24, 48, 11, RED);
      fillRect(ox + 24, oy + 17, 14, 7, NAVY);
      fillCircle(ox + 18, oy + 37, 5, INK);
      fillCircle(ox + 46, oy + 37, 5, INK);
      fillCircle(ox + 18, oy + 37, 2, PAPER);
      fillCircle(ox + 46, oy + 37, 2, PAPER);
      fillTriangle(ox + 56, oy + 4, ox + 50, oy + 12, ox + 56, oy + 12, GOLD);
      fillTriangle(ox + 56, oy + 12, ox + 50, oy + 20, ox + 54, oy + 12, GOLD);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "30",
    draw: (ox, oy) => {
      // Falling market graph (story 30, S&P 500 / AI sell-off).
      line(ox + 10, oy + 6, ox + 10, oy + 42, INK, 2);
      line(ox + 10, oy + 42, ox + 58, oy + 42, INK, 2);
      polyline(
        [
          [ox + 12, oy + 10],
          [ox + 22, oy + 16],
          [ox + 30, oy + 14],
          [ox + 40, oy + 26],
          [ox + 48, oy + 30],
          [ox + 56, oy + 40],
        ],
        RED,
        3,
      );
      fillTriangle(ox + 56, oy + 40, ox + 50, oy + 36, ox + 54, oy + 44, RED);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
  {
    num: "36",
    draw: (ox, oy) => {
      // Storm cloud over a tent (story 36, Gaza storm).
      fillCircle(ox + 20, oy + 12, 7, NAVY);
      fillCircle(ox + 30, oy + 9, 8, NAVY);
      fillCircle(ox + 40, oy + 12, 7, NAVY);
      fillRect(ox + 14, oy + 12, 32, 6, NAVY);
      line(ox + 16, oy + 22, ox + 12, oy + 28, NAVY, 2);
      line(ox + 28, oy + 22, ox + 24, oy + 28, NAVY, 2);
      line(ox + 40, oy + 22, ox + 36, oy + 28, NAVY, 2);
      fillTriangle(ox + 14, oy + 44, ox + 50, oy + 44, ox + 32, oy + 28, RED);
      line(ox + 32, oy + 28, ox + 32, oy + 44, PAPER, 1);
      hline(ox + 2, ox + 62, oy + 46, INK);
    },
  },
];

// ---------------------------------------------------------------------------
// The 36 stories of the 4 December 2026 news cycle. Exactly these, in this
// order; facts and figures are as reported, sources in brackets.
// ---------------------------------------------------------------------------
const STORIES: Array<[string, string]> = [
  ["01", "KYIV WAR: missile hits mall roof; 4 killed, 20 in hospital (Reuters)"],
  ["02", "KYIV WAR: 24 killed before; opera house hit, bassist 80 dies (Reuters)"],
  ["03", "UKRAINE: strike on TANECO refinery, Tatarstan, 1,000+ km away (4 Dec)"],
  ["04", "INDIA: Parliament passes 3 bills; women's reservation 177-65 (Jagran Josh)"],
  ["05", "SUDAN: UAE quits Quad on Sudan over peace-approach differences (Reuters)"],
  ["06", "AFRICA AID: UN seeks $2.8bn for hunger in Horn of Africa (UN)"],
  ["07", "TURKEY QUAKE: magnitude 5.5 quake hits Corum province (AFAD)"],
  ["08", "CHESS: Gukesh draws game 7 vs Sindarov, World Champs, Geneva (Jagran Josh)"],
  ["09", "USA TECH: Nvidia CEO grilled by Senate; DOJ subpoenas Nvidia (Reuters)"],
  ["10", "USA LAW: Supreme Court hears assault-weapons case (Reuters)"],
  ["11", "USA TRADE: lawsuit seeks $31bn tariff refunds after court ruling (Reuters)"],
  ["12", "USA ECONOMY: jobless claims fall to 57.5-year low (Labor Dept)"],
  ["13", "USA LAW: Kushner sues Simon & Schuster over Middle East book (Reuters)"],
  ["14", "USA LAW: judge finds Tesla discriminated against Black workers (Reuters)"],
  ["15", "AUSTRALIA: NSW police 11-day Hanukkah, Bondi operation (NSW Police)"],
  ["16", "EU POLITICS: Justice and Home Affairs Council meets in Brussels (Reuters)"],
  ["17", "LEBANON: King Philippe visits, meets Aoun, Salam, Berri (Reuters)"],
  ["18", "URUGUAY TRADE: Mercosur summit opens in Montevideo (Reuters)"],
  ["19", "CHINA TECH: new rules against deception by humanoid robots (4 Dec)"],
  ["20", "POLAND: PM says Poland will honour NATO duties; allies must too (4 Dec)"],
  ["21", "CHINA: Kim Jong Un wraps Beijing trip, tours Tianjin by boat (4 Dec)"],
  ["22", "CLIMATE: strongest El Nino ever set to peak Dec-Jan, UN says (UN)"],
  ["23", "NORWAY: ruling party moves to axe Nobel Peace Prize chief (4 Dec)"],
  ["24", "NEPAL: August flood death toll jumps to 5,366 (disaster authority)"],
  ["25", "MATH: AI-assisted proof of Riemann Hypothesis; $1m prize debated (4 Dec)"],
  ["26", "KOREA TECH: EV plan, 2m by 2030, battery subscription (Korea News)"],
  ["27", "GERMANY AUTO: EVs outsell hybrids in November (German media)"],
  ["28", "UK: asylum rules could cost ~1bn pounds over 10 years (Refugee Council)"],
  ["29", "MARKETS: Asian stocks rise as tech rally resumes (Dow Jones)"],
  ["30", "MARKETS: S&P 500 shaken by chip turmoil; AI sell-off spreads (AllianzGI)"],
  ["31", "MARKETS: Brent mid-$90s on Hormuz risk; dollar 20-month high (Reuters)"],
  ["32", "INDIA ECONOMY: Sensex 83,367 (-263); GDP +7.9% Q2; GST +27% (Jagran Josh)"],
  ["33", "INDIA: CAT 2026 answer key out; objections open 8 Dec (Jagran Josh)"],
  ["34", "INDIA SPORT: Gagan Narang set to become IOA president (Jagran Josh)"],
  ["35", "MOTORSPORT: Atiqa Mir, first Asian to win FIA Girls on Track title (FIA)"],
  ["36", "GAZA WEATHER: storm kills 5-year-old, hits ~5,000 family shelters (4 Dec)"],
];

const AUDIT_TEXT =
  "DATE CHECK: 36 stories from the 4 December 2026 news cycle (events of 3-4 Dec 2026, " +
  "first reported in 4 Dec editions). No story predates 3 Dec 2026. Sources: Reuters, AP, " +
  "Al Jazeera, UN, Jagran Josh, Dow Jones, AllianzGI, FIA, NSW Police.";

// UTC timeline: segment -> story numbers placed in it (no exact hours claimed).
const TIMELINE: Array<{ label: string; nums: string[] }> = [
  { label: "EARLY", nums: ["07", "32"] },
  { label: "MORNING", nums: ["01", "04"] },
  { label: "MIDDAY", nums: ["09", "29"] },
  { label: "EVENING", nums: ["15", "36"] },
];

// ---------------------------------------------------------------------------
// Layout: broadsheet front page, 1024x1024.
// ---------------------------------------------------------------------------
function drawPage(): void {
  fillRect(0, 0, W, H, PAPER);
  const MX = 26; // side margin
  const RX = W - MX; // right edge of content

  // Masthead.
  drawTextCentered(W / 2, 16, "THE WORLD", 10, INK);
  fillRect(MX, 94, RX - MX, 2, NAVY);
  fillRect(MX, 99, RX - MX, 1, NAVY);
  drawTextCentered(W / 2, 108, "FRIDAY 4 DECEMBER 2026 — ONE DAY, ONE PICTURE", 2, INK);
  drawTextCentered(W / 2, 130, "36 STORIES • 6 REGIONS • 13 SCENES • UTC TIMELINE", 2, RED);
  fillRect(MX, 152, RX - MX, 1, GRAY);

  // Picture strip: 13 vector scenes.
  drawText(MX, 160, "THE DAY IN IMAGES", 2, NAVY);
  drawText(RX - textWidth("13 SCENES", 2), 160, "13 SCENES", 2, RED);
  const panelGap = 3;
  const panelW = Math.floor((RX - MX - panelGap * (SCENES.length - 1)) / SCENES.length);
  const panelH = 74;
  const panelY = 180;
  for (let i = 0; i < SCENES.length; i++) {
    const x = MX + i * (panelW + panelGap);
    fillRect(x, panelY, panelW, panelH, PANEL);
    drawRect(x, panelY, panelW, panelH, NAVY);
    SCENES[i].draw(x + 4, panelY + 4);
    drawTextCentered(x + panelW / 2, panelY + panelH - 12, SCENES[i].num, 1, RED);
  }

  // Stories: 3 columns x 12 rows.
  fillRect(MX, 264, RX - MX, 1, GRAY);
  const colW = 312;
  const colGap = 18;
  const rowH = 46;
  const storyY0 = 274;
  const numIndent = 26;
  const textW = colW - numIndent;
  let maxLines = 0;
  for (let col = 0; col < 3; col++) {
    const cx = MX + col * (colW + colGap);
    for (let row = 0; row < 12; row++) {
      const idx = col * 12 + row;
      const [num, text] = STORIES[idx];
      const y = storyY0 + row * rowH;
      drawText(cx, y, num, 2, RED);
      const lines = wrapText(text, textW, 2);
      if (lines.length > maxLines) maxLines = lines.length;
      if (lines.length > 3) {
        throw new Error(`story ${num} wraps to ${lines.length} lines: ${text}`);
      }
      for (let li = 0; li < lines.length; li++) {
        drawText(cx + numIndent, y + li * 15, lines[li], 2, INK);
      }
      // Hairline under each row except the last in a column (below line 3).
      if (row < 11) {
        for (let x = cx; x < cx + colW; x += 4) setPixel(x, y + 45, GRAY);
      }
    }
  }
  if (maxLines > 3) throw new Error("story overflow");

  // Regions strip.
  const regY = 826;
  fillRect(MX, regY, RX - MX, 36, NAVY);
  drawTextCentered(
    W / 2,
    regY + 3,
    "REGIONS: EUROPE • ASIA • NORTH AMERICA • MIDDLE EAST • AFRICA • OCEANIA",
    2,
    WHITE,
  );
  drawTextCentered(
    W / 2,
    regY + 19,
    "FIELDS: POLITICS • WAR • MARKETS • TECHNOLOGY • SPORT • CLIMATE • CULTURE",
    2,
    WHITE,
  );

  // UTC timeline.
  const tlY = 870;
  drawText(MX, tlY, "UTC TIMELINE", 2, NAVY);
  drawText(RX - textWidth("ONE DAY, FOUR PARTS", 2), tlY, "ONE DAY, FOUR PARTS", 2, GRAY);
  const lineY = tlY + 34;
  const segW = (RX - MX) / 4;
  line(MX, lineY, RX, lineY, INK, 2);
  for (let s = 0; s < 4; s++) {
    const segX0 = MX + s * segW;
    const segX1 = segX0 + segW;
    line(Math.round(segX0), lineY - 5, Math.round(segX0), lineY + 5, INK, 2);
    drawTextCentered((segX0 + segX1) / 2, lineY + 10, TIMELINE[s].label, 1, INK);
    const nums = TIMELINE[s].nums;
    for (let k = 0; k < nums.length; k++) {
      const dx = segX0 + ((k + 1) * segW) / (nums.length + 1);
      fillCircle(Math.round(dx), lineY, 4, RED);
      drawTextCentered(dx, lineY - 18, nums[k], 1, RED);
    }
  }
  line(Math.round(RX), lineY - 5, Math.round(RX), lineY + 5, INK, 2);

  // Date-check audit box.
  const auditY = 936;
  drawRect(MX, auditY, RX - MX, 62, RED);
  drawRect(MX + 2, auditY + 2, RX - MX - 4, 58, RED);
  drawText(MX + 10, auditY + 8, "DATE-CHECK AUDIT", 2, RED);
  const auditLines = wrapText(AUDIT_TEXT, RX - MX - 20, 1);
  for (let li = 0; li < auditLines.length; li++) {
    drawText(MX + 10, auditY + 28 + li * 10, auditLines[li], 1, INK);
  }

  // Footer.
  drawTextCentered(W / 2, 1008, "THE WORLD • FRIDAY 4 DECEMBER 2026 • 36 STORIES", 1, GRAY);
}

// ---------------------------------------------------------------------------
// Main: build the page, encode PNG, write /output/entry.png deterministically.
// ---------------------------------------------------------------------------
function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  // The output folder must be 0755 as soon as it exists; do this first.
  // Only chmod the folder when this program just created it. Never chmod
  // a pre-existing folder: on the grader /output is a root-owned mount and
  // this program runs as an unprivileged user, so chmod there fails EPERM.
  const outDirExisted = fs.existsSync(outDir);
  fs.mkdirSync(outDir, { recursive: true, mode: 0o755 });
  if (!outDirExisted) {
    fs.chmodSync(outDir, 0o755);
  }

  drawPage();
  const png = encodePNG(W, H, px);
  if (png.length > 1048576) {
    throw new Error(`entry.png too large: ${png.length} bytes`);
  }
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  fs.chmodSync(outPath, 0o644);
  const sha = crypto.createHash("sha256").update(png).digest("hex");
  console.log(`wrote ${outPath} (${png.length} bytes, sha256 ${sha})`);
}

main();
