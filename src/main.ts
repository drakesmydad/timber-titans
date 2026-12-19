import {
  AXE_TIERS,
  BOSSES,
  BOSS_DURATION,
  OFFLINE_CAP_SECONDS,
  bossDamage,
  chopsPerSecond,
  critChanceOf,
  playerDps,
  woodGained,
} from './game/balance';
import { autoUpgradeUnlocked, runAutoUpgrade } from './game/autoUpgrade';
import { formatDuration, formatNumber } from './game/format';
import {
  FRENZY_SECONDS,
  addFrenzyChop,
  bossUnlocked,
  claimImmortalMilestone,
  eventWood,
  mergeAllPets,
  mergePets,
} from './game/progression';
import { stickFromDrag } from './game/joystick';
import { ROOMS, locationLabel, roomCenterZ, tryUnlockNext } from './game/map';
import { hatchPet, RARITY_LABEL, SPECIES_LABEL, tryEquip, tryUnequip } from './game/pets';
import { passiveWoodPerSecond } from './game/offline';
import { buySkill, rebirth } from './game/prestige';
import { loadGame, saveGame } from './game/save';
import {
  grantCores,
  grantWood,
  tryBuyCritChance,
  tryBuyCritPower,
  tryBuyStrength,
  tryBuySwing,
  tryBuyWorker,
  tryEvolveAxe,
} from './game/state';
import type { GameState, Pet, Rarity, SheetId, SkillId } from './game/types';
import { bindAudioUnlock, haptic, isMuted, playSfx, toggleMuted } from './audio';

declare global {
  interface Window {
    __TIMBER__?: {
      getState: () => GameState;
      petCount: () => number;
    chopCount: () => number;
    pos: () => { x: number; z: number; rot: number };
    teleport: (x: number, z: number) => void;
    modelsLoaded: () => number;
    syncPets: () => void;
    debugGolden: () => boolean;
    debugFrenzy: () => void;
    primeImmortal: () => void;
  };
}
}
import { loadModels } from './render/assets';
import { World, type TreeSnapshot } from './render/world';
import { renderSheet, sheetTitle } from './ui/sheets';

const canvas = document.querySelector('#view') as HTMLCanvasElement;
const stick = document.querySelector('#stick') as HTMLDivElement;
const knob = document.querySelector('#stick-knob') as HTMLDivElement;
const chopBtn = document.querySelector('#chop') as HTMLButtonElement;
const dock = document.querySelector('#dock') as HTMLElement;
const sheetEl = document.querySelector('#sheet') as HTMLElement;
const sheetBody = document.querySelector('#sheet-body') as HTMLElement;
const sheetTitleEl = document.querySelector('#sheet-title') as HTMLElement;
const hint = document.querySelector('#hint') as HTMLElement;
const banner = document.querySelector('#banner') as HTMLElement;
const toastEl = document.querySelector('#toast') as HTMLElement;
const targetEl = document.querySelector('#target') as HTMLElement;
const bossUi = document.querySelector('#boss-ui') as HTMLElement;

const loaded = loadGame(localStorage);
const state: GameState = loaded.state;
const models = await loadModels();
const world = new World(canvas, { x: state.heroX, z: state.heroZ, rot: state.heroRot }, models);
world.syncAxe(state.axeTier);
world.syncPets(state.pets, state.equipped);
world.syncGates(state.unlockedRoomIndex);
world.syncWorkers(state.workers, state.unlockedRoomIndex);
world.syncImmortal(state.immortalTier);

let boost = false;
let chopPointer: number | null = null;
let joyPointer: number | null = null;
let joyX = 0;
let joyY = 0;
let originX = 0;
let originY = 0;
const keys = new Set<string>();
let sheet: SheetId | null = null;
let suppressPad: SheetId | null = null;
let swingCd = 0;
let saveAcc = 0;
let sheetAcc = 0;
let workerFloat = 0;
let chops = 0;
let frenzyCharge = 0;
let frenzyLeft = 0;
let toastTimer = 0;
let bannerTimer = 0;
let fightExit = 0;

interface Fight {
  index: number;
  hp: number;
  max: number;
  time: number;
  cd: number;
  burst: number;
  resolved: boolean;
}

let fight: Fight | null = null;

