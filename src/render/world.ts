import * as THREE from 'three';
import { TREE_STATS } from '../game/balance';
import { MOVE_SPEED } from '../game/joystick';
import { formatNumber } from '../game/format';
import { ROOM_HALF, ROOM_LENGTH, ROOMS, gateZ, roomCenterZ, roomIndexAt } from '../game/map';
import type { Pet, SheetId, TreeKind } from '../game/types';
import {
  CHIP_COLORS,
  applyAxeTier,
  createBoss,
  createLumberjack,
  createPet,
  createTree,
  stepRig,
  surface,
  triggerSwing,
  type Rig,
  type SwingState,
} from './models';

const CAM_BACK = 9.2;
const CAM_SIDE = 2.4;
const CAM_HEIGHT = 7.2;
const LOOK_AHEAD = 1.35;
const LOOK_Y = 1.15;

const LAYOUT: { kind: TreeKind; x: number; z: number; scale: number }[] = [
  { kind: 'immortal', x: 4.2, z: -1.2, scale: 1.12 },
];

const TRUNK_RADIUS: Record<TreeKind, number> = {
  pine: 0.72,
  oak: 0.98,
  birch: 0.62,
  redwood: 0.9,
  frost: 0.7,
  ember: 0.78,
  astral: 0.74,
  crystal: 0.72,
  immortal: 1.55,
};

const PADS: { id: SheetId; x: number; z: number; color: number; label: string }[] = [
  { id: 'upgrades', x: 6.6, z: 4.6, color: 0xff8a3d, label: 'FORGE' },
  { id: 'pets', x: -6.6, z: 4.6, color: 0xff5fa8, label: 'HATCH' },
  { id: 'boss', x: 6.2, z: -8.2, color: 0xff4d5a, label: 'BOSS' },
  { id: 'prestige', x: -6.2, z: -8.2, color: 0xb388ff, label: 'SHRINE' },
];

const RARITY_COLOR: Record<Pet['rarity'], number> = {
  common: 0xd5dee8,
  rare: 0x4aa3ff,
  epic: 0xb06bff,
  legendary: 0xffb020,
  mythic: 0xff4fa3,
};

const FORMATION: [number, number][] = [
  [-1.25, 0.15],
  [1.25, 0.15],
  [0, 1.15],
  [-1.7, 1.05],
  [1.7, 1.05],
  [0, 1.9],
];

interface TreeActor {
  id: string;
  kind: TreeKind;
  x: number;
  z: number;
  radius: number;
  yield: number;
  hp: number;
  maxHp: number;
  immortal: boolean;
  alive: boolean;
  respawnIn: number;
  fell: number;
  wobble: number;
  grow: number;
  baseScale: number;
  group: THREE.Group;
  spin: THREE.Object3D[];
  pulse: THREE.MeshStandardMaterial[];
  roomGroup: THREE.Object3D | null;
  respawnTime: number;
  roomIndex: number | null;
}

interface WorkerActor {
  rig: Rig;
  swing: SwingState;
  phase: { v: number };
  cool: number;
}

interface Chip {
  mesh: THREE.Mesh;
  v: THREE.Vector3;
  life: number;
  max: number;
}

export interface TreeSnapshot {
  id: string;
  kind: TreeKind;
  name: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  yield: number;
  immortal: boolean;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function islandGeometry(radius = 20, segments = 40, rings = 7): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rows: number[][] = [];
  const grassA = new THREE.Color(0x8ed85f);
  const grassB = new THREE.Color(0x3f9e45);
  const sand = new THREE.Color(0xd2b07a);
  const tmp = new THREE.Color();

  const push = (x: number, z: number) => {
    const index = positions.length / 3;
    const r = Math.hypot(x, z) / radius;
    let y = Math.sin(x * 0.34) * Math.cos(z * 0.29) * 0.22 * smoothstep(0.2, 0.8, r);
    if (r > 0.84) y -= Math.pow((r - 0.84) / 0.16, 1.65) * 1.3;
    positions.push(x, y, z);
    const n = (Math.sin(x * 0.55 + z * 0.2) + 1) / 2;
    tmp.copy(grassA).lerp(grassB, n);
    if (r > 0.88) tmp.lerp(sand, Math.min(1, (r - 0.88) / 0.14));
    colors.push(tmp.r, tmp.g, tmp.b);
    return index;
  };

  rows.push([push(0, 0)]);
  for (let i = 1; i <= rings; i++) {
    const row: number[] = [];
    const rad = (i / rings) * radius;
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      row.push(push(Math.cos(a) * rad, Math.sin(a) * rad));
    }
    rows.push(row);
  }
  for (let j = 0; j < segments; j++) {
    indices.push(0, rows[1][(j + 1) % segments], rows[1][j]);
  }
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < segments; j++) {
      const j2 = (j + 1) % segments;
      const a = rows[i][j];
      const b = rows[i][j2];
      const c = rows[i + 1][j2];
      const d = rows[i + 1][j];
      indices.push(a, b, c, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeLabel(text: string, tint: string): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  if (ctx) {
    ctx.clearRect(0, 0, 512, 128);
    const x = 8;
    const y = 20;
    const w = 496;
    const h = 88;
    const r = 36;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = 'rgba(14, 20, 30, 0.8)';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = tint;
    ctx.stroke();
    const size = text.length > 20 ? 36 : 48;
    ctx.font = `700 ${size}px Trebuchet MS, sans-serif`;
    ctx.fillStyle = '#fff8ee';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    material.map = tex;
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), material);
  return mesh;
}

