import type { Server } from "socket.io";
import type { ClientToServer, ServerToClient, RoomState } from "../../../shared/events.js";
import {
  BOMBER_H, BOMBER_W,
  type BomberBomb, type BomberFx, type BomberItem, type BomberItemKind, type BomberPlayerState, type BomberSettings, type BomberState,
} from "../../../shared/bomber.js";

type IO = Server<ClientToServer, ServerToClient>;

const COLORS = ["#FF8FB1", "#7FC8FF", "#FFD36B", "#9FE3C4"];
const CORNERS: [number, number][] = [[1, 1], [BOMBER_W - 2, BOMBER_H - 2], [BOMBER_W - 2, 1], [1, BOMBER_H - 2]];
const TICK_MS = 50;
const COUNTDOWN_MS = 3200;
const ROUNDOVER_MS = 3500;
const FUSE_MS = 2300;
const FLAME_MS = 450;
const SUDDEN_AFTER_MS = 80_000;
const SUDDEN_EVERY_MS = 450;
const WIN_OPTIONS = [1, 2, 3];
const MAX_BOMBS = 6;
const MAX_RANGE = 8;
const MAX_SPEED = 6.4;

const rnd = () => Math.floor(Math.random() * 100000);
const idx = (x: number, y: number) => y * BOMBER_W + x;

/** inner cells from the outside in, used for sudden death */
function spiral(): [number, number][] {
  const out: [number, number][] = [];
  let x0 = 1, y0 = 1, x1 = BOMBER_W - 2, y1 = BOMBER_H - 2;
  while (x0 <= x1 && y0 <= y1) {
    for (let x = x0; x <= x1; x++) out.push([x, y0]);
    for (let y = y0 + 1; y <= y1; y++) out.push([x1, y]);
    if (y1 > y0) for (let x = x1 - 1; x >= x0; x--) out.push([x, y1]);
    if (x1 > x0) for (let y = y1 - 1; y > y0; y--) out.push([x0, y]);
    x0++; y0++; x1--; y1--;
  }
  return out;
}
const SPIRAL = spiral();

interface Runtime {
  dx: number;
  dy: number;
  /** bomb ids the player may still walk through (they are standing on them) */
  pass: Set<number>;
  invulnUntil: number;
}

export class BomberGame {
  private phase: BomberState["phase"] = "lobby";
  private settings: BomberSettings = { wins: 2, theme: 0 };
  private players: BomberPlayerState[] = [];
  private rt = new Map<string, Runtime>();
  private grid: number[] = [];
  private bombs: BomberBomb[] = [];
  private flames: { x: number; y: number; until: number }[] = [];
  private items: BomberItem[] = [];
  private round = 0;
  private startAt = 0;
  private roundStartedAt = 0;
  private roundEndAt = 0;
  private roundWinner: string | null = null;
  private winnerId: string | null = null;
  private memeSeed = 0;
  private bombSeq = 1;
  private suddenIdx = 0;
  private nextSudden = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;

  constructor(private io: IO, private room: RoomState) {}

  start() {
    this.players = this.room.players.map((p, i) => ({
      id: p.id, name: p.name, color: COLORS[i % COLORS.length], ready: false,
      x: CORNERS[i % 4][0], y: CORNERS[i % 4][1], face: 1, alive: true,
      maxBombs: 1, range: 2, speed: 3.6, shield: false, wins: 0,
    }));
    this.players.forEach((p) => this.rt.set(p.id, { dx: 0, dy: 0, pass: new Set(), invulnUntil: 0 }));
    this.emitState();
  }

  destroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  publicState(): BomberState {
    return {
      phase: this.phase,
      settings: this.settings,
      players: this.players,
      grid: this.grid.length ? this.grid.join("") : "0".repeat(BOMBER_W * BOMBER_H),
      bombs: this.bombs,
      flames: this.flames.map(({ x, y }) => ({ x, y })),
      items: this.items,
      round: this.round,
      startAt: this.startAt,
      roundWinner: this.roundWinner,
      winnerId: this.winnerId,
      memeSeed: this.memeSeed,
      now: Date.now(),
    };
  }