function paintMute(): void {
  const button = document.querySelector('#mute');
  if (!button) return;
  const off = isMuted();
  button.classList.toggle('is-muted', off);
  button.setAttribute('aria-pressed', off ? 'true' : 'false');
  button.setAttribute('aria-label', off ? 'Unmute sound' : 'Mute sound');
}

function toast(text: string): void {
  toastEl.hidden = false;
  toastEl.textContent = text;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 2400);
}

function showHatch(pet: Pet): void {
  banner.hidden = false;
  banner.className = pet.rarity;
  banner.innerHTML = `<em>${RARITY_LABEL[pet.rarity]}</em><strong>${SPECIES_LABEL[pet.species]}</strong><p>Wood ×${pet.woodMult.toFixed(2)} · Power ×${pet.damageMult.toFixed(2)}${pet.critAdd ? ` · Crit +${Math.round(pet.critAdd * 100)}%` : ''}</p>`;
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => {
    banner.hidden = true;
  }, 2400);
}

function setText(sel: string, value: string): void {
  const el = document.querySelector(sel);
  if (el && el.textContent !== value) el.textContent = value;
}

function persist(): void {
  const pos = world.forestPosition();
  state.heroX = pos.x;
  state.heroZ = pos.z;
  state.heroRot = pos.rot;
  saveGame(localStorage, state);
}

function syncDock(): void {
  document.querySelectorAll<HTMLButtonElement>('#dock button').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.tab === sheet ? 'true' : 'false');
  });
}

function paintSheet(): void {
  if (!sheet) return;
  const top = sheetBody.scrollTop;
  sheetTitleEl.textContent = sheetTitle(sheet);
  sheetBody.innerHTML = renderSheet(sheet, state);
  sheetBody.scrollTop = top;
  sheetBody.querySelectorAll('button').forEach((el) => guardDoubleTapZoom(el));
}

function openSheet(id: SheetId): void {
  if (fight) return;
  sheet = id;
  sheetEl.classList.add('open');
  sheetEl.setAttribute('aria-hidden', 'false');
  paintSheet();
  syncDock();
}

function closeSheet(): void {
  if (sheet && world.nearbyPad() === sheet) suppressPad = sheet;
  sheet = null;
  sheetEl.classList.remove('open');
  sheetEl.setAttribute('aria-hidden', 'true');
  syncDock();
}

function hideHint(): void {
  hint.hidden = true;
}

function spawnFloater(pos: { x: number; y: number; z: number }, text: string, crit: boolean): void {
  const layer = document.querySelector('#floaters') as HTMLElement;
  const el = document.createElement('div');
  el.className = crit ? 'floater crit' : 'floater';
  el.textContent = text;
  layer.appendChild(el);
  floaters.push({ el, x: pos.x, y: pos.y, z: pos.z, age: 0, life: crit ? 1.45 : 1.25 });
  while (floaters.length > 12) floaters.shift()?.el.remove();
}

interface Floater {
  el: HTMLDivElement;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
}
const floaters: Floater[] = [];

function updateFloaters(dt: number): void {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  for (let i = floaters.length - 1; i >= 0; i--) {
    const floater = floaters[i];
    floater.age += dt;
    const p = world.project(floater.x, floater.y + floater.age * 0.9, floater.z, w, h);
    floater.el.style.left = `${p.x}px`;
    floater.el.style.top = `${p.y}px`;
    floater.el.style.opacity = String(Math.max(0, 1 - floater.age / floater.life));
    if (floater.age >= floater.life) {
      floater.el.remove();
      floaters.splice(i, 1);
    }
  }
}

