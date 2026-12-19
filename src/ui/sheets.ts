import {
  AXE_TIERS,
  BOSSES,
  BOSS_DURATION,
  PRESTIGE_THRESHOLD,
  TREE_STATS,
  critChanceCost,
  critChanceOf,
  critMultiplier,
  critPowerCost,
  crystalEggCost,
  crystalsFromRun,
  equipSlots,
  playerDps,
  rebirthStrength,
  skillCost,
  strengthCost,
  swingCost,
  woodEggCost,
  workerCost,
  chopsPerSecond,
} from '../game/balance';
import { autoUpgradeUnlocked, canAffordAutoUpgrade } from '../game/autoUpgrade';
import { formatNumber } from '../game/format';
import { bossUnlocked, mergeStacks } from '../game/progression';
import { RARITY_LABEL, SPECIES_LABEL } from '../game/pets';
import { ROOMS, STAGES, roomByIndex } from '../game/map';
import type { GameState, Rarity, SheetId, SkillId } from '../game/types';

const RARITY_RANK: Record<Rarity, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
  mythic: 4,
};

function price(cost: number, have: number): string {
  const label = formatNumber(cost);
  return `<span class="price${have < cost ? ' poor' : ''}">${label}</span>`;
}

function upgradeRow(
  act: string,
  title: string,
  detail: string,
  cost: number,
  have: number,
): string {
  return `<button type="button" class="row" data-act="${act}" ${have < cost ? 'disabled' : ''}>
    <span class="row-copy"><strong>${title}</strong><small>${detail}</small></span>
    ${price(cost, have)}
  </button>`;
}

export function sheetTitle(id: SheetId): string {
  if (id === 'upgrades') return 'Upgrades';
  if (id === 'pets') return 'Egg Hatcher';
  if (id === 'boss') return 'Boss Portal';
  if (id === 'map') return 'World Map';
  return 'Prestige Shrine';
}

export function renderSheet(id: SheetId, state: GameState): string {
  if (id === 'upgrades') return renderUpgrades(state);
  if (id === 'pets') return renderPets(state);
  if (id === 'boss') return renderBosses(state);
  if (id === 'map') return renderMap(state);
  return renderPrestige(state);
}

function renderUpgrades(state: GameState): string {
  const next = AXE_TIERS[state.axeTier + 1];
  const current = AXE_TIERS[state.axeTier];
  const axeBlock = next
    ? `<div class="axe-card">
        <div><strong>${current.name} Axe</strong><small>Power ×${current.multiplier} · next ${next.name} ×${next.multiplier}</small></div>
        <button type="button" class="price solid" data-act="buy-axe" ${state.malachite < next.coreCost ? 'disabled' : ''}>${formatNumber(next.coreCost)} cores</button>
      </div>`
    : `<div class="axe-card"><div><strong>Astral Axe</strong><small>Pinnacle blade. Strength, swing, and crits never cap.</small></div></div>`;
  const pine = formatNumber(playerDps(state, TREE_STATS.pine.yield));
  const auto = autoUpgradeUnlocked(state)
    ? `<button type="button" class="auto-upgrade" id="auto-upgrade-btn" data-act="auto-upgrade" ${canAffordAutoUpgrade(state) ? '' : 'disabled'}>
        <strong>Auto Upgrade</strong>
        <small>Spend all wood · max DPS</small>
      </button>`
    : '';
  return `${axeBlock}
    <p class="lede">Pine DPS ${pine} · swing ${chopsPerSecond(state).toFixed(2)}/s · crit ${(critChanceOf(state) * 100).toFixed(0)}% ×${critMultiplier(state).toFixed(2)}</p>
    ${auto}
    <div class="stack">
      ${upgradeRow('buy-strength', `Strength <em>Lv ${state.strength}</em>`, '+1 power on every hit', strengthCost(state.strength), state.wood)}
      ${upgradeRow('buy-swing', `Swing Speed <em>Lv ${state.swingLevel}</em>`, 'Faster chops, in the grove and on bosses', swingCost(state.swingLevel), state.wood)}
      ${upgradeRow('buy-crit', `Crit Chance <em>Lv ${state.critChanceLevel}</em>`, '+1.2% chance, up to the 85% cap', critChanceCost(state.critChanceLevel), state.wood)}
      ${upgradeRow('buy-power', `Crit Power <em>Lv ${state.critPowerLevel}</em>`, `Crits hit ×${critMultiplier(state).toFixed(2)}`, critPowerCost(state.critPowerLevel), state.wood)}
      ${upgradeRow('buy-worker', `Workers <em>${state.workers}</em>`, 'Mini lumberjacks chop while you are away, up to 8 hours', workerCost(state.workers), state.wood)}
    </div>`;
}

