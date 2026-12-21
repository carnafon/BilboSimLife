import {
  BaskiCustomProfile,
  Building,
  BuildingTypeId,
  FloatingPopup,
  FurnitureType,
  GameStateData,
  GoodType,
  LifeStage,
  RelationshipLink,
  Sim,
  SimActivity,
} from '../types/game';
import { ClientAction } from '../types/multiplayer';
import {
  BUILDING_CATALOG,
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

let uidSeq = 1;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${uidSeq++}`;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const FIRST_NAMES = [
  'Maite', 'Gorka', 'Ainhoa', 'Unai', 'Leire', 'Ander',
  'Amaia', 'Asier', 'Irati', 'Oier', 'Clara', 'Mateo',
];
const LAST_NAMES = [
  'Bilbao', 'Arrieta', 'Goikoetxea', 'Larrinaga',
  'Urrutia', 'Ibarra', 'Alonso', 'Salazar',
];
const SHIRTS = ['#2563eb', '#e11d48', '#059669', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#4f46e5'];
const HAIRS = ['#1f1a17', '#3b2314', '#6b4423', '#92623a', '#4a3728'];
const SKINS = ['#f1ccb0', '#e8be9e', '#dfb18d', '#d4a17e', '#c68d65'];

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

function getOccupiedCells(gx: number, gz: number, w: number, d: number) {
  const out: Array<{ gx: number; gz: number }> = [];
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < d; dz++) {
      out.push({ gx: gx + dx, gz: gz + dz });
    }
  }
  return out;
}

export function buildBridgeAwareWaypoints(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): Array<{ x: number; z: number }> {
  const riverNorthZ = -4;
  const riverSouthZ = 20;
  const fromNorth = fromZ < 8;
  const toNorth = toZ < 8;
  if (fromNorth === toNorth) {
    return [
      { x: fromX, z: fromZ },
      { x: toX, z: toZ },
    ];
  }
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
  }
  return [
    { x: fromX, z: fromZ },
    { x: fromX, z: riverSouthZ },
    { x: bridgeX, z: riverSouthZ },
    { x: bridgeX, z: riverNorthZ },
    { x: toX, z: riverNorthZ },
    { x: toX, z: toZ },
  ];
}

export function computePowerSummaryShared(buildings: Building[]) {
  let generated = 0;
  let consumed = 0;
  for (const b of buildings) {
    if (!b.isOpen) continue;
    const def = BUILDING_CATALOG[b.typeId];
    if (def.powerDelta > 0) generated += def.powerDelta * (1 + (b.level - 1) * 0.35);
    else if (def.powerDelta < 0) consumed += Math.abs(def.powerDelta) * (1 + (b.level - 1) * 0.2);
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

function getLifeStage(age: number): LifeStage {
  if (age <= 12) return 'child';
  if (age <= 18) return 'teen';
  if (age >= 63) return 'elder';
  return 'adult';
}

function localToBuildingWorld(
  b: Building,
  localX: number,
  localZ: number,
): { x: number; z: number } {
  const def = BUILDING_CATALOG[b.typeId];
  const center = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells);
  const angle = (b.rotation * Math.PI) / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: center.x + localX * cos + localZ * sin,
    z: center.z - localX * sin + localZ * cos,
  };
}

function ensureSocialLink(a: Sim, b: Sim): [RelationshipLink, RelationshipLink] {
  if (!a.socialLinks) a.socialLinks = {};
  if (!b.socialLinks) b.socialLinks = {};
  const initA = a.socialLinks[b.id] ?? {
    friendship: a.relationships[b.id] ?? 20,
    romance: 0,
    status: (a.relationships[b.id] ?? 0) >= 45 ? 'amigo' : 'conocido',
  };
  const initB = b.socialLinks[a.id] ?? {
    friendship: b.relationships[a.id] ?? initA.friendship,
    romance: initA.romance,
    status: initA.status,
  };
  a.socialLinks[b.id] = initA;
  b.socialLinks[a.id] = initB;
  return [initA, initB];
}

function syncLinkStatus(a: Sim, b: Sim, linkA: RelationshipLink, linkB: RelationshipLink) {
  linkA.friendship = clamp(Math.round(linkA.friendship), 0, 100);
  linkA.romance = clamp(Math.round(linkA.romance), 0, 100);
  linkB.friendship = linkA.friendship;
  linkB.romance = linkA.romance;

  if (linkA.status !== 'familia' && linkA.status !== 'casado') {
    if (linkA.status !== 'pareja') {
      if (linkA.friendship >= 80) linkA.status = 'mejor_amigo';
      else if (linkA.friendship >= 45) linkA.status = 'amigo';
      else linkA.status = 'conocido';
    }
  }
  linkB.status = linkA.status;
  a.relationships[b.id] = linkA.friendship;
  b.relationships[a.id] = linkB.friendship;
}

interface SimWalkQueue {
  waypoints: Array<{ x: number; z: number }>;
  onArrive?: {
    buildingId?: string;
    furnitureId?: string;
    furnitureType?: FurnitureType;
    activity: SimActivity;
    label: string;
    duration: number;
    targetSimId?: string;
  };
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  announcement?: string;
  popups?: FloatingPopup[];
  meshChanged?: boolean;
}

export interface TickResult {
  dayRolled: boolean;
  popups: FloatingPopup[];
  announcements: Array<{ title: string; message: string; tone: 'info' | 'success' | 'warning' | 'economy' }>;
}

/**
 * Isolated authoritative simulation engine instance used by every persistent
 * multiplayer server room on the backend.
 */
export class AuthoritativeWorldSim {
  public state: GameStateData;
  public simSpeed: 0 | 1 | 2 | 4 = 1;
  public worldRevision = 1;
  private walkQueues = new Map<string, SimWalkQueue>();
  private dispatchCooldown = 2.5;
  private ambientShopCooldown = 3.5;

  constructor(initialState: GameStateData) {
    this.state = initialState;
  }

  public canPlaceBuilding(typeId: BuildingTypeId, gx: number, gz: number): { ok: boolean; reason?: string } {
    const def = BUILDING_CATALOG[typeId];
    if (!def) return { ok: false, reason: 'Edificio desconocido' };
    if (this.state.treasury < def.cost) {
      return { ok: false, reason: `Fondos insuficientes (€${def.cost})` };
    }
    const cells = getOccupiedCells(gx, gz, def.widthCells, def.depthCells);
    for (const c of cells) {
      if (c.gx < GRID_MIN_X || c.gx > GRID_MAX_X || c.gz < GRID_MIN_Z || c.gz > GRID_MAX_Z) {
        return { ok: false, reason: 'Fuera de límites del municipio' };
      }
      if (isRiverOrQuayCell(c.gx, c.gz)) {
        return { ok: false, reason: 'No se puede construir sobre La Ría o los muelles' };
      }
      if (isBuiltInRoadCell(c.gx, c.gz)) {
        return { ok: false, reason: 'Parcela ocupada por una avenida principal' };
      }
    }
    for (const b of this.state.buildings) {
      const bDef = BUILDING_CATALOG[b.typeId];
      const bCells = getOccupiedCells(b.gx, b.gz, bDef.widthCells, bDef.depthCells);
      for (const c of cells) {
        if (bCells.some((bc) => bc.gx === c.gx && bc.gz === c.gz)) {
          return { ok: false, reason: `Solapa con ${b.name}` };
        }
      }
    }
    return { ok: true };
  }

  /** Ensures a joining multiplayer user owns a dedicated personal Baski in this persistent world */
  public ensurePlayerSim(
    playerId: string,
    playerName: string,
    playerColor: string,
    customBaski?: BaskiCustomProfile,
  ): Sim {
    const existing = this.state.sims.find((s) => s.ownerPlayerId === playerId);
    if (existing) {
      existing.ownerPlayerName = playerName;
      existing.ownerColor = playerColor;
      if (customBaski) {
        existing.name = customBaski.name.trim().slice(0, 24) || playerName;
        existing.age = customBaski.age;
        existing.roleTitle = customBaski.roleTitle;
        existing.trait = customBaski.trait;
        existing.appearance = { ...customBaski.appearance };
        this.worldRevision += 1;
      }
      return existing;
    }

    // Find a home with room or fallback to Casa Abando / plaza
    const home =
      this.state.buildings.find((b) => {
        const def = BUILDING_CATALOG[b.typeId];
        if (!def.hasInterior) return false;
        const cap = def.residentCapacity + (b.level - 1);
        const count = this.state.sims.filter((s) => s.homeBuildingId === b.id).length;
        return count < cap;
      }) ?? this.state.buildings.find((b) => BUILDING_CATALOG[b.typeId].hasInterior);

    const work = this.state.buildings.find((b) => BUILDING_CATALOG[b.typeId].workerSlots > 0);
    const spawnPt = home
      ? getBuildingEntranceWorld(
          home.gx,
          home.gz,
          BUILDING_CATALOG[home.typeId].widthCells,
          BUILDING_CATALOG[home.typeId].depthCells,
          home.rotation,
        )
      : { x: 0, z: -4 };

    const styles: Sim['appearance']['hairStyle'][] = ['short', 'bob', 'bun', 'wavy'];
    const sim: Sim = {
      id: uid('baski'),
      name: customBaski?.name?.trim().slice(0, 24) || playerName,
      roleTitle: customBaski?.roleTitle || 'Baski Online',
      age: customBaski?.age || 28,
      isPlayable: true,
      wallet: 1500,
      homeBuildingId: home?.id ?? null,
      workBuildingId: work?.id ?? null,
      salaryPerShift: 155,
      x: spawnPt.x + (Math.random() - 0.5) * 2,
      z: spawnPt.z + (Math.random() - 0.5) * 2,
      targetX: spawnPt.x,
      targetZ: spawnPt.z,
      facing: 0,
      currentBuildingId: null,
      activity: 'idle',
      activityLabel: 'Recién conectado al servidor',
      activityTimer: 0,
      needs: { energy: 92, hunger: 85, hygiene: 92, fun: 86, social: 82, comfort: 88 },
      skills: { culinary: 3, commerce: 3, engineering: 3, charisma: 4 },
      appearance: customBaski?.appearance
        ? { ...customBaski.appearance }
        : {
            skinColor: SKINS[Math.floor(Math.random() * SKINS.length)],
            hairColor: HAIRS[Math.floor(Math.random() * HAIRS.length)],
            shirtColor: playerColor,
            pantsColor: '#1e293b',
            accentColor: '#ffffff',
            heightScale: 1.0,
            buildScale: 1.0,
            hairStyle: styles[Math.floor(Math.random() * styles.length)],
            hat: 'txapela',
            hatColor: '#111827',
          },
      trait: customBaski?.trait || 'emprendedor',
      relationships: {},
      thought: `¡Kaixo! ¡Qué buen día en ${this.state.townName}!`,
      mood: 88,
      autonomous: false,
      ownerPlayerId: playerId,
      ownerPlayerName: playerName,
      ownerColor: playerColor,
    };

    this.state.sims.push(sim);
    this.worldRevision += 1;
    return sim;
  }

  public applyAction(
    action: ClientAction,
    actor?: { playerId: string; name: string; color: string },
  ): ActionResult {
    const actorName = actor?.name ?? 'Alcalde';

    switch (action.type) {
      case 'placeBuilding': {
        const check = this.canPlaceBuilding(action.typeId, action.gx, action.gz);
        if (!check.ok) return { ok: false, error: check.reason };
        const def = BUILDING_CATALOG[action.typeId];
        const countSame = this.state.buildings.filter((b) => b.typeId === action.typeId).length + 1;
        const starterFurn = def.hasInterior
          ? [
              { id: uid('f'), type: 'bed' as FurnitureType, localX: -2.0, localZ: -1.8, rotation: 0 },
              { id: uid('f'), type: 'kitchen' as FurnitureType, localX: 1.9, localZ: -1.9, rotation: 0 },
              { id: uid('f'), type: 'shower' as FurnitureType, localX: -2.1, localZ: 1.6, rotation: Math.PI / 2 },
              { id: uid('f'), type: 'sofa' as FurnitureType, localX: 1.4, localZ: 1.4, rotation: Math.PI },
            ]
          : [];
        const stock: Record<GoodType, number> = { food: 0, goods: 0, tech: 0, energy: 0 };
        if (def.sells) def.sells.forEach((g) => (stock[g] = 10));

        const b: Building = {
          id: uid('b'),
          typeId: action.typeId,
          name: `${def.name} #${countSame}`,
          gx: action.gx,
          gz: action.gz,
          rotation: action.rotation,
          level: 1,
          stock,
          priceMultiplier: 1.0,
          hiredNpcWorkers: def.workerSlots > 0 ? 1 : 0,
          revenueToday: 0,
          revenueTotal: 0,
          salesToday: 0,
          condition: 100,
          furniture: starterFurn,
          isOpen: true,
          builtBy: actorName,
        };
        this.state.treasury -= def.cost;
        this.state.buildings.push(b);
        this.worldRevision += 1;
        const center = getBuildingWorldCenter(action.gx, action.gz, def.widthCells, def.depthCells);
        return {
          ok: true,
          meshChanged: true,
          announcement: `${actorName} construyó ${b.name}`,
          popups: [
            {
              id: uid('pop'),
              x: center.x,
              y: 4.6,
              z: center.z,
              text: `${actorName}: -€${def.cost}`,
              color: actor?.color ?? '#fbbf24',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'upgradeBuilding': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b || b.level >= 3) return { ok: false, error: 'Nivel máximo alcanzado' };
        const def = BUILDING_CATALOG[b.typeId];
        const cost = Math.round(def.cost * 0.65 * b.level);
        if (this.state.treasury < cost) return { ok: false, error: `Faltan €${cost}` };
        this.state.treasury -= cost;
        b.level += 1;
        b.condition = 100;
        this.worldRevision += 1;
        return {
          ok: true,
          meshChanged: true,
          announcement: `${actorName} mejoró ${b.name} a Nivel ${b.level}`,
        };
      }

      case 'demolishBuilding': {
        const idx = this.state.buildings.findIndex((x) => x.id === action.buildingId);
        if (idx === -1) return { ok: false, error: 'Edificio no encontrado' };
        const b = this.state.buildings[idx];
        const refund = Math.round(BUILDING_CATALOG[b.typeId].cost * 0.5);
        this.state.treasury += refund;
        this.state.buildings.splice(idx, 1);
        for (const sim of this.state.sims) {
          if (sim.homeBuildingId === b.id) sim.homeBuildingId = null;
          if (sim.workBuildingId === b.id) sim.workBuildingId = null;
          if (sim.currentBuildingId === b.id) sim.currentBuildingId = null;
        }
        this.worldRevision += 1;
        return {
          ok: true,
          meshChanged: true,
          announcement: `${actorName} demolió ${b.name} (+€${refund})`,
        };
      }

      case 'setShopPriceMultiplier': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false };
        b.priceMultiplier = clamp(action.mult, 0.7, 1.5);
        return { ok: true };
      }

      case 'adjustNpcWorkers': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false };
        const def = BUILDING_CATALOG[b.typeId];
        const assignedSims = this.state.sims.filter((s) => s.workBuildingId === b.id).length;
        const maxNpc = Math.max(0, def.workerSlots + (b.level - 1) - assignedSims);
        b.hiredNpcWorkers = clamp(b.hiredNpcWorkers + action.delta, 0, maxNpc);
        return { ok: true };
      }

      case 'toggleBuildingOpen': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false };
        b.isOpen = !b.isOpen;
        return { ok: true };
      }

      case 'buyFurniture': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        const cat = FURNITURE_CATALOG[action.furnitureType];
        if (!b || !cat) return { ok: false };
        if (this.state.treasury < cat.cost) return { ok: false, error: `Cuesta €${cat.cost}` };
        const slots = [
          { x: -2.2, z: -2.0 }, { x: 2.1, z: -2.0 }, { x: -2.2, z: 1.7 }, { x: 1.9, z: 1.7 },
          { x: 0, z: -2.0 }, { x: 0, z: 1.7 }, { x: -0.9, z: 0 }, { x: 1.0, z: 0 },
        ];
        let fx = action.localX;
        let fz = action.localZ;
        if (fx === undefined || fz === undefined) {
          const free = slots.find(
            (sl) => !b.furniture.some((f) => Math.hypot(f.localX - sl.x, f.localZ - sl.z) < 1.15),
          );
          fx = free ? free.x : (Math.random() - 0.5) * 4.2;
          fz = free ? free.z : (Math.random() - 0.5) * 3.8;
        }
        this.state.treasury -= cat.cost;
        b.furniture.push({
          id: uid('f'),
          type: action.furnitureType,
          localX: clamp(fx, -2.8, 2.8),
          localZ: clamp(fz, -2.4, 2.4),
          rotation: 0,
        });
        this.worldRevision += 1;
        return {
          ok: true,
          meshChanged: true,
          announcement: `${actorName} decoró ${b.name} con ${cat.name}`,
        };
      }

      case 'removeFurniture': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false };
        const idx = b.furniture.findIndex((f) => f.id === action.furnitureId);
        if (idx === -1) return { ok: false };
        const f = b.furniture[idx];
        this.state.treasury += Math.round(FURNITURE_CATALOG[f.type].cost * 0.5);
        b.furniture.splice(idx, 1);
        this.worldRevision += 1;
        return { ok: true, meshChanged: true };
      }

      case 'spawnNewSim': {
        const home = this.state.buildings.find((b) => b.id === action.homeBuildingId);
        if (!home) return { ok: false };
        const def = BUILDING_CATALOG[home.typeId];
        const cap = def.residentCapacity + (home.level - 1);
        const cur = this.state.sims.filter((s) => s.homeBuildingId === home.id).length;
        if (cur >= cap) return { ok: false, error: 'Vivienda completa' };
        const ent = getBuildingEntranceWorld(home.gx, home.gz, def.widthCells, def.depthCells, home.rotation);
        const openWork = this.state.buildings.find((b) => {
          const bd = BUILDING_CATALOG[b.typeId];
          if (bd.workerSlots <= 0) return false;
          return this.state.sims.filter((s) => s.workBuildingId === b.id).length < bd.workerSlots + (b.level - 1);
        });
        const styles: Sim['appearance']['hairStyle'][] = ['short', 'bob', 'bun', 'wavy'];
        const first = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
        const last = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
        const newSim: Sim = {
          id: uid('baski'),
          name: action.customBaski?.name?.trim().slice(0, 24) || `${first} ${last}`,
          roleTitle: action.customBaski?.roleTitle || (openWork ? `Empleado en ${openWork.name}` : 'Nuevo Baski'),
          age: action.customBaski?.age || 22 + Math.floor(Math.random() * 20),
          isPlayable: true,
          wallet: 950,
          homeBuildingId: home.id,
          workBuildingId: openWork?.id ?? null,
          salaryPerShift: 130,
          x: ent.x + (Math.random() - 0.5) * 1.5,
          z: ent.z + (Math.random() - 0.5) * 1.5,
          targetX: ent.x,
          targetZ: ent.z,
          facing: 0,
          currentBuildingId: null,
          activity: 'idle',
          activityLabel: 'Recién mudado',
          activityTimer: 0,
          needs: { energy: 90, hunger: 85, hygiene: 90, fun: 80, social: 75, comfort: 85 },
          skills: { culinary: 2, commerce: 2, engineering: 2, charisma: 3 },
          appearance: action.customBaski?.appearance
            ? { ...action.customBaski.appearance }
            : {
                skinColor: SKINS[Math.floor(Math.random() * SKINS.length)],
                hairColor: HAIRS[Math.floor(Math.random() * HAIRS.length)],
                shirtColor: SHIRTS[Math.floor(Math.random() * SHIRTS.length)],
                pantsColor: '#1e293b',
                accentColor: '#38bdf8',
                heightScale: 0.96 + Math.random() * 0.08,
                hairStyle: styles[Math.floor(Math.random() * styles.length)],
              },
          trait: action.customBaski?.trait || 'sociable',
          relationships: {},
          thought: '¡Qué gran poblado de Baskis!',
          mood: 84,
          autonomous: true,
        };
        this.state.sims.push(newSim);
        this.worldRevision += 1;
        return {
          ok: true,
          meshChanged: true,
          announcement: `${newSim.name} se mudó a ${home.name}`,
        };
      }

      case 'updateBaski': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        if (!sim) return { ok: false, error: 'Baski no encontrado' };
        sim.name = action.baski.name.trim().slice(0, 24) || sim.name;
        sim.age = action.baski.age;
        sim.roleTitle = action.baski.roleTitle;
        sim.trait = action.baski.trait;
        sim.appearance = { ...action.baski.appearance };
        if (sim.ownerPlayerId) {
          sim.ownerPlayerName = sim.name;
          sim.ownerColor = sim.appearance.shirtColor;
        }
        this.worldRevision += 1;
        return {
          ok: true,
          meshChanged: true,
          announcement: `${sim.name} estrenó nuevo look de Baski`,
        };
      }

      case 'commandSimMove': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        if (!sim) return { ok: false };
        let safeZ = action.worldZ;
        if (safeZ > 2.2 && safeZ < 13.8 && Math.abs(action.worldX) > 2.4 && Math.abs(action.worldX - 28) > 2.4) {
          safeZ = safeZ < 8 ? 1.5 : 14.5;
        }
        const waypoints = buildBridgeAwareWaypoints(sim.x, sim.z, action.worldX, safeZ);
        waypoints.shift();
        this.walkQueues.set(sim.id, {
          waypoints,
          onArrive: { activity: 'idle', label: 'Paseando por la ciudad', duration: 0 },
        });
        sim.currentBuildingId = null;
        sim.activity = 'walking';
        sim.activityLabel = 'Caminando hacia el destino';
        sim.targetX = waypoints[0]?.x ?? action.worldX;
        sim.targetZ = waypoints[0]?.z ?? safeZ;
        return { ok: true };
      }

      case 'commandSimAtBuilding': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!sim || !b) return { ok: false };
        const def = BUILDING_CATALOG[b.typeId];
        const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
        let activity: SimActivity = 'relaxing';
        let label = `Visitando ${b.name}`;
        let duration = 1.4;
        if (action.preferredAction === 'sleep') { activity = 'sleeping'; label = `Durmiendo en ${b.name}`; duration = 4.5; }
        else if (action.preferredAction === 'eat') { activity = 'eating'; label = `Comiendo en ${b.name}`; duration = 0.8; }
        else if (action.preferredAction === 'shower') { activity = 'showering'; label = `Duchándose en ${b.name}`; duration = 0.6; }
        else if (action.preferredAction === 'work') { activity = 'working'; label = `Trabajando en ${b.name}`; duration = 4.0; }
        else if (action.preferredAction === 'shop') { activity = 'shopping'; label = `Comprando en ${b.name}`; duration = 0.7; }
        else if (action.preferredAction === 'socialize') { activity = 'socializing'; label = `Charlando en ${b.name}`; duration = 1.4; }
        else if (def.category === 'shop') { activity = 'shopping'; label = `Comprando en ${b.name}`; duration = 0.7; }
        else if (def.category === 'industry') { activity = 'working'; label = `Turno en ${b.name}`; duration = 4.0; }
        else if (def.category === 'civic') { activity = 'socializing'; label = `Paseando en ${b.name}`; duration = 1.4; }

        const waypoints = buildBridgeAwareWaypoints(sim.x, sim.z, ent.x, ent.z);
        waypoints.shift();
        this.walkQueues.set(sim.id, {
          waypoints,
          onArrive: { buildingId: b.id, activity, label, duration },
        });
        sim.currentBuildingId = null;
        sim.activity = 'walking';
        sim.activityLabel = `Yendo a ${b.name}`;
        sim.targetX = waypoints[0]?.x ?? ent.x;
        sim.targetZ = waypoints[0]?.z ?? ent.z;
        return { ok: true };
      }

      case 'commandSimSocialize': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const target = this.state.sims.find((s) => s.id === action.targetSimId);
        if (!sim || !target || sim.id === target.id) return { ok: false };
        const waypoints = buildBridgeAwareWaypoints(sim.x, sim.z, target.x + 1.1, target.z + 0.6);
        waypoints.shift();
        this.walkQueues.set(sim.id, {
          waypoints,
          onArrive: { activity: 'socializing', label: `Charlando con ${target.name}`, duration: 1.2, targetSimId: target.id },
        });
        sim.currentBuildingId = null;
        sim.activity = 'walking';
        sim.activityLabel = `Acercándose a ${target.name}`;
        return { ok: true };
      }

      case 'useFurniture': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        const furn = b?.furniture.find((f) => f.id === action.furnitureId);
        if (!sim || !b || !furn) return { ok: false, error: 'Objeto no disponible' };
        const cat = FURNITURE_CATALOG[furn.type];
        const targetPt = localToBuildingWorld(b, furn.localX, furn.localZ);
        const alreadyInside = sim.currentBuildingId === b.id;
        const waypoints = alreadyInside
          ? [{ x: targetPt.x, z: targetPt.z }]
          : buildBridgeAwareWaypoints(sim.x, sim.z, targetPt.x, targetPt.z).slice(1);

        const duration =
          cat.activity === 'sleeping'
            ? 4.0
            : cat.activity === 'coffee'
              ? 0.45
              : cat.activity === 'showering'
                ? 0.6
                : 1.3;

        this.walkQueues.set(sim.id, {
          waypoints,
          onArrive: {
            buildingId: b.id,
            furnitureId: furn.id,
            furnitureType: furn.type,
            activity: cat.activity,
            label: `${cat.actionLabel} (${cat.name.split(' ')[0]})`,
            duration,
          },
        });
        sim.activity = 'walking';
        sim.activityLabel = `Yendo a ${cat.name}`;
        sim.targetX = waypoints[0]?.x ?? targetPt.x;
        sim.targetZ = waypoints[0]?.z ?? targetPt.z;
        return { ok: true };
      }

      case 'socialInteract': {
        const a = this.state.sims.find((s) => s.id === action.simId);
        const b = this.state.sims.find((s) => s.id === action.targetSimId);
        if (!a || !b || a.id === b.id) return { ok: false, error: 'Baski no encontrado' };
        const [linkA, linkB] = ensureSocialLink(a, b);
        const stageA = a.lifeStage ?? getLifeStage(a.age);
        const stageB = b.lifeStage ?? getLifeStage(b.age);
        const areAdults = (stageA === 'adult' || stageA === 'elder') && (stageB === 'adult' || stageB === 'elder');
        const isFamily = linkA.status === 'familia' || a.parentIds?.includes(b.id) || b.parentIds?.includes(a.id);

        // Move Baski A closer to Baski B if far away
        const dist = Math.hypot(a.x - b.x, a.z - b.z);
        if (dist > 3.2 && action.interaction !== 'have_baby') {
          const wps = buildBridgeAwareWaypoints(a.x, a.z, b.x + 0.95, b.z + 0.55).slice(1);
          this.walkQueues.set(a.id, {
            waypoints: wps,
            onArrive: {
              activity: action.interaction === 'flirt' || action.interaction === 'date' ? 'flirting' : 'socializing',
              label:
                action.interaction === 'flirt'
                  ? `Coqueteando con ${b.name}`
                  : `Charlando con ${b.name}`,
              duration: 1.1,
              targetSimId: b.id,
            },
          });
          a.currentBuildingId = null;
          a.activity = 'walking';
          a.activityLabel = `Yendo a ver a ${b.name}`;
        }

        const now = Date.now();
        if (action.interaction === 'chat') {
          linkA.friendship += 12;
          syncLinkStatus(a, b, linkA, linkB);
          a.needs.social = clamp(a.needs.social + 22, 0, 100);
          b.needs.social = clamp(b.needs.social + 18, 0, 100);
          a.skills.charisma = clamp(a.skills.charisma + 0.25, 0, 10);
          a.thought = `Qué buena conversación con ${b.name.split(' ')[0]}.`;
          return {
            ok: true,
            popups: [{ id: uid('pop'), x: b.x, y: 2.7, z: b.z, text: '💬 +Amistad', color: '#38bdf8', createdAt: now }],
          };
        }

        if (action.interaction === 'joke') {
          linkA.friendship += 15;
          syncLinkStatus(a, b, linkA, linkB);
          a.needs.social = clamp(a.needs.social + 18, 0, 100);
          a.needs.fun = clamp(a.needs.fun + 24, 0, 100);
          b.needs.fun = clamp(b.needs.fun + 20, 0, 100);
          a.thought = `¡Nos hemos reído muchísimo con ${b.name.split(' ')[0]}!`;
          return {
            ok: true,
            popups: [{ id: uid('pop'), x: b.x, y: 2.7, z: b.z, text: '😄 ¡Risas!', color: '#4ade80', createdAt: now }],
          };
        }

        if (action.interaction === 'flirt') {
          if (!areAdults || isFamily) {
            return { ok: false, error: 'Solo los Baskis adultos sin parentesco pueden coquetear.' };
          }
          linkA.romance += 18;
          linkA.friendship += 8;
          syncLinkStatus(a, b, linkA, linkB);
          a.needs.fun = clamp(a.needs.fun + 18, 0, 100);
          a.needs.social = clamp(a.needs.social + 18, 0, 100);
          a.thought = `¡Hay chispas con ${b.name.split(' ')[0]}! ♥`;
          b.thought = `${a.name.split(' ')[0]} me cae fenomenal... ♥`;
          return {
            ok: true,
            popups: [{ id: uid('pop'), x: b.x, y: 2.9, z: b.z, text: '♥ +Romance', color: '#f472b6', createdAt: now }],
          };
        }

        if (action.interaction === 'date') {
          if (!areAdults || isFamily) return { ok: false, error: 'No pueden ser pareja.' };
          if (linkA.romance < 45) return { ok: false, error: 'Necesitan al menos 45% de romance (coquetea primero).' };
          linkA.status = 'pareja';
          linkA.romance = Math.max(linkA.romance, 58);
          syncLinkStatus(a, b, linkA, linkB);
          a.thought = `¡${b.name.split(' ')[0]} y yo somos pareja!`;
          return {
            ok: true,
            announcement: `❤️ ${a.name} y ${b.name} ahora son pareja`,
            popups: [{ id: uid('pop'), x: b.x, y: 3.1, z: b.z, text: '❤️ ¡Pareja!', color: '#fb7185', createdAt: now }],
          };
        }

        if (action.interaction === 'marry') {
          if (!areAdults || isFamily) return { ok: false, error: 'No pueden casarse.' };
          if (linkA.romance < 72) return { ok: false, error: 'Necesitan al menos 72% de romance para casarse.' };
          if ((a.spouseId && a.spouseId !== b.id) || (b.spouseId && b.spouseId !== a.id)) {
            return { ok: false, error: 'Uno de los Baskis ya está casado.' };
          }
          linkA.status = 'casado';
          linkA.romance = 100;
          linkA.friendship = Math.max(linkA.friendship, 92);
          a.spouseId = b.id;
          b.spouseId = a.id;
          syncLinkStatus(a, b, linkA, linkB);
          // Move spouse into same home if available
          if (a.homeBuildingId && b.homeBuildingId !== a.homeBuildingId) {
            b.homeBuildingId = a.homeBuildingId;
          } else if (b.homeBuildingId && !a.homeBuildingId) {
            a.homeBuildingId = b.homeBuildingId;
          }
          a.needs.fun = 100;
          a.needs.social = 100;
          b.needs.fun = 100;
          b.needs.social = 100;
          a.thought = `¡Me acabo de casar con ${b.name}! 💍`;
          b.thought = `¡El día más feliz de nuestra vida en BilboSim! 💍`;
          return {
            ok: true,
            announcement: `💍 ¡Boda en ${this.state.townName}! ${a.name} y ${b.name} se han casado`,
            popups: [{ id: uid('pop'), x: b.x, y: 3.3, z: b.z, text: '💍 ¡Recién Casados!', color: '#fbbf24', createdAt: now }],
          };
        }

        if (action.interaction === 'have_baby') {
          if (!areAdults || isFamily) return { ok: false, error: 'Solo parejas adultas pueden tener hijos Baskis.' };
          if (linkA.status !== 'casado' && linkA.romance < 75) {
            return { ok: false, error: 'Necesitan estar casados o tener ≥75% de romance.' };
          }
          if (this.state.sims.length >= 26) {
            return { ok: false, error: 'Límite de población del poblado alcanzado (26 Baskis).' };
          }
          const homeId = a.homeBuildingId ?? b.homeBuildingId ?? this.state.buildings.find((x) => BUILDING_CATALOG[x.typeId].category === 'residential')?.id ?? null;
          const baby = this.spawnChildBaski(a, b, homeId);
          return {
            ok: true,
            meshChanged: true,
            announcement: `👶 ¡Nació ${baby.name}! Hijo/a de ${a.name.split(' ')[0]} y ${b.name.split(' ')[0]}`,
            popups: [{ id: uid('pop'), x: baby.x, y: 3.2, z: baby.z, text: `👶 ¡Nació ${baby.name.split(' ')[0]}!`, color: '#f472b6', createdAt: now }],
          };
        }

        return { ok: false };
      }

      case 'assignSimHome': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!sim || !b) return { ok: false };
        sim.homeBuildingId = b.id;
        return { ok: true };
      }

      case 'assignSimJob': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!sim || !b) return { ok: false };
        const def = BUILDING_CATALOG[b.typeId];
        sim.workBuildingId = b.id;
        sim.roleTitle = def.category === 'industry' ? `Especialista en ${b.name}` : `Comerciante en ${b.name}`;
        sim.salaryPerShift = def.category === 'industry' ? 165 + b.level * 15 : 135 + b.level * 15;
        return { ok: true };
      }

      case 'toggleSimAutonomous': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        if (!sim) return { ok: false };
        sim.autonomous = !sim.autonomous;
        return { ok: true };
      }

      case 'setWeather': {
        this.state.weather = action.weather;
        return { ok: true };
      }

      case 'setTimeOfDay': {
        this.state.timeOfDay = ((action.hour % 24) + 24) % 24;
        return { ok: true };
      }

      case 'setSimSpeed': {
        this.simSpeed = action.speed;
        return { ok: true };
      }

      case 'setTaxRate': {
        this.state.taxRate = clamp(action.rate, 0.05, 0.25);
        return { ok: true };
      }
    }
  }

  public tick(realDtSeconds: number): TickResult {
    const popups: FloatingPopup[] = [];
    const announcements: TickResult['announcements'] = [];
    if (this.simSpeed === 0) return { dayRolled: false, popups, announcements };

    const dt = Math.min(realDtSeconds, 0.5) * this.simSpeed;
    const gameHours = dt / 20;
    const st = this.state;
    const power = computePowerSummaryShared(st.buildings);

    st.timeOfDay += gameHours;
    let dayRolled = false;

    if (st.timeOfDay >= 24) {
      st.timeOfDay -= 24;
      st.day += 1;
      dayRolled = true;

      let upkeep = 0;
      for (const b of st.buildings) {
        const def = BUILDING_CATALOG[b.typeId];
        upkeep += def.upkeepPerDay * (1 + (b.level - 1) * 0.25) + b.hiredNpcWorkers * 38;
      }
      const avgMood =
        st.sims.length > 0 ? Math.round(st.sims.reduce((s, x) => s + x.mood, 0) / st.sims.length) : 75;
      const taxBase =
        st.sims.length * 95 +
        st.buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'shop').length * 140 +
        st.buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'industry').length * 180;
      const taxIncome = Math.round(taxBase * st.taxRate * (0.7 + (avgMood / 100) * 0.5));

      st.dailyStats.taxIncome += taxIncome;
      st.dailyStats.upkeepPaid += Math.round(upkeep);
      st.treasury = Math.round(st.treasury + taxIncome - upkeep);

      st.economyHistory.push({
        day: st.day - 1,
        treasury: st.treasury,
        dailyShopRevenue: Math.round(st.dailyStats.shopRevenue),
        dailyIndustryRevenue: Math.round(st.dailyStats.industryExportRevenue),
        dailyTaxIncome: Math.round(st.dailyStats.taxIncome),
        dailyUpkeep: Math.round(st.dailyStats.upkeepPaid),
        population: st.sims.length,
        happiness: avgMood,
      });
      if (st.economyHistory.length > 20) st.economyHistory.shift();

      for (const b of st.buildings) {
        b.revenueToday = 0;
        b.salesToday = 0;
      }
      announcements.push({
        title: `Día ${st.day} en ${st.townName}`,
        message: `Impuestos +€${taxIncome} · Mantenimiento -€${Math.round(upkeep)} · Tesorería €${st.treasury.toLocaleString('es-ES')}`,
        tone: 'economy',
      });
      st.dailyStats = {
        shopRevenue: 0,
        industryExportRevenue: 0,
        taxIncome: 0,
        upkeepPaid: 0,
        itemsSold: 0,
        goodsProduced: 0,
      };

      // NATURAL BASKI AGING (1 year every 2 in-game days!)
      for (const sim of st.sims) {
        sim.ageProgress = (sim.ageProgress ?? 0) + 0.5;
        if (sim.ageProgress >= 1) {
          sim.ageProgress -= 1;
          const prevStage = sim.lifeStage ?? getLifeStage(sim.age);
          sim.age += 1;
          const nextStage = getLifeStage(sim.age);
          sim.lifeStage = nextStage;

          popups.push({
            id: uid('pop'),
            x: sim.x,
            y: 2.9,
            z: sim.z,
            text: `🎂 ${sim.name.split(' ')[0]} (${sim.age}a)`,
            color: '#fbbf24',
            createdAt: Date.now(),
          });

          if (prevStage !== nextStage) {
            this.worldRevision += 1;
            if (nextStage === 'teen') {
              sim.roleTitle = 'Estudiante Joven';
              announcements.push({
                title: `🎂 ¡${sim.name} ahora es Joven!`,
                message: `Ha crecido y cumple ${sim.age} años.`,
                tone: 'info',
              });
            } else if (nextStage === 'adult') {
              sim.roleTitle = 'Joven Emprendedor';
              announcements.push({
                title: `🎓 ¡${sim.name} ya es Adulto!`,
                message: `Ya puede trabajar en tiendas/fábricas, casarse y formar familia.`,
                tone: 'success',
              });
            } else if (nextStage === 'elder') {
              sim.appearance.hairColor = '#cbd5e1'; // distinguished silver hair!
              sim.roleTitle = 'Sabio del Casco Viejo';
              announcements.push({
                title: `✨ Etapa dorada de ${sim.name}`,
                message: `Cumple ${sim.age} años tras una gran vida en ${st.townName}.`,
                tone: 'info',
              });
            }
          }
        }
      }
    }

    // Industrial production
    const isDayShift = st.timeOfDay >= 6.5 && st.timeOfDay <= 21.5;
    for (const b of st.buildings) {
      if (!b.isOpen) continue;
      const def = BUILDING_CATALOG[b.typeId];
      if (def.category === 'industry' && def.produces && def.produces !== 'energy' && def.productionRatePerHour) {
        const assigned = st.sims.filter((s) => s.workBuildingId === b.id);
        const workingNow = assigned.filter((s) => s.currentBuildingId === b.id && s.activity === 'working').length;
        const staffRatio = clamp(
          (b.hiredNpcWorkers + assigned.length * 0.65 + workingNow * 0.7) / Math.max(1, def.workerSlots),
          0.35,
          1.5,
        );
        const produced =
          def.productionRatePerHour * staffRatio * (1 + (b.level - 1) * 0.45) * power.efficiency * (isDayShift ? 1 : 0.45) * gameHours;
        const maxStock = def.maxStock * b.level;
        b.stock[def.produces] = Math.min(maxStock, b.stock[def.produces] + produced);
        st.dailyStats.goodsProduced += produced;

        if (b.stock[def.produces] >= maxStock * 0.85) {
          b.stock[def.produces] -= 10;
          const hasLog = st.buildings.some((x) => x.typeId === 'logistics_hub' && x.isOpen);
          const val = Math.round(10 * GOOD_META[def.produces].baseValue * (hasLog ? 1.15 : 0.9));
          b.revenueToday += val;
          b.revenueTotal += val;
          st.treasury += val;
          st.dailyStats.industryExportRevenue += val;
          const c = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells);
          popups.push({ id: uid('pop'), x: c.x, y: 5.4, z: c.z, text: `Export +€${val}`, color: '#34d399', createdAt: Date.now() });
        }
      }
    }

    // Deliveries
    this.dispatchCooldown -= dt;
    const completed: typeof st.deliveries = [];
    st.deliveries = st.deliveries.filter((d) => {
      d.progress += 0.085 * dt;
      if (d.progress >= 1) {
        completed.push(d);
        return false;
      }
      return true;
    });
    for (const done of completed) {
      const dest = st.buildings.find((b) => b.id === done.toBuildingId);
      if (dest) {
        const dDef = BUILDING_CATALOG[dest.typeId];
        dest.stock[done.good] = Math.min(dDef.maxStock * dest.level, (dest.stock[done.good] ?? 0) + done.amount);
        const c = getBuildingWorldCenter(dest.gx, dest.gz, dDef.widthCells, dDef.depthCells);
        popups.push({
          id: uid('pop'),
          x: c.x,
          y: 4.5,
          z: c.z,
          text: `+${done.amount} ${GOOD_META[done.good].label.split(' ')[0]}`,
          color: GOOD_META[done.good].color,
          createdAt: Date.now(),
        });
      }
    }

    if (this.dispatchCooldown <= 0 && st.deliveries.length < 5) {
      this.dispatchCooldown = 4.5;
      for (const shop of st.buildings) {
        if (st.deliveries.length >= 5) break;
        const sDef = BUILDING_CATALOG[shop.typeId];
        if (!shop.isOpen || sDef.category !== 'shop' || !sDef.consumes) continue;
        const neededGood = sDef.consumes.find(
          (g) =>
            (shop.stock[g] ?? 0) < sDef.maxStock * shop.level * 0.65 &&
            !st.deliveries.some((d) => d.toBuildingId === shop.id && d.good === g),
        );
        if (!neededGood) continue;
        const supplier = st.buildings.find(
          (b) =>
            b.isOpen &&
            (BUILDING_CATALOG[b.typeId].produces === neededGood || b.typeId === 'logistics_hub') &&
            (b.stock[neededGood] ?? 0) >= 6,
        );
        if (!supplier) continue;
        const qty = Math.min(12, Math.floor(supplier.stock[neededGood]));
        supplier.stock[neededGood] -= qty;
        const supDef = BUILDING_CATALOG[supplier.typeId];
        const fromPt = getBuildingEntranceWorld(supplier.gx, supplier.gz, supDef.widthCells, supDef.depthCells, supplier.rotation);
        const toPt = getBuildingEntranceWorld(shop.gx, shop.gz, sDef.widthCells, sDef.depthCells, shop.rotation);
        st.deliveries.push({
          id: uid('del'),
          fromBuildingId: supplier.id,
          toBuildingId: shop.id,
          good: neededGood,
          amount: qty,
          progress: 0,
          waypoints: buildBridgeAwareWaypoints(fromPt.x, fromPt.z, toPt.x, toPt.z),
          color: GOOD_META[neededGood].color,
        });
      }
    }

    // Ambient shop foot traffic
    this.ambientShopCooldown -= dt;
    if (this.ambientShopCooldown <= 0) {
      this.ambientShopCooldown = 5.5;
      if (st.timeOfDay >= 7.5 && st.timeOfDay <= 22.5) {
        const civicBonus = 1 + st.buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'civic').length * 0.14;
        const popBonus = 0.75 + st.sims.length * 0.15;
        for (const shop of st.buildings) {
          const def = BUILDING_CATALOG[shop.typeId];
          if (!shop.isOpen || def.category !== 'shop' || !def.sells || !def.basePrice) continue;
          const staff = shop.hiredNpcWorkers + st.sims.filter((s) => s.workBuildingId === shop.id).length;
          if (staff <= 0) continue;
          const demandFactor = clamp(1.45 - shop.priceMultiplier * 0.55, 0.35, 1.35);
          const sellChance = clamp(0.32 * demandFactor * civicBonus * popBonus * power.efficiency, 0.1, 0.92);
          if (Math.random() < sellChance) {
            const availGood = def.sells.find((g) => (shop.stock[g] ?? 0) >= 1);
            if (availGood) {
              shop.stock[availGood] -= 1;
              const price = Math.round(def.basePrice * shop.priceMultiplier * (1 + (shop.level - 1) * 0.15));
              shop.revenueToday += price;
              shop.revenueTotal += price;
              shop.salesToday += 1;
              st.treasury += price;
              st.dailyStats.shopRevenue += price;
              st.dailyStats.itemsSold += 1;
              const c = getBuildingWorldCenter(shop.gx, shop.gz, def.widthCells, def.depthCells);
              popups.push({
                id: uid('pop'),
                x: c.x + (Math.random() - 0.5) * 1.8,
                y: 4.1,
                z: c.z + (Math.random() - 0.5) * 1.8,
                text: `+€${price}`,
                color: '#4ade80',
                createdAt: Date.now(),
              });
            }
          }
        }
      }
    }

    // Sims movement, needs, and autonomous AI
    const walkSpeed = 3.8;
    for (const sim of st.sims) {
      const comfortDecay = sim.currentBuildingId ? 0.75 : 1.0;
      sim.needs.hunger = clamp(sim.needs.hunger - 4.0 * gameHours, 0, 100);
      sim.needs.energy = clamp(sim.needs.energy - (sim.activity === 'working' ? 5.2 : 3.1) * gameHours, 0, 100);
      sim.needs.hygiene = clamp(sim.needs.hygiene - 2.3 * gameHours, 0, 100);
      sim.needs.fun = clamp(sim.needs.fun - 2.9 * gameHours, 0, 100);
      sim.needs.social = clamp(sim.needs.social - 2.1 * gameHours, 0, 100);
      sim.needs.comfort = clamp(sim.needs.comfort - 1.9 * comfortDecay * gameHours, 0, 100);

      const wq = this.walkQueues.get(sim.id);
      if (sim.activity === 'walking' && wq) {
        const nextWp = wq.waypoints[0];
        if (!nextWp) {
          this.walkQueues.delete(sim.id);
          const arrival = wq.onArrive;
          if (arrival) {
            sim.activity = arrival.activity;
            sim.activityLabel = arrival.label;
            sim.activityTimer = arrival.duration;
            sim.currentBuildingId = arrival.buildingId ?? null;

            if (arrival.buildingId) {
              const b = st.buildings.find((x) => x.id === arrival.buildingId);
              if (b && BUILDING_CATALOG[b.typeId].hasInterior) {
                const def = BUILDING_CATALOG[b.typeId];
                if (def.category === 'residential') {
                  const chosen =
                    (arrival.furnitureId ? b.furniture.find((f) => f.id === arrival.furnitureId) : null) ??
                    b.furniture.find((f) => FURNITURE_CATALOG[f.type].activity === arrival.activity) ??
                    b.furniture[0];
                  const pt = localToBuildingWorld(b, chosen?.localX ?? 0, chosen?.localZ ?? 0);
                  sim.x = pt.x;
                  sim.z = pt.z;
                  sim.insideHomeSlot = chosen?.id;
                } else if (def.category === 'shop') {
                  // Place Baskis visibly INSIDE the shop behind the panoramic glass!
                  const isStaff = arrival.activity === 'working';
                  const lx = (Math.random() - 0.5) * 3.0;
                  const lz = isStaff ? -1.4 : 1.05 + (Math.random() - 0.5) * 0.6;
                  const pt = localToBuildingWorld(b, lx, lz);
                  sim.x = pt.x;
                  sim.z = pt.z;
                  sim.facing = (b.rotation * Math.PI) / 2 + (isStaff ? 0 : Math.PI);
                } else if (def.category === 'industry') {
                  // Place Baskis visibly INSIDE the factory floor at the machinery benches!
                  const lx = (Math.random() - 0.5) * 3.4;
                  const lz = 0.6 + (Math.random() - 0.5) * 0.8;
                  const pt = localToBuildingWorld(b, lx, lz);
                  sim.x = pt.x;
                  sim.z = pt.z;
                  sim.facing = (b.rotation * Math.PI) / 2 + Math.PI;
                }
              }
            }

            if (arrival.activity === 'shopping' && arrival.buildingId) {
              const shop = st.buildings.find((x) => x.id === arrival.buildingId);
              if (shop && shop.isOpen) {
                const sDef = BUILDING_CATALOG[shop.typeId];
                const g = sDef.sells?.find((x) => (shop.stock[x] ?? 0) >= 1);
                if (g && sDef.basePrice) {
                  const cost = Math.round(sDef.basePrice * shop.priceMultiplier);
                  if (sim.wallet >= cost) {
                    shop.stock[g] -= 1;
                    sim.wallet -= cost;
                    shop.revenueToday += cost;
                    shop.revenueTotal += cost;
                    shop.salesToday += 1;
                    st.treasury += Math.round(cost * 0.85);
                    st.dailyStats.shopRevenue += cost;
                    st.dailyStats.itemsSold += 1;
                    if (sDef.visitorNeedBoost) {
                      for (const [k, v] of Object.entries(sDef.visitorNeedBoost)) {
                        const nk = k as keyof Sim['needs'];
                        sim.needs[nk] = clamp(sim.needs[nk] + (v ?? 0), 0, 100);
                      }
                    }
                    sim.thought = `¡Gran compra en ${shop.name}!`;
                    const c = getBuildingWorldCenter(shop.gx, shop.gz, sDef.widthCells, sDef.depthCells);
                    popups.push({
                      id: uid('pop'),
                      x: c.x,
                      y: 4.3,
                      z: c.z,
                      text: `${sim.name.split(' ')[0]} -€${cost}`,
                      color: '#38bdf8',
                      createdAt: Date.now(),
                    });
                  }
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
            wq.waypoints.shift();
          } else {
            sim.x += (dx / dist) * step;
            sim.z += (dz / dist) * step;
            sim.facing = Math.atan2(dx, dz);
          }
          sim.targetX = nextWp.x;
          sim.targetZ = nextWp.z;
        }
      } else if (sim.activity !== 'idle') {
        sim.activityTimer -= gameHours;
        const b = sim.currentBuildingId ? st.buildings.find((x) => x.id === sim.currentBuildingId) : undefined;
        const furnBonus = b
          ? 1 + Math.min(0.8, b.furniture.reduce((acc, f) => acc + FURNITURE_CATALOG[f.type].comfortBonus, 0) / 100)
          : 1;

        if (sim.activity === 'sleeping') {
          sim.needs.energy = clamp(sim.needs.energy + 28 * furnBonus * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 14 * furnBonus * gameHours, 0, 100);
          if (sim.needs.energy >= 98) sim.activityTimer = 0;
        } else if (sim.activity === 'coffee') {
          sim.needs.energy = clamp(sim.needs.energy + 44 * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 18 * gameHours, 0, 100);
          sim.thought = '¡Qué rico espresso recién hecho!';
        } else if (sim.activity === 'eating') {
          sim.needs.hunger = clamp(sim.needs.hunger + 48 * furnBonus * gameHours, 0, 100);
          sim.skills.culinary = clamp(sim.skills.culinary + 0.2 * gameHours, 0, 10);
          if (sim.needs.hunger >= 98) sim.activityTimer = 0;
        } else if (sim.activity === 'showering') {
          sim.needs.hygiene = clamp(sim.needs.hygiene + 65 * furnBonus * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 18 * furnBonus * gameHours, 0, 100);
          if (sim.needs.hygiene >= 99) sim.activityTimer = 0;
        } else if (sim.activity === 'relaxing' || sim.activity === 'reading') {
          sim.needs.fun = clamp(sim.needs.fun + 28 * furnBonus * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 24 * furnBonus * gameHours, 0, 100);
          if (sim.activity === 'reading') sim.skills.engineering = clamp(sim.skills.engineering + 0.25 * gameHours, 0, 10);
        } else if (sim.activity === 'gaming') {
          sim.needs.fun = clamp(sim.needs.fun + 44 * furnBonus * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 15 * gameHours, 0, 100);
          sim.skills.engineering = clamp(sim.skills.engineering + 0.2 * gameHours, 0, 10);
          sim.thought = '¡Menuda partida en el PC Gaming!';
        } else if (sim.activity === 'painting') {
          sim.needs.fun = clamp(sim.needs.fun + 30 * furnBonus * gameHours, 0, 100);
          sim.skills.charisma = clamp(sim.skills.charisma + 0.25 * gameHours, 0, 10);
          sim.thought = 'Pintando un lienzo de La Ría...';
        } else if (sim.activity === 'playing_music') {
          sim.needs.fun = clamp(sim.needs.fun + 34 * furnBonus * gameHours, 0, 100);
          sim.skills.charisma = clamp(sim.skills.charisma + 0.35 * gameHours, 0, 10);
          sim.thought = '¡Tocando unos acordes con la guitarra!';
        } else if (sim.activity === 'exercising') {
          sim.needs.fun = clamp(sim.needs.fun + 30 * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 16 * gameHours, 0, 100);
          sim.needs.hygiene = clamp(sim.needs.hygiene - 6 * gameHours, 0, 100);
          sim.thought = '¡Entrenamiento cardio a tope!';
        } else if (sim.activity === 'working') {
          sim.wallet += (sim.salaryPerShift / 4) * gameHours;
        } else if (sim.activity === 'socializing' || sim.activity === 'flirting') {
          sim.needs.social = clamp(sim.needs.social + 32 * gameHours, 0, 100);
          sim.needs.fun = clamp(sim.needs.fun + 24 * gameHours, 0, 100);
          const nearby = st.sims.find((o) => o.id !== sim.id && Math.hypot(o.x - sim.x, o.z - sim.z) < 7);
          if (nearby) {
            const [la, lb] = ensureSocialLink(sim, nearby);
            la.friendship += 10 * gameHours;
            if (sim.activity === 'flirting') la.romance += 14 * gameHours;
            syncLinkStatus(sim, nearby, la, lb);
          }
        }

        if (sim.activityTimer <= 0) {
          // Selling a finished painting earns euros!
          if (sim.activity === 'painting') {
            const artPrice = 45 + Math.round(sim.skills.charisma * 8);
            sim.wallet += artPrice;
            popups.push({
              id: uid('pop'),
              x: sim.x,
              y: 2.8,
              z: sim.z,
              text: `🎨 Cuadro +€${artPrice}`,
              color: '#fbbf24',
              createdAt: Date.now(),
            });
          }
          if (b && BUILDING_CATALOG[b.typeId].category !== 'residential') {
            const def = BUILDING_CATALOG[b.typeId];
            const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
            sim.x = ent.x + (Math.random() - 0.5) * 1.4;
            sim.z = ent.z + (Math.random() - 0.5) * 1.4;
            sim.currentBuildingId = null;
          } else if (b && sim.activity !== 'sleeping') {
            // Stay cozy inside home after using a home object, or step out when walking elsewhere
            sim.insideHomeSlot = undefined;
          } else {
            sim.currentBuildingId = null;
          }
          sim.activity = 'idle';
          sim.activityLabel = 'Libre';
        }
      } else if (sim.autonomous || !sim.ownerPlayerId) {
        // FULL AUTONOMOUS LIFE FOR NON-HUMAN / NPC BASKIS (AND AUTONOMOUS PLAYABLE BASKIS)
        const stage = sim.lifeStage ?? getLifeStage(sim.age);
        const home = st.buildings.find((b) => b.id === sim.homeBuildingId);
        const work = stage === 'adult' ? st.buildings.find((b) => b.id === sim.workBuildingId && b.isOpen) : undefined;
        const shops = st.buildings.filter((b) => b.isOpen && BUILDING_CATALOG[b.typeId].category === 'shop');
        const plazas = st.buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'civic');

        const go = (b: Building, act: SimActivity, lbl: string, dur: number, furnId?: string) => {
          const def = BUILDING_CATALOG[b.typeId];
          const targetPt =
            furnId && b.furniture.find((f) => f.id === furnId)
              ? (() => {
                  const f = b.furniture.find((x) => x.id === furnId)!;
                  return localToBuildingWorld(b, f.localX, f.localZ);
                })()
              : getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
          const wps =
            sim.currentBuildingId === b.id
              ? [targetPt]
              : buildBridgeAwareWaypoints(sim.x, sim.z, targetPt.x, targetPt.z).slice(1);
          this.walkQueues.set(sim.id, {
            waypoints: wps,
            onArrive: { buildingId: b.id, furnitureId: furnId, activity: act, label: lbl, duration: dur },
          });
          sim.activity = 'walking';
          sim.activityLabel = `Yendo a ${b.name}`;
        };

        if (sim.needs.energy < 30 || st.timeOfDay >= 22.5 || st.timeOfDay < 6.0) {
          if (home && sim.needs.energy < 85) {
            const bed = home.furniture.find((f) => f.type === 'bed');
            go(home, 'sleeping', `Durmiendo en ${home.name}`, 4.5, bed?.id);
          }
        } else if (sim.needs.hygiene < 38 && home) {
          const bath = home.furniture.find((f) => f.type === 'jacuzzi' || f.type === 'shower');
          go(home, 'showering', bath?.type === 'jacuzzi' ? 'En el Jacuzzi' : `Duchándose en ${home.name}`, 0.65, bath?.id);
        } else if (sim.needs.hunger < 48) {
          const foodShop = stage !== 'child' ? shops.find((s) => (s.stock.food ?? 0) >= 1 && sim.wallet >= 25) : undefined;
          if (foodShop && Math.random() < 0.65) {
            go(foodShop, 'shopping', `Comprando en ${foodShop.name}`, 0.8);
          } else if (home) {
            const k = home.furniture.find((f) => f.type === 'kitchen');
            go(home, 'eating', `Cocinando en ${home.name}`, 0.85, k?.id);
          }
        } else if (work && st.timeOfDay >= 8.5 && st.timeOfDay <= 16.5 && sim.needs.energy > 38) {
          go(work, 'working', `Trabajando en ${work.name}`, 3.5);
        } else if (sim.needs.social < 62 || (st.timeOfDay >= 17.5 && st.timeOfDay <= 21.5 && Math.random() < 0.25)) {
          // Autonomous socializing, romance, weddings & families among NPC Baskis!
          const peer = st.sims.find((o) => {
            if (o.id === sim.id) return false;
            const oStage = o.lifeStage ?? getLifeStage(o.age);
            return stage === 'child' ? oStage === 'child' || sim.parentIds?.includes(o.id) : oStage !== 'child';
          });
          if (peer && Math.random() < 0.55) {
            const [la, lb] = ensureSocialLink(sim, peer);
            const peerStage = peer.lifeStage ?? getLifeStage(peer.age);
            const canRomance =
              (stage === 'adult' || stage === 'elder') &&
              (peerStage === 'adult' || peerStage === 'elder') &&
              la.status !== 'familia' &&
              (!sim.spouseId || sim.spouseId === peer.id) &&
              (!peer.spouseId || peer.spouseId === sim.id);

            if (canRomance && la.status === 'pareja' && la.romance >= 82 && !sim.spouseId && !peer.spouseId) {
              // Autonomous NPC wedding!
              const res = this.applyAction({ type: 'socialInteract', simId: sim.id, targetSimId: peer.id, interaction: 'marry' });
              if (res.popups) popups.push(...res.popups);
              if (res.announcement) announcements.push({ title: '¡Boda en el poblado!', message: res.announcement, tone: 'success' });
            } else if (
              canRomance &&
              la.status === 'casado' &&
              st.sims.length < 18 &&
              (sim.childrenIds?.length ?? 0) < 2 &&
              Math.random() < 0.08
            ) {
              // Autonomous NPC baby Baski!
              const res = this.applyAction({ type: 'socialInteract', simId: sim.id, targetSimId: peer.id, interaction: 'have_baby' });
              if (res.popups) popups.push(...res.popups);
              if (res.announcement) announcements.push({ title: '¡Nuevo Baski en camino!', message: res.announcement, tone: 'success' });
            } else if (canRomance && la.friendship >= 40 && Math.random() < 0.5) {
              // Autonomous flirt / date
              const nextAct = la.romance >= 50 && la.status !== 'pareja' && la.status !== 'casado' ? 'date' : 'flirt';
              const res = this.applyAction({ type: 'socialInteract', simId: sim.id, targetSimId: peer.id, interaction: nextAct });
              if (res.popups) popups.push(...res.popups);
              if (res.announcement) announcements.push({ title: '¡Amor en La Ría!', message: res.announcement, tone: 'info' });
            } else {
              // Walk over & chat!
              const res = this.applyAction({ type: 'socialInteract', simId: sim.id, targetSimId: peer.id, interaction: 'chat' });
              if (res.popups) popups.push(...res.popups);
            }
          } else if (plazas.length > 0 && Math.random() < 0.5) {
            go(plazas[0], 'socializing', `Paseando por ${plazas[0].name}`, 1.4);
          } else if (shops.length > 0 && stage !== 'child') {
            const pickShop = shops[Math.floor(Math.random() * shops.length)];
            go(pickShop, 'shopping', `De compras en ${pickShop.name}`, 0.85);
          }
        } else if (home && home.furniture.length > 0 && Math.random() < 0.35) {
          // Autonomously use fun objects around the house!
          const funObjs = home.furniture.filter((f) =>
            ['coffee_bar', 'tv_desk', 'gaming_pc', 'bookshelf', 'easel', 'guitar', 'treadmill', 'sofa', 'fireplace'].includes(f.type),
          );
          const pickObj = funObjs.length > 0 ? funObjs[Math.floor(Math.random() * funObjs.length)] : home.furniture[0];
          const cat = FURNITURE_CATALOG[pickObj.type];
          go(home, cat.activity, `${cat.actionLabel} en ${home.name}`, 1.25, pickObj.id);
        }
      }

      sim.mood = computeMood(sim.needs);
    }

    return { dayRolled, popups, announcements };
  }

  private spawnChildBaski(parentA: Sim, parentB: Sim, homeBuildingId: string | null): Sim {
    const childFirstNames = ['Naia', 'Markel', 'June', 'Danel', 'Izaro', 'Luka', 'Nahia', 'Julen', 'Maddi', 'Ekaitz'];
    const first = childFirstNames[Math.floor(Math.random() * childFirstNames.length)];
    const lastA = parentA.name.split(' ')[1] || parentA.name.split(' ')[0];
    const lastB = parentB.name.split(' ')[1] || '';
    const fullName = `${first} ${lastA}${lastB && lastB !== lastA ? ` ${lastB.slice(0, 1)}.` : ''}`;

    const home = homeBuildingId ? this.state.buildings.find((b) => b.id === homeBuildingId) : undefined;
    const hasCrib = Boolean(home?.furniture.some((f) => f.type === 'crib'));
    const spawnPt = home
      ? localToBuildingWorld(home, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.4)
      : { x: parentA.x + 0.8, z: parentA.z + 0.8 };

    const styles: Sim['appearance']['hairStyle'][] = ['short', 'bob', 'curly', 'wavy'];
    const baby: Sim = {
      id: uid('child'),
      name: fullName,
      roleTitle: 'Niño/a Baski',
      age: 1,
      lifeStage: 'child',
      ageProgress: 0,
      isPlayable: true,
      wallet: 50,
      homeBuildingId,
      workBuildingId: null,
      salaryPerShift: 0,
      x: spawnPt.x,
      z: spawnPt.z,
      targetX: spawnPt.x,
      targetZ: spawnPt.z,
      facing: 0,
      currentBuildingId: home?.id ?? null,
      activity: 'idle',
      activityLabel: 'Jugando en casa',
      activityTimer: 0,
      needs: {
        energy: hasCrib ? 100 : 88,
        hunger: 92,
        hygiene: 96,
        fun: hasCrib ? 100 : 86,
        social: 95,
        comfort: hasCrib ? 100 : 88,
      },
      skills: { culinary: 0, commerce: 0, engineering: 0, charisma: 1 },
      appearance: {
        skinColor: Math.random() < 0.5 ? parentA.appearance.skinColor : parentB.appearance.skinColor,
        hairColor: Math.random() < 0.5 ? parentA.appearance.hairColor : parentB.appearance.hairColor,
        eyeColor: Math.random() < 0.5 ? parentA.appearance.eyeColor : parentB.appearance.eyeColor,
        shirtColor: SHIRTS[Math.floor(Math.random() * SHIRTS.length)],
        pantsColor: '#334155',
        accentColor: '#fbbf24',
        heightScale: 1.0,
        buildScale: 0.96,
        hairStyle: styles[Math.floor(Math.random() * styles.length)],
        hat: 'none',
        glasses: 'none',
        topStyle: 'tshirt',
      },
      trait: Math.random() < 0.5 ? (parentA.trait ?? 'sociable') : (parentB.trait ?? 'creativo'),
      relationships: { [parentA.id]: 95, [parentB.id]: 95 },
      socialLinks: {
        [parentA.id]: { friendship: 95, romance: 0, status: 'familia' },
        [parentB.id]: { friendship: 95, romance: 0, status: 'familia' },
      },
      parentIds: [parentA.id, parentB.id],
      childrenIds: [],
      thought: '¡Gugu gaga! ¡Qué bonita es mi familia en BilboSim!',
      mood: hasCrib ? 98 : 90,
      autonomous: true,
    };

    // Link family symmetrically on both parents
    [parentA, parentB].forEach((p) => {
      if (!p.childrenIds) p.childrenIds = [];
      p.childrenIds.push(baby.id);
      if (!p.socialLinks) p.socialLinks = {};
      p.socialLinks[baby.id] = { friendship: 95, romance: 0, status: 'familia' };
      p.relationships[baby.id] = 95;
    });

    this.state.sims.push(baby);
    this.worldRevision += 1;
    return baby;
  }
}
