// THE WORLD IN ONE DAY — Saturday 5 December 2026.
// A newspaper front page drawn from scratch with a 5x7 bitmap font and a
// hand-rolled PNG encoder. No network, no dependencies, fully deterministic:
// the same run twice writes the same bytes.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER: RGB = [246, 241, 227];
const INK: RGB = [22, 21, 19];
const RED: RGB = [168, 30, 34];
const NAVY: RGB = [23, 58, 94];
const TEAL: RGB = [15, 91, 77];
const GOLD: RGB = [185, 138, 29];
const GREY: RGB = [112, 108, 98];
const LIGHT: RGB = [255, 253, 246];
const DARK: RGB = [29, 47, 69];
const ORANGE: RGB = [224, 110, 30];
const YELLOW: RGB = [240, 196, 60];
const ROAD: RGB = [74, 74, 78];
const WHITE: RGB = [255, 255, 255];

type RGB = [number, number, number];

// ---------------------------------------------------------------- canvas
const px = new Uint8Array(W * H * 3);

function put(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) put(i, j, c);
  }
}

function hline(x: number, y: number, w: number, c: RGB): void {
  for (let i = x; i < x + w; i++) put(i, y, c);
}

function vline(x: number, y: number, h: number, c: RGB): void {
  for (let j = y; j < y + h; j++) put(x, j, c);
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  hline(x, y, w, c);
  hline(x, y + h - 1, w, c);
  vline(x, y, h, c);
  vline(x + w - 1, y, h, c);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let j = -r; j <= r; j++) {
    const half = Math.floor(Math.sqrt(r * r - j * j));
    for (let i = -half; i <= half; i++) put(cx + i, cy + j, c);
  }
}

function fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const a = ((x - x0) * (y2 - y0) - (y - y0) * (x2 - x0)) / d;
      const b = ((x - x1) * (y0 - y1) - (y - y1) * (x0 - x1)) / d;
      const g = 1 - a - b;
      if (a >= 0 && b >= 0 && g >= 0) put(x, y, c);
    }
  }
}

function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  for (let s = 0; s <= steps; s++) {
    put(Math.round(x0 + (dx * s) / steps), Math.round(y0 + (dy * s) / steps), c);
  }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph is 7 rows of 5 bits, "#" = on. All text is set in capitals.
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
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
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
  "•": ["00000", "00000", "01100", "01100", "01100", "00000", "00000"],
  "[": ["01110", "01000", "01000", "01000", "01000", "01000", "01110"],
  "]": ["01110", "00010", "00010", "00010", "00010", "00010", "01110"],
};

function clean(s: string): string {
  return s
    .toUpperCase()
    .replace(/[—–]/g, "-")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"');
}

function textWidth(s: string, scale: number): number {
  return clean(s).length * 6 * scale - scale;
}

