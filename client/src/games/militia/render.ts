import type { MilitiaPlayerState } from "@/types";
import { PH, PW, type MilitiaWorld } from "./engine";
import { healthItem } from "./items";
import { catSticker, crateSticker, projSticker, sticker, weaponSticker } from "./sticker";
import { weaponDef } from "./weapons";

import { SKIN_COLORS } from "./skins";
import { LAYERS, PROPS } from "./scenery";
import type { BossView } from "./engine";
export { SKIN_COLORS };

export interface Camera {
  x: number;
  y: number;
  scale: number;
}

const VIEW_H = 620;

export function makeCamera(w: MilitiaWorld, cw: number, ch: number, focusX: number, focusY: number): Camera {
  const scale = Math.max(ch / VIEW_H, cw / w.map.w, ch / w.map.h);
  const vw = cw / scale;
  const vh = ch / scale;
  const shake = w.shake > 0 ? (Math.random() - 0.5) * 14 * w.shake : 0;
  const x = Math.min(Math.max(0, w.map.w - vw), Math.max(0, focusX - vw / 2)) + shake;
  const y = Math.min(Math.max(0, w.map.h - vh), Math.max(0, focusY - vh / 2)) + shake;
  return { x, y, scale };
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** tiled parallax stickers; returns true when at least one layer is loaded (then the drawn silhouettes are skipped) */
function sceneryLayers(ctx: CanvasRenderingContext2D, mapId: string, cw: number, ch: number, camX: number): boolean {
  let any = false;
  for (const L of LAYERS) {
    const img = sticker(`/stickers/militia/bg/${mapId}/${L.name}.png`);
    if (!img) continue;
    any = true;
    const hh = ch * L.h;
    const ww = (img.naturalWidth / img.naturalHeight) * hh;
    const top = ch * L.bottom - hh;
    let x = -(((camX * L.par) % ww) + ww) % ww;
    ctx.globalAlpha = L.alpha ?? 1;
    for (; x < cw; x += ww) ctx.drawImage(img, Math.floor(x), top, Math.ceil(ww) + 1, hh);
    ctx.globalAlpha = 1;
  }
  return any;
}

function drawProps(ctx: CanvasRenderingContext2D, mapId: string, camX: number, front: boolean) {
  for (const pr of PROPS[mapId] ?? []) {
    if (!!pr.front !== front) continue;
    const img = sticker(`/stickers/militia/bg/${mapId}/props/${pr.file}`);
    if (!img) continue;
    const hh = pr.h;
    const ww = (img.naturalWidth / img.naturalHeight) * hh;
    const par = pr.par ?? 1;
    const x = pr.x + camX * (1 - par);
    ctx.save();
    ctx.translate(x, pr.y);
    if (pr.flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -ww / 2, -hh, ww, hh);
    ctx.restore();
  }
}

function background(ctx: CanvasRenderingContext2D, w: MilitiaWorld, cw: number, ch: number, cam: Camera, t: number) {
  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, w.map.sky[0]);
  g.addColorStop(1, w.map.sky[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
  const d = w.map.decor;
  const sc = sceneryLayers(ctx, w.map.id, cw, ch, cam.x * cam.scale);
  const wrap = (x: number, span: number) => ((x % span) + span) % span;

  // stars / dust for dark maps
  if (d === "space" || d === "cave" || d === "neon") {
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 70; i++) {
      const x = wrap(i * 977 - cam.x * 0.08, cw);
      const y = (i * 613) % ch;
      ctx.globalAlpha = 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2 + i));
      ctx.fillRect(x, y, 1 + (i % 3), 1 + (i % 3));
    }
    ctx.globalAlpha = 1;
  }
  // soft clouds on bright maps
  if (d === "city" || d === "roofs" || d === "islands" || d === "candy" || d === "ice" || d === "valley" || d === "finance") {
    ctx.fillStyle = "#fff";
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 7; i++) {
      const x = wrap(i * 520 + t * 12 - cam.x * 0.15, cw + 300) - 150;
      const y = 50 + ((i * 83) % (ch * 0.4));
      ctx.beginPath();
      ctx.ellipse(x, y, 90, 26, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 50, y - 14, 60, 24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // far layer silhouettes (parallax)
  const layer = (speed: number, color: string, alpha: number, draw: (x: number, i: number) => void, count: number, spacing: number) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    const span = count * spacing;
    for (let i = 0; i < count; i++) {
      const x = wrap(i * spacing - cam.x * speed, span + spacing) - spacing;
      draw(x, i);
    }
    ctx.globalAlpha = 1;
  };
  if (sc) {
    /* sticker scenery is on screen */
  } else if (d === "jurassic") {
    // glowing volcano + palm silhouettes
    const vx = cw * 0.62 - cam.x * cam.scale * 0.06;
    ctx.fillStyle = "#6b4a3a";
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(vx - 260, ch);
    ctx.lineTo(vx - 50, ch * 0.42);
    ctx.lineTo(vx + 50, ch * 0.42);
    ctx.lineTo(vx + 260, ch);
    ctx.fill();
    ctx.fillStyle = "#ff7a2f";
    ctx.globalAlpha = 0.6 + 0.2 * Math.sin(t * 3);
    ctx.beginPath();
    ctx.ellipse(vx, ch * 0.42, 52, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    layer(0.3, "#3f7d4a", 0.7, (x, i) => {
      const th = 110 + ((i * 41) % 90);
      ctx.fillRect(x + 28, ch - th, 8, th);
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.ellipse(x + 32 + (k - 2) * 20, ch - th + Math.abs(k - 2) * 8, 28, 8, (k - 2) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 12, 210);
  } else if (d === "finance") {
    // skyscraper bars with a rising chart line
    layer(0.2, "#7fc79a", 0.55, (x, i) => {
      const bh = 160 + ((i * 53) % 220);
      ctx.fillRect(x + 10, ch - bh, 60, bh);
      ctx.fillStyle = "rgba(255,255,255,.35)";
      for (let k = 0; k < bh - 20; k += 26) ctx.fillRect(x + 20, ch - bh + 12 + k, 12, 10);
      ctx.fillStyle = "#7fc79a";
    }, 14, 120);
    layer(0.4, "#2f9e63", 0.8, (x, i) => {
      ctx.beginPath();
      ctx.moveTo(x, ch - 60 - i * 12);
      ctx.lineTo(x + 140, ch - 100 - i * 12 - ((i * 37) % 50));
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#2f9e63";
      ctx.stroke();
    }, 10, 140);
  } else if (d === "road") {
    layer(0.15, "#e8a95b", 0.6, (x, i) => {
      ctx.fillRect(x + 20, ch - 150 - ((i * 31) % 80), 90, 150 + ((i * 31) % 80));
      ctx.fillRect(x + 4, ch - 160 - ((i * 31) % 80), 122, 14);
    }, 12, 220);
    layer(0.35, "#5b5b66", 0.8, (x) => {
      ctx.fillRect(x + 30, ch - 210, 8, 210);
      ctx.fillRect(x + 12, ch - 214, 46, 8);
      ctx.fillStyle = "#ffe08a";
      ctx.beginPath();
      ctx.arc(x + 14, ch - 202, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#5b5b66";
    }, 14, 300);
  } else if (d === "school") {
    layer(0.15, "#e7c9a0", 0.7, (x, i) => {
      ctx.fillRect(x + 10, ch - 300, 150, 190);
      ctx.fillStyle = "#2f6f4f";
      ctx.fillRect(x + 20, ch - 290, 130, 120);
      ctx.fillStyle = "rgba(255,255,255,.8)";
      ctx.font = "bold 16px system-ui, sans-serif";
      ctx.fillText(["A+B=C", "E=mc²", "PAPER?", "2+2=5"][i % 4], x + 34, ch - 225);
      ctx.fillStyle = "#e7c9a0";
    }, 10, 300);
    layer(0.35, "#c9a06a", 0.7, (x, i) => {
      ctx.fillRect(x + 10, ch - 90 - ((i * 17) % 30), 110, 14);
      ctx.fillRect(x + 20, ch - 76 - ((i * 17) % 30), 8, 76 + ((i * 17) % 30));
      ctx.fillRect(x + 100, ch - 76 - ((i * 17) % 30), 8, 76 + ((i * 17) % 30));
    }, 12, 230);
  } else if (d === "valley") {
    layer(0.15, "#a8dba0", 0.8, (x, i) => {
      ctx.beginPath();
      ctx.ellipse(x + 120, ch, 170, 120 + ((i * 37) % 70), 0, Math.PI, 0);
      ctx.fill();
    }, 10, 300);
    layer(0.3, "#8ccf86", 0.9, (x, i) => {
      ctx.beginPath();
      ctx.ellipse(x + 80, ch, 120, 70 + ((i * 29) % 40), 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = i % 2 ? "#ff9ecb" : "#fff27a";
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.arc(x + 30 + k * 30, ch - 20 - ((k * 13) % 30), 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#8ccf86";
    }, 12, 190);
  } else if (d === "city" || d === "roofs" || d === "neon") {
    const neon = d === "neon";
    layer(0.25, neon ? "#1d1850" : "#9d8fd6", 0.55, (x, i) => {
      const bh = 120 + ((i * 53) % 150);
      ctx.fillRect(x, ch - bh, 70, bh);
      if (neon) {
        ctx.fillStyle = i % 2 ? "#FF5FD2" : "#7FE3FF";
        for (let k = 0; k < 4; k++) ctx.fillRect(x + 10, ch - bh + 14 + k * 26, 8, 4);
        ctx.fillStyle = "#1d1850";
      }
    }, 14, 120);
  } else if (d === "cave") {
    layer(0.2, "#1f1736", 0.8, (x, i) => {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 70, 0);
      ctx.lineTo(x + 35, 70 + ((i * 41) % 120));
      ctx.fill();
    }, 12, 140);
  } else if (d === "islands") {
    layer(0.18, "#9bd6a8", 0.6, (x, i) => {
      ctx.beginPath();
      ctx.ellipse(x + 60, ch * 0.62 + ((i * 37) % 80), 80, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }, 10, 220);
  } else if (d === "candy") {
    layer(0.2, "#ffb3d6", 0.7, (x, i) => {
      ctx.beginPath();
      ctx.arc(x + 40, ch - 40, 50 + ((i * 17) % 40), Math.PI, 0);
      ctx.fill();
    }, 12, 170);
  } else if (d === "ice") {
    layer(0.18, "#b5d6f0", 0.7, (x, i) => {
      const mh = 140 + ((i * 47) % 150);
      ctx.beginPath();
      ctx.moveTo(x, ch);
      ctx.lineTo(x + 110, ch - mh);
      ctx.lineTo(x + 220, ch);
      ctx.fill();
    }, 10, 260);
  } else if (d === "space") {
    ctx.fillStyle = "#6f7fe0";
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(cw * 0.78 - cam.x * 0.03, ch * 0.28, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawDemon(ctx: CanvasRenderingContext2D, b: BossView, t: number) {
  const d = b.demon;
  const r = d.r;
  ctx.save();
  ctx.translate(b.x, b.y + Math.sin(t * 2.2) * 5);
  if (b.face < 0) ctx.scale(-1, 1);
  const img = sticker(`/stickers/militia/demons/${d.id}.png`);
  if (b.dash) {
    ctx.fillStyle = "rgba(255,60,90,.25)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // shadow glow
  const g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.7);
  g.addColorStop(0, `${d.accent}66`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
  ctx.fill();
  if (img) {
    const hh = r * 2.6;
    const ww = (img.naturalWidth / img.naturalHeight) * hh;
    ctx.drawImage(img, -ww / 2, -hh / 2, ww, hh);
  } else {
    // wings
    ctx.fillStyle = d.color;
    for (const s of [-1, 1]) {
      const flap = Math.sin(t * 7) * 0.25;
      ctx.beginPath();
      ctx.moveTo(s * r * 0.5, -r * 0.1);
      ctx.quadraticCurveTo(s * r * 1.9, -r * (0.9 + flap), s * r * 1.6, r * 0.5);
      ctx.quadraticCurveTo(s * r * 1.1, r * 0.1, s * r * 0.5, r * 0.3);
      ctx.fill();
    }
    // horns
    ctx.fillStyle = d.accent;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.35, -r * 0.8);
      ctx.lineTo(s * r * 0.75, -r * 1.5);
      ctx.lineTo(s * r * 0.8, -r * 0.6);
      ctx.fill();
    }
    // body
    ctx.fillStyle = d.color;
    ctx.strokeStyle = "#1a1030";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // eyes
    ctx.fillStyle = d.accent;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * r * 0.38, -r * 0.15, r * 0.2, r * 0.13, s * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#1a1030";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * r * 0.4 + r * 0.05, -r * 0.15, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
    // mouth + fangs
    ctx.fillStyle = "#1a1030";
    ctx.beginPath();
    ctx.ellipse(0, r * 0.38, r * 0.45, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.25, r * 0.25);
      ctx.lineTo(s * r * 0.35, r * 0.5);
      ctx.lineTo(s * r * 0.12, r * 0.3);
      ctx.fill();
    }
  }
  if (b.flash > 0) {
    ctx.globalAlpha = b.flash * 5;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawBossFx(ctx: CanvasRenderingContext2D, w: MilitiaWorld, t: number) {
  const fx = w.fx;
  // warnings
  for (const te of fx.teles) {
    const k = (fx.time - te.from) / (te.until - te.from);
    ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 16));
    ctx.strokeStyle = te.color;
    ctx.fillStyle = te.color;
    if (te.kind === "line") {
      ctx.lineWidth = 3 + k * 8;
      ctx.beginPath();
      ctx.moveTo(te.x, te.y);
      ctx.lineTo(te.x2, te.y2);
      ctx.stroke();
    } else if (te.kind === "ring") {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(te.x, te.y, te.r * (0.5 + k), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillRect(te.x - 10, 0, 20, w.map.h);
      ctx.globalAlpha *= 1.4;
      ctx.font = "bold 22px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("⚠", te.x, 60 + k * 30);
    }
  }
  ctx.globalAlpha = 1;
  // beams
  for (const b of fx.beams) {
    const len = 1800;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.a);
    ctx.fillStyle = `${b.color}55`;
    ctx.fillRect(0, -26, len, 52);
    ctx.fillStyle = b.color;
    ctx.fillRect(0, -9, len, 18);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, -3, len, 6);
    ctx.restore();
  }
  // shots
  for (const s of fx.shots) {
    ctx.fillStyle = `${s.color}55`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(s.x - s.r * 0.25, s.y - s.r * 0.25, s.r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** top-of-screen demon health bar (partner mode) */
export function drawBossBar(ctx: CanvasRenderingContext2D, w: MilitiaWorld, cw: number) {
  const b = w.boss;
  if (!b) return;
  const bw = Math.min(520, cw - 40);
  const x = (cw - bw) / 2;
  const y = 44;
  ctx.fillStyle = "rgba(20,10,35,.75)";
  ctx.fillRect(x - 4, y - 4, bw + 8, 30);
  ctx.fillStyle = "#3a2650";
  ctx.fillRect(x, y, bw, 14);
  const k = Math.max(0, b.hp / b.max);
  ctx.fillStyle = k > 0.5 ? b.demon.accent : "#ff5470";
  ctx.fillRect(x, y, bw * k, 14);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.fillText(`${b.demon.emoji} ${b.demon.name}  ${Math.ceil(b.hp)} / ${b.max}${k < 0.5 ? "  🔥 ENRAGED" : ""}`, cw / 2, y + 24);
}

function drawCat(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, aim: number, weapon: string, jet: boolean, label: string, hp: number, me: boolean, vx: number, grounded: boolean, t: number, quad: boolean, spin: number, showTag = true) {
  const face = Math.cos(aim) >= 0 ? 1 : -1;
  const skin = Math.max(0, SKIN_COLORS.indexOf(color));
  const run = grounded ? Math.min(1, Math.abs(vx) / 300) : 0;
  const bob = run * Math.abs(Math.sin(t * 14)) * 2.5;
  const tilt = Math.max(-0.16, Math.min(0.16, vx / 1800)) + (jet ? 0.04 * face : 0);
  const img = catSticker(skin);

  if (quad) {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 10);
    ctx.fillStyle = "#c9a7ff";
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (jet) {
    const l = 16 + Math.random() * 10;
    const gr = ctx.createLinearGradient(0, y + PH / 2, 0, y + PH / 2 + l);
    gr.addColorStop(0, "#FFE28A");
    gr.addColorStop(1, "rgba(255,120,60,0)");
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(x - 7, y + PH / 2 - 4);
    ctx.lineTo(x + 7, y + PH / 2 - 4);
    ctx.lineTo(x, y + PH / 2 + l);
    ctx.fill();
  }
  // shadow
  ctx.fillStyle = "rgba(0,0,0,.18)";
  ctx.beginPath();
  ctx.ellipse(x, y + PH / 2 + 1, 13, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y + PH / 2 - bob);
  ctx.rotate(tilt);
  ctx.translate(0, -PH / 2);
  if (img) {
    // sticker characters face right; flip when aiming left
    const h = PH + 22;
    const wImg = (img.naturalWidth / img.naturalHeight) * h;
    ctx.save();
    ctx.scale(face, 1);
    ctx.drawImage(img, -wImg / 2, PH / 2 - h + 2, wImg, h);
    ctx.restore();
  } else {
    // jetpack
    ctx.fillStyle = "#6b6b86";
    ctx.beginPath();
    ctx.roundRect(-face * 16, -12, 9, 22, 3);
    ctx.fill();
    // body
    ctx.fillStyle = color;
    ctx.strokeStyle = "#3b2f4a";
    ctx.lineWidth = 2.5;
    rr(ctx, -PW / 2, -PH / 2 + 6, PW, PH - 6, 9);
    ctx.fill();
    ctx.stroke();
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * 12, -PH / 2 + 8);
      ctx.lineTo(sx * 10, -PH / 2 - 6);
      ctx.lineTo(sx * 1, -PH / 2 + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = "#3b2f4a";
    ctx.beginPath();
    ctx.arc(face * 4, -10, 2.6, 0, Math.PI * 2);
    ctx.arc(face * 11, -10, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // gun (sticker or drawn), pivoting around the shoulder
  ctx.save();
  ctx.translate(x, y - 2);
  ctx.rotate(aim);
  if (face < 0) ctx.scale(1, -1);
  const len = weapon === "sniper" ? 44 : weapon === "rocket" ? 42 : weapon === "minigun" ? 40 : weapon === "shotgun" ? 36 : weapon === "flame" ? 34 : weapon === "pistol" ? 22 : 30;
  const gs = weaponSticker(weapon);
  if (gs) {
    const gh = Math.max(14, len * 0.55);
    const gw = (gs.naturalWidth / gs.naturalHeight) * gh;
    ctx.drawImage(gs, 2, -gh / 2, gw, gh);
  } else {
    ctx.fillStyle = "#3b3b52";
    rr(ctx, 4, -4, len, 8, 2);
    ctx.fill();
    ctx.fillStyle = "#8c8cab";
    ctx.fillRect(4 + len - 6, -3, 6, 6);
    if (weapon === "minigun") {
      ctx.fillStyle = "#5b5b78";
      for (let k = 0; k < 3; k++) ctx.fillRect(10 + ((k + spin * 6 + t * spin * 30) % 3) * 8, -6, 3, 12);
    }
    if (weapon === "rocket") {
      ctx.fillStyle = "#ff6b6b";
      ctx.fillRect(4 + len - 4, -6, 6, 12);
    }
    if (weapon === "flame") {
      ctx.fillStyle = "#ff9d4d";
      ctx.fillRect(4 + len - 8, -6, 8, 12);
    }
  }
  ctx.restore();

  // name + hp
  if (!showTag) return;
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.strokeStyle = "rgba(40,30,60,.7)";
  ctx.lineWidth = 3;
  ctx.fillStyle = "#fff";
  ctx.strokeText(label, x, y - PH / 2 - 24);
  ctx.fillText(label, x, y - PH / 2 - 24);
  ctx.fillStyle = "rgba(0,0,0,.4)";
  ctx.fillRect(x - 18, y - PH / 2 - 18, 36, 5);
  ctx.fillStyle = hp > 50 ? "#7be29b" : hp > 25 ? "#ffd36b" : "#ff6b8b";
  ctx.fillRect(x - 18, y - PH / 2 - 18, 36 * Math.max(0, hp / 100), 5);
  void me;
}

export function drawWorld(ctx: CanvasRenderingContext2D, w: MilitiaWorld, cw: number, ch: number, cam: Camera, t: number, myColor: string, myName: string) {
  background(ctx, w, cw, ch, cam, t);
  ctx.save();
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);

  drawProps(ctx, w.map.id, cam.x, false);

  // solids (optionally textured with bg/<map>/ground.png)
  const groundImg = sticker(`/stickers/militia/bg/${w.map.id}/ground.png`);
  const groundPat = groundImg ? ctx.createPattern(groundImg, "repeat") : null;
  for (const [x, y, sw, sh] of w.map.solids) {
    ctx.fillStyle = w.map.solid;
    ctx.fillRect(x, y, sw, sh);
    if (groundPat) {
      ctx.fillStyle = groundPat;
      ctx.fillRect(x, y, sw, sh);
    }
    ctx.fillStyle = w.map.edge;
    ctx.fillRect(x, y, sw, Math.min(8, sh));
    ctx.fillStyle = "rgba(0,0,0,.12)";
    ctx.fillRect(x, y + Math.min(8, sh), sw, sh > 30 ? 6 : 0);
  }

  // lava / thorns
  for (const [x, y, hw, hh] of w.map.hazards) {
    if (w.map.hazardKind === "thorns") {
      ctx.fillStyle = "#4e9a4a";
      for (let k = 0; k < hw; k += 14) {
        ctx.beginPath();
        ctx.moveTo(x + k, y + hh);
        ctx.lineTo(x + k + 7, y + 2 + ((k * 7) % 9));
        ctx.lineTo(x + k + 14, y + hh);
        ctx.fill();
      }
      ctx.fillStyle = "#ff6fae";
      for (let k = 10; k < hw; k += 36) {
        ctx.beginPath();
        ctx.arc(x + k, y + 6, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (w.map.hazardKind === "ink") {
      ctx.fillStyle = "#23236b";
      ctx.fillRect(x, y, hw, hh);
      ctx.fillStyle = "#4b4bd1";
      for (let k = 0; k < hw; k += 34) {
        ctx.beginPath();
        ctx.arc(x + k + 14, y + 4 + 3 * Math.sin(t * 3 + k), 6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const g2 = ctx.createLinearGradient(0, y, 0, y + hh);
      g2.addColorStop(0, "#ffd34a");
      g2.addColorStop(1, "#e8431f");
      ctx.fillStyle = g2;
      ctx.fillRect(x, y, hw, hh);
      ctx.fillStyle = "rgba(255,255,255,.55)";
      for (let k = 0; k < hw; k += 46) ctx.fillRect(x + k + 10 * Math.sin(t * 2 + k), y + 3 + 3 * Math.sin(t * 3 + k), 22, 3);
      ctx.fillStyle = "#ffb347";
      for (let k = 0; k < hw; k += 90) {
        const by = y - 6 - 10 * Math.abs(Math.sin(t * 2 + k));
        ctx.beginPath();
        ctx.arc(x + k + 30, by, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ice sheen
  for (const [x, y, iw] of w.map.ice) {
    ctx.fillStyle = "rgba(190,235,255,.75)";
    ctx.fillRect(x, y, iw, 6);
    ctx.fillStyle = "rgba(255,255,255,.9)";
    for (let k = 0; k < iw; k += 90) ctx.fillRect(x + k + ((k * 7) % 30), y + 1, 26, 2);
  }

  // jump pads
  for (const [px, py, pw] of w.map.pads) {
    const squash = 3 + 2 * Math.sin(t * 6);
    ctx.fillStyle = "#3b2f4a";
    ctx.fillRect(px - pw / 2 - 2, py - 4, pw + 4, 4);
    ctx.fillStyle = "#7FE3FF";
    rr(ctx, px - pw / 2, py - 8 - squash, pw, 6 + squash, 4);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("▲", px, py - 11 - squash * 0.5 - 2 * Math.abs(Math.sin(t * 4)));
  }

  // portals
  for (const [x1, y1, x2, y2] of w.map.portals) {
    for (const [i, [px, py]] of ([[x1, y1], [x2, y2]] as [number, number][]).entries()) {
      const hue = i ? "#FF9DE0" : "#7FE3FF";
      for (let r = 0; r < 3; r++) {
        ctx.strokeStyle = hue;
        ctx.globalAlpha = 0.85 - r * 0.22;
        ctx.lineWidth = 4 - r;
        ctx.beginPath();
        ctx.ellipse(px, py, 15 + r * 4, 30 + r * 3, 0, t * (2 + r) , t * (2 + r) + Math.PI * 1.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = hue;
      ctx.beginPath();
      ctx.ellipse(px, py, 14, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // crates
  for (const c of w.crates) {
    const pos = w.map.crates[c.id];
    if (!pos || c.taken) continue;
    const bob = Math.sin(t * 3 + c.id) * 3;
    const cx = pos[0];
    const cy = pos[1] + bob;
    // glow
    ctx.globalAlpha = 0.25 + 0.1 * Math.sin(t * 4 + c.id);
    ctx.fillStyle = c.weapon === "health" ? "#7be29b" : c.weapon === "quad" ? "#c9a7ff" : "#FFE28A";
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    const item = c.weapon === "health" ? healthItem(c.variant) : null;
    const st = item
      ? sticker(`/stickers/militia/crates/health/${item.id}.png`) ?? crateSticker("health")
      : crateSticker(c.weapon) ?? (c.weapon !== "quad" ? weaponSticker(c.weapon) : null);
    if (st) {
      const hh = 30;
      ctx.drawImage(st, cx - ((st.naturalWidth / st.naturalHeight) * hh) / 2, cy - hh / 2, (st.naturalWidth / st.naturalHeight) * hh, hh);
      if (item) {
        ctx.font = "bold 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(40,30,60,.8)";
        ctx.lineWidth = 3;
        ctx.strokeText(item.name, cx, cy + 26);
        ctx.fillStyle = "#fff";
        ctx.fillText(item.name, cx, cy + 26);
      }
      continue;
    }
    ctx.fillStyle = c.weapon === "health" ? "#E9FFF0" : c.weapon === "quad" ? "#F1E6FF" : "#FFF3C4";
    ctx.strokeStyle = "#3b2f4a";
    ctx.lineWidth = 2.5;
    rr(ctx, cx - 14, cy - 14, 28, 28, 6);
    ctx.fill();
    ctx.stroke();
    ctx.font = "16px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#3b2f4a";
    const icon = c.weapon === "health" ? "❤️" : c.weapon === "quad" ? "✖2" : weaponDef(c.weapon).emoji;
    ctx.fillText(icon, cx, cy + 6);
  }

  // peers
  for (const p of w.peers.values()) {
    if (!p.alive) continue;
    drawCat(ctx, p.rx, p.ry, p.color, p.aim, p.w, !!p.jet, p.name, p.hp, false, p.vx, Math.abs(p.vy) < 30, t, false, 0);
  }
  if (w.alive) drawCat(ctx, w.x, w.y, myColor, w.aim, w.weapon, w.jetting, myName, w.hp, true, w.vx, w.grounded, t, w.quad > 0, w.spin);

  // projectiles
  for (const p of w.proj) {
    const ps = projSticker(p.w);
    if (ps && (p.w === "rocket" || p.w === "grenade")) {
      const a = p.w === "rocket" ? Math.atan2(p.vy, p.vx) : p.age * 8;
      const hh = p.w === "rocket" ? 18 : 16;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      ctx.drawImage(ps, -((ps.naturalWidth / ps.naturalHeight) * hh) / 2, -hh / 2, (ps.naturalWidth / ps.naturalHeight) * hh, hh);
      ctx.restore();
      continue;
    }
    if (p.w === "flame") {
      const k = p.age / p.life;
      ctx.globalAlpha = 0.85 * (1 - k);
      ctx.fillStyle = k < 0.4 ? "#FFE28A" : k < 0.75 ? "#FF9D4D" : "#FF5A4D";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 + k * 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    if (p.w === "grenade") {
      ctx.fillStyle = "#3b3b52";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.age % 0.3 < 0.15 ? "#ff6b6b" : "#ffd36b";
      ctx.fillRect(p.x - 2, p.y - 9, 4, 4);
    } else if (p.w === "rocket") {
      const a = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      ctx.fillStyle = "#FFB04D";
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(-8, -4);
      ctx.lineTo(-8, 4);
      ctx.fill();
      ctx.fillStyle = "#e9e9f5";
      rr(ctx, -8, -4, 18, 8, 4);
      ctx.fill();
      ctx.restore();
    } else {
      const a = Math.atan2(p.vy, p.vx);
      const l = p.w === "sniper" ? 34 : 14;
      ctx.strokeStyle = p.w === "sniper" ? "#fff" : "#FFE28A";
      ctx.lineWidth = p.w === "sniper" ? 3 : 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x - Math.cos(a) * l, p.y - Math.sin(a) * l);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }

  // particles
  for (const p of w.parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // floating damage numbers
  ctx.font = "bold 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  for (const f of w.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 2);
    ctx.strokeStyle = "rgba(40,30,60,.8)";
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  if (w.boss && w.boss.hp > 0) {
    drawDemon(ctx, w.boss, t);
    drawBossFx(ctx, w, t);
  }
  drawProps(ctx, w.map.id, cam.x, true);
  ctx.restore();

  // low health pulse
  if (w.alive && w.hp > 0 && w.hp <= 30) {
    const pulse = 0.12 + 0.1 * Math.sin(t * 6);
    const vg = ctx.createRadialGradient(cw / 2, ch / 2, ch * 0.35, cw / 2, ch / 2, ch * 0.85);
    vg.addColorStop(0, "rgba(255,40,80,0)");
    vg.addColorStop(1, `rgba(255,40,80,${0.35 + pulse})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, cw, ch);
  }
  if (w.flash > 0) {
    ctx.fillStyle = `rgba(255,80,110,${Math.min(0.35, w.flash)})`;
    ctx.fillRect(0, 0, cw, ch);
  }
}

export interface HudInfo {
  players: MilitiaPlayerState[];
  myId: string;
  timeLeft: number;
  target: number;
  coop?: boolean;
  feed: { text: string; at: number }[];
  respawnIn: number;
  touch: boolean;
  countdown: number;
  banner: { text: string; at: number } | null;
  quadLeft: number;
}

export function drawHud(ctx: CanvasRenderingContext2D, w: MilitiaWorld, cw: number, ch: number, hud: HudInfo, now: number) {
  ctx.textAlign = "left";
  ctx.font = "bold 14px system-ui, sans-serif";
  // scoreboard
  const rows = [...hud.players].sort((a, b) => b.kills - a.kills);
  rows.forEach((p, i) => {
    const y = 14 + i * 22;
    ctx.fillStyle = "rgba(30,20,50,.55)";
    ctx.fillRect(10, y, 170, 19);
    ctx.fillStyle = p.color;
    ctx.fillRect(10, y, 6, 19);
    ctx.fillStyle = "#fff";
    ctx.fillText(`${p.id === hud.myId ? "You" : p.name}`.slice(0, 12), 22, y + 14);
    ctx.textAlign = "right";
    ctx.fillText(hud.coop ? `${p.kills} dmg` : `${p.kills}/${hud.target}`, 174, y + 14);
    ctx.textAlign = "left";
  });
  // timer
  const m = Math.floor(Math.max(0, hud.timeLeft) / 60);
  const s = Math.floor(Math.max(0, hud.timeLeft) % 60);
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(30,20,50,.55)";
  ctx.fillRect(cw / 2 - 40, 10, 80, 26);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.fillText(`${m}:${String(s).padStart(2, "0")}`, cw / 2, 30);

  // kill feed
  ctx.textAlign = "right";
  ctx.font = "bold 13px system-ui, sans-serif";
  hud.feed.filter((f) => now - f.at < 5000).slice(-5).forEach((f, i) => {
    ctx.fillStyle = "rgba(30,20,50,.6)";
    const tw = ctx.measureText(f.text).width + 14;
    ctx.fillRect(cw - 10 - tw, 54 + i * 22, tw, 19);
    ctx.fillStyle = "#fff";
    ctx.fillText(f.text, cw - 17, 68 + i * 22);
  });

  // minimap
  {
    const mw = 150;
    const mh = Math.max(50, (mw * w.map.h) / w.map.w);
    const mx = 10;
    const my = 20 + rows.length * 22 + 6;
    const k = mw / w.map.w;
    ctx.fillStyle = "rgba(30,20,50,.5)";
    ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = "rgba(255,255,255,.55)";
    for (const [x, y, sw, sh] of w.map.solids) ctx.fillRect(mx + x * k, my + y * k, Math.max(1, sw * k), Math.max(1.5, sh * k));
    ctx.fillStyle = "#7FE3FF";
    for (const [x, y] of w.map.portals.flatMap(([a, b, c2, d2]) => [[a, b], [c2, d2]])) ctx.fillRect(mx + x * k - 1, my + y * k - 3, 3, 6);
    ctx.fillStyle = "#FFE28A";
    for (const c of w.crates) {
      const p = w.map.crates[c.id];
      if (p && !c.taken) ctx.fillRect(mx + p[0] * k - 1.5, my + p[1] * k - 1.5, 3, 3);
    }
    for (const p of w.peers.values()) {
      if (!p.alive) continue;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(mx + p.rx * k, my + p.ry * k, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (w.alive) {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(mx + w.x * k, my + w.y * k, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // kill-streak banner
  if (hud.banner && now - hud.banner.at < 1800) {
    const age = (now - hud.banner.at) / 1800;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - age) * 2);
    ctx.textAlign = "center";
    ctx.font = `bold ${Math.round(40 + 14 * Math.max(0, 0.25 - age) * 4)}px system-ui, sans-serif`;
    ctx.strokeStyle = "#3b2f4a";
    ctx.lineWidth = 7;
    ctx.fillStyle = "#FFE28A";
    ctx.strokeText(hud.banner.text, cw / 2, ch * 0.28);
    ctx.fillText(hud.banner.text, cw / 2, ch * 0.28);
    ctx.restore();
  }
  if (hud.quadLeft > 0) {
    ctx.textAlign = "center";
    ctx.font = "bold 14px system-ui, sans-serif";
    ctx.fillStyle = "#c9a7ff";
    ctx.fillText(`✖2 DAMAGE ${hud.quadLeft.toFixed(0)}s`, cw / 2, ch - 62);
  }

  // bars (bottom centre)
  const bx = cw / 2 - 110;
  const by = ch - (hud.touch ? 34 : 40);
  ctx.fillStyle = "rgba(30,20,50,.55)";
  ctx.fillRect(bx - 6, by - 8, 232, 44);
  ctx.fillStyle = "#3a2d4d";
  ctx.fillRect(bx, by - 2, 220, 8);
  ctx.fillStyle = w.hp > 50 ? "#7be29b" : w.hp > 25 ? "#ffd36b" : "#ff6b8b";
  ctx.fillRect(bx, by - 2, 220 * Math.max(0, w.hp / 100), 8);
  ctx.fillStyle = "#3a2d4d";
  ctx.fillRect(bx, by + 10, 220, 6);
  ctx.fillStyle = "#7FE3FF";
  ctx.fillRect(bx, by + 10, 220 * w.fuel, 6);
  const d = weaponDef(w.weapon);
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff";
  ctx.font = "bold 13px system-ui, sans-serif";
  const ammo = w.reloadT > 0 ? "reloading…" : `${w.ammo[w.weapon] ?? 0}/${d.mag}`;
  ctx.fillText(`${d.emoji} ${d.name}  ${ammo}   💣 ${w.grenades}`, bx, by + 30);

  if (hud.countdown > 0) {
    ctx.textAlign = "center";
    ctx.font = "bold 90px system-ui, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#3b2f4a";
    ctx.lineWidth = 8;
    ctx.strokeText(String(hud.countdown), cw / 2, ch / 2);
    ctx.fillText(String(hud.countdown), cw / 2, ch / 2);
  }
  if (!w.alive && hud.respawnIn > 0) {
    ctx.textAlign = "center";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#3b2f4a";
    ctx.lineWidth = 5;
    const t = `Respawn in ${hud.respawnIn}…`;
    ctx.strokeText(t, cw / 2, ch / 2);
    ctx.fillText(t, cw / 2, ch / 2);
  }
}

/* ---------- touch controls ---------- */

export const STICK_R = 64;
export interface StickState {
  id: number;
  x: number;
  y: number;
}
export interface TouchButton {
  id: "swap" | "grenade" | "reload";
  x: number;
  y: number;
  r: number;
  label: string;
}

export const leftCentre = (_cw: number, ch: number) => ({ x: 110, y: ch - 110 });
export const rightCentre = (cw: number, ch: number) => ({ x: cw - 110, y: ch - 110 });
export const touchButtons = (cw: number, ch: number): TouchButton[] => [
  { id: "grenade", x: cw - 215, y: ch - 150, r: 30, label: "💣" },
  { id: "swap", x: cw - 130, y: ch - 235, r: 30, label: "🔁" },
  { id: "reload", x: 80, y: ch - 235, r: 28, label: "⟳" },
];

export function drawSticks(ctx: CanvasRenderingContext2D, cw: number, ch: number, left: StickState | null, right: StickState | null, aimMag: number) {
  const draw = (c: { x: number; y: number }, s: StickState | null, hot: boolean) => {
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.strokeStyle = "rgba(255,255,255,.65)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, STICK_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const dx = s ? Math.max(-STICK_R, Math.min(STICK_R, s.x - c.x)) : 0;
    const dy = s ? Math.max(-STICK_R, Math.min(STICK_R, s.y - c.y)) : 0;
    const m = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, STICK_R / m);
    ctx.fillStyle = hot ? "rgba(255,120,150,.9)" : "rgba(255,255,255,.7)";
    ctx.beginPath();
    ctx.arc(c.x + dx * k, c.y + dy * k, 26, 0, Math.PI * 2);
    ctx.fill();
  };
  draw(leftCentre(cw, ch), left, false);
  draw(rightCentre(cw, ch), right, aimMag > 0.6);
  for (const b of touchButtons(cw, ch)) {
    ctx.fillStyle = "rgba(255,255,255,.28)";
    ctx.strokeStyle = "rgba(255,255,255,.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(b.label, b.x, b.y + 8);
  }
}

/** draws one character (sticker or fallback cat) for the colour picker */
export function drawCharacterPreview(ctx: CanvasRenderingContext2D, w: number, h: number, skin: number, t: number) {
  ctx.clearRect(0, 0, w, h);
  drawCat(ctx, w / 2, h - 40, SKIN_COLORS[skin] ?? SKIN_COLORS[0], 0.15, "smg", false, "", 100, false, 0, true, t, false, 0, false);
}
