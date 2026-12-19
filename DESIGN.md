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
strike = strength × axeMultiplier × yield × petWood × petDamage × (1 + 0.25 × globalWoodRank) × immortalBonus
crit strike = strike × (2 + 0.28 × critPowerLevel)
crit chance = min(0.85, 5% + 1.2% × critLevel + 3% × autoCrit + pet crit + boost)
chops/sec = (1.2 + 0.11 × swingLevel) × (1 + 0.08 × fasterSwing) × (2.2 if boosting) × (1.35 in Frenzy)
immortal bonus = 1 + 0.10 × milestones cleared
```

Golden trees multiply wood by 5 and Frenzy multiplies wood by 3. Those two stack on top of the strike. The immortal bonus is inside the strike, so it also raises boss damage.

Equipped pets multiply. Pets past the slot cap are ignored. Default slots: 3. Extra Pet Slot adds up to 3 more (costs 4, 9, 16 crystals).

HUD numbers use `K / M / B / T / Qa` (then Qi, Sx, Sp, Oc, No, Dc).

## World map

The north road leaves **Hub Plaza** (Immortal Tree, Forge, Egg Hatcher, Boss Portal, Prestige Shrine) and runs through 7 stages of 3 courtyard rooms, 21 rooms in all. A glowing arch stands at every entrance. Stage entrances use a taller portal. Locked arches physically block the path until you spend that room's wood cost. Rooms open only in order. `unlockedRoomIndex` is the highest open room: `0` is Stage 1 Room 1 and `20` is Stage 7 Room 3. Old `timber-titans.v1` saves load with that field at `0` and keep wood, cores, crystals, upgrades, axe tier, and pets.

Within a stage, room 2 has 3.25× HP and 3× wood of room 1, and room 3 has 10× HP and 8.5× wood. Trees are a little taller each room. Every chop pays wood, a fell pays a bonus, then the tree regrows. Workers and offline catch-up use the yield of the highest unlocked room.

The location pill under the HUD opens the World Map. From there you can teleport home or to any open room, and unlock the next gate if you can afford it. Rebirth closes every gate and returns you to Sapling Clearing, along with the usual wood and upgrade reset. Distant rooms are hidden; only the current room and two neighbors stay in the scene.

| Stage | Rooms | Unlock costs |
| --- | --- | --- |
| 1 Pinewood Valley | Sapling Clearing, Timber Ridge, Elder Pines | Free, 150, 800 |
| 2 Autumn Oakwoods | Amber Grove, Heartwood Glade, Sovereign Oaks | 3.5K, 14K, 55K |
| 3 Golden Birch Highlands | Gilded Trail, Sunleaf Terrace, Crown Birches | 220K, 900K, 3.8M |
| 4 Redstone Canyon | Canyon Floor, Crimson Spire, Titan Redwoods | 16M, 70M, 300M |
| 5 Frostbark Tundra | Snowdrift Basin, Glacier Grove, Permafrost Pines | 1.4B, 6.5B, 30B |
| 6 Magma Ashlands | Cinder Flats, Obsidian Woods, Inferno Trunks | 150B, 750B, 3.8T |
| 7 Astral Sanctum | Starlight Gate, Nebula Canopy, Celestial Grove | 20T, 120T, 750T |

## Trees

| Grove | Yield | HP | Notes |
| --- | --- | --- | --- |
| Pine | 4 | 240 | Fast starter chops, respawn ~5.5s |
| Ancient Oak | 10 | 3200 | Thick trunks, richer wood |
| Golden Birch | 22 | 16000 | Shimmering gold canopy |
| Crystal Redwood | 50 | 64000 | Cyan and violet crystal bark |
| The Immortal Tree | 8 | 1800 × 2.8^(tier−1) | Never falls. Emptying a tier pays the milestone and starts the next tier |

Felling a normal tree pays 5× a non-crit hit and knocks it over until it regrows.

## Pets

| Egg | Cost | Weights (common / rare / epic / legendary / mythic) |
| --- | --- | --- |
| Wood | 500 × 1.16^hatches wood | 700 / 220 / 70 / 9 / 1 |
| Crystal | 6 × 1.22^hatches cores | 120 / 280 / 320 / 200 / 80 |

Species lean on the roll: Forest Slime (wood), Moss Golem (damage), Ember Fox (crit), Crystal Owl (balanced), Astral Drake (mythic all-rounder). Rarity sets the size of the bonus; species flavors it. Equipped pets bob in formation behind the lumberjack.

Three pets of the same species and rarity merge into one pet of the next rarity (Common → Rare → Epic → Legendary → Mythic) with that tier's stronger wood, power, and crit stats. Mythic is the ceiling. Merge All walks every ready stack and cascades, so nine commons become one epic. If a fused pet was equipped, the new pet takes its slot. The Merge and Merge All buttons use `touch-action: none`.

## Bosses

One boss per stage. A boss is fightable when that stage is open, or when the previous boss has been defeated at least once. Rebirth closes the gates again, but boss win counts stay, so a cleared chain stays open.

| Stage | Boss | HP | Base cores |
| --- | --- | --- | --- |
| 1 Pinewood Valley | Moss Guardian | 800 | 8 |
| 2 Autumn Oakwoods | Ironbark Golem | 22,000 | 26 |
| 3 Golden Birch Highlands | Gilded Staglord | 280,000 | 90 |
| 4 Redstone Canyon | Canyon Titan | 4.8M | 320 |
| 5 Frostbark Tundra | Frostfang Yeti | 85M | 1,200 |
| 6 Magma Ashlands | Magma Behemoth | 1.6B | 4,800 |
| 7 Astral Sanctum | Astral Warden | 42B | 18,000 |

Each boss is a tinted CC0 silhouette (orc, golem, skeleton, yeti, dragon, ghost) scaled a little larger as the stages climb. A win pays base cores plus 1 core per 5 seconds left on the clock. Stages 4–7 pay enough cores to fund the high axe tiers and crystal eggs. The live fight uses real crits; `resolveBossFight` is the deterministic version of that reward. A fresh lumberjack can fell the Moss Guardian and afford the Iron axe.

## Golden trees and Frenzy

While you are in a room (or the hub), a random living tree turns golden every 35–55 seconds. It glows, throws sparks, and wears a `GOLDEN ×5` badge. Every hit on it pays 5× wood, and the fell bonus is 5× as well.

Every successful chop fills a thin Frenzy bar by the Chop button (28 chops to full). At 100% the bar triggers 15 seconds of Frenzy: 3× wood, +35% swing speed, a gold edge on the screen, brighter slashes, and a `FRENZY 3× · 12s` countdown. The meter does not fill during Frenzy. Golden and Frenzy multiply together.

## Immortal Tree milestones

The Immortal Tree in Hub Plaza has uncapped tiers. Tier 1 is 1,800 HP. Each later tier is ×2.8 HP. Emptying the bar plays a fanfare, bursts the canopy, and pays a milestone: escalating Malachite Cores, a wood jackpot of 12× a normal immortal hit plus 8× more per tier already cleared, and +10% permanent wood (the Immortal Bonus). The bonus stays through rebirth. The tree's label shows the current tier and the next core reward. Old saves start at tier 1 with no bonus.

Axe core costs: Iron 8, Gold 24, Crystal 70, Malachite 180, Astral 460. Multipliers: 1, 2.6, 6.5, 16, 42, 110.

## Prestige

Threshold: 50,000 wood earned this run (not lifetime).

```
crystals = floor((runWood / 50_000) ^ 0.55 × 3)   // 0 below the threshold, at least 1 at it
```

Rebirth resets wood, run wood, strength, swing, crit chance, crit power, and workers.

Rebirth keeps Malachite Cores, axe tier, hatched pets, which pets are equipped, prestige crystals (plus the new mint), skill ranks, lifetime wood, boss clear counts, and the Immortal Tree tier and bonus.

The opening run starts at strength 30 so the first minutes are juicy. Later runs start at `12 + 6 × Starting Strength rank`.

| Perk | Effect |
| --- | --- |
| Global Wood | +25% wood and damage per rank |
| Faster Swing | +8% swing speed per rank |
| Extra Pet Slot | +1 slot, three times |
| Auto-Crit | +3% crit chance per rank |
| Starting Strength | +6 strength after each rebirth |
| Auto Upgrade | One rank, 2 crystals. Unlocks a button on Upgrades that spends remaining wood on the best DPS-per-wood buys |

Auto Upgrade only spends wood. Each step buys the affordable Strength, Swing, Crit Chance (while under the 85% cap), Crit Power, or Worker level with the highest marginal DPS per wood, using expected chop DPS plus worker DPS. Ties go to the larger DPS gain. It never spends cores or crystals and never evolves the axe. The button stays hidden until the perk is bought, and the rank survives rebirth.

## Workers and offline

Each worker generates `62%` of active pine DPS (yield 4, including pet, prestige, and expected crits). On return, missed time is paid out up to 8 hours and folded into wood, run wood, and lifetime wood. The save key is `timber-titans.v1` in `localStorage`.

## What this slice leaves out

- Accounts, cloud save, and leaderboards
- More islands, weather, and a recorded audio score (chops, merges, frenzy, and milestones use the procedural synth)
- Weapon skins beyond the six axe tiers
- Trading and seasonal events
- Localization and platform achievements
- Ads, IAP, and any third-party trackers — out on purpose