function chop(tree: TreeSnapshot): void {
  const crit = Math.random() < critChanceOf(state, boost);
  const frenzy = frenzyLeft > 0;
  const golden = world.isGolden(tree.id);
  const wood = eventWood(woodGained(state, tree.yield, crit), { golden, frenzy });
  const damage = bossDamage(state, crit);
  const result = world.damageTree(tree.id, damage);
  if (result === 'none') return;
  grantWood(state, wood);
  world.triggerHeroSwing();
  world.slash(tree.x, tree.kind === 'immortal' ? 2.1 : 1.35, tree.z, crit || frenzy);
  world.burst(tree.x, tree.kind === 'immortal' ? 1.8 : 1.15, tree.z, tree.kind, result === 'felled' ? 24 : 14);
  const focus = world.focusOf(tree.id);
  spawnFloater(
    { x: focus.x, y: focus.y, z: focus.z },
    crit ? `CRIT! +${formatNumber(wood)}` : `+${formatNumber(wood)}`,
    crit || golden,
  );
  if (crit) world.addShake(0.4);
  playSfx(crit ? 'crit' : 'chop');
  if (crit) haptic(12);
  chops += 1;
  if (frenzyLeft <= 0) {
    const step = addFrenzyChop(frenzyCharge);
    frenzyCharge = step.charge;
    if (step.started) {
      frenzyLeft = FRENZY_SECONDS;
      hideHint();
      playSfx('frenzy');
      haptic([12, 24, 12]);
      toast('FRENZY 3×');
    }
  }
  if (result === 'felled') {
    const bonus = eventWood(woodGained(state, tree.yield, false) * 5, { golden, frenzy });
    grantWood(state, bonus);
    spawnFloater({ x: tree.x, y: 2.6, z: tree.z }, `FELLED +${formatNumber(bonus)}`, true);
    world.addShake(0.55);
    playSfx('fell');
    haptic([10, 28, 14]);
  } else if (result === 'phase') {
    const reward = claimImmortalMilestone(state);
    world.syncImmortal(state.immortalTier);
    world.burst(tree.x, 3.2, tree.z, 'immortal', 36);
    world.addShake(0.8);
    playSfx('milestone');
    haptic([16, 30, 16, 30]);
    spawnFloater(
      { x: tree.x, y: 4.4, z: tree.z },
      `TIER ${reward.tier} +${formatNumber(reward.cores)} cores`,
      true,
    );
    toast(
      `Immortal Tier ${reward.tier} cleared · +${formatNumber(reward.cores)} cores · +${formatNumber(reward.wood)} wood · bonus ${Math.round(reward.bonus * 100)}%`,
    );
  }
}

function setFightMode(on: boolean): void {
  dock.hidden = on;
  chopBtn.hidden = on;
  bossUi.hidden = !on;
  document.querySelector('#app')?.classList.toggle('fighting', on);
  if (on) closeSheet();
}

function startFight(index: number): void {
  const boss = BOSSES[index];
  if (!boss || fight || !bossUnlocked(state, index)) return;
  fight = { index, hp: boss.hp, max: boss.hp, time: BOSS_DURATION, cd: 0, burst: 0, resolved: false };
  fightExit = 0;
  world.enterBoss(index);
  setFightMode(true);
  toast(`${boss.name} awakens`);
}

function finishFight(win: boolean): void {
  if (!fight || fight.resolved) return;
  fight.resolved = true;
  const boss = BOSSES[fight.index];
  if (win) {
    const cores = boss.cores + Math.floor(Math.max(0, fight.time) / 5);
    grantCores(state, cores);
    state.bossesBeaten[fight.index] += 1;
    world.fellBoss();
    toast(`${boss.name} felled · +${formatNumber(cores)} cores`);
    playSfx('victory');
    haptic([12, 36, 16]);
  } else {
    toast('The forest holds. Sharpen your axe and try again.');
  }
  fightExit = 1.35;
}

function burstSkill(): void {
  if (!fight || fight.resolved || fight.burst > 0) return;
  fight.burst = 1.15;
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const crit = Math.random() < Math.min(0.85, critChanceOf(state, true));
    total += bossDamage(state, crit);
  }
  fight.hp -= total;
  world.bossReact();
  world.addShake(0.7);
  world.triggerHeroSwing();
  world.slash(0.2, 1.9, -1.2, true);
  world.burst(0.2, 1.7, -1.2, 'oak', 18);
  playSfx('burst');
  haptic(20);
  spawnFloater(world.bossAnchor(), `BURST ${formatNumber(total)}`, true);
  if (fight.hp <= 0) finishFight(true);
}

function retreat(): void {
  if (!fight) return;
  fight = null;
  world.exitBoss();
  setFightMode(false);
  toast('You slip back into the grove.');
}

