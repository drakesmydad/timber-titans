# Timber Titans

A juicy, stylized low-poly lumberjack tycoon for portrait phones. Chop groves, hatch floating pets, fell zone bosses, and rebirth. The 3D art and icons are procedural and original. Progress saves on device. There are no ads and no trackers.

Play the static build at [drakesmydad.github.io/timber-titans](https://drakesmydad.github.io/timber-titans/).

## Scripts

```bash
npm install
npm run dev       # local play
npm test          # game-rule unit tests
npm run build     # typecheck + static bundle in dist/
npm run preview   # serve dist/
```

## Phone shell

`capacitor.config.ts` is ready for a store wrapper:

- app id: `com.drakesmydad.timbertitans`
- app name: `Timber Titans`
- web dir: `dist`

```bash
npm run build
npx cap add ios
npx cap add android
npx cap sync
```

The page uses `viewport-fit=cover`, disables pinch-zoom, and sets `touch-action: none` on the canvas so a WebView can go edge to edge.

## Docs

- [DESIGN.md](DESIGN.md) — controls, formulas, bosses, prestige, and the cut list
- [CREDITS.md](CREDITS.md) — procedural art, SVG icons, and library licenses
