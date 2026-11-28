/**
 * Health boost items. Each health crate shows one of these (picked by the server, so everyone sees the same one).
 * Sticker files, first match wins:
 *   stickers/militia/crates/health/<id>.png   then   stickers/militia/crates/health.png   then a ❤️
 * Add or remove lines freely.
 */
export interface BoostItem {
  id: string;
  name: string;
}

export const HEALTH_ITEMS: BoostItem[] = [
  { id: "snickers", name: "Snickers" },
  { id: "horlicks", name: "Horlicks" },
  { id: "kinderjoy", name: "Kinder Joy" },
  { id: "dairymilk", name: "Dairy Milk" },
  { id: "bournvita", name: "Bournvita" },
  { id: "frooti", name: "Frooti" },
  { id: "parleg", name: "Parle-G" },
  { id: "maggi", name: "Maggi" },
  { id: "redbull", name: "Red Bull" },
  { id: "samosa", name: "Samosa" },
];

export const healthItem = (variant: number): BoostItem => HEALTH_ITEMS[Math.abs(Math.floor(variant)) % HEALTH_ITEMS.length];