function updateFight(dt: number): void {
  if (!fight) return;
  if (fight.resolved) {
    fightExit -= dt;
    if (fightExit <= 0) {
      fight = null;
      world.exitBoss();
      setFightMode(false);
    }
    return;
  }
  fight.time -= dt;
  fight.burst = Math.max(0, fight.burst - dt);
  const interval = 1 / chopsPerSecond(state, false, frenzyLeft > 0);
  fight.cd -= dt;
  let guard = 0;
  while (fight.cd <= 0 && fight.hp > 0 && guard < 5) {
    fight.cd += interval;
    guard += 1;
    const crit = Math.random() < critChanceOf(state, false);
    const damage = bossDamage(state, crit);
    fight.hp -= damage;
    world.triggerHeroSwing();
    world.bossReact();
    world.slash(0.2, 1.9, -1.2, crit);
    world.burst(0.2, 1.7, -1.2, 'oak');
    spawnFloater(world.bossAnchor(), crit ? `CRIT! ${formatNumber(damage)}` : formatNumber(damage), crit);
    if (crit) world.addShake(0.35);
    playSfx(crit ? 'crit' : 'boss');
    if (crit) haptic(10);
  }
  if (fight.hp <= 0) finishFight(true);
  else if (fight.time <= 0) finishFight(false);
}

function updateBossHud(): void {
  if (!fight) return;
  setText('#boss-name', BOSSES[fight.index].name);
  setText('#boss-time', `${Math.max(0, Math.ceil(fight.time))}s`);
  const fill = document.querySelector('#boss-fill') as HTMLElement;
  fill.style.transform = `scaleX(${Math.max(0, fight.hp / fight.max)})`;
  const burstBtn = document.querySelector('#burst') as HTMLButtonElement;
  burstBtn.disabled = fight.resolved || fight.burst > 0;
}

function updateTarget(): void {
  if (fight) {
    targetEl.hidden = true;
    return;
  }
  const tree = world.closestTree();
  if (!tree) {
    targetEl.hidden = true;
    return;
  }
  const focus = world.focusOf(tree.id);
  const p = world.project(focus.x, focus.y + 0.45, focus.z, canvas.clientWidth, canvas.clientHeight);
  targetEl.hidden = false;
  targetEl.style.left = `${p.x}px`;
  targetEl.style.top = `${p.y}px`;
  setText('#target-name', tree.name);
  const fill = document.querySelector('#target-fill') as HTMLElement;
  fill.style.transform = `scaleX(${Math.max(0.04, tree.hp / tree.maxHp)})`;
}

function bought(ok: boolean): boolean {
  if (ok) playSfx('upgrade');
  return ok;
}

function hatchFanfare(rarity: Rarity): void {
  const sparkle = rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic';
  playSfx(sparkle ? 'hatch-rare' : 'hatch');
  haptic(sparkle ? [8, 24, 12] : 12);
}