export class World {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly forest = new THREE.Group();
  private readonly arena = new THREE.Group();
  private readonly sky: THREE.Mesh;
  private readonly hemi: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;
  private readonly forestFog = new THREE.Fog(0xc7e6f8, 28, 110);
  private readonly gates: { index: number; z: number; blocked: boolean; barrier: THREE.Mesh }[] = [];
  private unlockedNorth = roomCenterZ(0) - ROOM_HALF + 1.2;
  private workerRoom = -1;
  private readonly hero: Rig;
  private readonly heroSwing: SwingState = { t: 0 };
  private readonly heroPhase = { v: 0 };
  private readonly trees: TreeActor[] = [];
  private readonly workers: WorkerActor[] = [];
  private readonly petMeshes: THREE.Group[] = [];
  private readonly chips: Chip[] = [];
  private readonly bosses: THREE.Group[] = [];
  private readonly billboards: THREE.Object3D[] = [];
  private readonly clouds: THREE.Group[] = [];
  private readonly marker: THREE.Mesh;
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly camDesired = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  private readonly proj = new THREE.Vector3();
  private readonly focusV = new THREE.Vector3();
  private moving = false;
  private velX = 0;
  private velZ = 0;
  private mode: 'forest' | 'boss' = 'forest';
  private petKey = '';
  private time = 0;
  private shake = 0;
  private bossWobble = 0;
  private activeBoss = 0;
  private homeX = 0;
  private homeZ = 1.7;
  private homeRot = 0;

  constructor(canvas: HTMLCanvasElement, start: { x: number; z: number; rot: number }) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x8ec8ef, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
    this.scene.fog = this.forestFog;
    this.scene.add(this.forest);
    this.scene.add(this.arena);
    this.arena.visible = false;

