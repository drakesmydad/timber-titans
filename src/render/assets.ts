import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface ModelLibrary {
  models: Map<string, LoadedModel>;
  ready: boolean;
}

const FILES: Record<string, string> = {
  pine: 'models/quaternius/pine.glb',
  pineTall: 'models/quaternius/pine-tall.glb',
  oak: 'models/quaternius/oak.glb',
  oakB: 'models/quaternius/oak-b.glb',
  birch: 'models/quaternius/birch.glb',
  birchB: 'models/quaternius/birch-b.glb',
  redwood: 'models/quaternius/redwood.glb',
  frost: 'models/quaternius/frost.glb',
  ember: 'models/quaternius/ember.glb',
  astral: 'models/quaternius/astral.glb',
  immortal: 'models/quaternius/immortal.glb',
  rock: 'models/quaternius/rock.glb',
  rockB: 'models/quaternius/rock-b.glb',
  stump: 'models/quaternius/stump.glb',
  log: 'models/quaternius/log.glb',
  bush: 'models/quaternius/bush.glb',
  flowers: 'models/quaternius/flowers.glb',
  grass: 'models/quaternius/grass.glb',
  axe: 'models/quaternius/axe.glb',
  torch: 'models/quaternius/torch.glb',
  hero: 'models/quaternius/hero.glb',
  fence: 'models/kenney/nature/fence.glb',
  lantern: 'models/kenney/fantasy-town/lantern.glb',
  arch: 'models/kenney/fantasy-town/arch.glb',
  woodArch: 'models/kenney/fantasy-town/wood-arch.glb',
  fox: 'models/kenney/cube-pets/fox.glb',
  orc: 'models/kenney/mini-dungeon/orc.glb',
  skeleton: 'models/kenney/graveyard/skeleton.glb',
  ghost: 'models/kenney/graveyard/ghost.glb',
  slime: 'models/monsters/slime.glb',
  dragon: 'models/monsters/dragon.glb',
  mushroom: 'models/monsters/mushroom.glb',
  yeti: 'models/monsters/yeti.glb',
  golem: 'models/monsters/golem.glb',
  owl: 'models/monsters/owl.glb',
};

function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base}${path}`;
}

export async function loadModels(): Promise<ModelLibrary> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const models = new Map<string, LoadedModel>();
  await Promise.all(
    Object.entries(FILES).map(async ([key, path]) => {
      try {
        const gltf = await loader.loadAsync(assetUrl(path));
        models.set(key, { scene: gltf.scene, animations: gltf.animations });
      } catch {
        // Procedural fallback covers any model that fails to load.
      }
    }),
  );
  return { models, ready: models.size > 0 };
}

export function cloneModel(library: ModelLibrary, key: string): THREE.Group | null {
  const loaded = library.models.get(key);
  if (!loaded) return null;
  const cloned = SkeletonUtils.clone(loaded.scene) as THREE.Group;
    cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Skinned pets (owl, golem) animate outside their bind-pose bounds and get culled on device.
    mesh.frustumCulled = false;
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map((mat) => mat.clone());
    else if (mesh.material) mesh.material = mesh.material.clone();
  });
  return cloned;
}

export function modelAnimations(library: ModelLibrary, key: string): THREE.AnimationClip[] {
  return library.models.get(key)?.animations ?? [];
}

export function fitModel(root: THREE.Object3D, targetHeight: number): void {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const height = Math.max(0.001, size.y);
  const scale = targetHeight / height;
  root.scale.multiplyScalar(scale);
  const grounded = new THREE.Box3().setFromObject(root);
  root.position.y -= grounded.min.y;
}

export function tintModel(
  root: THREE.Object3D,
  tint: { leaf?: number; bark?: number; emissive?: number; ei?: number },
): THREE.MeshStandardMaterial[] {
  const flashed: THREE.MeshStandardMaterial[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) {
      const mat = raw as THREE.MeshStandardMaterial;
      if (!mat || !mat.color) continue;
      const name = `${mat.name} ${mesh.name}`.toLowerCase();
      const leafy = /leaf|green|canopy|bush|grass|flower|leaves/.test(name);
      if (leafy && tint.leaf != null) mat.color.setHex(tint.leaf);
      else if (!leafy && tint.bark != null) mat.color.lerp(new THREE.Color(tint.bark), 0.55);
      if (tint.emissive != null) {
        mat.emissive = mat.emissive ?? new THREE.Color();
        mat.emissive.setHex(tint.emissive);
        mat.emissiveIntensity = tint.ei ?? 0.35;
      }
      mat.needsUpdate = true;
      flashed.push(mat);
    }
  });
  return flashed;
}