function handle(act: string): void {
  let note = '';
  if (act === 'buy-strength') note = bought(tryBuyStrength(state)) ? 'Strength up' : 'Need more wood';
  else if (act === 'buy-swing') note = bought(tryBuySwing(state)) ? 'Swing quicker' : 'Need more wood';
  else if (act === 'buy-crit') note = bought(tryBuyCritChance(state)) ? 'Crit chance up' : 'Need more wood';
  else if (act === 'buy-power') note = bought(tryBuyCritPower(state)) ? 'Crits hit harder' : 'Need more wood';
  else if (act === 'buy-worker') {
    if (bought(tryBuyWorker(state))) {
      world.syncWorkers(state.workers, state.unlockedRoomIndex);
      note = 'Worker hired';
    } else note = 'Need more wood';
  } else if (act === 'buy-axe') {
    const evolved = tryEvolveAxe(state);
    if (evolved.ok) {
      world.syncAxe(state.axeTier);
      playSfx('upgrade');
      note = `${AXE_TIERS[state.axeTier].name} axe awakened`;
    } else note = evolved.reason === 'cores' ? 'Need Malachite Cores' : 'Astral is the pinnacle';
  } else if (act === 'egg-wood' || act === 'egg-crystal') {
    const pet = hatchPet(state, act === 'egg-wood' ? 'wood' : 'crystal', Math.random);
    if (!pet) note = act === 'egg-wood' ? 'Need more wood' : 'Need Malachite Cores';
    else {
      world.syncPets(state.pets, state.equipped);
      showHatch(pet);
      hatchFanfare(pet.rarity);
      note = `${SPECIES_LABEL[pet.species]} hatched`;
    }
  } else if (act === 'merge-all' || act.startsWith('merge:')) {
    const results =
      act === 'merge-all'
        ? mergeAllPets(state)
        : (() => {
            const [, species, rarity] = act.split(':');
            const one = mergePets(state, species as GameState['pets'][number]['species'], rarity as GameState['pets'][number]['rarity']);
            return one ? [one] : [];
          })();
    if (results.length) {
      world.syncPets(state.pets, state.equipped);
      const last = results[results.length - 1].pet;
      note =
        results.length === 1
          ? `Merged into ${RARITY_LABEL[last.rarity]} ${SPECIES_LABEL[last.species]}!`
          : `Merged ${results.length} times · ${RARITY_LABEL[last.rarity]} ${SPECIES_LABEL[last.species]}!`;
      playSfx('merge');
      haptic([10, 24, 14]);
    } else note = 'Need 3 of the same pet';
  } else if (act.startsWith('equip:')) {
    const id = act.slice(6);
    note = tryEquip(state, id) ? 'Pet equipped' : 'Pet slots are full';
    world.syncPets(state.pets, state.equipped);
  } else if (act.startsWith('unequip:')) {
    tryUnequip(state, act.slice(8));
    world.syncPets(state.pets, state.equipped);
    note = 'Pet rests';
  } else if (act.startsWith('fight-')) {
    startFight(Number(act.slice(6)));
    return;
  } else if (act.startsWith('skill-')) {
    const id = act.slice(6) as SkillId;
    note = bought(buySkill(state, id)) ? 'Perk learned' : 'Need prestige crystals';
  } else if (act === 'auto-upgrade') {
    if (!autoUpgradeUnlocked(state)) note = 'Unlock Auto Upgrade at the shrine';
    else {
      const result = runAutoUpgrade(state);
      if (result.buys > 0) {
        world.syncWorkers(state.workers, state.unlockedRoomIndex);
        const gain = Math.max(0, result.dpsAfter - result.dpsBefore);
        note = `Auto-upgraded ×${result.buys} (+${formatNumber(gain)} DPS)`;
        playSfx('auto');
        persist();
      } else note = 'Need more wood';
    }
  } else if (act === 'prestige') {
    const result = rebirth(state);
    if (result.ok) {
      world.teleport(0, 2.2, 0);
      world.syncGates(0);
      world.syncWorkers(0, 0);
      note = `Reborn · +${formatNumber(result.gained)} crystals`;
      playSfx('prestige');
      haptic([12, 30, 18]);
    } else note = 'Reach 50K run wood first';
  } else if (act === 'unlock-next') {
    const next = ROOMS[state.unlockedRoomIndex + 1];
    if (next && tryUnlockNext(state)) {
      world.syncGates(state.unlockedRoomIndex);
      world.syncWorkers(state.workers, state.unlockedRoomIndex);
      const gateZPos = roomCenterZ(next.index) + 14 - 0.2;
      world.burst(0, 1.4, gateZPos, next.kind, 20);
      world.addShake(0.45);
      playSfx('gate');
      haptic(16);
      note = `${next.name} is open`;
    } else note = 'Need more wood';
  } else if (act === 'tp-hub') {
    world.teleport(0, 2.2, 0);
    closeSheet();
    return;
  } else if (act.startsWith('tp-')) {
    const index = Number(act.slice(3));
    const room = ROOMS[index];
    if (room && index <= state.unlockedRoomIndex) {
      world.teleport(0, roomCenterZ(index), 0);
      closeSheet();
      return;
    }
  }
  if (note) toast(note);
  paintSheet();
}

function readStick(): { x: number; y: number } {
  if (joyPointer != null) return { x: joyX, y: joyY };
  let x = 0;
  let y = 0;
  if (keys.has('arrowleft') || keys.has('a')) x -= 1;
  if (keys.has('arrowright') || keys.has('d')) x += 1;
  if (keys.has('arrowup') || keys.has('w')) y += 1;
  if (keys.has('arrowdown') || keys.has('s')) y -= 1;
  return { x, y };
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || fight) return;
  joyPointer = event.pointerId;
  originX = event.clientX;
  originY = event.clientY;
  joyX = 0;
  joyY = 0;
  stick.hidden = false;
  stick.style.left = `${originX}px`;
  stick.style.top = `${originY}px`;
  knob.style.transform = 'translate(0px, 0px)';
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {
    /* The pointer can already be gone on a canceled or synthetic event. */
  }
});

