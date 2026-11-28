import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { socket } from "@/socket";
import { serverNow, syncClock } from "@/lib/clock";
import { playSfx, stopGameMusic } from "@/theme/sounds";
import { msound, unlockAudio } from "../militia/synth";
import { sticker } from "../militia/sticker";
import { SKIN_COLORS } from "../militia/skins";
import { loadSong, playSong, stopSong } from "../militia/songs";
import { LOSER_MEMES, memeFor, playMemeSound, stopMemeSound } from "../militia/memes";
import { CharacterPreview, SongPicker } from "../militia/CatMilitia";
import type { BomberFx, BomberItemKind, BomberState } from "@/types";

// keep in sync with shared/bomber.ts (the client only imports types from shared)
const BOMBER_W = 15;
const BOMBER_H = 13;

const card = "rounded-3xl border-2 border-border bg-card p-6 shadow-[4px_4px_0_0_var(--border)]";
const BASE = "/stickers/bomber";

/**
 * Optional stickers (PNG, transparent) in client/public/stickers/bomber/ :
 *   cat-0.png .. cat-N.png  (falls back to stickers/militia/cat-N.png, then a drawn cat)
 *   bomb.png, flame.png, block.png, wall.png, floor.png
 *   items/bomb.png, items/fire.png, items/speed.png, items/shield.png
 */
const THEMES = [
  { name: "Candy", floorA: "#FFF1F7", floorB: "#FFE3EF", wall: "#B79CE8", wallTop: "#D9C8FA", block: "#F7A8C8", blockTop: "#FFD0E3", bg: "#FFD9E8" },
  { name: "Jungle", floorA: "#E4F5D6", floorB: "#D4EDC3", wall: "#6E8F5B", wallTop: "#8FB279", block: "#C79B63", blockTop: "#E3BC85", bg: "#BFE3B0" },
  { name: "Night", floorA: "#2A2750", floorB: "#312E5E", wall: "#18163A", wallTop: "#3C3978", block: "#7A5BD6", blockTop: "#A58BF0", bg: "#12102B" },
];
const ITEM_EMOJI: Record<BomberItemKind, string> = { bomb: "💣", fire: "🔥", speed: "👟", shield: "🛡️" };
const ITEM_NAME: Record<BomberItemKind, string> = { bomb: "+Bomb", fire: "+Fire", speed: "+Speed", shield: "Shield" };

function useBomber() {
  const [state, setState] = useState<BomberState | null>(null);
  useEffect(() => {
    const on = (s: BomberState) => setState(s);
    socket.on("bomber:state", on);
    socket.emit("bomber:request-state");
    return () => {
      socket.off("bomber:state", on);
    };
  }, []);
  return state;
}

export default function CatBomber({ myId }: { myId: string }) {
  const state = useBomber();
  useEffect(() => {
    syncClock();
    stopGameMusic();
    return () => {
      stopSong();
      stopMemeSound();
      delete document.body.dataset.militiaPlaying;
    };
  }, []);
  if (!state) return <div className="flex min-h-[60vh] items-center justify-center font-display text-xl">Loading… 💣</div>;
  if (state.phase === "lobby") return <BomberLobby state={state} myId={myId} />;
  return <BomberArena state={state} myId={myId} />;
}

/* ------------------------------------------------------------------ */

