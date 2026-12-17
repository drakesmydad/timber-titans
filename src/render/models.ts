import * as THREE from 'three';
import type { TreeKind } from '../game/types';
import type { Species } from '../game/types';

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
  pulse: THREE.MeshStandardMaterial[];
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

export function surface(
  color: number,
  opts: { emissive?: number; ei?: number; metal?: number; rough?: number } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.rough ?? 0.78,
    metalness: opts.metal ?? 0.04,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.ei ?? (opts.emissive ? 0.5 : 0),
    flatShading: true,
  });
}

function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  shadow = false,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function pivot(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

export function createLumberjack(shirt = 0xc0392b, scale = 1): Rig {
  const group = new THREE.Group();
  group.scale.setScalar(scale);
  const skin = surface(0xf3c3a1, { rough: 0.86 });
  const flannel = surface(shirt, { rough: 0.8 });
  const stripe = surface(shirt === 0xc0392b ? 0x8e241c : 0x1d3557, { rough: 0.8 });
  const vest = surface(0x2f3d28, { rough: 0.86 });
  const pants = surface(0x2c4c7c, { rough: 0.84 });
  const boot = surface(0x4a2e1d, { rough: 0.9 });
  const beanie = surface(0x1f6b45, { rough: 0.75 });
  const beard = surface(0x7a4a2a, { rough: 0.9 });
  const handle = surface(0x6b3f22, { rough: 0.84 });

  const body = new THREE.Group();
  group.add(body);

  const leftLeg = pivot(group, -0.14, 0.74, 0);
  box(leftLeg, 0.2, 0.62, 0.22, 0, -0.31, 0, pants, true);
  box(leftLeg, 0.22, 0.12, 0.28, 0, -0.64, 0.03, boot, true);
  const rightLeg = pivot(group, 0.14, 0.74, 0);
  box(rightLeg, 0.2, 0.62, 0.22, 0, -0.31, 0, pants, true);
  box(rightLeg, 0.22, 0.12, 0.28, 0, -0.64, 0.03, boot, true);

  box(body, 0.62, 0.64, 0.36, 0, 1.02, 0, flannel, true);
  box(body, 0.16, 0.64, 0.37, 0, 1.02, 0, stripe, true);
  box(body, 0.66, 0.42, 0.4, 0, 1.08, 0, vest, true);
  box(body, 0.22, 0.08, 0.42, 0, 0.78, 0, surface(0x1b1b1b), false);

  box(body, 0.38, 0.36, 0.36, 0, 1.56, 0, skin, true);
  box(body, 0.4, 0.22, 0.4, 0, 1.78, 0, beanie, true);
  box(body, 0.34, 0.06, 0.22, 0, 1.66, 0.16, beanie, false);
  box(body, 0.28, 0.2, 0.16, 0, 1.4, 0.16, beard, true);
  const eye = surface(0x1c2430, { rough: 0.4 });
  box(body, 0.07, 0.07, 0.05, -0.08, 1.58, -0.17, eye, false);
  box(body, 0.07, 0.07, 0.05, 0.08, 1.58, -0.17, eye, false);

  const leftArm = pivot(group, -0.4, 1.26, 0);
  box(leftArm, 0.16, 0.5, 0.16, 0, -0.22, 0, flannel, true);
  box(leftArm, 0.14, 0.12, 0.14, 0, -0.5, 0, skin, false);
  const rightArm = pivot(group, 0.4, 1.26, 0);
  box(rightArm, 0.16, 0.5, 0.16, 0, -0.22, 0, flannel, true);
  box(rightArm, 0.14, 0.12, 0.14, 0, -0.5, 0, skin, false);

  const axe = new THREE.Group();
  axe.position.set(0, -0.5, 0.02);
  rightArm.add(axe);
  const handleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.72, 5), handle);
  handleMesh.position.y = -0.18;
  handleMesh.castShadow = true;
  axe.add(handleMesh);
  const bladeMat = surface(AXE_LOOK[0].color, { metal: 0.08, rough: 0.62 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.46), bladeMat);
  blade.position.set(0.08, -0.62, -0.16);
  blade.castShadow = true;
  axe.add(blade);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.1), bladeMat);
  edge.position.set(0.08, -0.64, -0.4);
  axe.add(edge);
  const ornaments = new THREE.Group();
  axe.add(ornaments);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 14),
    new THREE.MeshBasicMaterial({ color: 0x0d1a12, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  return { group, body, leftLeg, rightLeg, leftArm, rightArm, axe, bladeMat, ornaments };
}

export function applyAxeTier(rig: Rig, tier: number): void {
  const look = AXE_LOOK[Math.max(0, Math.min(AXE_LOOK.length - 1, tier))];
  rig.bladeMat.color.setHex(look.color);
  rig.bladeMat.emissive.setHex(look.emissive);
  rig.bladeMat.emissiveIntensity = look.ei;
  rig.bladeMat.metalness = look.metal;
  rig.bladeMat.roughness = look.rough;
  rig.axe.scale.setScalar(look.scale);
  rig.ornaments.clear();
  if (tier >= 3) {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08, 0),
      surface(look.color, { emissive: look.emissive || look.color, ei: 1.1, rough: 0.2 }),
    );
    gem.position.set(0, -0.2, 0.08);
    rig.ornaments.add(gem);
  }
  if (tier >= 5) {
    const wing = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.06, 0),
      surface(0xf4e6ff, { emissive: 0xc084fc, ei: 1.2, rough: 0.15 }),
    );
    wing.position.set(0.16, -0.42, -0.1);
    rig.ornaments.add(wing);
  }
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