    this.hemi = new THREE.HemisphereLight(0xfff4dd, 0x6fbf62, 0.7);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d0, 2.15);
    this.sun.position.set(14, 22, 8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 55;
    this.sun.shadow.camera.left = -22;
    this.sun.shadow.camera.right = 22;
    this.sun.shadow.camera.top = 22;
    this.sun.shadow.camera.bottom = -22;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun);
    this.scene.add(new THREE.AmbientLight(0xfff6ea, 0.28));

    const skyGeo = new THREE.SphereGeometry(78, 18, 12);
    const skyPos = skyGeo.attributes.position;
    const skyColors = new Float32Array(skyPos.count * 3);
    const top = new THREE.Color(0x3e97dc);
    const mid = new THREE.Color(0xb7e4fb);
    const hor = new THREE.Color(0xffe6c2);
    const col = new THREE.Color();
    for (let i = 0; i < skyPos.count; i++) {
      const y = skyPos.getY(i) / 78;
      if (y < 0.08) col.copy(hor).lerp(mid, (y + 0.25) / 0.33);
      else col.copy(mid).lerp(top, Math.min(1, (y - 0.08) / 0.7));
      skyColors[i * 3] = col.r;
      skyColors[i * 3 + 1] = col.g;
      skyColors[i * 3 + 2] = col.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
    const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false });
    skyMat.fog = false;
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.sky);

    const sunBall = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
    );
    sunBall.position.copy(this.sun.position);
    this.scene.add(sunBall);

    this.buildIsland();
    this.buildDressing();
    this.buildTrees();
    this.buildNorthRoad();
    this.buildRooms();

    this.hero = createLumberjack();
    applyAxeTier(this.hero, 0);
    this.hero.group.position.set(start.x, 0, start.z);
    this.hero.group.rotation.y = start.rot;
    this.homeX = start.x;
    this.homeZ = start.z;
    this.homeRot = start.rot;
    this.scene.add(this.hero.group);

    this.marker = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.045, 5, 18),
      new THREE.MeshBasicMaterial({ color: 0xfff1b0 }),
    );
    this.marker.rotation.x = Math.PI / 2;
    this.marker.position.y = 0.08;
    this.marker.visible = false;
    this.forest.add(this.marker);

    const chipGeo = new THREE.OctahedronGeometry(0.09, 0);
    for (let i = 0; i < 72; i++) {
      const mesh = new THREE.Mesh(
        chipGeo,
        new THREE.MeshStandardMaterial({ color: 0xf2d2a2, flatShading: true, roughness: 0.55, emissive: 0x000000 }),
      );
      mesh.visible = false;
      mesh.castShadow = false;
      this.scene.add(mesh);
      this.chips.push({ mesh, v: new THREE.Vector3(), life: 0, max: 1 });
    }

    this.buildArena();
    this.camera.position.set(start.x + CAM_SIDE, CAM_HEIGHT, start.z + CAM_BACK);
    this.camera.lookAt(start.x, LOOK_Y, start.z - LOOK_AHEAD);
    this.resize();
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(canvas);
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (w < 2 || h < 2) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  petCount(): number {
    return this.petMeshes.length;
  }

  forestPosition(): { x: number; z: number; rot: number } {
    return { x: this.homeX, z: this.homeZ, rot: this.homeRot };
  }

  private buildIsland(): void {
    const island = new THREE.Mesh(
      islandGeometry(),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
    );
    island.receiveShadow = true;
    this.forest.add(island);

    const cliff = new THREE.Mesh(
      new THREE.CylinderGeometry(19.4, 15.2, 2.3, 40, 1, true),
      surface(0xc6a36e, { rough: 0.95 }),
    );
    cliff.position.y = -1.25;
    this.forest.add(cliff);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(70, 40),
      surface(0x2f8fd0, { emissive: 0x0a4e86, ei: 0.35, rough: 0.25, metal: 0.15 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.72;
    this.forest.add(water);
  }

  private buildDressing(): void {
    const stone = surface(0x9aa4af, { rough: 0.9, metal: 0.04 });
    const wood = surface(0x8a5a32, { rough: 0.84 });
      const routes: [number, number][][] = [
      [
        [0, 13.2],
        [0, -1.2],
      ],
      [
        [0, 4.6],
        [6.6, 4.6],
      ],
      [
        [0, 4.6],
        [-6.6, 4.6],
      ],
      [
        [0, -2.4],
        [6.2, -8.2],
      ],
      [
        [0, -2.4],
        [-6.2, -8.2],
      ],
    ];
    for (const route of routes) {
      for (let i = 0; i < route.length - 1; i++) {
        const [x1, z1] = route[i];
        const [x2, z2] = route[i + 1];
        const dist = Math.hypot(x2 - x1, z2 - z1);
        const steps = Math.max(1, Math.round(dist / 1.2));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const slab = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.7), stone);
          slab.position.set(x1 + (x2 - x1) * t, 0.045, z1 + (z2 - z1) * t);
          slab.rotation.y = Math.atan2(x2 - x1, z2 - z1);
          slab.receiveShadow = true;
          this.forest.add(slab);
        }
      }
    }

    for (let i = 0; i < 8; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.42), wood);
      plank.position.set(0, 0.12 - i * 0.015, 14.2 + i * 0.55);
      plank.receiveShadow = true;
      plank.castShadow = true;
      this.forest.add(plank);
    }
    for (const x of [-0.85, 0.85]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 4.4), wood);
      rail.position.set(x, 0.48, 16.1);
      this.forest.add(rail);
      for (let i = 0; i < 4; i++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), wood);
        post.position.set(x, 0.28, 14.4 + i * 1.2);
        this.forest.add(post);
      }
    }

    const postMat = surface(0x6b442c, { rough: 0.88 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const z = -1 + i * 1.5;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.12), postMat);
        post.position.set(side * 12.4, 0.35, z);
        post.castShadow = true;
        this.forest.add(post);
        if (i < 5) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.5), postMat);
          rail.position.set(side * 12.4, 0.48, z + 0.75);
          this.forest.add(rail);
        }
      }
    }

    const flowerColors = [0xff7aa2, 0xffd15c, 0xffffff, 0xff9f43];
    for (let i = 0; i < 18; i++) {
      const a = i * 2.2;
      const rad = 6.5 + (i % 5) * 1.3;
      const flower = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.22, 4),
        surface(flowerColors[i % flowerColors.length]),
      );
      flower.position.set(Math.cos(a) * rad, 0.12, Math.sin(a) * rad * 0.85);
      this.forest.add(flower);
    }

    const rockMat = surface(0x8e99a4, { rough: 0.95 });
    const rocks: [number, number, number][] = [
      [13.2, 6.4, 0.45],
      [-13.4, 8.2, 0.55],
      [14.1, -6.5, 0.4],
      [-14, -2, 0.5],
    ];
    for (const [x, z, s] of rocks) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
      rock.position.set(x, s * 0.4, z);
      rock.castShadow = true;
      rock.rotation.y = x;
      this.forest.add(rock);
    }

    for (const pad of PADS) {
      const group = new THREE.Group();
      group.position.set(pad.x, 0, pad.z);
      const glow = surface(pad.color, { emissive: pad.color, ei: 0.85, rough: 0.3 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.07, 5, 16), glow);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.08;
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(0.78, 16),
        new THREE.MeshBasicMaterial({ color: pad.color, transparent: true, opacity: 0.35, depthWrite: false }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.06;
      const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), surface(0xffffff, { emissive: pad.color, ei: 1.1 }));
      rune.position.y = 0.85;
      group.add(ring, disc, rune);
      const label = makeLabel(pad.label, `#${pad.color.toString(16).padStart(6, '0')}`);
      label.position.y = 1.55;
      group.add(label);
      this.billboards.push(label);
      this.forest.add(group);
    }

    const cloudMat = surface(0xfffaf7, { rough: 1, metal: 0 });
    for (let i = 0; i < 6; i++) {
      const cloud = new THREE.Group();
      const puffs = [
        [0, 0, 0, 1],
        [0.9, 0.12, 0.1, 0.7],
        [-0.85, 0.08, -0.05, 0.62],
        [0.25, 0.28, -0.15, 0.5],
      ];
      for (const [x, y, z, s] of puffs) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), cloudMat);
        puff.position.set(x, y, z);
        cloud.add(puff);
      }
      cloud.position.set(-8 + i * 3.4, 8.2 + (i % 3) * 0.45, -6 + (i % 2) * 8);
      cloud.scale.setScalar(0.85 + (i % 3) * 0.15);
      this.clouds.push(cloud);
      this.forest.add(cloud);
    }
  }

  private buildTrees(): void {
    LAYOUT.forEach((spot, index) => {
      const stats = TREE_STATS[spot.kind];
      const model = createTree(spot.kind);
      model.group.position.set(spot.x, 0, spot.z);
      model.group.rotation.y = index * 0.7;
      model.group.scale.setScalar(spot.scale);
      this.forest.add(model.group);
      this.trees.push({
        id: `${spot.kind}-${index}`,
        kind: spot.kind,
        x: spot.x,
        z: spot.z,
        radius: TRUNK_RADIUS[spot.kind] * spot.scale,
        yield: stats.yield,
        hp: stats.hp,
        maxHp: stats.hp,
        immortal: Boolean(stats.immortal),
        alive: true,
        respawnIn: 0,
        fell: 0,
        wobble: 0,
        grow: 0,
        baseScale: spot.scale,
        group: model.group,
        spin: model.spin,
        pulse: model.pulse,
        roomGroup: null,
        respawnTime: stats.respawn,
        roomIndex: null,
      });
    });
  }

  private buildNorthRoad(): void {
    const stone = surface(0x9aa4af, { rough: 0.9, metal: 0.04 });
    const rail = surface(0x6b442c, { rough: 0.88 });
    for (let z = -8; z >= gateZ(0) + 1; z -= 1.3) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.05), stone);
      slab.position.set(0, 0.05, z);
      slab.receiveShadow = true;
      this.forest.add(slab);
    }
    for (const side of [-1, 1]) {
      for (let z = -8; z >= gateZ(0); z -= 2.2) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.7, 0.14), rail);
        post.position.set(side * 2.3, 0.35, z);
        post.castShadow = true;
        this.forest.add(post);
      }
    }
  }

  private buildRooms(): void {
    const spots = [
      [-5.2, -3.2],
      [5.2, -2.4],
      [-4.5, 3.6],
      [4.8, 4.2],
      [-6.1, 0.2],
      [6.1, -0.4],
    ];
    for (const room of ROOMS) {
      const group = new THREE.Group();
      const cz = roomCenterZ(room.index);
      group.position.set(0, 0, cz);
      const ground = new THREE.Mesh(
        new THREE.BoxGeometry(16.4, 0.45, ROOM_LENGTH),
        surface(room.ground, { rough: 0.92 }),
      );
      ground.position.y = -0.18;
      ground.receiveShadow = true;
      group.add(ground);
      const wallMat = surface(room.ground, { rough: 0.95 });
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, ROOM_LENGTH), wallMat);
        wall.position.set(side * 8.1, 0.7, 0);
        wall.castShadow = true;
        group.add(wall);
      }
      if (room.index === ROOMS.length - 1) {
        const north = new THREE.Mesh(new THREE.BoxGeometry(16.4, 1.5, 0.6), wallMat);
        north.position.set(0, 0.7, -ROOM_HALF + 0.3);
        group.add(north);
      } else {
        for (const side of [-1, 1]) {
          const north = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.5, 0.6), wallMat);
          north.position.set(side * 5.1, 0.7, -ROOM_HALF + 0.3);
          group.add(north);
        }
      }
      const stone = surface(0xb7c0c8, { rough: 0.85 });
      for (let i = -3; i <= 3; i++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.9), stone);
        slab.position.set(0, 0.06, i * 3.2);
        slab.receiveShadow = true;
        group.add(slab);
      }
      const accent = Number.parseInt(room.accent.slice(1), 16);
      const glow = surface(accent, { emissive: accent, ei: room.stagePortal ? 0.95 : 0.7, rough: 0.35 });
      const pillarH = room.stagePortal ? 3.3 : 2.4;
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, pillarH, 6), glow);
        pillar.position.set(side * 1.7, pillarH / 2, ROOM_HALF - 0.2);
        pillar.castShadow = true;
        group.add(pillar);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.28, 0.28), glow);
      beam.position.set(0, pillarH - 0.15, ROOM_HALF - 0.2);
      group.add(beam);
      if (room.stagePortal) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.08, 6, 18), glow);
        ring.position.set(0, 1.7, ROOM_HALF - 0.2);
        group.add(ring);
      }
      const costLabel = room.cost <= 0 ? 'Free' : formatNumber(room.cost);
      const badge = makeLabel(`${room.name}  ${costLabel}`, room.accent);
      badge.position.set(0, pillarH + 0.55, ROOM_HALF - 0.2);
      group.add(badge);
      this.billboards.push(badge);
      const barrier = new THREE.Mesh(
        new THREE.BoxGeometry(3.1, 2.3, 0.35),
        surface(0x1c2430, { emissive: accent, ei: 0.35, rough: 0.5 }),
      );
      barrier.position.set(0, 1.15, ROOM_HALF - 0.2);
      barrier.visible = room.index > 0;
      group.add(barrier);
      this.gates.push({ index: room.index, z: cz + ROOM_HALF - 0.2, blocked: room.index > 0, barrier });
      for (const [lx, lz] of spots) {
        const model = createTree(room.kind);
        model.group.position.set(lx, 0, lz);
        model.group.scale.setScalar(room.scale);
        group.add(model.group);
        this.trees.push({
          id: `room-${room.index}-${lx}-${lz}`,
          kind: room.kind,
          x: lx,
          z: cz + lz,
          radius: TRUNK_RADIUS[room.kind] * room.scale,
          yield: room.yield,
          hp: room.hp,
          maxHp: room.hp,
          immortal: false,
          alive: true,
          respawnIn: 0,
          fell: 0,
          wobble: 0,
          grow: 0,
          baseScale: room.scale,
          group: model.group,
          spin: model.spin,
          pulse: model.pulse,
          roomGroup: group,
          respawnTime: 6.5,
          roomIndex: room.index,
        });
      }
      group.visible = room.index <= 2;
      this.forest.add(group);
    }
  }

  private buildArena(): void {
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(6.4, 6.8, 0.45, 8),
      surface(0x3a3358, { emissive: 0x241a40, ei: 0.35, rough: 0.7 }),
    );
    floor.position.y = -0.05;
    floor.receiveShadow = true;
    this.arena.add(floor);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(6.2, 0.08, 5, 8),
      surface(0xff5d73, { emissive: 0xff2d4a, ei: 0.8 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;
    this.arena.add(ring);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.34, 2.4, 5),
        surface(0x6d648c, { rough: 0.8 }),
      );
      pillar.position.set(Math.cos(a) * 5.3, 1.2, Math.sin(a) * 5.3);
      pillar.castShadow = true;
      this.arena.add(pillar);
    }
    for (let i = 0; i < 3; i++) {
      const boss = createBoss(i);
      boss.group.position.set(0, 0, -1.35);
      boss.group.rotation.y = Math.PI;
      boss.group.visible = i === 0;
      this.bosses.push(boss.group);
      this.arena.add(boss.group);
    }
  }

  moveHero(dt: number, stickX: number, stickY: number): boolean {
    if (this.mode !== 'forest') {
      this.velX = 0;
      this.velZ = 0;
      return false;
    }
    const mag = Math.hypot(stickX, stickY);
    let desiredX = 0;
    let desiredZ = 0;
    if (mag > 0.04) {
      const nx = stickX / mag;
      const ny = stickY / mag;
      this.camera.getWorldDirection(this.forward);
      this.forward.y = 0;
      if (this.forward.lengthSq() < 1e-5) this.forward.set(0, 0, -1);
      this.forward.normalize();
      this.right.crossVectors(this.forward, this.up).normalize();
      this.dir.set(0, 0, 0).addScaledVector(this.right, nx).addScaledVector(this.forward, ny);
      if (this.dir.lengthSq() > 1e-5) {
        this.dir.normalize();
        const speed = MOVE_SPEED * Math.min(1, mag);
        desiredX = this.dir.x * speed;
        desiredZ = this.dir.z * speed;
      }
    }
    const blend = 1 - Math.exp(-dt * 7.5);
    this.velX += (desiredX - this.velX) * blend;
    this.velZ += (desiredZ - this.velZ) * blend;
    if (Math.hypot(this.velX, this.velZ) < 0.08) {
      this.velX = 0;
      this.velZ = 0;
      this.moving = false;
      return false;
    }
    const hero = this.hero.group;
    hero.position.x += this.velX * dt;
    hero.position.z += this.velZ * dt;
    const target = Math.atan2(-this.velX, -this.velZ);
    const delta = Math.atan2(Math.sin(target - hero.rotation.y), Math.cos(target - hero.rotation.y));
    hero.rotation.y += delta * (1 - Math.exp(-dt * 5.5));
    this.constrain(hero);
    this.moving = true;
    this.homeX = hero.position.x;
    this.homeZ = hero.position.z;
    this.homeRot = hero.rotation.y;
    return mag > 0.04;
  }

  private constrain(hero: THREE.Group): void {
    for (const tree of this.trees) {
      if (!tree.alive) continue;
      const dx = hero.position.x - tree.x;
      const dz = hero.position.z - tree.z;
      const min = tree.immortal ? Math.max(2.15, tree.radius) : tree.radius * 0.72 + 0.28;
      const dist = Math.hypot(dx, dz);
      if (dist < min && dist > 0.0001) {
        hero.position.x = tree.x + (dx / dist) * min;
        hero.position.z = tree.z + (dz / dist) * min;
      }
    }
    if (hero.position.z > -9) {
      const dist = Math.hypot(hero.position.x, hero.position.z);
      if (dist > 16.3) {
        hero.position.x *= 16.3 / dist;
        hero.position.z *= 16.3 / dist;
      }
    } else {
      hero.position.x = Math.max(-7.2, Math.min(7.2, hero.position.x));
      if (hero.position.z < this.unlockedNorth) hero.position.z = this.unlockedNorth;
    }
    for (const gate of this.gates) {
      if (!gate.blocked) continue;
      if (Math.abs(hero.position.z - gate.z) < 1.15 && Math.abs(hero.position.x) < 2.5) {
        hero.position.z = gate.z + 1.15;
      }
    }
  }

  closestTree(): TreeSnapshot | null {
    const hx = this.hero.group.position.x;
    const hz = this.hero.group.position.z;
    let best: TreeActor | null = null;
    let bestDist = Infinity;
    for (const tree of this.trees) {
      if (!tree.alive || (tree.roomGroup && !tree.roomGroup.visible)) continue;
      const dist = Math.hypot(hx - tree.x, hz - tree.z);
      const range = 2.45 + tree.radius * 0.95;
      if (dist <= range && dist < bestDist) {
        best = tree;
        bestDist = dist;
      }
    }
    return best ? this.snapshot(best) : null;
  }

  nearbyPad(): SheetId | null {
    if (this.mode !== 'forest') return null;
    const hx = this.hero.group.position.x;
    const hz = this.hero.group.position.z;
    for (const pad of PADS) {
      if (Math.hypot(hx - pad.x, hz - pad.z) < 1.55) return pad.id;
    }
    return null;
  }

  damageTree(id: string, amount: number): 'none' | 'hit' | 'felled' | 'phase' {
    const tree = this.trees.find((item) => item.id === id);
    if (!tree || !tree.alive || !(amount > 0)) return 'none';
    tree.wobble = 1;
    if (tree.immortal) {
      tree.hp -= amount;
      if (tree.hp <= 0) {
        tree.hp = tree.maxHp;
        return 'phase';
      }
      return 'hit';
    }
    tree.hp -= amount;
    if (tree.hp <= 0) {
      tree.hp = 0;
      tree.alive = false;
      tree.fell = 0.001;
      tree.respawnIn = tree.respawnTime;
      return 'felled';
    }
    return 'hit';
  }

  burst(x: number, y: number, z: number, kind: TreeKind): void {
    const colors = CHIP_COLORS[kind];
    let spawned = 0;
    for (const chip of this.chips) {
      if (chip.life > 0) continue;
      chip.life = 0.48 + Math.random() * 0.3;
      chip.max = chip.life;
      chip.mesh.visible = true;
      chip.mesh.position.set(x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5);
      chip.v.set((Math.random() - 0.5) * 4.4, 3.1 + Math.random() * 2.6, (Math.random() - 0.5) * 4.4);
      const color = colors[spawned % colors.length];
      const mat = chip.mesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(color);
      mat.emissive.setHex(color);
      mat.emissiveIntensity = 0.28;
      chip.mesh.scale.setScalar(0.65 + Math.random() * 0.9);
      spawned += 1;
      if (spawned >= 12) break;
    }
  }

  focusOf(id: string): THREE.Vector3 {
    const tree = this.trees.find((item) => item.id === id);
    const y = tree?.kind === 'immortal' ? 3.4 : 1.7;
    this.focusV.set(tree?.x ?? 0, y, tree?.z ?? 0);
    return this.focusV;
  }

  triggerHeroSwing(): void {
    triggerSwing(this.heroSwing);
  }

  addShake(amount: number): void {
    this.shake = Math.min(1, this.shake + amount);
  }

  syncAxe(tier: number): void {
    applyAxeTier(this.hero, tier);
  }

  syncPets(pets: Pet[], equipped: string[]): void {
    const key = equipped.join('|');
    if (key === this.petKey) return;
    this.petKey = key;
    for (const mesh of this.petMeshes) mesh.removeFromParent();
    this.petMeshes.length = 0;
    for (const id of equipped) {
      const pet = pets.find((item) => item.id === id);
      if (!pet) continue;
      const mesh = createPet(pet.species);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.035, 4, 12),
        new THREE.MeshBasicMaterial({ color: RARITY_COLOR[pet.rarity] }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.04;
      mesh.add(ring);
      mesh.scale.setScalar(1.7);
      mesh.position.copy(this.hero.group.position);
      this.scene.add(mesh);
      this.petMeshes.push(mesh);
    }
  }

  syncWorkers(count: number, roomIndex = 0): void {
    const visual = Math.min(Math.max(0, count), 6);
    if (visual === this.workers.length && roomIndex === this.workerRoom) return;
    this.workerRoom = roomIndex;
    for (const worker of this.workers) worker.rig.group.removeFromParent();
    this.workers.length = 0;
    const spots = this.trees.filter((tree) => tree.roomIndex === roomIndex);
    const yard = spots.length ? spots : this.trees.filter((tree) => tree.kind !== 'immortal');
    const shirts = [0x2f6fed, 0xd3543c, 0x2e8b57, 0x7d5ba6, 0xc47b16, 0x168a8a];
    for (let i = 0; i < visual; i++) {
      const spot = yard[i % yard.length];
      if (!spot) break;
      const rig = createLumberjack(shirts[i % shirts.length], 0.62);
      const parent = spot.roomGroup ?? this.forest;
      const localZ = spot.roomGroup ? spot.z - roomCenterZ(roomIndex) : spot.z;
      rig.group.position.set(spot.x + 1.2, 0, localZ + 0.4);
      const dx = spot.x - rig.group.position.x;
      const dz = (spot.roomGroup ? spot.z - roomCenterZ(roomIndex) : spot.z) - rig.group.position.z;
      rig.group.rotation.y = Math.atan2(-dx, -dz);
      parent.add(rig.group);
      this.workers.push({ rig, swing: { t: 0 }, phase: { v: i * 1.7 }, cool: 0.4 + i * 0.2 });
    }
  }

  workerAnchor(): { x: number; y: number; z: number } | null {
    const worker = this.workers[0];
    if (!worker) return null;
    return { x: worker.rig.group.position.x, y: 1.15, z: worker.rig.group.position.z };
  }

  bossAnchor(): { x: number; y: number; z: number } {
    return { x: 0, y: 2.4, z: -1.35 };
  }

  enterBoss(index: number): void {
    this.mode = 'boss';
    this.forest.visible = false;
    this.arena.visible = true;
    this.sky.visible = false;
    this.scene.background = new THREE.Color(0x161228);
    this.scene.fog = new THREE.Fog(0x161228, 12, 34);
    this.hemi.intensity = 0.28;
    this.hemi.color.set(0xc8c4ff);
    this.sun.intensity = 1.15;
    this.sun.color.set(0xd7d4ff);
    this.hero.group.position.set(0, 0, 3.35);
    this.hero.group.rotation.y = 0;
    this.activeBoss = index;
    this.bosses.forEach((boss, i) => {
      boss.visible = i === index;
      boss.rotation.z = 0;
      boss.position.y = 0;
    });
  }

  exitBoss(): void {
    this.mode = 'forest';
    this.forest.visible = true;
    this.arena.visible = false;
    this.sky.visible = true;
    this.scene.background = null;
    this.scene.fog = this.forestFog;
    this.hemi.intensity = 0.7;
    this.hemi.color.set(0xfff4dd);
    this.sun.intensity = 2.15;
    this.sun.color.set(0xfff1d0);
    this.hero.group.position.set(this.homeX, 0, this.homeZ);
    this.hero.group.rotation.y = this.homeRot;
  }

  bossReact(): void {
    this.bossWobble = 1;
  }

  fellBoss(): void {
    const boss = this.bosses[this.activeBoss];
    if (boss) boss.rotation.z = 1.2;
  }

  project(x: number, y: number, z: number, width: number, height: number): { x: number; y: number; visible: boolean } {
    this.proj.set(x, y, z).project(this.camera);
    return {
      x: (this.proj.x * 0.5 + 0.5) * width,
      y: (-this.proj.y * 0.5 + 0.5) * height,
      visible: this.proj.z < 1,
    };
  }

  syncGates(unlocked: number): void {
    const open = Math.max(0, Math.min(20, Math.floor(unlocked)));
    this.unlockedNorth = roomCenterZ(open) - ROOM_HALF + 1.15;
    for (const gate of this.gates) {
      gate.blocked = gate.index > open;
      gate.barrier.visible = gate.blocked;
    }
  }

  nearbyLockedGate(): { index: number; z: number } | null {
    const hero = this.hero.group.position;
    let best: { index: number; z: number } | null = null;
    let bestDist = 3.6;
    for (const gate of this.gates) {
      if (!gate.blocked) continue;
      const dist = Math.hypot(hero.x, hero.z - gate.z);
      if (dist < bestDist && Math.abs(hero.x) < 3.4) {
        best = { index: gate.index, z: gate.z };
        bestDist = dist;
      }
    }
    return best;
  }

  currentRoom(): number | null {
    return roomIndexAt(this.hero.group.position.z);
  }

  teleport(x: number, z: number, rot = 0): void {
    this.velX = 0;
    this.velZ = 0;
    this.hero.group.position.set(x, 0, z);
    this.hero.group.rotation.y = rot;
    this.homeX = x;
    this.homeZ = z;
    this.homeRot = rot;
    this.refreshRoomWindow();
  }

  private refreshRoomWindow(): void {
    const here = roomIndexAt(this.hero.group.position.z);
    const center = here == null ? 0 : here;
    for (const gate of this.gates) {
      const group = gate.barrier.parent;
      if (!group) continue;
      group.visible = Math.abs(gate.index - center) <= 2;
    }
  }

  update(dt: number): void {
    this.refreshRoomWindow();
    this.time += dt;
    stepRig(this.hero, dt, this.moving, this.heroSwing, this.heroPhase);
    this.moving = false;

    const rot = this.hero.group.rotation.y;
    const hx = this.hero.group.position.x;
    const hz = this.hero.group.position.z;
    const backX = Math.sin(rot);
    const backZ = Math.cos(rot);
    const sideX = Math.cos(rot);
    const sideZ = -Math.sin(rot);
    this.camDesired.set(
      hx + backX * CAM_BACK + sideX * CAM_SIDE,
      CAM_HEIGHT + (this.mode === 'boss' ? -0.4 : 0),
      hz + backZ * CAM_BACK + sideZ * CAM_SIDE,
    );
    this.camera.position.lerp(this.camDesired, 1 - Math.exp(-dt * 5));
    if (this.shake > 0) {
      this.camera.position.x += Math.sin(this.time * 72) * this.shake * 0.14;
      this.camera.position.y += Math.cos(this.time * 64) * this.shake * 0.08;
      this.shake = Math.max(0, this.shake - dt * 2.1);
    }
    this.look.set(hx - Math.sin(rot) * LOOK_AHEAD, LOOK_Y, hz - Math.cos(rot) * LOOK_AHEAD);
    this.camera.lookAt(this.look);

    for (const label of this.billboards) label.quaternion.copy(this.camera.quaternion);

    for (let i = 0; i < this.petMeshes.length; i++) {
      const slot = FORMATION[i] ?? [0, 2.2];
      this.tmp.set(slot[0], 0, slot[1]).applyQuaternion(this.hero.group.quaternion);
      const bob = 1.35 + Math.sin(this.time * 2.3 + i * 0.8) * 0.2;
      this.tmp2.set(hx + this.tmp.x, bob, hz + this.tmp.z);
      this.petMeshes[i].position.lerp(this.tmp2, 1 - Math.exp(-dt * 7));
      this.petMeshes[i].position.y = bob;
      this.petMeshes[i].rotation.y = rot + Math.sin(this.time + i) * 0.1;
    }

    for (const worker of this.workers) {
      worker.cool -= dt;
      if (worker.cool <= 0) {
        worker.cool = 0.85 + (worker.phase.v % 0.5);
        triggerSwing(worker.swing);
      }
      stepRig(worker.rig, dt, false, worker.swing, worker.phase);
    }

    for (const tree of this.trees) {
      if (tree.roomGroup && !tree.roomGroup.visible) continue;
      for (const piece of tree.spin) piece.rotation.y += dt * (tree.kind === 'immortal' ? 0.6 : 1.1);
      const pulse = 0.45 + Math.sin(this.time * 2 + tree.x) * 0.2;
      for (const material of tree.pulse) material.emissiveIntensity = pulse;
      if (tree.fell > 0) {
        tree.fell = Math.min(1, tree.fell + dt * 1.15);
        tree.group.rotation.z = tree.fell * 1.3;
        tree.group.position.y = -tree.fell * 0.75;
        tree.respawnIn -= dt;
        if (tree.respawnIn <= 0) {
          tree.alive = true;
          tree.hp = tree.maxHp;
          tree.fell = 0;
          tree.grow = 0.4;
          tree.group.rotation.z = 0;
          tree.group.position.y = 0;
        }
      } else if (tree.wobble > 0.01) {
        tree.wobble = Math.max(0, tree.wobble - dt * 2.6);
        const w = tree.wobble;
        const squash = 1 + Math.sin(w * 26) * 0.09 * w;
        tree.group.scale.set(tree.baseScale * squash, tree.baseScale * (1 - w * 0.14), tree.baseScale * squash);
        tree.group.rotation.z = Math.sin(w * 24) * 0.09 * w;
      } else if (tree.grow > 0) {
        tree.grow = Math.max(0, tree.grow - dt);
        const s = tree.baseScale * (1 - (tree.grow / 0.4) * 0.75);
        tree.group.scale.setScalar(Math.max(0.05, s));
        tree.group.rotation.z = 0;
      } else {
        tree.group.scale.setScalar(tree.baseScale);
        tree.group.rotation.z *= 0.8;
      }
    }

    const target = this.mode === 'forest' ? this.closestTree() : null;
    if (target) {
      this.marker.visible = true;
      this.marker.position.set(target.x, 0.08, target.z);
      const s = 0.85 + target.yield * 0.03 + Math.sin(this.time * 4) * 0.05;
      this.marker.scale.setScalar(s);
    } else {
      this.marker.visible = false;
    }

    for (const cloud of this.clouds) {
      cloud.position.x += dt * 0.18;
      if (cloud.position.x > 16) cloud.position.x = -16;
    }

    for (const chip of this.chips) {
      if (chip.life <= 0) continue;
      chip.life -= dt;
      chip.v.y -= 11 * dt;
      chip.mesh.position.addScaledVector(chip.v, dt);
      chip.mesh.rotation.x += dt * 6;
      chip.mesh.rotation.y += dt * 4;
      chip.mesh.scale.setScalar(Math.max(0.05, chip.life / chip.max));
      if (chip.life <= 0) chip.mesh.visible = false;
    }

    if (this.mode === 'boss') {
      const boss = this.bosses[this.activeBoss];
      if (boss && this.bossWobble > 0) {
        this.bossWobble = Math.max(0, this.bossWobble - dt * 2.4);
        const w = this.bossWobble;
        boss.scale.setScalar(1 + Math.sin(w * 30) * 0.06 * w);
      } else if (boss) {
        boss.position.y = Math.sin(this.time * 1.6) * 0.06;
      }
    }
  }

  private snapshot(tree: TreeActor): TreeSnapshot {
    return {
      id: tree.id,
      kind: tree.kind,
      name: TREE_STATS[tree.kind].name,
      x: tree.x,
      z: tree.z,
      hp: Math.max(0, tree.hp),
      maxHp: tree.maxHp,
      yield: tree.yield,
      immortal: tree.immortal,
    };
  }
}