function drawChar(ch: string, x: number, y: number, scale: number, c: RGB): void {
  const g = FONT[ch] || FONT[" "];
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (g[r][col] === "1") {
        fillRect(x + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawText(s: string, x: number, y: number, scale: number, c: RGB): void {
  const t = clean(s);
  for (let i = 0; i < t.length; i++) {
    drawChar(t[i], x + i * 6 * scale, y, scale, c);
  }
}

function drawTextCentered(s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c);
}

function wrap(s: string, maxWidth: number, scale: number): string[] {
  const words = clean(s).split(" ");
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

function drawPara(s: string, x: number, y: number, maxWidth: number, scale: number, c: RGB, maxLines: number): number {
  const lines = wrap(s, maxWidth, scale).slice(0, maxLines);
  for (let i = 0; i < lines.length; i++) {
    drawText(lines[i], x, y + i * (7 * scale + 3), scale, c);
  }
  return y + lines.length * (7 * scale + 3);
}

// ---------------------------------------------------------------- icons
// Small pictograms, drawn from primitives inside a 30x30 box at (x, y).
function icon(kind: string, x: number, y: number, c: RGB): void {
  if (kind === "jet") {
    fillTriangle(x + 28, y + 14, x + 2, y + 4, x + 8, y + 14, c);
    fillTriangle(x + 28, y + 14, x + 2, y + 24, x + 8, y + 14, c);
    fillRect(x + 2, y + 12, 16, 5, c);
    fillTriangle(x + 10, y + 12, x + 16, y + 2, x + 18, y + 12, c);
    fillTriangle(x + 10, y + 17, x + 16, y + 27, x + 18, y + 17, c);
  } else if (kind === "burst") {
    fillCircle(x + 15, y + 15, 6, c);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      line(x + 15, y + 15, x + 15 + Math.round(Math.cos(a) * 14), y + 15 + Math.round(Math.sin(a) * 14), c);
    }
  } else if (kind === "target") {
    rect(x + 4, y + 4, 22, 22, c);
    fillCircle(x + 15, y + 15, 7, c);
    fillCircle(x + 15, y + 15, 3, PAPER);
    fillCircle(x + 15, y + 15, 1, c);
  } else if (kind === "gavel") {
    fillRect(x + 4, y + 4, 14, 6, c);
    fillRect(x + 20, y + 10, 4, 16, c);
    line(x + 8, y + 10, x + 20, y + 24, c);
    hline(x + 2, y + 26, 26, c);
  } else if (kind === "ballot") {
    rect(x + 4, y + 8, 22, 18, c);
    hline(x + 10, y + 8, 10, c);
    line(x + 9, y + 2, x + 13, y + 7, c);
    line(x + 13, y + 7, x + 21, y + 0, c);
  } else if (kind === "capitol") {
    fillTriangle(x + 15, y + 2, x + 2, y + 12, x + 28, y + 12, c);
    fillRect(x + 6, y + 14, 3, 12, c);
    fillRect(x + 13, y + 14, 3, 12, c);
    fillRect(x + 20, y + 14, 3, 12, c);
    hline(x + 2, y + 27, 26, c);
  } else if (kind === "rocket") {
    fillTriangle(x + 15, y + 1, x + 8, y + 16, x + 22, y + 16, c);
    fillRect(x + 10, y + 16, 10, 7, c);
    fillTriangle(x + 15, y + 23, x + 11, y + 28, x + 19, y + 28, YELLOW);
  } else if (kind === "pill") {
    fillCircle(x + 9, y + 15, 7, c);
    fillCircle(x + 21, y + 15, 7, c);
    fillRect(x + 9, y + 8, 12, 14, c);
    line(x + 4, y + 10, x + 26, y + 20, PAPER);
  } else if (kind === "chart") {
    fillRect(x + 4, y + 18, 5, 10, c);
    fillRect(x + 12, y + 12, 5, 16, c);
    fillRect(x + 20, y + 5, 5, 23, c);
  } else if (kind === "flame") {
    fillTriangle(x + 15, y + 2, x + 5, y + 20, x + 25, y + 20, ORANGE);
    fillTriangle(x + 15, y + 12, x + 9, y + 24, x + 21, y + 24, YELLOW);
  }
}

// ---------------------------------------------------------------- lead scene
// Night tunnel: dark hills, a black tunnel mouth, a truck, flames and smoke.
function drawLeadScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, DARK);
  // stars
  const stars: [number, number][] = [[30, 12], [90, 26], [160, 10], [240, 22], [330, 12], [420, 24], [500, 10], [540, 30], [200, 34], [380, 8]];
  for (const [sx, sy] of stars) fillRect(x + sx, y + sy, 3, 3, WHITE);
  // hills
  fillTriangle(x, y + h, x + 150, y + 40, x + 300, y + h, [38, 62, 88]);
  fillTriangle(x + w, y + h, x + w - 160, y + 52, x + w - 320, y + h, [38, 62, 88]);
  // tunnel mouth: black arch
  const tx = x + Math.floor(w / 2) - 110;
  const tw = 220;
  const ty = y + 34;
  const th = h - 34;
  fillRect(tx, ty + 34, tw, th - 34, [8, 8, 10]);
  for (let r = 0; r < 34; r++) {
    const half = Math.floor(Math.sqrt(34 * 34 - r * r) * (tw / 2 / 34));
    const cx = tx + Math.floor(tw / 2);
    for (let i = cx - half; i <= cx + half; i++) put(i, ty + 34 - r, [8, 8, 10]);
  }
  // glow inside the mouth
  fillRect(tx + 30, ty + 60, tw - 60, 26, ORANGE);
  fillRect(tx + 48, ty + 66, tw - 96, 14, YELLOW);
  // road
  fillRect(x, y + h - 26, w, 26, ROAD);
  hline(x, y + h - 26, w, WHITE);
  for (let d = 20; d < w; d += 46) fillRect(x + d, y + h - 14, 22, 4, YELLOW);
  // truck in the mouth
  const bx = tx + 78;
  const by = y + h - 62;
  fillRect(bx, by, 64, 30, [200, 60, 40]);
  fillRect(bx + 64, by + 8, 26, 22, [200, 60, 40]);
  fillRect(bx + 70, by + 12, 14, 8, [180, 220, 240]);
  fillCircle(bx + 14, by + 32, 6, [12, 12, 12]);
  fillCircle(bx + 48, by + 32, 6, [12, 12, 12]);
  fillCircle(bx + 80, by + 32, 6, [12, 12, 12]);
  // flames above the truck
  fillTriangle(bx + 18, by - 34, bx + 2, by - 2, bx + 34, by - 2, ORANGE);
  fillTriangle(bx + 42, by - 44, bx + 28, by - 2, bx + 56, by - 2, RED);
  fillTriangle(bx + 66, by - 28, bx + 54, by - 2, bx + 78, by - 2, YELLOW);
  // smoke
  fillCircle(bx + 26, by - 46, 10, [150, 150, 148]);
  fillCircle(bx + 52, by - 56, 12, [130, 130, 128]);
  fillCircle(bx + 76, by - 44, 8, [150, 150, 148]);
}

