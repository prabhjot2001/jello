# Cat Militia — assets guide

Everything is optional. Missing stickers use the drawn fallback, missing sounds use the built-in synth.
All stickers: PNG, transparent background, **facing right**. Folder: `client/public/stickers/militia/`

| File | Used for | Suggested size |
|---|---|---|
| `cat-0.png` … `cat-5.png` | Player skin for each colour slot (pink, blue, yellow, mint, purple, orange). | ~200 x 260, feet at the bottom |
| `cat.png` | Used for any slot that has no `cat-N.png` | same |
| `weapons/pistol.png` `smg.png` `shotgun.png` `sniper.png` `rocket.png` `minigun.png` `flame.png` | The gun in the cat's hands (grip on the left, barrel pointing right). Also used as the crate icon unless `crates/<id>.png` exists. | ~300 x 100 |
| `proj/rocket.png`, `proj/grenade.png` | Flying rocket and grenade | ~120 x 50 / 64 x 64 |
| `crates/health.png`, `crates/quad.png`, `crates/<weapon>.png` | Crate icons | ~96 x 96 |

## Sounds (client/public/sfx/)
Built-in synthesized sounds always work: gunshots (each weapon), rocket launch, explosions, reload, empty click,
weapon swap, crate pickup, heal, double-damage, hit marker, hurt, death, respawn, footsteps, landing, jump pad,
portal, grenade throw/bounce/beep, jetpack roar, countdown ticks and GO, kill ding, kill-streak jingle, low-HP heartbeat,
win and lose jingles. Far-away sounds are quieter and come from the correct side.

To replace a core sound with your own file, drop it in `client/public/sfx/` with one of these names
(you can list more files per category in `client/src/theme/sounds.ts`):
`mil-pistol-1.mp3`, `mil-smg-1.mp3`, `mil-shotgun-1.mp3`, `mil-sniper-1.mp3`, `mil-rocket-1.mp3`,
`mil-boom-1.mp3`, `mil-boom-2.mp3`, `mil-reload-1.mp3`, `mil-pick-1.mp3`, `mil-empty-1.mp3`

## Chatpate gaane, memes, health items

**Songs** → `client/public/music/militia/<id>.mp3` (missing file = silent). Default: `sajan`.
ids: sajan, gucci, fyn-shyt, sansoon-ki-mala, oye-hoye-kya-scene-hai, thalapathy-kacheri, sheesha, inaam, pink-lips, character-dheela, jeene-ke-chaar-din, dil-tujhe-de-di, chaliya-chaliya, chitiya-kaliya, kaanta-laga, tinku-jiya, ooo-laa-laa, dope-shope-modi, brown-rang-modi, sadi-gali-aaja-modi, tip-tip-barsa-pani, 90s-mashup, soldier-soldier, 90s-mashup-2, na-kajre-ki-dhar, tera-naam-liya, dilbar-dilbar

**Loser memes** (`LOSER_MEMES` in `memes.ts`, add lines to extend): image → `client/public/stickers/militia/memes/<img>`, sound → `client/public/sfx/memes/<song>`. Default: `blehhh.jpg` (the blehh face) + `blehhh.mp3`.

**Health items** (`HEALTH_ITEMS` in `items.ts`): `client/public/stickers/militia/crates/health/<id>.png` — snickers, horlicks, kinderjoy, dairymilk, bournvita, frooti, parleg, maggi, redbull, samosa. Falls back to `crates/health.png`, then ❤️.

## New maps: Jurassic Park 🦖 and Flower Valley 🌸

- **Lava / thorns hazards**: standing in the lava (Jurassic) or thorn bushes (Valley) hurts (9 dmg every 0.3s). Defined per map by `hazards` in `maps.ts`.
- Flower Valley has lower gravity (0.85), so jumps and jetpack feel floaty.

### Background stickers (instead of drawn buildings)
Edit `client/src/games/militia/scenery.ts` (full instructions are at the top of that file). Quick version, all PNG with transparent background, any missing file just falls back to the drawn scene:

| Path (inside `client/public/stickers/militia/bg/<mapId>/`) | What |
|---|---|
| `far.png`, `mid.png`, `near.png` | wide seamless strips, tiled left-right with parallax (far = slowest) |
| `props/<file>.png` | single stickers placed in the world (list them in `PROPS`: file, x, y, h, par, front, flip) |
| `ground.png` | texture tiled over all platforms/floors |

mapIds: alley, roofs, cave, station, docks, islands, candy, jurassic, valley, peak (you can add stickers for old maps too).
Props already wired for `jurassic`: volcano, palm, dino1, dino2, fern, egg. For `valley`: cliff, tree, flowers, butterfly.

## Cat Bomber 💣 (new game)
Optional stickers in `client/public/stickers/bomber/`: `cat-0.png…` (falls back to militia cat stickers, then a drawn cat), `bomb.png`, `flame.png`, `block.png`, `wall.png`, `floor.png`, `items/bomb.png`, `items/fire.png`, `items/speed.png`, `items/shield.png`.
Songs (`chatpate gaane`) and loser memes are shared with Cat Militia.

## Partner mode 🤝 (co-op vs demon)
Tick "Partner mode" in the Cat Militia lobby: nobody can hurt each other, every map has its own demon (`demons.ts`: `MAP_DEMON` + `DEMONS`, edit stats/moves freely). If both players are dead at the same time or the timer ends, the demon wins.
Optional demon stickers: `client/public/stickers/militia/demons/<id>.png` (transparent PNG, facing right). ids: shadow-imp, gargoyle, web-widow, void-eye, neon-phantom, storm-djinn, sugar-fiend, lava-rex, thorn-queen, frost-wraith. Missing file = drawn demon.
Boss HP lives on the server (`max: 8000 + 4000 * players` in `server/src/games/militia.ts`), change it there if it is too easy or too hard.

## Maps: Dalal Street 📈, Highway & Petrol Pump ⛽, Exam Hall 📝
mapIds `dalal`, `highway`, `school`. Their partner-mode demons (stickers in `stickers/militia/demons/`): `bhagoda-baron` (absconding tycoon, blinks away + cash rain), `petrol-rakshas` (truck charge, fuel laser, burning drops), `paper-leak-pandit` (paper darts, falling question papers, slowing ink). Rename/edit them in `demons.ts`.
Hazards: red market-crash floor (dalal), burning petrol spill (highway), ink pools (school).
Prop stickers in `bg/<mapId>/props/`: dalal → bull, bear, chart, cash · highway → truck, petrol-pump, billboard, auto · school → blackboard, desk, books (all `.png`, listed in `scenery.ts`).
