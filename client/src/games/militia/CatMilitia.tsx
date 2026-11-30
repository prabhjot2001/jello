import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { socket } from "@/socket";
import { serverNow, syncClock } from "@/lib/clock";
import { playSfx, preloadSfx, stopGameMusic } from "@/theme/sounds";
import { MILITIA_SFX_NAMES, msound, setJetSound, unlockAudio } from "./synth";
import type { BossEvent, BossSnap, MilitiaFire, MilitiaHit, MilitiaPeer, MilitiaState } from "@/types";
import { MilitiaWorld, type MilitiaInput } from "./engine";
import {
  drawBossBar, drawHud, drawSticks, drawWorld, leftCentre, makeCamera, rightCentre, SKIN_COLORS, STICK_R, touchButtons,
  type StickState,
} from "./render";
import { WEAPONS } from "./weapons";
import { DEFAULT_SONG, loadSong, playSong, saveSong, SONGS, stopSong } from "./songs";
import { LOSER_MEMES, memeFor, playMemeSound, stopMemeSound } from "./memes";
import { drawCharacterPreview } from "./render";
import { DEMONS, MAP_DEMON } from "./demons";

const COLORS = SKIN_COLORS;
const card = "rounded-3xl border-2 border-border bg-card p-6 shadow-[4px_4px_0_0_var(--border)]";
const isTouch = () => typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0);

function useMilitia() {
  const [state, setState] = useState<MilitiaState | null>(null);
  useEffect(() => {
    socket.on("militia:state", setState);
    socket.emit("militia:request-state");
    return () => {
      socket.off("militia:state", setState);
    };
  }, []);
  return state;
}

