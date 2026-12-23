import {
  LEVELS,
  type Beam,
  type Bouncer,
  type Level,
  type Platform,
  type Rect,
  type Saw,
} from "@/game/levels";
import * as sfx from "@/game/audio";

export const VIEW_W = 960;
export const VIEW_H = 540;
const PW = 32;
const PH = 44;
const SAVE_KEY = "txx-mirror-bridge-v1";
const RAINBOW_TIME = 15;
const STEP = 1 / 60;

const PHYS = {
  maxRun: 268,
  accel: 2400,
  airAccel: 1500,
  friction: 2200,
  gravityUp: 1680,
  gravityDown: 3600,
  gravityApex: 780,
  apexBand: 90,
  jumpV: -628,
  maxFall: 920,
  coyote: 0.12,
  buffer: 0.13,
};

export type Mode = "title" | "play" | "pause" | "over" | "ending";
export type GoalPhase = "seek" | "deposit" | "mirror";
export type ActionName = "left" | "right" | "jump" | "down";

export type Hud = {
  mode: Mode;
  level: number;
  levelName: string;
  blurb: string;
  hearts: number;
  maxHearts: number;
  charge: number;
  rescued: number;
  rainbow: number;
  hint: string;
  muted: boolean;
  unlocked: number;
  best: number[];
  goalPhase: GoalPhase;
  names: string[];
  blurbs: string[];
};

export type GameApi = {
  setAction: (name: ActionName, down: boolean) => void;
  start: (level: number) => void;
  pause: () => void;
  resume: () => void;
  retry: () => void;
  title: () => void;
  toggleMute: () => void;
  destroy: () => void;
};

type Save = { v: 1; unlocked: number; best: number[]; mute: boolean };
type Bit = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type LivePlat = Platform & { ox: number; oy: number; cstate: "idle" | "shake" | "fall" | "gone"; ctimer: number; cvy: number };
type LiveSaw = Saw & { vx: number; alive: boolean };
type LiveBounce = Bouncer & { vx: number; alive: boolean };
type Trans = { phase: "in" | "out"; t: number; to: number | "end" } | null;

declare global {
  interface Window {
    __controlsTest?: {
      getYaw: () => number;
      getSpeed: () => number;
      getX: () => number;
      getY: () => number;
      setKeys?: (codes: string[]) => void;
      setSteer?: (v: number) => void;
    };
  }
}

const initialBest = [0, 0, 0];

export function initialHud(): Hud {
  return {
    mode: "title",
    level: 0,
    levelName: LEVELS[0]!.name,
    blurb: LEVELS[0]!.blurb,
    hearts: 3,
    maxHearts: 3,
    charge: 0,
    rescued: 0,
    rainbow: 0,
    hint: "",
    muted: false,
    unlocked: 1,
    best: [...initialBest],
    goalPhase: "seek",
    names: LEVELS.map((l) => l.name),
    blurbs: LEVELS.map((l) => l.blurb),
  };
}

