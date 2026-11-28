import { Howl } from "howler";
import { useThemeStore } from "@/theme/store";

/**
 * Loser memes. Add as many lines as you like: when a match ends, one random meme is shown
 * (same one for everyone in the room) and its sound plays.
 *   img  -> client/public/stickers/militia/memes/<img>
 *   song -> client/public/sfx/memes/<song>
 */
export interface LoserMeme {
  id: string;
  img: string;
  song: string;
  caption: string;
}

export const LOSER_MEMES: LoserMeme[] = [
  { id: "grout-bhar-denge", img: "grout-bhar-denge.jpg", song: "grout-bhar-denge.mp3", caption: "Grout bhar denge! 😭" },
  // { id: "my-meme", img: "my-meme.jpg", song: "my-meme.mp3", caption: "Caption here 🤣" },
];

export const memeFor = (seed: number): LoserMeme => LOSER_MEMES[Math.abs(Math.floor(seed)) % LOSER_MEMES.length];

let h: Howl | null = null;
export function playMemeSound(m: LoserMeme) {
  h?.stop();
  h?.unload();
  const vol = useThemeStore.getState().volume;
  if (vol <= 0 || !useThemeStore.getState().sfxOn) return;
  h = new Howl({ src: [encodeURI(`/sfx/memes/${m.song}`)], volume: Math.min(1, vol + 0.4), html5: true, onloaderror: () => {} });
  h.play();
}
export function stopMemeSound() {
  h?.stop();
  h?.unload();
  h = null;
}
