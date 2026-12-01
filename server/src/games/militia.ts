import type { Server } from "socket.io";
import type { ClientToServer, ServerToClient, RoomState } from "../../../shared/events.js";
import type {
  BossEvent, BossSnap, MilitiaBoss, MilitiaFire, MilitiaMapInfo, MilitiaPlayerState, MilitiaSettings, MilitiaSnap, MilitiaState,
} from "../../../shared/militia.js";

type IO = Server<ClientToServer, ServerToClient>;

/** Geometry lives in the client. The server only needs how many spawns and which weapon sits in each crate (same order as the client map). */
interface MapSpec extends MilitiaMapInfo {
  spawns: number;
  crates: string[];
  /** partner mode demon (see client demons.ts) */
  boss: string;
}

export const MILITIA_MAPS: MapSpec[] = [
  { id: "alley", name: "Cat Alley", emoji: "🐟", spawns: 6, crates: ["shotgun", "smg", "rocket", "sniper", "grenade", "smg", "health", "quad"], boss: "shadow-imp" },
  { id: "roofs", name: "Rooftop Run", emoji: "🌆", spawns: 6, crates: ["sniper", "rocket", "shotgun", "smg", "grenade", "shotgun", "health", "quad"], boss: "gargoyle" },
  { id: "cave", name: "Yarn Cave", emoji: "🧶", spawns: 6, crates: ["rocket", "shotgun", "smg", "sniper", "grenade", "smg", "health", "quad"], boss: "web-widow" },
  { id: "station", name: "Orbit Station", emoji: "🛰️", spawns: 6, crates: ["smg", "rocket", "sniper", "shotgun", "grenade", "rocket", "health", "quad"], boss: "void-eye" },
  { id: "docks", name: "Neon Docks", emoji: "🌃", spawns: 6, crates: ["minigun", "rocket", "sniper", "shotgun", "grenade", "flame", "health", "quad"], boss: "neon-phantom" },
  { id: "islands", name: "Sky Islands", emoji: "☁️", spawns: 6, crates: ["sniper", "rocket", "shotgun", "minigun", "smg", "grenade", "health", "quad"], boss: "storm-djinn" },
  { id: "candy", name: "Candy Factory", emoji: "🍭", spawns: 6, crates: ["shotgun", "smg", "rocket", "flame", "minigun", "grenade", "health", "quad"], boss: "sugar-fiend" },
  { id: "jurassic", name: "Jurassic Park", emoji: "🦖", spawns: 6, crates: ["minigun", "rocket", "sniper", "shotgun", "grenade", "flame", "health", "quad"], boss: "lava-rex" },
  { id: "valley", name: "Flower Valley", emoji: "🌸", spawns: 6, crates: ["sniper", "rocket", "smg", "shotgun", "flame", "grenade", "health", "quad"], boss: "thorn-queen" },
  { id: "dalal", name: "RBI", emoji: "📈", spawns: 6, crates: ["sniper", "rocket", "shotgun", "minigun", "smg", "grenade", "health", "quad"], boss: "bhagoda-baron" },
  { id: "highway", name: "Highway & Petrol Pump", emoji: "⛽", spawns: 6, crates: ["rocket", "minigun", "sniper", "shotgun", "flame", "grenade", "health", "quad"], boss: "petrol-rakshas" },
  { id: "school", name: "Exam Hall", emoji: "📝", spawns: 6, crates: ["sniper", "rocket", "smg", "shotgun", "flame", "grenade", "health", "quad"], boss: "paper-leak-pandit" },
  { id: "peak", name: "Frozen Peak", emoji: "🏔️", spawns: 6, crates: ["sniper", "rocket", "shotgun", "smg", "minigun", "grenade", "health", "quad"], boss: "frost-wraith" },
];

const COLORS = ["#FF8FB1", "#7FC8FF", "#FFD36B", "#9FE3C4", "#C9A7FF", "#FFA77F"];
const COUNTDOWN_MS = 4000;
const RESPAWN_MS = 3000;
const CRATE_RESPAWN_MS = 14_000;
const MAX_HP = 100;
const KILL_OPTIONS = [10, 15, 20, 30];
const MINUTE_OPTIONS = [3, 5, 8, 12];

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, Number.isFinite(n) ? n : a));
const finite = (n: unknown, fallback = 0) => (Number.isFinite(Number(n)) ? Number(n) : fallback);
const shuffle = <T,>(a: T[]): T[] => {
  const o = [...a];
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
};
const rnd = () => Math.floor(Math.random() * 100000);
const mapSpec = (id: string) => MILITIA_MAPS.find((m) => m.id === id) ?? MILITIA_MAPS[0];
const BOSS_MOVES = new Set(["aimed", "fan", "ring", "rain", "dash", "blink", "laser", "web"]);
const WEAPONS = new Set(["pistol", "smg", "shotgun", "sniper", "rocket", "grenade", "minigun", "flame"]);