function renderPets(state: GameState): string {
  const slots = equipSlots(state);
  const woodCost = woodEggCost(state.pets.length);
  const coreCost = crystalEggCost(state.pets.length);
  const slotHtml = Array.from({ length: slots }, (_, i) => {
    const id = state.equipped[i];
    const pet = id ? state.pets.find((item) => item.id === id) : undefined;
    return `<div class="slot ${pet ? pet.rarity : 'empty'}">${pet ? SPECIES_LABEL[pet.species].split(' ')[1] ?? 'Pet' : 'Empty'}</div>`;
  }).join('');
  const pets = [...state.pets].sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity]);
  const list = pets.length
    ? pets
        .map((pet) => {
          const on = state.equipped.includes(pet.id);
          return `<button type="button" class="row pet-row" data-act="${on ? 'unequip' : 'equip'}:${pet.id}">
            <span class="gem ${pet.rarity}"></span>
            <span class="row-copy"><strong>${SPECIES_LABEL[pet.species]}</strong><small>${RARITY_LABEL[pet.rarity]} · wood ×${pet.woodMult.toFixed(2)} · power ×${pet.damageMult.toFixed(2)}${pet.critAdd ? ` · crit +${Math.round(pet.critAdd * 100)}%` : ''}</small></span>
            <span class="tag">${on ? 'Equipped' : 'Equip'}</span>
          </button>`;
        })
        .join('')
    : `<p class="empty-copy">No companions yet. Hatch an egg and your best pets float into formation.</p>`;
  return `<div class="slots">${slotHtml}</div>
    <div class="egg-row">
      <button type="button" class="egg" data-act="egg-wood" ${state.wood < woodCost ? 'disabled' : ''}>
        <strong>Wood Egg</strong><small>${formatNumber(woodCost)} wood</small>
      </button>
      <button type="button" class="egg crystal" data-act="egg-crystal" ${state.malachite < coreCost ? 'disabled' : ''}>
        <strong>Crystal Egg</strong><small>${formatNumber(coreCost)} cores</small>
      </button>
    </div>
    <p class="lede">${slots} equip slots · hatched pets stay with you through rebirth. 3 of a kind merge into the next rarity.</p>
    ${mergeButtons(state)}
    <div class="stack">${list}</div>`;
}

function mergeButtons(state: GameState): string {
  const stacks = mergeStacks(state);
  const all = stacks.length
    ? `<button type="button" class="merge-all" data-act="merge-all">Merge All</button>`
    : `<button type="button" class="merge-all" data-act="merge-all" disabled>Merge All</button>`;
  const rows = stacks
    .map(
      (stack) =>
        `<button type="button" class="merge" data-act="merge:${stack.species}:${stack.rarity}">Merge ${SPECIES_LABEL[stack.species]} · ${RARITY_LABEL[stack.rarity]} ×${stack.count}</button>`,
    )
    .join('');
  return `<div class="merge-box">${all}${rows}</div>`;
}

function renderBosses(state: GameState): string {
  const dps = playerDps(state, 1);
  return `<p class="lede">One boss for each stage. Fight any boss from a stage you have opened, or the next one after a win. Your power is ${formatNumber(dps)}/s.</p>
    <div class="stack">
      ${BOSSES.map((boss, index) => {
        const open = bossUnlocked(state, index);
        const secs = dps > 0 ? boss.hp / dps : Infinity;
        const odds = !open
          ? 'Locked until this stage or the previous win'
          : secs <= BOSS_DURATION
            ? `Clear in ~${Math.ceil(secs)}s`
            : 'Long odds — upgrade first';
        const beaten = state.bossesBeaten[index] ?? 0;
        return `<article class="boss-card">
          <header><strong>${boss.stage}. ${boss.name}</strong><small>${boss.zone} · HP ${formatNumber(boss.hp)}</small></header>
          <p>${odds} · reward ${formatNumber(boss.cores)}+ cores · beaten ${formatNumber(beaten)}</p>
          <button type="button" data-act="fight-${index}" ${open ? '' : 'disabled'}>${open ? 'Fight' : 'Locked'}</button>
        </article>`;
      }).join('')}
    </div>`;
}