function trunk(radius: number, height: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.78, radius, height, 6), material);
  mesh.position.y = height / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createTree(kind: TreeKind): TreeModel {
  const group = new THREE.Group();
  const pulse: THREE.MeshStandardMaterial[] = [];
  const spin: THREE.Object3D[] = [];

  if (kind === 'pine') {
    const bark = surface(0x6b4428);
    group.add(trunk(0.18, 1.35, bark));
    const leaf = surface(0x2f8a3a);
    const heights = [1.55, 2.15, 2.65];
    const radii = [0.95, 0.7, 0.4];
    const cones = [1.15, 0.95, 0.7];
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(radii[i], cones[i], 6), leaf);
      cone.position.y = heights[i];
      cone.castShadow = true;
      group.add(cone);
    }
  } else if (kind === 'oak') {
    group.add(trunk(0.34, 1.55, surface(0x5c3a22)));
    const leaf = surface(0x3e9a32);
    const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 0), leaf);
    canopy.position.set(0, 2.25, 0);
    canopy.scale.y = 0.82;
    canopy.castShadow = true;
    group.add(canopy);
    const side = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), surface(0x57b048));
    side.position.set(0.55, 1.9, 0.2);
    group.add(side);
  } else if (kind === 'birch') {
    const bark = surface(0xf3f0e6, { rough: 0.7 });
    group.add(trunk(0.15, 2.3, bark));
    const band = surface(0x2a2a2a, { rough: 0.5 });
    for (const y of [0.55, 1.15, 1.75]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 6), band);
      ring.position.y = y;
      group.add(ring);
    }
    const gold = surface(0xf5c542, { emissive: 0x8a6a10, ei: 0.35, rough: 0.45 });
    pulse.push(gold);
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 0), gold);
    leaves.position.y = 2.7;
    leaves.scale.y = 1.15;
    leaves.castShadow = true;
    group.add(leaves);
  } else if (kind === 'crystal') {
    const bark = surface(0x6a4ee0, { emissive: 0x3a20a8, ei: 0.7, rough: 0.28, metal: 0.2 });
    pulse.push(bark);
    group.add(trunk(0.22, 2.7, bark));
    const crystal = surface(0x9af0ff, { emissive: 0x22d3ee, ei: 0.95, rough: 0.15, metal: 0.15 });
    pulse.push(crystal);
    const spots: [number, number, number, number][] = [
      [0.45, 2.35, 0.1, 0.32],
      [-0.4, 2.7, -0.15, 0.38],
      [0.05, 3.45, 0.15, 0.42],
      [-0.2, 1.7, 0.36, 0.2],
      [0.32, 1.95, -0.34, 0.24],
      [0.55, 3.15, -0.2, 0.26],
      [-0.5, 3.2, 0.25, 0.28],
    ];
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.15, 5), crystal);
    crown.position.y = 3.55;
    group.add(crown);
    for (const [x, y, z, s] of spots) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(s, 0), crystal);
      shard.position.set(x, y, z);
      shard.castShadow = true;
      group.add(shard);
      spin.push(shard);
    }
  } else if (kind === 'redwood' || kind === 'frost' || kind === 'ember') {
    const look = {
      redwood: { bark: 0x6a2a28, leaf: 0xc4453a, glow: 0.15 },
      frost: { bark: 0xe7f4fb, leaf: 0x9fe7ff, glow: 0.45 },
      ember: { bark: 0x2a2428, leaf: 0xff6a2a, glow: 0.7 },
    }[kind];
    const bark = surface(look.bark, { emissive: look.bark, ei: look.glow * 0.4 });
    const leaf = surface(look.leaf, { emissive: look.leaf, ei: look.glow });
    pulse.push(leaf);
    group.add(trunk(kind === 'redwood' ? 0.32 : 0.22, kind === 'redwood' ? 2.6 : 1.8, bark));
    const heights = [2.1, 2.9, 3.55];
    const radii = [1.05, 0.78, 0.46];
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(radii[i], 1.15 - i * 0.15, 6), leaf);
      cone.position.y = heights[i];
      cone.castShadow = true;
      group.add(cone);
    }
  } else if (kind === 'astral') {
    const bark = surface(0x3a2a78, { emissive: 0x6d28d9, ei: 0.7 });
    const crystal = surface(0xe9d5ff, { emissive: 0xc084fc, ei: 0.95 });
    pulse.push(bark, crystal);
    group.add(trunk(0.24, 2.5, bark));
    for (const [x, y, z, s] of [
      [0.4, 2.4, 0.1, 0.34],
      [-0.35, 2.9, -0.1, 0.4],
      [0.05, 3.5, 0.15, 0.28],
      [-0.45, 1.8, 0.3, 0.22],
      [0.5, 1.9, -0.25, 0.22],
    ] as [number, number, number, number][]) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(s, 0), crystal);
      shard.position.set(x, y, z);
      group.add(shard);
      spin.push(shard);
    }
  } else {
    const bark = surface(0x6a3d1d, { emissive: 0x3a2010, ei: 0.15, rough: 0.8 });
    group.add(trunk(0.82, 3.5, bark));
    for (const [x, z] of [
      [0.7, 0.2],
      [-0.65, 0.35],
      [0.2, -0.7],
      [-0.3, 0.6],
    ]) {
      const root = box(group, 0.28, 0.22, 0.9, x, 0.12, z, bark, true);
      root.lookAt(0, 0.12, 0);
    }
    const leafA = surface(0x2f8f45, { emissive: 0x145c28, ei: 0.2 });
    const leafB = surface(0xc6e25a, { emissive: 0x6a7a10, ei: 0.35 });
    pulse.push(leafB);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 0), leafA);
    crown.position.y = 4.35;
    crown.scale.y = 0.72;
    crown.castShadow = true;
    group.add(crown);
    const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 0), leafB);
    crown2.position.set(0.4, 5.15, -0.2);
    group.add(crown2);
    const ringMat = surface(0xffd56a, { emissive: 0xffb020, ei: 0.9, rough: 0.3, metal: 0.2 });
    pulse.push(ringMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.07, 5, 18), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.35;
    group.add(ring);
    spin.push(ring);
    const heart = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      surface(0xe9d5ff, { emissive: 0xc084fc, ei: 1.1, rough: 0.2 }),
    );
    heart.position.y = 5.9;
    group.add(heart);
    spin.push(heart);
    pulse.push(heart.material as THREE.MeshStandardMaterial);
  }

  return { group, pulse, spin };
}

