/**
 * SCENERY STICKERS  (all optional, missing files fall back to the drawn backgrounds)
 *
 * 1) Parallax layers, tiled left-right behind the map. For EVERY map (and you can add per-map lines below):
 *      client/public/stickers/militia/bg/<mapId>/far.png    slowest, sky-side (mountains, volcano range)
 *      client/public/stickers/militia/bg/<mapId>/mid.png    hills / cliffs / forest line
 *      client/public/stickers/militia/bg/<mapId>/near.png   closest silhouette (flowers, ferns)
 *    Use wide, seamless PNGs (the left edge should match the right edge so they tile).
 *    Example: client/public/stickers/militia/bg/jurassic/far.png
 *
 * 2) Props: single stickers placed in the world (trees, dinosaurs, flower patches, cliffs). Add lines to PROPS:
 *      { file: "tree.png", x: 600, y: 1200, h: 300 }
 *    x = centre in world px, y = where the bottom of the sticker stands, h = height in world px.
 *    File lives in client/public/stickers/militia/bg/<mapId>/props/<file>
 *    "par" (optional) 0.5..1 makes it parallax (1 = fixed to the world), "front: true" draws it in front of the players.
 *
 * 3) Ground texture: bg/<mapId>/ground.png is tiled over every solid block (platforms, floor).
 */
export interface SceneLayer {
  name: "far" | "mid" | "near";
  /** how much it follows the camera: 0 = glued to the screen, 1 = fixed to the world */
  par: number;
  /** bottom of the sticker as a fraction of the screen height */
  bottom: number;
  /** sticker height as a fraction of the screen height */
  h: number;
  alpha?: number;
}

export const LAYERS: SceneLayer[] = [
  { name: "far", par: 0.1, bottom: 1.0, h: 0.85 },
  { name: "mid", par: 0.25, bottom: 1.0, h: 0.6 },
  { name: "near", par: 0.45, bottom: 1.05, h: 0.4 },
];

export interface Prop {
  file: string;
  x: number;
  y: number;
  h: number;
  par?: number;
  front?: boolean;
  flip?: boolean;
}

export const PROPS: Record<string, Prop[]> = {
  jurassic: [
    { file: "volcano.png", x: 1600, y: 1210, h: 520, par: 0.6 },
    { file: "palm.png", x: 140, y: 1200, h: 340 },
    { file: "palm.png", x: 3060, y: 1200, h: 340, flip: true },
    { file: "dino1.png", x: 900, y: 1200, h: 300 },
    { file: "dino2.png", x: 2400, y: 1200, h: 340, flip: true },
    { file: "fern.png", x: 1250, y: 1200, h: 120 },
    { file: "fern.png", x: 1950, y: 1200, h: 120, front: true },
    { file: "egg.png", x: 3000, y: 1200, h: 70 },
  ],
  dalal: [
    { file: "bull.png", x: 1500, y: 1200, h: 360 },
    { file: "bear.png", x: 2600, y: 1200, h: 300, flip: true },
    { file: "chart.png", x: 700, y: 900, h: 260, par: 0.9 },
    { file: "cash.png", x: 1300, y: 1000, h: 80, front: true },
  ],
  highway: [
    { file: "truck.png", x: 470, y: 1070, h: 200 },
    { file: "truck.png", x: 2930, y: 1070, h: 200, flip: true },
    { file: "petrol-pump.png", x: 1700, y: 1200, h: 300 },
    { file: "billboard.png", x: 1700, y: 520, h: 220 },
    { file: "auto.png", x: 1000, y: 1200, h: 140, front: true },
  ],
  school: [
    { file: "blackboard.png", x: 1400, y: 440, h: 300, par: 0.9 },
    { file: "desk.png", x: 280, y: 1040, h: 90 },
    { file: "desk.png", x: 2520, y: 1040, h: 90 },
    { file: "books.png", x: 1400, y: 1000, h: 70, front: true },
  ],
  valley: [
    { file: "cliff.png", x: 100, y: 1200, h: 520, par: 0.8 },
    { file: "cliff.png", x: 2700, y: 1200, h: 520, par: 0.8, flip: true },
    { file: "tree.png", x: 420, y: 1100, h: 300 },
    { file: "tree.png", x: 2380, y: 1100, h: 300 },
    { file: "flowers.png", x: 1400, y: 1120, h: 110 },
    { file: "flowers.png", x: 1000, y: 1200, h: 100, front: true },
    { file: "flowers.png", x: 1900, y: 1200, h: 100, front: true },
    { file: "butterfly.png", x: 1100, y: 700, h: 60, par: 0.9 },
  ],
};
