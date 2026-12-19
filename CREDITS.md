# Credits

Timber Titans is an original prototype. Nothing here is ripped from Fortnite, Lumberjack Heroes, or any other game.

## Art

- Ground, bark, canopy, cobblestone, timber, plaid, and rune maps are painted at startup onto HTML canvases and reused as `CanvasTexture`s.
- Where a clean CC0 sculpt was not a fit, the game still falls back to original procedural Three.js meshes.

## CC0 3D models

All of the following are Creative Commons Zero / public domain. Attribution is not required; the sources are recorded here anyway.

| Pack | Author | Source | License | Files used |
| --- | --- | --- | --- | --- |
| Ultimate Nature Pack | Quaternius | https://quaternius.com/packs/ultimatenature.html | CC0-1.0 | pines, autumn oaks, birches, snow pines, dead trees, willow, rocks, stump, log, bush, flowers, grass |
| Survival Pack | Quaternius | https://quaternius.com/packs/survival.html | CC0-1.0 | axe, wooden torch |
| Ultimate Animated Character Pack | Quaternius | https://quaternius.com/packs/ultimatedanimatedcharacter | CC0-1.0 | `Worker_Male.glb` hero and workers |
| Animated Monsters | Quaternius | https://quaternius.com/packs/animatedmonster.html | CC0-1.0 | slime, dragon, bat |
| Cute Animated Monsters | Quaternius | https://quaternius.com/packs/cutemonsters.html | CC0-1.0 | mushroom, yeti, green demon |
| Nature Kit | Kenney | https://kenney.nl/assets/nature-kit | CC0-1.0 | fence |
| Fantasy Town Kit | Kenney | https://kenney.nl/assets/fantasy-town-kit | CC0-1.0 | lantern, stone arch, wood arch, colormap |
| Cube Pets | Kenney | https://kenney.nl/assets/cube-pets | CC0-1.0 | fox, colormap |
| Mini Dungeon | Kenney | https://kenney.nl/assets/mini-dungeon | CC0-1.0 | orc boss, colormap |
| Graveyard Kit | Kenney | https://kenney.nl/assets/graveyard-kit | CC0-1.0 | skeleton, ghost, colormap |

GLB mirrors used for the download: `trebeljahr/quaternius-showcase`, `Yametech12/ghostname-3d-assets`, `shorepine/kenney`, `euuuuuuan/cairnfall-public`, and `models.codelove.in`. The models themselves remain the authors' CC0 work.
- HUD, dock, and sheet icons are hand-written SVG (wood ring, malachite gem, prestige crystal, bolt, axe, egg, helm, shrine arrow). They are not from an icon font or a commercial pack.
- UI type is the device stack (`Avenir Next`, `Segoe UI`, `Trebuchet MS`). No webfonts are downloaded.

## Code and libraries

- [Three.js](https://threejs.org/) — MIT License. Used as a dependency, not vendored.
- [Vite](https://vitejs.dev/) — MIT License.
- [TypeScript](https://www.typescriptlang.org/) — Apache-2.0.
- [Vitest](https://vitest.dev/) — MIT License.
- Game rules, UI, and scene code in this repository are original.

## Privacy

No ads. No analytics. No accounts. Progress stays in `localStorage` under `timber-titans.v1` on the device.
