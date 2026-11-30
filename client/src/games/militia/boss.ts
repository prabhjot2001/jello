import type { BossEvent } from "@/types";
import type { DemonDef, MoveId } from "./demons";

/** small seeded random so every client spawns the exact same pattern from one event */
function rng(seed: number) {
  let a = (seed | 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  color: string;
  life: number;
  slow: number;
}

export interface Tele {
  kind: "line" | "ring" | "dot";
  x: number;
  y: number;
  x2: number;
  y2: number;
  r: number;
  from: number;
  until: number;
  color: string;
}

export interface Beam {
  x: number;
  y: number;
  a0: number;
  a1: number;
  from: number;
  until: number;
  color: string;
  /** current angle (updated every frame) */
  a: number;
}

export interface FxEnv {
  /** world point is inside a solid */
  solid: (x: number, y: number) => boolean;
  me: { x: number; y: number; alive: boolean };
  mapW: number;
  mapH: number;
  hurt: (dmg: number, slowSec: number) => void;
}

interface Job {
  at: number;
  fn: () => void;
}

/** runs on every client: spawns the demon's attacks from events and checks whether they hit me */
export class BossFx {
  shots: Shot[] = [];
  teles: Tele[] = [];
  beams: Beam[] = [];
  private jobs: Job[] = [];
  time = 0;
  private beamTick = 0;

  clear() {
    this.shots = [];
    this.teles = [];
    this.beams = [];
    this.jobs = [];
  }

  private later(delay: number, fn: () => void) {
    this.jobs.push({ at: this.time + delay, fn });
  }

  private shot(x: number, y: number, a: number, speed: number, r: number, dmg: number, color: string, life = 4, slow = 0) {
    this.shots.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, dmg, color, life, slow });
  }

  run(ev: BossEvent, d: DemonDef, mapW: number, mapH: number) {
    const hot = ev.hot === 1;
    const R = rng(ev.seed);
    const t0 = this.time;
    const tele = (kind: Tele["kind"], x: number, y: number, x2: number, y2: number, r: number, dur: number, color = d.accent) =>
      this.teles.push({ kind, x, y, x2, y2, r, from: t0, until: t0 + dur, color });
    const move = ev.move as MoveId;
    if (move === "aimed") {
      tele("line", ev.x, ev.y, ev.x + Math.cos(ev.a) * 900, ev.y + Math.sin(ev.a) * 900, 0, 0.5);
      this.later(0.5, () => {
        const n = hot ? 5 : 3;
        for (let i = 0; i < n; i++) this.shot(ev.x, ev.y, ev.a + (i - (n - 1) / 2) * 0.13, 600, 9, 12, d.shot);
      });
    } else if (move === "fan") {
      tele("ring", ev.x, ev.y, 0, 0, 70, 0.55);
      this.later(0.55, () => {
        const n = hot ? 11 : 7;
        for (let i = 0; i < n; i++) this.shot(ev.x, ev.y, ev.a + (i / (n - 1) - 0.5) * 1.3, 430, 9, 10, d.shot);
      });
    } else if (move === "ring") {
      tele("ring", ev.x, ev.y, 0, 0, 90, 0.6);
      const waves = hot ? 2 : 1;
      for (let w = 0; w < waves; w++)
        this.later(0.6 + w * 0.55, () => {
          const n = hot ? 22 : 16;
          const ph = R() * Math.PI;
          for (let i = 0; i < n; i++) this.shot(ev.x, ev.y, ph + (i / n) * Math.PI * 2, 290, 10, 11, d.shot, 5);
        });
    } else if (move === "rain") {
      const n = hot ? 20 : 13;
      for (let i = 0; i < n; i++) {
        const x = 80 + R() * (mapW - 160);
        const delay = 0.25 + i * (hot ? 0.09 : 0.13);
        this.later(delay - 0.25, () => this.teles.push({ kind: "dot", x, y: 0, x2: 0, y2: 0, r: 0, from: this.time, until: this.time + 0.7, color: d.accent }));
        this.later(delay + 0.45, () => this.shot(x, -30, Math.PI / 2, 900, 13, 16, d.shot, 3));
      }
    } else if (move === "dash") {
      tele("line", ev.x, ev.y, ev.tx, ev.ty, 0, 0.6, "#ff4d6d");
    } else if (move === "blink") {
      tele("ring", ev.x, ev.y, 0, 0, 50, 0.35);
      tele("ring", ev.tx, ev.ty, 0, 0, 50, 0.35);
    } else if (move === "laser") {
      tele("line", ev.x, ev.y, ev.x + Math.cos(ev.a) * 1700, ev.y + Math.sin(ev.a) * 1700, 0, 0.9);
      const dir = R() < 0.5 ? -1 : 1;
      this.later(0.9, () =>
        this.beams.push({ x: ev.x, y: ev.y, a0: ev.a - 0.75 * dir, a1: ev.a + 0.75 * dir, from: this.time, until: this.time + (hot ? 1.2 : 1.6), color: d.accent, a: ev.a }),
      );
    } else if (move === "web") {
      tele("ring", ev.x, ev.y, 0, 0, 60, 0.5);
      this.later(0.5, () => {
        const n = hot ? 5 : 3;
        for (let i = 0; i < n; i++) this.shot(ev.x, ev.y, ev.a + (i - (n - 1) / 2) * 0.22, 390, 14, 6, d.accent, 4, 2.4);
      });
    }
    void mapH;
  }

  update(dt: number, env: FxEnv) {
    this.time += dt;
    // timeline
    if (this.jobs.length) {
      const due = this.jobs.filter((j) => j.at <= this.time);
      if (due.length) {
        this.jobs = this.jobs.filter((j) => j.at > this.time);
        due.forEach((j) => j.fn());
      }
    }
    this.teles = this.teles.filter((t) => t.until > this.time);
    // shots
    const keep: Shot[] = [];
    for (const s of this.shots) {
      s.life -= dt;
      if (s.life <= 0) continue;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < -60 || s.y < -80 || s.x > env.mapW + 60 || s.y > env.mapH + 60 || env.solid(s.x, s.y)) continue;
      if (env.me.alive && Math.abs(s.x - env.me.x) < s.r + 13 && Math.abs(s.y - env.me.y) < s.r + 20) {
        env.hurt(s.dmg, s.slow);
        continue;
      }
      keep.push(s);
    }
    this.shots = keep;
    // beams
    this.beamTick -= dt;
    const alive: Beam[] = [];
    for (const b of this.beams) {
      if (this.time >= b.until) continue;
      const k = (this.time - b.from) / (b.until - b.from);
      b.a = b.a0 + (b.a1 - b.a0) * k;
      if (env.me.alive && this.beamTick <= 0) {
        // distance from me to the ray
        const dx = env.me.x - b.x;
        const dy = env.me.y - b.y;
        const along = dx * Math.cos(b.a) + dy * Math.sin(b.a);
        const side = Math.abs(-dx * Math.sin(b.a) + dy * Math.cos(b.a));
        if (along > 0 && side < 22) {
          env.hurt(9, 0);
          this.beamTick = 0.25;
        }
      }
      alive.push(b);
    }
    this.beams = alive;
  }
}

