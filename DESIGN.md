# Timber Titans — Design

Portrait lumberjack tycoon. Walk a sunlit low-poly island, chop groves, hatch floating pets, fell timed bosses for Malachite Cores, and rebirth into a small prestige tree. The slice is original, offline, and free of ads or tracking.

## Controls

- Drag anywhere on the open 3D view to run. The stick is camera-relative, so up walks the way the camera faces.
- Keyboard mirrors that: WASD or arrow keys. Space holds Chop. Enter fires Burst in a boss fight. Escape closes a sheet.
- Walking into a tree auto-swings. Pines, oaks, birches, crystal redwoods, and the Immortal Tree all count.
- Chop (or hold it) speeds the swing by 2.2× and adds 22% crit chance, still capped at 85%.
- Glowing pads in the world open the same sheets as the bottom dock: Forge (Upgrades), Hatch (Pets), Boss, Shrine (Prestige). Leaving a pad lets it open again.
- Boss fights last 30 seconds. Attacks are automatic. Burst is a four-hit spike on a short cooldown. Retreat leaves with no reward.

## Core loop

1. Chop for wood. Strength is the base hit. Tree yield multiplies wood. Bosses take the same strike at yield 1.
2. Spend wood on Strength, Swing Speed, Crit Chance, Crit Power, and Workers. None of these have a max level. Costs grow, then flatten after a very high level so a run never dead-ends on a MAX button.
3. Hatch pets. Wood eggs spend wood. Crystal eggs spend Malachite Cores and skew rarer. A free equip slot fills automatically.
4. Beat zone bosses for cores, then evolve the axe: Wood → Iron → Gold → Crystal → Malachite → Astral.
5. At 50K wood earned this run, rebirth. Spend Prestige Crystals on permanent perks.

## Strike formula

```
strike = strength × axeMultiplier × yield × petWood × petDamage × (1 + 0.25 × globalWoodRank)
crit strike = strike × (2 + 0.28 × critPowerLevel)
crit chance = min(0.85, 5% + 1.2% × critLevel + 3% × autoCrit + pet crit + boost)
chops/sec = (1.2 + 0.11 × swingLevel) × (1 + 0.08 × fasterSwing) × (2.2 if boosting)
```

Equipped pets multiply. Pets past the slot cap are ignored. Default slots: 3. Extra Pet Slot adds up to 3 more (costs 4, 9, 16 crystals).

HUD numbers use `K / M / B / T / Qa` (then Qi, Sx, Sp, Oc, No, Dc).

## Trees

| Grove | Yield | HP | Notes |
| --- | --- | --- | --- |
| Pine | 4 | 240 | Fast starter chops, respawn ~5.5s |
| Ancient Oak | 10 | 3200 | Thick trunks, richer wood |
| Golden Birch | 22 | 16000 | Shimmering gold canopy |
| Crystal Redwood | 50 | 64000 | Cyan and violet crystal bark |
| The Immortal Tree | 8 | 1800 per phase | Never falls. Every hit pays. Emptying a phase refills it and dumps a burst bonus |

Felling a normal tree pays 5× a non-crit hit and knocks it over until it regrows.

## Pets

| Egg | Cost | Weights (common / rare / epic / legendary / mythic) |
| --- | --- | --- |
| Wood | 500 × 1.16^hatches wood | 700 / 220 / 70 / 9 / 1 |
| Crystal | 6 × 1.22^hatches cores | 120 / 280 / 320 / 200 / 80 |

Species lean on the roll: Forest Slime (wood), Moss Golem (damage), Ember Fox (crit), Crystal Owl (balanced), Astral Drake (mythic all-rounder). Rarity sets the size of the bonus; species flavors it. Equipped pets bob in formation behind the lumberjack.

## Bosses

| Boss | HP | Base cores |
| --- | --- | --- |
| Moss Guardian | 800 | 8 |
| Ironbark Golem | 22,000 | 26 |
| Crystal Warden | 280,000 | 80 |

A win pays base cores plus 1 core per 5 seconds left on the clock. The live fight uses real crits; `resolveBossFight` is the deterministic version of that reward (DPS × time + burst taps). A fresh lumberjack can fell the Moss Guardian and afford the Iron axe.

Axe core costs: Iron 8, Gold 24, Crystal 70, Malachite 180, Astral 460. Multipliers: 1, 2.6, 6.5, 16, 42, 110.

## Prestige

Threshold: 50,000 wood earned this run (not lifetime).

```
crystals = floor((runWood / 50_000) ^ 0.55 × 3)   // 0 below the threshold, at least 1 at it
```

Rebirth resets wood, run wood, strength, swing, crit chance, crit power, and workers.

Rebirth keeps Malachite Cores, axe tier, hatched pets, which pets are equipped, prestige crystals (plus the new mint), skill ranks, lifetime wood, and boss clear counts.

The opening run starts at strength 30 so the first minutes are juicy. Later runs start at `12 + 6 × Starting Strength rank`.

| Perk | Effect |
| --- | --- |
| Global Wood | +25% wood and damage per rank |
| Faster Swing | +8% swing speed per rank |
| Extra Pet Slot | +1 slot, three times |
| Auto-Crit | +3% crit chance per rank |
| Starting Strength | +6 strength after each rebirth |

## Workers and offline

Each worker generates `62%` of active pine DPS (yield 4, including pet, prestige, and expected crits). On return, missed time is paid out up to 8 hours and folded into wood, run wood, and lifetime wood. The save key is `timber-titans.v1` in `localStorage`.

## What this slice leaves out

- Accounts, cloud save, and leaderboards
- More islands, weather, and a full audio score
- Weapon skins beyond the six axe tiers
- Seasonal bosses, trading, and pet fusion
- Localization and platform achievements
- Ads, IAP, and any third-party trackers — out on purpose
