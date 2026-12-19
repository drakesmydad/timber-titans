import * as THREE from 'three';
import type { Species, TreeKind } from '../game/types';
import { textures } from './textures';

export interface Rig {
  group: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  axe: THREE.Group;
  bladeMat: THREE.MeshStandardMaterial;
  ornaments: THREE.Group;
}

export interface TreeModel {
  group: THREE.Group;
  canopy: THREE.Group;
  pulse: THREE.MeshStandardMaterial[];
  flash: THREE.MeshStandardMaterial[];
  spin: THREE.Object3D[];
}

export interface SwingState {
  t: number;
}

const AXE_LOOK = [
  { color: 0xc9854a, metal: 0.08, rough: 0.62, emissive: 0x000000, ei: 0, scale: 1 },
  { color: 0xd5dde6, metal: 0.82, rough: 0.28, emissive: 0x22303c, ei: 0.15, scale: 1.08 },
  { color: 0xffd15c, metal: 0.72, rough: 0.3, emissive: 0x8a5a00, ei: 0.35, scale: 1.16 },
  { color: 0x9af6ff, metal: 0.25, rough: 0.16, emissive: 0x1ad4ff, ei: 0.85, scale: 1.22 },
  { color: 0x4dffb0, metal: 0.3, rough: 0.2, emissive: 0x0e8f55, ei: 0.8, scale: 1.28 },
  { color: 0xe0b0ff, metal: 0.4, rough: 0.18, emissive: 0x9b4dff, ei: 0.95, scale: 1.36 },
];

const SPHERE = new THREE.SphereGeometry(1, 10, 8);
const CAPSULE = new THREE.CapsuleGeometry(1, 1, 4, 8);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
const CONE = new THREE.ConeGeometry(1, 1, 7);
const ICO = new THREE.IcosahedronGeometry(1, 0);
const OCTA = new THREE.OctahedronGeometry(1, 0);
const DODE = new THREE.DodecahedronGeometry(1, 0);
const TORUS = new THREE.TorusGeometry(1, 0.08, 6, 16);

export function surface(
  color: number,
  opts: { emissive?: number; ei?: number; metal?: number; rough?: number; map?: THREE.Texture } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: opts.map,
    roughness: opts.rough ?? 0.78,
    metalness: opts.metal ?? 0.04,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.ei ?? (opts.emissive ? 0.5 : 0),
    flatShading: true,
  });
}

function mesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  shadow = false,
): THREE.Mesh {
  const item = new THREE.Mesh(geo, material);
  item.position.set(x, y, z);
  item.scale.set(sx, sy, sz);
  item.castShadow = shadow;
  item.receiveShadow = true;
  parent.add(item);
  return item;
}

