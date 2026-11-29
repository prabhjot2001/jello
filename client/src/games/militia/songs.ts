import { Howl } from "howler";
import { useThemeStore } from "@/theme/store";

/**
 * "Chatpate gaane 😋". Put the audio files in client/public/music/militia/<id>.mp3
 * (for example sajan.mp3). A missing file is simply silent.
 */
/**
 * Per-song settings (all optional):
 *   vol       0..1   (0.8 = 80%), multiplied with the master volume. default 1
 *   speed     playback rate, 1 = normal, 1.25 = faster, 0.9 = slower. default 1
 *   startFrom where to start / loop back to: seconds (3) or "m:ss" ("0:03")
 *   endAt     where the song ends and loops back to startFrom ("2:16"); empty = play to the end
 * Add as many songs as you want: put the file in client/public/music/militia/<id>.mp3 and add a line below.
 * Example: { id: "sajan", title: "Sajan", vol: 0.8, speed: 1.25, startFrom: "0:03", endAt: "2:16" },
 */
export interface Song {
  id: string;
  title: string;
  vol?: number;
  speed?: number;
  startFrom?: number | string;
  endAt?: number | string;
}

const toSec = (v: number | string | undefined): number | undefined => {
  if (v === undefined || v === "") return undefined;
  if (typeof v === "number") return v;
  const parts = v.split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return undefined;
  return parts.reduce((a, n) => a * 60 + n, 0);
};

export const SONGS: Song[] = [
  { id: "sajan", title: "Sajan", vol: 0.8, speed: 1.25, startFrom: "", endAt: "" },
  { id: "soldier-soldier", title: "Soldier Soldier" },
  { id: "tera-naam-liya", title: "Tera Naam Liya" },
  { id: "udaarian-2.0", title: "Udaarian - 2.0" },
  { id: "HO-GAYI-TERI-BALLE-BALLE", title: "HO GAYI TERI BALLE BALLE" },
  { id: "Yeh-Ishq-Hai", title: "Yeh Ishq Hai" },
  { id: "Gale-Lag-Ja", title: "Gale Lag Ja" },
  { id: "Tumhe-JoMaine-Dekha", title: "Tumhe-JoMaine-Dekha", vol: 0.8, startFrom: "2:02", endAt: "" },
  { id: "Tujhe-Dekha-To-Ye-Jana-Sanam", title: "Tujhe Dekha To Ye Jana Sanam", vol: 0.8, startFrom: "0:55", endAt: "" },
  { id: "kaanta-laga", title: "Kaanta Laga 🤣" },
  { id: "dope-shope-modi", title: "Dope Shope (ft. Modi)" },
  { id: "brown-rang-modi", title: "Brown Rang (ft. Modi)" },
  { id: "sadi-gali-aaja-modi", title: "Sadi Gali Aaja (ft. Modi)" },
  { id: "dilbar-dilbar", title: "Dilbar Dilbar" },
  { id: "gucci", title: "Gucci" },
  { id: "oye-hoye-kya-scene-hai", title: "Oye Hoye Kya Scene Hai" },
  { id: "thalapathy-kacheri", title: "Thalapathy Kacheri" },
  { id: "inaam", title: "Inaam" },
  { id: "jeene-ke-chaar-din", title: "Jeene Ke Chaar Din" },
  { id: "dil-tujhe-de-di", title: "Dil Tujhe De Di" },
  { id: "chaliya-chaliya", title: "Chaliya Chaliya" },
  { id: "90s-mashup", title: "90s Mashup" },
  { id: "90s-mashup-2", title: "90s Mashup 2" },
  { id: "fyn-shyt", title: "Fyn Shyt" },
];

export const DEFAULT_SONG = "sajan";
const KEY = "militia-song";

export function loadSong(): string {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "off" || SONGS.some((s) => s.id === v)) return v as string;
  } catch {
    /* storage blocked */
  }
  return DEFAULT_SONG;
}

export function saveSong(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* ignore */
  }
}

let cur: Howl | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

export function stopSong() {
  if (timer) clearInterval(timer);
  timer = null;
  if (cur) {
    cur.stop();
    cur.unload();
    cur = null;
  }
}

/** starts the song (looping); replaces whatever was playing */
/** elapsedMs > 0: join a shared song that already started that long ago (same spot for everybody) */
export function playSong(id: string, elapsedMs = 0) {
  stopSong();
  const master = useThemeStore.getState().volume;
  const cfg = SONGS.find((x) => x.id === id);
  if (id === "off" || !cfg || master <= 0) return;
  const from = toSec(cfg.startFrom) ?? 0;
  const to = toSec(cfg.endAt);
  const t0 = performance.now();
  const h = new Howl({
    src: [`/music/militia/${id}.mp3`],
    loop: false,
    volume: Math.max(0, Math.min(1, Math.min(1, master + 0.2) * (cfg.vol ?? 1))),
    rate: cfg.speed ?? 1,
    html5: true,
    onloaderror: () => {},
    onplayerror: () => {},
    onend: () => {
      if (cur !== h) return;
      h.seek(from);
      h.play();
    },
  });
  cur = h;
  h.once("play", () => {
    let pos = from;
    if (elapsedMs > 0) {
      const end = to ?? h.duration();
      const span = end > from ? end - from : 0;
      if (span > 0) pos = from + ((((elapsedMs + (performance.now() - t0)) / 1000) * (cfg.speed ?? 1)) % span);
    }
    if (pos > 0) h.seek(pos);
  });
  h.play();
  if (to !== undefined && to > from) {
    timer = setInterval(() => {
      if (cur !== h || !h.playing()) return;
      if ((h.seek() as number) >= to) h.seek(from);
    }, 150);
  }
}