export class MilitiaGame {
  private phase: MilitiaState["phase"] = "lobby";
  private settings: MilitiaSettings = { map: "alley", kills: 15, minutes: 5, coop: false };
  private players: MilitiaPlayerState[] = [];
  private crates: MilitiaState["crates"] = [];
  private startAt = 0;
  private endsAt = 0;
  private winnerId: string | null = null;
  private memeSeed = 0;
  private boss: MilitiaBoss | null = null;
  private coopResult: "win" | "lose" | null = null;
  private bossWindow = new Map<string, { at: number; dmg: number }>();
  private song = { id: "sajan", sync: false, at: 0 };
  private timers: ReturnType<typeof setTimeout>[] = [];
  private lastHit = new Map<string, number>();

  constructor(private io: IO, private room: RoomState) {}

  start() {
    this.players = this.room.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      color: COLORS[i % COLORS.length],
      kills: 0,
      deaths: 0,
      hp: MAX_HP,
      alive: true,
      respawnAt: 0,
      spawn: i,
      ready: false,
    }));
    this.emitState();
  }

  destroy() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  publicState(): MilitiaState {
    return {
      phase: this.phase,
      settings: this.settings,
      maps: MILITIA_MAPS.map(({ id, name, emoji }) => ({ id, name, emoji })),
      players: this.players,
      crates: this.crates,
      startAt: this.startAt,
      endsAt: this.endsAt,
      winnerId: this.winnerId,
      memeSeed: this.memeSeed,
      song: this.song,
      boss: this.boss,
      coopResult: this.coopResult,
    };
  }

  private emitState() {
    this.io.to(this.room.code).emit("militia:state", this.publicState());
  }

  private later(ms: number, fn: () => void) {
    this.timers.push(setTimeout(fn, ms));
  }

  private player(id: string) {
    return this.players.find((p) => p.id === id);
  }

  setSettings(id: string, patch: Partial<MilitiaSettings>) {
    if (this.phase !== "lobby" || !this.player(id)) return;
    if (typeof patch.map === "string" && MILITIA_MAPS.some((m) => m.id === patch.map)) this.settings.map = patch.map;
    if (typeof patch.coop === "boolean") this.settings.coop = patch.coop;
    if (KILL_OPTIONS.includes(Number(patch.kills))) this.settings.kills = Number(patch.kills);
    if (MINUTE_OPTIONS.includes(Number(patch.minutes))) this.settings.minutes = Number(patch.minutes);
    this.players.forEach((p) => (p.ready = false));
    this.emitState();
  }

  setSong(id: string, p: { id?: string; sync?: boolean }) {
    if (!this.player(id)) return;
    if (typeof p.id === "string" && /^[a-z0-9-]{1,40}$/i.test(p.id)) this.song = { ...this.song, id: p.id, at: this.phase === "lobby" ? 0 : Date.now() };
    if (typeof p.sync === "boolean") this.song = { ...this.song, sync: p.sync, at: this.phase === "lobby" ? 0 : Date.now() };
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
    if (this.players.length >= 2 && this.players.every((x) => x.ready)) this.begin();
  }

  private begin() {
    const spec = mapSpec(this.settings.map);
    this.crates = shuffle(spec.crates).map((weapon, id) => ({ id, weapon, taken: false, by: null, variant: rnd() }));
    this.players.forEach((p, i) => {
      p.kills = 0;
      p.deaths = 0;
      p.hp = MAX_HP;
      p.alive = true;
      p.spawn = i % spec.spawns;
    });
    this.winnerId = null;
    this.coopResult = null;
    this.boss = null;
    if (this.settings.coop) {
      const n = this.players.length;
      this.boss = { kind: spec.boss, hp: 0, max: 4000 + 2000 * n, hostId: this.players[0].id };
      this.boss.hp = this.boss.max;
      this.players.forEach((p) => (p.kills = 0));
    }
    this.phase = "countdown";
    this.startAt = Date.now() + COUNTDOWN_MS;
    this.song = { ...this.song, at: this.startAt };
    this.endsAt = this.startAt + this.settings.minutes * 60_000;
    this.emitState();
    this.later(COUNTDOWN_MS, () => {
      this.phase = "play";
      this.emitState();
    });
    this.later(COUNTDOWN_MS + this.settings.minutes * 60_000, () => this.finish());
  }

  relay(id: string, snap: MilitiaSnap) {
    const p = this.player(id);
    if (!p || !p.alive || this.phase === "lobby" || !snap) return;
    this.io.to(this.room.code).except(id).volatile.emit("militia:peer", {
      id,
      x: finite(snap.x),
      y: finite(snap.y),
      vx: finite(snap.vx),
      vy: finite(snap.vy),
      aim: finite(snap.aim),
      w: WEAPONS.has(snap.w) ? snap.w : "pistol",
      jet: clamp(finite(snap.jet), 0, 1),
    });
  }

  fire(id: string, f: Omit<MilitiaFire, "id">) {
    const p = this.player(id);
    if (!p || !p.alive || this.phase !== "play" || !f || !WEAPONS.has(f.w)) return;
    this.io.to(this.room.code).except(id).emit("militia:fire", {
      id,
      w: f.w,
      x: finite(f.x),
      y: finite(f.y),
      a: finite(f.a),
      p: clamp(finite(f.p), 0, 1),
    });
  }

  hit(attackerId: string, h: { victim: string; dmg: number; w: string }) {
    if (this.phase !== "play" || !h) return;
    if (this.settings.coop) {
      // partner mode: no friendly fire, only the demon can be hit
      if (h.victim === "boss") this.hitBoss(attackerId, h);
      return;
    }
    const a = this.player(attackerId);
    const v = this.player(String(h.victim));
    if (!a || !v || a.id === v.id || !a.alive || !v.alive) return;
    const dmg = clamp(Math.round(finite(h.dmg)), 1, 100);
    // rate guard: ignore absurd bursts from one shooter
    const now = Date.now();
    const key = `${a.id}>${v.id}`;
    if (now - (this.lastHit.get(key) ?? 0) < 25) return;
    this.lastHit.set(key, now);

    v.hp = Math.max(0, v.hp - dmg);
    const killed = v.hp <= 0;
    if (killed) {
      v.alive = false;
      v.deaths += 1;
      v.respawnAt = now + RESPAWN_MS;
      a.kills += 1;
    }
    this.io.to(this.room.code).emit("militia:hit", {
      victim: v.id, attacker: a.id, hp: v.hp, dmg, killed, w: WEAPONS.has(h.w) ? h.w : "pistol",
    });
    if (killed) {
      this.emitState();
      if (a.kills >= this.settings.kills) {
        this.finish();
        return;
      }
      this.later(RESPAWN_MS, () => {
        if (this.phase !== "play") return;
        v.hp = MAX_HP;
        v.alive = true;
        v.spawn = Math.floor(Math.random() * mapSpec(this.settings.map).spawns);
        this.emitState();
      });
    }
  }

  private hitBoss(attackerId: string, h: { dmg: number; w: string }) {
    const a = this.player(attackerId);
    const b = this.boss;
    if (!a || !b || !a.alive || b.hp <= 0) return;
    const dmg = clamp(Math.round(finite(h.dmg)), 1, 100);
    // damage budget per second per shooter (shotguns send many pellets at once)
    const now = Date.now();
    const win = this.bossWindow.get(a.id) ?? { at: now, dmg: 0 };
    if (now - win.at > 1000) {
      win.at = now;
      win.dmg = 0;
    }
    if (win.dmg + dmg > 1400) return;
    win.dmg += dmg;
    this.bossWindow.set(a.id, win);
    b.hp = Math.max(0, b.hp - dmg);
    a.kills += dmg;
    const killed = b.hp <= 0;
    this.io.to(this.room.code).emit("militia:hit", {
      victim: "boss", attacker: a.id, hp: b.hp, dmg, killed, w: WEAPONS.has(h.w) ? h.w : "pistol",
    });
    if (killed) this.finish();
  }

  /** a demon attack touched this player (reported by the victim, validated here) */
  bossDamage(id: string, dmgRaw: number) {
    if (!this.settings.coop || this.phase !== "play" || !this.boss) return;
    const v = this.player(id);
    if (!v || !v.alive) return;
    const now = Date.now();
    const key = `bossdmg>${id}`;
    if (now - (this.lastHit.get(key) ?? 0) < 110) return;
    this.lastHit.set(key, now);
    const dmg = clamp(Math.round(finite(dmgRaw)), 1, 40);
    v.hp = Math.max(0, v.hp - dmg);
    const killed = v.hp <= 0;
    if (killed) {
      v.alive = false;
      v.deaths += 1;
      v.respawnAt = now + RESPAWN_MS;
    }
    this.io.to(this.room.code).emit("militia:hit", { victim: v.id, attacker: "boss", hp: v.hp, dmg, killed, w: "boss" });
    if (killed) this.afterDeath(v);
  }

  /** respawn after a delay, unless the whole team is down: then the demon wins */
  private afterDeath(v: MilitiaPlayerState) {
    this.emitState();
    if (this.settings.coop && this.players.every((p) => !p.alive)) {
      this.finish();
      return;
    }
    this.later(RESPAWN_MS, () => {
      if (this.phase !== "play") return;
      v.hp = MAX_HP;
      v.alive = true;
      v.spawn = Math.floor(Math.random() * mapSpec(this.settings.map).spawns);
      this.emitState();
    });
  }

  bossSnap(id: string, s: BossSnap) {
    if (!this.boss || this.boss.hostId !== id || this.phase !== "play" || !s) return;
    this.io.to(this.room.code).except(id).volatile.emit("militia:bosssnap", {
      x: finite(s.x), y: finite(s.y), face: finite(s.face) < 0 ? -1 : 1, dash: !!s.dash,
    });
  }

  bossEvent(id: string, e: BossEvent) {
    if (!this.boss || this.boss.hostId !== id || this.phase !== "play" || !e) return;
    if (!BOSS_MOVES.has(String(e.move))) return;
    this.io.to(this.room.code).except(id).emit("militia:bossev", {
      id: finite(e.id), move: String(e.move), x: finite(e.x), y: finite(e.y), tx: finite(e.tx), ty: finite(e.ty),
      a: finite(e.a), seed: finite(e.seed), hot: finite(e.hot) ? 1 : 0,
    });
  }

  /** standing in lava / thorns: the client reports it, the server rate-limits and applies the damage */
  hazard(id: string) {
    const v = this.player(id);
    if (!v || !v.alive || this.phase !== "play") return;
    const now = Date.now();
    const key = `hazard>${id}`;
    if (now - (this.lastHit.get(key) ?? 0) < 300) return;
    this.lastHit.set(key, now);
    const dmg = 9;
    v.hp = Math.max(0, v.hp - dmg);
    const killed = v.hp <= 0;
    if (killed) {
      v.alive = false;
      v.deaths += 1;
      v.respawnAt = now + RESPAWN_MS;
    }
    this.io.to(this.room.code).emit("militia:hit", { victim: v.id, attacker: v.id, hp: v.hp, dmg, killed, w: "hazard" });
    if (killed) this.afterDeath(v);
  }

  pickup(id: string, crateId: number) {
    const p = this.player(id);
    const c = this.crates[crateId];
    if (!p || !c || !p.alive || c.taken || this.phase !== "play") return;
    c.taken = true;
    c.by = id;
    if (c.weapon === "health") p.hp = Math.min(MAX_HP, p.hp + 50);
    this.emitState();
    const pool = mapSpec(this.settings.map).crates;
    this.later(CRATE_RESPAWN_MS, () => {
      c.taken = false;
      c.by = null;
      c.variant = rnd();
      // new random contents so nobody can camp one spot
      c.weapon = pool[Math.floor(Math.random() * pool.length)];
      this.emitState();
    });
  }

  private finish() {
    if (this.phase === "over") return;
    this.phase = "over";
    this.memeSeed = rnd();
    if (this.settings.coop && this.boss) {
      this.coopResult = this.boss.hp <= 0 ? "win" : "lose";
      this.winnerId = null;
      this.emitState();
      return;
    }
    const sorted = [...this.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    this.winnerId = sorted[0] && (!sorted[1] || sorted[0].kills > sorted[1].kills) ? sorted[0].id : null;
    this.emitState();
  }

  again() {
    if (this.phase !== "over") return;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.phase = "lobby";
    this.players.forEach((p) => {
      p.ready = false;
      p.kills = 0;
      p.deaths = 0;
      p.hp = MAX_HP;
      p.alive = true;
    });
    this.winnerId = null;
    this.coopResult = null;
    this.boss = null;
    this.emitState();
  }
}

const games = new Map<string, MilitiaGame>();

export function startMilitiaGame(io: IO, room: RoomState) {
  games.get(room.code)?.destroy();
  const game = new MilitiaGame(io, room);
  games.set(room.code, game);
  game.start();
}

export const getMilitiaGame = (code: string) => games.get(code);

export function stopMilitiaGame(code: string) {
  games.get(code)?.destroy();
  games.delete(code);
}