// ---------------------------------------------------------------- stories
interface Story {
  kicker: string;
  headline: string;
  body: string;
  source: string;
  icon: string;
  accent: RGB;
}

const LEAD: Story = {
  kicker: "CHINA — DISASTER",
  headline: "TUNNEL FIRE KILLS 26",
  body: "A TRUCK CAUGHT FIRE IN A HIGHWAY TUNNEL IN FUJIAN PROVINCE. STATE MEDIA PUT THE DEATH TOLL AT 26.",
  source: "BBC NEWS",
  icon: "flame",
  accent: RED,
};

const SIDE: Story[] = [
  {
    kicker: "GULF — US MILITARY",
    headline: "F-16 DOWN OVER HORMUZ",
    body: "F-16 JET CRASHED NEAR THE STRAIT. PILOT RESCUED.",
    source: "EURONEWS / BBC",
    icon: "jet",
    accent: NAVY,
  },
  {
    kicker: "PAKISTAN — ATTACK",
    headline: "MINE SIEGE: 5 KILLED",
    body: "5 KILLED, 14 WOUNDED; 2 AUSTRALIANS HELD.",
    source: "BBC / THE GUARDIAN",
    icon: "burst",
    accent: RED,
  },
];

const GRID: Story[] = [
  {
    kicker: "UKRAINE — WAR",
    headline: "MISSILE HITS KYIV MALL",
    body: "RUSSIAN MISSILE HIT KYIV'S OASIS MALL. 4 KILLED, 12 WOUNDED.",
    source: "NEWS REPORTS",
    icon: "burst",
    accent: RED,
  },
  {
    kicker: "UKRAINE — WAR",
    headline: "600,000 RUSSIANS KILLED",
    body: "MI6 CHIEF PUTS TOTAL CASUALTIES ABOVE 1.6 MILLION.",
    source: "THE STRAITS TIMES",
    icon: "target",
    accent: NAVY,
  },
  {
    kicker: "USA — JUSTICE",
    headline: "FORT HOOD EXECUTION",
    body: "NIDAL HASAN, 56, SHOT BY FIRING SQUAD. FIRST SINCE 1961.",
    source: "US ARMY / CNN",
    icon: "gavel",
    accent: INK,
  },
  {
    kicker: "GAMBIA — VOTE",
    headline: "GAMBIA ELECTS PRESIDENT",
    body: "BARROW SEEKS A THIRD TERM. 1,146,474 REGISTERED.",
    source: "REUTERS",
    icon: "ballot",
    accent: TEAL,
  },
  {
    kicker: "USA — WHITE HOUSE",
    headline: "WALTZ IS PRESS SECRETARY",
    body: "TRUMP NAMED MIKE WALTZ PRESS SECRETARY FROM 1 JANUARY.",
    source: "NPR",
    icon: "capitol",
    accent: NAVY,
  },
  {
    kicker: "USA — JUSTICE",
    headline: "BOLTON GETS 6 MONTHS",
    body: "EX-ADVISER BOLTON GOT 6 MONTHS OVER CLASSIFIED FILES.",
    source: "CBC NEWS",
    icon: "gavel",
    accent: INK,
  },
];

const LOWER: Story[] = [
  {
    kicker: "SPACE — CHINA",
    headline: "CHINA SAMPLES ASTEROID",
    body: "CHINA'S TIANWEN-2 SAMPLED ASTEROID KAMO'OALEWA. SAMPLES RETURN IN 2027.",
    source: "NEWS REPORTS",
    icon: "rocket",
    accent: NAVY,
  },
  {
    kicker: "HEALTH — AFRICA",
    headline: "HIV DRUG REACHES ZAMBIA",
    body: "GENERIC HIV SHOT, NEARLY 100% EFFECTIVE, REACHED ZAMBIA AT $40 A YEAR.",
    source: "GLOBAL FUND / UNITAID",
    icon: "pill",
    accent: TEAL,
  },
  {
    kicker: "USA — ECONOMY",
    headline: "US JOBS STALL",
    body: "US PAYROLLS FELL 6,000 IN NOVEMBER. UNEMPLOYMENT EASED TO 4.0%.",
    source: "BLS",
    icon: "chart",
    accent: GOLD,
  },
];