canvas.addEventListener('pointermove', (event) => {
  if (event.pointerId !== joyPointer) return;
  const reading = stickFromDrag(event.clientX - originX, event.clientY - originY);
  joyX = reading.x;
  joyY = reading.y;
  knob.style.transform = `translate(${reading.knobX}px, ${reading.knobY}px)`;
});

function endJoy(event: PointerEvent): void {
  if (event.pointerId !== joyPointer) return;
  joyPointer = null;
  joyX = 0;
  joyY = 0;
  stick.hidden = true;
}
canvas.addEventListener('pointerup', endJoy);
canvas.addEventListener('pointercancel', endJoy);
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

chopBtn.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  chopPointer = event.pointerId;
  boost = true;
  swingCd = 0;
  chopBtn.classList.add('hot');
});
const endChop = (event: PointerEvent) => {
  if (event.pointerId !== chopPointer) return;
  chopPointer = null;
  boost = false;
  chopBtn.classList.remove('hot');
};
chopBtn.addEventListener('pointerup', endChop);
chopBtn.addEventListener('pointercancel', endChop);

document.querySelectorAll<HTMLButtonElement>('#dock button').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (fight) return;
    const tab = btn.dataset.tab as SheetId;
    if (sheet === tab) closeSheet();
    else openSheet(tab);
  });
});
document.querySelector('#sheet-close')?.addEventListener('click', () => closeSheet());
sheetBody.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!target) return;
  const control = target.closest('button');
  if (control instanceof HTMLButtonElement && control.disabled) return;
  const act = target.dataset.act;
  if (act) handle(act);
});
const burstBtn = document.querySelector('#burst') as HTMLButtonElement;
const retreatBtn = document.querySelector('#retreat') as HTMLButtonElement;
burstBtn.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  burstSkill();
});
retreatBtn.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  retreat();
});
const gateBtn = document.querySelector('#gate-unlock') as HTMLButtonElement;
const locPill = document.querySelector('#loc-pill') as HTMLButtonElement;
gateBtn.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  handle('unlock-next');
});
locPill.addEventListener('click', () => {
  if (fight) return;
  if (sheet === 'map') closeSheet();
  else openSheet('map');
});

function guardDoubleTapZoom(el: Element): void {
  let lastEnd = 0;
  el.addEventListener('dblclick', (event) => event.preventDefault());
  el.addEventListener(
    'touchend',
    (event) => {
      const now = performance.now();
      if (now - lastEnd < 320) event.preventDefault();
      lastEnd = now;
    },
    { passive: false },
  );
}

document.querySelectorAll('#chop, #burst, #retreat, #gate-unlock, #loc-pill, #dock button, #sheet button').forEach((el) => {
  guardDoubleTapZoom(el);
});

for (const name of ['gesturestart', 'gesturechange'] as const) {
  document.addEventListener(
    name,
    (event) => {
      event.preventDefault();
    },
    { passive: false },
  );
}
banner.addEventListener('click', () => {
  banner.hidden = true;
});

window.addEventListener('keydown', (event) => {
  keys.add(event.key.toLowerCase());
  if (event.key === ' ') {
    event.preventDefault();
    boost = true;
    swingCd = 0;
    chopBtn.classList.add('hot');
  }
  if (event.key === 'Escape') closeSheet();
  if (event.key === 'Enter' && fight) burstSkill();
});
window.addEventListener('keyup', (event) => {
  keys.delete(event.key.toLowerCase());
  if (event.key === ' ') {
    boost = false;
    chopBtn.classList.remove('hot');
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) persist();
});
window.addEventListener('pagehide', () => persist());

if (loaded.found && loaded.offlineWood > 0) {
  const capped = loaded.elapsed >= OFFLINE_CAP_SECONDS - 1;
  toast(
    `Workers banked ${formatNumber(loaded.offlineWood)} wood over ${formatDuration(Math.min(loaded.elapsed, OFFLINE_CAP_SECONDS))}${capped ? ' (8h cap)' : ''}.`,
  );
}