/* ------------------------------------------------------------------ */
/* Brain: runs only on the host's client (movement + choosing attacks)  */
/* ------------------------------------------------------------------ */

export interface BossTarget {
  x: number;
  y: number;
}

export class BossBrain {
  x: number;
  y: number;
  face = 1;
  dash = false;
  private cd = 2.5;
  private busy = 0;
  private dashT = 0;
  private dvx = 0;
  private dvy = 0;
  private blink: { at: number; x: number; y: number } | null = null;
  private last: MoveId | null = null;
  private evId = 1;
  private t = 0;

  private d: DemonDef;
  private dashAt = -1;

  constructor(d: DemonDef, x: number, y: number) {
    this.d = d;
    this.x = x;
    this.y = y;
  }

  step(dt: number, targets: BossTarget[], hpRatio: number, emit: (ev: BossEvent) => void, mapW: number, mapH: number) {
    this.t += dt;
    const hot = hpRatio < 0.5;
    const tgt = targets.reduce<BossTarget | null>((best, p) => (!best || Math.hypot(p.x - this.x, p.y - this.y) < Math.hypot(best.x - this.x, best.y - this.y) ? p : best), null);
    this.busy = Math.max(0, this.busy - dt);
    this.cd -= dt;

    if (this.blink && this.t >= this.blink.at) {
      this.x = this.blink.x;
      this.y = this.blink.y;
      this.blink = null;
    }
    if (this.dashAt >= 0 && this.t >= this.dashAt) {
      this.dashAt = -1;
      this.dash = true;
      this.dashT = 0.62;
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.x += this.dvx * dt;
      this.y += this.dvy * dt;
      if (this.dashT <= 0) this.dash = false;
    } else {
      // hover: keep a comfortable distance from the nearest player, bobbing
      if (tgt && !this.blink && this.busy < 0.4) {
        const dx = tgt.x - this.x;
        const dy = tgt.y - 90 - this.y;
        const dist = Math.hypot(dx, dy) || 1;
        const sp = this.d.speed * (hot ? 1.35 : 1);
        const want = dist > 330 ? 1 : dist < 190 ? -0.6 : 0;
        this.x += (dx / dist) * sp * want * dt + Math.cos(this.t * 0.9) * 30 * dt;
        this.y += (dy / dist) * sp * want * dt + Math.sin(this.t * 1.7) * 40 * dt;
      }
    }
    if (tgt) this.face = tgt.x >= this.x ? 1 : -1;
    this.x = Math.min(mapW - 70, Math.max(70, this.x));
    this.y = Math.min(mapH - 120, Math.max(70, this.y));

    if (this.cd <= 0 && this.busy <= 0 && tgt && this.dashT <= 0) {
      let move = this.d.moves[Math.floor(Math.random() * this.d.moves.length)];
      if (move === this.last) move = this.d.moves[Math.floor(Math.random() * this.d.moves.length)];
      this.last = move;
      const a = Math.atan2(tgt.y - this.y, tgt.x - this.x);
      const ev: BossEvent = { id: this.evId++, move, x: this.x, y: this.y, tx: tgt.x, ty: tgt.y, a, seed: Math.floor(Math.random() * 1e9), hot: hot ? 1 : 0 };
      let busy = 0.8;
      if (move === "dash") {
        busy = 1.5;
        const dist = Math.hypot(tgt.x - this.x, tgt.y - this.y) || 1;
        this.dvx = ((tgt.x - this.x) / dist) * 980;
        this.dvy = ((tgt.y - this.y) / dist) * 980;
        this.dashAt = this.t + 0.6;
      } else if (move === "blink") {
        busy = 0.7;
        const ang = Math.random() * Math.PI * 2;
        const rad = 200 + Math.random() * 120;
        ev.tx = Math.min(mapW - 80, Math.max(80, tgt.x + Math.cos(ang) * rad));
        ev.ty = Math.min(mapH - 130, Math.max(80, tgt.y - 40 + Math.sin(ang) * rad * 0.6));
        this.blink = { at: this.t + 0.35, x: ev.tx, y: ev.ty };
      } else if (move === "laser") busy = hot ? 2.3 : 2.7;
      else if (move === "rain") busy = hot ? 2.2 : 2.0;
      else if (move === "ring") busy = hot ? 1.8 : 1.0;
      else if (move === "fan" || move === "aimed" || move === "web") busy = 0.9;
      this.busy = busy;
      this.cd = busy + (hot ? 0.7 : 1.3) + Math.random() * 0.7;
      emit(ev);
    }
  }
}
