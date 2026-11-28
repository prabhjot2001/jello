export const BOMBER_W = 15;
export const BOMBER_H = 13;

export interface BomberSettings {
  /** round wins needed to take the match */
  wins: number;
  /** cosmetic arena theme (0 candy, 1 jungle, 2 night) */
  theme: number;
}

export interface BomberPlayerState {
  id: string;
  name: string;
  color: string;
  ready: boolean;
  /** cell units, centre of a cell is an integer */
  x: number;
  y: number;
  /** -1 left, 1 right */
  face: number;
  alive: boolean;
  maxBombs: number;
  range: number;
  speed: number;
  shield: boolean;
  wins: number;
}

export interface BomberBomb {
  id: number;
  x: number;
  y: number;
  owner: string;
  /** server time (ms) when it explodes */
  fuseAt: number;
}

export type BomberItemKind = "bomb" | "fire" | "speed" | "shield";

export interface BomberItem {
  x: number;
  y: number;
  kind: BomberItemKind;
}

export interface BomberState {
  phase: "lobby" | "countdown" | "play" | "roundover" | "over";
  settings: BomberSettings;
  players: BomberPlayerState[];
  /** BOMBER_W * BOMBER_H digits: 0 floor, 1 wall, 2 soft block */
  grid: string;
  bombs: BomberBomb[];
  flames: { x: number; y: number }[];
  items: BomberItem[];
  round: number;
  startAt: number;
  /** player id, "draw" or null while the round runs */
  roundWinner: string | null;
  winnerId: string | null;
  memeSeed: number;
  /** server time (ms) of this snapshot */
  now: number;
}

export interface BomberFx {
  kind: "place" | "boom" | "item" | "die" | "shield";
  x: number;
  y: number;
}