export function createPet(species: Species): THREE.Group {
  const group = new THREE.Group();
  if (species === 'slime') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 8, 6),
      surface(0xb6ff57, { emissive: 0x3d9b22, ei: 0.55, rough: 0.32 }),
    );
    body.scale.y = 0.78;
    body.position.y = 0.28;
    group.add(body);
    const eye = surface(0x102016);
    box(group, 0.07, 0.09, 0.04, -0.1, 0.34, -0.24, eye);
    box(group, 0.07, 0.09, 0.04, 0.1, 0.34, -0.24, eye);
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 4), surface(0x227a32));
    leaf.position.set(0.12, 0.5, 0);
    group.add(leaf);
  } else if (species === 'golem') {
    const rock = surface(0x7d8b78, { rough: 0.95 });
    const moss = surface(0x3f8f45, { emissive: 0x145c28, ei: 0.25 });
    const a = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), rock);
    a.position.y = 0.24;
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), rock);
    b.position.y = 0.52;
    group.add(a, b);
    box(group, 0.22, 0.08, 0.18, 0, 0.4, 0.02, moss);
    box(group, 0.06, 0.06, 0.04, -0.07, 0.56, -0.12, surface(0xfff1a8, { emissive: 0xffd35a, ei: 0.6 }));
    box(group, 0.06, 0.06, 0.04, 0.07, 0.56, -0.12, surface(0xfff1a8, { emissive: 0xffd35a, ei: 0.6 }));
  } else if (species === 'fox') {
    const fur = surface(0xf27d32, { emissive: 0x8a2e10, ei: 0.25, rough: 0.6 });
    box(group, 0.42, 0.22, 0.22, 0, 0.28, 0.05, fur, true);
    box(group, 0.22, 0.2, 0.2, 0, 0.42, -0.16, fur, true);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 4), fur);
    ear.position.set(-0.08, 0.58, -0.16);
    const ear2 = ear.clone();
    ear2.position.x = 0.08;
    group.add(ear, ear2);
    box(group, 0.08, 0.08, 0.12, 0, 0.4, -0.28, surface(0xfff6e8));
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 4), fur);
    tail.rotation.x = Math.PI / 2.4;
    tail.position.set(0, 0.34, 0.28);
    group.add(tail);
  } else if (species === 'owl') {
    const feather = surface(0xd7e7ff, { emissive: 0x3aa0ff, ei: 0.35, rough: 0.45 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), feather);
    body.scale.set(0.9, 1.05, 0.8);
    body.position.y = 0.32;
    group.add(body);
    box(group, 0.28, 0.08, 0.18, -0.22, 0.34, 0, feather);
    box(group, 0.28, 0.08, 0.18, 0.22, 0.34, 0, feather);
    const eyeMat = surface(0xfff7d6, { emissive: 0xffe08a, ei: 0.4 });
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), eyeMat);
    eye.position.set(-0.08, 0.38, -0.18);
    const eye2 = eye.clone();
    eye2.position.x = 0.08;
    group.add(eye, eye2);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 4), surface(0xf0a202));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.32, -0.26);
    group.add(beak);
  } else {
    const scale = surface(0x8b5cf6, { emissive: 0x5b21b6, ei: 0.7, rough: 0.32, metal: 0.2 });
    box(group, 0.46, 0.18, 0.18, 0, 0.32, 0.05, scale, true);
    box(group, 0.2, 0.16, 0.18, 0, 0.42, -0.22, scale, true);
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 4), scale);
    wing.rotation.z = Math.PI / 2.2;
    wing.position.set(-0.28, 0.4, 0);
    const wing2 = wing.clone();
    wing2.rotation.z = -Math.PI / 2.2;
    wing2.position.x = 0.28;
    group.add(wing, wing2);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 4), surface(0xf5e6ff, { emissive: 0xe9d5ff, ei: 0.8 }));
    horn.position.set(-0.06, 0.56, -0.22);
    const horn2 = horn.clone();
    horn2.position.x = 0.06;
    group.add(horn, horn2);
  }
  return group;
}