  private emitState() {
    this.io.to(this.room.code).emit("bomber:state", this.publicState());
  }
  private fx(f: BomberFx) {
    this.io.to(this.room.code).emit("bomber:fx", f);
  }
  private player(id: string) {
    return this.players.find((p) => p.id === id);
  }

  setSettings(id: string, patch: Partial<BomberSettings>) {
    if (this.phase !== "lobby" || !this.player(id)) return;
    if (WIN_OPTIONS.includes(Number(patch.wins))) this.settings.wins = Number(patch.wins);
    if ([0, 1, 2].includes(Number(patch.theme))) this.settings.theme = Number(patch.theme);
    this.players.forEach((p) => (p.ready = false));
    this.emitState();
  }

  setColor(id: string, color: string) {
    const p = this.player(id);
    if (!p || this.phase !== "lobby" || typeof color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(color)) return;
    p.color = color;
    this.emitState();
  }

  setReady(id: string, ready: boolean) {
    const p = this.player(id);
    if (!p || this.phase !== "lobby") return;
    p.ready = ready;
    this.emitState();
    if (this.players.length >= 2 && this.players.every((x) => x.ready)) {
      this.players.forEach((x) => (x.wins = 0));
      this.round = 0;
      this.winnerId = null;
      this.beginRound();
    }
  }

  /* ---------------- round flow ---------------- */

