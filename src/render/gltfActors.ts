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

const PET_TINT: Record<Species, number> = {
  slime: 0x9be85a,
  golem: 0x3f8f55,
  fox: 0xf27d32,
  owl: 0xd5e6ff,
  drake: 0xff6a32,
};

/** Ankle-to-knee. About 40% shorter than the previous 0.72 fox. */
const PET_HEIGHT = 0.44;

/**
 * Bake skinned pets into static meshes in world space.
 * Owl and golem ship with a 100× armature and a 0.01 bind inverse. On iPhone
 * that combination frustum-culls or collapses the skinned vertices, leaving
 * only the rarity ring. A static mesh uses the same posed vertices the CPU
 * already measured, so every species stays visible.
 */
function bakeStaticMesh(root: THREE.Object3D): THREE.Group {
  root.updateWorldMatrix(true, true);
  const baked = new THREE.Group();
  const v = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  root.traverse((obj) => {
    const srcMesh = obj as THREE.SkinnedMesh;
    if (!srcMesh.isMesh) return;
    const src = srcMesh.geometry;
    const position = src.getAttribute('position');
    if (!position || position.count === 0) return;
    const count = position.count;
    const positions = new Float32Array(count * 3);
    const normalAttr = src.getAttribute('normal');
    const normals = normalAttr ? new Float32Array(count * 3) : null;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(srcMesh.matrixWorld);
    for (let i = 0; i < count; i++) {
      if (srcMesh.isSkinnedMesh) srcMesh.getVertexPosition(i, v);
      else v.fromBufferAttribute(position, i);
      v.applyMatrix4(srcMesh.matrixWorld);
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) return;
      positions[i * 3] = v.x;
      positions[i * 3 + 1] = v.y;
      positions[i * 3 + 2] = v.z;
      if (normals && normalAttr) {
        nrm.fromBufferAttribute(normalAttr, i).applyMatrix3(normalMatrix).normalize();
        normals[i * 3] = nrm.x;
        normals[i * 3 + 1] = nrm.y;
        normals[i * 3 + 2] = nrm.z;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if (normals) geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    const uv = src.getAttribute('uv');
    if (uv) geo.setAttribute('uv', uv.clone());
    if (src.index) geo.setIndex(src.index.clone());
    const mats = Array.isArray(srcMesh.material) ? srcMesh.material : [srcMesh.material];
    for (const mat of mats) {
      if (mat) mat.side = THREE.DoubleSide;
    }
    const mesh = new THREE.Mesh(geo, srcMesh.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    baked.add(mesh);
  });
  return baked;
}

function liftDarkMaterials(root: THREE.Object3D, tint: number): void {
  const tintColor = new THREE.Color(tint);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) {
      const mat = raw as THREE.MeshStandardMaterial;
      if (!mat?.color) continue;
      mat.side = THREE.DoubleSide;
      if (/eye/i.test(mat.name ?? '')) continue;
      if (mat.map) continue;
      const lum = mat.color.r * 0.2126 + mat.color.g * 0.7152 + mat.color.b * 0.0722;
      if (lum >= 0.12) continue;
      mat.color.copy(tintColor);
      if (mat.emissive) {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  });
}

export function createWorldPet(library: ModelLibrary, species: Species): { group: THREE.Group; mixer?: THREE.AnimationMixer } {
  const cloned = cloneModel(library, PET_KEY[species]);
  const procedural = () => ({ group: createPet(species) });
  if (!cloned) return procedural();
  const baked = bakeStaticMesh(cloned);
  if (baked.children.length === 0) return procedural();
  liftDarkMaterials(baked, PET_TINT[species]);
  fitModel(baked, PET_HEIGHT);
  const size = new THREE.Vector3();
  new THREE.Box3().setFromObject(baked).getSize(size);
  if (!Number.isFinite(size.y) || size.y < 0.05) return procedural();
  baked.rotation.y = Math.PI;
  const group = new THREE.Group();
  group.add(baked);
  return { group };
}

const BOSS_LOOK: { key: string; tint: number; height: number }[] = [
  { key: 'orc', tint: 0x3ea85a, height: 2.5 },
  { key: 'golem', tint: 0xb07a3a, height: 2.85 },
  { key: 'skeleton', tint: 0xf0c44a, height: 2.95 },
  { key: 'golem', tint: 0xe15a48, height: 3.45 },
  { key: 'yeti', tint: 0xb9e6ff, height: 3.15 },
  { key: 'dragon', tint: 0xff5a22, height: 3.25 },
  { key: 'ghost', tint: 0xc084fc, height: 3.05 },
];

function containsSkinned(root: THREE.Object3D): boolean {
  let skinned = false;
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) skinned = true;
  });
  return skinned;
}

function tintBoss(root: THREE.Object3D, tint: number): THREE.MeshStandardMaterial[] {
  const materials: THREE.MeshStandardMaterial[] = [];
  const color = new THREE.Color(tint);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) {
      const mat = raw as THREE.MeshStandardMaterial;
      if (!mat?.emissive || !mat.color) continue;
      mat.emissive.copy(color);
      mat.emissiveIntensity = Math.max(mat.emissiveIntensity || 0, 0.38);
      const lum = mat.color.r * 0.2126 + mat.color.g * 0.7152 + mat.color.b * 0.0722;
      if (!mat.map && lum < 0.2) mat.color.lerp(color, 0.72);
      mat.side = THREE.DoubleSide;
      materials.push(mat);
    }
  });
  return materials;
}

export function createWorldBoss(
  library: ModelLibrary,
  index: number,
): { group: THREE.Group; materials: THREE.MeshStandardMaterial[]; mixer?: THREE.AnimationMixer } {
  const look = BOSS_LOOK[index] ?? BOSS_LOOK[0];
  const cloned = cloneModel(library, look.key);
  if (!cloned) {
    const fallback = createBoss(Math.min(index, 2));
    fallback.group.scale.setScalar(look.height / 2.6);
    return { group: fallback.group, materials: fallback.materials };
  }
  let visual: THREE.Object3D = cloned;
  if (containsSkinned(cloned)) {
    const baked = bakeStaticMesh(cloned);
    if (baked.children.length > 0) visual = baked;
  }
  const group = new THREE.Group();
  fitModel(visual, look.height);
  const materials = tintBoss(visual, look.tint);
  visual.rotation.y = Math.PI;
  group.add(visual);
  let mixer: THREE.AnimationMixer | undefined;
  if (visual === cloned) {
    mixer = new THREE.AnimationMixer(cloned);
    const clips = modelAnimations(library, look.key);
    const idle = clips.find((clip) => /idle|flying|static/i.test(clip.name)) ?? clips[0];
    if (idle) mixer.clipAction(idle).play();
  }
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
