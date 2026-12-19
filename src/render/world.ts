import * as THREE from 'three';
import { TREE_STATS } from '../game/balance';
import { immortalCores, immortalMaxHp, nextGoldenDelay } from '../game/progression';
import { MOVE_SPEED } from '../game/joystick';
import { formatNumber } from '../game/format';
import { ROOM_HALF, ROOM_LENGTH, ROOMS, gateZ, roomCenterZ, roomIndexAt } from '../game/map';
import type { Pet, SheetId, TreeKind } from '../game/types';
import {
  CHIP_COLORS,
  applyAxeTier,
  stepRig,
  surface,
  triggerSwing,
  type Rig,
  type SwingState,
} from './models';
import { textures, type GroundKind } from './textures';
import type { ModelLibrary } from './assets';
import {
  createWorldBoss,
  createWorldHero,
  createWorldPet,
  createWorldTree,
  placeProp,
  stepHeroActor,
  tintAxe,
  type HeroActor,
} from './gltfActors';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const CAM_BACK = 9.8;
const CAM_SIDE = 2.2;
const CAM_HEIGHT = 7.35;
const LOOK_AHEAD = 1.9;
const LOOK_Y = 1.35;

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
  [-1.05, 0.72],
  [1.05, 0.72],
  [-1.75, 1.6],
  [1.75, 1.6],
  [-0.58, 2.45],
  [0.58, 2.45],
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
  flash: number;
  leanX: number;
  leanZ: number;
  grow: number;
  baseScale: number;
  group: THREE.Group;
  canopy: THREE.Group;
  spin: THREE.Object3D[];
  pulse: THREE.MeshStandardMaterial[];
  flashMats: THREE.MeshStandardMaterial[];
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
  spin: number;
}

interface Slash {
  mesh: THREE.Mesh;
  life: number;
  max: number;
}

interface Ambient {
  mesh: THREE.Mesh;
  phase: number;
  speed: number;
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
  const uvs: number[] = [];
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
    uvs.push(x / (radius * 2) + 0.5, z / (radius * 2) + 0.5);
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
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function paintLabelCanvas(canvas: HTMLCanvasElement, text: string, tint: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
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
  const size = text.length > 28 ? 30 : text.length > 18 ? 36 : 44;
  ctx.font = `700 ${size}px Trebuchet MS, sans-serif`;
  ctx.fillStyle = '#fff8ee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 64);
}

function makeLabel(text: string, tint: string): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  paintLabelCanvas(canvas, text, tint);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), material);
  mesh.userData.labelCanvas = canvas;
  return mesh;
}

