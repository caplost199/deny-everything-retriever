// Deny Everything: The Golden Retriever Sofa Cushion Contest
// One editorial cartoon, drawn programmatically pixel by pixel.
// No network, no dependencies: a tiny rasterizer + a hand-rolled PNG encoder.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const OUT = 1024; // gate: exactly 1024x1024
const SS = 2; // supersample, then box-downsample for clean cartoon edges
const W = OUT * SS;
const H = OUT * SS;
const buf = new Uint8ClampedArray(W * H * 3);

type RGB = [number, number, number];
const INK: RGB = [38, 30, 34];
const WALL: RGB = [250, 228, 196];
const WALL_D: RGB = [243, 211, 170];
const FLOOR: RGB = [176, 116, 72];
const FLOOR_D: RGB = [150, 94, 56];
const RUG: RGB = [196, 74, 62];
const RUG_D: RGB = [168, 54, 48];
const SOFA: RGB = [24, 128, 122];
const SOFA_D: RGB = [16, 96, 94];
const SOFA_L: RGB = [52, 158, 148];
const CUSHION: RGB = [244, 178, 66];
const CUSHION_D: RGB = [222, 148, 42];
const GOLD: RGB = [232, 164, 62];
const GOLD_D: RGB = [198, 124, 38];
const GOLD_L: RGB = [248, 196, 102];
const CREAM: RGB = [255, 240, 210];
const FLUFF: RGB = [255, 252, 246];
const FLUFF_SH: RGB = [214, 206, 198];
const PINK: RGB = [240, 130, 140];
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [24, 20, 24];