function pivot(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function tracked(material: THREE.MeshStandardMaterial, flash: THREE.MeshStandardMaterial[]): THREE.MeshStandardMaterial {
  flash.push(material);
  return material;
}

export function createLumberjack(shirt = 0xc0392b, scale = 1): Rig {
  const group = new THREE.Group();
  group.scale.setScalar(scale);
  const lib = textures();
  const skin = surface(0xf3c3a1, { rough: 0.86 });
  const flannel = surface(shirt, { rough: 0.78, map: shirt === 0xc0392b ? lib.plaid : undefined });
  const vest = surface(0x2f3d28, { rough: 0.86 });
  const pants = surface(0x2c4c7c, { rough: 0.84 });
  const boot = surface(0x4a2e1d, { rough: 0.9 });
  const beanie = surface(0x1f6b45, { rough: 0.75 });
  const beard = surface(0x7a4a2a, { rough: 0.9 });
  const leather = surface(0x6b3f22, { rough: 0.84 });
  const buckle = surface(0xe0c070, { metal: 0.7, rough: 0.3 });
  const eyeWhite = surface(0xfff8ee, { rough: 0.35 });
  const pupil = surface(0x1c2430, { rough: 0.3 });

  const body = new THREE.Group();
  group.add(body);

  const leftLeg = pivot(group, -0.14, 0.74, 0);
  mesh(leftLeg, CAPSULE, pants, 0, -0.28, 0, 0.11, 0.28, 0.11, true);
  mesh(leftLeg, SPHERE, boot, 0, -0.62, 0.04, 0.13, 0.08, 0.16, true);
  const rightLeg = pivot(group, 0.14, 0.74, 0);
  mesh(rightLeg, CAPSULE, pants, 0, -0.28, 0, 0.11, 0.28, 0.11, true);
  mesh(rightLeg, SPHERE, boot, 0, -0.62, 0.04, 0.13, 0.08, 0.16, true);

  mesh(body, CAPSULE, flannel, 0, 1.05, 0, 0.28, 0.28, 0.22, true);
  mesh(body, SPHERE, vest, 0, 1.08, 0.02, 0.32, 0.24, 0.22, true);
  mesh(body, CYL, leather, 0, 0.78, 0, 0.3, 0.06, 0.24, false);
  mesh(body, SPHERE, buckle, 0, 0.78, 0.22, 0.06, 0.05, 0.03, false);
  mesh(body, SPHERE, leather, 0.02, 1.02, 0.22, 0.16, 0.2, 0.1, true);

  mesh(body, SPHERE, skin, 0, 1.56, 0, 0.22, 0.22, 0.22, true);
  mesh(body, SPHERE, beanie, 0, 1.74, -0.02, 0.24, 0.16, 0.24, true);
  mesh(body, SPHERE, beanie, 0, 1.64, -0.16, 0.16, 0.04, 0.12, false);
  mesh(body, SPHERE, beard, 0, 1.42, -0.12, 0.16, 0.12, 0.1, true);
  mesh(body, SPHERE, eyeWhite, -0.08, 1.58, -0.18, 0.05, 0.055, 0.03, false);
  mesh(body, SPHERE, eyeWhite, 0.08, 1.58, -0.18, 0.05, 0.055, 0.03, false);
  mesh(body, SPHERE, pupil, -0.08, 1.58, -0.205, 0.028, 0.032, 0.02, false);
  mesh(body, SPHERE, pupil, 0.08, 1.58, -0.205, 0.028, 0.032, 0.02, false);

  const leftArm = pivot(group, -0.4, 1.26, 0);
  mesh(leftArm, SPHERE, flannel, 0, 0.02, 0, 0.12, 0.12, 0.12, true);
  mesh(leftArm, CAPSULE, flannel, 0, -0.22, 0, 0.09, 0.2, 0.09, true);
  mesh(leftArm, SPHERE, skin, 0, -0.5, 0, 0.08, 0.08, 0.08, false);
  const rightArm = pivot(group, 0.4, 1.26, 0);
  mesh(rightArm, SPHERE, flannel, 0, 0.02, 0, 0.12, 0.12, 0.12, true);
  mesh(rightArm, CAPSULE, flannel, 0, -0.22, 0, 0.09, 0.2, 0.09, true);
  mesh(rightArm, SPHERE, skin, 0, -0.5, 0, 0.08, 0.08, 0.08, false);

  const axe = new THREE.Group();
  axe.position.set(0, -0.5, 0.02);
  rightArm.add(axe);
  const bladeMat = surface(AXE_LOOK[0].color, { metal: 0.08, rough: 0.62 });
  const ornaments = new THREE.Group();
  axe.add(ornaments);
  buildAxe(axe, bladeMat, ornaments, 0);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 14),
    new THREE.MeshBasicMaterial({ color: 0x0d1a12, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  return { group, body, leftLeg, rightLeg, leftArm, rightArm, axe, bladeMat, ornaments };
}

function buildAxe(
  axe: THREE.Group,
  bladeMat: THREE.MeshStandardMaterial,
  ornaments: THREE.Group,
  tier: number,
): void {
  for (const child of [...axe.children]) {
    if (child !== ornaments) axe.remove(child);
  }
  ornaments.clear();
  const look = AXE_LOOK[Math.max(0, Math.min(AXE_LOOK.length - 1, tier))];
  bladeMat.color.setHex(look.color);
  bladeMat.emissive.setHex(look.emissive);
  bladeMat.emissiveIntensity = look.ei;
  bladeMat.metalness = look.metal;
  bladeMat.roughness = look.rough;
  const handle = surface(0x6b3f22, { rough: 0.84, map: textures().timber });
  const wrap = surface(0x3a2416, { rough: 0.9 });
  mesh(axe, CYL, handle, 0, -0.18, 0, 0.035, 0.72, 0.035, true);
  mesh(axe, CYL, wrap, 0, -0.02, 0, 0.045, 0.16, 0.045, false);

  if (tier <= 0) {
    mesh(axe, SPHERE, bladeMat, 0.1, -0.6, -0.08, 0.08, 0.22, 0.2, true);
    mesh(axe, CONE, bladeMat, 0.1, -0.6, -0.28, 0.08, 0.22, 0.08, true).rotation.x = Math.PI / 2;
  } else if (tier === 1) {
    mesh(axe, SPHERE, bladeMat, 0.12, -0.6, -0.1, 0.07, 0.26, 0.24, true);
    mesh(axe, CONE, bladeMat, 0.12, -0.58, -0.34, 0.1, 0.28, 0.06, true).rotation.x = Math.PI / 2;
  } else if (tier === 2) {
    mesh(axe, SPHERE, bladeMat, 0.12, -0.6, -0.1, 0.08, 0.28, 0.26, true);
    mesh(axe, CONE, bladeMat, 0.14, -0.52, -0.36, 0.12, 0.3, 0.07, true).rotation.x = Math.PI / 2;
    mesh(axe, CONE, bladeMat, 0.14, -0.7, -0.34, 0.1, 0.24, 0.06, true).rotation.x = Math.PI / 2;
  } else if (tier === 3) {
    mesh(axe, OCTA, bladeMat, 0.12, -0.6, -0.16, 0.12, 0.28, 0.22, true);
    mesh(axe, OCTA, bladeMat, 0.12, -0.6, -0.38, 0.08, 0.18, 0.16, true);
  } else if (tier === 4) {
    mesh(axe, DODE, bladeMat, 0.12, -0.6, -0.14, 0.16, 0.22, 0.2, true);
    mesh(axe, CONE, bladeMat, 0.12, -0.6, -0.38, 0.12, 0.28, 0.08, true).rotation.x = Math.PI / 2;
  } else {
    mesh(axe, OCTA, bladeMat, 0.12, -0.6, -0.16, 0.14, 0.3, 0.24, true);
    mesh(axe, CONE, bladeMat, 0.18, -0.48, -0.28, 0.08, 0.26, 0.06, true).rotation.z = 0.6;
    mesh(axe, CONE, bladeMat, 0.18, -0.74, -0.28, 0.08, 0.26, 0.06, true).rotation.z = -0.6;
  }

  if (tier >= 3) {
    const gem = mesh(
      ornaments,
      OCTA,
      surface(look.color, { emissive: look.emissive || look.color, ei: 1.1, rough: 0.2 }),
      0,
      -0.2,
      0.08,
      0.08,
      0.08,
      0.08,
    );
    gem.castShadow = false;
  }
  if (tier >= 5) {
    mesh(
      ornaments,
      OCTA,
      surface(0xf4e6ff, { emissive: 0xc084fc, ei: 1.2, rough: 0.15 }),
      0.16,
      -0.42,
      -0.1,
      0.06,
      0.06,
      0.06,
    );
  }
  axe.scale.setScalar(look.scale);
}

export function applyAxeTier(rig: Rig, tier: number): void {
  buildAxe(rig.axe, rig.bladeMat, rig.ornaments, tier);
}

export function triggerSwing(swing: SwingState): void {
  if (swing.t <= 0) swing.t = 0.001;
}

export function stepRig(rig: Rig, dt: number, moving: boolean, swing: SwingState, phase: { v: number }): void {
  phase.v += dt * (moving ? 11 : 2.4);
  const leg = moving ? Math.sin(phase.v) * 0.72 : 0;
  const bob = moving ? Math.abs(Math.sin(phase.v)) * 0.07 : Math.sin(phase.v) * 0.012;
  rig.body.position.y = bob;
  rig.leftLeg.rotation.x = leg;
  rig.rightLeg.rotation.x = -leg;
  rig.leftArm.rotation.x = -leg * 0.5;

  if (swing.t > 0) {
    swing.t += dt * 7.4;
    const t = swing.t;
    let angle: number;
    if (t < 0.28) angle = -1.05 * (t / 0.28);
    else if (t < 0.52) angle = -1.05 + ((t - 0.28) / 0.24) * 2.5;
    else angle = 1.45 * (1 - Math.min(1, (t - 0.52) / 0.48));
    rig.rightArm.rotation.x = angle;
    rig.axe.rotation.z = Math.sin(Math.min(t, 1) * Math.PI) * 0.25;
    if (t >= 1) {
      swing.t = 0;
      rig.axe.rotation.z = 0;
    }
  } else {
    rig.rightArm.rotation.x = moving ? 0.25 + leg * 0.2 : 0.32;
    rig.axe.rotation.z = 0;
  }
}

function addRoots(group: THREE.Group, bark: THREE.Material, radius: number): void {
  for (const [x, z, rot] of [
    [radius * 1.4, 0.1, 0.4],
    [-radius * 1.3, 0.2, -0.5],
    [0.15, -radius * 1.4, 1.2],
    [-0.2, radius * 1.3, -1.1],
  ] as [number, number, number][]) {
    const root = mesh(group, CAPSULE, bark, x, 0.1, z, radius * 0.35, radius * 0.55, radius * 0.35, true);
    root.rotation.z = rot;
    root.rotation.x = 1.15;
  }
}

export function createTree(kind: TreeKind): TreeModel {
  const group = new THREE.Group();
  const canopy = new THREE.Group();
  group.add(canopy);
  const pulse: THREE.MeshStandardMaterial[] = [];
  const flash: THREE.MeshStandardMaterial[] = [];
  const spin: THREE.Object3D[] = [];
  const lib = textures();
  const barkKey = kind === 'crystal' ? 'astral' : kind;
  const bark = tracked(surface(0xffffff, { map: lib.bark[barkKey] ?? lib.bark.pine, rough: 0.86 }), flash);
  const leafMap = lib.canopy[barkKey] ?? lib.canopy.pine;

  if (kind === 'pine') {
    mesh(group, CYL, bark, 0, 0.7, 0, 0.16, 1.4, 0.16, true);
    addRoots(group, bark, 0.18);
    const leaf = tracked(surface(0xffffff, { map: leafMap, rough: 0.7 }), flash);
    const heights = [1.45, 2.05, 2.55, 2.95];
    const radii = [1.05, 0.82, 0.58, 0.34];
    for (let i = 0; i < 4; i++) {
      mesh(canopy, CONE, leaf, 0, heights[i], 0, radii[i], 1.05 - i * 0.12, radii[i], true);
    }
  } else if (kind === 'oak') {
    mesh(group, CYL, bark, 0, 0.85, 0, 0.28, 1.7, 0.28, true);
    addRoots(group, bark, 0.34);
    const leaf = tracked(surface(0xffffff, { map: leafMap, rough: 0.68 }), flash);
    const puffs: [number, number, number, number][] = [
      [0, 2.35, 0, 1.05],
      [0.62, 2.05, 0.18, 0.62],
      [-0.55, 2.1, -0.15, 0.58],
      [0.15, 2.75, -0.35, 0.5],
      [-0.2, 2.55, 0.42, 0.48],
    ];
    for (const [x, y, z, s] of puffs) mesh(canopy, ICO, leaf, x, y, z, s, s * 0.82, s, true);
  } else if (kind === 'birch') {
    mesh(group, CYL, bark, 0, 1.2, 0, 0.14, 2.4, 0.14, true);
    addRoots(group, bark, 0.16);
    const band = surface(0x2a2a2a, { rough: 0.5 });
    for (const y of [0.55, 1.15, 1.75]) mesh(group, CYL, band, 0, y, 0, 0.16, 0.07, 0.16, false);
    const gold = tracked(surface(0xffffff, { map: leafMap, emissive: 0x8a6a10, ei: 0.28, rough: 0.45 }), flash);
    pulse.push(gold);
    mesh(canopy, ICO, gold, 0, 2.75, 0, 0.9, 1.05, 0.9, true);
    mesh(canopy, ICO, gold, 0.4, 2.45, 0.15, 0.48, 0.5, 0.48, true);
    mesh(canopy, ICO, gold, -0.35, 2.5, -0.2, 0.42, 0.46, 0.42, true);
  } else if (kind === 'redwood') {
    mesh(group, CYL, bark, 0, 1.5, 0, 0.3, 3.0, 0.3, true);
    addRoots(group, bark, 0.36);
    const leaf = tracked(surface(0xffffff, { map: leafMap, emissive: 0xc4453a, ei: 0.12, rough: 0.62 }), flash);
    pulse.push(leaf);
    mesh(canopy, CONE, leaf, 0, 3.15, 0, 1.15, 1.3, 1.15, true);
    mesh(canopy, CONE, leaf, 0, 3.85, 0, 0.82, 1.15, 0.82, true);
    mesh(canopy, CONE, leaf, 0, 4.45, 0, 0.48, 0.9, 0.48, true);
  } else if (kind === 'frost') {
    mesh(group, CYL, bark, 0, 0.95, 0, 0.18, 1.9, 0.18, true);
    addRoots(group, bark, 0.2);
    const leaf = tracked(surface(0xffffff, { map: leafMap, emissive: 0x9fe7ff, ei: 0.35, rough: 0.4 }), flash);
    pulse.push(leaf);
    mesh(canopy, CONE, leaf, 0, 1.85, 0, 1.0, 1.05, 1.0, true);
    mesh(canopy, CONE, leaf, 0, 2.5, 0, 0.72, 0.95, 0.72, true);
    mesh(canopy, CONE, leaf, 0, 3.05, 0, 0.42, 0.75, 0.42, true);
    const ice = tracked(surface(0xe8fbff, { emissive: 0xb9f0ff, ei: 0.55, rough: 0.2, metal: 0.15 }), flash);
    pulse.push(ice);
    mesh(canopy, OCTA, ice, 0.28, 2.7, 0.1, 0.12, 0.18, 0.12, false);
  } else if (kind === 'ember') {
    mesh(group, CYL, bark, 0, 0.95, 0, 0.2, 1.9, 0.2, true);
    addRoots(group, bark, 0.22);
    const seam = tracked(surface(0xff6a2a, { emissive: 0xff4a12, ei: 0.8, rough: 0.35 }), flash);
    pulse.push(seam);
    mesh(group, CYL, seam, 0.12, 0.9, 0.08, 0.04, 1.5, 0.04, false);
    const leaf = tracked(surface(0xffffff, { map: leafMap, emissive: 0xff6a2a, ei: 0.55, rough: 0.5 }), flash);
    pulse.push(leaf);
    mesh(canopy, ICO, leaf, 0, 2.35, 0, 0.85, 0.7, 0.85, true);
    mesh(canopy, ICO, leaf, 0.4, 2.15, 0.15, 0.45, 0.4, 0.45, true);
    mesh(canopy, ICO, leaf, -0.35, 2.55, -0.1, 0.4, 0.38, 0.4, true);
  } else if (kind === 'astral' || kind === 'crystal') {
    const glowBark = tracked(
      surface(0xffffff, { map: lib.bark.astral, emissive: 0x6d28d9, ei: 0.55, rough: 0.35, metal: 0.15 }),
      flash,
    );
    pulse.push(glowBark);
    mesh(group, CYL, glowBark, 0, 1.25, 0, 0.2, 2.5, 0.2, true);
    addRoots(group, glowBark, 0.22);
    const crystal = tracked(surface(0xffffff, { map: leafMap, emissive: 0xc084fc, ei: 0.85, rough: 0.18 }), flash);
    pulse.push(crystal);
    for (const [x, y, z, s] of [
      [0.42, 2.4, 0.1, 0.32],
      [-0.38, 2.9, -0.12, 0.38],
      [0.05, 3.5, 0.15, 0.28],
      [-0.45, 1.85, 0.3, 0.2],
      [0.5, 1.95, -0.25, 0.22],
    ] as [number, number, number, number][]) {
      const shard = mesh(canopy, OCTA, crystal, x, y, z, s, s * 1.3, s, true);
      spin.push(shard);
    }
  } else {
    const immortalBark = tracked(
      surface(0xffffff, { map: lib.bark.immortal, emissive: 0x3a2010, ei: 0.12, rough: 0.82 }),
      flash,
    );
    mesh(group, CYL, immortalBark, 0, 1.85, 0, 0.78, 3.7, 0.78, true);
    addRoots(group, immortalBark, 0.9);
    const rune = tracked(surface(0xffd56a, { emissive: 0xffb020, ei: 0.95, rough: 0.28, metal: 0.25, map: lib.rune }), flash);
    pulse.push(rune);
    for (const y of [0.7, 1.6, 2.5]) {
      const band = mesh(group, TORUS, rune, 0, y, 0, 0.92, 0.92, 0.92, false);
      band.rotation.x = Math.PI / 2;
      spin.push(band);
    }
    const leafA = tracked(surface(0xffffff, { map: lib.canopy.immortal, emissive: 0x145c28, ei: 0.18 }), flash);
    const leafB = tracked(surface(0xc6e25a, { map: lib.canopy.immortal, emissive: 0x6a7a10, ei: 0.32 }), flash);
    pulse.push(leafB);
    mesh(canopy, ICO, leafA, 0, 4.45, 0, 1.45, 1.05, 1.45, true);
    mesh(canopy, ICO, leafB, 0.55, 5.15, -0.2, 1.15, 0.95, 1.15, true);
    mesh(canopy, ICO, leafA, -0.5, 5.0, 0.25, 0.95, 0.8, 0.95, true);
    mesh(canopy, ICO, leafB, 0.1, 5.7, 0.1, 0.7, 0.6, 0.7, true);
    const heart = mesh(
      canopy,
      OCTA,
      tracked(surface(0xe9d5ff, { emissive: 0xc084fc, ei: 1.1, rough: 0.2 }), flash),
      0,
      6.15,
      0,
      0.28,
      0.28,
      0.28,
    );
    spin.push(heart);
    pulse.push(heart.material as THREE.MeshStandardMaterial);
    const leafDrift = surface(0xffd56a, { emissive: 0xffb020, ei: 0.4, rough: 0.5 });
    for (let i = 0; i < 5; i++) {
      const leaf = mesh(canopy, SPHERE, leafDrift, Math.cos(i) * 1.2, 4.2 + (i % 3) * 0.4, Math.sin(i) * 1.2, 0.08, 0.03, 0.12);
      spin.push(leaf);
    }
  }

  return { group, canopy, pulse, flash, spin };
}

export function createPet(species: Species): THREE.Group {
  const group = new THREE.Group();
  const glowEye = (color: number, emissive: number) => surface(color, { emissive, ei: 0.9, rough: 0.25 });
  if (species === 'slime') {
    const body = mesh(group, SPHERE, surface(0xb6ff57, { emissive: 0x3d9b22, ei: 0.55, rough: 0.32 }), 0, 0.3, 0, 0.38, 0.3, 0.38);
    body.castShadow = true;
    mesh(group, SPHERE, glowEye(0xfff6c8, 0xffe08a), -0.1, 0.36, -0.28, 0.06, 0.07, 0.04);
    mesh(group, SPHERE, glowEye(0xfff6c8, 0xffe08a), 0.1, 0.36, -0.28, 0.06, 0.07, 0.04);
    mesh(group, CONE, surface(0x227a32), 0.12, 0.54, 0, 0.08, 0.16, 0.08);
  } else if (species === 'golem') {
    const rock = surface(0x7d8b78, { rough: 0.95 });
    mesh(group, DODE, rock, 0, 0.26, 0, 0.28, 0.26, 0.28, true);
    mesh(group, DODE, rock, 0, 0.54, 0, 0.18, 0.18, 0.18, true);
    mesh(group, SPHERE, surface(0x3f8f45, { emissive: 0x145c28, ei: 0.25 }), 0, 0.4, 0.08, 0.16, 0.06, 0.12);
    mesh(group, SPHERE, glowEye(0xfff1a8, 0xffd35a), -0.07, 0.56, -0.14, 0.04, 0.04, 0.03);
    mesh(group, SPHERE, glowEye(0xfff1a8, 0xffd35a), 0.07, 0.56, -0.14, 0.04, 0.04, 0.03);
  } else if (species === 'fox') {
    const fur = surface(0xf27d32, { emissive: 0x8a2e10, ei: 0.25, rough: 0.6 });
    mesh(group, CAPSULE, fur, 0, 0.28, 0.04, 0.14, 0.16, 0.14, true).rotation.x = Math.PI / 2;
    mesh(group, SPHERE, fur, 0, 0.42, -0.16, 0.14, 0.13, 0.14, true);
    mesh(group, CONE, fur, -0.08, 0.58, -0.16, 0.06, 0.16, 0.06);
    mesh(group, CONE, fur, 0.08, 0.58, -0.16, 0.06, 0.16, 0.06);
    mesh(group, SPHERE, glowEye(0xfff1c0, 0xffb020), -0.05, 0.44, -0.26, 0.035, 0.04, 0.025);
    mesh(group, SPHERE, glowEye(0xfff1c0, 0xffb020), 0.05, 0.44, -0.26, 0.035, 0.04, 0.025);
    mesh(group, CONE, fur, 0, 0.34, 0.3, 0.08, 0.28, 0.08).rotation.x = -Math.PI / 2.2;
  } else if (species === 'owl') {
    const feather = surface(0xd7e7ff, { emissive: 0x3aa0ff, ei: 0.35, rough: 0.45 });
    mesh(group, SPHERE, feather, 0, 0.32, 0, 0.24, 0.28, 0.2, true);
    mesh(group, SPHERE, feather, -0.22, 0.34, 0, 0.16, 0.06, 0.1);
    mesh(group, SPHERE, feather, 0.22, 0.34, 0, 0.16, 0.06, 0.1);
    mesh(group, SPHERE, glowEye(0xfff7d6, 0xffe08a), -0.08, 0.38, -0.16, 0.07, 0.07, 0.05);
    mesh(group, SPHERE, glowEye(0xfff7d6, 0xffe08a), 0.08, 0.38, -0.16, 0.07, 0.07, 0.05);
    mesh(group, CONE, surface(0xf0a202), 0, 0.32, -0.26, 0.05, 0.1, 0.05).rotation.x = -Math.PI / 2;
  } else {
    const scale = surface(0x8b5cf6, { emissive: 0x5b21b6, ei: 0.7, rough: 0.32, metal: 0.2 });
    mesh(group, CAPSULE, scale, 0, 0.32, 0.04, 0.12, 0.18, 0.12, true).rotation.x = Math.PI / 2;
    mesh(group, SPHERE, scale, 0, 0.42, -0.22, 0.12, 0.1, 0.12, true);
    mesh(group, CONE, scale, -0.28, 0.4, 0, 0.1, 0.32, 0.08).rotation.z = Math.PI / 2.2;
    mesh(group, CONE, scale, 0.28, 0.4, 0, 0.1, 0.32, 0.08).rotation.z = -Math.PI / 2.2;
    mesh(group, CONE, surface(0xf5e6ff, { emissive: 0xe9d5ff, ei: 0.8 }), -0.06, 0.56, -0.22, 0.04, 0.14, 0.04);
    mesh(group, CONE, surface(0xf5e6ff, { emissive: 0xe9d5ff, ei: 0.8 }), 0.06, 0.56, -0.22, 0.04, 0.14, 0.04);
    mesh(group, SPHERE, glowEye(0xf5e6ff, 0xc084fc), -0.05, 0.44, -0.3, 0.035, 0.035, 0.025);
    mesh(group, SPHERE, glowEye(0xf5e6ff, 0xc084fc), 0.05, 0.44, -0.3, 0.035, 0.035, 0.025);
  }
  return group;
}

export function createBoss(index: number): { group: THREE.Group; materials: THREE.MeshStandardMaterial[] } {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];
  const eye = (color: number, emissive: number) => {
    const mat = surface(color, { emissive, ei: 1, rough: 0.2 });
    materials.push(mat);
    return mat;
  };
  if (index === 0) {
    const moss = surface(0x4caf50, { emissive: 0x1b5e20, ei: 0.35, rough: 0.7, map: textures().canopy.pine });
    const dark = surface(0x2e5930, { rough: 0.85 });
    materials.push(moss);
    mesh(group, DODE, moss, 0, 1.4, 0, 1.2, 1.3, 1.0, true);
    mesh(group, DODE, dark, 0, 2.5, 0, 0.58, 0.55, 0.55, true);
    mesh(group, SPHERE, moss, -1.15, 1.85, 0, 0.42, 0.32, 0.38, true);
    mesh(group, SPHERE, moss, 1.15, 1.85, 0, 0.42, 0.32, 0.38, true);
    mesh(group, CONE, dark, -0.28, 3.05, 0, 0.12, 0.42, 0.12, true);
    mesh(group, CONE, dark, 0.28, 3.05, 0, 0.12, 0.42, 0.12, true);
    mesh(group, CAPSULE, moss, -1.15, 1.35, 0, 0.2, 0.4, 0.2, true);
    const club = mesh(group, CYL, surface(0x6b4428, { map: textures().bark.oak }), 1.15, 1.55, 0.1, 0.16, 1.5, 0.16, true);
    club.rotation.z = 0.6;
    mesh(group, SPHERE, eye(0xfff3a0, 0xffe566), -0.18, 2.55, -0.42, 0.1, 0.08, 0.05);
    mesh(group, SPHERE, eye(0xfff3a0, 0xffe566), 0.18, 2.55, -0.42, 0.1, 0.08, 0.05);
    mesh(group, CAPSULE, dark, -0.45, 0.4, 0.1, 0.22, 0.28, 0.22, true);
    mesh(group, CAPSULE, dark, 0.45, 0.4, 0.1, 0.22, 0.28, 0.22, true);
  } else if (index === 1) {
    const bark = surface(0x6d4c35, { rough: 0.8, map: textures().bark.oak });
    const iron = surface(0xc5ced6, { metal: 0.85, rough: 0.25, emissive: 0x334455, ei: 0.15 });
    materials.push(bark, iron);
    mesh(group, CYL, bark, 0, 1.35, 0, 0.78, 2.1, 0.78, true);
    const band = mesh(group, TORUS, iron, 0, 1.7, 0, 0.82, 0.82, 0.82);
    band.rotation.x = Math.PI / 2;
    mesh(group, SPHERE, bark, 0, 2.7, 0, 0.48, 0.42, 0.42, true);
    mesh(group, SPHERE, iron, -1.05, 2.05, 0, 0.38, 0.28, 0.34, true);
    mesh(group, SPHERE, iron, 1.05, 2.05, 0, 0.38, 0.28, 0.34, true);
    mesh(group, CONE, iron, -0.22, 3.15, 0, 0.1, 0.38, 0.1, true);
    mesh(group, CONE, iron, 0.22, 3.15, 0, 0.1, 0.38, 0.1, true);
    mesh(group, CAPSULE, iron, -1.05, 1.5, 0, 0.16, 0.45, 0.16, true);
    mesh(group, CAPSULE, iron, 1.05, 1.5, 0, 0.16, 0.45, 0.16, true);
    mesh(group, SPHERE, eye(0xff5a36, 0xff2a1a), -0.16, 2.78, -0.38, 0.08, 0.07, 0.04);
    mesh(group, SPHERE, eye(0xff5a36, 0xff2a1a), 0.16, 2.78, -0.38, 0.08, 0.07, 0.04);
  } else {
    const crystal = surface(0x67e8f9, { emissive: 0x0891b2, ei: 0.9, rough: 0.15, metal: 0.25 });
    const violet = surface(0xc4b5fd, { emissive: 0x7c3aed, ei: 0.85, rough: 0.18 });
    materials.push(crystal, violet);
    mesh(group, OCTA, crystal, 0, 1.65, 0, 0.9, 1.4, 0.75, true);
    mesh(group, OCTA, violet, 0, 3.1, 0, 0.42, 0.42, 0.42, true);
    mesh(group, OCTA, violet, -0.85, 2.25, 0, 0.32, 0.28, 0.28, true);
    mesh(group, OCTA, violet, 0.85, 2.25, 0, 0.32, 0.28, 0.28, true);
    mesh(group, CONE, violet, -0.22, 3.55, 0, 0.1, 0.4, 0.1, true);
    mesh(group, CONE, violet, 0.22, 3.55, 0, 0.1, 0.4, 0.1, true);
    mesh(group, SPHERE, eye(0xffffff, 0xe0f2fe), -0.12, 3.1, -0.28, 0.08, 0.06, 0.04);
    mesh(group, SPHERE, eye(0xffffff, 0xe0f2fe), 0.12, 3.1, -0.28, 0.08, 0.06, 0.04);
  }
  return { group, materials };
}

export const CHIP_COLORS: Record<TreeKind, number[]> = {
  pine: [0xf2d2a2, 0xc9864a, 0x8fbf63, 0xfff1c9],
  oak: [0xe7c39a, 0xa56b3c, 0xd4652a, 0xffe7c2],
  birch: [0xfff6d8, 0xf5c542, 0xffe08a, 0xffffff],
  redwood: [0xf0b0a0, 0xc4453a, 0x8a3030, 0xffe1c4],
  frost: [0xf4fbff, 0x9fe7ff, 0xd7eef8, 0xffffff],
  ember: [0xffb08a, 0xff6a2a, 0x3a2428, 0xffe14a],
  astral: [0xe9d5ff, 0xc084fc, 0x9af0ff, 0xffffff],
  crystal: [0x9af0ff, 0xc4b5fd, 0x67e8f9, 0xf5e6ff],
  immortal: [0xffd56a, 0xc6e25a, 0xf2d2a2, 0xe9d5ff],
};
