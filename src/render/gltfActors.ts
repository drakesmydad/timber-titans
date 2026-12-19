import * as THREE from 'three';
import type { Species, TreeKind } from '../game/types';
import { cloneModel, fitModel, modelAnimations, tintModel, type ModelLibrary } from './assets';
import {
  createBoss,
  createLumberjack,
  createPet,
  createTree,
  type Rig,
  type TreeModel,
} from './models';
import { surface } from './models';

const TREE_KEY: Record<TreeKind, string[]> = {
  pine: ['pine', 'pineTall'],
  oak: ['oak', 'oakB'],
  birch: ['birch', 'birchB'],
  redwood: ['redwood', 'pineTall'],
  frost: ['frost', 'pine'],
  ember: ['ember', 'oakB'],
  astral: ['astral', 'birch'],
  crystal: ['astral', 'pineTall'],
  immortal: ['immortal', 'oak'],
};

const TREE_HEIGHT: Record<TreeKind, number> = {
  pine: 3.4,
  oak: 3.8,
  birch: 4.2,
  redwood: 5.4,
  frost: 3.6,
  ember: 3.7,
  astral: 4.0,
  crystal: 4.0,
  immortal: 7.2,
};

const TREE_TINT: Record<TreeKind, { leaf?: number; bark?: number; emissive?: number; ei?: number }> = {
  pine: { leaf: 0x2f8f45, bark: 0x6b4428 },
  oak: { leaf: 0xd4652a, bark: 0x5c3a22 },
  birch: { leaf: 0xf0c44a, bark: 0xf3f0e6 },
  redwood: { leaf: 0xc4453a, bark: 0x6a2a28 },
  frost: { leaf: 0xd7f4ff, bark: 0xe7f4fb, emissive: 0x9fe7ff, ei: 0.18 },
  ember: { leaf: 0xff6a2a, bark: 0x2a2428, emissive: 0xff4a12, ei: 0.45 },
  astral: { leaf: 0xc084fc, bark: 0x3a2a78, emissive: 0x8b5cf6, ei: 0.55 },
  crystal: { leaf: 0x9af0ff, bark: 0x6a4ee0, emissive: 0x22d3ee, ei: 0.6 },
  immortal: { leaf: 0x3ea85a, bark: 0x6a3d1d, emissive: 0x1d5c28, ei: 0.12 },
};

export function createWorldTree(library: ModelLibrary, kind: TreeKind, variant = 0): TreeModel {
  const keys = TREE_KEY[kind];
  const key = keys[variant % keys.length];
  const cloned = cloneModel(library, key);
  if (!cloned) return createTree(kind);

  const group = new THREE.Group();
  const canopy = new THREE.Group();
  group.add(canopy);
  fitModel(cloned, TREE_HEIGHT[kind]);
  canopy.add(cloned);
  const flash = tintModel(cloned, TREE_TINT[kind]);
  const pulse = flash.filter((mat) => (mat.emissiveIntensity ?? 0) > 0.2);
  const spin: THREE.Object3D[] = [];

  if (kind === 'immortal' || kind === 'astral' || kind === 'crystal') {
    const rune = surface(kind === 'immortal' ? 0xffd56a : 0xe9d5ff, {
      emissive: kind === 'immortal' ? 0xffb020 : 0xc084fc,
      ei: 1.05,
      rough: 0.25,
      metal: 0.2,
    });
    pulse.push(rune);
    flash.push(rune);
    for (const y of kind === 'immortal' ? [1.1, 2.3, 3.5] : [1.2, 2.2]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(kind === 'immortal' ? 0.85 : 0.42, 0.05, 6, 18), rune);
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      group.add(band);
      spin.push(band);
    }
  }

  return { group, canopy, pulse, flash, spin };
}

export interface HeroActor extends Rig {
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  active?: string;
}

export function createWorldHero(library: ModelLibrary, shirt = 0xc0392b, scale = 1): HeroActor {
  const cloned = cloneModel(library, 'hero');
  if (!cloned) return createLumberjack(shirt, scale);

  const group = new THREE.Group();
  group.scale.setScalar(scale);
  fitModel(cloned, 1.85);
  // Quaternius workers face +Z; the game hero faces -Z.
  cloned.rotation.y = Math.PI;
  group.add(cloned);

  const axe = cloneModel(library, 'axe') ?? new THREE.Group();
  const hand =
    cloned.getObjectByName('FistR') ??
    cloned.getObjectByName('Fist.R') ??
    cloned.getObjectByName('Hand.R');
  if (hand) {
    axe.position.set(0.02, 0.06, 0.04);
    axe.rotation.set(-1.35, 0.55, 2.35);
    hand.add(axe);
  } else {
    axe.position.set(0.28, 0.95, -0.12);
    axe.rotation.set(0.2, 0, 0.4);
    group.add(axe);
  }
  // Fit after parenting so the bone scale is included. Longest edge ≈ torso height.
  group.updateWorldMatrix(true, true);
  const axeBox = new THREE.Box3().setFromObject(axe);
  const axeSize = new THREE.Vector3();
  axeBox.getSize(axeSize);
  const longest = Math.max(axeSize.x, axeSize.y, axeSize.z, 0.001);
  axe.scale.multiplyScalar(0.82 / longest);
  axe.userData.baseScale = axe.scale.x;

  const bladeMat = surface(0xc9854a, { metal: 0.2, rough: 0.45 });
  const mixer = new THREE.AnimationMixer(cloned);
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const clip of modelAnimations(library, 'hero')) {
    actions[clip.name] = mixer.clipAction(clip);
  }
  actions.Idle?.play();

  const dummy = new THREE.Group();
  return {
    group,
    body: dummy,
    leftLeg: dummy,
    rightLeg: dummy,
    leftArm: dummy,
    rightArm: dummy,
    axe,
    bladeMat,
    ornaments: new THREE.Group(),
    mixer,
    actions,
    active: 'Idle',
  };
}

