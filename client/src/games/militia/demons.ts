/**
 * Partner mode demons. Every map has its own demon with its own special powers.
 * Optional sticker per demon: client/public/stickers/militia/demons/<id>.png  (drawn demon is used if missing)
 *
 * moves:
 *   aimed  triple shot at you          fan    wide spread of shots        ring   bullets in every direction
 *   rain   things fall from the sky    dash   charges at you              blink  teleports next to you
 *   laser  sweeping beam               web    slowing goo/web orbs
 */
export type MoveId = "aimed" | "fan" | "ring" | "rain" | "dash" | "blink" | "laser" | "web";

export interface DemonDef {
  id: string;
  name: string;
  emoji: string;
  /** one line shown in the lobby */
  power: string;
  color: string;
  accent: string;
  shot: string;
  /** body radius in world px (also the hit circle) */
  r: number;
  speed: number;
  moves: MoveId[];
}

export const DEMONS: Record<string, DemonDef> = {
  "shadow-imp": { id: "shadow-imp", name: "Shadow Imp", emoji: "😈", power: "Blinks next to you, charges and spits triple shots", color: "#4b2f7a", accent: "#ff5fd2", shot: "#c36bff", r: 46, speed: 150, moves: ["blink", "aimed", "dash", "aimed"] },
  gargoyle: { id: "gargoyle", name: "Rooftop Gargoyle", emoji: "🗿", power: "Rains rocks from the sky and dive-bombs you", color: "#6b7280", accent: "#facc15", shot: "#9ca3af", r: 54, speed: 140, moves: ["rain", "dash", "fan", "rain"] },
  "web-widow": { id: "web-widow", name: "Web Widow", emoji: "🕷️", power: "Sticky webs slow you down, then ring blasts", color: "#2a2438", accent: "#e879f9", shot: "#d8b4fe", r: 50, speed: 130, moves: ["web", "ring", "web", "fan"] },
  "void-eye": { id: "void-eye", name: "Void Eye", emoji: "👁️", power: "A sweeping death laser. Jump over it!", color: "#312e81", accent: "#67e8f9", shot: "#a5f3fc", r: 52, speed: 110, moves: ["laser", "ring", "aimed", "laser"] },
  "neon-phantom": { id: "neon-phantom", name: "Neon Phantom", emoji: "👻", power: "Phases around the docks, neon rings and storms", color: "#1e1b4b", accent: "#22d3ee", shot: "#f472b6", r: 48, speed: 160, moves: ["blink", "ring", "rain", "blink", "fan"] },
  "storm-djinn": { id: "storm-djinn", name: "Storm Djinn", emoji: "🌩️", power: "Lightning rain and fast shots", color: "#3b82f6", accent: "#fde047", shot: "#fde047", r: 52, speed: 170, moves: ["rain", "aimed", "dash", "rain", "fan"] },
  "sugar-fiend": { id: "sugar-fiend", name: "Sugar Fiend", emoji: "🍬", power: "Sticky goo slows you, candy rings", color: "#f472b6", accent: "#ffffff", shot: "#fb7185", r: 50, speed: 135, moves: ["web", "ring", "fan", "web"] },
  "lava-rex": { id: "lava-rex", name: "Lava Rex", emoji: "🦖", power: "Meteor rain, charging stomps and fire rings", color: "#b45309", accent: "#f97316", shot: "#fb923c", r: 62, speed: 125, moves: ["rain", "dash", "ring", "dash", "fan"] },
  "thorn-queen": { id: "thorn-queen", name: "Thorn Queen", emoji: "🥀", power: "Thorn rings, petal rain and slowing vines", color: "#be185d", accent: "#86efac", shot: "#f9a8d4", r: 50, speed: 140, moves: ["ring", "rain", "web", "fan"] },
  "frost-wraith": { id: "frost-wraith", name: "Frost Wraith", emoji: "🥶", power: "Freezing orbs, ice laser and blinks", color: "#38bdf8", accent: "#e0f2fe", shot: "#bae6fd", r: 52, speed: 150, moves: ["web", "laser", "blink", "aimed"] },
  "bhagoda-baron": { id: "bhagoda-baron", name: "Nirmala Tai", emoji: "🍾", power: "Escapes abroad (blinks), showers cash and bounces cheques", color: "#7c2d12", accent: "#facc15", shot: "#fde047", r: 52, speed: 150, moves: ["blink", "rain", "ring", "aimed", "blink"] },
  "petrol-rakshas": { id: "petrol-rakshas", name: "Nitin Gadbadi", emoji: "⛽", power: "Charges like a runaway truck, fuel-jet laser and burning drops", color: "#b91c1c", accent: "#fb923c", shot: "#f97316", r: 60, speed: 130, moves: ["dash", "laser", "rain", "ring", "dash"] },
  "paper-leak-pandit": { id: "paper-leak-pandit", name: "Paper Leak Pandit", emoji: "📄", power: "Paper darts, falling question papers and slowing ink", color: "#1d4ed8", accent: "#f8fafc", shot: "#e2e8f0", r: 50, speed: 145, moves: ["fan", "rain", "web", "aimed", "fan"] },
};

export const MAP_DEMON: Record<string, string> = {
  alley: "shadow-imp", roofs: "gargoyle", cave: "web-widow", station: "void-eye", docks: "neon-phantom",
  islands: "storm-djinn", candy: "sugar-fiend", jurassic: "lava-rex", valley: "thorn-queen", peak: "frost-wraith",
  dalal: "bhagoda-baron", highway: "petrol-rakshas", school: "paper-leak-pandit",
};

export const demonFor = (kind: string): DemonDef => DEMONS[kind] ?? DEMONS["shadow-imp"];