export default function CatMilitia({ myId }: { myId: string }) {
  const state = useMilitia();

  useEffect(() => {
    syncClock();
    const id = setInterval(() => syncClock(3), 20_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    stopGameMusic();
    preloadSfx(MILITIA_SFX_NAMES);
    return () => {
      stopSong();
      stopMemeSound();
      setJetSound(false);
    };
  }, []);

  if (!state) {
    return <div className="flex min-h-[60vh] items-center justify-center font-display text-xl">Loading… 🐱</div>;
  }
  if (state.phase === "lobby") return <Lobby state={state} myId={myId} />;
  return <Arena state={state} myId={myId} />;
}

export function SongPicker({ className = "", shared }: { className?: string; shared?: { on: boolean; song: string } }) {
  const [local, setSong] = useState(loadSong());
  const song = shared?.on ? shared.song : local;
  return (
    <select
      aria-label="Chatpate gaane"
      value={song}
      className={`rounded-full border-2 border-border bg-card px-2 py-1 text-xs font-display ${className}`}
      onChange={(e) => {
        if (shared?.on) {
          socket.emit("militia:song", { id: e.target.value });
          e.target.blur();
          return;
        }
        setSong(e.target.value);
        saveSong(e.target.value);
        e.target.blur();
        // in the arena (inside the shell) switch right away; the lobby only stores the choice
        if (document.body.dataset.militiaPlaying === "1") playSong(e.target.value);
      }}
    >
      <option value="off">🔇 No song</option>
      <optgroup label="Chatpate gaane 😋">
        {SONGS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title}
            {s.id === DEFAULT_SONG ? " ⭐" : ""}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

export function CharacterPreview({ skin, active, onPick }: { skin: number; active: boolean; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const draw = () => drawCharacterPreview(ctx, c.width, c.height, skin, performance.now() / 1000);
    draw();
    const id = setInterval(draw, 300);
    return () => clearInterval(id);
  }, [skin]);
  return (
    <button
      onClick={onPick}
      className={`flex flex-col items-center rounded-2xl border-2 border-border p-2 transition ${active ? "bg-primary text-primary-foreground shadow-[3px_3px_0_0_var(--border)]" : "bg-card hover:bg-muted"}`}
    >
      <canvas ref={ref} width={90} height={90} className="h-[72px] w-[72px]" />
      <span className="font-display text-xs">Character-{skin + 1}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Lobby                                                                */
/* ------------------------------------------------------------------ */

function Lobby({ state, myId }: { state: MilitiaState; myId: string }) {
  const me = state.players.find((p) => p.id === myId);
  const s = state.settings;
  const pill = (on: boolean) =>
    `rounded-full border-2 border-border px-4 py-1.5 font-display text-sm transition ${on ? "bg-primary text-primary-foreground shadow-[2px_2px_0_0_var(--border)]" : "bg-card hover:bg-muted"}`;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-center font-display text-3xl">Cat Militia 🔫🐱</h1>
      <p className="text-center text-muted-foreground">
        Jetpack deathmatch. Grab crates, out-shoot your friends and be first to the kill limit.
      </p>

      <Card className={card}>
        <label className="flex cursor-pointer items-center gap-3">
          <input type="checkbox" className="h-5 w-5" checked={s.coop} onChange={(e) => socket.emit("militia:settings", { coop: e.target.checked })} />
          <span>
            <span className="font-display text-xl">🤝 Partner mode</span>
            <span className="block text-sm text-muted-foreground">
              No fighting each other. Team up and take down the demon of the map!
            </span>
          </span>
        </label>
        {s.coop && (
          <div className="mt-3 rounded-2xl border-2 border-border bg-muted p-3 text-sm">
            <div className="font-display">
              {DEMONS[MAP_DEMON[s.map]]?.emoji} {DEMONS[MAP_DEMON[s.map]]?.name}
            </div>
            <div className="text-muted-foreground">Power: {DEMONS[MAP_DEMON[s.map]]?.power}</div>
            <div className="mt-1 text-muted-foreground">Dodge its attacks, shoot it down before the timer ends. If you both die at the same time, the demon wins. Each map has a different demon.</div>
          </div>
        )}
      </Card>

      <Card className={card}>
        <h2 className="mb-3 font-display text-xl">Map</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {state.maps.map((m) => (
            <button
              key={m.id}
              className={`rounded-2xl border-2 border-border p-3 text-center transition ${s.map === m.id ? "bg-primary text-primary-foreground shadow-[3px_3px_0_0_var(--border)]" : "bg-card hover:bg-muted"}`}
              onClick={() => {
                playSfx("click");
                socket.emit("militia:settings", { map: m.id });
              }}
            >
              <div className="text-3xl">{m.emoji}</div>
              <div className="font-display text-sm">{m.name}</div>
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
          {!s.coop && (
          <div>
            <div className="mb-1 text-sm text-muted-foreground">Kills to win</div>
            <div className="flex flex-wrap gap-2">
              {[10, 15, 20, 30].map((k) => (
                <button key={k} className={pill(s.kills === k)} onClick={() => socket.emit("militia:settings", { kills: k })}>
                  {k}
                </button>
              ))}
            </div>
          </div>
          )}
          <div>
            <div className="mb-1 text-sm text-muted-foreground">{s.coop ? "Time limit" : "Match length"}</div>
            <div className="flex flex-wrap gap-2">
              {[3, 5, 8, 12].map((m) => (
                <button key={m} className={pill(s.minutes === m)} onClick={() => socket.emit("militia:settings", { minutes: m })}>
                  {m} min
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card className={card}>
        <h2 className="mb-3 font-display text-xl">Your cat</h2>
        <div className="grid max-h-[22rem] grid-cols-3 gap-3 overflow-y-auto p-1 sm:grid-cols-6">
          {COLORS.map((c, i) => (
            <CharacterPreview key={c} skin={i} active={me?.color === c} onPick={() => socket.emit("militia:color", c)} />
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Music:</span>
          <SongPicker shared={{ on: state.song.sync, song: state.song.id }} />
          <label className="ml-2 flex cursor-pointer items-center gap-1 rounded-full border-2 border-border bg-card px-3 py-1 font-display text-xs">
            <input
              type="checkbox"
              checked={state.song.sync}
              onChange={(e) => socket.emit("militia:song", { sync: e.target.checked, id: e.target.checked ? loadSong() : undefined })}
            />
            🔗 Sync song with everyone
          </label>
        </div>
      </Card>

      <Card className={card}>
        <h2 className="mb-2 font-display text-xl">Controls</h2>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <div className="font-display">📱 Phone (two sticks)</div>
            <ul className="ml-4 list-disc text-muted-foreground">
              <li>Left stick: run left/right, push up to fly with the jetpack</li>
              <li>Right stick: aim, push to the edge to shoot</li>
              <li>Buttons: 💣 grenade, 🔁 swap weapon, ⟳ reload</li>
              <li>Crates: ❤️ heal, ✖2 double damage, plus new guns</li>
              <li>Play in landscape</li>
            </ul>
          </div>
          <div>
            <div className="font-display">💻 Laptop</div>
            <ul className="ml-4 list-disc text-muted-foreground">
              <li>A / D run, W, Space or ↑ jetpack</li>
              <li>Mouse aims, hold left click to shoot</li>
              <li>Right click or G grenade, Q swap, R reload</li>
              <li>Blue ▲ pads launch you, glowing rings are portals, ice is slippery</li>
            </ul>
          </div>
        </div>
      </Card>

      <div className="flex flex-col items-center gap-2">
        <div className="flex flex-wrap justify-center gap-2 text-sm">
          {state.players.map((p) => (
            <span key={p.id} className="rounded-full border-2 border-border bg-card px-3 py-1">
              <span className="mr-1 inline-block h-3 w-3 rounded-full align-middle" style={{ background: p.color }} />
              {p.name} · Character-{Math.max(0, COLORS.indexOf(p.color)) + 1} {p.ready ? "✅" : "…"}
            </span>
          ))}
        </div>
        <Button
          size="lg"
          className="font-display"
          onClick={() => {
            playSfx("click");
            socket.emit("militia:ready", !me?.ready);
          }}
        >
          {me?.ready ? "Not ready" : "Ready!"}
        </Button>
        {state.players.length < 2 && <p className="text-sm text-muted-foreground">Waiting for another player…</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Arena                                                                */
/* ------------------------------------------------------------------ */

interface Controls {
  keys: Set<string>;
  mouseX: number;
  mouseY: number;
  mouseDown: boolean;
  mouseGrenade: boolean;
  left: StickState | null;
  right: StickState | null;
  aim: number;
  buttonIds: Map<number, string>;
}

function Arena({ state, myId }: { state: MilitiaState; myId: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const winner = state.players.find((p) => p.id === state.winnerId);
  const coop = !!state.boss;
  const coopWin = state.coopResult === "win";
  const rotateHint = useRotateHint();
  const meme = memeFor(state.memeSeed);
  const [memeBroken, setMemeBroken] = useState(false);

  // song starts together with the match and stops at the end
  useEffect(() => {
    if (state.phase === "play") {
      document.body.dataset.militiaPlaying = "1";
      if (state.song.sync) playSong(state.song.id, Math.max(0, serverNow() - state.song.at));
      else playSong(loadSong());
    } else {
      delete document.body.dataset.militiaPlaying;
      stopSong();
    }
    if (state.phase === "over" && (state.coopResult ? state.coopResult === "lose" : state.winnerId)) {
      setMemeBroken(false);
      playMemeSound(meme);
    } else stopMemeSound();
    return () => {
      delete document.body.dataset.militiaPlaying;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.startAt, state.song.sync, state.song.id, state.song.at]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const touch = isTouch();
    const feed: { text: string; at: number }[] = [];
    const streak: { times: number[]; banner: { text: string; at: number } | null } = { times: [], banner: null };
    let lastTick = -1;
    let heartT = 0;
    let camOffX = 0;
    let camOffY = 0;
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    const nameOf = (id: string) => (id === "boss" ? "Demon" : stateRef.current.players.find((p) => p.id === id)?.name ?? "?");

    const world = new MilitiaWorld(state.settings.map, myId, {
      fire: (f) => socket.emit("militia:fire", f),
      hit: (victim, dmg, w) => socket.emit("militia:hit", { victim, dmg, w }),
      pickup: (id) => socket.emit("militia:pickup", id),
      hazard: () => socket.emit("militia:hazard"),
      bossDamage: (dmg) => socket.emit("militia:bossdmg", dmg),
      bossEvent: (ev) => socket.emit("militia:bossev", ev),
      bossSnap: (sn) => socket.emit("militia:bosssnap", sn),
      sfx: (n, x, y) =>
        msound(n, x === undefined || y === undefined ? undefined : { x, y, lx: world.x, ly: world.y }),
      jet: (on) => setJetSound(on),
    });
    world.applyPlayers(state.players);
    world.applyCrates(state.crates);
    if (state.boss) world.setBoss(state.boss.kind, state.boss.hp, state.boss.max, state.boss.hostId === myId);

    const c: Controls = {
      keys: new Set(), mouseX: 0, mouseY: 0, mouseDown: false, mouseGrenade: false,
      left: null, right: null, aim: 0, buttonIds: new Map(),
    };

    let cw = 0;
    let ch = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const r = canvas.getBoundingClientRect();
      cw = Math.max(320, Math.floor(r.width));
      ch = Math.max(200, Math.floor(r.height));
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener("resize", resize);

    /* ----- socket ----- */
    let lastAlive = true;
    let lastPhase = stateRef.current.phase;
    let lastSpawn = -1;
    const onState = (s: MilitiaState) => {
      world.applyPlayers(s.players);
      world.applyCrates(s.crates);
      if (s.boss) world.setBoss(s.boss.kind, s.boss.hp, s.boss.max, s.boss.hostId === myId);
      const me = s.players.find((p) => p.id === myId);
      if (!me) return;
      if (s.phase === "countdown" && lastPhase !== "countdown") {
        world.respawn(me.spawn);
        world.cooldown = 99;
        lastSpawn = me.spawn;
      }
      if (s.phase === "play" && lastPhase === "countdown") world.cooldown = 0.3;
      if (s.phase === "play" && me.alive && !lastAlive) world.respawn(me.spawn);
      if (!me.alive && lastAlive) world.die();
      lastAlive = me.alive;
      lastPhase = s.phase;
      world.hp = me.hp;
      if (s.phase === "over") {
        world.alive = false;
        if (s.coopResult === "win" || (!s.coopResult && s.winnerId === myId)) {
          msound("win");
          confetti({ particleCount: 160, spread: 90, origin: { y: 0.6 } });
        } else if (s.coopResult === "lose" || s.winnerId) msound("lose");
        setJetSound(false);
      }
    };
    const onPeer = (p: MilitiaPeer) => world.onPeer(p);
    const onFire = (f: MilitiaFire) => world.onRemoteFire(f);
    const onBossSnap = (sn: BossSnap) => world.onBossSnap(sn);
    const onBossEv = (ev: BossEvent) => world.onBossEvent(ev);
    const onHit = (h: MilitiaHit) => {
      if (h.victim === "boss") {
        if (world.boss) world.boss.hp = h.hp;
        if (h.killed) feed.push({ at: performance.now(), text: "💀 Demon defeated!" });
        return;
      }
      if (h.victim === myId) {
        world.hp = h.hp;
        world.flash = 0.3;
        world.shake = Math.max(world.shake, 0.15);
        msound("hurt");
      } else {
        const peer = world.peers.get(h.victim);
        if (peer) peer.hp = h.hp;
      }
      if (h.killed) {
        feed.push({ at: performance.now(), text: h.w === "hazard" ? `${nameOf(h.victim)} 🔥 burned` : h.attacker === "boss" ? `${nameOf(h.victim)} 😈 eaten` : `${nameOf(h.attacker)} 🔫 ${nameOf(h.victim)}` });
        if (h.attacker === myId && h.victim !== myId) {
          const now2 = performance.now();
          streak.times = streak.times.filter((x) => now2 - x < 6000);
          streak.times.push(now2);
          const n = streak.times.length;
          msound("kill");
          if (n >= 2) {
            streak.banner = { text: n === 2 ? "DOUBLE KILL!" : n === 3 ? "TRIPLE KILL!" : n === 4 ? "MEGA KILL!" : "UNSTOPPABLE!", at: now2 };
            setTimeout(() => msound("streak"), 180);
          }
        }
      }
    };
    socket.on("militia:state", onState);
    socket.on("militia:peer", onPeer);
    socket.on("militia:fire", onFire);
    socket.on("militia:hit", onHit);
    socket.on("militia:bosssnap", onBossSnap);
    socket.on("militia:bossev", onBossEv);
    // the arena can mount after the countdown began
    {
      const me = state.players.find((p) => p.id === myId);
      if (me && state.phase !== "lobby" && state.phase !== "over") {
        world.respawn(me.spawn);
        lastSpawn = me.spawn;
        lastAlive = me.alive;
      }
    }

    /* ----- desktop input ----- */
    const keyMap = (e: KeyboardEvent) => e.key.toLowerCase();
    const onKeyDown = (e: KeyboardEvent) => {
      const k = keyMap(e);
      if (["w", "a", "s", "d", " ", "arrowup", "arrowleft", "arrowright", "arrowdown", "q", "r", "g", "e"].includes(k)) e.preventDefault();
      if (e.repeat) return;
      c.keys.add(k);
      if (k === "q" || k === "e") world.swap();
      if (k === "r") world.startReload();
      if (k === "g") world.throwGrenade();
    };
    const onKeyUp = (e: KeyboardEvent) => c.keys.delete(keyMap(e));
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", () => c.keys.clear());

    /* ----- pointer (mouse + touch) ----- */
    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      const p = local(e);
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType === "mouse") {
        c.mouseX = p.x;
        c.mouseY = p.y;
        if (e.button === 2) {
          world.throwGrenade();
        } else c.mouseDown = true;
        return;
      }
      // touch: buttons first, then the two sticks
      for (const b of touchButtons(cw, ch)) {
        if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 10) {
          c.buttonIds.set(e.pointerId, b.id);
          if (b.id === "swap") world.swap();
          if (b.id === "reload") world.startReload();
          if (b.id === "grenade") world.throwGrenade();
          return;
        }
      }
      if (p.x < cw / 2) {
        if (!c.left) c.left = { id: e.pointerId, x: p.x, y: p.y };
      } else if (!c.right) c.right = { id: e.pointerId, x: p.x, y: p.y };
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      if (e.pointerType === "mouse") {
        c.mouseX = p.x;
        c.mouseY = p.y;
        return;
      }
      if (c.left && c.left.id === e.pointerId) {
        c.left.x = p.x;
        c.left.y = p.y;
      }
      if (c.right && c.right.id === e.pointerId) {
        c.right.x = p.x;
        c.right.y = p.y;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        if (e.button !== 2) c.mouseDown = false;
        return;
      }
      if (c.left && c.left.id === e.pointerId) c.left = null;
      if (c.right && c.right.id === e.pointerId) c.right = null;
      c.buttonIds.delete(e.pointerId);
    };
    const noMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("contextmenu", noMenu);

    /* ----- loop ----- */
    const stick = (s: StickState | null, centre: { x: number; y: number }) => {
      if (!s) return { x: 0, y: 0, m: 0 };
      const dx = s.x - centre.x;
      const dy = s.y - centre.y;
      const m = Math.hypot(dx, dy);
      const k = m > STICK_R ? STICK_R / m : 1;
      return { x: (dx * k) / STICK_R, y: (dy * k) / STICK_R, m: Math.min(1, m / STICK_R) };
    };

    let raf = 0;
    let last = performance.now();
    let sendAcc = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const playing = s.phase === "play";

      // ----- gather input
      const input: MilitiaInput = { move: 0, jet: false, aim: c.aim, fire: false };
      let aimMag = 0;
      if (c.keys.has("a") || c.keys.has("arrowleft")) input.move -= 1;
      if (c.keys.has("d") || c.keys.has("arrowright")) input.move += 1;
      if (c.keys.has("w") || c.keys.has("arrowup") || c.keys.has(" ")) input.jet = true;
      if (c.mouseDown) input.fire = true;

      const aiming = c.mouseX || c.mouseY || c.right ? 1 : 0;
      camOffX += (Math.cos(c.aim) * 90 * aiming - camOffX) * Math.min(1, dt * 4);
      camOffY += (Math.sin(c.aim) * 55 * aiming - camOffY) * Math.min(1, dt * 4);
      const cam = makeCamera(world, cw, ch, world.x + camOffX, world.y + camOffY);
      // mouse aim in world space
      if (!touch || c.mouseDown || c.mouseX) {
        const wx = cam.x + c.mouseX / cam.scale;
        const wy = cam.y + c.mouseY / cam.scale;
        if (c.mouseX || c.mouseY) c.aim = Math.atan2(wy - world.y, wx - world.x);
      }
      if (c.left) {
        const v = stick(c.left, leftCentre(cw, ch));
        if (Math.abs(v.x) > 0.18) input.move = v.x;
        if (v.y < -0.35) input.jet = true;
      }
      if (c.right) {
        const v = stick(c.right, rightCentre(cw, ch));
        aimMag = v.m;
        if (v.m > 0.2) c.aim = Math.atan2(v.y, v.x);
        if (v.m > 0.6) input.fire = true;
      }
      input.aim = c.aim;

      world.step(dt, input, playing);

      // countdown ticks, "fight!" and heartbeat
      if (s.phase === "countdown") {
        const n = Math.max(0, Math.ceil((s.startAt - serverNow()) / 1000));
        if (n !== lastTick && n > 0) msound("tick");
        lastTick = n;
      } else if (lastTick > 0) {
        lastTick = 0;
        msound("go");
        streak.banner = { text: "FIGHT!", at: now };
      }
      heartT -= dt;
      if (playing && world.alive && world.hp <= 30 && heartT <= 0) {
        msound("heartbeat");
        heartT = 0.95;
      }

      // ----- network
      sendAcc += dt;
      if (sendAcc >= 0.05 && world.alive && s.phase !== "lobby") {
        sendAcc = 0;
        socket.volatile.emit("militia:update", world.snapshot());
      }

      // ----- draw
      const me = s.players.find((p) => p.id === myId);
      const cam2 = makeCamera(world, cw, ch, world.x + camOffX, world.y + camOffY);
      drawWorld(ctx, world, cw, ch, cam2, now / 1000, me?.color ?? "#FF8FB1", "You");
      const t = serverNow();
      drawHud(ctx, world, cw, ch, {
        players: s.players,
        myId,
        timeLeft: s.phase === "play" ? (s.endsAt - t) / 1000 : s.settings.minutes * 60,
        target: s.settings.kills,
        feed,
        respawnIn: me && !me.alive ? Math.max(0, Math.ceil((me.respawnAt - t) / 1000)) : 0,
        touch,
        countdown: s.phase === "countdown" ? Math.max(0, Math.ceil((s.startAt - t) / 1000)) : 0,
        banner: streak.banner,
        quadLeft: world.quad,
        coop: !!s.boss,
      }, now);
      drawBossBar(ctx, world, cw);
      if (touch) drawSticks(ctx, cw, ch, c.left, c.right, aimMag);
    };
    raf = requestAnimationFrame(loop);
    void lastSpawn;

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      setJetSound(false);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("contextmenu", noMenu);
      socket.off("militia:state", onState);
      socket.off("militia:peer", onPeer);
      socket.off("militia:fire", onFire);
      socket.off("militia:hit", onHit);
      socket.off("militia:bosssnap", onBossSnap);
      socket.off("militia:bossev", onBossEv);
    };
    // the arena is rebuilt only when a new match starts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.startAt, myId]);

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-black">
      <canvas ref={canvasRef} className="h-full w-full touch-none" />
      {state.phase !== "over" && <SongPicker shared={{ on: state.song.sync, song: state.song.id }} className="absolute right-24 top-2 z-[55] max-w-[150px] opacity-80" />}
      {rotateHint && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-8 text-center font-display text-xl text-white">
          Rotate your phone to landscape 📱↔️
        </div>
      )}
      {state.phase === "over" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-4">
          <Card className={`${card} w-full max-w-md text-center`}>
            {(coop ? state.coopResult === "lose" : !!winner) && LOSER_MEMES.length > 0 ? (
              <div className="mb-2">
                {memeBroken ? (
                  <div className="text-6xl">😭</div>
                ) : (
                  <img
                    src={`/stickers/militia/memes/${meme.img}`}
                    alt={meme.caption}
                    onError={() => setMemeBroken(true)}
                    className="mx-auto max-h-40 rounded-xl border-2 border-border object-contain"
                  />
                )}
                <div className="mt-1 font-display text-sm">{meme.caption}</div>
              </div>
            ) : (
              <div className="text-5xl">{coop ? "🏆" : winner ? (winner.id === myId ? "🏆" : "😿") : "🤝"}</div>
            )}
            <h2 className="mt-2 font-display text-2xl">
              {coop
                ? coopWin ? "Demon defeated! 🎉 Team win!" : "The demon wins 😈"
                : winner ? (winner.id === myId ? "You win!" : `${winner.name} wins!`) : "It's a tie!"}
            </h2>
            <ul className="my-4 space-y-1 text-sm">
              {[...state.players].sort((a, b) => b.kills - a.kills).map((p) => (
                <li key={p.id} className="flex justify-between rounded-xl border-2 border-border px-3 py-1">
                  <span>
                    <span className="mr-2 inline-block h-3 w-3 rounded-full align-middle" style={{ background: p.color }} />
                    {p.id === myId ? "You" : p.name}
                  </span>
                  <span>{coop ? `${p.kills} damage` : `${p.kills} kills`} · {p.deaths} deaths</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-center gap-2">
              <Button className="font-display" onClick={() => socket.emit("militia:again")}>
                Play again
              </Button>
              <Button variant="outline" className="font-display" onClick={() => socket.emit("room:back")}>
                Back to lobby
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function useRotateHint() {
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const check = () => setPortrait(isTouch() && window.innerHeight > window.innerWidth);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);
  return portrait;
}

// keep the weapon table referenced for tree-shaking friendly debugging
export const MILITIA_WEAPON_IDS = Object.keys(WEAPONS);
