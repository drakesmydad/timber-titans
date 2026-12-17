import type { GameState, TreeKind } from './types';

export const ROOM_COUNT = 21;
export const STAGE_COUNT = 7;
export const ROOMS_PER_STAGE = 3;
export const ROOM_HP_MULT = [1, 3.25, 10] as const;
export const ROOM_YIELD_MULT = [1, 3, 8.5] as const;
export const ROOM_SCALE = [1, 1.12, 1.24] as const;

/** North is negative Z. Rooms tile from the hub toward the horizon. */
export const ROOM_LENGTH = 28;
export const ROOM_HALF = ROOM_LENGTH / 2;
export const FIRST_ROOM_Z = -28;

export interface StageDef {
  id: number;
  name: string;
  kind: TreeKind;
  ground: number;
  accent: string;
  baseYield: number;
  baseHp: number;
  rooms: { name: string; cost: number }[];
}

export const STAGES: StageDef[] = [
  {
    id: 1,
    name: 'Pinewood Valley',
    kind: 'pine',
    ground: 0x67b84a,
    accent: '#7dce6a',
    baseYield: 4,
    baseHp: 240,
    rooms: [
      { name: 'Sapling Clearing', cost: 0 },
      { name: 'Timber Ridge', cost: 150 },
      { name: 'Elder Pines', cost: 800 },
    ],
  },
  {
    id: 2,
    name: 'Autumn Oakwoods',
    kind: 'oak',
    ground: 0xc4843a,
    accent: '#e39a45',
    baseYield: 48,
    baseHp: 3600,
    rooms: [
      { name: 'Amber Grove', cost: 3_500 },
      { name: 'Heartwood Glade', cost: 14_000 },
      { name: 'Sovereign Oaks', cost: 55_000 },
    ],
  },
  {
    id: 3,
    name: 'Golden Birch Highlands',
    kind: 'birch',
    ground: 0xc6b44a,
    accent: '#f0d15a',
    baseYield: 560,
    baseHp: 42_000,
    rooms: [
      { name: 'Gilded Trail', cost: 220_000 },
      { name: 'Sunleaf Terrace', cost: 900_000 },
      { name: 'Crown Birches', cost: 3_800_000 },
    ],
  },
  {
    id: 4,
    name: 'Redstone Canyon',
    kind: 'redwood',
    ground: 0xb5523a,
    accent: '#e15a48',
    baseYield: 6_500,
    baseHp: 500_000,
    rooms: [
      { name: 'Canyon Floor', cost: 16_000_000 },
      { name: 'Crimson Spire', cost: 70_000_000 },
      { name: 'Titan Redwoods', cost: 300_000_000 },
    ],
  },
  {
    id: 5,
    name: 'Frostbark Tundra',
    kind: 'frost',
    ground: 0xd5e7f2,
    accent: '#9fd4ea',
    baseYield: 75_000,
    baseHp: 6_000_000,
    rooms: [
      { name: 'Snowdrift Basin', cost: 1_400_000_000 },
      { name: 'Glacier Grove', cost: 6_500_000_000 },
      { name: 'Permafrost Pines', cost: 30_000_000_000 },
    ],
  },
  {
    id: 6,
    name: 'Magma Ashlands',
    kind: 'ember',
    ground: 0x3a2a32,
    accent: '#ff6a3d',
    baseYield: 900_000,
    baseHp: 70_000_000,
    rooms: [
      { name: 'Cinder Flats', cost: 150_000_000_000 },
      { name: 'Obsidian Woods', cost: 750_000_000_000 },
      { name: 'Inferno Trunks', cost: 3_800_000_000_000 },
    ],
  },
  {
    id: 7,
    name: 'Astral Sanctum',
    kind: 'astral',
    ground: 0x2a2158,
    accent: '#c4b5fd',
    baseYield: 11_000_000,
    baseHp: 800_000_000,
    rooms: [
      { name: 'Starlight Gate', cost: 20_000_000_000_000 },
      { name: 'Nebula Canopy', cost: 120_000_000_000_000 },
      { name: 'Celestial Grove', cost: 750_000_000_000_000 },
    ],
  },
];

export interface RoomDef {
  index: number;
  stage: number;
  room: number;
  name: string;
  cost: number;
  kind: TreeKind;
  yield: number;
  hp: number;
  scale: number;
  ground: number;
  accent: string;
  stageName: string;
  stagePortal: boolean;
}

export const ROOMS: RoomDef[] = STAGES.flatMap((stage) =>
  stage.rooms.map((room, roomIndex) => ({
    index: (stage.id - 1) * ROOMS_PER_STAGE + roomIndex,
    stage: stage.id,
    room: roomIndex + 1,
    name: room.name,
    cost: room.cost,
    kind: stage.kind,
    yield: stage.baseYield * ROOM_YIELD_MULT[roomIndex],
    hp: stage.baseHp * ROOM_HP_MULT[roomIndex],
    scale: ROOM_SCALE[roomIndex],
    ground: stage.ground,
    accent: stage.accent,
    stageName: stage.name,
    stagePortal: roomIndex === 0,
  })),
);

export function roomByIndex(index: number): RoomDef {
  const clamped = Math.max(0, Math.min(ROOM_COUNT - 1, Math.floor(index)));
  return ROOMS[clamped];
}

export function roomCenterZ(index: number): number {
  return FIRST_ROOM_Z - index * ROOM_LENGTH;
}

/** South lip of a room, where its archway stands. */
export function gateZ(index: number): number {
  return roomCenterZ(index) + ROOM_HALF;
}

export function roomIndexAt(z: number): number | null {
  for (let i = 0; i < ROOM_COUNT; i++) {
    const center = roomCenterZ(i);
    if (z <= center + ROOM_HALF && z >= center - ROOM_HALF) return i;
  }
  return null;
}

export function locationLabel(index: number | null): string {
  if (index == null) return 'Hub Plaza';
  const room = roomByIndex(index);
  return `S${room.stage} · R${room.room} ${room.name}`;
}

export function workerRoomYield(state: GameState): number {
  return roomByIndex(state.unlockedRoomIndex).yield;
}

/** Spend wood to open the next room only. Returns false if it is not next or unaffordable. */
export function tryUnlockNext(state: GameState): boolean {
  const next = state.unlockedRoomIndex + 1;
  if (next >= ROOM_COUNT) return false;
  const cost = ROOMS[next].cost;
  if (state.wood < cost) return false;
  state.wood -= cost;
  state.unlockedRoomIndex = next;
  return true;
}
