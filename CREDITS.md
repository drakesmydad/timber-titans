# Credits

Timber Titans is an original prototype. Nothing here is ripped from Fortnite, Lumberjack Heroes, or any other game.

## Art

- All 3D forms are original procedural meshes built in Three.js: capsules, spheres, cones, icosahedra, octahedra, toruses, and a generated island grid. No downloaded models.
- Ground, bark, canopy, cobblestone, timber, plaid, and rune maps are painted at startup onto HTML canvases and reused as `CanvasTexture`s. No downloaded textures or sprite sheets.
- Tree, hero, pet, boss, cloud, and prop materials combine those original maps with flat-shaded colors chosen for this project.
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