function repaintLabel(mesh: THREE.Mesh, text: string, tint: string): void {
  const canvas = mesh.userData.labelCanvas as HTMLCanvasElement | undefined;
  if (!canvas) return;
  paintLabelCanvas(canvas, text, tint);
  const mat = mesh.material as THREE.MeshBasicMaterial;
  if (mat.map) mat.map.needsUpdate = true;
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
  private readonly forestFog = new THREE.FogExp2(0xc7e6f8, 0.0036);
  private readonly fogTarget = new THREE.Color(0xc7e6f8);
  private readonly rim: THREE.DirectionalLight;
  private slashPool: Slash[] = [];
  private ambient: Ambient[] = [];
  private ambientKind: GroundKind = 'hub';
  private arenaRune: THREE.MeshStandardMaterial | null = null;
  private readonly gates: { index: number; z: number; blocked: boolean; barrier: THREE.Mesh }[] = [];
  private unlockedNorth = roomCenterZ(0) - ROOM_HALF + 1.2;
  private workerRoom = -1;
  private readonly hero: HeroActor;
  private readonly library: ModelLibrary;
  private composer: EffectComposer | null = null;
  private bloomOk = true;
  private waterMat: THREE.ShaderMaterial | null = null;
  private grass: THREE.InstancedMesh | null = null;
  private readonly petMixers: THREE.AnimationMixer[] = [];
  private readonly bossMixers: (THREE.AnimationMixer | undefined)[] = [];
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
  private frenzy = false;
  private goldenId: string | null = null;
  private goldenIn = nextGoldenDelay();
  private goldenBadge: THREE.Mesh | null = null;
  private goldenSparks: THREE.Mesh[] = [];
  private goldenSaved: { mat: THREE.MeshStandardMaterial; emissive: number; intensity: number }[] = [];
  private immortalLabel: THREE.Mesh | null = null;
  private homeX = 0;
  private homeZ = 1.7;
  private homeRot = 0;

  constructor(canvas: HTMLCanvasElement, start: { x: number; z: number; rot: number }, library: ModelLibrary) {
    this.library = library;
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
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 220);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.fog = this.forestFog;
    this.scene.add(this.forest);
    this.scene.add(this.arena);
    this.arena.visible = false;

    this.hemi = new THREE.HemisphereLight(0xffe2b0, 0x6fbf62, 0.78);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffc27a, 2.25);
    this.sun.position.set(16, 20, 10);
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
    this.rim = new THREE.DirectionalLight(0xb9d7ff, 0.55);
    this.rim.position.set(-12, 8, -14);
    this.scene.add(this.rim);
    this.scene.add(new THREE.AmbientLight(0xfff0dc, 0.22));

    const skyGeo = new THREE.SphereGeometry(78, 18, 12);
    const skyPos = skyGeo.attributes.position;
    const skyColors = new Float32Array(skyPos.count * 3);
    const top = new THREE.Color(0x3a7ec8);
    const mid = new THREE.Color(0xf0c48a);
    const hor = new THREE.Color(0xffd7a0);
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

    this.hero = createWorldHero(this.library);
    tintAxe(this.hero, 0);
    if (!this.hero.mixer) applyAxeTier(this.hero, 0);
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
    const splinterGeo = new THREE.BoxGeometry(0.05, 0.16, 0.04);
    const leafGeo = new THREE.SphereGeometry(0.07, 5, 4);
    for (let i = 0; i < 96; i++) {
      const geo = i % 3 === 0 ? splinterGeo : i % 3 === 1 ? leafGeo : chipGeo;
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: 0xf2d2a2, flatShading: true, roughness: 0.55, emissive: 0x000000 }),
      );
      mesh.visible = false;
      mesh.castShadow = false;
      this.scene.add(mesh);
      this.chips.push({ mesh, v: new THREE.Vector3(), life: 0, max: 1, spin: 4 + (i % 5) });
    }
    this.buildSlashes();
    this.buildAmbient();

    this.buildArena();
    this.buildGrass();
    this.setupComposer();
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
    this.composer?.setSize(w, h);
  }

  render(): void {
    if (this.composer && this.bloomOk) {
      try {
        this.composer.render();
        return;
      } catch {
        this.bloomOk = false;
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  modelsLoaded(): number {
    return this.library.models.size;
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
        map: textures().ground.hub,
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
      surface(0xffffff, { rough: 0.95, map: textures().cliff }),
    );
    cliff.position.y = -1.25;
    this.forest.add(cliff);

    this.waterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMode: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(p.x * 0.35 + uTime * 1.3) * 0.08 + cos(p.y * 0.28 + uTime * 1.1) * 0.06;
          p.z += wave;
          vWave = wave;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uMode;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          vec3 deep = vec3(0.08, 0.32, 0.55);
          vec3 shallow = vec3(0.22, 0.62, 0.82);
          if (uMode > 1.5) {
            deep = vec3(0.08, 0.04, 0.16);
            shallow = vec3(0.42, 0.28, 0.85);
          } else if (uMode > 0.5) {
            deep = vec3(0.28, 0.05, 0.02);
            shallow = vec3(0.95, 0.32, 0.08);
          }
          float foam = smoothstep(0.42, 0.5, length(vUv - 0.5));
          vec3 color = mix(deep, shallow, 0.45 + vWave * 2.0);
          color += foam * vec3(0.85, 0.95, 1.0) * 0.35;
          float sparkle = step(0.97, fract(sin(dot(vUv * 40.0 + uTime, vec2(12.9, 78.2))) * 43758.5));
          color += sparkle * 0.25;
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(70, 48), this.waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.72;
    this.forest.add(water);
  }

  private buildDressing(): void {
    const stone = surface(0xffffff, { rough: 0.9, metal: 0.04, map: textures().stone });
    const wood = surface(0xffffff, { rough: 0.84, map: textures().timber });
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

    const postMat = surface(0xffffff, { rough: 0.88, map: textures().timber });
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

    const rockMat = surface(0x8e99a4, { rough: 0.95, map: textures().stone });
    this.placeLibraryProps();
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

    this.dressCourtyard();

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
      const model = createWorldTree(this.library, spot.kind, index);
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
        flash: 0,
        leanX: 0,
        leanZ: 0,
        grow: 0,
        baseScale: spot.scale,
        group: model.group,
        canopy: model.canopy,
        spin: model.spin,
        pulse: model.pulse,
        flashMats: model.flash,
        roomGroup: null,
        respawnTime: stats.respawn,
        roomIndex: null,
      });
      if (stats.immortal) {
        const label = makeLabel(this.immortalCaption(1), '#ffd56a');
        label.position.set(0, 5.6, 0);
        model.group.add(label);
        this.billboards.push(label);
        this.immortalLabel = label;
      }
    });
  }

  private buildNorthRoad(): void {
    const stone = surface(0xffffff, { rough: 0.9, metal: 0.04, map: textures().stone });
    const rail = surface(0xffffff, { rough: 0.88, map: textures().timber });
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
      const groundMap = textures().ground[room.kind];
      const ground = new THREE.Mesh(
        new THREE.BoxGeometry(16.4, 0.45, ROOM_LENGTH),
        surface(0xffffff, { rough: 0.92, map: groundMap }),
      );
      ground.position.y = -0.18;
      ground.receiveShadow = true;
      group.add(ground);
      const wallMat = surface(0xffffff, { rough: 0.95, map: groundMap });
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
      const stone = surface(0xffffff, { rough: 0.85, map: textures().stone });
      for (let i = -3; i <= 3; i++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.9), stone);
        slab.position.set(0, 0.06, i * 3.2);
        slab.receiveShadow = true;
        group.add(slab);
      }
      const accent = Number.parseInt(room.accent.slice(1), 16);
      const glow = surface(accent, {
        emissive: accent,
        ei: room.stagePortal ? 0.95 : 0.7,
        rough: 0.35,
        map: textures().timber,
      });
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
        surface(0x1c2430, { emissive: accent, ei: 0.35, rough: 0.5, map: textures().rune }),
      );
      barrier.position.set(0, 1.15, ROOM_HALF - 0.2);
      barrier.visible = room.index > 0;
      group.add(barrier);
      this.gates.push({ index: room.index, z: cz + ROOM_HALF - 0.2, blocked: room.index > 0, barrier });
      for (const [lx, lz] of spots) {
        const model = createWorldTree(this.library, room.kind, room.index);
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
          flash: 0,
          leanX: 0,
          leanZ: 0,
          grow: 0,
          baseScale: room.scale,
          group: model.group,
          canopy: model.canopy,
          spin: model.spin,
          pulse: model.pulse,
          flashMats: model.flash,
          roomGroup: group,
          respawnTime: 6.5,
          roomIndex: room.index,
        });
      }
      group.visible = room.index <= 2;
      this.forest.add(group);
    }
  }

  private placeLibraryProps(): void {
    const props: [string, number, number, number, number][] = [
      ['rock', 0.7, 12.4, 5.6, 0.4],
      ['rockB', 0.55, -12.8, 7.4, 1.1],
      ['stump', 0.55, 11.2, -5.4, 0.2],
      ['log', 0.4, -10.6, -6.8, 1.4],
      ['bush', 0.8, 8.6, 9.4, 0.3],
      ['flowers', 0.45, -8.2, 9.8, 0.8],
      ['fence', 0.9, 12.2, 1.2, Math.PI / 2],
      ['fence', 0.9, -12.2, 1.2, Math.PI / 2],
      ['lantern', 1.5, 7.8, 3.2, 0.2],
      ['lantern', 1.5, -7.8, 3.2, -0.2],
      ['torch', 1.3, 5.4, -7.4, 0],
      ['torch', 1.3, -5.4, -7.4, 0],
      ['arch', 3.2, 0, -10.2, 0],
      ['woodArch', 2.8, 0, 12.6, Math.PI],
    ];
    for (const [key, height, x, z, rot] of props) {
      const prop = placeProp(this.library, key, height, x, z, rot);
      if (prop) this.forest.add(prop);
    }
  }

  private setupComposer(): void {
    try {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.24, 0.35, 0.99);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
    } catch {
      this.composer = null;
      this.bloomOk = false;
    }
  }

  private buildGrass(): void {
    const blade = new THREE.ConeGeometry(0.035, 0.38, 3);
    blade.translate(0, 0.19, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x6fbf4a, roughness: 0.85, flatShading: true });
    const time = { value: 0 };
    mat.userData.time = time;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float sway = sin(uTime * 1.6 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5) * 0.12 * uv.y;
           transformed.x += sway;`,
        );
    };
    const count = 520;
    const mesh = new THREE.InstancedMesh(blade, mat, count);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < count * 2 && placed < count; i++) {
      const x = (Math.random() - 0.5) * 30;
      const z = 14 - Math.random() * 28;
      if (Math.hypot(x, z) > 16.5) continue;
      if (Math.abs(x) < 1.6 && z < 12) continue;
      dummy.position.set(x, 0, z);
      dummy.rotation.y = Math.random() * Math.PI;
      dummy.scale.setScalar(0.7 + Math.random() * 0.8);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      placed += 1;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    this.grass = mesh;
    this.forest.add(mesh);
  }

  private dressCourtyard(): void {
    const wood = surface(0xffffff, { rough: 0.86, map: textures().timber });
    const glow = surface(0xffd27a, { emissive: 0xffb020, ei: 0.85, rough: 0.3 });
    const crystal = surface(0x9af0ff, { emissive: 0x22d3ee, ei: 0.7, rough: 0.2 });
    const spots: [number, number][] = [
      [9.4, 8.2],
      [-9.6, 7.4],
      [10.2, -4.8],
      [-10.4, -5.2],
      [3.4, 11.2],
      [-3.6, 11.4],
    ];
    for (const [x, z] of spots) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.35, 6), wood);
      post.position.set(x, 0.68, z);
      post.castShadow = true;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), glow);
      lamp.position.set(x, 1.42, z);
      this.forest.add(post, lamp);
    }
    for (const [x, z] of [
      [11.6, 1.4],
      [-11.8, 2.2],
      [8.8, -11.2],
      [-8.4, -11.6],
    ] as [number, number][]) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), crystal);
      gem.position.set(x, 0.32, z);
      gem.castShadow = true;
      this.forest.add(gem);
    }
  }

  private buildSlashes(): void {
    const geo = new THREE.TorusGeometry(0.72, 0.055, 6, 18, Math.PI * 0.95);
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: 0xfff6e8,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this.slashPool.push({ mesh, life: 0, max: 1 });
    }
  }

  private buildAmbient(): void {
    const geo = new THREE.SphereGeometry(0.045, 5, 4);
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.7, depthWrite: false }),
      );
      mesh.position.set((Math.random() - 0.5) * 14, 0.6 + Math.random() * 3.2, (Math.random() - 0.5) * 14);
      this.forest.add(mesh);
      this.ambient.push({ mesh, phase: Math.random() * 6, speed: 0.4 + Math.random() * 0.6 });
    }
  }

  private biomeMood(): { fog: number; particle: number; density: number } {
    const room = roomIndexAt(this.hero.group.position.z);
    if (room == null) return { fog: 0xc7e6f8, particle: 0xfff1c0, density: 0.0033 };
    const kind = ROOMS[room].kind;
    if (kind === 'oak') return { fog: 0xd7a066, particle: 0xe08a3a, density: 0.004 };
    if (kind === 'birch') return { fog: 0xead89a, particle: 0xffe08a, density: 0.0038 };
    if (kind === 'redwood') return { fog: 0xc47868, particle: 0xe07060, density: 0.0042 };
    if (kind === 'frost') return { fog: 0xd5e7f2, particle: 0xffffff, density: 0.0044 };
    if (kind === 'ember') return { fog: 0x4a2830, particle: 0xff6a2a, density: 0.005 };
    if (kind === 'astral') return { fog: 0x3a2a68, particle: 0xc084fc, density: 0.0044 };
    return { fog: 0xb7e0c4, particle: 0xd8f0a0, density: 0.0035 };
  }

  private buildArena(): void {
    this.arenaRune = new THREE.MeshStandardMaterial({
      color: 0x2c2438,
      map: textures().rune,
      emissive: 0xff6b82,
      emissiveMap: textures().rune,
      emissiveIntensity: 0.7,
      roughness: 0.62,
      metalness: 0.08,
      flatShading: true,
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.8, 0.45, 24), this.arenaRune);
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
        new THREE.CylinderGeometry(0.28, 0.34, 2.4, 6),
        surface(0xffffff, { rough: 0.8, map: textures().stone }),
      );
      pillar.position.set(Math.cos(a) * 5.3, 1.2, Math.sin(a) * 5.3);
      pillar.castShadow = true;
      this.arena.add(pillar);
    }
    for (let i = 0; i < 7; i++) {
      const boss = createWorldBoss(this.library, i);
      this.bossMixers.push(boss.mixer);
      boss.group.position.set(0, 0, -2.1);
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
    tree.flash = 1;
    const dx = tree.x - this.hero.group.position.x;
    const dz = tree.z - this.hero.group.position.z;
    const len = Math.hypot(dx, dz) || 1;
    tree.leanX = dx / len;
    tree.leanZ = dz / len;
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

  burst(x: number, y: number, z: number, kind: TreeKind, count = 14): void {
    const colors = CHIP_COLORS[kind];
    let spawned = 0;
    for (const chip of this.chips) {
      if (chip.life > 0) continue;
      chip.life = 0.52 + Math.random() * 0.38;
      chip.max = chip.life;
      chip.mesh.visible = true;
      chip.mesh.position.set(x + (Math.random() - 0.5) * 0.55, y, z + (Math.random() - 0.5) * 0.55);
      const dirX = this.hero.group.position.x - x;
      const dirZ = this.hero.group.position.z - z;
      chip.v.set(
        -dirX * 0.35 + (Math.random() - 0.5) * 4.6,
        3.2 + Math.random() * 2.8,
        -dirZ * 0.35 + (Math.random() - 0.5) * 4.6,
      );
      const color = colors[spawned % colors.length];
      const mat = chip.mesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(color);
      mat.emissive.setHex(color);
      mat.emissiveIntensity = 0.28;
      chip.mesh.scale.set(0.7 + Math.random() * 0.8, 0.45 + Math.random() * 0.7, 0.7 + Math.random() * 0.8);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  setFrenzy(on: boolean): void {
    this.frenzy = on;
  }

  isGolden(id: string): boolean {
    return this.goldenId === id;
  }

  forceGolden(): boolean {
    this.clearGolden();
    const pool = this.eligibleTrees();
    if (!pool.length) return false;
    this.applyGolden(pool[0]);
    return true;
  }

  syncImmortal(tier: number): void {
    const tree = this.trees.find((item) => item.immortal);
    if (!tree) return;
    const hp = immortalMaxHp(tier);
    tree.maxHp = hp;
    tree.hp = hp;
    if (this.immortalLabel) repaintLabel(this.immortalLabel, this.immortalCaption(tier), '#ffd56a');
  }

  primeImmortal(): void {
    const tree = this.trees.find((item) => item.immortal);
    if (tree) tree.hp = 1;
  }

  private immortalCaption(tier: number): string {
    return `Tier ${tier} · next ${formatNumber(immortalCores(tier))} cores`;
  }

  private eligibleTrees(): TreeActor[] {
    const room = this.currentRoom();
    return this.trees.filter((tree) => {
      if (!tree.alive || tree.immortal) return false;
      if (tree.roomGroup && !tree.roomGroup.visible) return false;
      if (room == null) return tree.roomIndex == null;
      return tree.roomIndex === room;
    });
  }

  private applyGolden(tree: TreeActor): void {
    this.goldenId = tree.id;
    tree.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const raw of mats) {
        const mat = raw as THREE.MeshStandardMaterial;
        if (!mat?.emissive) continue;
        this.goldenSaved.push({ mat, emissive: mat.emissive.getHex(), intensity: mat.emissiveIntensity || 0 });
        mat.emissive.setHex(0xffc44a);
      }
    });
    const badge = makeLabel('GOLDEN ×5', '#ffd56a');
    badge.position.set(tree.x, 3.35, tree.z);
    badge.scale.setScalar(0.82);
    this.forest.add(badge);
    this.billboards.push(badge);
    this.goldenBadge = badge;
    const sparkGeo = new THREE.SphereGeometry(0.07, 5, 4);
    for (let i = 0; i < 7; i++) {
      const spark = new THREE.Mesh(
        sparkGeo,
        new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.9, depthWrite: false }),
      );
      spark.userData.phase = i * 0.9;
      tree.group.add(spark);
      this.goldenSparks.push(spark);
    }
  }

  private clearGolden(): void {
    for (const saved of this.goldenSaved) {
      saved.mat.emissive.setHex(saved.emissive);
      saved.mat.emissiveIntensity = saved.intensity;
    }
    this.goldenSaved.length = 0;
    if (this.goldenBadge) {
      const index = this.billboards.indexOf(this.goldenBadge);
      if (index >= 0) this.billboards.splice(index, 1);
      this.goldenBadge.removeFromParent();
      const mat = this.goldenBadge.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
      this.goldenBadge = null;
    }
    for (const spark of this.goldenSparks) {
      spark.removeFromParent();
      (spark.material as THREE.Material).dispose();
    }
    this.goldenSparks.length = 0;
    this.goldenId = null;
    this.goldenIn = nextGoldenDelay();
  }

  private tickGolden(dt: number): void {
    if (this.mode !== 'forest') return;
    if (this.goldenId) {
      const tree = this.trees.find((item) => item.id === this.goldenId);
      const room = this.currentRoom();
      const stillHere =
        tree &&
        tree.alive &&
        (room == null ? tree.roomIndex == null : tree.roomIndex === room) &&
        (!tree.roomGroup || tree.roomGroup.visible);
      if (!stillHere) {
        this.clearGolden();
        return;
      }
      const glow = 0.55 + Math.sin(this.time * 6) * 0.4;
      for (const saved of this.goldenSaved) saved.mat.emissiveIntensity = glow;
      this.goldenSparks.forEach((spark, i) => {
        const phase = (spark.userData.phase as number) + this.time * 1.6;
        spark.position.set(Math.cos(phase) * (0.7 + i * 0.05), 1.3 + Math.sin(phase * 1.7) * 0.85, Math.sin(phase) * 0.7);
      });
      return;
    }
    this.goldenIn -= dt;
    if (this.goldenIn > 0) return;
    const pool = this.eligibleTrees();
    if (!pool.length) {
      this.goldenIn = 6;
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    this.applyGolden(pick);
  }

  slash(x: number, y: number, z: number, crit: boolean): void {
    const slot = this.slashPool.find((item) => item.life <= 0) ?? this.slashPool[0];
    if (!slot) return;
    slot.life = crit ? 0.42 : 0.32;
    slot.max = slot.life;
    slot.mesh.visible = true;
    const hx = this.hero.group.position.x;
    const hz = this.hero.group.position.z;
    slot.mesh.position.set(x * 0.72 + hx * 0.28, y, z * 0.72 + hz * 0.28);
    slot.mesh.rotation.set(-0.55, this.hero.group.rotation.y + 0.2, crit ? 0.85 : 0.55);
    slot.mesh.scale.setScalar(crit ? 1.25 : 0.95);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(this.frenzy ? 0xffd15c : crit ? 0xffe08a : 0xfff6e8);
    mat.opacity = crit ? 0.95 : 0.8;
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
    if (this.hero.mixer) tintAxe(this.hero, tier);
    else applyAxeTier(this.hero, tier);
  }

  syncPets(pets: Pet[], equipped: string[]): void {
    const key = equipped.join('|');
    if (key === this.petKey) return;
    this.petKey = key;
    for (const mesh of this.petMeshes) mesh.removeFromParent();
    this.petMeshes.length = 0;
    this.petMixers.length = 0;
    for (const id of equipped) {
      const pet = pets.find((item) => item.id === id);
      if (!pet) continue;
      const made = createWorldPet(this.library, pet.species);
      const mesh = made.group;
      if (made.mixer) this.petMixers.push(made.mixer);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.13, 0.016, 6, 16),
        new THREE.MeshBasicMaterial({
          color: RARITY_COLOR[pet.rarity],
          transparent: true,
          opacity: 0.85,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      mesh.add(ring);
      const halo = new THREE.Mesh(
        new THREE.CircleGeometry(0.11, 16),
        new THREE.MeshBasicMaterial({
          color: RARITY_COLOR[pet.rarity],
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.01;
      mesh.add(halo);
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
      const rig = createWorldHero(this.library, shirts[i % shirts.length], 0.62);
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
    this.camera.position.set(0.6, 6.8, 3.35 + 9.4);
    this.camera.lookAt(0, 1.6, 0.4);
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
    this.hemi.intensity = 0.78;
    this.hemi.color.set(0xffe2b0);
    this.sun.intensity = 2.25;
    this.sun.color.set(0xffc27a);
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
    if (this.hero.mixer) {
      if (this.heroSwing.t > 0) {
        this.heroSwing.t += dt * 2.4;
        if (this.heroSwing.t >= 1) this.heroSwing.t = 0;
      }
      stepHeroActor(this.hero, dt, this.moving, this.heroSwing.t > 0);
    } else stepRig(this.hero, dt, this.moving, this.heroSwing, this.heroPhase);
    if (this.waterMat) {
      this.waterMat.uniforms.uTime.value = this.time;
      const room = roomIndexAt(this.hero.group.position.z);
      const stage = room == null ? 0 : ROOMS[room].stage;
      this.waterMat.uniforms.uMode.value = stage >= 7 ? 2 : stage >= 6 ? 1 : 0;
    }
    if (this.grass) {
      const shader = this.grass.material as THREE.MeshStandardMaterial & { userData: { time?: { value: number } } };
      if (shader.userData.time) shader.userData.time.value = this.time;
    }
    for (const mixer of this.petMixers) mixer.update(dt);
    for (const mixer of this.bossMixers) mixer?.update(dt);
    this.moving = false;
    if (this.mode === 'forest') {
      this.tickGolden(dt);
      const mood = this.biomeMood();
      this.fogTarget.setHex(mood.fog);
      this.forestFog.color.lerp(this.fogTarget, 1 - Math.exp(-dt * 2.2));
      this.forestFog.density += (mood.density - this.forestFog.density) * (1 - Math.exp(-dt * 2.2));
      const room = roomIndexAt(this.hero.group.position.z);
      const kind: GroundKind = room == null ? 'hub' : ROOMS[room].kind;
      if (kind !== this.ambientKind) this.ambientKind = kind;
      for (const mote of this.ambient) {
        const mat = mote.mesh.material as THREE.MeshBasicMaterial;
        mat.color.setHex(mood.particle);
        mote.phase += dt * mote.speed;
        mote.mesh.position.x = this.hero.group.position.x + Math.sin(mote.phase * 0.7) * 6.5;
        mote.mesh.position.z = this.hero.group.position.z + Math.cos(mote.phase * 0.55) * 6.5;
        const rise = kind === 'ember' ? 1 : kind === 'frost' || kind === 'oak' ? -1 : 0.25;
        mote.mesh.position.y = 0.5 + ((mote.phase * rise + mote.speed) % 3.4 + 3.4) % 3.4;
        mote.mesh.rotation.z += dt * (kind === 'oak' ? 2.4 : 0.6);
      }
    }

    const rot = this.hero.group.rotation.y;
    const hx = this.hero.group.position.x;
    const hz = this.hero.group.position.z;
    const backX = Math.sin(rot);
    const backZ = Math.cos(rot);
    const sideX = Math.cos(rot);
    const sideZ = -Math.sin(rot);
    const side = this.mode === 'boss' ? 0.6 : CAM_SIDE;
    const back = this.mode === 'boss' ? 9.4 : CAM_BACK;
    this.camDesired.set(
      hx + backX * back + sideX * side,
      this.mode === 'boss' ? 6.8 : CAM_HEIGHT,
      hz + backZ * back + sideZ * side,
    );
    this.camera.position.lerp(this.camDesired, 1 - Math.exp(-dt * 5));
    if (this.shake > 0) {
      this.camera.position.x += Math.sin(this.time * 72) * this.shake * 0.14;
      this.camera.position.y += Math.cos(this.time * 64) * this.shake * 0.08;
      this.shake = Math.max(0, this.shake - dt * 2.1);
    }
    this.look.set(hx - Math.sin(rot) * LOOK_AHEAD, this.mode === 'boss' ? 1.7 : LOOK_Y, hz - Math.cos(rot) * LOOK_AHEAD);
    this.camera.lookAt(this.look);

    for (const label of this.billboards) label.quaternion.copy(this.camera.quaternion);

    for (let i = 0; i < this.petMeshes.length; i++) {
      const slot = FORMATION[i] ?? [0, 2.2];
      this.tmp.set(slot[0], 0, slot[1]).applyQuaternion(this.hero.group.quaternion);
      const hop = Math.abs(Math.sin(this.time * 3.2 + i)) * 0.045;
      this.tmp2.set(hx + this.tmp.x, hop, hz + this.tmp.z);
      this.petMeshes[i].position.lerp(this.tmp2, 1 - Math.exp(-dt * 7));
      this.petMeshes[i].position.y = hop;
      this.petMeshes[i].rotation.y = rot + Math.sin(this.time + i) * 0.1;
    }

    for (const worker of this.workers) {
      worker.cool -= dt;
      if (worker.cool <= 0) {
        worker.cool = 0.85 + (worker.phase.v % 0.5);
        triggerSwing(worker.swing);
      }
      if ((worker.rig as HeroActor).mixer) {
        if (worker.swing.t > 0) {
          worker.swing.t += dt * 2.4;
          if (worker.swing.t >= 1) worker.swing.t = 0;
        }
        stepHeroActor(worker.rig as HeroActor, dt, false, worker.swing.t > 0);
      } else stepRig(worker.rig, dt, false, worker.swing, worker.phase);
    }

    for (const tree of this.trees) {
      if (tree.roomGroup && !tree.roomGroup.visible) continue;
      for (const piece of tree.spin) piece.rotation.y += dt * (tree.kind === 'immortal' ? 0.6 : 1.1);
      const pulse = 0.45 + Math.sin(this.time * 2 + tree.x) * 0.2;
      for (const material of tree.pulse) material.emissiveIntensity = pulse;
      tree.canopy.rotation.z = Math.sin(this.time * 1.3 + tree.x) * 0.045;
      tree.canopy.rotation.x = Math.cos(this.time * 1.1 + tree.z) * 0.03;
      if (tree.flash > 0) {
        tree.flash = Math.max(0, tree.flash - dt * 4.5);
        for (const material of tree.flashMats) {
          material.emissiveIntensity = 0.15 + tree.flash * 1.4;
        }
      }
      if (tree.fell > 0) {
        tree.fell = Math.min(1, tree.fell + dt * 2.35);
        tree.group.rotation.z = tree.fell * 1.35;
        tree.group.position.y = -tree.fell * 0.55;
        const pop = 1 - tree.fell * 0.35;
        tree.group.scale.setScalar(tree.baseScale * pop);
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
        tree.wobble = Math.max(0, tree.wobble - dt * 2.8);
        const w = tree.wobble;
        const squash = 1 + Math.sin(w * 26) * 0.1 * w;
        tree.group.scale.set(tree.baseScale * squash, tree.baseScale * (1 - w * 0.16), tree.baseScale * squash);
        tree.group.rotation.z = tree.leanX * w * 0.18;
        tree.group.rotation.x = -tree.leanZ * w * 0.16;
      } else if (tree.grow > 0) {
        tree.grow = Math.max(0, tree.grow - dt);
        const s = tree.baseScale * (1 - (tree.grow / 0.4) * 0.75);
        tree.group.scale.setScalar(Math.max(0.05, s));
        tree.group.rotation.z = 0;
        tree.group.rotation.x = 0;
      } else {
        tree.group.scale.setScalar(tree.baseScale);
        tree.group.rotation.z *= 0.8;
        tree.group.rotation.x *= 0.8;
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
      chip.mesh.rotation.x += dt * chip.spin;
      chip.mesh.rotation.y += dt * chip.spin * 0.7;
      chip.mesh.rotation.z += dt * chip.spin * 0.4;
      const fade = Math.max(0.05, chip.life / chip.max);
      chip.mesh.scale.multiplyScalar(0.98);
      if (chip.mesh.position.y < 0.04) {
        chip.mesh.position.y = 0.04;
        chip.v.y *= -0.25;
        chip.v.x *= 0.7;
        chip.v.z *= 0.7;
      }
      if (chip.life <= 0 || fade < 0.06) {
        chip.life = 0;
        chip.mesh.visible = false;
      }
    }

    for (const slash of this.slashPool) {
      if (slash.life <= 0) continue;
      slash.life -= dt;
      const t = Math.max(0, slash.life / slash.max);
      const mat = slash.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = t * 0.9;
      slash.mesh.rotation.z += dt * 8;
      slash.mesh.scale.multiplyScalar(1 + dt * 1.4);
      if (slash.life <= 0) slash.mesh.visible = false;
    }

    if (this.mode === 'boss') {
      const boss = this.bosses[this.activeBoss];
      if (this.arenaRune) this.arenaRune.emissiveIntensity = 0.35 + Math.sin(this.time * 3.2) * 0.25;
      if (boss && this.bossWobble > 0) {
        this.bossWobble = Math.max(0, this.bossWobble - dt * 2.4);
        const w = this.bossWobble;
        boss.scale.set(1 + Math.sin(w * 30) * 0.07 * w, 1 - w * 0.08, 1 + Math.sin(w * 30) * 0.07 * w);
        boss.rotation.z = Math.sin(w * 22) * 0.08 * w;
      } else if (boss) {
        const breath = 1 + Math.sin(this.time * 1.8) * 0.035;
        const stomp = Math.max(0, Math.sin(this.time * 1.8)) * 0.05;
        boss.scale.set(breath, 1 / breath, breath);
        boss.position.y = stomp;
        boss.rotation.z *= 0.8;
      }
    }
  }

  private snapshot(tree: TreeActor): TreeSnapshot {
    return {
      id: tree.id,
      kind: tree.kind,
      name: this.goldenId === tree.id ? `Golden ${TREE_STATS[tree.kind].name}` : TREE_STATS[tree.kind].name,
      x: tree.x,
      z: tree.z,
      hp: Math.max(0, tree.hp),
      maxHp: tree.maxHp,
      yield: tree.yield,
      immortal: tree.immortal,
    };
  }
}
