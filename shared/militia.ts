export interface MilitiaSettings {
  map: string;
  kills: number; // kills needed to win
  minutes: number; // match length
  /** partner mode: players team up against a demon instead of fighting each other */
  coop: boolean;
}

export interface MilitiaMapInfo {
  id: string;
  name: string;
  emoji: string;
}

export interface MilitiaPlayerState {
  id: string;
  name: string;
  color: string;
  kills: number;
  deaths: number;
  hp: number;
  alive: boolean;
  respawnAt: number;
  spawn: number;
  ready: boolean;
}

export interface MilitiaCrate {
  id: number;
  weapon: string;
  taken: boolean;
  by: string | null;
  /** random number picked by the server each time the crate respawns (selects the health item picture) */
  variant: number;
}

export interface MilitiaState {
  phase: "lobby" | "countdown" | "play" | "over";
  settings: MilitiaSettings;
  maps: MilitiaMapInfo[];
  players: MilitiaPlayerState[];
  crates: MilitiaCrate[];
  startAt: number;
  endsAt: number;
  winnerId: string | null;
  /** random number picked when a match ends (selects the loser meme, same for everyone) */
  memeSeed: number;
  /** shared song: when sync is on everybody plays this one, in time with each other */
  song: { id: string; sync: boolean; at: number };
  /** partner mode boss (null in deathmatch). hp is authoritative here; the host client runs its AI */
  boss: MilitiaBoss | null;
  coopResult: "win" | "lose" | null;
}

export interface MilitiaBoss {
  kind: string;
  hp: number;
  max: number;
  hostId: string;
}

export interface BossSnap {
  x: number;
  y: number;
  face: number;
  dash: boolean;
}

export interface BossEvent {
  id: number;
  move: string;
  /** boss position when the move started */
  x: number;
  y: number;
  /** locked target / destination */
  tx: number;
  ty: number;
  /** angle towards the target */
  a: number;
  seed: number;
  /** 1 when enraged */
  hot: number;
}

/** What each client broadcasts about its own body, ~20 times a second. */
export interface MilitiaSnap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aim: number;
  w: string;
  jet: number;
}

export interface MilitiaPeer extends MilitiaSnap {
  id: string;
}

export interface MilitiaFire {
  id: string;
  w: string;
  x: number;
  y: number;
  a: number;
  /** grenade throw power or 0 */
  p: number;
}

export interface MilitiaHit {
  victim: string;
  attacker: string;
  hp: number;
  dmg: number;
  killed: boolean;
  w: string;
}