function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    buf[i * 3] = c[0]; buf[i * 3 + 1] = c[1]; buf[i * 3 + 2] = c[2];
  }
}
// Generic shape: test(x,y) in 1024-space, rasterized only inside its bbox.
function shape(x0: number, y0: number, x1: number, y1: number,
               test: (x: number, y: number) => boolean, c: RGB): void {
  const ix0 = Math.max(0, Math.floor(x0 * SS)), ix1 = Math.min(W - 1, Math.ceil(x1 * SS));
  const iy0 = Math.max(0, Math.floor(y0 * SS)), iy1 = Math.min(H - 1, Math.ceil(y1 * SS));
  for (let py = iy0; py <= iy1; py++) {
    const y = (py + 0.5) / SS;
    let idx = (py * W + ix0) * 3;
    for (let px = ix0; px <= ix1; px++, idx += 3) {
      if (test((px + 0.5) / SS, y)) { buf[idx] = c[0]; buf[idx + 1] = c[1]; buf[idx + 2] = c[2]; }
    }
  }
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, rot = 0): void {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const ext = Math.max(rx, ry) + 2;
  shape(cx - ext, cy - ext, cx + ext, cy + ext, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
    return u * u + v * v <= 1;
  }, c);
}
function ellipseO(cx: number, cy: number, rx: number, ry: number, c: RGB, ow = 6, rot = 0): void {
  ellipse(cx, cy, rx + ow, ry + ow, INK, rot);
  ellipse(cx, cy, rx, ry, c, rot);
}
function circle(cx: number, cy: number, r: number, c: RGB): void { ellipse(cx, cy, r, r, c); }
function rrect(x: number, y: number, w: number, h: number, r: number, c: RGB): void {
  shape(x, y, x + w, y + h, (px, py) => {
    const qx = Math.max(x + r - px, 0, px - (x + w - r));
    const qy = Math.max(y + r - py, 0, py - (y + h - r));
    return qx * qx + qy * qy <= r * r;
  }, c);
}
function rrectO(x: number, y: number, w: number, h: number, r: number, c: RGB, ow = 6): void {
  rrect(x - ow, y - ow, w + 2 * ow, h + 2 * ow, r + ow, INK);
  rrect(x, y, w, h, r, c);
}
function poly(pts: number[][], c: RGB): void {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  shape(x0, y0, x1, y1, (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }, c);
}
function polyO(pts: number[][], c: RGB, ow = 6): void {
  // fat outline: stroke every edge, then fill
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    capsule(a[0], a[1], b[0], b[1], ow * 2, INK);
  }
  poly(pts, c);
}
function capsule(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB): void {
  const r = w / 2, dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
  shape(Math.min(x1, x2) - r - 1, Math.min(y1, y2) - r - 1,
        Math.max(x1, x2) + r + 1, Math.max(y1, y2) + r + 1, (x, y) => {
    let t = ((x - x1) * dx + (y - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const ex = x1 + t * dx - x, ey = y1 + t * dy - y;
    return ex * ex + ey * ey <= r * r;
  }, c);
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number, c: RGB): void {
  const steps = Math.max(8, Math.floor(Math.abs(a1 - a0) * r / 6));
  let px = cx + r * Math.cos(a0), py = cy + r * Math.sin(a0);
  for (let i = 1; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    capsule(px, py, x, y, w, c);
    px = x; py = y;
  }
}
// deterministic rng so both grader runs are byte-identical
let seed = 20261215;
function rnd(): number {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// one puff of cushion stuffing: overlapping white lobes, soft grey rim
function fluff(cx: number, cy: number, s: number): void {
  const lobes: number[][] = [[0, 0, 1], [-0.75, 0.25, 0.68], [0.75, 0.22, 0.72],
    [-0.4, -0.45, 0.62], [0.42, -0.48, 0.66], [0, 0.42, 0.7]];
  for (const L of lobes) circle(cx + L[0] * s, cy + L[1] * s + s * 0.14, L[2] * s, FLUFF_SH);
  for (const L of lobes) circle(cx + L[0] * s, cy + L[1] * s, L[2] * s * 0.94, FLUFF);
  arc(cx - s * 0.3, cy + s * 0.1, s * 0.42, Math.PI * 0.15, Math.PI * 0.75, Math.max(2.5, s * 0.09), FLUFF_SH);
}

function drawRoom(): void {
  fillAll(WALL);
  // warm wall band + floor
  rrect(0, 0, 1024, 120, 0, WALL_D);
  rrect(0, 812, 1024, 212, 0, FLOOR);
  capsule(0, 812, 1024, 812, 8, INK);
  for (let i = 0; i < 6; i++) capsule(0, 848 + i * 34, 1024, 848 + i * 34, 3, FLOOR_D);
  for (let i = 0; i < 7; i++) capsule(90 + i * 150, 812, 40 + i * 150, 1024, 3, FLOOR_D);
  // rug the fluff drift will spill onto
  ellipseO(512, 928, 430, 78, RUG, 6);
  ellipse(512, 928, 372, 56, RUG_D);
  ellipse(512, 928, 300, 40, RUG);
  // crooked picture frame: even the wall art has given up
  polyO([[96, 96], [300, 72], [318, 238], [112, 262]], [122, 82, 52], 5);
  poly([[122, 118], [282, 98], [296, 222], [136, 240]], [168, 214, 226]);
  circle(240, 140, 26, CUSHION); // little sun in the painting
  poly([[136, 240], [200, 168], [252, 214], [296, 222], [296, 222], [136, 240]], [92, 156, 96]);
  capsule(198, 84, 206, 52, 5, INK); // hanging wire, frame slipped
  // baseboard
  capsule(0, 798, 1024, 798, 5, WALL_D);
}

function drawSofa(): void {
  // ground shadow
  ellipse(512, 880, 452, 52, [120, 74, 44]);
  // backrest
  rrectO(118, 356, 788, 330, 64, SOFA, 7);
  rrect(146, 382, 732, 120, 48, SOFA_L);
  // back cushion seams (left + right intact, middle is the crime scene)
  capsule(374, 386, 374, 640, 6, SOFA_D);
  capsule(650, 386, 650, 640, 6, SOFA_D);
  for (const bx of [246, 778]) for (const by of [452, 548]) circle(bx, by, 10, SOFA_D);
  // seat base
  rrectO(96, 624, 832, 196, 44, SOFA_D, 7);
  // intact seat cushions left and right
  rrectO(150, 596, 222, 104, 34, SOFA_L, 6);
  rrectO(652, 596, 222, 104, 34, SOFA_L, 6);
  capsule(172, 626, 350, 626, 5, SOFA_D);
  capsule(674, 626, 852, 626, 5, SOFA_D);
  // THE exploded middle cushion: torn shell, zigzag burst seam, stuffing core
  polyO([[378, 700], [386, 612], [420, 652], [452, 596], [488, 646], [520, 592],
         [552, 644], [588, 598], [616, 650], [644, 614], [648, 700]], CUSHION_D, 6);
  poly([[396, 694], [402, 632], [428, 664], [456, 620], [488, 662], [518, 616],
        [550, 660], [584, 622], [610, 664], [630, 636], [632, 694]], [146, 88, 40]);
  // peeled fabric flaps hanging off the burst seam
  polyO([[392, 640], [330, 700], [398, 716]], CUSHION, 5);
  polyO([[632, 640], [696, 702], [626, 718]], CUSHION, 5);
  polyO([[452, 606], [420, 540], [492, 576]], CUSHION, 5);
  polyO([[576, 606], [612, 538], [536, 574]], CUSHION, 5);
  // arms, big and proud
  rrectO(66, 500, 138, 300, 58, SOFA, 7);
  rrectO(820, 500, 138, 300, 58, SOFA, 7);
  ellipse(135, 548, 52, 34, SOFA_L);
  ellipse(889, 548, 52, 34, SOFA_L);
  // stubby legs
  rrectO(150, 812, 34, 58, 8, [92, 58, 38], 5);
  rrectO(840, 812, 34, 58, 8, [92, 58, 38], 5);
}

// ---- the denial itself -------------------------------------------------
function drawBurstAndBackFluff(): void {
  // radiating burst lines behind the dog: something definitely happened
  const cx = 512, cy = 620;
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * (0.98 + i * 0.085); // fan over the top
    const r0 = 196 + (i % 3) * 26, r1 = r0 + 52 + (i % 4) * 16;
    capsule(cx + r0 * Math.cos(a), cy + r0 * Math.sin(a) * 0.82,
            cx + r1 * Math.cos(a), cy + r1 * Math.sin(a) * 0.82, 9, CUSHION_D);
  }
  // the great pile he is planted in
  fluff(392, 668, 62); fluff(632, 668, 62); fluff(512, 700, 70);
  fluff(330, 624, 44); fluff(694, 624, 44); fluff(448, 640, 48); fluff(580, 640, 48);
  // flying stuffing, everywhere
  const flying: number[][] = [
    [262, 470, 34], [330, 392, 26], [700, 396, 28], [764, 478, 36],
    [206, 566, 30], [822, 574, 30], [402, 300, 22], [636, 292, 20],
    [150, 430, 24], [878, 420, 24], [296, 286, 18], [742, 300, 17],
    [238, 660, 26], [792, 662, 26], [512, 232, 16],
  ];
  for (const f of flying) fluff(f[0], f[1], f[2]);
  // torn fabric scraps still airborne
  polyO([[286, 520], [336, 496], [322, 548]], CUSHION, 5);
  polyO([[730, 528], [682, 500], [700, 556]], SOFA_L, 5);
  polyO([[368, 452], [404, 428], [398, 474]], CUSHION, 5);
  polyO([[656, 448], [622, 424], [630, 472]], CUSHION, 5);
}

function drawDog(): void {
  // feathery tail plume sweeping out to the right along the seat, mid-wag
  polyO([[612, 700], [716, 636], [756, 668], [700, 706], [762, 712],
         [690, 752], [736, 772], [624, 776]], GOLD_D, 6);
  poly([[636, 712], [706, 668], [722, 686], [668, 720], [716, 724],
        [656, 750], [700, 760], [640, 758]], GOLD_L);
  arc(700, 610, 44, Math.PI * 1.15, Math.PI * 1.65, 7, GOLD_D); // wag motion
  arc(724, 596, 58, Math.PI * 1.18, Math.PI * 1.6, 7, GOLD_D);
  // haunches + proud upright body
  ellipseO(512, 612, 152, 158, GOLD, 7);
  ellipse(512, 648, 96, 116, CREAM); // chest/belly
  // chest ruff zigzag
  poly([[452, 520], [478, 566], [500, 524], [524, 568], [546, 524], [572, 562],
        [560, 500], [464, 500]], CREAM);
  // hind paws splayed either side, planted in the fluff
  ellipseO(366, 748, 66, 38, GOLD, 6, -0.35);
  ellipseO(658, 748, 66, 38, GOLD, 6, 0.35);
  for (const s of [-1, 1]) {
    capsule(512 + s * 150, 730, 512 + s * 168, 756, 5, GOLD_D);
    capsule(512 + s * 128, 742, 512 + s * 142, 766, 5, GOLD_D);
  }
  // front legs: ramrod straight, parade-ground posture
  for (const lx of [458, 566]) {
    capsule(lx, 596, lx, 762, 66, INK);
    capsule(lx, 596, lx, 762, 52, GOLD);
    capsule(lx - 12, 620, lx - 12, 730, 12, GOLD_L);
    ellipseO(lx, 776, 44, 28, GOLD_L, 6); // paw
    capsule(lx - 16, 762, lx - 16, 788, 5, GOLD_D);
    capsule(lx + 14, 762, lx + 14, 788, 5, GOLD_D);
  }
  // red collar + tag, the picture of a respectable dog
  arc(512, 438, 98, Math.PI * 0.24, Math.PI * 0.76, 30, INK);
  arc(512, 438, 98, Math.PI * 0.24, Math.PI * 0.76, 19, RUG);
  ellipseO(512, 542, 21, 21, CUSHION, 5);
  circle(512, 542, 7, CUSHION_D);
  // floppy ears first, then the tilted innocent head
  ellipseO(396, 372, 50, 104, GOLD_D, 7, 0.38);
  ellipseO(628, 360, 50, 104, GOLD_D, 7, -0.42);
  ellipse(404, 386, 26, 74, GOLD, 0.38);
  ellipse(620, 374, 26, 74, GOLD, -0.42);
  ellipseO(512, 348, 132, 116, GOLD, 7, -0.1);
  ellipse(512, 300, 96, 62, GOLD_L, -0.1); // forehead light
  // cheeks + blush
  ellipse(424, 404, 30, 18, PINK, -0.2);
  ellipse(602, 394, 30, 18, PINK, 0.2);
  // muzzle
  ellipseO(512, 406, 76, 54, CREAM, 6);
  ellipse(512, 376, 36, 25, BLACK); // nose
  ellipse(500, 367, 12, 7, WHITE, -0.4);
  capsule(512, 398, 512, 416, 6, INK);
  // the smug little denial smile, slid to one side
  arc(524, 414, 34, Math.PI * 0.08, Math.PI * 0.62, 8, INK);
  arc(478, 420, 20, Math.PI * 0.35, Math.PI * 0.85, 7, INK);
  // eyes: half-lidded, pupils slid sideways at the viewer — "who, me?"
  for (const ex of [458, 566]) {
    const ey = ex < 512 ? 326 : 318;
    ellipseO(ex, ey, 27, 31, WHITE, 6);
    circle(ex - 10, ey + 6, 13, BLACK); // pupil, looking off at you
    circle(ex - 14, ey + 1, 4.5, WHITE);
    capsule(ex - 28, ey - 22, ex + 28, ey - 28, 11, GOLD); // heavy calm lid
    capsule(ex - 28, ey - 18, ex + 28, ey - 24, 6, INK);
  }
  // eyebrows raised in theatrical innocence
  arc(458, 282, 34, Math.PI * 1.12, Math.PI * 1.78, 9, GOLD_D);
  arc(566, 274, 34, Math.PI * 1.2, Math.PI * 1.86, 9, GOLD_D);
  // evidence, worn as accessories: fluff on head, ear and nose
  fluff(512, 238, 27);
  fluff(392, 452, 20);
  fluff(552, 362, 15);
  fluff(636, 448, 17);
}

function drawFrontFluff(): void {
  // the burst cushion's torn front shell, zigzag seam facing the viewer,
  // slumped across the seat front under the dog: the body of the crime
  polyO([[300, 818], [306, 748], [348, 786], [388, 738], [430, 782], [472, 736],
         [512, 780], [552, 736], [594, 782], [636, 738], [676, 786], [718, 748],
         [724, 818]], CUSHION, 6);
  poly([[322, 806], [328, 764], [352, 792], [390, 756], [430, 794], [472, 754],
        [512, 792], [552, 754], [594, 794], [634, 756], [672, 792], [696, 766],
        [700, 806]], CUSHION_D);
  for (const sx of [360, 430, 512, 594, 664]) circle(sx, 800, 6, [146, 88, 40]);
  // two cushion springs sprung loose, boinging either side of him
  for (const s of [-1, 1]) {
    let px = 512 + s * 196, py = 742;
    for (let i = 1; i <= 6; i++) {
      const x = 512 + s * (196 + (i % 2 === 0 ? 0 : 26));
      const y = 742 - i * 17;
      capsule(px, py, x, y, 7, [90, 96, 110]);
      px = x; py = y;
    }
    circle(px, py - 6, 10, [90, 96, 110]);
  }
  // drift spilling off the sofa onto the rug, burying the base
  fluff(512, 806, 58); fluff(388, 822, 48); fluff(640, 822, 48);
  fluff(272, 800, 40); fluff(756, 800, 40);
  fluff(180, 846, 34); fluff(848, 846, 34); fluff(452, 862, 38); fluff(580, 864, 36);
  fluff(322, 884, 30); fluff(706, 886, 30); fluff(512, 916, 34);
  fluff(140, 742, 26); fluff(888, 742, 26); // on the arms too
  fluff(128, 636, 22); fluff(900, 636, 22);
  // small puffs scattered by seeded rng over floor + sofa
  for (let i = 0; i < 26; i++) {
    const x = 70 + rnd() * 884;
    const y = 838 + rnd() * 140;
    fluff(x, y, 9 + rnd() * 13);
  }
  for (let i = 0; i < 16; i++) {
    const x = 120 + rnd() * 784;
    const y = 420 + rnd() * 300;
    if (Math.abs(x - 512) < 190 && y > 440) continue; // keep the dog clear
    fluff(x, y, 8 + rnd() * 11);
  }
  // a trail of fluff paw-prints leading away, then back. he sat back down.
  const prints: number[][] = [[430, 952], [486, 972], [548, 954], [604, 974]];
  for (const p of prints) {
    ellipse(p[0], p[1], 17, 12, FLUFF);
    circle(p[0] - 18, p[1] - 13, 7, FLUFF);
    circle(p[0] - 6, p[1] - 17, 7, FLUFF);
    circle(p[0] + 7, p[1] - 17, 7, FLUFF);
    circle(p[0] + 18, p[1] - 12, 7, FLUFF);
  }
}

// 5x7 bitmap letters for the speech bubble (only the glyphs we need)
const FONT: Record<string, string[]> = {
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};
function drawText(text: string, cx: number, cy: number, s: number, c: RGB): void {
  const w = text.length * 6 * s - s;
  let x = cx - w / 2;
  for (const ch of text) {
    const glyph = FONT[ch] || FONT[" "];
    for (let row = 0; row < 7; row++)
      for (let col = 0; col < 5; col++)
        if (glyph[row][col] === "1")
          rrect(x + col * s, cy - 3.5 * s + row * s, s + 0.6, s + 0.6, s * 0.32, c);
    x += 6 * s;
  }
}
function drawSpeechBubble(): void {
  // tail first so the bubble body covers its base
  polyO([[668, 268], [598, 344], [716, 300]], WHITE, 6);
  ellipseO(752, 196, 202, 92, WHITE, 7);
  ellipse(752, 196, 188, 79, WHITE);
  drawText("WHAT", 752, 162, 6.8, INK);
  drawText("CUSHION?", 752, 224, 6.8, INK);
}

function encodePNG(): Buffer {
  // downsample SSxSS -> OUTxOUT, filter-0 rows, zlib deflate
  const raw = Buffer.alloc(OUT * (1 + OUT * 3));
  for (let y = 0; y < OUT; y++) {
    let o = y * (1 + OUT * 3);
    raw[o++] = 0;
    for (let x = 0; x < OUT; x++, o += 3) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * W + x * SS + dx) * 3;
        r += buf[i]; g += buf[i + 1]; b += buf[i + 2];
      }
      const n = SS * SS;
      raw[o] = Math.round(r / n); raw[o + 1] = Math.round(g / n); raw[o + 2] = Math.round(b / n);
    }
  }
  const crcTable = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c;
  }
  function chunk(type: string, data: Buffer): Buffer {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    const tail = Buffer.alloc(4); tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, body, tail]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(OUT, 0); ihdr.writeUInt32BE(OUT, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolor
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

drawRoom();
drawSofa();
drawBurstAndBackFluff();
drawDog();
drawFrontFluff();
drawSpeechBubble();
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", encodePNG());