function BomberLobby({ state, myId }: { state: BomberState; myId: string }) {
  const me = state.players.find((p) => p.id === myId);
  const pill = (on: boolean) =>
    `rounded-full border-2 border-border px-4 py-1.5 font-display text-sm transition ${on ? "bg-primary text-primary-foreground shadow-[2px_2px_0_0_var(--border)]" : "bg-card hover:bg-muted"}`;
  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col gap-4 overflow-y-auto px-4 py-6">
      <h1 className="text-center font-display text-3xl">Cat Bomber 💣🐱</h1>
      <p className="text-center text-muted-foreground">Blast blocks, grab power-ups and be the last cat standing.</p>

      <Card className={card}>
        <h2 className="mb-3 font-display text-xl">Match</h2>
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <div>
            <div className="mb-1 text-sm text-muted-foreground">Round wins needed</div>
            <div className="flex gap-2">
              {[1, 2, 3].map((n) => (
                <button key={n} className={pill(state.settings.wins === n)} onClick={() => socket.emit("bomber:settings", { wins: n })}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-sm text-muted-foreground">Arena</div>
            <div className="flex gap-2">
              {THEMES.map((t, i) => (
                <button key={t.name} className={pill(state.settings.theme === i)} onClick={() => socket.emit("bomber:settings", { theme: i })}>
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card className={card}>
        <h2 className="mb-3 font-display text-xl">Your cat</h2>
        <div className="grid max-h-[22rem] grid-cols-3 gap-3 overflow-y-auto p-1 sm:grid-cols-6">
          {SKIN_COLORS.map((c, i) => (
            <CharacterPreview key={c} skin={i} active={me?.color === c} onPick={() => socket.emit("bomber:color", c)} />
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Music:</span>
          <SongPicker />
        </div>
      </Card>

      <Card className={card}>
        <h2 className="mb-2 font-display text-xl">How to play</h2>
        <ul className="ml-4 list-disc text-sm text-muted-foreground">
          <li>Laptop: arrows / WASD to move, Space to drop a bomb</li>
          <li>Phone: drag on the left side to move, tap 💣 to bomb</li>
          <li>Bricks drop 💣 more bombs, 🔥 longer blasts, 👟 speed, 🛡️ one free hit</li>
          <li>Chain bombs together. After 80 seconds the arena closes in!</li>
        </ul>
      </Card>

      <div className="flex flex-col items-center gap-2 pb-6">
        <div className="flex flex-wrap justify-center gap-2 text-sm">
          {state.players.map((p) => (
            <span key={p.id} className="rounded-full border-2 border-border bg-card px-3 py-1">
              <span className="mr-1 inline-block h-3 w-3 rounded-full align-middle" style={{ background: p.color }} />
              {p.name} · Character-{Math.max(0, SKIN_COLORS.indexOf(p.color)) + 1} {p.ready ? "✅" : "…"}
            </span>
          ))}
        </div>
        <Button
          size="lg"
          className="font-display"
          onClick={() => {
            playSfx("click");
            unlockAudio();
            socket.emit("bomber:ready", !me?.ready);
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

interface Particle {
  x: number; y: number; vx: number; vy: number; life: number; color: string; size: number;
}

function drawCatFace(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, face: number, t: number) {
  ctx.fillStyle = color;
  ctx.strokeStyle = "#3b2f4a";
  ctx.lineWidth = Math.max(2, r * 0.1);
  // ears
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * r * 0.9, y - r * 0.2);
    ctx.lineTo(x + s * r * 0.7, y - r * 1.15);
    ctx.lineTo(x + s * r * 0.2, y - r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#3b2f4a";
  const blink = Math.sin(t * 2.3) > 0.97 ? 0.2 : 1;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + s * r * 0.38 + face * r * 0.08, y - r * 0.05, r * 0.11, r * 0.16 * blink, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#ff7aa8";
  ctx.beginPath();
  ctx.arc(x + face * r * 0.08, y + r * 0.22, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
}

function BomberArena({ state, myId }: { state: BomberState; myId: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const meme = memeFor(state.memeSeed);
  const [memeBroken, setMemeBroken] = useState(false);
  const winner = state.players.find((p) => p.id === state.winnerId);
  const [, force] = useState(0);

  // song: starts with the first round, stops at the end
  useEffect(() => {
    if (state.phase === "play" || state.phase === "roundover" || state.phase === "countdown") {
      if (state.phase === "play" && document.body.dataset.militiaPlaying !== "1") {
        document.body.dataset.militiaPlaying = "1";
        playSong(loadSong());
      }
    } else if (state.phase === "over") {
      delete document.body.dataset.militiaPlaying;
      stopSong();
      setMemeBroken(false);
      if (state.winnerId) playMemeSound(meme);
      if (state.winnerId === myId) confetti({ particleCount: 140, spread: 80, origin: { y: 0.6 } });
      msound(state.winnerId === myId ? "win" : "lose");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const theme = () => THEMES[stateRef.current.settings.theme] ?? THEMES[0];
    const pos = new Map<string, { x: number; y: number }>();
    const parts: Particle[] = [];
    const floaters: { x: number; y: number; text: string; life: number }[] = [];
    let shake = 0;
    let cw = 0;
    let ch = 0;
    let raf = 0;
    let lastT = performance.now();
    let lastCount = -1;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const r = canvas.getBoundingClientRect();
      cw = Math.max(280, Math.floor(r.width));
      ch = Math.max(200, Math.floor(r.height));
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const burst = (x: number, y: number, color: string, n: number, sp: number) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = sp * (0.3 + Math.random() * 0.7);
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, color, size: 2 + Math.random() * 4 });
      }
    };

    /* ---------- layout ---------- */
    const layout = () => {
      const hud = 44;
      const c = Math.floor(Math.min(cw / BOMBER_W, (ch - hud) / BOMBER_H));
      return { c, ox: Math.floor((cw - c * BOMBER_W) / 2), oy: hud + Math.floor((ch - hud - c * BOMBER_H) / 2), hud };
    };

    /* ---------- input ---------- */
    let dx = 0;
    let dy = 0;
    const held: string[] = [];
    const send = (ndx: number, ndy: number) => {
      if (ndx === dx && ndy === dy) return;
      dx = ndx;
      dy = ndy;
      socket.emit("bomber:input", { dx, dy });
    };
    const fromKeys = () => {
      const k = held[held.length - 1];
      if (!k) return send(0, 0);
      if (k === "left") send(-1, 0);
      else if (k === "right") send(1, 0);
      else if (k === "up") send(0, -1);
      else send(0, 1);
    };
    const keyDir = (e: KeyboardEvent) =>
      ({ ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" } as Record<string, string>)[e.key];
    const onKeyDown = (e: KeyboardEvent) => {
      unlockAudio();
      const d = keyDir(e);
      if (d) {
        e.preventDefault();
        if (!held.includes(d)) held.push(d);
        fromKeys();
      } else if (e.key === " " || e.key === "Enter" || e.key === "e" || e.key === "E") {
        e.preventDefault();
        if (!e.repeat) socket.emit("bomber:bomb");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const d = keyDir(e);
      if (!d) return;
      const i = held.indexOf(d);
      if (i >= 0) held.splice(i, 1);
      fromKeys();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    // touch stick: drag anywhere on the canvas
    let stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      unlockAudio();
      if (stick) return;
      const r = canvas.getBoundingClientRect();
      stick = { id: e.pointerId, ox: e.clientX - r.left, oy: e.clientY - r.top, x: e.clientX - r.left, y: e.clientY - r.top };
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!stick || e.pointerId !== stick.id) return;
      const r = canvas.getBoundingClientRect();
      stick.x = e.clientX - r.left;
      stick.y = e.clientY - r.top;
      const ddx = stick.x - stick.ox;
      const ddy = stick.y - stick.oy;
      if (Math.hypot(ddx, ddy) < 16) return send(0, 0);
      if (Math.abs(ddx) > Math.abs(ddy)) send(Math.sign(ddx), 0);
      else send(0, Math.sign(ddy));
    };
    const onUp = (e: PointerEvent) => {
      if (!stick || e.pointerId !== stick.id) return;
      stick = null;
      send(0, 0);
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    const noMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener("contextmenu", noMenu);

    /* ---------- fx from the server ---------- */
    const onFx = (f: BomberFx) => {
      const { c, ox, oy } = layout();
      const px = ox + (f.x + 0.5) * c;
      const py = oy + (f.y + 0.5) * c;
      if (f.kind === "place") msound("beep");
      if (f.kind === "boom") {
        msound("boom");
        shake = Math.max(shake, 0.25);
        burst(px, py, "#ffb347", 18, c * 6);
        burst(px, py, "#fff2b0", 8, c * 4);
      }
      if (f.kind === "item") {
        msound("pick");
        burst(px, py, "#7be29b", 10, c * 4);
      }
      if (f.kind === "die") {
        msound("die");
        burst(px, py, "#ff6b8b", 22, c * 6);
      }
      if (f.kind === "shield") {
        msound("quad");
        burst(px, py, "#7FE3FF", 14, c * 5);
        floaters.push({ x: px, y: py - c * 0.4, text: "Shield broke!", life: 1.1 });
      }
    };
    socket.on("bomber:fx", onFx);

    const catImg = (color: string) => {
      const i = Math.max(0, SKIN_COLORS.indexOf(color));
      return sticker(`${BASE}/cat-${i}.png`) ?? sticker(`/stickers/militia/cat-${i}.png`) ?? sticker("/stickers/militia/cat.png");
    };

    /* ---------- frame ---------- */
    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (nowMs - lastT) / 1000);
      lastT = nowMs;
      const t = nowMs / 1000;
      const s = stateRef.current;
      const th = theme();
      const { c, ox, oy } = layout();

      ctx.fillStyle = th.bg;
      ctx.fillRect(0, 0, cw, ch);
      ctx.save();
      if (shake > 0) {
        shake -= dt;
        ctx.translate((Math.random() - 0.5) * 8 * shake * 4, (Math.random() - 0.5) * 8 * shake * 4);
      }

      // floor + walls + blocks
      const floorImg = sticker(`${BASE}/floor.png`);
      const wallImg = sticker(`${BASE}/wall.png`);
      const blockImg = sticker(`${BASE}/block.png`);
      for (let y = 0; y < BOMBER_H; y++)
        for (let x = 0; x < BOMBER_W; x++) {
          const px = ox + x * c;
          const py = oy + y * c;
          const g = s.grid.charCodeAt(y * BOMBER_W + x) - 48;
          if (floorImg) ctx.drawImage(floorImg, px, py, c, c);
          else {
            ctx.fillStyle = (x + y) % 2 ? th.floorA : th.floorB;
            ctx.fillRect(px, py, c, c);
          }
          if (g === 1) {
            if (wallImg) ctx.drawImage(wallImg, px, py, c, c);
            else {
              ctx.fillStyle = th.wall;
              ctx.fillRect(px, py, c, c);
              ctx.fillStyle = th.wallTop;
              ctx.fillRect(px, py, c, c * 0.18);
              ctx.fillStyle = "rgba(0,0,0,.12)";
              ctx.fillRect(px, py + c * 0.82, c, c * 0.18);
            }
          } else if (g === 2) {
            if (blockImg) ctx.drawImage(blockImg, px, py, c, c);
            else {
              ctx.fillStyle = th.block;
              ctx.fillRect(px + c * 0.06, py + c * 0.06, c * 0.88, c * 0.88);
              ctx.fillStyle = th.blockTop;
              ctx.fillRect(px + c * 0.06, py + c * 0.06, c * 0.88, c * 0.2);
              ctx.strokeStyle = "rgba(0,0,0,.18)";
              ctx.lineWidth = 2;
              ctx.strokeRect(px + c * 0.06, py + c * 0.06, c * 0.88, c * 0.88);
              ctx.beginPath();
              ctx.moveTo(px + c * 0.06, py + c * 0.5);
              ctx.lineTo(px + c * 0.94, py + c * 0.5);
              ctx.stroke();
            }
          }
        }

      // items
      for (const it of s.items) {
        const px = ox + (it.x + 0.5) * c;
        const py = oy + (it.y + 0.5) * c + Math.sin(t * 4 + it.x) * c * 0.05;
        const img = sticker(`${BASE}/items/${it.kind}.png`);
        if (img) ctx.drawImage(img, px - c * 0.4, py - c * 0.4, c * 0.8, c * 0.8);
        else {
          ctx.fillStyle = "rgba(255,255,255,.85)";
          ctx.beginPath();
          ctx.arc(px, py, c * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = `${Math.floor(c * 0.5)}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(ITEM_EMOJI[it.kind], px, py + 1);
        }
      }

      // bombs
      const sn = serverNow();
      const bombImg = sticker(`${BASE}/bomb.png`);
      for (const b of s.bombs) {
        const left = Math.max(0, b.fuseAt - sn);
        const px = ox + (b.x + 0.5) * c;
        const py = oy + (b.y + 0.5) * c;
        const pulse = 1 + 0.1 * Math.sin(t * (6 + (1 - left / 2300) * 18));
        const r = c * 0.36 * pulse;
        if (bombImg) ctx.drawImage(bombImg, px - r * 1.2, py - r * 1.2, r * 2.4, r * 2.4);
        else {
          ctx.fillStyle = "#2c2540";
          ctx.beginPath();
          ctx.arc(px, py + c * 0.04, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,.35)";
          ctx.beginPath();
          ctx.arc(px - r * 0.35, py - r * 0.3, r * 0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#8a6d4b";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(px + r * 0.5, py - r * 0.7);
          ctx.lineTo(px + r * 0.8, py - r * 1.1);
          ctx.stroke();
          ctx.fillStyle = Math.sin(t * 20) > 0 ? "#ffd34a" : "#ff7a2f";
          ctx.beginPath();
          ctx.arc(px + r * 0.8, py - r * 1.1, c * 0.07, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // flames
      const flameImg = sticker(`${BASE}/flame.png`);
      for (const f of s.flames) {
        const px = ox + f.x * c;
        const py = oy + f.y * c;
        if (flameImg) ctx.drawImage(flameImg, px, py, c, c);
        else {
          const g = ctx.createRadialGradient(px + c / 2, py + c / 2, c * 0.05, px + c / 2, py + c / 2, c * 0.6);
          g.addColorStop(0, "#fffbd0");
          g.addColorStop(0.5, "#ffb347");
          g.addColorStop(1, "rgba(255,90,40,.15)");
          ctx.fillStyle = g;
          ctx.fillRect(px, py, c, c);
        }
      }

      // players (smoothed)
      for (const p of s.players) {
        let q = pos.get(p.id);
        if (!q) {
          q = { x: p.x, y: p.y };
          pos.set(p.id, q);
        }
        const k = 1 - Math.pow(0.0005, dt);
        if (Math.hypot(p.x - q.x, p.y - q.y) > 2) {
          q.x = p.x;
          q.y = p.y;
        } else {
          q.x += (p.x - q.x) * k;
          q.y += (p.y - q.y) * k;
        }
        if (!p.alive) continue;
        const px = ox + (q.x + 0.5) * c;
        const py = oy + (q.y + 0.5) * c;
        const bob = Math.sin(t * 8 + p.x * 3) * c * 0.02;
        ctx.fillStyle = "rgba(0,0,0,.18)";
        ctx.beginPath();
        ctx.ellipse(px, py + c * 0.36, c * 0.3, c * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        const img = catImg(p.color);
        if (img) {
          const hh = c * 0.95;
          const ww = (img.naturalWidth / img.naturalHeight) * hh;
          ctx.save();
          ctx.translate(px, py + bob);
          if (p.face < 0) ctx.scale(-1, 1);
          ctx.drawImage(img, -ww / 2, -hh * 0.6, ww, hh);
          ctx.restore();
        } else drawCatFace(ctx, px, py + bob, c * 0.34, p.color, p.face, t);
        if (p.shield) {
          ctx.strokeStyle = "rgba(127,227,255,.9)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(px, py, c * 0.5 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.font = `bold ${Math.max(10, Math.floor(c * 0.26))}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.strokeStyle = "rgba(40,30,60,.8)";
        ctx.lineWidth = 3;
        const nm = p.id === myId ? "You" : p.name;
        ctx.strokeText(nm, px, py - c * 0.55);
        ctx.fillStyle = p.id === myId ? "#ffe27a" : "#fff";
        ctx.fillText(nm, px, py - c * 0.55);
      }

      // particles + floaters
      for (let i = parts.length - 1; i >= 0; i--) {
        const q = parts[i];
        q.life -= dt;
        if (q.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.vx *= 0.94;
        q.vy *= 0.94;
        ctx.globalAlpha = Math.min(1, q.life * 2);
        ctx.fillStyle = q.color;
        ctx.fillRect(q.x, q.y, q.size, q.size);
      }
      ctx.globalAlpha = 1;
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.life -= dt;
        f.y -= 30 * dt;
        if (f.life <= 0) {
          floaters.splice(i, 1);
          continue;
        }
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "rgba(40,30,60,.8)";
        ctx.lineWidth = 3;
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.restore();

      // HUD
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.fillRect(0, 0, cw, 40);
      ctx.textBaseline = "middle";
      let hx = 10;
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.textAlign = "left";
      for (const p of s.players) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(hx + 7, 20, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.alive ? "#fff" : "rgba(255,255,255,.4)";
        const label = `${p.id === myId ? "You" : p.name} ${"★".repeat(p.wins)}${"☆".repeat(Math.max(0, s.settings.wins - p.wins))}`;
        ctx.fillText(label, hx + 20, 21);
        hx += 30 + ctx.measureText(label).width + 10;
        if (p.id === myId) {
          ctx.fillStyle = "#ffd36b";
          const stats = `💣${p.maxBombs} 🔥${p.range} 👟${(p.speed / 3.6).toFixed(1)}x`;
          ctx.fillText(stats, hx - 4, 21);
          hx += ctx.measureText(stats).width + 10;
        }
      }
      ctx.textAlign = "right";
      ctx.fillStyle = "#fff";
      ctx.fillText(`Round ${s.round}`, cw - 130, 21);
      ctx.textBaseline = "alphabetic";

      // stick
      if (stick) {
        ctx.strokeStyle = "rgba(255,255,255,.7)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(stick.ox, stick.oy, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,.55)";
        const ddx = stick.x - stick.ox;
        const ddy = stick.y - stick.oy;
        const m = Math.min(44, Math.hypot(ddx, ddy)) / (Math.hypot(ddx, ddy) || 1);
        ctx.beginPath();
        ctx.arc(stick.ox + ddx * m, stick.oy + ddy * m, 20, 0, Math.PI * 2);
        ctx.fill();
      }

      // countdown
      if (s.phase === "countdown") {
        const n = Math.ceil((s.startAt - serverNow()) / 1000);
        if (n !== lastCount) {
          lastCount = n;
          if (n > 0) msound("tick");
          if (n <= 0) msound("go");
        }
        ctx.fillStyle = "rgba(0,0,0,.35)";
        ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = "#fff";
        ctx.font = `bold ${Math.floor(Math.min(cw, ch) * 0.25)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(n > 0 ? String(n) : "GO!", cw / 2, ch / 2);
        ctx.font = "bold 20px system-ui, sans-serif";
        ctx.fillText(`Round ${s.round}`, cw / 2, ch / 2 - Math.min(cw, ch) * 0.2);
        ctx.textBaseline = "alphabetic";
      } else lastCount = -1;
    };
    raf = requestAnimationFrame(frame);
    const rerender = setInterval(() => force((n) => n + 1), 500);

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(rerender);
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("contextmenu", noMenu);
      socket.off("bomber:fx", onFx);
      socket.emit("bomber:input", { dx: 0, dy: 0 });
    };
  }, [myId]);

  const rw = state.roundWinner ? state.players.find((p) => p.id === state.roundWinner) : null;
  void ITEM_NAME;
  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-black">
      <canvas ref={canvasRef} className="h-full w-full touch-none" />
      {state.phase !== "over" && (
        <>
          <button
            aria-label="Drop bomb"
            className="absolute bottom-6 right-6 z-[55] flex h-20 w-20 items-center justify-center rounded-full border-2 border-border bg-primary text-4xl shadow-[3px_3px_0_0_var(--border)] active:scale-95"
            onPointerDown={(e) => {
              e.preventDefault();
              unlockAudio();
              socket.emit("bomber:bomb");
            }}
          >
            💣
          </button>
          <SongPicker className="absolute right-24 top-1 z-[55] max-w-[150px] opacity-80" />
        </>
      )}
      {state.phase === "roundover" && (
        <div className="pointer-events-none absolute inset-x-0 top-1/3 text-center font-display text-3xl text-white drop-shadow-[0_2px_0_rgba(0,0,0,.6)]">
          {state.roundWinner === "draw" || !rw ? "Draw! 🤝" : rw.id === myId ? "You won the round! 🎉" : `${rw.name} won the round!`}
        </div>
      )}
      {state.phase === "over" && (
        <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <Card className={`${card} w-full max-w-md text-center`}>
            {winner && LOSER_MEMES.length > 0 ? (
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
              <div className="text-5xl">🤝</div>
            )}
            <h2 className="mt-2 font-display text-2xl">
              {winner ? (winner.id === state.players.find((p) => p.id === myId)?.id ? "You win the match! 🏆" : `${winner.name} wins the match!`) : "It's a tie!"}
            </h2>
            <ul className="my-4 space-y-1 text-sm">
              {[...state.players].sort((a, b) => b.wins - a.wins).map((p) => (
                <li key={p.id} className="flex justify-between rounded-xl border-2 border-border px-3 py-1">
                  <span>
                    <span className="mr-2 inline-block h-3 w-3 rounded-full align-middle" style={{ background: p.color }} />
                    {p.id === myId ? "You" : p.name}
                  </span>
                  <span>{p.wins} round wins</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-center gap-2">
              <Button
                className="font-display"
                onClick={() => {
                  stopMemeSound();
                  socket.emit("bomber:again");
                }}
              >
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