function loadSave(): Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { v: 1, unlocked: 1, best: [...initialBest], mute: false };
    const p = JSON.parse(raw) as Partial<Save>;
    const best = [0, 0, 0];
    if (Array.isArray(p.best)) {
      for (let i = 0; i < 3; i++) best[i] = Number(p.best[i]) || 0;
    }
    return {
      v: 1,
      unlocked: Math.min(3, Math.max(1, Number(p.unlocked) || 1)),
      best,
      mute: Boolean(p.mute),
    };
  } catch {
    return { v: 1, unlocked: 1, best: [...initialBest], mute: false };
  }
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function circleHits(cx: number, cy: number, r: number, b: Rect) {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

export function createGame(canvas: HTMLCanvasElement, onHud: (h: Hud) => void): GameApi {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("无法创建画布");
  const ctx: CanvasRenderingContext2D = context;

  const save = loadSave();
  sfx.setMuted(save.mute);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const keys = new Set<string>();
  const touch = { left: false, right: false, jump: false, down: false };
  const imgs: Record<string, HTMLImageElement> = {};
  for (const name of ["sky", "far", "mid", "hero-idle", "hero-run", "hero-jump", "stars", "bottle", "mirror", "spike", "saw", "plat-cloud", "plat-rainbow", "checkpoint"]) {
    const img = new Image();
    img.src = `./game/${name}.png`;
    imgs[name] = img;
  }
  const off = document.createElement("canvas");
  off.width = 256;
  off.height = 256;
  const octx = off.getContext("2d")!;

  let mode: Mode = "title";
  let levelIndex = 0;
  let level: Level = LEVELS[0]!;
  let plats: LivePlat[] = [];
  let saws: LiveSaw[] = [];
  let bouncers: LiveBounce[] = [];
  let starsOn: boolean[] = [];
  let checksOn: boolean[] = [];
  let player = { x: 80, y: 200, vx: 0, vy: 0, face: 1, hearts: 3 };
  let spawn = { x: 80, y: 200 };
  let grounded = false;
  let groundId = -1;
  let groundKind: Platform["kind"] | "none" = "none";
  let coyote = 0;
  let buffer = 0;
  let wasJump = false;
  let dropId = -1;
  let dropTimer = 0;
  let invuln = 0;
  let rainbow = 0;
  let charge = 0;
  let rescued = 0;
  let squash = 0;
  let anim = 0;
  let cam = { x: 0, y: 0 };
  let time = 0;
  let intro = 0;
  let shake = 0;
  let hitstop = 0;
  let phase: GoalPhase = "seek";
  let dwell = 0;
  let depositT = 0;
  let locked = false;
  let mirrorA = 0;
  let transition: Trans = null;
  let bits: Bit[] = [];
  let wasGrounded = false;
  let firstStep = true;
  let acc = 0;
  let last = performance.now();
  let hudTick = 0;
  let raf = 0;
  let dead = false;
  let unlocked = save.unlocked;
  let best = [...save.best];
  let muted = save.mute;
  let titleT = 0;

  function persist() {
    const data: Save = { v: 1, unlocked, best, mute: muted };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* ignore quota */
    }
  }

  function hint() {
    if (mode !== "play") return "";
    const zx = level.zone.x + level.zone.w / 2;
    const near = Math.abs(player.x - zx) < 560;
    if (phase === "deposit") return "星星正落入玻璃瓶";
    if (phase === "mirror") return levelIndex < 2 ? "走进镜子，去下一关" : "走进镜子";
    if (near && rescued < 5) return `还差 ${5 - rescued} 颗星星，瓶子才装得满`;
    if (near && phase === "seek") return "站到瓶前，把五颗星星装进去";
    if (rainbow > 0) return "彩虹形态，机关伤不到你";
    return "";
  }

  function snapshot(): Hud {
    return {
      mode,
      level: levelIndex,
      levelName: level.name,
      blurb: level.blurb,
      hearts: player.hearts,
      maxHearts: 3,
      charge,
      rescued,
      rainbow,
      hint: hint(),
      muted,
      unlocked,
      best: [...best],
      goalPhase: phase,
      names: LEVELS.map((l) => l.name),
      blurbs: LEVELS.map((l) => l.blurb),
    };
  }

  function push(force = false) {
    hudTick += force ? 1 : 0;
    if (!force && hudTick < 6) return;
    hudTick = 0;
    onHud(snapshot());
  }

  function burst(x: number, y: number, color: string, n: number, speed: number) {
    if (reduce) return;
    for (let i = 0; i < n && bits.length < 110; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random());
      bits.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 30,
        life: 0.35 + Math.random() * 0.35,
        max: 0.7,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  function loadLevel(index: number) {
    levelIndex = index;
    level = LEVELS[index]!;
    plats = level.platforms.map((p) => ({
      ...p,
      ox: p.x,
      oy: p.y,
      cstate: "idle" as const,
      ctimer: 0,
      cvy: 0,
    }));
    saws = level.saws.map((s) => ({ ...s, vx: s.speed, alive: true }));
    bouncers = level.bouncers.map((b) => ({ ...b, vx: b.speed >= 0 ? Math.abs(b.speed) : -Math.abs(b.speed), alive: true }));
    starsOn = level.stars.map(() => true);
    checksOn = level.checkpoints.map(() => false);
    spawn = { ...level.spawn };
    player = { x: spawn.x, y: spawn.y, vx: 0, vy: 0, face: 1, hearts: 3 };
    grounded = false;
    groundId = -1;
    groundKind = "none";
    coyote = 0;
    buffer = 0;
    wasJump = false;
    dropId = -1;
    dropTimer = 0;
    invuln = 0;
    rainbow = 0;
    charge = 0;
    rescued = 0;
    squash = 0;
    phase = "seek";
    dwell = 0;
    depositT = 0;
    locked = false;
    mirrorA = 0;
    intro = 1.7;
    firstStep = true;
    wasGrounded = false;
    bits = [];
    cam.x = clamp(player.x - 180, 0, Math.max(0, level.w - VIEW_W));
    cam.y = clamp(player.y - VIEW_H * 0.55, 0, Math.max(0, level.h - VIEW_H));
    push(true);
  }

  function alivePlat(p: LivePlat) {
    return p.cstate !== "gone";
  }

  function hurt(fromPit = false) {
    if (mode !== "play" || transition) return;
    if (!fromPit && (rainbow > 0 || invuln > 0)) return;
    player.hearts -= 1;
    shake = Math.min(1, shake + 0.7);
    sfx.sfxHurt();
    hitstop = 0.06;
    if (fromPit) rainbow = 0;
    if (player.hearts <= 0) {
      mode = "over";
      player.vx = 0;
      player.vy = 0;
      sfx.sfxDie();
      push(true);
      return;
    }
    invuln = 1.15;
    player.x = spawn.x;
    player.y = spawn.y;
    player.vx = 0;
    player.vy = 0;
    burst(player.x, player.y, "#ff4fa3", 10, 140);
  }

  function beamState(b: Beam, t: number): "off" | "warn" | "on" {
    const u = (t + (b.phase ?? 0)) % b.period;
    if (u < b.period * b.duty) return "on";
    if (u > b.period - 0.28) return "warn";
    return "off";
  }

  function beginMirror() {
    if (transition) return;
    best[levelIndex] = Math.max(best[levelIndex] ?? 0, rescued);
    if (levelIndex < 2) unlocked = Math.max(unlocked, levelIndex + 2);
    persist();
    transition = { phase: "in", t: 0, to: levelIndex < 2 ? levelIndex + 1 : "end" };
    sfx.sfxMirror();
    burst(player.x + PW / 2, player.y + PH / 2, "#ffe27a", 18, 180);
    push(true);
  }

  function step(dt: number) {
    time += dt;
    if (invuln > 0) invuln -= dt;
    if (rainbow > 0) {
      rainbow -= dt;
      if (rainbow < 0) rainbow = 0;
    }
    if (intro > 0) intro -= dt;
    if (dropTimer > 0) dropTimer -= dt;
    else dropId = -1;
    squash *= Math.pow(0.04, dt);
    anim += dt;

    if (transition) {
      transition.t += dt;
      if (transition.phase === "in" && transition.t >= 0.55) {
        const to = transition.to;
        if (to === "end") {
          mode = "ending";
          transition = { phase: "out", t: 0, to: "end" };
          push(true);
        } else {
          loadLevel(to);
          transition = { phase: "out", t: 0, to };
        }
      } else if (transition.phase === "out" && transition.t >= 0.45) {
        transition = null;
      }
      if (transition?.phase === "in") return;
    }

    if (mode !== "play") return;

    for (const p of plats) {
      const prevX = p.x;
      const prevY = p.y;
      if (p.motion && p.cstate !== "gone" && p.cstate !== "fall") {
        const ang = (time / p.motion.period) * Math.PI * 2 + (p.motion.phase ?? 0);
        const offp = Math.sin(ang) * p.motion.amp;
        p.x = p.ox + (p.motion.axis === "x" ? offp : 0);
        p.y = p.oy + (p.motion.axis === "y" ? offp : 0);
      }
      if (p.kind === "crumble") {
        if (p.cstate === "idle" && groundId === p.id) {
          p.cstate = "shake";
          p.ctimer = 0;
        } else if (p.cstate === "shake") {
          p.ctimer += dt;
          if (p.ctimer > 0.48) {
            p.cstate = "fall";
            p.cvy = 0;
          }
        } else if (p.cstate === "fall") {
          p.cvy += 1600 * dt;
          p.y += p.cvy * dt;
          if (p.y > level.killY) {
            p.cstate = "gone";
            p.ctimer = 0;
          }
        } else if (p.cstate === "gone") {
          p.ctimer += dt;
          if (p.ctimer > 1.5) {
            p.cstate = "idle";
            p.x = p.ox;
            p.y = p.oy;
            p.cvy = 0;
          }
        }
      }
      if (groundId === p.id && alivePlat(p)) {
        player.x += p.x - prevX;
        player.y += p.y - prevY;
      }
    }

    for (const s of saws) {
      if (!s.alive) continue;
      s.x += s.vx * dt;
      if (s.x < s.minX) {
        s.x = s.minX;
        s.vx = Math.abs(s.speed);
      } else if (s.x > s.maxX) {
        s.x = s.maxX;
        s.vx = -Math.abs(s.speed);
      }
    }
    for (const b of bouncers) {
      if (!b.alive) continue;
      b.x += b.vx * dt;
      if (b.x < b.minX) {
        b.x = b.minX;
        b.vx = Math.abs(b.speed);
      } else if (b.x + b.w > b.maxX) {
        b.x = b.maxX - b.w;
        b.vx = -Math.abs(b.speed);
      }
    }

    const left = touch.left || keys.has("KeyA") || keys.has("ArrowLeft");
    const right = touch.right || keys.has("KeyD") || keys.has("ArrowRight");
    const jumpHeld = touch.jump || keys.has("Space") || keys.has("KeyW") || keys.has("ArrowUp") || keys.has("KeyK");
    const down = touch.down || keys.has("KeyS") || keys.has("ArrowDown");
    const jumpPressed = jumpHeld && !wasJump;
    const jumpReleased = !jumpHeld && wasJump;

    if (locked || transition?.phase === "in") {
      player.vx *= Math.exp(-10 * dt);
    } else {
      if (down && jumpPressed && groundKind === "oneway") {
        dropId = groundId;
        dropTimer = 0.22;
      } else {
        let dir = 0;
        if (left) dir -= 1;
        if (right) dir += 1;
        if (dir < 0) player.face = -1;
        if (dir > 0) player.face = 1;
        const accel = grounded ? PHYS.accel : PHYS.airAccel;
        if (dir !== 0) player.vx += dir * accel * dt;
        else if (grounded) {
          const f = PHYS.friction * dt;
          if (Math.abs(player.vx) <= f) player.vx = 0;
          else player.vx -= Math.sign(player.vx) * f;
        } else player.vx *= Math.exp(-0.7 * dt);
        player.vx = clamp(player.vx, -PHYS.maxRun, PHYS.maxRun);
        if (jumpPressed) buffer = PHYS.buffer;
        if (buffer > 0 && (grounded || coyote > 0)) {
          player.vy = PHYS.jumpV;
          grounded = false;
          groundId = -1;
          coyote = 0;
          buffer = 0;
          squash = -0.12;
          sfx.sfxJump();
        }
        if (jumpReleased && player.vy < 0) player.vy *= 0.48;
      }
    }
    if (buffer > 0) buffer -= dt;
    wasJump = jumpHeld;

    let g = PHYS.gravityDown;
    if (player.vy < 0) g = PHYS.gravityUp;
    if (Math.abs(player.vy) < PHYS.apexBand) g = PHYS.gravityApex;
    player.vy += g * dt;
    if (player.vy > PHYS.maxFall) player.vy = PHYS.maxFall;

    player.x += player.vx * dt;
    for (const s of plats) {
      if (!alivePlat(s) || s.kind === "oneway") continue;
      if (player.y + PH <= s.y + 3) continue;
      if (player.y >= s.y + s.h - 2) continue;
      if (player.x + PW <= s.x || player.x >= s.x + s.w) continue;
      if (player.y + PH > s.y && player.y < s.y + s.h) {
        if (player.vx > 0) player.x = s.x - PW;
        else if (player.vx < 0) player.x = s.x + s.w;
        else {
          const penL = player.x + PW - s.x;
          const penR = s.x + s.w - player.x;
          player.x += penL < penR ? -penL : penR;
        }
        player.vx = 0;
      }
    }

    const prevBottom = player.y + PH;
    player.y += player.vy * dt;
    let land: LivePlat | null = null;
    for (const s of plats) {
      if (!alivePlat(s)) continue;
      const oneway = s.kind === "oneway";
      if (oneway && (player.vy < 0 || dropId === s.id)) continue;
      if (player.x + PW <= s.x + 1 || player.x >= s.x + s.w - 1) continue;
      const bottom = player.y + PH;
      if (bottom <= s.y || player.y >= s.y + s.h) continue;
      if (player.vy >= 0 && prevBottom <= s.y + 4) {
        if (!land || s.y < land.y) land = s;
      }
    }
    grounded = false;
    groundId = -1;
    groundKind = "none";
    if (land) {
      player.y = land.y - PH;
      player.vy = 0;
      grounded = true;
      groundId = land.id;
      groundKind = land.kind;
      coyote = PHYS.coyote;
    } else {
      coyote -= dt;
      if (player.vy < 0) {
        for (const s of plats) {
          if (!alivePlat(s) || s.kind === "oneway") continue;
          if (player.x + PW <= s.x || player.x >= s.x + s.w) continue;
          const prevTop = player.y - player.vy * dt;
          if (player.y < s.y + s.h && prevTop >= s.y + s.h - 3 && player.y + PH > s.y) {
            player.y = s.y + s.h;
            player.vy = 0;
            break;
          }
        }
      }
    }

    if (grounded && !wasGrounded && !firstStep) {
      squash = 0.16;
      burst(player.x + PW / 2, player.y + PH, "#ffffff", 4, 60);
    }
    wasGrounded = grounded;
    firstStep = false;

    if (player.y > level.killY) hurt(true);

    const body: Rect = { x: player.x, y: player.y, w: PW, h: PH };
    const hurtBox: Rect = { x: player.x + 3, y: player.y + 2, w: PW - 6, h: PH - 4 };

    if (rainbow <= 0) {
      for (const sp of level.spikes) {
        if (overlaps(hurtBox, sp)) hurt();
      }
      for (const b of level.beams) {
        if (beamState(b, time) === "on" && overlaps(hurtBox, b)) hurt();
      }
    }
    for (const s of saws) {
      if (!s.alive) continue;
      if (!circleHits(s.x, s.y, s.r, hurtBox)) continue;
      if (rainbow > 0) {
        s.alive = false;
        burst(s.x, s.y, "#ffe27a", 12, 160);
        shake = Math.min(1, shake + 0.25);
      } else hurt();
    }
    for (const b of bouncers) {
      if (!b.alive) continue;
      const box = { x: b.x, y: b.y + Math.sin(time * 8) * 3, w: b.w, h: b.h };
      if (!overlaps(hurtBox, box)) continue;
      if (rainbow > 0) {
        b.alive = false;
        burst(b.x, b.y, "#ff4fa3", 12, 160);
      } else hurt();
    }

    level.stars.forEach((s, i) => {
      if (!starsOn[i]) return;
      const y = s.y + Math.sin(time * 3 + i) * 5;
      const box = { x: s.x - 28, y: y - 28, w: 56, h: 56 };
      if (!overlaps(body, box)) return;
      starsOn[i] = false;
      rescued += 1;
      charge += 1;
      burst(s.x, y, "#ffe27a", 10, 120);
      hitstop = 0.045;
      if (charge >= 5) {
        charge = 0;
        rainbow = RAINBOW_TIME;
        sfx.sfxRainbow();
        burst(player.x + PW / 2, player.y, "#ff4fa3", 20, 200);
        shake = Math.min(1, shake + 0.4);
      } else sfx.sfxStar();
    });

    level.checkpoints.forEach((c, i) => {
      if (checksOn[i]) return;
      if (Math.abs(player.x + PW / 2 - c.x) < 36 && player.y + PH > c.y - 110 && player.y < c.y) {
        checksOn[i] = true;
        spawn = { x: c.x - PW / 2, y: c.y - PH };
        sfx.sfxCheck();
        burst(c.x, c.y - 40, "#3ec6ff", 8, 90);
      }
    });

    if (phase === "seek" && rescued >= 5 && grounded && overlaps(body, level.zone) && !transition) {
      dwell += dt;
      if (dwell > 0.32) {
        phase = "deposit";
        depositT = 0;
        locked = true;
        player.vx = 0;
        sfx.sfxBottle();
      }
    } else if (phase === "seek") dwell = 0;

    if (phase === "deposit") {
      depositT += dt;
      if (Math.floor(depositT / 0.28) !== Math.floor((depositT - dt) / 0.28)) {
        burst(player.x + PW / 2, player.y, "#ffe27a", 6, 80);
      }
      if (depositT >= 1.65) {
        phase = "mirror";
        locked = false;
      }
    }
    if (phase === "mirror") mirrorA = Math.min(1, mirrorA + dt * 1.8);
    else mirrorA = 0;

    if (phase === "mirror" && !transition) {
      const cx = player.x + PW / 2;
      const cy = player.y + PH / 2;
      const m = level.mirror;
      if (cx > m.x + 16 && cx < m.x + m.w - 8 && cy > m.y + 10 && cy < m.y + m.h - 8) beginMirror();
    }

    if (rainbow > 0 && Math.random() < 0.7) {
      bits.push({
        x: player.x + PW / 2,
        y: player.y + PH * 0.4,
        vx: -player.face * 40,
        vy: (Math.random() - 0.4) * 30,
        life: 0.35,
        max: 0.35,
        color: ["#ff4fa3", "#ffe27a", "#3ec6ff", "#7b6cff"][Math.floor(Math.random() * 4)]!,
        size: 3,
      });
    }

    const look = player.face * 78;
    const tx = clamp(player.x + PW / 2 + look - VIEW_W / 2, 0, Math.max(0, level.w - VIEW_W));
    const ty = clamp(player.y + PH / 2 - VIEW_H * 0.62, 0, Math.max(0, level.h - VIEW_H));
    cam.x += (tx - cam.x) * (1 - Math.exp(-4.2 * dt));
    cam.y += (ty - cam.y) * (1 - Math.exp(-2.4 * dt));
  }

  function roundRect(x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawCloudDeck(x: number, y: number, w: number) {
    const tile = 52;
    const h = 34;
    const n = Math.max(1, Math.ceil(w / tile));
    const tw = w / n;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    for (let i = 0; i < n; i++) {
      const tx = x + i * tw;
      ctx.fillStyle = i % 2 === 0 ? "#f4f8ff" : "#dce9fb";
      ctx.fillRect(tx, y, tw + 0.6, h);
      const cx = tx + tw / 2;
      const cy = y + h / 2 + 1;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - 7, cy + 1, 5, 0, Math.PI * 2);
      ctx.arc(cx, cy - 3, 6.5, 0, Math.PI * 2);
      ctx.arc(cx + 8, cy + 1, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#7f97b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx, y);
      ctx.lineTo(tx, y + h);
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#24324d";
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }

  function drawRainbowDeck(x: number, y: number, w: number, thin: boolean) {
    const h = thin ? 14 : 26;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, "#ff6b9a");
    g.addColorStop(0.25, "#ffd15c");
    g.addColorStop(0.5, "#7dffb2");
    g.addColorStop(0.75, "#5ecbff");
    g.addColorStop(1, "#c9b0ff");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#24324d";
    ctx.stroke();
  }

  function drawPlatform(p: LivePlat) {
    if (!alivePlat(p)) return;
    ctx.save();
    if (p.cstate === "shake") ctx.translate(Math.sin(p.ctimer * 46) * 2, 0);
    if (p.cstate === "fall") ctx.globalAlpha = 0.72;
    if (p.kind === "oneway") drawRainbowDeck(p.x, p.y, p.w, true);
    else if (p.kind === "rainbow") drawRainbowDeck(p.x, p.y, p.w, false);
    else drawCloudDeck(p.x, p.y, p.w);
    ctx.restore();
  }

  function drawBackdrop() {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, "#1a2466");
    g.addColorStop(0.42, "#3a4ec4");
    g.addColorStop(0.72, "#f08ec0");
    g.addColorStop(1, "#ffc48a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.fillStyle = "#fff";
    for (let i = 0; i < 48; i++) {
      const sx = ((i * 181 - cam.x * 0.03) % VIEW_W + VIEW_W) % VIEW_W;
      const sy = (i * 67) % Math.floor(VIEW_H * 0.5);
      const s = i % 5 === 0 ? 3 : 2;
      ctx.globalAlpha = 0.35 + (i % 4) * 0.12;
      ctx.fillRect(sx, sy, s, s);
    }
    ctx.globalAlpha = 1;

    const base = VIEW_H * 0.78;
    ctx.fillStyle = "#4c3278";
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    ctx.lineTo(0, base);
    const span = 220;
    const start = -((cam.x * 0.12) % span);
    for (let x = start - span; x < VIEW_W + span; x += span) {
      ctx.lineTo(x + 20, base);
      ctx.lineTo(x + 36, base - 70);
      ctx.lineTo(x + 48, base - 46);
      ctx.lineTo(x + 70, base - 110);
      ctx.lineTo(x + 92, base - 40);
      ctx.lineTo(x + 120, base - 78);
      ctx.lineTo(x + 148, base);
    }
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#6a4a96";
    ctx.fillRect(0, base + 18, VIEW_W, VIEW_H);
  }

  const STAR_COLORS = ["#ff4d8d", "#ffe14a", "#3ec6ff", "#b388ff", "#ff8a3d"];

  function drawPointStar(x: number, y: number, outer: number, color: string) {
    const inner = outer * 0.42;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + i * (Math.PI / 5);
      const rad = i % 2 === 0 ? outer : inner;
      const px = x + Math.cos(ang) * rad;
      const py = y + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#24324d";
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  function drawSheet(img: HTMLImageElement, frame: number, x: number, y: number, w: number, h: number, flip: boolean) {
    const fw = img.width / 2;
    const fh = img.height / 2;
    const sx = (frame % 2) * fw;
    const sy = Math.floor(frame / 2) * fh;
    ctx.save();
    if (flip) {
      ctx.translate(Math.round(x + w), Math.round(y));
      ctx.scale(-1, 1);
      ctx.drawImage(img, sx, sy, fw, fh, 0, 0, w, h);
    } else ctx.drawImage(img, sx, sy, fw, fh, Math.round(x), Math.round(y), w, h);
    ctx.restore();
  }

  function paintPlayer(frameImg: HTMLImageElement, frame: number) {
    const dw = 86;
    const dh = 96;
    const sy = 1 - squash;
    const sx = 1 + squash * 0.7;
    const dx = player.x + PW / 2 - (dw * sx) / 2;
    const dy = player.y + PH - dh * sy + 10;
    if (rainbow <= 0 || !frameImg.complete) {
      if (frameImg.complete && frameImg.naturalWidth) drawSheet(frameImg, frame, dx, dy, dw * sx, dh * sy, player.face < 0);
      else {
        ctx.fillStyle = "#fff";
        roundRect(player.x, player.y, PW, PH, 10);
        ctx.fill();
      }
      return;
    }
    octx.clearRect(0, 0, dw, dh);
    octx.save();
    if (player.face < 0) {
      octx.translate(dw, 0);
      octx.scale(-1, 1);
    }
    const fw = frameImg.width / 2;
    const fh = frameImg.height / 2;
    octx.drawImage(frameImg, (frame % 2) * fw, Math.floor(frame / 2) * fh, fw, fh, 0, 0, dw, dh);
    octx.restore();
    octx.globalCompositeOperation = "source-atop";
    const ang = time * 2.2;
    const grd = octx.createLinearGradient(dw / 2 + Math.cos(ang) * dw, dh / 2, dw / 2 + Math.cos(ang + 1.6) * dw, dh);
    grd.addColorStop(0, "#ff4d6d");
    grd.addColorStop(0.2, "#ffb703");
    grd.addColorStop(0.4, "#ffe66d");
    grd.addColorStop(0.6, "#48cae4");
    grd.addColorStop(0.8, "#7b6cff");
    grd.addColorStop(1, "#ff4d9a");
    octx.globalAlpha = 0.8;
    octx.fillStyle = grd;
    octx.fillRect(0, 0, dw, dh);
    octx.globalAlpha = 1;
    octx.globalCompositeOperation = "source-over";
    ctx.save();
    if (!reduce) {
      ctx.globalAlpha = 0.45;
      ctx.filter = "blur(8px)";
      ctx.drawImage(off, 0, 0, dw, dh, dx - 4, dy - 4, dw * sx + 8, dh * sy + 8);
      ctx.filter = "none";
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(off, 0, 0, dw, dh, dx, dy, dw * sx, dh * sy);
    ctx.restore();
  }

  function render(dt: number) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || 1;
    const ch = canvas.clientHeight || 1;
    const bw = Math.max(1, Math.floor(cw * dpr));
    const bh = Math.max(1, Math.floor(ch * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const fit = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
    const ox = (canvas.width - VIEW_W * fit) / 2;
    const oy = (canvas.height - VIEW_H * fit) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#8fd4ff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(fit, 0, 0, fit, ox, oy);

    const shx = reduce ? 0 : (Math.random() * 2 - 1) * shake * 8;
    const shy = reduce ? 0 : (Math.random() * 2 - 1) * shake * 5;
    shake = Math.max(0, shake - dt * 1.6);
    if (mode === "title") {
      cam.x = (titleT * 28) % 800;
      cam.y = 0;
    }

    ctx.save();
    ctx.translate(shx, shy);
    drawBackdrop();

    ctx.save();
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    if (mode !== "title") {
      for (const p of plats) drawPlatform(p);

      level.checkpoints.forEach((c, i) => {
        const img = imgs.checkpoint;
        ctx.save();
        ctx.globalAlpha = checksOn[i] ? 1 : 0.62;
        if (img?.complete && img.naturalWidth) {
          const dh = 136;
          const dw = dh * (img.width / img.height);
          ctx.drawImage(img, c.x - dw / 2, c.y - dh + 6, dw, dh);
        } else {
          ctx.fillStyle = "#ff4fa3";
          ctx.fillRect(c.x - 2, c.y - 64, 4, 64);
        }
        ctx.restore();
      });

      const spikeImg = imgs.spike;
      for (const sp of level.spikes) {
        if (spikeImg?.complete && spikeImg.naturalWidth) {
          const dw = sp.w * 1.45;
          const dh = dw * (spikeImg.height / spikeImg.width);
          ctx.drawImage(spikeImg, sp.x + sp.w / 2 - dw / 2, sp.y + sp.h - dh, dw, dh);
        } else {
          ctx.fillStyle = "#9be7ff";
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y + sp.h);
          ctx.lineTo(sp.x + sp.w / 2, sp.y);
          ctx.lineTo(sp.x + sp.w, sp.y + sp.h);
          ctx.fill();
        }
      }

      for (const b of level.beams) {
        const st = beamState(b, time);
        ctx.save();
        ctx.globalAlpha = st === "on" ? 0.9 : st === "warn" ? 0.45 : 0.16;
        ctx.fillStyle = st === "warn" ? "#ff4fa3" : st === "on" ? "#7cf4ff" : "#d7f7ff";
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = "#1a2744";
        ctx.lineWidth = 3;
        ctx.strokeRect(b.x + 1.5, b.y + 1.5, Math.max(0, b.w - 3), Math.max(0, b.h - 3));
        ctx.restore();
      }

      level.stars.forEach((s, i) => {
        if (!starsOn[i]) return;
        const y = s.y + Math.sin(time * 3 + i) * 5;
        drawPointStar(s.x, y, 22, STAR_COLORS[i % STAR_COLORS.length]!);
      });

      const sawImg = imgs.saw;
      for (const s of saws) {
        if (!s.alive) continue;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(time * 6 * Math.sign(s.vx || 1));
        if (sawImg?.complete && sawImg.naturalWidth) ctx.drawImage(sawImg, -s.r * 2.8, -s.r * 2.8, s.r * 5.6, s.r * 5.6);
        else {
          ctx.fillStyle = "#ffe27a";
          ctx.beginPath();
          ctx.arc(0, 0, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      for (const b of bouncers) {
        if (!b.alive) continue;
        const hop = Math.abs(Math.sin(time * 8)) * 8;
        ctx.save();
        ctx.translate(b.x + b.w / 2, b.y + b.h / 2 - hop);
        ctx.rotate(time * 4);
        if (sawImg?.complete && sawImg.naturalWidth) ctx.drawImage(sawImg, -40, -40, 80, 80);
        ctx.restore();
      }

      const bottle = imgs.bottle;
      if (bottle?.complete && bottle.naturalWidth) {
        ctx.drawImage(bottle, level.bottle.x, level.bottle.y, level.bottle.w, level.bottle.h);
      } else {
        ctx.strokeStyle = "#ffffff";
        ctx.strokeRect(level.bottle.x, level.bottle.y, level.bottle.w, level.bottle.h);
      }
      const filled = phase === "seek" ? 0 : phase === "deposit" ? Math.min(5, Math.floor((depositT / 1.65) * 5) + 1) : 5;
      if (filled) {
        for (let i = 0; i < filled; i++) {
          const ang = -Math.PI / 2 + i * 0.7;
          const px = level.bottle.x + level.bottle.w / 2 + Math.cos(ang) * 16;
          const py = level.bottle.y + level.bottle.h * 0.62 + (i % 3) * 10;
          drawPointStar(px, py, 12, STAR_COLORS[i % STAR_COLORS.length]!);
        }
      }

      if (mirrorA > 0.01) {
        const m = level.mirror;
        ctx.save();
        ctx.globalAlpha = mirrorA;
        const cx = m.x + m.w / 2;
        const cy = m.y + m.h / 2;
        const pulse = 1 + Math.sin(time * 3) * 0.015;
        ctx.translate(cx, cy);
        ctx.scale(pulse, pulse);
        ctx.beginPath();
        ctx.ellipse(0, 0, m.w / 2, m.h / 2, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#d9f4ff";
        ctx.fill();
        ctx.lineWidth = 12;
        ctx.strokeStyle = "#24324d";
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-m.w * 0.12, -m.h * 0.16, m.w * 0.16, m.h * 0.1, -0.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.fill();
        ctx.restore();
      }

      for (const bit of bits) {
        ctx.globalAlpha = Math.max(0, bit.life / bit.max);
        ctx.fillStyle = bit.color;
        ctx.beginPath();
        ctx.arc(bit.x, bit.y, bit.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      if (!(invuln > 0 && Math.floor(time * 14) % 2 === 0 && rainbow <= 0)) {
        let sheet = imgs["hero-idle"]!;
        let frame = Math.floor(anim / 0.18) % 4;
        if (!grounded && imgs["hero-jump"]?.complete) {
          sheet = imgs["hero-jump"];
          frame = player.vy < -160 ? 1 : player.vy < 60 ? 2 : 3;
        } else if (Math.abs(player.vx) > 24 && imgs["hero-run"]?.complete) {
          sheet = imgs["hero-run"];
          frame = Math.floor(anim / 0.09) % 4;
        }
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = "#1a2744";
        ctx.beginPath();
        ctx.ellipse(player.x + PW / 2, player.y + PH + 2, 16 + (grounded ? 0 : 4), 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        paintPlayer(sheet, frame);
      }

      if (intro > 0) {
        const a = intro > 0.4 ? 1 : intro / 0.4;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.textAlign = "center";
        ctx.font = '700 54px "ZCOOL KuaiLe", "WenQuanYi Zen Hei", sans-serif';
        ctx.lineWidth = 8;
        ctx.strokeStyle = "rgba(20,32,58,0.45)";
        ctx.fillStyle = "#fff";
        const tx = cam.x + VIEW_W / 2;
        const ty = cam.y + 120;
        ctx.strokeText(level.name, tx, ty);
        ctx.fillText(level.name, tx, ty);
        ctx.font = '700 22px "Noto Sans SC", "WenQuanYi Zen Hei", sans-serif';
        ctx.strokeText(level.blurb, tx, ty + 36);
        ctx.fillText(level.blurb, tx, ty + 36);
        ctx.restore();
      }

      const msg = hint();
      if (msg && Math.abs(player.x + PW / 2 - (level.zone.x + level.zone.w / 2)) < 620) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.font = '700 20px "Noto Sans SC", "WenQuanYi Zen Hei", sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = "rgba(20,32,58,0.55)";
        ctx.fillStyle = "#fff";
        const tx = level.bottle.x + level.bottle.w / 2;
        const ty = level.bottle.y - 16;
        ctx.strokeText(msg, tx, ty);
        ctx.fillText(msg, tx, ty);
        ctx.restore();
      }
    } else {
      const idle = imgs["hero-idle"];
      if (idle?.complete && idle.naturalWidth) {
        const frame = Math.floor(titleT / 0.22) % 4;
        const dw = 220;
        const dh = 240;
        drawSheet(idle, frame, cam.x + VIEW_W * 0.62, cam.y + VIEW_H * 0.42, dw, dh, false);
      }
    }

    ctx.restore();
    ctx.restore();

    if (transition) {
      const p = transition.phase === "in" ? clamp(transition.t / 0.55, 0, 1) : 1 - clamp(transition.t / 0.45, 0, 1);
      ctx.save();
      ctx.fillStyle = "#fff7fb";
      ctx.globalAlpha = p;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }
  }

  function frame(now: number) {
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    titleT += dt;
    sfx.tickMusic();
    if (hitstop > 0) hitstop -= dt;
    else if (mode === "play") {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 5) {
        step(STEP);
        acc -= STEP;
        n++;
      }
      if (n === 5) acc = 0;
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]!;
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 280 * dt;
      if (b.life <= 0) bits.splice(i, 1);
    }
    render(dt);
    hudTick++;
    if (hudTick >= 6) push(true);
    raf = requestAnimationFrame(frame);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    sfx.unlockAudio();
    if (e.code === "Escape" || e.code === "KeyP") {
      if (mode === "play") {
        mode = "pause";
        push(true);
      } else if (mode === "pause") {
        mode = "play";
        push(true);
      }
    }
    if (e.code === "KeyM") toggleMute();
    if (e.code === "KeyR" && mode === "over") retry();
  }
  function onKeyUp(e: KeyboardEvent) {
    keys.delete(e.code);
  }
  function onBlur() {
    keys.clear();
  }
  function onVis() {
    if (document.hidden) keys.clear();
    sfx.resumeAudio();
  }
  function onPointer() {
    sfx.unlockAudio();
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("pointerdown", onPointer);

  window.__controlsTest = {
    getX: () => player.x,
    getY: () => player.y,
    getSpeed: () => player.vx,
    getYaw: () => player.face,
    setKeys: (codes: string[]) => {
      keys.clear();
      for (const c of codes) keys.add(c);
    },
  };

  push(true);
  raf = requestAnimationFrame(frame);

  function toggleMute() {
    muted = !muted;
    sfx.setMuted(muted);
    persist();
    push(true);
  }
  function retry() {
    mode = "play";
    transition = null;
    loadLevel(levelIndex);
  }

  return {
    setAction: (name, down) => {
      touch[name] = down;
      if (down) sfx.unlockAudio();
    },
    start: (index) => {
      sfx.unlockAudio();
      if (index >= unlocked) return;
      mode = "play";
      transition = null;
      loadLevel(index);
    },
    pause: () => {
      if (mode === "play") {
        mode = "pause";
        push(true);
      }
    },
    resume: () => {
      if (mode === "pause") {
        mode = "play";
        push(true);
      }
    },
    retry,
    title: () => {
      mode = "title";
      transition = null;
      keys.clear();
      push(true);
    },
    toggleMute,
    destroy: () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointerdown", onPointer);
      if (window.__controlsTest?.getX === (() => player.x)) {
        /* identity compare won't work; always clear if this instance set it */
      }
      window.__controlsTest = undefined;
    },
  };
}