export function createBoss(index: number): { group: THREE.Group; materials: THREE.MeshStandardMaterial[] } {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];
  if (index === 0) {
    const moss = surface(0x4caf50, { emissive: 0x1b5e20, ei: 0.35, rough: 0.7 });
    const dark = surface(0x2e5930, { rough: 0.85 });
    materials.push(moss);
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), moss);
    body.position.y = 1.35;
    body.scale.set(1.15, 1.25, 0.95);
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), dark);
    head.position.y = 2.45;
    group.add(body, head);
    box(group, 0.38, 0.9, 0.38, -1.15, 1.4, 0, moss, true);
    const club = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.5, 5), surface(0x6b4428));
    club.position.set(1.15, 1.55, 0.1);
    club.rotation.z = 0.6;
    club.castShadow = true;
    group.add(club);
    box(group, 0.16, 0.1, 0.06, -0.18, 2.55, -0.42, surface(0xfff3a0, { emissive: 0xffe566, ei: 0.7 }));
    box(group, 0.16, 0.1, 0.06, 0.18, 2.55, -0.42, surface(0xfff3a0, { emissive: 0xffe566, ei: 0.7 }));
    box(group, 0.42, 0.7, 0.42, -0.45, 0.35, 0.1, dark, true);
    box(group, 0.42, 0.7, 0.42, 0.45, 0.35, 0.1, dark, true);
  } else if (index === 1) {
    const bark = surface(0x6d4c35, { rough: 0.8 });
    const iron = surface(0xc5ced6, { metal: 0.85, rough: 0.25, emissive: 0x334, ei: 0.15 });
    materials.push(bark, iron);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 2.1, 6), bark);
    body.position.y = 1.35;
    body.castShadow = true;
    group.add(body);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.08, 4, 6), iron);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.7;
    group.add(band);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.7), bark);
    head.position.y = 2.7;
    head.castShadow = true;
    group.add(head);
    box(group, 0.28, 1.1, 0.28, -1.05, 1.6, 0, iron, true);
    box(group, 0.28, 1.1, 0.28, 1.05, 1.6, 0, iron, true);
    box(group, 0.12, 0.12, 0.08, -0.18, 2.8, -0.36, surface(0xff5a36, { emissive: 0xff2a1a, ei: 0.8 }));
    box(group, 0.12, 0.12, 0.08, 0.18, 2.8, -0.36, surface(0xff5a36, { emissive: 0xff2a1a, ei: 0.8 }));
  } else {
    const crystal = surface(0x67e8f9, { emissive: 0x0891b2, ei: 0.9, rough: 0.15, metal: 0.25 });
    const violet = surface(0xc4b5fd, { emissive: 0x7c3aed, ei: 0.85, rough: 0.18 });
    materials.push(crystal, violet);
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), crystal);
    body.position.y = 1.6;
    body.scale.set(0.85, 1.35, 0.7);
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), violet);
    head.position.y = 3.05;
    group.add(head);
    for (const x of [-0.7, 0.7]) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), violet);
      shard.position.set(x, 2.1, 0);
      group.add(shard);
    }
    const eye = surface(0xffffff, { emissive: 0xe0f2fe, ei: 1 });
    box(group, 0.12, 0.08, 0.06, -0.12, 3.05, -0.28, eye);
    box(group, 0.12, 0.08, 0.06, 0.12, 3.05, -0.28, eye);
  }
  return { group, materials };
}

export const CHIP_COLORS: Record<TreeKind, number[]> = {
  pine: [0xf2d2a2, 0xc9864a, 0x8fbf63, 0xfff1c9],
  oak: [0xe7c39a, 0xa56b3c, 0x6d8f45, 0xffe7c2],
  birch: [0xfff6d8, 0xf5c542, 0xffe08a, 0xffffff],
  redwood: [0xf0b0a0, 0xc4453a, 0x8a3030, 0xffe1c4],
  frost: [0xf4fbff, 0x9fe7ff, 0xd7eef8, 0xffffff],
  ember: [0xffb08a, 0xff6a2a, 0x3a2428, 0xffe14a],
  astral: [0xe9d5ff, 0xc084fc, 0x9af0ff, 0xffffff],
  crystal: [0x9af0ff, 0xc4b5fd, 0x67e8f9, 0xf5e6ff],
  immortal: [0xffd56a, 0xc6e25a, 0xf2d2a2, 0xe9d5ff],
};
