import { create } from 'zustand';
import {
  Building,
  BuildingTypeId,
  DeliveryJob,
  FloatingPopup,
  FurnitureType,
  GameMode,
  GameNotification,
  GameStateData,
  GoodType,
  GraphicsQuality,
  Sim,
  SimActivity,
  WeatherType,
} from '../types/game';
import {
  BUILDING_CATALOG,
  CELL_SIZE,
  FURNITURE_CATALOG,
  GOOD_META,
  GRID_MAX_X,
  GRID_MAX_Z,
  GRID_MIN_X,
  GRID_MIN_Z,
  getBuildingEntranceWorld,
  getBuildingWorldCenter,
  isBuiltInRoadCell,
  isRiverOrQuayCell,
} from '../data/catalog';
import { createInitialGameState } from '../data/initialWorld';
import { soundManager } from '../engine/audio';

const STORAGE_PREFIX = 'bilbosimlife_save_v1_';
const AUTOSAVE_KEY = `${STORAGE_PREFIX}autosave`;

let uidCounter = 1;
const makeId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${uidCounter++}`;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function computeMood(needs: Sim['needs']): number {
  const avg =
    needs.energy * 0.2 +
    needs.hunger * 0.22 +
    needs.hygiene * 0.14 +
    needs.fun * 0.16 +
    needs.social * 0.14 +
    needs.comfort * 0.14;
  return Math.round(clamp(avg, 0, 100));
}

function getBuildingOccupiedCells(
  gx: number,
  gz: number,
  widthCells: number,
  depthCells: number,
): Array<{ gx: number; gz: number }> {
  const cells: Array<{ gx: number; gz: number }> = [];
  for (let dx = 0; dx < widthCells; dx++) {
    for (let dz = 0; dz < depthCells; dz++) {
      cells.push({ gx: gx + dx, gz: gz + dz });
    }
  }
  return cells;
}

/**
 * Computes road-friendly waypoints between two world points, routing cleanly
 * across either Puente Zubi-Artxanda (x=0) or Puente Industrial Este (x=28)
 * whenever crossing La Ría (z between 2 and 14).
 */
export function buildBridgeAwareWaypoints(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): Array<{ x: number; z: number }> {
  const riverNorthZ = -4; // Avenida de la Ría
  const riverSouthZ = 20; // Polígono Sur
  const fromNorth = fromZ < 8;
  const toNorth = toZ < 8;

  if (fromNorth === toNorth) {
    return [
      { x: fromX, z: fromZ },
      { x: toX, z: toZ },
    ];
  }

  // Pick nearest bridge (x=0 or x=28)
  const midX = (fromX + toX) / 2;
  const bridgeX = Math.abs(midX - 0) <= Math.abs(midX - 28) ? 0 : 28;

  if (fromNorth && !toNorth) {
    return [
      { x: fromX, z: fromZ },
      { x: fromX, z: riverNorthZ },
      { x: bridgeX, z: riverNorthZ },
      { x: bridgeX, z: riverSouthZ },
      { x: toX, z: riverSouthZ },
      { x: toX, z: toZ },
    ];
  } else {
    return [
      { x: fromX, z: fromZ },
      { x: fromX, z: riverSouthZ },
      { x: bridgeX, z: riverSouthZ },
      { x: bridgeX, z: riverNorthZ },
      { x: toX, z: riverNorthZ },
      { x: toX, z: toZ },
    ];
  }
}

export interface PowerSummary {
  generated: number;
  consumed: number;
  net: number;
  efficiency: number;
}

export function computePowerSummary(buildings: Building[]): PowerSummary {
  let generated = 0;
  let consumed = 0;
  for (const b of buildings) {
    if (!b.isOpen) continue;
    const def = BUILDING_CATALOG[b.typeId];
    if (def.powerDelta > 0) {
      generated += def.powerDelta * (1 + (b.level - 1) * 0.35);
    } else if (def.powerDelta < 0) {
      consumed += Math.abs(def.powerDelta) * (1 + (b.level - 1) * 0.2);
    }
  }
  const efficiency =
    consumed <= 0 ? 1 : generated >= consumed ? 1 : Math.max(0.55, generated / consumed);
  return {
    generated: Math.round(generated),
    consumed: Math.round(consumed),
    net: Math.round(generated - consumed),
    efficiency,
  };
}

export interface CameraRequest {
  id: number;
  x: number;
  y: number;
  z: number;
  distance?: number;
  polar?: number;
  azimuth?: number;
  followSimId?: string | null;
}

interface SimPathState {
  waypoints: Array<{ x: number; z: number }>;
  onArrive?: {
    buildingId?: string;
    activity: SimActivity;
    label: string;
    duration: number;
    targetSimId?: string;
  };
}

// Keep ephemeral walk queues outside persisted JSON state
const simWalkQueues = new Map<string, SimPathState>();

const SPANISH_FIRST_NAMES = [
  'Maite',
  'Gorka',
  'Ainhoa',
  'Unai',
  'Leire',
  'Ander',
  'Amaia',
  'Asier',
  'Irati',
  'Oier',
  'Clara',
  'Mateo',
];
const SPANISH_LAST_NAMES = [
  'Bilbao',
  'Arrieta',
  'Goikoetxea',
  'Larrinaga',
  'Urrutia',
  'Ibarra',
  'Alonso',
  'Salazar',
];
const SHIRT_PALETTE = [
  '#2563eb',
  '#e11d48',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#4f46e5',
];
const HAIR_PALETTE = ['#1f1a17', '#3b2314', '#6b4423', '#92623a', '#4a3728'];
const SKIN_PALETTE = ['#f1ccb0', '#e8be9e', '#dfb18d', '#d4a17e', '#c68d65'];

export interface GameStore extends GameStateData {
  // UI & Runtime state (not persisted directly)
  mode: GameMode;
  simSpeed: 0 | 1 | 2 | 4;
  selectedSimId: string | null;
  selectedBuildingId: string | null;
  interiorBuildingId: string | null;
  buildToolType: BuildingTypeId | null;
  buildRotation: 0 | 1 | 2 | 3;
  furnitureToolType: FurnitureType | null;
  followSelectedSim: boolean;
  graphicsQuality: GraphicsQuality;
  soundEnabled: boolean;
  showEconomyModal: boolean;
  showSaveModal: boolean;
  showWelcome: boolean;
  notifications: GameNotification[];
  popups: FloatingPopup[];
  cameraRequest: CameraRequest | null;
  worldRevision: number; // increments when buildings/furniture change so 3D engine syncs meshes

  // Internal tick accumulators
  _dispatchCooldown: number;
  _ambientShopCooldown: number;

  // Actions
  setMode: (mode: GameMode) => void;
  setSimSpeed: (speed: 0 | 1 | 2 | 4) => void;
  selectSim: (simId: string | null, focusCamera?: boolean) => void;
  selectBuilding: (buildingId: string | null, focusCamera?: boolean) => void;
  enterInterior: (buildingId: string) => void;
  exitInterior: () => void;
  setBuildTool: (typeId: BuildingTypeId | null) => void;
  rotateBuildTool: () => void;
  setFurnitureTool: (type: FurnitureType | null) => void;
  setFollowSelectedSim: (follow: boolean) => void;
  setGraphicsQuality: (q: GraphicsQuality) => void;
  toggleSound: () => void;
  setWeather: (w: WeatherType) => void;
  setTimeOfDay: (hour: number) => void;
  setTaxRate: (rate: number) => void;
  setShowEconomyModal: (open: boolean) => void;
  setShowSaveModal: (open: boolean) => void;
  dismissWelcome: () => void;
  requestCameraFocus: (x: number, z: number, distance?: number, polar?: number) => void;

  // Gameplay actions
  canPlaceBuilding: (
    typeId: BuildingTypeId,
    gx: number,
    gz: number,
  ) => { ok: boolean; reason?: string };
  placeBuilding: (typeId: BuildingTypeId, gx: number, gz: number, rotation?: 0 | 1 | 2 | 3) => boolean;
  upgradeBuilding: (buildingId: string) => boolean;
  demolishBuilding: (buildingId: string) => void;
  setShopPriceMultiplier: (buildingId: string, mult: number) => void;
  adjustNpcWorkers: (buildingId: string, delta: number) => void;
  toggleBuildingOpen: (buildingId: string) => void;
  buyFurniture: (buildingId: string, type: FurnitureType, localX?: number, localZ?: number) => boolean;
  removeFurniture: (buildingId: string, furnitureId: string) => void;
  spawnNewSim: (homeBuildingId: string) => boolean;

  // Sim life commands
  commandSimMove: (simId: string, worldX: number, worldZ: number) => void;
  commandSimAtBuilding: (
    simId: string,
    buildingId: string,
    preferredAction?: 'sleep' | 'eat' | 'shower' | 'relax' | 'work' | 'shop' | 'socialize',
  ) => void;
  commandSimSocialize: (simId: string, targetSimId: string) => void;
  assignSimHome: (simId: string, buildingId: string) => void;
  assignSimJob: (simId: string, buildingId: string) => void;
  toggleSimAutonomous: (simId: string) => void;
  toggleSimPlayable: (simId: string) => void;

  // Simulation Loop
  tickSimulation: (realDtSeconds: number) => void;

  // Persistence
  saveToSlot: (slotName?: string) => boolean;
  loadFromSlot: (slotName?: string) => boolean;
  listSaveSlots: () => Array<{ key: string; name: string; day: number; treasury: number; savedAt: string }>;
  deleteSaveSlot: (slotName: string) => void;
  exportSaveJson: () => string;
  importSaveJson: (json: string) => { ok: boolean; error?: string };
  resetWorld: () => void;
  pushNotification: (title: string, message: string, tone?: GameNotification['tone']) => void;
  dismissNotification: (id: string) => void;
}

function loadInitialOrAutosave(): GameStateData {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GameStateData;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.buildings) && Array.isArray(parsed.sims)) {
        return parsed;
      }
    }
  } catch {
    // fallback to clean initial world
  }
  return createInitialGameState();
}

function extractSerializableState(s: GameStore): GameStateData {
  return {
    version: s.version,
    townName: s.townName,
    day: s.day,
    timeOfDay: s.timeOfDay,
    treasury: s.treasury,
    taxRate: s.taxRate,
    weather: s.weather,
    buildings: s.buildings,
    sims: s.sims,
    deliveries: s.deliveries,
    townStorage: s.townStorage,
    economyHistory: s.economyHistory,
    dailyStats: s.dailyStats,
  };
}

let cameraReqCounter = 1;
const initialData = loadInitialOrAutosave();

export const useGameStore = create<GameStore>((set, get) => ({
  ...initialData,

  mode: 'life',
  simSpeed: 1,
  selectedSimId: initialData.sims[0]?.id ?? null,
  selectedBuildingId: null,
  interiorBuildingId: null,
  buildToolType: null,
  buildRotation: 0,
  furnitureToolType: null,
  followSelectedSim: false,
  graphicsQuality: 'high',
  soundEnabled: true,
  showEconomyModal: false,
  showSaveModal: false,
  showWelcome: true,
  notifications: [
    {
      id: 'welcome_notif',
      timestamp: Date.now(),
      title: 'Bienvenido a BilboSimLife 3D',
      message: 'Controla a tus Sims o cambia a Modo Poblado para gestionar tiendas, casas e industria.',
      tone: 'info',
    },
  ],
  popups: [],
  cameraRequest: null,
  worldRevision: 1,
  _dispatchCooldown: 2,
  _ambientShopCooldown: 3,

  pushNotification: (title, message, tone = 'info') => {
    const notif: GameNotification = {
      id: makeId('n'),
      timestamp: Date.now(),
      title,
      message,
      tone,
    };
    set((state) => ({
      notifications: [notif, ...state.notifications].slice(0, 6),
    }));
  },

  dismissNotification: (id) =>
    set((state) => ({
      notifications: state.notifications.filter((n) => n.id !== id),
    })),

  setMode: (mode) => {
    soundManager.playClick();
    set((state) => {
      const patch: Partial<GameStore> = {
        mode,
        buildToolType: mode === 'build' ? state.buildToolType ?? 'basque_townhouse' : null,
        furnitureToolType: mode === 'interior' ? state.furnitureToolType : null,
      };
      if (mode !== 'interior') {
        patch.interiorBuildingId = null;
      }
      if (mode === 'town' || mode === 'build') {
        patch.followSelectedSim = false;
      }
      return patch;
    });
  },

  setSimSpeed: (simSpeed) => {
    soundManager.playClick();
    set({ simSpeed });
  },

  selectSim: (simId, focusCamera = false) => {
    soundManager.playClick();
    const sim = get().sims.find((s) => s.id === simId);
    set((state) => ({
      selectedSimId: simId,
      selectedBuildingId: simId ? null : state.selectedBuildingId,
      cameraRequest:
        focusCamera && sim
          ? {
              id: ++cameraReqCounter,
              x: sim.x,
              y: 1,
              z: sim.z,
              distance: 22,
              polar: 0.92,
              followSimId: state.followSelectedSim ? sim.id : null,
            }
          : state.cameraRequest,
    }));
  },

  selectBuilding: (buildingId, focusCamera = false) => {
    soundManager.playClick();
    const b = get().buildings.find((item) => item.id === buildingId);
    let camReq = get().cameraRequest;
    if (focusCamera && b) {
      const def = BUILDING_CATALOG[b.typeId];
      const c = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells);
      camReq = {
        id: ++cameraReqCounter,
        x: c.x,
        y: 1.5,
        z: c.z,
        distance: 26,
        polar: 0.88,
      };
    }
    set({
      selectedBuildingId: buildingId,
      followSelectedSim: false,
      cameraRequest: camReq,
    });
  },

  enterInterior: (buildingId) => {
    const b = get().buildings.find((item) => item.id === buildingId);
    if (!b) return;
    const def = BUILDING_CATALOG[b.typeId];
    if (!def.hasInterior) return;
    soundManager.playClick();
    const c = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells);
    set({
      mode: 'interior',
      interiorBuildingId: buildingId,
      selectedBuildingId: buildingId,
      buildToolType: null,
      followSelectedSim: false,
      cameraRequest: {
        id: ++cameraReqCounter,
        x: c.x,
        y: 1.2,
        z: c.z,
        distance: 14.5,
        polar: 0.72,
        azimuth: 0.55,
      },
    });
  },

  exitInterior: () => {
    soundManager.playClick();
    set({
      mode: 'life',
      interiorBuildingId: null,
      furnitureToolType: null,
    });
  },

  setBuildTool: (typeId) => {
    soundManager.playClick();
    set({
      buildToolType: typeId,
      mode: typeId ? 'build' : 'town',
      interiorBuildingId: null,
      followSelectedSim: false,
    });
  },

  rotateBuildTool: () => {
    soundManager.playClick();
    set((s) => ({ buildRotation: ((s.buildRotation + 1) % 4) as 0 | 1 | 2 | 3 }));
  },

  setFurnitureTool: (furnitureToolType) => {
    soundManager.playClick();
    set({ furnitureToolType });
  },

  setFollowSelectedSim: (followSelectedSim) => {
    soundManager.playClick();
    const sim = get().sims.find((s) => s.id === get().selectedSimId);
    set((state) => ({
      followSelectedSim,
      cameraRequest:
        followSelectedSim && sim
          ? {
              id: ++cameraReqCounter,
              x: sim.x,
              y: 1,
              z: sim.z,
              distance: 18,
              polar: 0.95,
              followSimId: sim.id,
            }
          : state.cameraRequest,
    }));
  },

  setGraphicsQuality: (graphicsQuality) => {
    soundManager.playClick();
    set({ graphicsQuality });
  },

  toggleSound: () => {
    const next = !get().soundEnabled;
    soundManager.enabled = next;
    if (next) soundManager.playClick();
    set({ soundEnabled: next });
  },

  setWeather: (weather) => {
    soundManager.playClick();
    set({ weather });
  },

  setTimeOfDay: (hour) => {
    set({ timeOfDay: ((hour % 24) + 24) % 24 });
  },

  setTaxRate: (taxRate) => {
    set({ taxRate: clamp(taxRate, 0.05, 0.25) });
  },

  setShowEconomyModal: (showEconomyModal) => {
    soundManager.playClick();
    set({ showEconomyModal });
  },

  setShowSaveModal: (showSaveModal) => {
    soundManager.playClick();
    set({ showSaveModal });
  },

  dismissWelcome: () => set({ showWelcome: false }),

  requestCameraFocus: (x, z, distance = 28, polar = 0.85) => {
    set({
      followSelectedSim: false,
      cameraRequest: { id: ++cameraReqCounter, x, y: 1, z, distance, polar },
    });
  },

  canPlaceBuilding: (typeId, gx, gz) => {
    const state = get();
    const def = BUILDING_CATALOG[typeId];
    if (!def) return { ok: false, reason: 'Edificio desconocido' };
    if (state.treasury < def.cost) {
      return { ok: false, reason: `Fondos insuficientes (€${def.cost})` };
    }

    const cells = getBuildingOccupiedCells(gx, gz, def.widthCells, def.depthCells);
    for (const c of cells) {
      if (c.gx < GRID_MIN_X || c.gx > GRID_MAX_X || c.gz < GRID_MIN_Z || c.gz > GRID_MAX_Z) {
        return { ok: false, reason: 'Fuera de los límites del municipio' };
      }
      if (isRiverOrQuayCell(c.gx, c.gz)) {
        return { ok: false, reason: 'No se puede construir sobre La Ría o los muelles' };
      }
      if (isBuiltInRoadCell(c.gx, c.gz)) {
        return { ok: false, reason: 'Parcela ocupada por una avenida principal' };
      }
    }

    // Check overlap with existing buildings
    for (const b of state.buildings) {
      const bDef = BUILDING_CATALOG[b.typeId];
      const bCells = getBuildingOccupiedCells(b.gx, b.gz, bDef.widthCells, bDef.depthCells);
      for (const c of cells) {
        if (bCells.some((bc) => bc.gx === c.gx && bc.gz === c.gz)) {
          return { ok: false, reason: `Solapa con ${b.name}` };
        }
      }
    }

    return { ok: true };
  },

  placeBuilding: (typeId, gx, gz, rotationOverride) => {
    const state = get();
    const check = state.canPlaceBuilding(typeId, gx, gz);
    if (!check.ok) {
      soundManager.playError();
      state.pushNotification('No se puede construir aquí', check.reason ?? 'Terreno ocupado', 'warning');
      return false;
    }

    const def = BUILDING_CATALOG[typeId];
    const rotation = rotationOverride ?? state.buildRotation;
    const countSame = state.buildings.filter((b) => b.typeId === typeId).length + 1;
    const newId = makeId('b');

    const starterFurn = def.hasInterior
      ? [
          { id: makeId('f'), type: 'bed' as FurnitureType, localX: -2.0, localZ: -1.8, rotation: 0 },
          { id: makeId('f'), type: 'kitchen' as FurnitureType, localX: 1.9, localZ: -1.9, rotation: 0 },
          { id: makeId('f'), type: 'shower' as FurnitureType, localX: -2.1, localZ: 1.6, rotation: Math.PI / 2 },
          { id: makeId('f'), type: 'sofa' as FurnitureType, localX: 1.4, localZ: 1.4, rotation: Math.PI },
        ]
      : [];

    const initialStock: Record<GoodType, number> = { food: 0, goods: 0, tech: 0, energy: 0 };
    if (def.sells) {
      for (const g of def.sells) initialStock[g] = 10;
    }

    const building: Building = {
      id: newId,
      typeId,
      name: `${def.name} #${countSame}`,
      gx,
      gz,
      rotation,
      level: 1,
      stock: initialStock,
      priceMultiplier: 1.0,
      hiredNpcWorkers: def.workerSlots > 0 ? 1 : 0,
      revenueToday: 0,
      revenueTotal: 0,
      salesToday: 0,
      condition: 100,
      furniture: starterFurn,
      isOpen: true,
    };

    const center = getBuildingWorldCenter(gx, gz, def.widthCells, def.depthCells);
    soundManager.playBuild();

    set((s) => ({
      treasury: s.treasury - def.cost,
      buildings: [...s.buildings, building],
      selectedBuildingId: typeId === 'road_tile' ? s.selectedBuildingId : newId,
      worldRevision: s.worldRevision + 1,
      popups: [
        ...s.popups.slice(-14),
        {
          id: makeId('pop'),
          x: center.x,
          y: 4.5,
          z: center.z,
          text: `-€${def.cost}`,
          color: '#fbbf24',
          createdAt: Date.now(),
        },
      ],
    }));

    get().pushNotification(
      `Construido: ${building.name}`,
      def.category === 'residential'
        ? '¡Ya puedes alojar nuevos Sims o entrar a decorar el interior!'
        : def.category === 'shop'
          ? 'Conectada a la red de reparto industrial de BilboSim.'
          : def.category === 'industry'
            ? 'Producción industrial lista y en marcha.'
            : 'Mejora urbana completada.',
      'success',
    );
    return true;
  },

  upgradeBuilding: (buildingId) => {
    const state = get();
    const b = state.buildings.find((item) => item.id === buildingId);
    if (!b || b.level >= 3) return false;
    const def = BUILDING_CATALOG[b.typeId];
    const upgradeCost = Math.round(def.cost * (0.65 * b.level));
    if (state.treasury < upgradeCost) {
      soundManager.playError();
      state.pushNotification('Fondos insuficientes', `Necesitas €${upgradeCost} para mejorar.`, 'warning');
      return false;
    }
    soundManager.playBuild();
    set((s) => ({
      treasury: s.treasury - upgradeCost,
      buildings: s.buildings.map((item) =>
        item.id === buildingId ? { ...item, level: item.level + 1, condition: 100 } : item,
      ),
      worldRevision: s.worldRevision + 1,
    }));
    get().pushNotification(
      `${b.name} mejorado a Nivel ${b.level + 1}`,
      'Mayor capacidad, eficiencia y valor añadido.',
      'success',
    );
    return true;
  },

  demolishBuilding: (buildingId) => {
    const state = get();
    const b = state.buildings.find((item) => item.id === buildingId);
    if (!b) return;
    const def = BUILDING_CATALOG[b.typeId];
    const refund = Math.round(def.cost * 0.5);
    soundManager.playBuild();

    set((s) => ({
      treasury: s.treasury + refund,
      buildings: s.buildings.filter((item) => item.id !== buildingId),
      selectedBuildingId: s.selectedBuildingId === buildingId ? null : s.selectedBuildingId,
      interiorBuildingId: s.interiorBuildingId === buildingId ? null : s.interiorBuildingId,
      mode: s.interiorBuildingId === buildingId ? 'town' : s.mode,
      sims: s.sims.map((sim) => ({
        ...sim,
        homeBuildingId: sim.homeBuildingId === buildingId ? null : sim.homeBuildingId,
        workBuildingId: sim.workBuildingId === buildingId ? null : sim.workBuildingId,
        currentBuildingId: sim.currentBuildingId === buildingId ? null : sim.currentBuildingId,
      })),
      worldRevision: s.worldRevision + 1,
    }));
    get().pushNotification('Demolición completada', `${b.name} demolido (+€${refund}).`, 'info');
  },

  setShopPriceMultiplier: (buildingId, mult) => {
    set((s) => ({
      buildings: s.buildings.map((b) =>
        b.id === buildingId ? { ...b, priceMultiplier: clamp(mult, 0.7, 1.5) } : b,
      ),
    }));
  },

  adjustNpcWorkers: (buildingId, delta) => {
    soundManager.playClick();
    set((s) => ({
      buildings: s.buildings.map((b) => {
        if (b.id !== buildingId) return b;
        const def = BUILDING_CATALOG[b.typeId];
        const assignedSims = s.sims.filter((sim) => sim.workBuildingId === buildingId).length;
        const maxNpc = Math.max(0, def.workerSlots + (b.level - 1) - assignedSims);
        return { ...b, hiredNpcWorkers: clamp(b.hiredNpcWorkers + delta, 0, maxNpc) };
      }),
    }));
  },

  toggleBuildingOpen: (buildingId) => {
    soundManager.playClick();
    set((s) => ({
      buildings: s.buildings.map((b) => (b.id === buildingId ? { ...b, isOpen: !b.isOpen } : b)),
    }));
  },

  buyFurniture: (buildingId, type, localX, localZ) => {
    const state = get();
    const b = state.buildings.find((item) => item.id === buildingId);
    const cat = FURNITURE_CATALOG[type];
    if (!b || !cat) return false;

    // Pay from selected Sim wallet if they live here & can afford it, otherwise municipal treasury
    const activeSim = state.sims.find((s) => s.id === state.selectedSimId);
    const payFromSim = activeSim && activeSim.homeBuildingId === buildingId && activeSim.wallet >= cat.cost;

    if (!payFromSim && state.treasury < cat.cost) {
      soundManager.playError();
      state.pushNotification('Sin fondos', `Este mueble cuesta €${cat.cost}.`, 'warning');
      return false;
    }

    // Find a tidy open spot inside the room if coordinates aren't specified
    const candidateSlots = [
      { x: -2.2, z: -2.0 },
      { x: 2.1, z: -2.0 },
      { x: -2.2, z: 1.7 },
      { x: 1.9, z: 1.7 },
      { x: 0, z: -2.0 },
      { x: 0, z: 1.7 },
      { x: -0.9, z: 0 },
      { x: 1.0, z: 0 },
      { x: -2.4, z: 0 },
      { x: 2.4, z: 0 },
    ];
    let fx = localX;
    let fz = localZ;
    if (fx === undefined || fz === undefined) {
      const free = candidateSlots.find(
        (slot) =>
          !b.furniture.some((f) => Math.hypot(f.localX - slot.x, f.localZ - slot.z) < 1.15),
      );
      if (free) {
        fx = free.x;
        fz = free.z;
      } else {
        fx = clamp((Math.random() - 0.5) * 4.6, -2.5, 2.5);
        fz = clamp((Math.random() - 0.5) * 4.2, -2.2, 2.2);
      }
    }

    const newItem = {
      id: makeId('f'),
      type,
      localX: clamp(fx, -2.8, 2.8),
      localZ: clamp(fz, -2.4, 2.4),
      rotation: 0,
    };

    soundManager.playBuild();
    set((s) => ({
      treasury: payFromSim ? s.treasury : s.treasury - cat.cost,
      sims: payFromSim
        ? s.sims.map((sim) =>
            sim.id === activeSim.id ? { ...sim, wallet: sim.wallet - cat.cost } : sim,
          )
        : s.sims,
      buildings: s.buildings.map((item) =>
        item.id === buildingId ? { ...item, furniture: [...item.furniture, newItem] } : item,
      ),
      worldRevision: s.worldRevision + 1,
    }));

    get().pushNotification(
      `Mueble añadido: ${cat.name}`,
      `+${cat.comfortBonus} confort en ${b.name}.`,
      'success',
    );
    return true;
  },

  removeFurniture: (buildingId, furnitureId) => {
    const b = get().buildings.find((item) => item.id === buildingId);
    const f = b?.furniture.find((item) => item.id === furnitureId);
    if (!b || !f) return;
    const refund = Math.round(FURNITURE_CATALOG[f.type].cost * 0.5);
    soundManager.playClick();
    set((s) => ({
      treasury: s.treasury + refund,
      buildings: s.buildings.map((item) =>
        item.id === buildingId
          ? { ...item, furniture: item.furniture.filter((x) => x.id !== furnitureId) }
          : item,
      ),
      worldRevision: s.worldRevision + 1,
    }));
  },

  spawnNewSim: (homeBuildingId) => {
    const state = get();
    const home = state.buildings.find((b) => b.id === homeBuildingId);
    if (!home) return false;
    const def = BUILDING_CATALOG[home.typeId];
    const cap = def.residentCapacity + (home.level - 1);
    const currentResidents = state.sims.filter((s) => s.homeBuildingId === homeBuildingId).length;
    if (currentResidents >= cap) {
      soundManager.playError();
      state.pushNotification('Vivienda completa', 'Mejora el edificio o construye más viviendas.', 'warning');
      return false;
    }

    const first = SPANISH_FIRST_NAMES[Math.floor(Math.random() * SPANISH_FIRST_NAMES.length)];
    const last = SPANISH_LAST_NAMES[Math.floor(Math.random() * SPANISH_LAST_NAMES.length)];
    const ent = getBuildingEntranceWorld(home.gx, home.gz, def.widthCells, def.depthCells, home.rotation);

    // Find a workplace with open slots
    const openWork = state.buildings.find((b) => {
      const bDef = BUILDING_CATALOG[b.typeId];
      if (bDef.workerSlots <= 0) return false;
      const assigned = state.sims.filter((s) => s.workBuildingId === b.id).length;
      return assigned < bDef.workerSlots + (b.level - 1);
    });

    const styles: Sim['appearance']['hairStyle'][] = ['short', 'bob', 'bun', 'wavy'];
    const newSim: Sim = {
      id: makeId('sim'),
      name: `${first} ${last}`,
      roleTitle: openWork ? `Empleado en ${openWork.name}` : 'Nuevo Vecino',
      age: 22 + Math.floor(Math.random() * 20),
      isPlayable: true,
      wallet: 950,
      homeBuildingId,
      workBuildingId: openWork?.id ?? null,
      salaryPerShift: 130,
      x: ent.x + (Math.random() - 0.5) * 1.5,
      z: ent.z + (Math.random() - 0.5) * 1.5,
      targetX: ent.x,
      targetZ: ent.z,
      facing: 0,
      currentBuildingId: null,
      activity: 'idle',
      activityLabel: 'Recién mudado a BilboSim',
      activityTimer: 0,
      needs: { energy: 90, hunger: 85, hygiene: 90, fun: 80, social: 75, comfort: 85 },
      skills: {
        culinary: 1 + Math.floor(Math.random() * 4),
        commerce: 1 + Math.floor(Math.random() * 4),
        engineering: 1 + Math.floor(Math.random() * 4),
        charisma: 2 + Math.floor(Math.random() * 4),
      },
      appearance: {
        skinColor: SKIN_PALETTE[Math.floor(Math.random() * SKIN_PALETTE.length)],
        hairColor: HAIR_PALETTE[Math.floor(Math.random() * HAIR_PALETTE.length)],
        shirtColor: SHIRT_PALETTE[Math.floor(Math.random() * SHIRT_PALETTE.length)],
        pantsColor: '#1e293b',
        accentColor: '#38bdf8',
        heightScale: 0.96 + Math.random() * 0.1,
        hairStyle: styles[Math.floor(Math.random() * styles.length)],
      },
      relationships: {},
      thought: '¡Me encanta este barrio junto a la Ría!',
      mood: 84,
      autonomous: true,
    };

    soundManager.playBuild();
    set((s) => ({
      sims: [...s.sims, newSim],
      selectedSimId: newSim.id,
      worldRevision: s.worldRevision + 1,
    }));
    get().pushNotification('¡Nuevo Sim en el poblado!', `${newSim.name} se ha mudado a ${home.name}.`, 'success');
    return true;
  },

  commandSimMove: (simId, worldX, worldZ) => {
    const sim = get().sims.find((s) => s.id === simId);
    if (!sim) return;
    // Prevent walking directly into river water (z in 2.5..13.5 unless near bridge x=0 or x=28)
    let safeZ = worldZ;
    if (safeZ > 2.2 && safeZ < 13.8 && Math.abs(worldX) > 2.4 && Math.abs(worldX - 28) > 2.4) {
      safeZ = safeZ < 8 ? 1.5 : 14.5;
    }
    const waypoints = buildBridgeAwareWaypoints(sim.x, sim.z, worldX, safeZ);
    waypoints.shift(); // remove current point
    simWalkQueues.set(simId, {
      waypoints,
      onArrive: { activity: 'idle', label: 'Paseando por la ciudad', duration: 0 },
    });
    soundManager.playClick();
    set((s) => ({
      sims: s.sims.map((item) =>
        item.id === simId
          ? {
              ...item,
              currentBuildingId: null,
              activity: 'walking',
              activityLabel: 'Caminando hacia el destino',
              targetX: waypoints[0]?.x ?? worldX,
              targetZ: waypoints[0]?.z ?? safeZ,
            }
          : item,
      ),
    }));
  },

  commandSimAtBuilding: (simId, buildingId, preferredAction) => {
    const state = get();
    const sim = state.sims.find((s) => s.id === simId);
    const b = state.buildings.find((item) => item.id === buildingId);
    if (!sim || !b) return;
    const def = BUILDING_CATALOG[b.typeId];
    const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);

    let activity: SimActivity = 'relaxing';
    let label = `Visitando ${b.name}`;
    let duration = 1.4; // game hours

    if (preferredAction === 'sleep') {
      activity = 'sleeping';
      label = `Durmiendo en ${b.name}`;
      duration = 4.5;
    } else if (preferredAction === 'eat') {
      activity = 'eating';
      label = `Comiendo en ${b.name}`;
      duration = 0.8;
    } else if (preferredAction === 'shower') {
      activity = 'showering';
      label = `Duchándose en ${b.name}`;
      duration = 0.6;
    } else if (preferredAction === 'relax') {
      activity = 'relaxing';
      label = `Relajándose en ${b.name}`;
      duration = 1.5;
    } else if (preferredAction === 'work') {
      activity = 'working';
      label = `Trabajando en ${b.name}`;
      duration = 4.0;
    } else if (preferredAction === 'shop') {
      activity = 'shopping';
      label = `Comprando en ${b.name}`;
      duration = 0.7;
    } else if (preferredAction === 'socialize') {
      activity = 'socializing';
      label = `Charlando en ${b.name}`;
      duration = 1.4;
    } else {
      // Smart default based on building category
      if (def.category === 'shop') {
        if (sim.workBuildingId === b.id && state.timeOfDay >= 8 && state.timeOfDay <= 16.5) {
          activity = 'working';
          label = `Atendiendo en ${b.name}`;
          duration = 3.5;
        } else {
          activity = 'shopping';
          label = `Comprando en ${b.name}`;
          duration = 0.7;
        }
      } else if (def.category === 'industry') {
        activity = 'working';
        label = `Turno en ${b.name}`;
        duration = 4.0;
      } else if (def.category === 'civic') {
        activity = 'socializing';
        label = `Disfrutando en ${b.name}`;
        duration = 1.4;
      } else if (def.category === 'residential') {
        if (sim.needs.energy < 45) {
          activity = 'sleeping';
          label = `Descansando en ${b.name}`;
          duration = 4.0;
        } else if (sim.needs.hunger < 50) {
          activity = 'eating';
          label = `Cocinando en ${b.name}`;
          duration = 0.8;
        } else if (sim.needs.hygiene < 50) {
          activity = 'showering';
          label = `Duchándose en ${b.name}`;
          duration = 0.6;
        } else {
          activity = 'relaxing';
          label = `Descansando en ${b.name}`;
          duration = 1.5;
        }
      }
    }

    const waypoints = buildBridgeAwareWaypoints(sim.x, sim.z, ent.x, ent.z);
    waypoints.shift();

    simWalkQueues.set(simId, {
      waypoints,
      onArrive: { buildingId: b.id, activity, label, duration },
    });

    soundManager.playClick();
    set((s) => ({
      sims: s.sims.map((item) =>
        item.id === simId
          ? {
              ...item,
              currentBuildingId: null,
              activity: 'walking',
              activityLabel: `Yendo a ${b.name}`,
              targetX: waypoints[0]?.x ?? ent.x,
              targetZ: waypoints[0]?.z ?? ent.z,
            }
          : item,
      ),
    }));
  },

  commandSimSocialize: (simId, targetSimId) => {
    if (simId === targetSimId) return;
    const state = get();
    const sim = state.sims.find((s) => s.id === simId);
    const target = state.sims.find((s) => s.id === targetSimId);
    if (!sim || !target) return;

    const waypoints = buildBridgeAwareWaypoints(sim.x, sim.z, target.x + 1.1, target.z + 0.6);
    waypoints.shift();
    simWalkQueues.set(simId, {
      waypoints,
      onArrive: {
        activity: 'socializing',
        label: `Charlando con ${target.name}`,
        duration: 1.2,
        targetSimId,
      },
    });
    soundManager.playClick();
    set((s) => ({
      sims: s.sims.map((item) =>
        item.id === simId
          ? {
              ...item,
              currentBuildingId: null,
              activity: 'walking',
              activityLabel: `Acercándose a ${target.name}`,
              targetX: waypoints[0]?.x ?? target.x,
              targetZ: waypoints[0]?.z ?? target.z,
            }
          : item,
      ),
    }));
  },

  assignSimHome: (simId, buildingId) => {
    const state = get();
    const b = state.buildings.find((x) => x.id === buildingId);
    if (!b) return;
    const def = BUILDING_CATALOG[b.typeId];
    const cap = def.residentCapacity + (b.level - 1);
    const residents = state.sims.filter((s) => s.homeBuildingId === buildingId && s.id !== simId).length;
    if (residents >= cap) {
      soundManager.playError();
      state.pushNotification('Casa llena', `${b.name} ya tiene ${cap} residentes.`, 'warning');
      return;
    }
    soundManager.playClick();
    set((s) => ({
      sims: s.sims.map((sim) => (sim.id === simId ? { ...sim, homeBuildingId: buildingId } : sim)),
    }));
    get().pushNotification('Mudanza completada', `Nuevo domicilio asignado en ${b.name}.`, 'success');
  },

  assignSimJob: (simId, buildingId) => {
    const state = get();
    const b = state.buildings.find((x) => x.id === buildingId);
    if (!b) return;
    const def = BUILDING_CATALOG[b.typeId];
    const salary =
      def.category === 'industry' ? 165 + b.level * 15 : def.category === 'shop' ? 135 + b.level * 15 : 120;
    soundManager.playClick();
    set((s) => ({
      sims: s.sims.map((sim) =>
        sim.id === simId
          ? {
              ...sim,
              workBuildingId: buildingId,
              roleTitle:
                def.category === 'industry'
                  ? `Especialista en ${b.name}`
                  : `Comerciante en ${b.name}`,
              salaryPerShift: salary,
            }
          : sim,
      ),
    }));
    get().pushNotification('Nuevo empleo', `Ahora trabaja en ${b.name} (€${salary}/turno).`, 'success');
  },

  toggleSimAutonomous: (simId) => {
    soundManager.playClick();
    set((s) => ({
      sims: s.sims.map((sim) => (sim.id === simId ? { ...sim, autonomous: !sim.autonomous } : sim)),
    }));
  },

  toggleSimPlayable: (simId) => {
    soundManager.playClick();
    set((s) => ({
      sims: s.sims.map((sim) => (sim.id === simId ? { ...sim, isPlayable: !sim.isPlayable } : sim)),
    }));
  },

  // =========================================================================
  // MAIN SIMULATION TICK
  // =========================================================================
  tickSimulation: (realDtSeconds) => {
    const state = get();
    if (state.simSpeed === 0) return;

    const dt = Math.min(realDtSeconds, 0.1) * state.simSpeed;
    // 1 game hour = 20 seconds at 1x speed
    const gameHours = dt / 20;

    let timeOfDay = state.timeOfDay + gameHours;
    let day = state.day;
    let treasury = state.treasury;
    const dailyStats = { ...state.dailyStats };
    const economyHistory = [...state.economyHistory];
    const newPopups: FloatingPopup[] = [];
    const newNotifications: Array<{ title: string; message: string; tone: GameNotification['tone'] }> = [];

    const buildings = state.buildings.map((b) => ({
      ...b,
      stock: { ...b.stock },
    }));
    const townStorage = { ...state.townStorage };
    const power = computePowerSummary(buildings);

    // 1. NEW DAY ACCOUNTING
    let rolledDay = false;
    if (timeOfDay >= 24) {
      timeOfDay -= 24;
      day += 1;
      rolledDay = true;

      let upkeep = 0;
      for (const b of buildings) {
        const def = BUILDING_CATALOG[b.typeId];
        upkeep += def.upkeepPerDay * (1 + (b.level - 1) * 0.25);
        upkeep += b.hiredNpcWorkers * 38; // daily NPC wages
      }

      const avgMood =
        state.sims.length > 0
          ? Math.round(state.sims.reduce((sum, s) => sum + s.mood, 0) / state.sims.length)
          : 75;
      const taxBase =
        state.sims.length * 95 +
        buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'shop').length * 140 +
        buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'industry').length * 180;
      const taxIncome = Math.round(taxBase * state.taxRate * (0.7 + (avgMood / 100) * 0.5));

      dailyStats.taxIncome += taxIncome;
      dailyStats.upkeepPaid += Math.round(upkeep);
      treasury = Math.round(treasury + taxIncome - upkeep);

      economyHistory.push({
        day: day - 1,
        treasury,
        dailyShopRevenue: Math.round(dailyStats.shopRevenue),
        dailyIndustryRevenue: Math.round(dailyStats.industryExportRevenue),
        dailyTaxIncome: Math.round(dailyStats.taxIncome),
        dailyUpkeep: Math.round(dailyStats.upkeepPaid),
        population: state.sims.length,
        happiness: avgMood,
      });
      if (economyHistory.length > 20) economyHistory.shift();

      // Reset daily counters
      for (const b of buildings) {
        b.revenueToday = 0;
        b.salesToday = 0;
      }
      newNotifications.push({
        title: `Día ${day} en ${state.townName}`,
        message: `Impuestos +€${taxIncome} · Mantenimiento -€${Math.round(upkeep)} · Saldo €${treasury.toLocaleString()}`,
        tone: 'economy',
      });
      dailyStats.shopRevenue = 0;
      dailyStats.industryExportRevenue = 0;
      dailyStats.taxIncome = 0;
      dailyStats.upkeepPaid = 0;
      dailyStats.itemsSold = 0;
      dailyStats.goodsProduced = 0;
    }

    // 2. INDUSTRIAL PRODUCTION
    const isWorkDaytime = timeOfDay >= 6.5 && timeOfDay <= 21.5;
    for (const b of buildings) {
      if (!b.isOpen) continue;
      const def = BUILDING_CATALOG[b.typeId];
      if (def.category === 'industry' && def.produces && def.produces !== 'energy' && def.productionRatePerHour) {
        const assignedSims = state.sims.filter((s) => s.workBuildingId === b.id);
        const workingHereNow = assignedSims.filter(
          (s) => s.currentBuildingId === b.id && s.activity === 'working',
        ).length;
        const staffCount = b.hiredNpcWorkers + assignedSims.length * 0.65 + workingHereNow * 0.7;
        const staffRatio = clamp(staffCount / Math.max(1, def.workerSlots), 0.35, 1.5);
        const levelMult = 1 + (b.level - 1) * 0.45;
        const shiftMult = isWorkDaytime ? 1.0 : 0.45;

        const produced = def.productionRatePerHour * staffRatio * levelMult * power.efficiency * shiftMult * gameHours;
        const maxStock = def.maxStock * b.level;
        const prev = b.stock[def.produces];
        b.stock[def.produces] = Math.min(maxStock, prev + produced);
        dailyStats.goodsProduced += produced;

        // Auto-export surplus when factory is > 85% full
        if (b.stock[def.produces] >= maxStock * 0.85) {
          const exportQty = 10;
          b.stock[def.produces] -= exportQty;
          const hasLogistics = buildings.some((x) => x.typeId === 'logistics_hub' && x.isOpen);
          const exportValue = Math.round(
            exportQty * GOOD_META[def.produces].baseValue * (hasLogistics ? 1.15 : 0.9),
          );
          b.revenueToday += exportValue;
          b.revenueTotal += exportValue;
          treasury += exportValue;
          dailyStats.industryExportRevenue += exportValue;
          const center = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells);
          newPopups.push({
            id: makeId('pop'),
            x: center.x,
            y: 5.5,
            z: center.z,
            text: `Export +€${exportValue}`,
            color: '#34d399',
            createdAt: Date.now(),
          });
        }
      }
    }

    // 3. DELIVERY TRUCKS DISPATCH & MOVEMENT
    let dispatchCooldown = state._dispatchCooldown - dt;
    let deliveries: DeliveryJob[] = state.deliveries.map((d) => ({ ...d }));

    // Advance active deliveries
    const completedDeliveries: DeliveryJob[] = [];
    deliveries = deliveries.filter((d) => {
      const speed = 0.085; // ~11 sec trip at 1x
      d.progress += speed * dt;
      if (d.progress >= 1) {
        completedDeliveries.push(d);
        return false;
      }
      return true;
    });

    for (const done of completedDeliveries) {
      const dest = buildings.find((b) => b.id === done.toBuildingId);
      if (dest) {
        const destDef = BUILDING_CATALOG[dest.typeId];
        dest.stock[done.good] = Math.min(
          destDef.maxStock * dest.level,
          (dest.stock[done.good] ?? 0) + done.amount,
        );
        const c = getBuildingWorldCenter(dest.gx, dest.gz, destDef.widthCells, destDef.depthCells);
        newPopups.push({
          id: makeId('pop'),
          x: c.x,
          y: 4.5,
          z: c.z,
          text: `+${done.amount} ${GOOD_META[done.good].label.split(' ')[0]}`,
          color: GOOD_META[done.good].color,
          createdAt: Date.now(),
        });
      }
    }

    // Spawn new deliveries if shops need stock
    if (dispatchCooldown <= 0 && deliveries.length < 5) {
      dispatchCooldown = 4.5;
      const shopsNeedingStock = buildings.filter((b) => {
        const def = BUILDING_CATALOG[b.typeId];
        if (!b.isOpen || def.category !== 'shop' || !def.consumes) return false;
        return def.consumes.some((g) => (b.stock[g] ?? 0) < def.maxStock * b.level * 0.65);
      });

      for (const shop of shopsNeedingStock) {
        if (deliveries.length >= 5) break;
        const shopDef = BUILDING_CATALOG[shop.typeId];
        const neededGood = shopDef.consumes!.find(
          (g) =>
            (shop.stock[g] ?? 0) < shopDef.maxStock * shop.level * 0.65 &&
            !deliveries.some((d) => d.toBuildingId === shop.id && d.good === g),
        );
        if (!neededGood) continue;

        const supplier = buildings.find(
          (b) =>
            b.isOpen &&
            (BUILDING_CATALOG[b.typeId].produces === neededGood || b.typeId === 'logistics_hub') &&
            (b.stock[neededGood] ?? 0) >= 6,
        );
        if (!supplier) continue;

        const qty = Math.min(12, Math.floor(supplier.stock[neededGood]));
        supplier.stock[neededGood] -= qty;
        const supDef = BUILDING_CATALOG[supplier.typeId];
        const fromPt = getBuildingEntranceWorld(
          supplier.gx,
          supplier.gz,
          supDef.widthCells,
          supDef.depthCells,
          supplier.rotation,
        );
        const toPt = getBuildingEntranceWorld(
          shop.gx,
          shop.gz,
          shopDef.widthCells,
          shopDef.depthCells,
          shop.rotation,
        );
        const waypoints = buildBridgeAwareWaypoints(fromPt.x, fromPt.z, toPt.x, toPt.z);

        deliveries.push({
          id: makeId('del'),
          fromBuildingId: supplier.id,
          toBuildingId: shop.id,
          good: neededGood,
          amount: qty,
          progress: 0,
          waypoints,
          color: GOOD_META[neededGood].color,
        });
      }
    }

    // 4. AMBIENT TOWN FOOT-TRAFFIC SALES AT SHOPS
    let ambientShopCooldown = state._ambientShopCooldown - dt;
    if (ambientShopCooldown <= 0) {
      ambientShopCooldown = 5.5;
      const isShopHours = timeOfDay >= 7.5 && timeOfDay <= 22.5;
      if (isShopHours) {
        const civicBonus =
          1 + buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'civic').length * 0.14;
        const popBonus = 0.75 + state.sims.length * 0.15;

        for (const shop of buildings) {
          const def = BUILDING_CATALOG[shop.typeId];
          if (!shop.isOpen || def.category !== 'shop' || !def.sells || !def.basePrice) continue;
          const staff =
            shop.hiredNpcWorkers + state.sims.filter((s) => s.workBuildingId === shop.id).length;
          if (staff <= 0) continue;

          // Higher prices reduce foot traffic probability; lower prices increase it
          const demandFactor = clamp(1.45 - shop.priceMultiplier * 0.55, 0.35, 1.35);
          const sellChance = clamp(0.32 * demandFactor * civicBonus * popBonus * power.efficiency, 0.1, 0.92);
          if (Math.random() < sellChance) {
            const availGood = def.sells.find((g) => (shop.stock[g] ?? 0) >= 1);
            if (availGood) {
              shop.stock[availGood] -= 1;
              const salePrice = Math.round(def.basePrice * shop.priceMultiplier * (1 + (shop.level - 1) * 0.15));
              shop.revenueToday += salePrice;
              shop.revenueTotal += salePrice;
              shop.salesToday += 1;
              treasury += salePrice;
              dailyStats.shopRevenue += salePrice;
              dailyStats.itemsSold += 1;

              const c = getBuildingWorldCenter(shop.gx, shop.gz, def.widthCells, def.depthCells);
              newPopups.push({
                id: makeId('pop'),
                x: c.x + (Math.random() - 0.5) * 2,
                y: 4.0,
                z: c.z + (Math.random() - 0.5) * 2,
                text: `+€${salePrice}`,
                color: '#4ade80',
                createdAt: Date.now(),
              });
            }
          }
        }
      }
    }

    // 5. SIMS MOVEMENT, NEEDS & AUTONOMOUS AI
    const sims = state.sims.map((orig) => ({
      ...orig,
      needs: { ...orig.needs },
      skills: { ...orig.skills },
      relationships: { ...orig.relationships },
    }));

    const walkSpeed = 3.8; // meters per real second (scaled by simSpeed via dt)

    for (const sim of sims) {
      // Base need decay
      const comfortDecayMod = sim.currentBuildingId ? 0.75 : 1.0;
      sim.needs.hunger = clamp(sim.needs.hunger - 4.0 * gameHours, 0, 100);
      sim.needs.energy = clamp(sim.needs.energy - (sim.activity === 'working' ? 5.2 : 3.1) * gameHours, 0, 100);
      sim.needs.hygiene = clamp(sim.needs.hygiene - 2.3 * gameHours, 0, 100);
      sim.needs.fun = clamp(sim.needs.fun - 2.9 * gameHours, 0, 100);
      sim.needs.social = clamp(sim.needs.social - 2.1 * gameHours, 0, 100);
      sim.needs.comfort = clamp(sim.needs.comfort - 1.9 * comfortDecayMod * gameHours, 0, 100);

      // Process walking queue
      const walkState = simWalkQueues.get(sim.id);
      if (sim.activity === 'walking' && walkState) {
        const nextWp = walkState.waypoints[0];
        if (!nextWp) {
          // Arrived!
          simWalkQueues.delete(sim.id);
          const arrival = walkState.onArrive;
          if (arrival) {
            sim.activity = arrival.activity;
            sim.activityLabel = arrival.label;
            sim.activityTimer = arrival.duration;
            sim.currentBuildingId = arrival.buildingId ?? null;

            // If entering home, place Sim smoothly inside near matching furniture
            if (arrival.buildingId) {
              const b = buildings.find((x) => x.id === arrival.buildingId);
              if (b && BUILDING_CATALOG[b.typeId].hasInterior) {
                const def = BUILDING_CATALOG[b.typeId];
                const center = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells);
                const targetFurnType: FurnitureType | null =
                  arrival.activity === 'sleeping'
                    ? 'bed'
                    : arrival.activity === 'eating'
                      ? 'kitchen'
                      : arrival.activity === 'showering'
                        ? 'shower'
                        : 'sofa';
                const furn = b.furniture.find((f) => f.type === targetFurnType);
                if (furn) {
                  sim.x = center.x + furn.localX;
                  sim.z = center.z + furn.localZ;
                  sim.insideHomeSlot = furn.id;
                } else {
                  sim.x = center.x;
                  sim.z = center.z;
                }
              }
            }

            // Immediate shopping transaction when arriving at a shop
            if (arrival.activity === 'shopping' && arrival.buildingId) {
              const shop = buildings.find((x) => x.id === arrival.buildingId);
              if (shop && shop.isOpen) {
                const sDef = BUILDING_CATALOG[shop.typeId];
                const goodToBuy = sDef.sells?.find((g) => (shop.stock[g] ?? 0) >= 1);
                if (goodToBuy && sDef.basePrice) {
                  const cost = Math.round(sDef.basePrice * shop.priceMultiplier);
                  if (sim.wallet >= cost) {
                    shop.stock[goodToBuy] -= 1;
                    sim.wallet -= cost;
                    shop.revenueToday += cost;
                    shop.revenueTotal += cost;
                    shop.salesToday += 1;
                    treasury += Math.round(cost * 0.85);
                    dailyStats.shopRevenue += cost;
                    dailyStats.itemsSold += 1;
                    if (sDef.visitorNeedBoost) {
                      for (const [k, v] of Object.entries(sDef.visitorNeedBoost)) {
                        const nk = k as keyof Sim['needs'];
                        sim.needs[nk] = clamp(sim.needs[nk] + (v ?? 0), 0, 100);
                      }
                    }
                    sim.thought = `¡Qué buena compra en ${shop.name}!`;
                    soundManager.playCoin();
                    const c = getBuildingWorldCenter(shop.gx, shop.gz, sDef.widthCells, sDef.depthCells);
                    newPopups.push({
                      id: makeId('pop'),
                      x: c.x,
                      y: 4.2,
                      z: c.z,
                      text: `${sim.name.split(' ')[0]} -€${cost}`,
                      color: '#38bdf8',
                      createdAt: Date.now(),
                    });
                  }
                } else {
                  sim.thought = `¡Vaya! ${shop.name} se ha quedado sin stock.`;
                }
              }
            }
          } else {
            sim.activity = 'idle';
            sim.activityLabel = 'Paseando';
          }
        } else {
          const dx = nextWp.x - sim.x;
          const dz = nextWp.z - sim.z;
          const dist = Math.hypot(dx, dz);
          const step = walkSpeed * dt;
          if (dist <= step + 0.15) {
            sim.x = nextWp.x;
            sim.z = nextWp.z;
            walkState.waypoints.shift();
          } else {
            sim.x += (dx / dist) * step;
            sim.z += (dz / dist) * step;
            sim.facing = Math.atan2(dx, dz);
          }
          sim.targetX = nextWp.x;
          sim.targetZ = nextWp.z;
        }
      } else if (sim.activity !== 'idle') {
        // Ongoing activity effects
        sim.activityTimer -= gameHours;
        const b = sim.currentBuildingId
          ? buildings.find((x) => x.id === sim.currentBuildingId)
          : undefined;
        const furnBonus = b
          ? 1 + Math.min(0.8, b.furniture.reduce((acc, f) => acc + FURNITURE_CATALOG[f.type].comfortBonus, 0) / 100)
          : 1;

        switch (sim.activity) {
          case 'sleeping':
            sim.needs.energy = clamp(sim.needs.energy + 25 * furnBonus * gameHours, 0, 100);
            sim.needs.comfort = clamp(sim.needs.comfort + 14 * furnBonus * gameHours, 0, 100);
            sim.thought = 'Descansando plácidamente en casa...';
            if (sim.needs.energy >= 98) sim.activityTimer = 0;
            break;
          case 'eating':
            sim.needs.hunger = clamp(sim.needs.hunger + 48 * furnBonus * gameHours, 0, 100);
            sim.needs.comfort = clamp(sim.needs.comfort + 10 * gameHours, 0, 100);
            sim.skills.culinary = clamp(sim.skills.culinary + 0.15 * gameHours, 0, 10);
            sim.thought = '¡Qué rico está esto!';
            if (sim.needs.hunger >= 98) sim.activityTimer = 0;
            break;
          case 'showering':
            sim.needs.hygiene = clamp(sim.needs.hygiene + 65 * furnBonus * gameHours, 0, 100);
            sim.needs.comfort = clamp(sim.needs.comfort + 12 * gameHours, 0, 100);
            sim.thought = 'Agua calentita y a renovar fuerzas.';
            if (sim.needs.hygiene >= 99) sim.activityTimer = 0;
            break;
          case 'relaxing':
            sim.needs.fun = clamp(sim.needs.fun + 26 * furnBonus * gameHours, 0, 100);
            sim.needs.comfort = clamp(sim.needs.comfort + 24 * furnBonus * gameHours, 0, 100);
            sim.needs.energy = clamp(sim.needs.energy + 6 * gameHours, 0, 100);
            sim.thought = 'Qué a gusto se está aquí.';
            break;
          case 'working': {
            const hourlyPay = sim.salaryPerShift / 4;
            sim.wallet += hourlyPay * gameHours;
            if (b) {
              const def = BUILDING_CATALOG[b.typeId];
              if (def.category === 'industry') {
                sim.skills.engineering = clamp(sim.skills.engineering + 0.25 * gameHours, 0, 10);
              } else {
                sim.skills.commerce = clamp(sim.skills.commerce + 0.25 * gameHours, 0, 10);
              }
            }
            sim.thought = `Turno productivo (+€${Math.round(sim.salaryPerShift)}/turno).`;
            break;
          }
          case 'socializing': {
            sim.needs.social = clamp(sim.needs.social + 32 * gameHours, 0, 100);
            sim.needs.fun = clamp(sim.needs.fun + 24 * gameHours, 0, 100);
            sim.skills.charisma = clamp(sim.skills.charisma + 0.2 * gameHours, 0, 10);
            sim.thought = '¡Qué bien sienta charlar con los vecinos!';
            // Improve relationship with closest Sim
            const other = sims.find((o) => o.id !== sim.id && Math.hypot(o.x - sim.x, o.z - sim.z) < 8);
            if (other) {
              sim.relationships[other.id] = clamp((sim.relationships[other.id] ?? 40) + 8 * gameHours, 0, 100);
              other.relationships[sim.id] = clamp((other.relationships[sim.id] ?? 40) + 8 * gameHours, 0, 100);
            }
            break;
          }
          case 'shopping':
            sim.needs.fun = clamp(sim.needs.fun + 16 * gameHours, 0, 100);
            break;
        }

        if (sim.activityTimer <= 0) {
          // Step back out to building entrance if leaving a building
          if (b) {
            const def = BUILDING_CATALOG[b.typeId];
            const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
            sim.x = ent.x + (Math.random() - 0.5) * 1.4;
            sim.z = ent.z + (Math.random() - 0.5) * 1.4;
          }
          sim.currentBuildingId = null;
          sim.insideHomeSlot = undefined;
          sim.activity = 'idle';
          sim.activityLabel = 'Libre';
        }
      } else if (sim.autonomous) {
        // AUTONOMOUS LIFE DECISION ENGINE
        const home = buildings.find((b) => b.id === sim.homeBuildingId);
        const work = buildings.find((b) => b.id === sim.workBuildingId && b.isOpen);
        const shops = buildings.filter(
          (b) => b.isOpen && BUILDING_CATALOG[b.typeId].category === 'shop',
        );
        const plazas = buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'civic');

        const startGoTo = (
          b: Building,
          activity: SimActivity,
          label: string,
          duration: number,
        ) => {
          const def = BUILDING_CATALOG[b.typeId];
          const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
          const waypoints = buildBridgeAwareWaypoints(sim.x, sim.z, ent.x, ent.z);
          waypoints.shift();
          simWalkQueues.set(sim.id, {
            waypoints,
            onArrive: { buildingId: b.id, activity, label, duration },
          });
          sim.activity = 'walking';
          sim.activityLabel = `Yendo a ${b.name}`;
        };

        if (sim.needs.energy < 30 || (timeOfDay >= 22.5 || timeOfDay < 6.0)) {
          if (home && sim.needs.energy < 85) {
            startGoTo(home, 'sleeping', `Durmiendo en ${home.name}`, 4.5);
          }
        } else if (sim.needs.hygiene < 36 && home) {
          startGoTo(home, 'showering', `Duchándose en ${home.name}`, 0.65);
        } else if (sim.needs.hunger < 45) {
          const foodShop = shops.find(
            (s) => (s.stock.food ?? 0) >= 1 && sim.wallet >= (BUILDING_CATALOG[s.typeId].basePrice ?? 25),
          );
          if (foodShop && Math.random() < 0.68) {
            startGoTo(foodShop, 'shopping', `Comprando comida en ${foodShop.name}`, 0.7);
          } else if (home) {
            startGoTo(home, 'eating', `Cocinando en ${home.name}`, 0.8);
          }
        } else if (work && timeOfDay >= 8.5 && timeOfDay <= 16.5 && sim.needs.energy > 38) {
          startGoTo(work, 'working', `Trabajando en ${work.name}`, 3.5);
        } else if (sim.needs.fun < 55 || sim.needs.social < 55) {
          const barOrShop = shops.find((s) => s.typeId === 'pintxos_bar' && (s.stock.food ?? 0) >= 1);
          if (barOrShop && timeOfDay >= 17 && Math.random() < 0.55) {
            startGoTo(barOrShop, 'shopping', `De pintxos en ${barOrShop.name}`, 1.1);
          } else if (plazas.length > 0 && Math.random() < 0.55) {
            const p = plazas[Math.floor(Math.random() * plazas.length)];
            startGoTo(p, 'socializing', `Paseando por ${p.name}`, 1.4);
          } else if (home) {
            startGoTo(home, 'relaxing', `Relajándose en ${home.name}`, 1.3);
          }
        } else if (shops.length > 0 && timeOfDay >= 10 && timeOfDay <= 20 && Math.random() < 0.08 * dt) {
          const pick = shops[Math.floor(Math.random() * shops.length)];
          if (sim.wallet >= 40) {
            startGoTo(pick, 'shopping', `De compras en ${pick.name}`, 0.75);
          }
        }
      }

      sim.mood = computeMood(sim.needs);
    }

    // Expire old floating popups (> 2.2s)
    const now = Date.now();
    const keptPopups = state.popups.filter((p) => now - p.createdAt < 2200);
    const mergedPopups = [...keptPopups, ...newPopups].slice(-18);

    set((prev) => ({
      day,
      timeOfDay,
      treasury,
      buildings,
      sims,
      deliveries,
      townStorage,
      economyHistory,
      dailyStats,
      popups: mergedPopups,
      _dispatchCooldown: dispatchCooldown,
      _ambientShopCooldown: ambientShopCooldown,
      notifications:
        newNotifications.length > 0
          ? [
              ...newNotifications.map((n) => ({
                id: makeId('n'),
                timestamp: now,
                ...n,
              })),
              ...prev.notifications,
            ].slice(0, 6)
          : prev.notifications,
    }));

    if (rolledDay) {
      get().saveToSlot('autosave');
    }
  },

  // =========================================================================
  // PERSISTENCE (LocalStorage + JSON Export/Import)
  // =========================================================================
  saveToSlot: (slotName = 'autosave') => {
    try {
      const data = extractSerializableState(get());
      const payload = {
        ...data,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(`${STORAGE_PREFIX}${slotName}`, JSON.stringify(payload));
      if (slotName !== 'autosave') {
        soundManager.playBuild();
        get().pushNotification('Partida guardada', `Ranura "${slotName}" guardada localmente.`, 'success');
      }
      return true;
    } catch {
      return false;
    }
  },

  loadFromSlot: (slotName = 'autosave') => {
    try {
      const raw = localStorage.getItem(`${STORAGE_PREFIX}${slotName}`);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as GameStateData;
      if (!parsed || !Array.isArray(parsed.buildings) || !Array.isArray(parsed.sims)) return false;
      simWalkQueues.clear();
      soundManager.playBuild();
      set((s) => ({
        ...parsed,
        selectedSimId: parsed.sims[0]?.id ?? null,
        selectedBuildingId: null,
        interiorBuildingId: null,
        mode: 'life',
        worldRevision: s.worldRevision + 1,
      }));
      get().pushNotification('Partida cargada', `Cargada "${slotName}" (Día ${parsed.day}).`, 'success');
      return true;
    } catch {
      return false;
    }
  },

  listSaveSlots: () => {
    const slots: Array<{ key: string; name: string; day: number; treasury: number; savedAt: string }> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) {
        try {
          const parsed = JSON.parse(localStorage.getItem(key) ?? '{}');
          slots.push({
            key,
            name: key.slice(STORAGE_PREFIX.length),
            day: parsed.day ?? 1,
            treasury: parsed.treasury ?? 0,
            savedAt: parsed.savedAt ?? '',
          });
        } catch {
          // skip corrupt
        }
      }
    }
    return slots.sort((a, b) => (a.name === 'autosave' ? -1 : b.savedAt.localeCompare(a.savedAt)));
  },

  deleteSaveSlot: (slotName) => {
    localStorage.removeItem(`${STORAGE_PREFIX}${slotName}`);
  },

  exportSaveJson: () => {
    const data = extractSerializableState(get());
    return JSON.stringify(data, null, 2);
  },

  importSaveJson: (json) => {
    try {
      const parsed = JSON.parse(json) as GameStateData;
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.buildings) || !Array.isArray(parsed.sims)) {
        return { ok: false, error: 'Formato JSON inválido o versión incompatible.' };
      }
      simWalkQueues.clear();
      soundManager.playBuild();
      set((s) => ({
        ...parsed,
        selectedSimId: parsed.sims[0]?.id ?? null,
        selectedBuildingId: null,
        interiorBuildingId: null,
        mode: 'life',
        worldRevision: s.worldRevision + 1,
      }));
      get().saveToSlot('autosave');
      get().pushNotification('Partida importada', `Bienvenida de vuelta a ${parsed.townName} (Día ${parsed.day}).`, 'success');
      return { ok: true };
    } catch {
      return { ok: false, error: 'No se pudo leer el archivo JSON.' };
    }
  },

  resetWorld: () => {
    simWalkQueues.clear();
    const fresh = createInitialGameState();
    soundManager.playBuild();
    set((s) => ({
      ...fresh,
      selectedSimId: fresh.sims[0]?.id ?? null,
      selectedBuildingId: null,
      interiorBuildingId: null,
      mode: 'life',
      worldRevision: s.worldRevision + 1,
    }));
    get().saveToSlot('autosave');
    get().pushNotification('Nueva ciudad iniciada', 'BilboSim ha sido reiniciada con éxito.', 'info');
  },
}));
