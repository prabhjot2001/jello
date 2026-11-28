/**
 * Optional sticker images. Put PNGs (transparent background) in client/public/stickers/militia/.
 * Missing files are fine: the drawn fallback character / gun / crate is used instead.
 */
type Entry = { img: HTMLImageElement; ok: boolean };
const cache = new Map<string, Entry>();

export function sticker(url: string): HTMLImageElement | null {
  let e = cache.get(url);
  if (!e) {
    const img = new Image();
    e = { img, ok: false };
    const entry = e;
    img.onload = () => {
      entry.ok = img.naturalWidth > 0;
    };
    img.onerror = () => {
      entry.ok = false;
    };
    img.src = url;
    cache.set(url, e);
  }
  return e.ok ? e.img : null;
}

const BASE = "/stickers/militia";
export const catSticker = (skin: number) => sticker(`${BASE}/cat-${skin}.png`) ?? sticker(`${BASE}/cat.png`);
export const weaponSticker = (id: string) => sticker(`${BASE}/weapons/${id}.png`);
export const projSticker = (id: string) => sticker(`${BASE}/proj/${id}.png`);
export const crateSticker = (id: string) => sticker(`${BASE}/crates/${id}.png`);
