export type PlatKind = "cloud" | "rainbow" | "oneway" | "crumble";

export type Motion = {
  axis: "x" | "y";
  amp: number;
  period: number;
  phase?: number;
};

export type Platform = {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatKind;
  motion?: Motion;
};

export type Spike = { x: number; y: number; w: number; h: number };
export type Saw = { x: number; y: number; r: number; minX: number; maxX: number; speed: number };
export type Bouncer = { x: number; y: number; w: number; h: number; minX: number; maxX: number; speed: number };
export type Beam = { x: number; y: number; w: number; h: number; period: number; duty: number; phase?: number };
export type StarPickup = { x: number; y: number };
export type Checkpoint = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

export type Level = {
  name: string;
  blurb: string;
  w: number;
  h: number;
  killY: number;
  spawn: { x: number; y: number };
  platforms: Platform[];
  spikes: Spike[];
  saws: Saw[];
  bouncers: Bouncer[];
  beams: Beam[];
  stars: StarPickup[];
  checkpoints: Checkpoint[];
  bottle: Rect;
  mirror: Rect;
  zone: Rect;
};

const PH = 44;

function L(partial: Level): Level {
  return partial;
}

export const LEVELS: Level[] = [
  L({
    name: "云桥初醒",
    blurb: "慢慢跳过去就好",
    w: 4900,
    h: 760,
    killY: 780,
    spawn: { x: 64, y: 448 - PH },
    platforms: [
      { id: 1, x: 0, y: 448, w: 680, h: 180, kind: "cloud" },
      { id: 2, x: 752, y: 448, w: 520, h: 160, kind: "rainbow" },
      { id: 3, x: 1344, y: 408, w: 460, h: 180, kind: "cloud" },
      { id: 10, x: 1440, y: 320, w: 220, h: 16, kind: "oneway" },
      { id: 4, x: 1876, y: 368, w: 500, h: 150, kind: "rainbow" },
      { id: 5, x: 2448, y: 408, w: 480, h: 160, kind: "cloud" },
      { id: 7, x: 3000, y: 448, w: 520, h: 160, kind: "cloud" },
      { id: 8, x: 3592, y: 408, w: 480, h: 150, kind: "rainbow" },
      { id: 9, x: 4144, y: 448, w: 756, h: 180, kind: "cloud" },
    ],
    spikes: [],
    saws: [{ x: 3360, y: 392, r: 26, minX: 3280, maxX: 3480, speed: 58 }],
    bouncers: [],
    beams: [],
    stars: [
      { x: 220, y: 418 },
      { x: 900, y: 418 },
      { x: 1500, y: 378 },
      { x: 1540, y: 286 },
      { x: 2060, y: 338 },
      { x: 2620, y: 378 },
      { x: 3200, y: 418 },
      { x: 3780, y: 378 },
    ],
    checkpoints: [
      { x: 2600, y: 408 },
      { x: 3760, y: 408 },
    ],
    bottle: { x: 4380, y: 248, w: 140, h: 200 },
    zone: { x: 4300, y: 386, w: 240, h: 62 },
    mirror: { x: 4620, y: 108, w: 200, h: 340 },
  }),
  L({
    name: "虹廊回响",
    blurb: "会动的桥，和定时亮起的光柱",
    w: 5480,
    h: 780,
    killY: 820,
    spawn: { x: 56, y: 460 - PH },
    platforms: [
      { id: 1, x: 0, y: 460, w: 400, h: 160, kind: "cloud" },
      { id: 2, x: 470, y: 460, w: 160, h: 44, kind: "rainbow", motion: { axis: "x", amp: 86, period: 2.6 } },
      { id: 3, x: 800, y: 400, w: 280, h: 160, kind: "cloud" },
      { id: 4, x: 1180, y: 400, w: 420, h: 150, kind: "rainbow" },
      { id: 5, x: 1700, y: 330, w: 260, h: 150, kind: "cloud" },
      { id: 6, x: 2080, y: 420, w: 460, h: 140, kind: "rainbow" },
      { id: 7, x: 2660, y: 360, w: 150, h: 40, kind: "cloud", motion: { axis: "y", amp: 64, period: 2.3 } },
      { id: 8, x: 2920, y: 300, w: 280, h: 150, kind: "cloud" },
      { id: 9, x: 3320, y: 420, w: 380, h: 140, kind: "rainbow" },
      { id: 10, x: 3820, y: 350, w: 260, h: 150, kind: "cloud" },
      { id: 11, x: 4180, y: 460, w: 1200, h: 160, kind: "cloud" },
    ],
    spikes: [],
    saws: [{ x: 2460, y: 364, r: 26, minX: 2360, maxX: 2520, speed: 64 }],
    bouncers: [],
    beams: [
      { x: 3040, y: 128, w: 28, h: 172, period: 1.85, duty: 0.4 },
      { x: 3500, y: 218, w: 28, h: 202, period: 2.35, duty: 0.38, phase: 0.7 },
    ],
    stars: [
      { x: 150, y: 430 },
      { x: 900, y: 370 },
      { x: 1240, y: 370 },
      { x: 1800, y: 300 },
      { x: 2300, y: 390 },
      { x: 3020, y: 270 },
      { x: 3480, y: 390 },
      { x: 3920, y: 320 },
    ],
    checkpoints: [
      { x: 1720, y: 330 },
      { x: 2960, y: 300 },
      { x: 3860, y: 350 },
    ],
    bottle: { x: 4760, y: 260, w: 140, h: 200 },
    zone: { x: 4680, y: 398, w: 240, h: 62 },
    mirror: { x: 5040, y: 120, w: 200, h: 340 },
  }),
  L({
    name: "星塔镜门",
    blurb: "爬上星塔，走进最后一面镜子",
    w: 6100,
    h: 980,
    killY: 1100,
    spawn: { x: 60, y: 620 - PH },
    platforms: [
      { id: 1, x: 0, y: 620, w: 380, h: 180, kind: "cloud" },
      { id: 2, x: 470, y: 540, w: 230, h: 150, kind: "cloud" },
      { id: 3, x: 790, y: 460, w: 250, h: 140, kind: "rainbow" },
      { id: 4, x: 1130, y: 380, w: 240, h: 150, kind: "cloud" },
      { id: 5, x: 1460, y: 300, w: 320, h: 140, kind: "rainbow" },
      { id: 6, x: 1880, y: 300, w: 220, h: 140, kind: "cloud" },
      { id: 7, x: 2180, y: 300, w: 120, h: 40, kind: "crumble" },
      { id: 8, x: 2380, y: 300, w: 120, h: 40, kind: "crumble" },
      { id: 9, x: 2580, y: 380, w: 300, h: 150, kind: "cloud" },
      { id: 10, x: 3000, y: 460, w: 640, h: 140, kind: "rainbow" },
      { id: 11, x: 3740, y: 400, w: 150, h: 42, kind: "rainbow", motion: { axis: "x", amp: 70, period: 2.2 } },
      { id: 12, x: 4020, y: 340, w: 240, h: 150, kind: "cloud" },
      { id: 13, x: 4360, y: 460, w: 400, h: 140, kind: "rainbow" },
      { id: 14, x: 4840, y: 560, w: 1140, h: 180, kind: "cloud" },
    ],
    spikes: [],
    saws: [
      { x: 1660, y: 246, r: 26, minX: 1580, maxX: 1740, speed: 62 },
      { x: 3400, y: 404, r: 26, minX: 3260, maxX: 3560, speed: 72 },
    ],
    bouncers: [],
    beams: [
      { x: 4120, y: 148, w: 28, h: 192, period: 1.65, duty: 0.45 },
      { x: 4580, y: 238, w: 28, h: 222, period: 2.05, duty: 0.4, phase: 0.85 },
    ],
    stars: [
      { x: 160, y: 590 },
      { x: 560, y: 510 },
      { x: 820, y: 430 },
      { x: 1220, y: 350 },
      { x: 1500, y: 270 },
      { x: 1960, y: 270 },
      { x: 3080, y: 430 },
      { x: 4100, y: 310 },
    ],
    checkpoints: [
      { x: 1160, y: 380 },
      { x: 2620, y: 380 },
      { x: 4060, y: 340 },
    ],
    bottle: { x: 5260, y: 360, w: 140, h: 200 },
    zone: { x: 5180, y: 498, w: 250, h: 62 },
    mirror: { x: 5540, y: 220, w: 210, h: 340 },
  }),
];