const muteBtn = document.querySelector('#mute');
muteBtn?.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  event.stopPropagation();
  const off = toggleMuted();
  paintMute();
  if (!off) playSfx('upgrade');
});
paintMute();
bindAudioUnlock();

window.__TIMBER__ = {
  getState: () => state,
  petCount: () => world.petCount(),
  modelsLoaded: () => world.modelsLoaded(),
  chopCount: () => chops,
  pos: () => world.forestPosition(),
  teleport: (x: number, z: number) => world.teleport(x, z, 0),
  syncPets: () => world.syncPets(state.pets, state.equipped),
  debugGolden: () => world.forceGolden(),
  debugFrenzy: () => {
    frenzyLeft = FRENZY_SECONDS;
    frenzyCharge = 0;
  },
  primeImmortal: () => world.primeImmortal(),
};

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (!fight) {
    const stickVec = readStick();
    const moved = world.moveHero(dt, stickVec.x, stickVec.y);
    if (moved) hideHint();
    const tree = world.closestTree();
    if (tree) {
      const interval = 1 / chopsPerSecond(state, boost, frenzyLeft > 0);
      swingCd -= dt;
      let guard = 0;
      while (swingCd <= 0 && guard < 6) {
        swingCd += interval;
        guard += 1;
        chop(tree);
      }
    } else if (swingCd > 0) {
      swingCd = 0;
    }
    grantWood(state, passiveWoodPerSecond(state) * dt);
    workerFloat += dt;
    if (state.workers > 0 && workerFloat >= 1.6) {
      workerFloat = 0;
      const anchor = world.workerAnchor();
      if (anchor) spawnFloater(anchor, `+${formatNumber(passiveWoodPerSecond(state) * 1.6)}`, false);
    }
    const pad = world.nearbyPad();
    if (pad && !sheet && suppressPad !== pad) openSheet(pad);
    if (!pad) suppressPad = null;
    const gate = world.nearbyLockedGate();
    const nextGate = ROOMS[state.unlockedRoomIndex + 1];
    if (!sheet && gate && nextGate && gate.index === nextGate.index) {
      gateBtn.hidden = false;
      const label = `Unlock ${nextGate.name} · ${formatNumber(nextGate.cost)}`;
      if (gateBtn.textContent !== label) gateBtn.textContent = label;
    } else gateBtn.hidden = true;
    world.syncWorkers(state.workers, state.unlockedRoomIndex);
  } else {
    gateBtn.hidden = true;
    updateFight(dt);
    updateBossHud();
  }
  setText('#loc-name', locationLabel(fight ? null : world.currentRoom()));

  if (frenzyLeft > 0) frenzyLeft = Math.max(0, frenzyLeft - dt);
  world.setFrenzy(frenzyLeft > 0);
  const frenzyFill = document.querySelector('#frenzy-fill') as HTMLElement | null;
  const frenzyPill = document.querySelector('#frenzy-pill') as HTMLElement | null;
  document.querySelector('#app')?.classList.toggle('frenzy', frenzyLeft > 0);
  if (frenzyFill) frenzyFill.style.transform = `scaleX(${frenzyLeft > 0 ? 1 : frenzyCharge})`;
  if (frenzyPill) {
    frenzyPill.hidden = frenzyLeft <= 0;
    if (frenzyLeft > 0) frenzyPill.textContent = `FRENZY 3× · ${Math.ceil(frenzyLeft)}s`;
  }

  world.update(dt);
  world.render();
  setText('#hud-wood', formatNumber(state.wood));
  setText('#hud-core', formatNumber(state.malachite));
  setText('#hud-crystal', formatNumber(state.prestigeCrystals));
  setText('#hud-power', formatNumber(playerDps(state, 1)));
  updateFloaters(dt);
  updateTarget();

  if (sheet) {
    sheetAcc += dt;
    if (sheetAcc > 0.5) {
      sheetAcc = 0;
      paintSheet();
    }
  }
  saveAcc += dt;
  if (saveAcc > 4) {
    saveAcc = 0;
    persist();
  }
  requestAnimationFrame(frame);
}

window.setTimeout(() => hideHint(), 7000);
requestAnimationFrame(frame);