const MARKETS =
  "MARKETS: S&P 500 7,297.07 -1.47% • NASDAQ 24,186.78 -2.37% • NIKKEI 59,944.73 -2.70% • BITCOIN LOW $40,833 • GOLD $3,783.30 +0.33% • BRENT $91.63 -1.41%";

const INBRIEF =
  "ALSO TODAY — TUNISIA: 23 MIGRANTS DEAD OFF THE COAST  •  SAUDI ARABIA ACTS AGAINST THE HOUTHIS  •  TRUMP PARDONS BILLIE HOLIDAY";

const SOURCES =
  "SOURCES: BBC, REUTERS, AP, THE GUARDIAN, EURONEWS, NPR, CBC, US ARMY, BLS — ALL EVENTS REPORTED ON 5 DECEMBER 2026";

// ---------------------------------------------------------------- layout
function drawCard(s: Story, x: number, y: number, w: number, h: number, headScale: number, bodyScale: number): void {
  fillRect(x, y, w, h, LIGHT);
  rect(x, y, w, h, INK);
  fillRect(x, y, w, 4, s.accent);
  icon(s.icon, x + 10, y + 12, s.accent);
  drawText(s.kicker, x + 46, y + 16, 2, s.accent);
  const hy = y + 36;
  const lines = wrap(s.headline, w - 20, headScale).slice(0, 2);
  for (let i = 0; i < lines.length; i++) {
    drawText(lines[i], x + 10, hy + i * (7 * headScale + 3), headScale, INK);
  }
  const by = hy + lines.length * (7 * headScale + 3) + 4;
  // Only as many body lines as fit above the source line: never overlap.
  const maxBody = Math.max(1, Math.floor((y + h - 24 - by) / (7 * bodyScale + 3)));
  drawPara(s.body, x + 10, by, w - 20, bodyScale, INK, maxBody);
  drawText("SOURCE: " + s.source, x + 10, y + h - 18, 1, GREY);
}

function draw(): void {
  fillRect(0, 0, W, H, PAPER);

  // Masthead
  hline(22, 22, 980, INK);
  hline(22, 26, 980, INK);
  drawTextCentered("THE WORLD IN ONE DAY", 512, 32, 7, INK);
  drawTextCentered("SATURDAY, 5 DECEMBER 2026", 512, 88, 4, RED);
  hline(22, 120, 980, INK);
  hline(22, 124, 980, INK);
  drawTextCentered("12 STORIES FROM 8 REGIONS — EVERY EVENT REPORTED ON 5 DECEMBER 2026", 512, 130, 2, GREY);

  // Lead story
  const lx = 22;
  const ly = 156;
  const lw = 618;
  const lh = 244;
  fillRect(lx, ly, lw, lh, LIGHT);
  rect(lx, ly, lw, lh, INK);
  drawLeadScene(lx + 8, ly + 8, lw - 16, 106);
  drawText(LEAD.kicker, lx + 12, ly + 124, 2, RED);
  const leadHead = wrap(LEAD.headline, lw - 24, 4);
  for (let i = 0; i < leadHead.length; i++) {
    drawText(leadHead[i], lx + 12, ly + 148 + i * 31, 4, INK);
  }
  drawPara(LEAD.body, lx + 12, ly + 148 + leadHead.length * 31 + 1, lw - 24, 2, INK, 3);
  drawText("SOURCE: " + LEAD.source, lx + 12, ly + lh - 14, 1, GREY);

  // Side stories
  const sx = 652;
  const sw = 350;
  const sh = 116;
  for (let i = 0; i < SIDE.length; i++) {
    drawCard(SIDE[i], sx, ly + i * (sh + 12), sw, sh, 2, 2);
  }

  // Middle grid: 3 columns x 2 rows
  const gx = 22;
  const gy = 410;
  const gw = 318;
  const gh = 170;
  const gap = 13;
  for (let i = 0; i < GRID.length; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    drawCard(GRID[i], gx + col * (gw + gap), gy + row * (gh + 12), gw, gh, 3, 2);
  }

  // Lower row
  const by = 772;
  const bh = 132;
  for (let i = 0; i < LOWER.length; i++) {
    drawCard(LOWER[i], gx + i * (gw + gap), by, gw, bh, 2, 2);
  }

  // Bottom band, laid out from the wrapped line counts so nothing overlaps.
  let bandY = 912;
  hline(22, bandY, 980, INK);
  bandY += 8;
  bandY = drawPara(MARKETS, 22, bandY, 980, 2, INK, 2);
  bandY += 4;
  bandY = drawPara(INBRIEF, 22, bandY, 980, 2, INK, 2);
  bandY += 6;
  drawText(SOURCES, 22, bandY, 1, GREY);
}

// ---------------------------------------------------------------- PNG
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 0);
  crc.copy(out, 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- main
function main(): void {
  draw();
  const png = encodePNG();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "entry.png"), png);
}

main();