  private beginRound() {
    this.round += 1;
    // grid: border + pillars are walls, blocks fill most of the rest, corners stay clear
    const safe = new Set<number>();
    this.players.forEach((_, i) => {
      const [cx, cy] = CORNERS[i % 4];
      const sx = cx === 1 ? 1 : -1;
      const sy = cy === 1 ? 1 : -1;
      [[0, 0], [sx, 0], [0, sy], [2 * sx, 0], [0, 2 * sy]].forEach(([ax, ay]) => safe.add(idx(cx + ax, cy + ay)));
    });
    this.grid = [];
    for (let y = 0; y < BOMBER_H; y++)
      for (let x = 0; x < BOMBER_W; x++) {
        const wall = x === 0 || y === 0 || x === BOMBER_W - 1 || y === BOMBER_H - 1 || (x % 2 === 0 && y % 2 === 0);
        this.grid.push(wall ? 1 : safe.has(idx(x, y)) ? 0 : Math.random() < 0.72 ? 2 : 0);
      }
    this.bombs = [];
    this.flames = [];
    this.items = [];
    this.roundWinner = null;
    this.suddenIdx = 0;
    this.players.forEach((p, i) => {
      p.x = CORNERS[i % 4][0];
      p.y = CORNERS[i % 4][1];
      p.alive = true;
      p.maxBombs = 1;
      p.range = 2;
      p.speed = 3.6;
      p.shield = false;
      const r = this.rt.get(p.id)!;
      r.dx = 0;
      r.dy = 0;
      r.pass.clear();
      r.invulnUntil = 0;
    });
    this.phase = "countdown";
    this.startAt = Date.now() + COUNTDOWN_MS;
    this.roundStartedAt = this.startAt;
    this.nextSudden = this.startAt + SUDDEN_AFTER_MS;
    this.last = Date.now();
    if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS);
    this.emitState();
  }

  again() {
    if (this.phase !== "over") return;
    this.phase = "lobby";
    this.players.forEach((p) => {
      p.ready = false;
      p.wins = 0;
    });
    this.winnerId = null;
    this.roundWinner = null;
    this.bombs = [];
    this.flames = [];
    this.items = [];
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.emitState();
  }

  /* ---------------- input ---------------- */

  input(id: string, dx: number, dy: number) {
    const r = this.rt.get(id);
    if (!r) return;
    const sx = Math.sign(Number.isFinite(dx) ? dx : 0);
    const sy = Math.sign(Number.isFinite(dy) ? dy : 0);
    r.dx = sx;
    r.dy = sx ? 0 : sy;
  }

  placeBomb(id: string) {
    const p = this.player(id);
    const r = this.rt.get(id);
    if (!p || !r || !p.alive || this.phase !== "play") return;
    if (this.bombs.filter((b) => b.owner === id).length >= p.maxBombs) return;
    const cx = Math.round(p.x);
    const cy = Math.round(p.y);
    if (this.bombs.some((b) => b.x === cx && b.y === cy) || this.grid[idx(cx, cy)] !== 0) return;
    const b: BomberBomb = { id: this.bombSeq++, x: cx, y: cy, owner: id, fuseAt: Date.now() + FUSE_MS };
    this.bombs.push(b);
    // everyone standing on this cell may walk off it
    this.players.forEach((q) => {
      if (Math.round(q.x) === cx && Math.round(q.y) === cy) this.rt.get(q.id)?.pass.add(b.id);
    });
    this.fx({ kind: "place", x: cx, y: cy });
  }

  /* ---------------- simulation ---------------- */

  private blocked(x: number, y: number, r: Runtime) {
    if (x < 0 || y < 0 || x >= BOMBER_W || y >= BOMBER_H) return true;
    if (this.grid[idx(x, y)] !== 0) return true;
    return this.bombs.some((b) => b.x === x && b.y === y && !r.pass.has(b.id));
  }

  private move(p: BomberPlayerState, r: Runtime, dt: number) {
    let step = p.speed * dt;
    const { dx, dy } = r;
    if (!dx && !dy) return;
    if (dx) {
      p.face = dx;
      const cy = Math.round(p.y);
      const off = cy - p.y;
      if (Math.abs(off) > 1e-4) {
        const m = Math.min(step, Math.abs(off));
        p.y += Math.sign(off) * m;
        step -= m;
        if (step <= 1e-6) return;
      } else p.y = cy;
      let nx = p.x + dx * step;
      const c = Math.round(p.x);
      if (((dx > 0 && nx > c) || (dx < 0 && nx < c)) && this.blocked(c + dx, cy, r)) nx = c;
      p.x = nx;
    } else {
      const cx = Math.round(p.x);
      const off = cx - p.x;
      if (Math.abs(off) > 1e-4) {
        const m = Math.min(step, Math.abs(off));
        p.x += Math.sign(off) * m;
        step -= m;
        if (step <= 1e-6) return;
      } else p.x = cx;
      let ny = p.y + dy * step;
      const c = Math.round(p.y);
      if (((dy > 0 && ny > c) || (dy < 0 && ny < c)) && this.blocked(cx, c + dy, r)) ny = c;
      p.y = ny;
    }
  }

  private tick() {
    if (this.phase === "countdown") {
      if (Date.now() >= this.startAt) {
        this.phase = "play";
        this.last = Date.now();
      }
      this.emitState();
      return;
    }
    if (this.phase === "roundover") {
      if (Date.now() >= this.roundEndAt) {
        if (this.winnerId) {
          this.phase = "over";
          this.memeSeed = rnd();
          if (this.timer) clearInterval(this.timer);
          this.timer = null;
          this.emitState();
        } else this.beginRound();
      }
      return;
    }
    if (this.phase !== "play") return;
    const now = Date.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;

    for (const p of this.players) {
      if (!p.alive) continue;
      const r = this.rt.get(p.id)!;
      this.move(p, r, dt);
      // leave "pass-through" for bombs we have stepped off
      for (const bid of [...r.pass]) {
        const b = this.bombs.find((q) => q.id === bid);
        if (!b || Math.hypot(b.x - p.x, b.y - p.y) > 0.75) r.pass.delete(bid);
      }
      // pick up items
      const ix = this.items.findIndex((it) => Math.abs(it.x - p.x) < 0.5 && Math.abs(it.y - p.y) < 0.5);
      if (ix >= 0) {
        const it = this.items.splice(ix, 1)[0];
        if (it.kind === "bomb") p.maxBombs = Math.min(MAX_BOMBS, p.maxBombs + 1);
        if (it.kind === "fire") p.range = Math.min(MAX_RANGE, p.range + 1);
        if (it.kind === "speed") p.speed = Math.min(MAX_SPEED, p.speed + 0.6);
        if (it.kind === "shield") p.shield = true;
        this.fx({ kind: "item", x: it.x, y: it.y });
      }
    }

    // sudden death: walls close in
    if (now >= this.nextSudden && this.suddenIdx < SPIRAL.length) {
      this.nextSudden = now + SUDDEN_EVERY_MS;
      const [x, y] = SPIRAL[this.suddenIdx++];
      if (this.grid[idx(x, y)] !== 1) {
        this.grid[idx(x, y)] = 1;
        this.bombs = this.bombs.filter((b) => !(b.x === x && b.y === y));
        this.items = this.items.filter((it) => !(it.x === x && it.y === y));
        for (const p of this.players)
          if (p.alive && Math.round(p.x) === x && Math.round(p.y) === y) this.kill(p, now, true);
      }
    }

    // bombs (chain reactions are handled by pulling the fuse forward)
    let guard = 0;
    for (;;) {
      const due = this.bombs.find((b) => b.fuseAt <= now);
      if (!due || guard++ > 60) break;
      this.explode(due, now);
    }
    this.flames = this.flames.filter((f) => f.until > now);

    // flames hurt
    for (const p of this.players) {
      if (!p.alive) continue;
      const cx = Math.round(p.x);
      const cy = Math.round(p.y);
      if (this.flames.some((f) => f.x === cx && f.y === cy)) this.kill(p, now, false);
    }

    this.checkRoundEnd(now);
    this.emitState();
  }

  private kill(p: BomberPlayerState, now: number, ignoreShield: boolean) {
    const r = this.rt.get(p.id)!;
    if (!ignoreShield) {
      if (now < r.invulnUntil) return;
      if (p.shield) {
        p.shield = false;
        r.invulnUntil = now + 1200;
        this.fx({ kind: "shield", x: p.x, y: p.y });
        return;
      }
    }
    p.alive = false;
    r.dx = 0;
    r.dy = 0;
    this.fx({ kind: "die", x: p.x, y: p.y });
  }

  private explode(b: BomberBomb, now: number) {
    this.bombs = this.bombs.filter((q) => q.id !== b.id);
    const owner = this.player(b.owner);
    const range = owner ? owner.range : 2;
    const cells: [number, number][] = [[b.x, b.y]];
    const newItems: BomberItem[] = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let k = 1; k <= range; k++) {
        const x = b.x + dx * k;
        const y = b.y + dy * k;
        const t = this.grid[idx(x, y)];
        if (t === 1) break;
        cells.push([x, y]);
        if (t === 2) {
          this.grid[idx(x, y)] = 0;
          if (Math.random() < 0.38) {
            const roll = Math.random();
            const kind: BomberItemKind = roll < 0.34 ? "bomb" : roll < 0.68 ? "fire" : roll < 0.9 ? "speed" : "shield";
            newItems.push({ x, y, kind });
          }
          break;
        }
        const other = this.bombs.find((q) => q.x === x && q.y === y);
        if (other) other.fuseAt = Math.min(other.fuseAt, now);
      }
    }
    for (const [x, y] of cells) {
      this.flames.push({ x, y, until: now + FLAME_MS });
      this.items = this.items.filter((it) => !(it.x === x && it.y === y));
      const other = this.bombs.find((q) => q.x === x && q.y === y);
      if (other) other.fuseAt = Math.min(other.fuseAt, now);
    }
    this.items.push(...newItems);
    this.fx({ kind: "boom", x: b.x, y: b.y });
  }

  private checkRoundEnd(now: number) {
    if (this.phase !== "play") return;
    const alive = this.players.filter((p) => p.alive);
    if (alive.length > 1) return;
    // wait until flames are gone so a simultaneous blast counts as a draw
    this.roundWinner = alive.length === 1 ? alive[0].id : "draw";
    if (alive.length === 1) {
      alive[0].wins += 1;
      if (alive[0].wins >= this.settings.wins) this.winnerId = alive[0].id;
    }
    this.phase = "roundover";
    this.roundEndAt = now + ROUNDOVER_MS;
    void this.roundStartedAt;
  }
}

const games = new Map<string, BomberGame>();

export function startBomberGame(io: IO, room: RoomState) {
  games.get(room.code)?.destroy();
  const game = new BomberGame(io, room);
  games.set(room.code, game);
  game.start();
}

export const getBomberGame = (code: string) => games.get(code);

export function stopBomberGame(code: string) {
  games.get(code)?.destroy();
  games.delete(code);
}