export function stepHeroActor(
  hero: HeroActor,
  dt: number,
  moving: boolean,
  swinging: boolean,
): void {
  if (!hero.mixer || !hero.actions) return;
  const next = swinging && hero.actions.SwordSlash ? 'SwordSlash' : moving ? 'Run' : 'Idle';
  if (hero.active !== next && hero.actions[next]) {
    const prev = hero.active ? hero.actions[hero.active] : undefined;
    const action = hero.actions[next];
    action.reset().fadeIn(0.12).play();
    prev?.fadeOut(0.12);
    hero.active = next;
  }
  hero.mixer.update(dt);
}

export function tintAxe(hero: HeroActor, tier: number): void {
  const looks = [
    { color: 0xc9854a, metal: 0.15, ei: 0, emissive: 0x000000 },
    { color: 0xd5dde6, metal: 0.85, ei: 0.1, emissive: 0x22303c },
    { color: 0xffd15c, metal: 0.8, ei: 0.25, emissive: 0x8a5a00 },
    { color: 0x9af6ff, metal: 0.35, ei: 0.8, emissive: 0x1ad4ff },
    { color: 0x4dffb0, metal: 0.4, ei: 0.75, emissive: 0x0e8f55 },
    { color: 0xe0b0ff, metal: 0.45, ei: 0.95, emissive: 0x9b4dff },
  ];
  const look = looks[Math.max(0, Math.min(looks.length - 1, tier))];
  hero.axe.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) {
      const mat = raw as THREE.MeshStandardMaterial;
      if (!mat?.color) continue;
      if (/wood|dark/i.test(mat.name)) continue;
      mat.color.setHex(look.color);
      mat.metalness = look.metal;
      mat.emissive = mat.emissive ?? new THREE.Color();
      mat.emissive.setHex(look.emissive);
      mat.emissiveIntensity = look.ei;
    }
  });
  const base = typeof hero.axe.userData.baseScale === 'number' ? hero.axe.userData.baseScale : hero.axe.scale.x;
  hero.axe.userData.baseScale = base;
  hero.axe.scale.setScalar(base * (1 + tier * 0.04));
}

const PET_KEY: Record<Species, string> = {
  slime: 'slime',
  golem: 'golem',
  fox: 'fox',
  owl: 'owl',
  drake: 'dragon',
};

export function createWorldPet(library: ModelLibrary, species: Species): { group: THREE.Group; mixer?: THREE.AnimationMixer } {
  const key = PET_KEY[species];
  const cloned = cloneModel(library, key);
  if (!cloned) return { group: createPet(species) };
  const group = new THREE.Group();
  fitModel(cloned, 0.72);
  cloned.rotation.y = Math.PI;
  group.add(cloned);
  const mixer = new THREE.AnimationMixer(cloned);
  const clips = modelAnimations(library, key);
  const idle = clips.find((clip) => /idle|flying|static/i.test(clip.name)) ?? clips[0];
  if (idle) mixer.clipAction(idle).play();
  return { group, mixer };
}

export function createWorldBoss(
  library: ModelLibrary,
  index: number,
): { group: THREE.Group; materials: THREE.MeshStandardMaterial[]; mixer?: THREE.AnimationMixer } {
  const key = index === 0 ? 'orc' : index === 1 ? 'yeti' : 'ghost';
  const cloned = cloneModel(library, key);
  if (!cloned) return createBoss(index);
  const group = new THREE.Group();
  fitModel(cloned, index === 2 ? 2.8 : 2.6);
  cloned.rotation.y = Math.PI;
  group.add(cloned);
  const materials: THREE.MeshStandardMaterial[] = [];
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) {
      const mat = raw as THREE.MeshStandardMaterial;
      if (mat?.emissive) {
        mat.emissive.setHex(index === 0 ? 0x1b5e20 : index === 1 ? 0x88aacc : 0x67e8f9);
        mat.emissiveIntensity = 0.25;
        materials.push(mat);
      }
    }
  });
  const mixer = new THREE.AnimationMixer(cloned);
  const clips = modelAnimations(library, key);
  const idle = clips.find((clip) => /idle/i.test(clip.name)) ?? clips[0];
  if (idle) mixer.clipAction(idle).play();
  return { group, materials, mixer };
}

export function placeProp(
  library: ModelLibrary,
  key: string,
  height: number,
  x: number,
  z: number,
  rot = 0,
): THREE.Group | null {
  const cloned = cloneModel(library, key);
  if (!cloned) return null;
  const group = new THREE.Group();
  fitModel(cloned, height);
  group.add(cloned);
  group.position.set(x, 0, z);
  group.rotation.y = rot;
  return group;
}