function renderPrestige(state: GameState): string {
  const gain = crystalsFromRun(state.runWood);
  const pct = Math.min(100, (state.runWood / PRESTIGE_THRESHOLD) * 100);
  const skills: { id: SkillId; name: string; detail: string }[] = [
    {
      id: 'woodMult',
      name: 'Global Wood',
      detail: `Wood and damage ×${(1 + state.skills.woodMult * 0.25).toFixed(2)} · +25% per rank`,
    },
    {
      id: 'swing',
      name: 'Faster Swing',
      detail: `Swing ×${(1 + state.skills.swing * 0.08).toFixed(2)} · +8% per rank`,
    },
    {
      id: 'petSlot',
      name: 'Extra Pet Slot',
      detail: `${equipSlots(state)} slots equipped · up to ${3 + 3}`,
    },
    {
      id: 'autoCrit',
      name: 'Auto-Crit',
      detail: `+${state.skills.autoCrit * 3}% crit chance · +3% per rank`,
    },
    {
      id: 'startStrength',
      name: 'Starting Strength',
      detail: `Rebirth strength ${rebirthStrength(state.skills)} · +6 per rank`,
    },
    {
      id: 'autoUpgrade',
      name: 'Auto Upgrade',
      detail: 'Adds a one-tap button to Upgrades that spends all your wood on the best DPS upgrades.',
    },
  ];
  return `<div class="callout">
      <p>Rebirth resets <strong>wood</strong>, <strong>strength</strong>, <strong>swing</strong>, <strong>crit</strong>, <strong>workers</strong>, and every <strong>stage gate</strong> back to Sapling Clearing. You keep Malachite Cores, your axe tier, every hatched pet, prestige crystals, and skill ranks. The first run starts at strength ${formatNumber(30)}; later runs start at ${formatNumber(rebirthStrength(state.skills))}.</p>
    </div>
    <div class="meter"><div style="width:${pct}%"></div></div>
    <p class="lede">This run ${formatNumber(state.runWood)} / ${formatNumber(PRESTIGE_THRESHOLD)} · rebirth mints <strong>${formatNumber(gain)}</strong> crystals.</p>
    <button type="button" class="wide" data-act="prestige" ${gain <= 0 ? 'disabled' : ''}>${gain > 0 ? `Rebirth for ${formatNumber(gain)} crystals` : 'Reach 50K run wood to rebirth'}</button>
    <div class="stack">
      ${skills
        .map((skill) => {
          const cost = skillCost(state.skills, skill.id);
          const rank = state.skills[skill.id];
          if (cost == null) {
            return `<div class="row static"><span class="row-copy"><strong>${skill.name} <em>Max</em></strong><small>${skill.detail}</small></span></div>`;
          }
          return `<button type="button" class="row" data-act="skill-${skill.id}" ${state.prestigeCrystals < cost ? 'disabled' : ''}>
            <span class="row-copy"><strong>${skill.name} <em>Rank ${rank}</em></strong><small>${skill.detail}</small></span>
            ${price(cost, state.prestigeCrystals)}
          </button>`;
        })
        .join('')}
    </div>`;
}

function renderMap(state: GameState): string {
  const unlocked = state.unlockedRoomIndex;
  const next = unlocked + 1;
  const stages = STAGES.map((stage) => {
    const rooms = ROOMS.filter((room) => room.stage === stage.id);
    const body = rooms
      .map((room) => {
        const preview = roomByIndex(room.index);
        let action = `<span class="tag">Locked</span>`;
        if (room.index <= unlocked) {
          action = `<button type="button" class="go" data-act="tp-${room.index}">Go</button>`;
        } else if (room.index === next) {
          const afford = state.wood >= room.cost;
          action = `<button type="button" class="go" data-act="unlock-next" ${afford ? '' : 'disabled'}>Unlock ${formatNumber(room.cost)}</button>`;
        }
        return `<div class="room-row ${room.index <= unlocked ? 'open' : ''}">
          <span class="row-copy"><strong>${room.stage}-${room.room} ${room.name}</strong><small>HP ${formatNumber(preview.hp)} · ${formatNumber(preview.yield)} wood/hit</small></span>
          ${action}
        </div>`;
      })
      .join('');
    return `<section class="stage-block" style="--accent:${stage.accent}">
      <h3><i></i>${stage.name}</h3>
      ${body}
    </section>`;
  }).join('');
  return `<button type="button" class="wide" data-act="tp-hub">Teleport to Hub Plaza</button>
    <p class="lede">${unlocked + 1} / 21 rooms open. Gates unlock in order, one courtyard at a time.</p>
    ${stages}`;
}
