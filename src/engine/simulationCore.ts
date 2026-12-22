import {
  BaskiCustomProfile,
  Building,
  BuildingTypeId,
  ChronicleEvent,
  DeathCause,
  EconomicCycle,
  EmergencyVehicleState,
  FloatingPopup,
  FurnitureType,
  GameStateData,
  GoodType,
  HouseParty,
  LifeStage,
  MunicipalPolicies,
  PetItem,
  RelationshipLink,
  SchoolBusState,
  SchoolBusStop,
  Sim,
  SimActivity,
  SkillKey,
  WorldHazardEffect,
} from '../types/game';
import { ClientAction } from '../types/multiplayer';
import {
  CAREER_RANKS,
  MILESTONE_BY_ID,
  evaluateMilestone,
  getJobSkillForBuilding,
} from '../data/aspirations';
import {
  ARCH_CATALOG,
  BUILDING_CATALOG,
  CELL_SIZE,
  ECONOMIC_CYCLE_META,
  FLOOR_MATERIALS,
  FURNITURE_CATALOG,
  GOOD_META,
  GRID_MAX_X,
  GRID_MAX_Z,
  GRID_MIN_X,
  GRID_MIN_Z,
  INTERIOR_WALL_MARGIN,
  MAP_SECTORS,
  MUNICIPAL_POLICY_META,
  PET_ADOPTION_COST,
  SEASON_META,
  SKILL_META,
  VEHICLE_CATALOG,
  WALL_PAINTS,
  canPlaceArchElementAt,
  canPlaceFurnitureAt,
  createDefaultTownEconomy,
  createZeroSkills,
  findFreeFurnitureSpot,
  getActiveBridgeXs,
  getArchHalfExtents,
  getBuildingEntranceWorld,
  getBuildingWorldCenter,
  getBusinessPurchasePrice,
  getExtraSectorsDailyTax,
  getFurnitureHalfExtents,
  getFurnitureInteractionSpot,
  getFurnitureMountPose,
  getHouseDailyRent,
  getHouseInteriorSize,
  getHouseNextExpansion,
  getHousePurchasePrice,
  getRotatedFootprint,
  getSeasonForDay,
  getSecondFloorCost,
  getSectorGridBounds,
  getSectorKey,
  getSectorPurchaseCost,
  getSimSkillValue,
  getUnlockedWorldBounds,
  isAsteNagusiaActive,
  isBuiltInRoadCell,
  isCellInUnlockedSectors,
  isRiverOrQuayCell,
  isSectorAdjacentToUnlocked,
  normalizeUnlockedSectors,
  parseSectorKey,
  snapArchElementPlacement,
} from '../data/catalog';

let uidSeq = 1;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${uidSeq++}`;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const SIM_RADIUS = 0.36;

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

function getOccupiedCells(
  gx: number,
  gz: number,
  w: number,
  d: number,
  rotation: 0 | 1 | 2 | 3 = 0,
) {
  const fp = getRotatedFootprint({ widthCells: w, depthCells: d }, rotation);
  const out: Array<{ gx: number; gz: number }> = [];
  for (let dx = 0; dx < fp.widthCells; dx++) {
    for (let dz = 0; dz < fp.depthCells; dz++) {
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
  unlockedSectors?: string[],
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
  const bridges = getActiveBridgeXs(unlockedSectors);
  let bridgeX = bridges[0];
  let bestDist = Math.abs(midX - bridgeX);
  for (const bx of bridges) {
    const d = Math.abs(midX - bx);
    if (d < bestDist) {
      bestDist = d;
      bridgeX = bx;
    }
  }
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

export function computePowerSummaryShared(buildings: Building[], greenEnergyBonus = false) {
  let generated = 0;
  let consumed = 0;
  for (const b of buildings) {
    if (!b.isOpen) continue;
    const def = BUILDING_CATALOG[b.typeId];
    if (def.powerDelta > 0) {
      const bonus = greenEnergyBonus ? 1.22 : 1.0;
      generated += def.powerDelta * (1 + (b.level - 1) * 0.35) * bonus;
    } else if (def.powerDelta < 0) consumed += Math.abs(def.powerDelta) * (1 + (b.level - 1) * 0.2);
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

export function getLifeStage(age: number): LifeStage {
  if (age < 12) return 'child';
  if (age < 18) return 'teen';
  if (age >= 63) return 'elder';
  return 'adult';
}

export function isSchoolAge(sim: Sim): boolean {
  return sim.age >= 4 && sim.age < 18;
}

/** Finds the closest road curb point in front of a building for the School Bus to stop neatly on the street */
function getBuildingCurbPoint(
  b: Building,
  buildings: Building[],
  unlockedSectors?: string[],
): { x: number; z: number } {
  const def = BUILDING_CATALOG[b.typeId];
  const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
  const baseGx = Math.round(ent.x / CELL_SIZE);
  const baseGz = Math.round(ent.z / CELL_SIZE);
  const roadTiles = new Set(
    buildings.filter((x) => x.typeId === 'road_tile').map((x) => `${x.gx},${x.gz}`),
  );

  let best: { x: number; z: number; dist: number } | null = null;
  for (let dz = -7; dz <= 7; dz++) {
    for (let dx = -7; dx <= 7; dx++) {
      const gx = baseGx + dx;
      const gz = baseGz + dz;
      // Never pick a mid-river bridge cell as a building stop
      if (gz >= 1 && gz <= 3) continue;
      if (!isBuiltInRoadCell(gx, gz, unlockedSectors) && !roadTiles.has(`${gx},${gz}`)) continue;
      const wx = gx * CELL_SIZE;
      const wz = gz * CELL_SIZE;
      const d = Math.hypot(wx - ent.x, wz - ent.z);
      if (!best || d < best.dist) {
        best = { x: wx, z: wz, dist: d };
      }
    }
  }
  if (best) return { x: best.x, z: best.z };
  return ent;
}

/** Road-following grid A* so the 3D School Bus drives smoothly along real avenues & bridges! */
function buildRoadWaypoints(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  buildings: Building[],
  unlockedSectors?: string[],
): Array<{ x: number; z: number }> {
  if (Math.hypot(toX - fromX, toZ - fromZ) < 1.5) {
    return [{ x: fromX, z: fromZ }, { x: toX, z: toZ }];
  }
  const wb = getUnlockedWorldBounds(unlockedSectors);
  const minGx = Math.round((wb.minX + CELL_SIZE / 2) / CELL_SIZE);
  const maxGx = Math.round((wb.maxX - CELL_SIZE / 2) / CELL_SIZE);
  const minGz = Math.round((wb.minZ + CELL_SIZE / 2) / CELL_SIZE);
  const maxGz = Math.round((wb.maxZ - CELL_SIZE / 2) / CELL_SIZE);
  const cols = maxGx - minGx + 1;
  const rows = maxGz - minGz + 1;

  const toC = (gx: number) => clamp(gx - minGx, 0, cols - 1);
  const toR = (gz: number) => clamp(gz - minGz, 0, rows - 1);
  const sc = toC(Math.round(fromX / CELL_SIZE));
  const sr = toR(Math.round(fromZ / CELL_SIZE));
  const gc = toC(Math.round(toX / CELL_SIZE));
  const gr = toR(Math.round(toZ / CELL_SIZE));

  const roadTiles = new Set(
    buildings.filter((x) => x.typeId === 'road_tile').map((x) => `${x.gx},${x.gz}`),
  );
  const startIdx = sr * cols + sc;
  const goalIdx = gr * cols + gc;

  const cellStepCost = (c: number, r: number): number => {
    const gx = minGx + c;
    const gz = minGz + r;
    const isRoad = isBuiltInRoadCell(gx, gz, unlockedSectors) || roadTiles.has(`${gx},${gz}`);
    if (isRoad) return 1;
    if (isRiverOrQuayCell(gx, gz)) return 1e6; // never drive into river water!
    return 250; // strictly prefer paved roads; never cut across grass!
  };

  const gScore = new Map<number, number>();
  const parent = new Map<number, number>();
  const closed = new Set<number>();
  const open: number[] = [startIdx];
  gScore.set(startIdx, 0);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  let found = false;
  let expansions = 0;
  while (open.length > 0 && expansions < 4500) {
    expansions++;
    let bestI = 0;
    let bestF = 1e9;
    for (let i = 0; i < open.length; i++) {
      const idx = open[i];
      const r = Math.floor(idx / cols);
      const c = idx - r * cols;
      const f = (gScore.get(idx) ?? 1e9) + Math.abs(gc - c) + Math.abs(gr - r);
      if (f < bestF) {
        bestF = f;
        bestI = i;
      }
    }
    const cur = open.splice(bestI, 1)[0];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    const cr = Math.floor(cur / cols);
    const cc = cur - cr * cols;
    for (const [dc, dr] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = nr * cols + nc;
      if (closed.has(nIdx)) continue;
      const scost = cellStepCost(nc, nr);
      if (scost >= 1e5) continue;
      const tent = (gScore.get(cur) ?? 1e9) + scost;
      if (tent < (gScore.get(nIdx) ?? 1e9)) {
        gScore.set(nIdx, tent);
        parent.set(nIdx, cur);
        open.push(nIdx);
      }
    }
  }

  if (!found) {
    return buildBridgeAwareWaypoints(fromX, fromZ, toX, toZ, unlockedSectors);
  }

  const raw: Array<{ x: number; z: number }> = [];
  let trace: number | undefined = goalIdx;
  while (trace !== undefined) {
    const r = Math.floor(trace / cols);
    const c = trace - r * cols;
    raw.push({ x: (minGx + c) * CELL_SIZE, z: (minGz + r) * CELL_SIZE });
    if (trace === startIdx) break;
    trace = parent.get(trace);
  }
  raw.reverse();
  if (raw.length > 0) {
    raw[0] = { x: fromX, z: fromZ };
    raw[raw.length - 1] = { x: toX, z: toZ };
  }

  // Compress collinear waypoints so multiplayer payload stays super lightweight
  const simplified: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    if (i === 0 || i === raw.length - 1) {
      simplified.push(p);
      continue;
    }
    const prev = simplified[simplified.length - 1];
    const next = raw[i + 1];
    const sameX = Math.abs(prev.x - p.x) < 0.05 && Math.abs(p.x - next.x) < 0.05;
    const sameZ = Math.abs(prev.z - p.z) < 0.05 && Math.abs(p.z - next.z) < 0.05;
    if (!sameX && !sameZ) {
      simplified.push(p);
    }
  }
  return simplified.length >= 2 ? simplified : [{ x: fromX, z: fromZ }, { x: toX, z: toZ }];
}

function polylineLength(pts: Array<{ x: number; z: number }>): number {
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
  }
  return total;
}

function sampleRoadPolyline(
  pts: Array<{ x: number; z: number }>,
  t: number,
): { x: number; z: number; yaw: number } {
  if (pts.length === 0) return { x: 0, z: 0, yaw: 0 };
  if (pts.length === 1) return { x: pts[0].x, z: pts[0].z, yaw: 0 };
  const totalLen = polylineLength(pts);
  if (totalLen < 0.001) return { x: pts[0].x, z: pts[0].z, yaw: 0 };
  const target = clamp(t, 0, 1) * totalLen;
  let accum = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (accum + seg >= target || i === pts.length - 2) {
      const localT = seg > 0.0001 ? clamp((target - accum) / seg, 0, 1) : 0;
      return {
        x: a.x + (b.x - a.x) * localT,
        z: a.z + (b.z - a.z) * localT,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
      };
    }
    accum += seg;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, z: last.z, yaw: 0 };
}

/** Classroom desk seat positions inside the 3D School cutaway interior (6 student desks + teacher podium) */
const SCHOOL_DESK_SPOTS: Array<{ localX: number; localZ: number }> = [
  { localX: -2.8, localZ: -0.4 },
  { localX: 0, localZ: -0.4 },
  { localX: 2.8, localZ: -0.4 },
  { localX: -2.8, localZ: 1.9 },
  { localX: 0, localZ: 1.9 },
  { localX: 2.8, localZ: 1.9 },
];

function rollNaturalLifespan(currentAge: number): number {
  return Math.max(currentAge + 2, 78 + Math.floor(Math.random() * 13)); // 78..90 base years
}

function applyAgeHairGreying(sim: Sim): boolean {
  if (!sim.originalHairColor) {
    sim.originalHairColor = sim.appearance.hairColor;
  }
  let nextHair = sim.appearance.hairColor;
  if (sim.age >= 75) {
    nextHair = '#e2e8f0'; // distinguished snow-white
  } else if (sim.age >= 64) {
    nextHair = '#94a3b8'; // silver-grey elder
  } else if (sim.age >= 56 && sim.appearance.hairColor === sim.originalHairColor) {
    nextHair = '#64748b'; // beginning salt-and-pepper greying
  }
  if (nextHair !== sim.appearance.hairColor) {
    sim.appearance.hairColor = nextHair;
    return true;
  }
  return false;
}

function localToBuildingWorld(
  b: Building,
  localX: number,
  localZ: number,
): { x: number; z: number } {
  const def = BUILDING_CATALOG[b.typeId];
  const center = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
  const angle = (b.rotation * Math.PI) / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: center.x + localX * cos + localZ * sin,
    z: center.z - localX * sin + localZ * cos,
  };
}

function worldToBuildingLocal(
  b: Building,
  worldX: number,
  worldZ: number,
): { localX: number; localZ: number } {
  const def = BUILDING_CATALOG[b.typeId];
  const center = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
  const dx = worldX - center.x;
  const dz = worldZ - center.z;
  const angle = (b.rotation * Math.PI) / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    localX: dx * cos - dz * sin,
    localZ: dx * sin + dz * cos,
  };
}

interface AABB2D {
  cx: number;
  cz: number;
  hw: number;
  hd: number;
}

function segmentIntersectsAABB(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  box: AABB2D,
): boolean {
  const minX = box.cx - box.hw;
  const maxX = box.cx + box.hw;
  const minZ = box.cz - box.hd;
  const maxZ = box.cz + box.hd;
  const dx = x2 - x1;
  const dz = z2 - z1;
  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (x1 < minX || x1 > maxX) return false;
  } else {
    let tx1 = (minX - x1) / dx;
    let tx2 = (maxX - x1) / dx;
    if (tx1 > tx2) [tx1, tx2] = [tx2, tx1];
    tmin = Math.max(tmin, tx1);
    tmax = Math.min(tmax, tx2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (z1 < minZ || z1 > maxZ) return false;
  } else {
    let tz1 = (minZ - z1) / dz;
    let tz2 = (maxZ - z1) / dz;
    if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];
    tmin = Math.max(tmin, tz1);
    tmax = Math.min(tmax, tz2);
    if (tmin > tmax) return false;
  }

  return true;
}

function getOutdoorSolidBoxes(buildings: Building[], ignoreBuildingId?: string | null): AABB2D[] {
  const boxes: AABB2D[] = [];
  for (const b of buildings) {
    if (ignoreBuildingId && b.id === ignoreBuildingId) continue;
    const def = BUILDING_CATALOG[b.typeId];
    if (def.typeId === 'road_tile' || (def.category === 'civic' && !def.hasInterior)) continue;
    const center = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
    if (def.category === 'residential') {
      // Residential solid box matches actual current house walls (leaving the surrounding garden walkable!)
      const { innerW, innerD } = getHouseInteriorSize(b);
      const rotated = b.rotation === 1 || b.rotation === 3;
      const wallW = rotated ? innerD : innerW;
      const wallD = rotated ? innerW : innerD;
      boxes.push({
        cx: center.x,
        cz: center.z,
        hw: (wallW + 0.15) / 2 + SIM_RADIUS,
        hd: (wallD + 0.15) / 2 + SIM_RADIUS,
      });
    } else {
      // Non-residential exterior wall dimensions using rotated footprint!
      const fp = getRotatedFootprint(def, b.rotation);
      boxes.push({
        cx: center.x,
        cz: center.z,
        hw: (fp.widthCells * CELL_SIZE - 0.9) / 2 + SIM_RADIUS,
        hd: (fp.depthCells * CELL_SIZE - 0.9) / 2 + SIM_RADIUS,
      });
    }
  }
  return boxes;
}

function isWaterBlocked(x: number, z: number, unlockedSectors?: string[]): boolean {
  if (z > 2.2 && z < 13.8) {
    const bridges = getActiveBridgeXs(unlockedSectors);
    return !bridges.some((bx) => Math.abs(x - bx) <= 2.55);
  }
  return false;
}

/** Pushes a Baski cleanly outside solid buildings and river water so they never clip through objects outdoors */
function resolveOutdoorCollision(
  buildings: Building[],
  x: number,
  z: number,
  ignoreBuildingId?: string | null,
  unlockedSectors?: string[],
): { x: number; z: number } {
  const wb = getUnlockedWorldBounds(unlockedSectors);
  let rx = clamp(x, wb.minX + 1.5, wb.maxX - 1.5);
  let rz = clamp(z, wb.minZ + 1.5, wb.maxZ - 1.5);

  if (isWaterBlocked(rx, rz, unlockedSectors)) {
    rz = rz < 8 ? 2.1 : 13.9;
  }

  const boxes = getOutdoorSolidBoxes(buildings, ignoreBuildingId);
  for (let pass = 0; pass < 2; pass++) {
    for (const box of boxes) {
      const dx = rx - box.cx;
      const dz = rz - box.cz;
      const penX = box.hw - Math.abs(dx);
      const penZ = box.hd - Math.abs(dz);
      if (penX > 0 && penZ > 0) {
        if (penX < penZ) {
          rx += dx >= 0 ? penX + 0.02 : -(penX + 0.02);
        } else {
          rz += dz >= 0 ? penZ + 0.02 : -(penZ + 0.02);
        }
      }
    }
  }
  return { x: rx, z: rz };
}

/** Pushes a Baski cleanly inside house walls and outside every furniture object indoors */
function resolveIndoorCollision(
  b: Building,
  worldX: number,
  worldZ: number,
  floor: 0 | 1 = 0,
): { x: number; z: number } {
  const { innerW, innerD } = getHouseInteriorSize(b);
  const maxX = innerW / 2 - INTERIOR_WALL_MARGIN - SIM_RADIUS;
  const maxZ = innerD / 2 - INTERIOR_WALL_MARGIN - SIM_RADIUS;
  const loc = worldToBuildingLocal(b, worldX, worldZ);
  let lx = clamp(loc.localX, -maxX, maxX);
  let lz = clamp(loc.localZ, -maxZ, maxZ);

  for (let pass = 0; pass < 3; pass++) {
    for (const f of b.furniture) {
      if ((f.floor ?? 0) !== floor) continue;
      const ext = getFurnitureHalfExtents(f.type, f.rotation);
      const hw = ext.halfW + SIM_RADIUS;
      const hd = ext.halfD + SIM_RADIUS;
      const dx = lx - f.localX;
      const dz = lz - f.localZ;
      const penX = hw - Math.abs(dx);
      const penZ = hd - Math.abs(dz);
      if (penX > 0 && penZ > 0) {
        if (penX < penZ) {
          lx += dx >= 0 ? penX + 0.015 : -(penX + 0.015);
        } else {
          lz += dz >= 0 ? penZ + 0.015 : -(penZ + 0.015);
        }
      }
    }
    // Solid custom interior walls, windows & pillars divide rooms while doors & arches remain freely passable!
    for (const arch of b.archElements ?? []) {
      if ((arch.floor ?? 0) !== floor) continue;
      if (ARCH_CATALOG[arch.kind]?.passable) continue;
      const ext = getArchHalfExtents(arch.kind, arch.rotation);
      const hw = ext.halfW + SIM_RADIUS * 0.85;
      const hd = ext.halfD + SIM_RADIUS * 0.85;
      const dx = lx - arch.localX;
      const dz = lz - arch.localZ;
      const penX = hw - Math.abs(dx);
      const penZ = hd - Math.abs(dz);
      if (penX > 0 && penZ > 0) {
        if (penX < penZ) {
          lx += dx >= 0 ? penX + 0.015 : -(penX + 0.015);
        } else {
          lz += dz >= 0 ? penZ + 0.015 : -(penZ + 0.015);
        }
      }
    }
    lx = clamp(lx, -maxX, maxX);
    lz = clamp(lz, -maxZ, maxZ);
  }
  return localToBuildingWorld(b, lx, lz);
}

/** Lightweight grid A* pathfinder inside a house to walk cleanly around all furniture */
function buildIndoorWaypoints(
  b: Building,
  fromLocalX: number,
  fromLocalZ: number,
  toLocalX: number,
  toLocalZ: number,
): Array<{ x: number; z: number }> {
  const { innerW, innerD } = getHouseInteriorSize(b);
  const maxX = innerW / 2 - INTERIOR_WALL_MARGIN - SIM_RADIUS;
  const maxZ = innerD / 2 - INTERIOR_WALL_MARGIN - SIM_RADIUS;
  const sx = clamp(fromLocalX, -maxX, maxX);
  const sz = clamp(fromLocalZ, -maxZ, maxZ);
  const gx = clamp(toLocalX, -maxX, maxX);
  const gz = clamp(toLocalZ, -maxZ, maxZ);

  const furnBoxes: AABB2D[] = b.furniture.map((f) => {
    const ext = getFurnitureHalfExtents(f.type, f.rotation);
    return { cx: f.localX, cz: f.localZ, hw: ext.halfW + SIM_RADIUS - 0.03, hd: ext.halfD + SIM_RADIUS - 0.03 };
  });

  // Fast path: straight line has no furniture blocking it
  if (!furnBoxes.some((box) => segmentIntersectsAABB(sx, sz, gx, gz, box))) {
    return [localToBuildingWorld(b, gx, gz)];
  }

  const step = 0.45;
  const cols = Math.max(4, Math.ceil((maxX * 2) / step) + 1);
  const rows = Math.max(4, Math.ceil((maxZ * 2) / step) + 1);
  const toCol = (lx: number) => clamp(Math.round((lx + maxX) / step), 0, cols - 1);
  const toRow = (lz: number) => clamp(Math.round((lz + maxZ) / step), 0, rows - 1);
  const toLX = (c: number) => clamp(-maxX + c * step, -maxX, maxX);
  const toLZ = (r: number) => clamp(-maxZ + r * step, -maxZ, maxZ);

  const sc = toCol(sx);
  const sr = toRow(sz);
  const gc = toCol(gx);
  const gr = toRow(gz);

  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const lz = toLZ(r);
    for (let c = 0; c < cols; c++) {
      const lx = toLX(c);
      for (const box of furnBoxes) {
        if (Math.abs(lx - box.cx) < box.hw && Math.abs(lz - box.cz) < box.hd) {
          blocked[r * cols + c] = 1;
          break;
        }
      }
    }
  }
  blocked[sr * cols + sc] = 0;
  blocked[gr * cols + gc] = 0;

  const total = cols * rows;
  const gScore = new Float32Array(total).fill(1e9);
  const parent = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const startIdx = sr * cols + sc;
  const goalIdx = gr * cols + gc;
  gScore[startIdx] = 0;
  const open: number[] = [startIdx];

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414],
  ];

  let found = false;
  let expansions = 0;
  while (open.length > 0 && expansions < 600) {
    expansions++;
    let bestI = 0;
    let bestF = 1e9;
    for (let i = 0; i < open.length; i++) {
      const idx = open[i];
      const r = Math.floor(idx / cols);
      const c = idx - r * cols;
      const f = gScore[idx] + Math.hypot(gc - c, gr - r);
      if (f < bestF) {
        bestF = f;
        bestI = i;
      }
    }
    const cur = open.splice(bestI, 1)[0];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cr = Math.floor(cur / cols);
    const cc = cur - cr * cols;

    for (const [dc, dr, cost] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = nr * cols + nc;
      if (closed[nIdx] || blocked[nIdx]) continue;
      // Prevent diagonal corner-cutting through furniture
      if (dc !== 0 && dr !== 0 && (blocked[cr * cols + nc] || blocked[nr * cols + cc])) continue;
      const tent = gScore[cur] + cost;
      if (tent < gScore[nIdx]) {
        gScore[nIdx] = tent;
        parent[nIdx] = cur;
        open.push(nIdx);
      }
    }
  }

  if (!found) {
    return [localToBuildingWorld(b, gx, gz)];
  }

  const cells: Array<{ lx: number; lz: number }> = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    const r = Math.floor(trace / cols);
    const c = trace - r * cols;
    cells.push({ lx: toLX(c), lz: toLZ(r) });
    trace = parent[trace];
  }
  cells.reverse();
  // Replace last cell with exact target coordinate
  if (cells.length > 0) {
    cells[cells.length - 1] = { lx: gx, lz: gz };
  }
  return cells.map((p) => localToBuildingWorld(b, p.lx, p.lz));
}

/** Routes a single outdoor segment around solid buildings using a fast 2m grid A* */
function routeOutdoorSegment(
  boxes: AABB2D[],
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  unlockedSectors?: string[],
): Array<{ x: number; z: number }> {
  if (!boxes.some((box) => segmentIntersectsAABB(x1, z1, x2, z2, box))) {
    return [{ x: x2, z: z2 }];
  }

  const step = 2.0;
  const wb = getUnlockedWorldBounds(unlockedSectors);
  const minX = Math.floor(wb.minX);
  const maxX = Math.ceil(wb.maxX);
  const minZ = Math.floor(wb.minZ);
  const maxZ = Math.ceil(wb.maxZ);
  const cols = Math.round((maxX - minX) / step) + 1;
  const rows = Math.round((maxZ - minZ) / step) + 1;

  const toC = (x: number) => clamp(Math.round((x - minX) / step), 0, cols - 1);
  const toR = (z: number) => clamp(Math.round((z - minZ) / step), 0, rows - 1);
  const toX = (c: number) => minX + c * step;
  const toZ = (r: number) => minZ + r * step;

  const sc = toC(x1);
  const sr = toR(z1);
  const gc = toC(x2);
  const gr = toR(z2);
  const startIdx = sr * cols + sc;
  const goalIdx = gr * cols + gc;

  const isCellBlocked = (c: number, r: number) => {
    const idx = r * cols + c;
    if (idx === startIdx || idx === goalIdx) return false;
    const wx = toX(c);
    const wz = toZ(r);
    if (isWaterBlocked(wx, wz, unlockedSectors)) return true;
    for (const box of boxes) {
      if (Math.abs(wx - box.cx) < box.hw && Math.abs(wz - box.cz) < box.hd) return true;
    }
    return false;
  };

  const gScore = new Map<number, number>();
  const parent = new Map<number, number>();
  const closed = new Set<number>();
  const open: number[] = [startIdx];
  gScore.set(startIdx, 0);

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414],
  ];

  let found = false;
  let expansions = 0;
  while (open.length > 0 && expansions < 850) {
    expansions++;
    let bestI = 0;
    let bestF = 1e9;
    for (let i = 0; i < open.length; i++) {
      const idx = open[i];
      const r = Math.floor(idx / cols);
      const c = idx - r * cols;
      const f = (gScore.get(idx) ?? 1e9) + Math.hypot(gc - c, gr - r);
      if (f < bestF) {
        bestF = f;
        bestI = i;
      }
    }
    const cur = open.splice(bestI, 1)[0];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    const cr = Math.floor(cur / cols);
    const cc = cur - cr * cols;

    for (const [dc, dr, cost] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = nr * cols + nc;
      if (closed.has(nIdx) || isCellBlocked(nc, nr)) continue;
      if (dc !== 0 && dr !== 0 && (isCellBlocked(nc, cr) || isCellBlocked(cc, nr))) continue;
      const tent = (gScore.get(cur) ?? 1e9) + cost;
      if (tent < (gScore.get(nIdx) ?? 1e9)) {
        gScore.set(nIdx, tent);
        parent.set(nIdx, cur);
        open.push(nIdx);
      }
    }
  }

  if (!found) {
    return [{ x: x2, z: z2 }];
  }

  const pts: Array<{ x: number; z: number }> = [];
  let trace: number | undefined = goalIdx;
  while (trace !== undefined && trace !== startIdx) {
    const r = Math.floor(trace / cols);
    const c = trace - r * cols;
    pts.push({ x: toX(c), z: toZ(r) });
    trace = parent.get(trace);
  }
  pts.reverse();
  if (pts.length > 0) pts[pts.length - 1] = { x: x2, z: z2 };
  return pts;
}

/** Full outdoor route combining river bridge crossings + building obstacle avoidance */
function buildOutdoorObstacleWaypoints(
  buildings: Building[],
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  ignoreBuildingId?: string | null,
  unlockedSectors?: string[],
): Array<{ x: number; z: number }> {
  const safeGoal = resolveOutdoorCollision(buildings, toX, toZ, ignoreBuildingId, unlockedSectors);
  const raw = buildBridgeAwareWaypoints(fromX, fromZ, safeGoal.x, safeGoal.z, unlockedSectors);
  const boxes = getOutdoorSolidBoxes(buildings, ignoreBuildingId);
  const result: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < raw.length - 1; i++) {
    const seg = routeOutdoorSegment(boxes, raw[i].x, raw[i].z, raw[i + 1].x, raw[i + 1].z, unlockedSectors);
    result.push(...seg);
  }
  return result;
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
  indoorBuildingId?: string | null;
  targetBuildingId?: string | null;
  onArrive?: {
    buildingId?: string;
    furnitureId?: string;
    furnitureType?: FurnitureType;
    faceWorldAngle?: number;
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
  private aiMayorCooldown = 14.0;
  private aiFurnishCooldown = 3.5;
  private aiSocialCooldown = 6.0;
  private randomEventCooldown = 24.0;

  constructor(initialState: GameStateData) {
    this.state = initialState;
    this.hydrateDefaults();
    this.migrateLegacyResidentialPlots();
  }

  /** Ensures older PostgreSQL / localStorage saves have all newly introduced fields safely initialized */
  private hydrateDefaults() {
    this.state.unlockedSectors = normalizeUnlockedSectors(this.state.unlockedSectors);
    this.state.townControlMode = this.state.townControlMode ?? 'ai';
    if (this.state.townAdminName === undefined) this.state.townAdminName = null;
    if (!Array.isArray(this.state.memorials)) this.state.memorials = [];
    if (!this.state.economy) {
      this.state.economy = createDefaultTownEconomy();
    } else {
      const defEco = createDefaultTownEconomy();
      this.state.economy = {
        ...defEco,
        ...this.state.economy,
        marketPrices: { ...defEco.marketPrices, ...(this.state.economy.marketPrices ?? {}) },
        policies: { ...defEco.policies, ...(this.state.economy.policies ?? {}) },
      };
    }
    if (!Array.isArray(this.state.hazardEffects)) this.state.hazardEffects = [];
    if (!Array.isArray(this.state.chronicle)) this.state.chronicle = [];
    if (this.state.dailyStats.baskiTaxIncome === undefined) this.state.dailyStats.baskiTaxIncome = 0;
    if (this.state.dailyStats.rentIncome === undefined) this.state.dailyStats.rentIncome = 0;
    if (this.state.dailyStats.sectorTaxPaid === undefined) this.state.dailyStats.sectorTaxPaid = 0;
    if (this.state.dailyStats.policyCostPaid === undefined) this.state.dailyStats.policyCostPaid = 0;
    if (this.state.dailyStats.loanInterestPaid === undefined) this.state.dailyStats.loanInterestPaid = 0;

    for (const sim of this.state.sims) {
      const sk = sim.skills ?? createZeroSkills();
      const mech = sk.mechanics ?? sk.engineering ?? 0;
      sim.skills = {
        culinary: sk.culinary ?? 0,
        commerce: sk.commerce ?? 0,
        engineering: mech,
        charisma: sk.charisma ?? 0,
        logic: sk.logic ?? 0,
        fitness: sk.fitness ?? 0,
        mechanics: mech,
        creativity: sk.creativity ?? 0,
        music: sk.music ?? 0,
        gardening: sk.gardening ?? 0,
        technology: sk.technology ?? 0,
      };
      sim.lifeStage = getLifeStage(sim.age);
      sim.maxLifespan = sim.maxLifespan ?? rollNaturalLifespan(sim.age);
      sim.originalHairColor = sim.originalHairColor ?? sim.appearance.hairColor;
      sim.starvationHours = sim.starvationHours ?? 0;
      sim.exhaustionHours = sim.exhaustionHours ?? 0;
      sim.neglectHours = sim.neglectHours ?? 0;
      sim.vitalDanger = sim.vitalDanger ?? null;
      sim.ridingSchoolBus = Boolean(sim.ridingSchoolBus);
      sim.bankSavings = sim.bankSavings ?? 0;
      sim.stockShares = sim.stockShares ?? 0;
      sim.careerRank = sim.careerRank ?? 0;
      sim.claimedMilestones = Array.isArray(sim.claimedMilestones) ? sim.claimedMilestones : [];
      applyAgeHairGreying(sim);
      // Enforce single-Baski ownership: only player-owned Baskis are controllable; unowned residents are autonomous NPCs
      if (!sim.ownerPlayerId) {
        sim.isPlayable = false;
        sim.autonomous = true;
      } else {
        sim.isPlayable = true;
      }
    }

    // Ensure older saves automatically receive a town School so kids & the yellow School Bus work immediately!
    let school = this.state.buildings.find((b) => b.typeId === 'school');
    if (!school) {
      const unlocked = normalizeUnlockedSectors(this.state.unlockedSectors);
      const candidates: Array<{ gx: number; gz: number; rot: 0 | 1 | 2 | 3 }> = [
        { gx: 8, gz: -4, rot: 0 },
        { gx: -10, gz: -10, rot: 0 },
        { gx: 8, gz: -10, rot: 0 },
      ];
      let chosenPlot = candidates.find((c) => {
        const cells = getOccupiedCells(c.gx, c.gz, 3, 3);
        return cells.every(
          (cell) =>
            isCellInUnlockedSectors(cell.gx, cell.gz, unlocked) &&
            !isRiverOrQuayCell(cell.gx, cell.gz) &&
            !isBuiltInRoadCell(cell.gx, cell.gz, unlocked) &&
            !this.state.buildings.some((ob) => {
              const od = BUILDING_CATALOG[ob.typeId];
              return getOccupiedCells(ob.gx, ob.gz, od.widthCells, od.depthCells).some(
                (oc) => oc.gx === cell.gx && oc.gz === cell.gz,
              );
            }),
        );
      });
      if (!chosenPlot) {
        // Fallback scan in north sector
        outer: for (let gz = -11; gz <= -4; gz++) {
          for (let gx = -12; gx <= 10; gx++) {
            const cells = getOccupiedCells(gx, gz, 3, 3);
            const ok = cells.every(
              (cell) =>
                isCellInUnlockedSectors(cell.gx, cell.gz, unlocked) &&
                !isRiverOrQuayCell(cell.gx, cell.gz) &&
                !isBuiltInRoadCell(cell.gx, cell.gz, unlocked) &&
                !this.state.buildings.some((ob) => {
                  const od = BUILDING_CATALOG[ob.typeId];
                  return getOccupiedCells(ob.gx, ob.gz, od.widthCells, od.depthCells).some(
                    (oc) => oc.gx === cell.gx && oc.gz === cell.gz,
                  );
                }),
            );
            if (ok) {
              chosenPlot = { gx, gz, rot: 0 };
              break outer;
            }
          }
        }
      }
      if (chosenPlot) {
        school = {
          id: 'b_escuela',
          typeId: 'school',
          name: 'Escuela Bilbo · Ikastola',
          gx: chosenPlot.gx,
          gz: chosenPlot.gz,
          rotation: chosenPlot.rot,
          level: 1,
          stock: { food: 0, goods: 0, tech: 0, energy: 0 },
          priceMultiplier: 1,
          hiredNpcWorkers: 1,
          revenueToday: 0,
          revenueTotal: 0,
          salesToday: 0,
          condition: 100,
          furniture: [],
          isOpen: true,
        };
        this.state.buildings.push(school);
      }
    }

    // Initialize or re-bind the 3D School Bus state cleanly
    if (!this.state.schoolBus) {
      const curb = school
        ? getBuildingCurbPoint(school, this.state.buildings, this.state.unlockedSectors)
        : { x: 36, z: -4 };
      this.state.schoolBus = {
        active: Boolean(school),
        schoolBuildingId: school?.id ?? null,
        phase: 'parked',
        x: curb.x,
        z: curb.z,
        yaw: -Math.PI / 2,
        flashingLights: false,
        currentStopBuildingId: null,
        currentStopName: null,
        passengerIds: [],
        stops: [],
        waypoints: [],
        segmentProgress: 0,
        waitTimer: 0,
        lastMorningDay: 0,
        lastAfternoonDay: 0,
      };
    } else if (school && !this.state.schoolBus.schoolBuildingId) {
      const curb = getBuildingCurbPoint(school, this.state.buildings, this.state.unlockedSectors);
      this.state.schoolBus.active = true;
      this.state.schoolBus.schoolBuildingId = school.id;
      this.state.schoolBus.x = curb.x;
      this.state.schoolBus.z = curb.z;
    }

    // Repair any legacy/saved overstaffed buildings so workers + hiredNpcWorkers NEVER exceed maxStaff!
    this.enforceStaffingCaps();
  }

  /** Total maximum job slots for a building (base workerSlots + 1 extra slot per level above 1) */
  private getMaxStaff(b: Building): number {
    const def = BUILDING_CATALOG[b.typeId];
    return def.workerSlots > 0 ? def.workerSlots + (b.level - 1) : 0;
  }

  /**
   * Reserves 1 job slot for a Baski at building `b` while keeping (assignedBaskis + hiredNpcWorkers <= maxStaff).
   * If the building is full only because of external NPC workers, automatically releases 1 NPC worker for the Baski.
   * Returns false if all slots are already occupied by other Baskis.
   */
  private allocateWorkplaceSlot(b: Building, simId?: string): boolean {
    const maxStaff = this.getMaxStaff(b);
    if (maxStaff <= 0) return false;
    const assignedOtherBaskis = this.state.sims.filter(
      (s) => s.workBuildingId === b.id && s.id !== simId,
    ).length;
    if (assignedOtherBaskis >= maxStaff) return false;
    const maxRemainingNpc = Math.max(0, maxStaff - (assignedOtherBaskis + 1));
    if (b.hiredNpcWorkers > maxRemainingNpc) {
      b.hiredNpcWorkers = maxRemainingNpc;
    }
    return true;
  }

  /** Finds an open workplace with available capacity and claims a slot cleanly (preferring vacant slots first) */
  private findAndClaimWorkplace(simId?: string): Building | undefined {
    // 1) Prefer workplaces that have genuinely empty slots (assigned + NPC < maxStaff)
    const freeSlot = this.state.buildings.find((b) => {
      if (!b.isOpen) return false;
      const maxStaff = this.getMaxStaff(b);
      if (maxStaff <= 0) return false;
      const assigned = this.state.sims.filter((s) => s.workBuildingId === b.id && s.id !== simId).length;
      return assigned + b.hiredNpcWorkers < maxStaff;
    });
    if (freeSlot && this.allocateWorkplaceSlot(freeSlot, simId)) return freeSlot;

    // 2) Fallback: replace an external NPC worker in any open workplace that still has room for a Baski
    const npcSlot = this.state.buildings.find((b) => {
      if (!b.isOpen) return false;
      const maxStaff = this.getMaxStaff(b);
      if (maxStaff <= 0) return false;
      const assigned = this.state.sims.filter((s) => s.workBuildingId === b.id && s.id !== simId).length;
      return assigned < maxStaff;
    });
    if (npcSlot && this.allocateWorkplaceSlot(npcSlot, simId)) return npcSlot;

    return undefined;
  }

  /** Guarantees invariant: for every building, assigned Baskis + hiredNpcWorkers <= maxStaff */
  private enforceStaffingCaps() {
    const overflowSims: Sim[] = [];
    for (const b of this.state.buildings) {
      const maxStaff = this.getMaxStaff(b);
      const workers = this.state.sims.filter((s) => s.workBuildingId === b.id);
      if (maxStaff <= 0) {
        b.hiredNpcWorkers = 0;
        for (const w of workers) {
          w.workBuildingId = null;
        }
        continue;
      }
      if (workers.length > maxStaff) {
        // Keep player-owned Baskis & higher-rank workers first; relocate excess autonomous Baskis cleanly
        const sorted = [...workers].sort((a, c) => {
          const pa = a.ownerPlayerId ? 1 : 0;
          const pc = c.ownerPlayerId ? 1 : 0;
          if (pa !== pc) return pc - pa;
          return (c.careerRank ?? 0) - (a.careerRank ?? 0);
        });
        const excess = sorted.slice(maxStaff);
        for (const ex of excess) {
          ex.workBuildingId = null;
          overflowSims.push(ex);
        }
      }
      const finalAssigned = this.state.sims.filter((s) => s.workBuildingId === b.id).length;
      b.hiredNpcWorkers = clamp(b.hiredNpcWorkers, 0, Math.max(0, maxStaff - finalAssigned));
    }

    // Reassign relocated excess adult Baskis to other open workplaces that have room
    for (const sim of overflowSims) {
      if (sim.age < 18) continue;
      const nextWork = this.findAndClaimWorkplace(sim.id);
      if (nextWork) {
        sim.workBuildingId = nextWork.id;
        sim.roleTitle = `Empleado/a · ${nextWork.name}`;
      }
    }
  }

  /** Strict ownership check: human players can ONLY control their own Baski */
  private canActorControlSim(sim: Sim, actor?: { playerId: string }): boolean {
    if (!actor) return true; // internal AI / system call
    return Boolean(sim.ownerPlayerId && sim.ownerPlayerId === actor.playerId);
  }

  /** Smoothly steps a Baski off a mounted object (treadmill, bed, sofa, jacuzzi, shower) before walking */
  private dismountSimIfMounted(sim: Sim) {
    if (!sim.insideHomeSlot && !sim.mountedFurnitureType && sim.mountY === undefined) return;
    if (sim.currentBuildingId && sim.insideHomeSlot) {
      const b = this.state.buildings.find((x) => x.id === sim.currentBuildingId);
      if (b && BUILDING_CATALOG[b.typeId].category === 'residential') {
        const furn = b.furniture.find((f) => f.id === sim.insideHomeSlot);
        if (furn) {
          const spot = getFurnitureInteractionSpot(b, furn);
          const worldPt = localToBuildingWorld(b, spot.localX, spot.localZ);
          sim.x = worldPt.x;
          sim.z = worldPt.z;
        }
      }
    }
    sim.insideHomeSlot = undefined;
    sim.mountY = undefined;
    sim.mountedFurnitureType = null;
  }

  private pushChronicle(
    icon: string,
    title: string,
    message: string,
    tone: ChronicleEvent['tone'],
  ) {
    if (!Array.isArray(this.state.chronicle)) this.state.chronicle = [];
    this.state.chronicle.unshift({
      id: uid('chr'),
      day: this.state.day,
      timeOfDay: this.state.timeOfDay,
      icon,
      title,
      message,
      tone,
    });
    if (this.state.chronicle.length > 45) {
      this.state.chronicle.length = 45;
    }
  }

  /** Evaluates whether a working adult Baski qualifies for an automatic career promotion & salary raise */
  private checkCareerPromotion(sim: Sim, popups: FloatingPopup[]) {
    if (!sim.workBuildingId || sim.age < 18) return;
    const workB = this.state.buildings.find((b) => b.id === sim.workBuildingId);
    if (!workB) return;
    const def = BUILDING_CATALOG[workB.typeId];
    const jobSkill = getJobSkillForBuilding(workB.typeId);
    const skillLvl = Math.floor(getSimSkillValue(sim.skills, jobSkill));

    let bestRank: (typeof CAREER_RANKS)[number] = CAREER_RANKS[0];
    for (const r of CAREER_RANKS) {
      if (skillLvl >= r.minSkill) bestRank = r;
    }
    const prevRank = sim.careerRank ?? 0;
    if (bestRank.rank <= prevRank) return;

    const baseSalary =
      workB.typeId === 'school'
        ? 150 + workB.level * 15
        : def.category === 'industry'
          ? 165 + workB.level * 15
          : 135 + workB.level * 15;
    sim.careerRank = bestRank.rank;
    sim.roleTitle = `${bestRank.title} · ${workB.name}`;
    sim.salaryPerShift = Math.round(baseSalary * bestRank.salaryMult);
    const bonus = 100 * bestRank.rank;
    sim.wallet = Math.round((sim.wallet + bonus) * 100) / 100;
    sim.thought = `¡Me han ascendido a ${bestRank.title}! Ahora cobro €${sim.salaryPerShift}/turno.`;

    popups.push({
      id: uid('pop'),
      x: sim.x,
      y: 3.35,
      z: sim.z,
      text: `💼 ¡Ascenso: ${bestRank.title}! +€${bonus}`,
      color: '#fbbf24',
      createdAt: Date.now(),
    });
    this.pushChronicle(
      '💼',
      `Ascenso a ${bestRank.title}`,
      `${sim.name} ascendió en ${workB.name} (€${sim.salaryPerShift}/turno · bono +€${bonus}).`,
      'career',
    );
  }

  /** Trains one of the 6 Baski skills (0..10), syncing legacy engineering with mechanics and popping level-ups */
  private trainSkill(sim: Sim, key: SkillKey, rawDelta: number, popups: FloatingPopup[]) {
    if (rawDelta <= 0) return;
    const logicBoost = 1 + getSimSkillValue(sim.skills, 'logic') * 0.035;
    const delta = rawDelta * (key === 'logic' ? 1 : logicBoost);
    const before = getSimSkillValue(sim.skills, key);
    const after = clamp(before + delta, 0, 10);

    if (key === 'mechanics') {
      sim.skills.mechanics = after;
      sim.skills.engineering = after;
    } else {
      sim.skills[key] = after;
    }

    if (Math.floor(after) > Math.floor(before)) {
      const meta = SKILL_META[key];
      popups.push({
        id: uid('pop'),
        x: sim.x,
        y: 2.95,
        z: sim.z,
        text: `${meta.icon} ${meta.label} Nv.${Math.floor(after)}!`,
        color: meta.color,
        createdAt: Date.now(),
      });
      this.checkCareerPromotion(sim, popups);
    }
  }

  /**
   * Charges home purchases (furniture, expansions) from the paying Baski's personal wallet
   * (and co-residents' wallets in the same household if pooling for a large expansion).
   */
  private chargeHouseholdOrSim(
    b: Building,
    cost: number,
    payerSimId?: string,
  ): { ok: true; payerLabel: string; paidByTreasury: boolean } | { ok: false; error: string } {
    const residents = this.state.sims.filter((s) => s.homeBuildingId === b.id);
    const orderedPayers: Sim[] = [];
    if (payerSimId) {
      const chosen = this.state.sims.find((s) => s.id === payerSimId);
      if (chosen) orderedPayers.push(chosen);
    }
    for (const r of residents) {
      if (!orderedPayers.some((p) => p.id === r.id)) {
        orderedPayers.push(r);
      }
    }

    if (orderedPayers.length > 0) {
      const available = orderedPayers.reduce((sum, s) => sum + Math.max(0, s.wallet), 0);
      if (available < cost) {
        const primary = orderedPayers[0];
        return {
          ok: false,
          error: `${primary.name} (hogar: €${Math.round(available).toLocaleString('es-ES')}) necesita €${cost.toLocaleString('es-ES')}. ¡Envía a tu Baski a trabajar, pintar o fabricar!`,
        };
      }
      let remaining = cost;
      for (const payer of orderedPayers) {
        if (remaining <= 0) break;
        const take = Math.min(Math.max(0, payer.wallet), remaining);
        payer.wallet = Math.round((payer.wallet - take) * 100) / 100;
        remaining -= take;
      }
      return { ok: true, payerLabel: orderedPayers[0].name.split(' ')[0], paidByTreasury: false };
    }

    // Fallback for completely unoccupied model houses
    if (this.state.treasury < cost) {
      return { ok: false, error: `Faltan €${cost.toLocaleString('es-ES')} en tesorería.` };
    }
    this.state.treasury -= cost;
    return { ok: true, payerLabel: 'Tesorería', paidByTreasury: true };
  }

  private refundHouseholdOrSim(b: Building, amount: number, payerSimId?: string) {
    const payer =
      (payerSimId ? this.state.sims.find((s) => s.id === payerSimId) : undefined) ??
      this.state.sims.find((s) => s.homeBuildingId === b.id);
    if (payer) {
      payer.wallet = Math.round((payer.wallet + amount) * 100) / 100;
    } else {
      this.state.treasury += amount;
    }
  }

  private isTownAdminAllowed(actor?: { playerId: string }): boolean {
    if (actor?.playerId === 'ai_mayor') return true;
    return (this.state.townControlMode ?? 'ai') === 'admin';
  }

  /**
   * Repairs any building (including plazas or houses from older saves) whose rotated footprint
   * overlaps a road, river/quay, locked sector, or another building.
   */
  private migrateLegacyResidentialPlots() {
    const unlocked = normalizeUnlockedSectors(this.state.unlockedSectors);
    const isConflict = (b: Building, gx: number, gz: number, rot: 0 | 1 | 2 | 3): boolean => {
      const def = BUILDING_CATALOG[b.typeId];
      const cells = getOccupiedCells(gx, gz, def.widthCells, def.depthCells, rot);
      for (const c of cells) {
        if (!isCellInUnlockedSectors(c.gx, c.gz, unlocked)) return true;
        if (isRiverOrQuayCell(c.gx, c.gz) || isBuiltInRoadCell(c.gx, c.gz, unlocked)) return true;
      }
      for (const other of this.state.buildings) {
        if (other.id === b.id) continue;
        const oDef = BUILDING_CATALOG[other.typeId];
        const oCells = getOccupiedCells(other.gx, other.gz, oDef.widthCells, oDef.depthCells, other.rotation);
        if (cells.some((c) => oCells.some((oc) => oc.gx === c.gx && oc.gz === c.gz))) return true;
      }
      return false;
    };

    const preferredById: Record<string, { gx: number; gz: number; rotation: 0 | 1 | 2 | 3 }> = {
      b_casa_abando: { gx: -5, gz: -4, rotation: 0 },
      b_edificio_casco: { gx: -5, gz: -10, rotation: 0 },
      b_villa_parque: { gx: 2, gz: -10, rotation: 0 },
    };

    for (const b of this.state.buildings) {
      if (b.typeId === 'road_tile') continue;
      const def = BUILDING_CATALOG[b.typeId];
      if (!isConflict(b, b.gx, b.gz, b.rotation)) continue;

      const oldCenter = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
      let moved = false;

      // First try un-rotating in place (fixes rotated 3x2 plazas that clipped onto adjacent roads!)
      const rotTry: Array<0 | 1 | 2 | 3> = [0, 2, 1, 3];
      for (const r of rotTry) {
        if (!isConflict(b, b.gx, b.gz, r)) {
          b.rotation = r;
          moved = true;
          break;
        }
      }

      const pref = preferredById[b.id];
      if (!moved && pref && !isConflict(b, pref.gx, pref.gz, pref.rotation)) {
        b.gx = pref.gx;
        b.gz = pref.gz;
        b.rotation = pref.rotation;
        moved = true;
      }

      if (!moved) {
        // Search expanding ring around original grid location for the closest clear plot
        for (let rad = 1; rad <= 12 && !moved; rad++) {
          for (let dz = -rad; dz <= rad && !moved; dz++) {
            for (let dx = -rad; dx <= rad && !moved; dx++) {
              const candX = b.gx + dx;
              const candZ = b.gz + dz;
              for (const r of rotTry) {
                if (!isConflict(b, candX, candZ, r)) {
                  b.gx = candX;
                  b.gz = candZ;
                  b.rotation = r;
                  moved = true;
                  break;
                }
              }
            }
          }
        }
      }

      if (moved) {
        const newCenter = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
        const shiftX = newCenter.x - oldCenter.x;
        const shiftZ = newCenter.z - oldCenter.z;
        for (const sim of this.state.sims) {
          if (sim.currentBuildingId === b.id) {
            sim.x += shiftX;
            sim.z += shiftZ;
            sim.targetX += shiftX;
            sim.targetZ += shiftZ;
          }
        }
      }
    }
  }

  public canPlaceBuilding(
    typeId: BuildingTypeId,
    gx: number,
    gz: number,
    rotation: 0 | 1 | 2 | 3 = 0,
    ignoreTreasury = false,
  ): { ok: boolean; reason?: string } {
    const def = BUILDING_CATALOG[typeId];
    if (!def) return { ok: false, reason: 'Edificio desconocido' };
    if (!ignoreTreasury && this.state.treasury < def.cost) {
      return { ok: false, reason: `Fondos insuficientes (€${def.cost})` };
    }
    const unlocked = normalizeUnlockedSectors(this.state.unlockedSectors);
    const cells = getOccupiedCells(gx, gz, def.widthCells, def.depthCells, rotation);
    for (const c of cells) {
      if (!isCellInUnlockedSectors(c.gx, c.gz, unlocked)) {
        return { ok: false, reason: 'Cuadrícula bloqueada. Amplía el mapa desde Modo Poblado.' };
      }
      if (isRiverOrQuayCell(c.gx, c.gz)) {
        return { ok: false, reason: 'No se puede construir sobre La Ría o los muelles' };
      }
      if (isBuiltInRoadCell(c.gx, c.gz, unlocked)) {
        return { ok: false, reason: 'Parcela ocupada por una carretera o avenida' };
      }
    }
    for (const b of this.state.buildings) {
      const bDef = BUILDING_CATALOG[b.typeId];
      const bCells = getOccupiedCells(b.gx, b.gz, bDef.widthCells, bDef.depthCells, b.rotation);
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
        const chosenAge = clamp(customBaski.age ?? existing.age, 4, 82);
        existing.name = customBaski.name.trim().slice(0, 24) || playerName;
        existing.age = chosenAge;
        existing.lifeStage = getLifeStage(chosenAge);
        existing.maxLifespan = Math.max(chosenAge + 2, rollNaturalLifespan(chosenAge));
        existing.roleTitle = chosenAge < 18 ? 'Estudiante Escolar' : customBaski.roleTitle;
        if (chosenAge < 18) {
          existing.workBuildingId = null;
          existing.salaryPerShift = 0;
        }
        existing.trait = customBaski.trait;
        existing.appearance = { ...customBaski.appearance };
        existing.originalHairColor = customBaski.appearance.hairColor;
        applyAgeHairGreying(existing);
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

    const styles: Sim['appearance']['hairStyle'][] = ['short', 'bob', 'bun', 'wavy'];
    const initAge = clamp(customBaski?.age ?? 26, 4, 82);
    const initStage = getLifeStage(initAge);
    const isMinor = initAge < 18;
    const work = isMinor ? undefined : this.findAndClaimWorkplace();
    const spawnPt = home
      ? getBuildingEntranceWorld(
          home.gx,
          home.gz,
          BUILDING_CATALOG[home.typeId].widthCells,
          BUILDING_CATALOG[home.typeId].depthCells,
          home.rotation,
        )
      : { x: 0, z: -4 };
    const appearance = customBaski?.appearance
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
          hat: 'txapela' as const,
          hatColor: '#111827',
        };
    const sim: Sim = {
      id: uid('baski'),
      name: customBaski?.name?.trim().slice(0, 24) || playerName,
      roleTitle: isMinor ? 'Estudiante Escolar' : customBaski?.roleTitle || 'Nuevo Baski',
      age: initAge,
      lifeStage: initStage,
      ageProgress: 0,
      maxLifespan: rollNaturalLifespan(initAge),
      originalHairColor: appearance.hairColor,
      isPlayable: true,
      wallet: isMinor ? 350 : 1500,
      bankSavings: 0,
      stockShares: 0,
      homeBuildingId: home?.id ?? null,
      workBuildingId: isMinor ? null : work?.id ?? null,
      salaryPerShift: isMinor ? 0 : 155,
      x: spawnPt.x + (Math.random() - 0.5) * 2,
      z: spawnPt.z + (Math.random() - 0.5) * 2,
      targetX: spawnPt.x,
      targetZ: spawnPt.z,
      facing: 0,
      currentBuildingId: null,
      activity: 'idle',
      activityLabel: 'Recién llegado al poblado',
      activityTimer: 0,
      needs: { energy: 92, hunger: 85, hygiene: 92, fun: 86, social: 82, comfort: 88 },
      // Brand new Baski always starts with ALL skills strictly at level 0!
      skills: createZeroSkills(),
      appearance,
      trait: customBaski?.trait || 'emprendedor',
      relationships: {},
      thought: `¡Kaixo! Empiezo mi vida en ${this.state.townName} desde cero.`,
      mood: 88,
      autonomous: false,
      ownerPlayerId: playerId,
      ownerPlayerName: playerName,
      ownerColor: playerColor,
    };
    applyAgeHairGreying(sim);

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
        if (!this.isTownAdminAllowed(actor)) {
          return {
            ok: false,
            error: 'La IA Alcaldesa dirige el poblado. Activa "Admin Manual" en Modo Poblado para construir.',
          };
        }
        const check = this.canPlaceBuilding(action.typeId, action.gx, action.gz, action.rotation);
        if (!check.ok) return { ok: false, error: check.reason };
        const def = BUILDING_CATALOG[action.typeId];
        const countSame = this.state.buildings.filter((b) => b.typeId === action.typeId).length + 1;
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
          expansionLevel: 0,
          stock,
          priceMultiplier: 1.0,
          hiredNpcWorkers: def.workerSlots > 0 ? 1 : 0,
          revenueToday: 0,
          revenueTotal: 0,
          salesToday: 0,
          condition: 100,
          furniture: [],
          archElements: [],
          isOpen: true,
          builtBy: actorName,
          ownerSimId: null,
          ownerName: null,
        };
        this.state.treasury -= def.cost;
        this.state.buildings.push(b);
        this.worldRevision += 1;
        const center = getBuildingWorldCenter(action.gx, action.gz, def.widthCells, def.depthCells, action.rotation);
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
        if (!this.isTownAdminAllowed(actor)) {
          return {
            ok: false,
            error: 'Activa "Admin Manual" en Modo Poblado para mejorar edificios municipales.',
          };
        }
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

      case 'expandHouse': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false, error: 'Casa no encontrada' };
        const def = BUILDING_CATALOG[b.typeId];
        if (def.category !== 'residential') {
          return { ok: false, error: 'Solo se pueden ampliar viviendas.' };
        }
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        const hasResidents = this.state.sims.some((s) => s.homeBuildingId === b.id);
        if (actor && actor.playerId !== 'ai_mayor') {
          const isOwnHome = Boolean(actorSim && actorSim.homeBuildingId === b.id);
          const isAdminEmptyHouse = this.isTownAdminAllowed(actor) && !hasResidents;
          if (!isOwnHome && !isAdminEmptyHouse) {
            return { ok: false, error: 'Solo puedes ampliar la vivienda donde vive tu propio Baski.' };
          }
        }
        // Rented municipal houses CANNOT be expanded until bought by the resident Baski!
        if ((!actor || actor.playerId !== 'ai_mayor') && !b.ownerSimId && hasResidents) {
          const eco = this.state.economy ?? createDefaultTownEconomy();
          const buyPrice = getHousePurchasePrice(b, eco.costOfLivingMult);
          return {
            ok: false,
            error: `Esta casa es de alquiler municipal. Cómprala primero a la Alcaldía (€${buyPrice.toLocaleString('es-ES')}) para poder ampliarla.`,
          };
        }
        const next = getHouseNextExpansion(b);
        if (!next) return { ok: false, error: 'Esta casa ya alcanzó su ampliación máxima.' };
        const charge = this.chargeHouseholdOrSim(b, next.cost, actorSim?.id ?? action.payerSimId);
        if (!charge.ok) return { ok: false, error: charge.error };
        b.expansionLevel = next.nextLevel;
        b.condition = 100;
        this.worldRevision += 1;
        this.pushChronicle(
          '🏗️',
          'Ampliación de vivienda',
          `${charge.payerLabel} amplió ${b.name} hasta ${next.newAreaSqm} m² (${next.label}).`,
          'town',
        );
        const center = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
        return {
          ok: true,
          meshChanged: true,
          announcement: `${charge.payerLabel} pagó la ampliación de ${b.name} (${next.label} · ${next.newAreaSqm} m²)`,
          popups: [
            {
              id: uid('pop'),
              x: center.x,
              y: 4.5,
              z: center.z,
              text: `🏠 ${charge.payerLabel}: +${next.newAreaSqm} m² (-€${next.cost})`,
              color: '#34d399',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'buyHouse': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false, error: 'Vivienda no encontrada.' };
        const def = BUILDING_CATALOG[b.typeId];
        if (def.category !== 'residential') {
          return { ok: false, error: 'Solo se pueden comprar viviendas.' };
        }
        if (b.ownerSimId) {
          return { ok: false, error: `Esta casa ya es propiedad de ${b.ownerName ?? 'otro vecino'}.` };
        }
        const buyer = actor
          ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId)
          : action.simId
            ? this.state.sims.find((s) => s.id === action.simId)
            : this.state.sims.find((s) => s.homeBuildingId === b.id && s.age >= 18);
        if (!buyer) return { ok: false, error: 'No tienes un Baski activo para comprar esta casa.' };
        if (buyer.age < 18) return { ok: false, error: 'Tu Baski debe ser mayor de 18 años para comprar una vivienda.' };

        const eco = this.state.economy ?? createDefaultTownEconomy();
        const price = getHousePurchasePrice(b, eco.costOfLivingMult);

        // Pool buyer's wallet + bank savings (plus adult co-residents if living together in this house)
        const payers: Sim[] = [buyer];
        if (buyer.homeBuildingId === b.id) {
          for (const r of this.state.sims) {
            if (r.id !== buyer.id && r.homeBuildingId === b.id && r.age >= 18) {
              payers.push(r);
            }
          }
        }
        const totalLiquid = payers.reduce((sum, p) => sum + Math.max(0, p.wallet) + Math.max(0, p.bankSavings ?? 0), 0);
        if (totalLiquid < price) {
          return {
            ok: false,
            error: `Fondos insuficientes para comprar ${b.name}: necesitas €${price.toLocaleString('es-ES')} (dispones de €${Math.round(totalLiquid).toLocaleString('es-ES')} entre cartera y ahorros).`,
          };
        }

        let remaining = price;
        for (const p of payers) {
          if (remaining <= 0) break;
          const fromWallet = Math.min(Math.max(0, p.wallet), remaining);
          p.wallet = Math.round((p.wallet - fromWallet) * 100) / 100;
          remaining -= fromWallet;
          if (remaining > 0 && (p.bankSavings ?? 0) > 0) {
            const fromSavings = Math.min(Math.max(0, p.bankSavings ?? 0), remaining);
            p.bankSavings = Math.round(((p.bankSavings ?? 0) - fromSavings) * 100) / 100;
            remaining -= fromSavings;
          }
        }

        b.ownerSimId = buyer.id;
        b.ownerName = buyer.name;
        buyer.homeBuildingId = b.id;
        this.state.treasury = Math.round(this.state.treasury + price);
        this.worldRevision += 1;
        this.pushChronicle(
          '🔑',
          'Nueva vivienda en propiedad',
          `${buyer.name} compró ${b.name} a la Alcaldía por €${price.toLocaleString('es-ES')}.`,
          'economy',
        );

        const center = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
        return {
          ok: true,
          meshChanged: false,
          announcement: `🔑 ¡${buyer.name} compró ${b.name} a la Alcaldía por €${price.toLocaleString('es-ES')}! Ya no pagará alquiler y puede ampliarla.`,
          popups: [
            {
              id: uid('pop'),
              x: center.x,
              y: 4.6,
              z: center.z,
              text: `🔑 ¡Casa comprada por ${buyer.name.split(' ')[0]}!`,
              color: '#34d399',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'demolishBuilding': {
        if (!this.isTownAdminAllowed(actor)) {
          return {
            ok: false,
            error: 'Activa "Admin Manual" en Modo Poblado para demoler edificios.',
          };
        }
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
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        const hasResidents = this.state.sims.some((s) => s.homeBuildingId === b.id);
        if (actor && actor.playerId !== 'ai_mayor') {
          const isOwnHome = Boolean(actorSim && actorSim.homeBuildingId === b.id);
          const isAdminEmptyHouse = this.isTownAdminAllowed(actor) && !hasResidents;
          if (!isOwnHome && !isAdminEmptyHouse) {
            return { ok: false, error: 'Solo puedes comprar muebles para la casa de tu propio Baski.' };
          }
        }

        let rot = action.rotation ?? 0;
        let fx = action.localX;
        let fz = action.localZ;
        const targetFloor: 0 | 1 = action.floor === 1 && b.hasSecondFloor ? 1 : 0;

        if (fx === undefined || fz === undefined) {
          // Strict non-overlapping auto placement
          const spot = findFreeFurnitureSpot(b, action.furnitureType, rot, targetFloor);
          if (!spot) {
            return {
              ok: false,
              error: 'No queda espacio libre sin solapar objetos. ¡Amplía la casa o construye la 2ª planta!',
            };
          }
          fx = spot.localX;
          fz = spot.localZ;
          rot = spot.rotation;
        } else {
          // Strict non-overlapping manual placement validation
          const check = canPlaceFurnitureAt(b, action.furnitureType, fx, fz, rot, undefined, targetFloor);
          if (!check.ok) {
            return { ok: false, error: check.reason ?? 'Ese objeto se solapa con otro.' };
          }
        }

        // Baskis pay out of their personal/household wallet for home objects!
        const charge = this.chargeHouseholdOrSim(b, cat.cost, actorSim?.id ?? action.payerSimId);
        if (!charge.ok) return { ok: false, error: charge.error };

        b.furniture.push({
          id: uid('f'),
          type: action.furnitureType,
          localX: Number(fx.toFixed(2)),
          localZ: Number(fz.toFixed(2)),
          rotation: rot,
          floor: targetFloor,
        });
        // Gently push any unmounted Baski standing inside that spot outside the new object
        for (const sim of this.state.sims) {
          if (sim.currentBuildingId === b.id && !sim.mountedFurnitureType && (sim.currentFloor ?? 0) === targetFloor) {
            const safe = resolveIndoorCollision(b, sim.x, sim.z, targetFloor);
            sim.x = safe.x;
            sim.z = safe.z;
          }
        }
        this.worldRevision += 1;
        const worldPt = localToBuildingWorld(b, fx, fz);
        return {
          ok: true,
          meshChanged: true,
          announcement: `${charge.payerLabel} compró ${cat.name} para ${b.name} (-€${cat.cost})`,
          popups: [
            {
              id: uid('pop'),
              x: worldPt.x,
              y: 2.2,
              z: worldPt.z,
              text: `${charge.payerLabel}: -€${cat.cost}`,
              color: '#fbbf24',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'removeFurniture': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false };
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        const hasResidents = this.state.sims.some((s) => s.homeBuildingId === b.id);
        if (actor && actor.playerId !== 'ai_mayor') {
          const isOwnHome = Boolean(actorSim && actorSim.homeBuildingId === b.id);
          const isAdminEmptyHouse = this.isTownAdminAllowed(actor) && !hasResidents;
          if (!isOwnHome && !isAdminEmptyHouse) {
            return { ok: false, error: 'Solo puedes vender muebles de la casa de tu propio Baski.' };
          }
        }
        const idx = b.furniture.findIndex((f) => f.id === action.furnitureId);
        if (idx === -1) return { ok: false };
        const f = b.furniture[idx];
        // Dismount any Baski currently using this item
        for (const sim of this.state.sims) {
          if (sim.insideHomeSlot === f.id) {
            this.dismountSimIfMounted(sim);
            sim.activity = 'idle';
            sim.activityLabel = 'Libre';
          }
        }
        this.refundHouseholdOrSim(b, Math.round(FURNITURE_CATALOG[f.type].cost * 0.5), actorSim?.id ?? action.payerSimId);
        b.furniture.splice(idx, 1);
        this.worldRevision += 1;
        return { ok: true, meshChanged: true };
      }

      case 'placeArchElement': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false, error: 'Casa no encontrada.' };
        if (BUILDING_CATALOG[b.typeId].category !== 'residential') {
          return { ok: false, error: 'Solo puedes construir tabiques y puertas dentro de viviendas.' };
        }
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        const hasResidents = this.state.sims.some((s) => s.homeBuildingId === b.id);
        if (actor && actor.playerId !== 'ai_mayor') {
          const isOwnHome = Boolean(actorSim && actorSim.homeBuildingId === b.id);
          const isAdminEmptyHouse = this.isTownAdminAllowed(actor) && !hasResidents;
          if (!isOwnHome && !isAdminEmptyHouse) {
            return { ok: false, error: 'Solo puedes reformar el interior de la casa de tu propio Baski.' };
          }
        }
        const item = ARCH_CATALOG[action.kind];
        if (!item) return { ok: false, error: 'Elemento arquitectónico desconocido.' };
        const targetFloor: 0 | 1 = action.floor === 1 && b.hasSecondFloor ? 1 : 0;
        const snapped = snapArchElementPlacement(b, action.kind, action.localX, action.localZ, action.rotation, targetFloor);
        const check = canPlaceArchElementAt(b, action.kind, snapped.localX, snapped.localZ, action.rotation, targetFloor);
        if (!check.ok) return { ok: false, error: check.reason };

        const charge = this.chargeHouseholdOrSim(b, item.cost, actorSim?.id ?? action.payerSimId);
        if (!charge.ok) return { ok: false, error: charge.error };
        if (!Array.isArray(b.archElements)) b.archElements = [];
        b.archElements.push({
          id: uid('arch'),
          kind: action.kind,
          localX: snapped.localX,
          localZ: snapped.localZ,
          rotation: action.rotation,
          floor: targetFloor,
        });
        this.worldRevision += 1;
        return {
          ok: true,
          meshChanged: true,
          announcement: `${charge.payerLabel} construyó ${item.name} en ${b.name} (-€${item.cost})`,
        };
      }

      case 'removeArchElement': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b || !Array.isArray(b.archElements)) return { ok: false };
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        const hasResidents = this.state.sims.some((s) => s.homeBuildingId === b.id);
        if (actor && actor.playerId !== 'ai_mayor') {
          const isOwnHome = Boolean(actorSim && actorSim.homeBuildingId === b.id);
          const isAdminEmptyHouse = this.isTownAdminAllowed(actor) && !hasResidents;
          if (!isOwnHome && !isAdminEmptyHouse) {
            return { ok: false, error: 'Solo puedes quitar tabiques de la casa de tu propio Baski.' };
          }
        }
        const idx = b.archElements.findIndex((e) => e.id === action.elementId);
        if (idx === -1) return { ok: false };
        const el = b.archElements[idx];
        const refund = Math.round((ARCH_CATALOG[el.kind]?.cost ?? 40) * 0.5);
        this.refundHouseholdOrSim(b, refund, actorSim?.id ?? action.payerSimId);
        b.archElements.splice(idx, 1);
        this.worldRevision += 1;
        return { ok: true, meshChanged: true };
      }

      case 'moveFurniture': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false, error: 'Casa no encontrada.' };
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        const hasResidents = this.state.sims.some((s) => s.homeBuildingId === b.id);
        if (actor && actor.playerId !== 'ai_mayor') {
          const isOwnHome = Boolean(actorSim && actorSim.homeBuildingId === b.id);
          const isAdminEmptyHouse = this.isTownAdminAllowed(actor) && !hasResidents;
          if (!isOwnHome && !isAdminEmptyHouse) {
            return { ok: false, error: 'Solo puedes mover muebles dentro de la casa de tu propio Baski.' };
          }
        }
        const furn = b.furniture.find((f) => f.id === action.furnitureId);
        if (!furn) return { ok: false, error: 'Objeto no encontrado.' };
        const targetFloor: 0 | 1 = (action.floor ?? furn.floor ?? 0) === 1 && b.hasSecondFloor ? 1 : 0;
        const check = canPlaceFurnitureAt(b, furn.type, action.localX, action.localZ, action.rotation, furn.id, targetFloor);
        if (!check.ok) {
          return { ok: false, error: check.reason ?? 'No se puede mover el objeto a esa posición.' };
        }
        // Cleanly dismount any Baski currently using this furniture item before moving it
        for (const sim of this.state.sims) {
          if (sim.insideHomeSlot === furn.id) {
            this.dismountSimIfMounted(sim);
            sim.activity = 'idle';
            sim.activityLabel = 'Libre';
          }
        }
        furn.localX = Number(action.localX.toFixed(2));
        furn.localZ = Number(action.localZ.toFixed(2));
        furn.rotation = action.rotation;
        furn.floor = targetFloor;
        // Gently push any unmounted Baski out of the moved furniture footprint
        for (const sim of this.state.sims) {
          if (sim.currentBuildingId === b.id && !sim.mountedFurnitureType) {
            const safe = resolveIndoorCollision(b, sim.x, sim.z);
            sim.x = safe.x;
            sim.z = safe.z;
          }
        }
        this.worldRevision += 1;
        return {
          ok: true,
          meshChanged: true,
        };
      }

      case 'createPlayerBaski': {
        if (!actor) return { ok: false, error: 'Jugador no identificado.' };
        const existing = this.state.sims.find((s) => s.ownerPlayerId === actor.playerId);
        if (existing) {
          // Player already has a living Baski -> update their look, identity & chosen age cleanly!
          const chosenAge = clamp(action.baski.age ?? existing.age, 4, 82);
          existing.name = action.baski.name.trim().slice(0, 24) || existing.name;
          existing.age = chosenAge;
          existing.lifeStage = getLifeStage(chosenAge);
          existing.maxLifespan = Math.max(chosenAge + 2, rollNaturalLifespan(chosenAge));
          existing.roleTitle = chosenAge < 18 ? 'Estudiante Escolar' : action.baski.roleTitle;
          if (chosenAge < 18) {
            existing.workBuildingId = null;
            existing.salaryPerShift = 0;
          } else if (!existing.workBuildingId) {
            const openWork = this.findAndClaimWorkplace(existing.id);
            if (openWork) {
              existing.workBuildingId = openWork.id;
              existing.salaryPerShift = 155;
            }
          }
          existing.trait = action.baski.trait;
          existing.appearance = { ...action.baski.appearance };
          existing.originalHairColor = action.baski.appearance.hairColor;
          applyAgeHairGreying(existing);
          existing.ownerPlayerName = existing.name;
          existing.ownerColor = existing.appearance.shirtColor;
          this.worldRevision += 1;
          return {
            ok: true,
            meshChanged: true,
            announcement: `${existing.name} (${existing.age}a) estrenó nuevo perfil de Baski`,
          };
        }
        // Spawn a fresh player-owned Baski starting with ALL skills at level 0!
        const created = this.ensurePlayerSim(actor.playerId, actor.name, actor.color, action.baski);
        if (action.homeBuildingId) {
          const targetHome = this.state.buildings.find((b) => b.id === action.homeBuildingId);
          if (targetHome && BUILDING_CATALOG[targetHome.typeId].category === 'residential') {
            created.homeBuildingId = targetHome.id;
          }
        }
        return {
          ok: true,
          meshChanged: true,
          announcement: `✨ ${created.name} comenzó una nueva vida en ${this.state.townName} (todas las habilidades en Nv.0)`,
        };
      }

      case 'spawnNewSim': {
        if (!this.isTownAdminAllowed(actor)) {
          return { ok: false, error: 'Solo el Admin en Modo Poblado puede añadir nuevos vecinos IA.' };
        }
        const home = this.state.buildings.find((b) => b.id === action.homeBuildingId);
        if (!home) return { ok: false };
        const def = BUILDING_CATALOG[home.typeId];
        const cap = def.residentCapacity + (home.level - 1) + getHouseInteriorSize(home).extraResidents;
        const cur = this.state.sims.filter((s) => s.homeBuildingId === home.id).length;
        if (cur >= cap) return { ok: false, error: 'Vivienda completa. Amplía o mejora la casa.' };
        const ent = getBuildingEntranceWorld(home.gx, home.gz, def.widthCells, def.depthCells, home.rotation);
        const styles: Sim['appearance']['hairStyle'][] = ['short', 'bob', 'bun', 'wavy'];
        const first = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
        const last = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
        const initAge = clamp(action.customBaski?.age ?? 22 + Math.floor(Math.random() * 18), 4, 82);
        const isMinor = initAge < 18;
        const openWork = isMinor ? undefined : this.findAndClaimWorkplace();
        const appearance = action.customBaski?.appearance
          ? { ...action.customBaski.appearance }
          : {
              skinColor: SKINS[Math.floor(Math.random() * SKINS.length)],
              hairColor: HAIRS[Math.floor(Math.random() * HAIRS.length)],
              shirtColor: SHIRTS[Math.floor(Math.random() * SHIRTS.length)],
              pantsColor: '#1e293b',
              accentColor: '#38bdf8',
              heightScale: 0.96 + Math.random() * 0.08,
              hairStyle: styles[Math.floor(Math.random() * styles.length)],
            };
        const newSim: Sim = {
          id: uid('baski'),
          name: action.customBaski?.name?.trim().slice(0, 24) || `${first} ${last}`,
          roleTitle: isMinor ? 'Estudiante Escolar' : action.customBaski?.roleTitle || (openWork ? `Empleado en ${openWork.name}` : 'Vecino Baski'),
          age: initAge,
          lifeStage: getLifeStage(initAge),
          ageProgress: 0,
          maxLifespan: rollNaturalLifespan(initAge),
          originalHairColor: appearance.hairColor,
          isPlayable: false,
          wallet: isMinor ? 120 : 950,
          bankSavings: 0,
          stockShares: 0,
          homeBuildingId: home.id,
          workBuildingId: isMinor ? null : openWork?.id ?? null,
          salaryPerShift: isMinor ? 0 : 130,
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
          // Every newly created Baski starts strictly with ALL skills at level 0!
          skills: createZeroSkills(),
          appearance,
          trait: action.customBaski?.trait || 'sociable',
          relationships: {},
          thought: '¡Qué gran poblado de Baskis!',
          mood: 84,
          autonomous: true,
        };
        applyAgeHairGreying(newSim);
        this.state.sims.push(newSim);
        this.worldRevision += 1;
        return {
          ok: true,
          meshChanged: true,
          announcement: `${newSim.name} se mudó como vecino a ${home.name}`,
        };
      }

      case 'updateBaski': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        if (!sim) return { ok: false, error: 'Baski no encontrado' };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes editar a tu propio Baski.' };
        }
        sim.name = action.baski.name.trim().slice(0, 24) || sim.name;
        sim.age = clamp(action.baski.age ?? sim.age, 4, 82);
        sim.lifeStage = getLifeStage(sim.age);
        sim.maxLifespan = Math.max(sim.age + 2, sim.maxLifespan ?? rollNaturalLifespan(sim.age));
        sim.roleTitle = sim.age < 18 ? 'Estudiante Escolar' : action.baski.roleTitle;
        if (sim.age < 18) {
          sim.workBuildingId = null;
          sim.salaryPerShift = 0;
        }
        sim.trait = action.baski.trait;
        sim.appearance = { ...action.baski.appearance };
        sim.originalHairColor = action.baski.appearance.hairColor;
        applyAgeHairGreying(sim);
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
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes controlar a tu propio Baski.' };
        }
        this.dismountSimIfMounted(sim);

        // Walking inside a residential house (around furniture, never clipping!)
        if (action.insideBuildingId) {
          const b = this.state.buildings.find((x) => x.id === action.insideBuildingId);
          if (b && BUILDING_CATALOG[b.typeId].category === 'residential') {
            const safeDestWorld = resolveIndoorCollision(b, action.worldX, action.worldZ);
            const destLoc = worldToBuildingLocal(b, safeDestWorld.x, safeDestWorld.z);
            if (sim.currentBuildingId === b.id) {
              const startLoc = worldToBuildingLocal(b, sim.x, sim.z);
              const wps = buildIndoorWaypoints(b, startLoc.localX, startLoc.localZ, destLoc.localX, destLoc.localZ);
              this.walkQueues.set(sim.id, {
                waypoints: wps,
                indoorBuildingId: b.id,
                onArrive: { buildingId: b.id, activity: 'idle', label: `En ${b.name}`, duration: 0 },
              });
              sim.activity = 'walking';
              sim.activityLabel = `Caminando por ${b.name}`;
              sim.targetX = wps[0]?.x ?? safeDestWorld.x;
              sim.targetZ = wps[0]?.z ?? safeDestWorld.z;
              return { ok: true };
            }
            // Walk outdoors around buildings to the house entrance, then inside
            const def = BUILDING_CATALOG[b.typeId];
            const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
            const startPos = sim.currentBuildingId
              ? (() => {
                  const curB = this.state.buildings.find((x) => x.id === sim.currentBuildingId);
                  if (!curB) return { x: sim.x, z: sim.z };
                  const cd = BUILDING_CATALOG[curB.typeId];
                  return getBuildingEntranceWorld(curB.gx, curB.gz, cd.widthCells, cd.depthCells, curB.rotation);
                })()
              : { x: sim.x, z: sim.z };
            if (sim.currentBuildingId) {
              sim.x = startPos.x;
              sim.z = startPos.z;
              sim.currentBuildingId = null;
            }
            const outWps = buildOutdoorObstacleWaypoints(
              this.state.buildings,
              sim.x,
              sim.z,
              ent.x,
              ent.z,
              b.id,
              this.state.unlockedSectors,
            );
            this.walkQueues.set(sim.id, {
              waypoints: outWps,
              targetBuildingId: b.id,
              onArrive: { buildingId: b.id, activity: 'idle', label: `En ${b.name}`, duration: 0 },
            });
            sim.activity = 'walking';
            sim.activityLabel = `Entrando en ${b.name}`;
            sim.targetX = outWps[0]?.x ?? ent.x;
            sim.targetZ = outWps[0]?.z ?? ent.z;
            return { ok: true };
          }
        }

        // Stepping out of a building cleanly to its front door before walking outdoors
        if (sim.currentBuildingId) {
          const curB = this.state.buildings.find((x) => x.id === sim.currentBuildingId);
          if (curB) {
            const cd = BUILDING_CATALOG[curB.typeId];
            const exitPt = getBuildingEntranceWorld(curB.gx, curB.gz, cd.widthCells, cd.depthCells, curB.rotation);
            sim.x = exitPt.x;
            sim.z = exitPt.z;
          }
          sim.currentBuildingId = null;
        }

        const waypoints = buildOutdoorObstacleWaypoints(
          this.state.buildings,
          sim.x,
          sim.z,
          action.worldX,
          action.worldZ,
          null,
          this.state.unlockedSectors,
        );
        this.walkQueues.set(sim.id, {
          waypoints,
          onArrive: { activity: 'idle', label: 'Paseando por la ciudad', duration: 0 },
        });
        sim.activity = 'walking';
        sim.activityLabel = 'Caminando hacia el destino';
        sim.targetX = waypoints[0]?.x ?? action.worldX;
        sim.targetZ = waypoints[0]?.z ?? action.worldZ;
        return { ok: true };
      }

      case 'commandSimAtBuilding': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!sim || !b) return { ok: false };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes controlar a tu propio Baski.' };
        }
        this.dismountSimIfMounted(sim);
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
        else if (def.typeId === 'school') {
          if (isSchoolAge(sim)) {
            activity = 'at_school';
            label = `En clase en ${b.name} (9:00–16:00)`;
            duration = Math.max(1.0, 16.0 - this.state.timeOfDay);
          } else {
            activity = 'working';
            label = `Impartiendo clase en ${b.name}`;
            duration = 4.0;
          }
        }
        else if (def.category === 'shop') { activity = 'shopping'; label = `Comprando en ${b.name}`; duration = 0.7; }
        else if (def.category === 'industry') { activity = 'working'; label = `Turno en ${b.name}`; duration = 4.0; }
        else if (def.category === 'civic') { activity = 'socializing'; label = `Paseando en ${b.name}`; duration = 1.4; }

        if (sim.currentBuildingId && sim.currentBuildingId !== b.id) {
          const curB = this.state.buildings.find((x) => x.id === sim.currentBuildingId);
          if (curB) {
            const cd = BUILDING_CATALOG[curB.typeId];
            const exitPt = getBuildingEntranceWorld(curB.gx, curB.gz, cd.widthCells, cd.depthCells, curB.rotation);
            sim.x = exitPt.x;
            sim.z = exitPt.z;
          }
          sim.currentBuildingId = null;
        }

        // If already inside this residential house, walk cleanly around furniture to the matching object!
        if (sim.currentBuildingId === b.id && def.category === 'residential') {
          const chosen = b.furniture.find((f) => FURNITURE_CATALOG[f.type].activity === activity) ?? b.furniture[0];
          const curLoc = worldToBuildingLocal(b, sim.x, sim.z);
          const spot = chosen ? getFurnitureInteractionSpot(b, chosen) : { localX: 0, localZ: 0, faceLocalAngle: 0 };
          const wps = buildIndoorWaypoints(b, curLoc.localX, curLoc.localZ, spot.localX, spot.localZ);
          this.walkQueues.set(sim.id, {
            waypoints: wps,
            indoorBuildingId: b.id,
            onArrive: {
              buildingId: b.id,
              furnitureId: chosen?.id,
              furnitureType: chosen?.type,
              faceWorldAngle: (b.rotation * Math.PI) / 2 + spot.faceLocalAngle,
              activity,
              label,
              duration,
            },
          });
          sim.activity = 'walking';
          sim.activityLabel = `Yendo en ${b.name}`;
          sim.targetX = wps[0]?.x ?? sim.x;
          sim.targetZ = wps[0]?.z ?? sim.z;
          return { ok: true };
        }

        const waypoints = buildOutdoorObstacleWaypoints(
          this.state.buildings,
          sim.x,
          sim.z,
          ent.x,
          ent.z,
          b.id,
          this.state.unlockedSectors,
        );
        this.walkQueues.set(sim.id, {
          waypoints,
          targetBuildingId: b.id,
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
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes controlar a tu propio Baski.' };
        }
        this.dismountSimIfMounted(sim);
        if (sim.currentBuildingId) {
          const curB = this.state.buildings.find((x) => x.id === sim.currentBuildingId);
          if (curB) {
            const cd = BUILDING_CATALOG[curB.typeId];
            const exitPt = getBuildingEntranceWorld(curB.gx, curB.gz, cd.widthCells, cd.depthCells, curB.rotation);
            sim.x = exitPt.x;
            sim.z = exitPt.z;
          }
          sim.currentBuildingId = null;
        }
        const waypoints = buildOutdoorObstacleWaypoints(
          this.state.buildings,
          sim.x,
          sim.z,
          target.x + 1.1,
          target.z + 0.6,
          null,
          this.state.unlockedSectors,
        );
        this.walkQueues.set(sim.id, {
          waypoints,
          onArrive: { activity: 'socializing', label: `Charlando con ${target.name}`, duration: 1.2, targetSimId: target.id },
        });
        sim.activity = 'walking';
        sim.activityLabel = `Acercándose a ${target.name}`;
        return { ok: true };
      }

      case 'useFurniture': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        const furn = b?.furniture.find((f) => f.id === action.furnitureId);
        if (!sim || !b || !furn) return { ok: false, error: 'Objeto no disponible' };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes controlar a tu propio Baski.' };
        }
        this.dismountSimIfMounted(sim);
        const cat = FURNITURE_CATALOG[furn.type];
        const def = BUILDING_CATALOG[b.typeId];
        const spot = getFurnitureInteractionSpot(b, furn);
        const faceWorldAngle = (b.rotation * Math.PI) / 2 + spot.faceLocalAngle;

        const duration =
          cat.activity === 'sleeping'
            ? 4.0
            : cat.activity === 'coffee'
              ? 0.45
              : cat.activity === 'showering'
                ? 0.6
                : 1.3;

        const alreadyInside = sim.currentBuildingId === b.id;
        sim.currentFloor = furn.floor ?? 0;
        if (alreadyInside) {
          const curLoc = worldToBuildingLocal(b, sim.x, sim.z);
          const wps = buildIndoorWaypoints(b, curLoc.localX, curLoc.localZ, spot.localX, spot.localZ);
          this.walkQueues.set(sim.id, {
            waypoints: wps,
            indoorBuildingId: b.id,
            onArrive: {
              buildingId: b.id,
              furnitureId: furn.id,
              furnitureType: furn.type,
              faceWorldAngle,
              activity: cat.activity,
              label: `${cat.actionLabel} (${cat.name.split(' ')[0]})`,
              duration,
            },
          });
          sim.activity = 'walking';
          sim.activityLabel = `Yendo a ${cat.name}`;
          sim.targetX = wps[0]?.x ?? sim.x;
          sim.targetZ = wps[0]?.z ?? sim.z;
          return { ok: true };
        }

        // Walk outdoors around buildings to house entrance, then step cleanly to furniture interaction spot
        if (sim.currentBuildingId) {
          const curB = this.state.buildings.find((x) => x.id === sim.currentBuildingId);
          if (curB) {
            const cd = BUILDING_CATALOG[curB.typeId];
            const exitPt = getBuildingEntranceWorld(curB.gx, curB.gz, cd.widthCells, cd.depthCells, curB.rotation);
            sim.x = exitPt.x;
            sim.z = exitPt.z;
          }
          sim.currentBuildingId = null;
        }
        const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
        const outWps = buildOutdoorObstacleWaypoints(
          this.state.buildings,
          sim.x,
          sim.z,
          ent.x,
          ent.z,
          b.id,
          this.state.unlockedSectors,
        );
        this.walkQueues.set(sim.id, {
          waypoints: outWps,
          targetBuildingId: b.id,
          onArrive: {
            buildingId: b.id,
            furnitureId: furn.id,
            furnitureType: furn.type,
            faceWorldAngle,
            activity: cat.activity,
            label: `${cat.actionLabel} (${cat.name.split(' ')[0]})`,
            duration,
          },
        });
        sim.activity = 'walking';
        sim.activityLabel = `Yendo a ${cat.name}`;
        sim.targetX = outWps[0]?.x ?? ent.x;
        sim.targetZ = outWps[0]?.z ?? ent.z;
        return { ok: true };
      }

      case 'socialInteract': {
        const a = this.state.sims.find((s) => s.id === action.simId);
        const b = this.state.sims.find((s) => s.id === action.targetSimId);
        if (!a || !b || a.id === b.id) return { ok: false, error: 'Baski no encontrado' };
        if (!this.canActorControlSim(a, actor)) {
          return { ok: false, error: 'Solo puedes controlar a tu propio Baski.' };
        }
        const [linkA, linkB] = ensureSocialLink(a, b);
        const stageA = a.lifeStage ?? getLifeStage(a.age);
        const stageB = b.lifeStage ?? getLifeStage(b.age);
        const areAdults = (stageA === 'adult' || stageA === 'elder') && (stageB === 'adult' || stageB === 'elder');
        const isFamily = linkA.status === 'familia' || a.parentIds?.includes(b.id) || b.parentIds?.includes(a.id);

        // Move Baski A closer to Baski B if far away
        const dist = Math.hypot(a.x - b.x, a.z - b.z);
        if (dist > 3.2 && action.interaction !== 'have_baby') {
          this.dismountSimIfMounted(a);
          if (a.currentBuildingId) {
            const curB = this.state.buildings.find((x) => x.id === a.currentBuildingId);
            if (curB) {
              const cd = BUILDING_CATALOG[curB.typeId];
              const exitPt = getBuildingEntranceWorld(curB.gx, curB.gz, cd.widthCells, cd.depthCells, curB.rotation);
              a.x = exitPt.x;
              a.z = exitPt.z;
            }
            a.currentBuildingId = null;
          }
          const wps = buildOutdoorObstacleWaypoints(
            this.state.buildings,
            a.x,
            a.z,
            b.x + 0.95,
            b.z + 0.55,
            null,
            this.state.unlockedSectors,
          );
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
          this.pushChronicle(
            '💍',
            '¡Boda en el poblado!',
            `${a.name} y ${b.name} se casaron y celebraron su enlace en ${this.state.townName}.`,
            'life',
          );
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
          this.pushChronicle(
            '👶',
            '¡Nacimiento Baski!',
            `Nació ${baby.name}, hijo/a de ${a.name.split(' ')[0]} y ${b.name.split(' ')[0]}.`,
            'life',
          );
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
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes mudar a tu propio Baski.' };
        }
        sim.homeBuildingId = b.id;
        return { ok: true };
      }

      case 'assignSimJob': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!sim || !b) return { ok: false };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes cambiar el empleo de tu propio Baski.' };
        }
        if (sim.age < 18) {
          return { ok: false, error: 'Los menores de 18 años asisten a la escuela y aún no pueden trabajar.' };
        }
        const def = BUILDING_CATALOG[b.typeId];
        const maxStaff = this.getMaxStaff(b);
        if (maxStaff <= 0) {
          return { ok: false, error: `${b.name} no dispone de puestos de trabajo.` };
        }
        if (!this.allocateWorkplaceSlot(b, sim.id)) {
          return {
            ok: false,
            error: `Plantilla completa en ${b.name} (${maxStaff}/${maxStaff} puestos ocupados por Baskis). Mejora el edificio para abrir más plazas.`,
          };
        }
        sim.workBuildingId = b.id;
        const jobSkill = getJobSkillForBuilding(b.typeId);
        const skillLvl = Math.floor(getSimSkillValue(sim.skills, jobSkill));
        let rankEntry: (typeof CAREER_RANKS)[number] = CAREER_RANKS[0];
        for (const r of CAREER_RANKS) {
          if (skillLvl >= r.minSkill) rankEntry = r;
        }
        sim.careerRank = rankEntry.rank;
        const baseSalary =
          b.typeId === 'school'
            ? 150 + b.level * 15
            : def.category === 'industry'
              ? 165 + b.level * 15
              : 135 + b.level * 15;
        sim.roleTitle = `${rankEntry.title} · ${b.name}`;
        sim.salaryPerShift = Math.round(baseSalary * rankEntry.salaryMult);
        return { ok: true };
      }

      case 'claimMilestone': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        if (!sim) return { ok: false, error: 'Baski no encontrado.' };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes reclamar metas para tu propio Baski.' };
        }
        const def = MILESTONE_BY_ID[action.milestoneId];
        if (!def) return { ok: false, error: 'Meta desconocida.' };
        const claimed = Array.isArray(sim.claimedMilestones) ? sim.claimedMilestones : [];
        if (claimed.includes(def.id)) {
          return { ok: false, error: 'Esta meta ya fue cobrada.' };
        }
        const ev = evaluateMilestone(def.id, sim, this.state);
        if (!ev.completed) {
          return { ok: false, error: `Aún no completaste "${def.title}" (${ev.progressLabel}).` };
        }
        sim.claimedMilestones = [...claimed, def.id];
        sim.wallet = Math.round((sim.wallet + def.reward) * 100) / 100;
        sim.needs.fun = clamp(sim.needs.fun + 16, 0, 100);
        sim.thought = `¡Cumplí mi meta "${def.title}" y gané +€${def.reward}! 🏆`;
        this.pushChronicle(
          def.icon,
          `Meta lograda: ${def.title}`,
          `${sim.name} completó "${def.title}" y recibió una recompensa de +€${def.reward}.`,
          'career',
        );
        return {
          ok: true,
          announcement: `🏆 ${sim.name} completó "${def.title}" (+€${def.reward} a su cartera)`,
          popups: [
            {
              id: uid('pop'),
              x: sim.x,
              y: 3.3,
              z: sim.z,
              text: `${def.icon} ¡Meta! +€${def.reward}`,
              color: '#fbbf24',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'toggleSimAutonomous': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        if (!sim) return { ok: false };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes ajustar la autonomía de tu propio Baski.' };
        }
        sim.autonomous = !sim.autonomous;
        return { ok: true };
      }

      case 'setWeather': {
        this.state.weather = action.weather;
        return { ok: true };
      }

      case 'setTimeOfDay': {
        const nextHour = ((action.hour % 24) + 24) % 24;
        this.state.timeOfDay = nextHour;
        const bus = this.state.schoolBus;
        if (bus) {
          if (nextHour < 7.9) bus.lastMorningDay = 0;
          if (nextHour < 15.9) bus.lastAfternoonDay = 0;
          if (nextHour >= 18.0 || nextHour < 7.5) {
            this.resetSchoolBusToParked();
          }
        }
        return { ok: true };
      }

      case 'setSimSpeed': {
        this.simSpeed = action.speed;
        return { ok: true };
      }

      case 'setTaxRate': {
        if (!this.isTownAdminAllowed(actor)) {
          return { ok: false, error: 'Activa "Admin Manual" en Modo Poblado para cambiar impuestos.' };
        }
        this.state.taxRate = clamp(action.rate, 0.05, 0.25);
        return { ok: true };
      }

      case 'setTownControlMode': {
        this.state.townControlMode = action.mode;
        this.state.townAdminName = action.mode === 'admin' ? actorName : null;
        return {
          ok: true,
          announcement:
            action.mode === 'admin'
              ? `👑 ${actorName} asumió el control Admin de la Alcaldía`
              : `🤖 La IA Alcaldesa retomó el crecimiento automático de ${this.state.townName}`,
        };
      }

      case 'unlockMapSector': {
        if (!this.isTownAdminAllowed(actor)) {
          return {
            ok: false,
            error: 'Activa "Admin Manual" en Modo Poblado para ampliar cuadrículas del mapa.',
          };
        }
        const key = getSectorKey(action.sx, action.sz);
        const meta = MAP_SECTORS.find((m) => m.key === key);
        if (!meta) return { ok: false, error: 'Cuadrícula fuera del valle de Bilbao.' };
        const unlocked = normalizeUnlockedSectors(this.state.unlockedSectors);
        if (unlocked.includes(key)) {
          return { ok: false, error: `${meta.name} ya está desbloqueada.` };
        }
        if (!isSectorAdjacentToUnlocked(action.sx, action.sz, unlocked)) {
          return { ok: false, error: 'Debes desbloquear una cuadrícula adyacente a tu territorio actual.' };
        }
        const extraBefore = Math.max(0, unlocked.length - 1);
        const cost = getSectorPurchaseCost(extraBefore);
        if (this.state.treasury < cost) {
          return { ok: false, error: `Tesorería insuficiente: necesitas €${cost.toLocaleString('es-ES')}.` };
        }
        this.state.treasury -= cost;
        this.state.unlockedSectors = [...unlocked, key];
        this.worldRevision += 1;
        const newDailyTax = getExtraSectorsDailyTax(extraBefore + 1);
        const bounds = getSectorGridBounds(action.sx, action.sz);
        const cx = ((bounds.minGx + bounds.maxGx) / 2) * CELL_SIZE;
        const cz = ((bounds.minGz + bounds.maxGz) / 2) * CELL_SIZE;
        return {
          ok: true,
          meshChanged: true,
          announcement: `🗺️ ${actorName} amplió el mapa hacia ${meta.name} (-€${cost.toLocaleString('es-ES')} · Impuesto territorial: €${newDailyTax}/día)`,
          popups: [
            {
              id: uid('pop'),
              x: cx,
              y: 6,
              z: cz,
              text: `🗺️ ¡${meta.name} desbloqueada!`,
              color: '#38bdf8',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'togglePolicy': {
        if (!this.isTownAdminAllowed(actor)) {
          return { ok: false, error: 'Activa "Admin Manual" para gestionar las políticas municipales.' };
        }
        const eco = (this.state.economy = this.state.economy ?? createDefaultTownEconomy());
        const key = action.policy;
        const meta = MUNICIPAL_POLICY_META[key];
        if (!meta) return { ok: false, error: 'Política desconocida.' };
        eco.policies[key] = !eco.policies[key];
        return {
          ok: true,
          announcement: eco.policies[key]
            ? `${meta.icon} Política activada: ${meta.label} (-€${meta.dailyCost}/día)`
            : `${meta.icon} Política desactivada: ${meta.label}`,
        };
      }

      case 'municipalLoan': {
        if (!this.isTownAdminAllowed(actor)) {
          return { ok: false, error: 'Activa "Admin Manual" para solicitar o amortizar créditos municipales.' };
        }
        const eco = (this.state.economy = this.state.economy ?? createDefaultTownEconomy());
        const amt = Math.max(500, Math.round(action.amount));
        if (action.mode === 'borrow') {
          const room = 25000 - eco.loanBalance;
          if (room < 500) return { ok: false, error: 'Límite de deuda municipal alcanzado (€25.000).' };
          const grant = Math.min(amt, room);
          eco.loanBalance += grant;
          this.state.treasury += grant;
          return {
            ok: true,
            announcement: `🏦 Crédito municipal recibido: +€${grant.toLocaleString('es-ES')} (Deuda: €${eco.loanBalance.toLocaleString('es-ES')} al ${Math.round(eco.loanInterestRate * 100)}%/día)`,
          };
        } else {
          if (eco.loanBalance <= 0) return { ok: false, error: 'El ayuntamiento no tiene deuda pendiente.' };
          const pay = Math.min(amt, eco.loanBalance, Math.max(0, Math.floor(this.state.treasury)));
          if (pay <= 0) return { ok: false, error: 'Tesorería insuficiente para amortizar deuda.' };
          this.state.treasury -= pay;
          eco.loanBalance -= pay;
          return {
            ok: true,
            announcement: `🏦 Deuda amortizada: -€${pay.toLocaleString('es-ES')} (Pendiente: €${eco.loanBalance.toLocaleString('es-ES')})`,
          };
        }
      }

      case 'baskiFinance': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        if (!sim) return { ok: false, error: 'Baski no encontrado.' };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes gestionar las finanzas de tu propio Baski.' };
        }
        const eco = (this.state.economy = this.state.economy ?? createDefaultTownEconomy());
        sim.bankSavings = sim.bankSavings ?? 0;
        sim.stockShares = sim.stockShares ?? 0;

        if (action.operation === 'deposit_savings') {
          const amt = Math.min(Math.max(0, Math.round(action.amount)), Math.floor(sim.wallet));
          if (amt <= 0) return { ok: false, error: 'No tienes saldo suficiente en tu cartera.' };
          sim.wallet = Math.round((sim.wallet - amt) * 100) / 100;
          sim.bankSavings = Math.round((sim.bankSavings + amt) * 100) / 100;
          return {
            ok: true,
            announcement: `🏦 ${sim.name.split(' ')[0]} ingresó €${amt.toLocaleString('es-ES')} en su Caja de Ahorros (+4%/día)`,
          };
        }
        if (action.operation === 'withdraw_savings') {
          const amt = Math.min(Math.max(0, Math.round(action.amount)), Math.floor(sim.bankSavings));
          if (amt <= 0) return { ok: false, error: 'No tienes fondos en tu Caja de Ahorros.' };
          sim.bankSavings = Math.round((sim.bankSavings - amt) * 100) / 100;
          sim.wallet = Math.round((sim.wallet + amt) * 100) / 100;
          return {
            ok: true,
            announcement: `💵 ${sim.name.split(' ')[0]} retiró €${amt.toLocaleString('es-ES')} a su cartera`,
          };
        }
        if (action.operation === 'buy_stock') {
          const shares = Math.max(1, Math.floor(action.amount));
          const totalCost = Math.round(shares * eco.bilboIndexPrice);
          if (sim.wallet < totalCost) {
            return { ok: false, error: `Necesitas €${totalCost.toLocaleString('es-ES')} para comprar ${shares} acción(es).` };
          }
          sim.wallet = Math.round((sim.wallet - totalCost) * 100) / 100;
          sim.stockShares += shares;
          return {
            ok: true,
            announcement: `📈 ${sim.name.split(' ')[0]} compró ${shares} acción(es) del Índice BilboSim (€${eco.bilboIndexPrice}/acc.)`,
          };
        }
        if (action.operation === 'sell_stock') {
          const shares = Math.min(Math.max(1, Math.floor(action.amount)), sim.stockShares);
          if (shares <= 0) return { ok: false, error: 'No tienes acciones para vender.' };
          const proceeds = Math.round(shares * eco.bilboIndexPrice);
          sim.stockShares -= shares;
          sim.wallet = Math.round((sim.wallet + proceeds) * 100) / 100;
          return {
            ok: true,
            announcement: `💰 ${sim.name.split(' ')[0]} vendió ${shares} acción(es) por +€${proceeds.toLocaleString('es-ES')}`,
          };
        }
        return { ok: false };
      }

      case 'customizeHouse': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b || BUILDING_CATALOG[b.typeId].category !== 'residential') {
          return { ok: false, error: 'Solo puedes pintar paredes y cambiar suelos en viviendas.' };
        }
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        const hasResidents = this.state.sims.some((s) => s.homeBuildingId === b.id);
        if (actor && actor.playerId !== 'ai_mayor') {
          const isOwnHome = Boolean(actorSim && actorSim.homeBuildingId === b.id);
          const isAdminEmptyHouse = this.isTownAdminAllowed(actor) && !hasResidents;
          if (!isOwnHome && !isAdminEmptyHouse) {
            return { ok: false, error: 'Solo puedes decorar la casa de tu propio Baski.' };
          }
        }
        let totalCost = 0;
        const changes: string[] = [];
        if (action.floorMaterial && action.floorMaterial !== (b.floorMaterial ?? 'parquet')) {
          const fm = FLOOR_MATERIALS[action.floorMaterial];
          if (fm) {
            totalCost += fm.cost;
            changes.push(`suelo ${fm.name}`);
          }
        }
        if (action.wallPaint && action.wallPaint !== (b.wallPaint ?? 'crema')) {
          const wp = WALL_PAINTS[action.wallPaint];
          if (wp) {
            totalCost += wp.cost;
            changes.push(`paredes ${wp.name}`);
          }
        }
        if (changes.length === 0) return { ok: true };
        if (totalCost > 0) {
          const charge = this.chargeHouseholdOrSim(b, totalCost, actorSim?.id ?? action.payerSimId);
          if (!charge.ok) return { ok: false, error: charge.error };
        }
        if (action.floorMaterial) b.floorMaterial = action.floorMaterial;
        if (action.wallPaint) b.wallPaint = action.wallPaint;
        this.worldRevision += 1;
        return {
          ok: true,
          meshChanged: true,
          announcement: `🎨 Reforma en ${b.name}: ${changes.join(' y ')}${totalCost > 0 ? ` (-€${totalCost})` : ''}`,
        };
      }

      case 'buildSecondFloor': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b || BUILDING_CATALOG[b.typeId].category !== 'residential') {
          return { ok: false, error: 'Vivienda no encontrada.' };
        }
        if (b.hasSecondFloor) return { ok: false, error: 'Esta vivienda ya cuenta con 2ª planta y escaleras.' };
        if (!b.ownerSimId) {
          return { ok: false, error: 'Compra primero la vivienda a la Alcaldía para construir la 2ª planta.' };
        }
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        if (actor && actor.playerId !== 'ai_mayor' && actorSim && actorSim.homeBuildingId !== b.id) {
          return { ok: false, error: 'Solo puedes construir la 2ª planta en la casa de tu propio Baski.' };
        }
        const cost = getSecondFloorCost(b);
        const charge = this.chargeHouseholdOrSim(b, cost, actorSim?.id ?? action.payerSimId);
        if (!charge.ok) return { ok: false, error: charge.error };
        b.hasSecondFloor = true;
        this.worldRevision += 1;
        this.pushChronicle('🏗️', `2ª Planta en ${b.name}`, `${charge.payerLabel} construyó la segunda planta con escalera de roble.`, 'life');
        return {
          ok: true,
          meshChanged: true,
          announcement: `🏗️ ¡2ª Planta y escalera construidas en ${b.name}! (-€${cost.toLocaleString('es-ES')})`,
        };
      }

      case 'adoptPet': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        if (!sim) return { ok: false, error: 'Baski no encontrado.' };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes adoptar mascotas para tu propio Baski.' };
        }
        if (!Array.isArray(this.state.pets)) this.state.pets = [];
        const ownedPets = this.state.pets.filter((p) => p.ownerSimId === sim.id);
        if (ownedPets.length >= 2) {
          return { ok: false, error: 'Cada Baski puede tener hasta 2 mascotas a la vez.' };
        }
        if (sim.wallet < PET_ADOPTION_COST) {
          return { ok: false, error: `Necesitas €${PET_ADOPTION_COST} en tu cartera para adoptar una mascota.` };
        }
        sim.wallet = Math.round((sim.wallet - PET_ADOPTION_COST) * 100) / 100;
        const cleanName = action.name.trim().slice(0, 18) || (action.species === 'dog' ? 'Txiki' : 'Misu');
        const pet: PetItem = {
          id: uid('pet'),
          name: cleanName,
          species: action.species,
          breedColor: action.breedColor || '#c98e46',
          ownerSimId: sim.id,
          homeBuildingId: sim.homeBuildingId,
          x: sim.x + 0.85,
          z: sim.z + 0.65,
          targetX: sim.x + 0.85,
          targetZ: sim.z + 0.65,
          facing: 0,
          happiness: 92,
          hunger: 88,
          energy: 90,
          moodLabel: 'Feliz',
        };
        this.state.pets.push(pet);
        sim.needs.fun = clamp(sim.needs.fun + 24, 0, 100);
        sim.needs.social = clamp(sim.needs.social + 18, 0, 100);
        this.worldRevision += 1;
        this.pushChronicle(
          action.species === 'dog' ? '🐶' : '🐱',
          `¡${cleanName} se une a la familia!`,
          `${sim.name} adoptó a ${cleanName} (${action.species === 'dog' ? 'Perro' : 'Gato'}).`,
          'life',
        );
        return {
          ok: true,
          meshChanged: true,
          announcement: `${action.species === 'dog' ? '🐶' : '🐱'} ${sim.name.split(' ')[0]} adoptó a ${cleanName} (-€${PET_ADOPTION_COST})`,
          popups: [
            {
              id: uid('pop'),
              x: pet.x,
              y: 1.6,
              z: pet.z,
              text: `${action.species === 'dog' ? '🐶' : '🐱'} ¡Hola ${cleanName}!`,
              color: '#fbbf24',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'carePet': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const pet = (this.state.pets ?? []).find((p) => p.id === action.petId);
        if (!sim || !pet) return { ok: false, error: 'Mascota no encontrada.' };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes cuidar a las mascotas de tu propio Baski.' };
        }
        if (action.care === 'feed') {
          const cost = 10;
          if (sim.wallet >= cost) sim.wallet = Math.round((sim.wallet - cost) * 100) / 100;
          pet.hunger = 100;
          pet.happiness = clamp(pet.happiness + 14, 0, 100);
          pet.moodLabel = 'Comiendo feliz';
          return {
            ok: true,
            popups: [{ id: uid('pop'), x: pet.x, y: 1.4, z: pet.z, text: `🍖 ${pet.name} +100%`, color: '#34d399', createdAt: Date.now() }],
          };
        }
        if (action.care === 'play') {
          pet.happiness = 100;
          pet.energy = clamp(pet.energy - 10, 15, 100);
          pet.moodLabel = 'Jugando';
          sim.needs.fun = clamp(sim.needs.fun + 24, 0, 100);
          sim.needs.social = clamp(sim.needs.social + 16, 0, 100);
          return {
            ok: true,
            popups: [{ id: uid('pop'), x: pet.x, y: 1.5, z: pet.z, text: `🎾 ¡Jugando con ${pet.name}!`, color: '#fbbf24', createdAt: Date.now() }],
          };
        }
        // Walk pet to nearest Plaza Park (or promenade)
        const plaza = this.state.buildings.find((b) => b.typeId === 'plaza_park');
        const dest = plaza
          ? getBuildingEntranceWorld(plaza.gx, plaza.gz, BUILDING_CATALOG[plaza.typeId].widthCells, BUILDING_CATALOG[plaza.typeId].depthCells, plaza.rotation)
          : { x: 0, z: -2 };
        pet.targetX = dest.x + 1.0;
        pet.targetZ = dest.z + 0.6;
        pet.happiness = 100;
        pet.lastWalkDay = this.state.day;
        pet.moodLabel = 'De paseo por el parque';
        sim.needs.fun = clamp(sim.needs.fun + 20, 0, 100);
        sim.skills.fitness = clamp(getSimSkillValue(sim.skills, 'fitness') + 0.25, 0, 10);
        return {
          ok: true,
          announcement: `🐾 ${sim.name.split(' ')[0]} sacó a pasear a ${pet.name} por el parque (+Ánimo y Físico)`,
          popups: [{ id: uid('pop'), x: pet.x, y: 1.5, z: pet.z, text: `🐾 Paseo con ${pet.name}`, color: '#38bdf8', createdAt: Date.now() }],
        };
      }

      case 'buyVehicle': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const veh = VEHICLE_CATALOG[action.vehicle];
        if (!sim || !veh) return { ok: false, error: 'Vehículo no válido.' };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes comprar vehículos para tu propio Baski.' };
        }
        if (sim.ownedVehicle === action.vehicle) return { ok: false, error: 'Ya posees este vehículo.' };
        const liquid = sim.wallet + (sim.bankSavings ?? 0);
        if (liquid < veh.cost) {
          return { ok: false, error: `Necesitas €${veh.cost.toLocaleString('es-ES')} (cartera + ahorros).` };
        }
        let rem = veh.cost;
        const fromW = Math.min(sim.wallet, rem);
        sim.wallet = Math.round((sim.wallet - fromW) * 100) / 100;
        rem -= fromW;
        if (rem > 0) sim.bankSavings = Math.round(((sim.bankSavings ?? 0) - rem) * 100) / 100;
        sim.ownedVehicle = action.vehicle;
        this.worldRevision += 1;
        this.pushChronicle(veh.icon, `${sim.name.split(' ')[0]} estrena vehículo`, `Compró ${veh.name} (+${Math.round((veh.speedMult - 1) * 100)}% velocidad).`, 'life');
        return {
          ok: true,
          meshChanged: true,
          announcement: `${veh.icon} ${sim.name.split(' ')[0]} compró ${veh.name} (-€${veh.cost.toLocaleString('es-ES')})`,
        };
      }

      case 'useMetro': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        const station = this.state.buildings.find((b) => b.id === action.targetStationId && b.typeId === 'metro_station');
        if (!sim || !station) return { ok: false, error: 'Estación de Metro Bilbao no encontrada.' };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes mover a tu propio Baski.' };
        }
        const ticket = 2;
        if (sim.wallet >= ticket) {
          sim.wallet = Math.round((sim.wallet - ticket) * 100) / 100;
          this.state.treasury += ticket;
        }
        this.dismountSimIfMounted(sim);
        this.walkQueues.delete(sim.id);
        const def = BUILDING_CATALOG[station.typeId];
        const ent = getBuildingEntranceWorld(station.gx, station.gz, def.widthCells, def.depthCells, station.rotation);
        sim.currentBuildingId = null;
        sim.currentFloor = 0;
        sim.x = ent.x;
        sim.z = ent.z;
        sim.targetX = ent.x;
        sim.targetZ = ent.z;
        sim.activity = 'idle';
        sim.activityLabel = `En ${station.name}`;
        sim.thought = `¡Qué rápido es el Metro Bilbao! Ya llegué a ${station.name}.`;
        return {
          ok: true,
          announcement: `🚇 ${sim.name.split(' ')[0]} viajó en Metro Bilbao hasta ${station.name} (-€${ticket})`,
          popups: [
            {
              id: uid('pop'),
              x: ent.x,
              y: 2.6,
              z: ent.z,
              text: `🚇 ${station.name}`,
              color: '#f43f5e',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'hostParty': {
        const host = this.state.sims.find((s) => s.id === action.hostSimId);
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!host || !b || BUILDING_CATALOG[b.typeId].category !== 'residential') {
          return { ok: false, error: 'Solo puedes celebrar fiestas en una vivienda.' };
        }
        if (!this.canActorControlSim(host, actor)) {
          return { ok: false, error: 'Solo puedes organizar fiestas con tu propio Baski.' };
        }
        const partyCost = 95;
        if (host.wallet < partyCost) {
          return { ok: false, error: `Necesitas €${partyCost} para catering y decoración de la fiesta.` };
        }
        host.wallet = Math.round((host.wallet - partyCost) * 100) / 100;
        const themeLabel =
          action.theme === 'cena'
            ? 'Cena en casa'
            : action.theme === 'cumpleanos'
              ? 'Fiesta de Cumpleaños'
              : 'Fiesta Multijugador';
        const guests = this.state.sims
          .filter((s) => s.id !== host.id && (action.guestSimIds.length === 0 || action.guestSimIds.includes(s.id)))
          .slice(0, 6);

        if (!Array.isArray(this.state.activeParties)) this.state.activeParties = [];
        const party: HouseParty = {
          id: uid('party'),
          hostSimId: host.id,
          hostName: host.name,
          buildingId: b.id,
          buildingName: b.name,
          theme: action.theme,
          guestSimIds: guests.map((g) => g.id),
          startedDay: this.state.day,
          endsAtHour: (this.state.timeOfDay + 3.5) % 24,
        };
        this.state.activeParties = this.state.activeParties.filter((p) => p.buildingId !== b.id);
        this.state.activeParties.push(party);

        // Bring host & invited guests straight into the house to celebrate together!
        const def = BUILDING_CATALOG[b.typeId];
        const center = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
        const participants = [host, ...guests];
        participants.forEach((pSim, idx) => {
          this.dismountSimIfMounted(pSim);
          this.walkQueues.delete(pSim.id);
          const ang = (idx / Math.max(1, participants.length)) * Math.PI * 2;
          const pt = resolveIndoorCollision(b, center.x + Math.cos(ang) * 1.8, center.z + Math.sin(ang) * 1.8, 0);
          pSim.currentBuildingId = b.id;
          pSim.currentFloor = 0;
          pSim.x = pt.x;
          pSim.z = pt.z;
          pSim.targetX = pt.x;
          pSim.targetZ = pt.z;
          pSim.activity = 'partying';
          pSim.activityLabel = `🎉 ${themeLabel}`;
          pSim.activityTimer = 3.2;
          pSim.needs.fun = clamp(pSim.needs.fun + 28, 0, 100);
          pSim.needs.social = clamp(pSim.needs.social + 34, 0, 100);
          pSim.needs.hunger = clamp(pSim.needs.hunger + 35, 0, 100);
          if (pSim.id !== host.id) {
            const [link, rev] = ensureSocialLink(host, pSim);
            link.friendship = clamp(link.friendship + 14, 0, 100);
            rev.friendship = clamp(rev.friendship + 14, 0, 100);
          }
        });
        this.pushChronicle('🎉', `${themeLabel} en ${b.name}`, `${host.name} invitó a ${guests.length} vecinos/jugadores a celebrar.`, 'life');
        return {
          ok: true,
          announcement: `🎉 ¡${themeLabel} en ${b.name}! ${host.name.split(' ')[0]} invitó a ${guests.length} Baskis (-€${partyCost})`,
          popups: [
            {
              id: uid('pop'),
              x: center.x,
              y: 3.6,
              z: center.z,
              text: `🎉 ¡${themeLabel}!`,
              color: '#f472b6',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'buyBusiness': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        if (!b) return { ok: false, error: 'Edificio no encontrado.' };
        const def = BUILDING_CATALOG[b.typeId];
        if (def.category !== 'shop' && def.category !== 'industry') {
          return { ok: false, error: 'Solo puedes comprar tiendas o industrias como negocio privado.' };
        }
        if (b.ownerSimId) {
          return { ok: false, error: `Este negocio ya pertenece a ${b.ownerName ?? 'otro Baski'}.` };
        }
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        const buyer = actorSim ?? this.state.sims.find((s) => s.id === action.simId);
        if (!buyer) return { ok: false, error: 'No se encontró tu Baski comprador.' };
        if (buyer.age < 18) return { ok: false, error: 'Los menores de 18 años no pueden comprar empresas.' };

        const eco = (this.state.economy = this.state.economy ?? createDefaultTownEconomy());
        const price = getBusinessPurchasePrice(b, eco.costOfLivingMult);
        const liquid = buyer.wallet + (buyer.bankSavings ?? 0);
        if (liquid < price) {
          return {
            ok: false,
            error: `Necesitas €${price.toLocaleString('es-ES')} (tienes €${Math.round(liquid).toLocaleString('es-ES')} entre cartera y ahorros).`,
          };
        }
        let rem = price;
        const fromW = Math.min(buyer.wallet, rem);
        buyer.wallet = Math.round((buyer.wallet - fromW) * 100) / 100;
        rem -= fromW;
        if (rem > 0) buyer.bankSavings = Math.round(((buyer.bankSavings ?? 0) - rem) * 100) / 100;

        b.ownerSimId = buyer.id;
        b.ownerName = buyer.name;
        this.state.treasury = Math.round(this.state.treasury + price);
        this.worldRevision += 1;
        this.pushChronicle('💼', `${buyer.name} compró ${b.name}`, `Negocio privado adquirido por €${price.toLocaleString('es-ES')}.`, 'economy');
        return {
          ok: true,
          meshChanged: true,
          announcement: `💼 ¡${buyer.name} compró ${b.name}! Ahora controla precios, plantilla y cobra beneficios diarios.`,
        };
      }

      case 'hireBusinessBaski': {
        const b = this.state.buildings.find((x) => x.id === action.buildingId);
        const target = this.state.sims.find((s) => s.id === action.targetSimId);
        if (!b || !target) return { ok: false, error: 'Negocio o Baski no encontrado.' };
        const actorSim = actor ? this.state.sims.find((s) => s.ownerPlayerId === actor.playerId) : undefined;
        const isOwner = Boolean(actorSim && b.ownerSimId === actorSim.id);
        const isAdmin = this.isTownAdminAllowed(actor);
        if (actor && !isOwner && !isAdmin) {
          return { ok: false, error: 'Solo el dueño del negocio o el Admin puede contratar/despedir personal.' };
        }
        if (action.fire) {
          if (target.workBuildingId !== b.id) return { ok: false, error: 'Este Baski no trabaja aquí.' };
          target.workBuildingId = null;
          target.salaryPerShift = 0;
          return { ok: true, announcement: `📋 ${target.name} dejó la plantilla de ${b.name}.` };
        }
        if (target.age < 18) return { ok: false, error: 'Los menores de 18 años deben asistir a la escuela.' };
        const def = BUILDING_CATALOG[b.typeId];
        const maxStaff = def.workerSlots + (b.level - 1);
        const assigned = this.state.sims.filter((s) => s.workBuildingId === b.id && s.id !== target.id).length;
        if (assigned >= maxStaff) {
          return { ok: false, error: `Plantilla completa (${maxStaff}/${maxStaff}). Mejora el nivel del edificio para ampliar puestos.` };
        }
        if (assigned + b.hiredNpcWorkers >= maxStaff && b.hiredNpcWorkers > 0) {
          b.hiredNpcWorkers = Math.max(0, maxStaff - assigned - 1);
        }
        target.workBuildingId = b.id;
        target.salaryPerShift = Math.round(135 + (b.level - 1) * 35);
        return {
          ok: true,
          announcement: `🤝 ¡${target.name} contratado en ${b.name} (€${target.salaryPerShift}/turno)!`,
        };
      }

      case 'visitHospital': {
        const sim = this.state.sims.find((s) => s.id === action.simId);
        if (!sim) return { ok: false, error: 'Baski no encontrado.' };
        if (!this.canActorControlSim(sim, actor)) {
          return { ok: false, error: 'Solo puedes llevar al hospital a tu propio Baski.' };
        }
        const hosp =
          this.state.buildings.find((b) => b.id === action.hospitalBuildingId && b.typeId === 'hospital') ??
          this.state.buildings.find((b) => b.typeId === 'hospital');
        if (!hosp) return { ok: false, error: 'No hay ningún Hospital construido en el poblado todavía.' };
        const copay = sim.wallet >= 45 ? 45 : 0;
        sim.wallet = Math.round((sim.wallet - copay) * 100) / 100;
        if (copay > 0) this.state.treasury += copay;
        sim.illness = null;
        sim.vitalDanger = null;
        sim.needs.energy = clamp(sim.needs.energy + 45, 0, 100);
        sim.needs.hygiene = clamp(sim.needs.hygiene + 40, 0, 100);
        sim.needs.comfort = clamp(sim.needs.comfort + 50, 0, 100);
        const def = BUILDING_CATALOG[hosp.typeId];
        const ent = getBuildingEntranceWorld(hosp.gx, hosp.gz, def.widthCells, def.depthCells, hosp.rotation);
        sim.currentBuildingId = null;
        sim.x = ent.x;
        sim.z = ent.z;
        sim.targetX = ent.x;
        sim.targetZ = ent.z;
        sim.activity = 'visiting_hospital';
        sim.activityLabel = 'Recuperado en Hospital Basurto';
        sim.activityTimer = 0.6;
        sim.thought = '¡Me siento como nuevo gracias al Hospital Basurto!';
        return {
          ok: true,
          announcement: `🏥 ${sim.name} fue atendido y curado en ${hosp.name}${copay > 0 ? ` (-€${copay})` : ' (gratis)'}.`,
          popups: [
            {
              id: uid('pop'),
              x: ent.x,
              y: 2.8,
              z: ent.z,
              text: `🏥 ¡${sim.name.split(' ')[0]} curado!`,
              color: '#34d399',
              createdAt: Date.now(),
            },
          ],
        };
      }

      case 'setSeasonOverride': {
        this.state.seasonOverride = action.season;
        const active = getSeasonForDay(this.state.day, action.season);
        const sm = SEASON_META[active];
        return {
          ok: true,
          announcement: `${sm.icon} Estación actual: ${sm.label} — ${sm.desc}`,
        };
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
    const eco = (st.economy = st.economy ?? createDefaultTownEconomy());
    const power = computePowerSummaryShared(st.buildings, eco.policies.greenEnergyBonus);

    // Expire old ephemeral 3D hazard effects cleanly
    if (Array.isArray(st.hazardEffects) && st.hazardEffects.length > 0) {
      const nowMs = Date.now();
      st.hazardEffects = st.hazardEffects.filter((e) => nowMs - e.createdAt < e.durationMs);
    }

    st.timeOfDay += gameHours;
    let dayRolled = false;

    if (st.timeOfDay >= 24) {
      st.timeOfDay -= 24;
      st.day += 1;
      dayRolled = true;

      let upkeep = 0;
      const upkeepDiscount = eco.policies.greenEnergyBonus ? 0.8 : 1.0;
      for (const b of st.buildings) {
        const def = BUILDING_CATALOG[b.typeId];
        upkeep += def.upkeepPerDay * (1 + (b.level - 1) * 0.25) * upkeepDiscount + b.hiredNpcWorkers * 38;
      }

      // Active Municipal Policies daily budget
      let policyCost = 0;
      (Object.keys(MUNICIPAL_POLICY_META) as Array<keyof MunicipalPolicies>).forEach((pk) => {
        if (eco.policies[pk]) policyCost += MUNICIPAL_POLICY_META[pk].dailyCost;
      });

      // Municipal bank loan daily interest
      const loanInterest = eco.loanBalance > 0 ? Math.round(eco.loanBalance * eco.loanInterestRate) : 0;

      // Extra progressive territorial tax for expanded map grid sectors (anti-sprawl mechanic!)
      const extraSectorsCount = Math.max(0, normalizeUnlockedSectors(st.unlockedSectors).length - 1);
      const sectorTax = getExtraSectorsDailyTax(extraSectorsCount);

      // Personal Baski income/property taxes, utilities/living expenses, bank interest (+4%) & stock dividends!
      let baskiTaxIncome = 0;
      const dividendPerShare = clamp(
        2 + (st.dailyStats.shopRevenue + st.dailyStats.industryExportRevenue) / 1400,
        1.5,
        8.5,
      );
      for (const sim of st.sims) {
        // Bank savings compound daily (+4%) & stock portfolio yields dividends!
        if ((sim.bankSavings ?? 0) > 0) {
          const interestEarned = Math.round((sim.bankSavings ?? 0) * 0.04 * 100) / 100;
          sim.bankSavings = Math.round(((sim.bankSavings ?? 0) + interestEarned) * 100) / 100;
        }
        if ((sim.stockShares ?? 0) > 0) {
          const div = Math.round((sim.stockShares ?? 0) * dividendPerShare);
          sim.wallet = Math.round((sim.wallet + div) * 100) / 100;
        }

        const stage = sim.lifeStage ?? getLifeStage(sim.age);
        if (stage === 'child' || stage === 'teen') continue;
        const home = st.buildings.find((b) => b.id === sim.homeBuildingId);
        const homeExp = home?.expansionLevel ?? 0;
        const livingUtilities = Math.round((24 + homeExp * 14) * eco.costOfLivingMult);
        const rawTax = Math.round(
          (42 + homeExp * 28 + (sim.workBuildingId ? sim.salaryPerShift * 0.42 : 0)) * (st.taxRate / 0.12),
        );
        const paidTax = Math.min(Math.max(0, Math.floor(sim.wallet * 0.32)), rawTax);
        const paidUtilities = Math.min(Math.max(0, Math.floor((sim.wallet - paidTax) * 0.25)), livingUtilities);
        if (paidTax + paidUtilities > 0) {
          sim.wallet = Math.round((sim.wallet - paidTax - paidUtilities) * 100) / 100;
          baskiTaxIncome += paidTax;
        }
      }

      // Municipal Housing Rent collected daily from tenants living in Alcaldía-owned homes (scales with m²!)
      let rentIncome = 0;
      for (const b of st.buildings) {
        const def = BUILDING_CATALOG[b.typeId];
        if (def.category !== 'residential' || b.ownerSimId) continue;
        const adultTenants = st.sims.filter((s) => s.homeBuildingId === b.id && s.age >= 18);
        if (adultTenants.length === 0) continue;

        const houseRent = getHouseDailyRent(b, eco.costOfLivingMult);
        const perTenant = Math.round(houseRent / adultTenants.length);
        for (const t of adultTenants) {
          let due = perTenant;
          const fromW = Math.min(Math.max(0, t.wallet), due);
          t.wallet = Math.round((t.wallet - fromW) * 100) / 100;
          due -= fromW;
          if (due > 0 && (t.bankSavings ?? 0) > 0) {
            const fromS = Math.min(Math.max(0, t.bankSavings ?? 0), due);
            t.bankSavings = Math.round(((t.bankSavings ?? 0) - fromS) * 100) / 100;
            due -= fromS;
          }
          rentIncome += perTenant - due;
        }

        // Autonomous AI tenants buy their rented home from the Alcaldía once they save enough funds!
        const aiBuyer = adultTenants.find((t) => !t.ownerPlayerId);
        if (aiBuyer) {
          const buyPrice = getHousePurchasePrice(b, eco.costOfLivingMult);
          const aiFunds = adultTenants
            .filter((t) => !t.ownerPlayerId)
            .reduce((sum, p) => sum + Math.max(0, p.wallet) + Math.max(0, p.bankSavings ?? 0), 0);
          if (aiFunds >= buyPrice + 450) {
            const buyRes = this.applyAction({ type: 'buyHouse', buildingId: b.id, simId: aiBuyer.id });
            if (buyRes.ok && buyRes.announcement) {
              if (buyRes.popups) popups.push(...buyRes.popups);
              announcements.push({
                title: '🔑 Vecino compró su casa',
                message: buyRes.announcement,
                tone: 'economy',
              });
            }
          }
        }
      }

      const avgMood =
        st.sims.length > 0 ? Math.round(st.sims.reduce((s, x) => s + x.mood, 0) / st.sims.length) : 75;
      const businessTaxBase =
        st.buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'shop').length * 140 +
        st.buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'industry').length * 180;
      const businessTax = Math.round(businessTaxBase * st.taxRate * (0.7 + (avgMood / 100) * 0.5));
      const taxIncome = baskiTaxIncome + businessTax + Math.round(rentIncome);
      const totalUpkeep = Math.round(upkeep) + sectorTax + policyCost + loanInterest;

      st.dailyStats.taxIncome += taxIncome;
      st.dailyStats.baskiTaxIncome = (st.dailyStats.baskiTaxIncome ?? 0) + baskiTaxIncome;
      st.dailyStats.rentIncome = (st.dailyStats.rentIncome ?? 0) + Math.round(rentIncome);
      st.dailyStats.sectorTaxPaid = (st.dailyStats.sectorTaxPaid ?? 0) + sectorTax;
      st.dailyStats.policyCostPaid = (st.dailyStats.policyCostPaid ?? 0) + policyCost;
      st.dailyStats.loanInterestPaid = (st.dailyStats.loanInterestPaid ?? 0) + loanInterest;
      st.dailyStats.upkeepPaid += totalUpkeep;
      st.treasury = Math.round(st.treasury + taxIncome - totalUpkeep);

      // Pay daily net profits from player-owned Shops & Factories directly to their owner Baski's wallet!
      for (const b of st.buildings) {
        const def = BUILDING_CATALOG[b.typeId];
        if ((def.category !== 'shop' && def.category !== 'industry') || !b.ownerSimId) continue;
        const owner = st.sims.find((s) => s.id === b.ownerSimId);
        if (!owner) continue;
        const ownerNet = Math.max(0, Math.round(b.revenueToday * 0.72 - b.hiredNpcWorkers * 26));
        if (ownerNet > 0) {
          owner.wallet = Math.round((owner.wallet + ownerNet) * 100) / 100;
          const bc = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
          popups.push({
            id: uid('pop'),
            x: bc.x,
            y: 4.5,
            z: bc.z,
            text: `💼 ${owner.name.split(' ')[0]}: +€${ownerNet}`,
            color: '#34d399',
            createdAt: Date.now(),
          });
        }
      }

      // Announce season transitions & Bilbao Aste Nagusia festival
      const prevSeason = getSeasonForDay(st.day - 1, st.seasonOverride);
      const curSeason = getSeasonForDay(st.day, st.seasonOverride);
      if (curSeason !== prevSeason) {
        const sm = SEASON_META[curSeason];
        this.pushChronicle(sm.icon, `Comienza: ${sm.label}`, sm.desc, 'town');
        announcements.push({
          title: `${sm.icon} ¡Llega ${sm.label} a ${st.townName}!`,
          message: sm.desc,
          tone: 'info',
        });
      }
      if (curSeason === 'summer' && ((st.day - 1) % 5) === 1) {
        this.pushChronicle('🎆', '¡Aste Nagusia en Bilbao!', 'Fuegos artificiales cada noche sobre La Ría y ambiente festivo en toda la villa.', 'town');
        announcements.push({
          title: '🎆 ¡Comienza Aste Nagusia!',
          message: 'Esta noche a las 21:00 habrá fuegos artificiales 3D sobre La Ría (+Felicidad para todos los Baskis).',
          tone: 'success',
        });
      }

      // Dynamic Commodity Market Prices (Supply vs Demand) + BilboSim Stock Index + Economic Cycle!
      const prevIdx = eco.bilboIndexPrice;
      const dailyRev = st.dailyStats.shopRevenue + st.dailyStats.industryExportRevenue;
      const cycleDrift =
        eco.cycle === 'auge' ? 0.055 : eco.cycle === 'recesion' ? -0.045 : eco.cycle === 'inflacion' ? 0.02 : 0.012;
      const perfDrift = clamp((dailyRev - 1200) / 18000, -0.05, 0.08) + (avgMood - 72) * 0.001;
      const noise = (Math.random() - 0.48) * 0.05;
      const nextIdx = clamp(Math.round(prevIdx * (1 + cycleDrift + perfDrift + noise)), 48, 280);
      eco.bilboIndexChangePct = Number((((nextIdx - prevIdx) / Math.max(1, prevIdx)) * 100).toFixed(1));
      eco.bilboIndexPrice = nextIdx;

      // Adjust live market commodity prices based on local inventory scarcity vs abundance!
      (['food', 'goods', 'tech'] as GoodType[]).forEach((g) => {
        const totalStock = st.buildings.reduce((sum, b) => sum + (b.stock[g] ?? 0), 0);
        const targetStock = Math.max(30, st.sims.length * 7);
        const scarcityFactor = clamp(targetStock / Math.max(12, totalStock), 0.72, 1.48);
        const inflBias = eco.cycle === 'inflacion' ? 1.16 : eco.cycle === 'auge' ? 1.08 : eco.cycle === 'recesion' ? 0.86 : 1.0;
        const targetPrice = clamp(scarcityFactor * inflBias + (Math.random() - 0.5) * 0.08, 0.68, 1.65);
        eco.marketPrices[g] = Number((eco.marketPrices[g] * 0.55 + targetPrice * 0.45).toFixed(2));
      });
      eco.marketPrices.energy = Number(
        clamp(power.net < 0 ? 1.42 : power.net > 100 ? 0.82 : 1.0, 0.75, 1.55).toFixed(2),
      );

      // Advance Economic Cycle every 3–5 days
      eco.cycleDaysLeft -= 1;
      if (eco.cycleDaysLeft <= 0) {
        const cycles: EconomicCycle[] = ['auge', 'estable', 'inflacion', 'recesion'];
        const weights =
          avgMood >= 78 && st.treasury > 8000
            ? [0.4, 0.35, 0.15, 0.1]
            : st.treasury < 3000
              ? [0.15, 0.3, 0.2, 0.35]
              : [0.28, 0.36, 0.18, 0.18];
        let r = Math.random();
        let nextCycle: EconomicCycle = 'estable';
        for (let i = 0; i < cycles.length; i++) {
          r -= weights[i];
          if (r <= 0) {
            nextCycle = cycles[i];
            break;
          }
        }
        eco.cycle = nextCycle;
        eco.cycleDaysLeft = 3 + Math.floor(Math.random() * 3);
        eco.inflationRate =
          nextCycle === 'inflacion' ? 0.12 : nextCycle === 'auge' ? 0.045 : nextCycle === 'recesion' ? -0.015 : 0.025;
        eco.costOfLivingMult =
          nextCycle === 'inflacion' ? 1.2 : nextCycle === 'auge' ? 1.06 : nextCycle === 'recesion' ? 0.88 : 1.0;
        const cMeta = ECONOMIC_CYCLE_META[nextCycle];
        this.pushChronicle(
          cMeta.emoji,
          `Ciclo económico: ${cMeta.label}`,
          `${cMeta.desc} (Bolsa €${eco.bilboIndexPrice}/acc.).`,
          'economy',
        );
        announcements.push({
          title: `${cMeta.emoji} Ciclo económico: ${cMeta.label}`,
          message: `${cMeta.desc} · Índice BilboSim: €${eco.bilboIndexPrice}/acc.`,
          tone: nextCycle === 'recesion' || nextCycle === 'inflacion' ? 'warning' : 'economy',
        });
      }

      // AI Mayor automatically balances policies & loan repayments when governing
      if ((st.townControlMode ?? 'ai') === 'ai') {
        if (eco.loanBalance > 0 && st.treasury > 5500) {
          const repay = Math.min(2500, eco.loanBalance);
          eco.loanBalance -= repay;
          st.treasury -= repay;
        }
        eco.policies.educationGrant = st.treasury > 11000 && st.sims.some((s) => isSchoolAge(s));
        eco.policies.commercePromo = st.treasury > 13500 && eco.cycle !== 'auge';
        eco.policies.industrySubsidy = st.treasury > 16000;
        eco.policies.greenEnergyBonus = power.net < 35 && st.treasury > 7000;
      }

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
      const rentNote = rentIncome > 0 ? ` · Alq. +€${Math.round(rentIncome)}` : '';
      const sectorNote = sectorTax > 0 ? ` · Mapa -€${sectorTax}` : '';
      const policyNote = policyCost > 0 ? ` · Polít. -€${policyCost}` : '';
      const loanNote = loanInterest > 0 ? ` · Interés -€${loanInterest}` : '';
      announcements.push({
        title: `Día ${st.day} en ${st.townName} · ${ECONOMIC_CYCLE_META[eco.cycle].emoji} ${ECONOMIC_CYCLE_META[eco.cycle].label}`,
        message: `Imp. +€${baskiTaxIncome + businessTax}${rentNote} · Mto. -€${Math.round(upkeep)}${sectorNote}${policyNote}${loanNote} · Bolsa €${eco.bilboIndexPrice} (${eco.bilboIndexChangePct >= 0 ? '+' : ''}${eco.bilboIndexChangePct}%)`,
        tone: 'economy',
      });
      st.dailyStats = {
        shopRevenue: 0,
        industryExportRevenue: 0,
        taxIncome: 0,
        baskiTaxIncome: 0,
        rentIncome: Math.round(rentIncome),
        sectorTaxPaid: 0,
        policyCostPaid: 0,
        loanInterestPaid: 0,
        upkeepPaid: 0,
        itemsSold: 0,
        goodsProduced: 0,
      };

      // Natural NPC renewal: keep the town lively across generations as elder NPCs pass away
      const npcCount = st.sims.filter((s) => !s.ownerPlayerId).length;
      if (npcCount < 4) {
        const freeHome = st.buildings.find((b) => {
          const def = BUILDING_CATALOG[b.typeId];
          if (def.category !== 'residential') return false;
          const cap = def.residentCapacity + (b.level - 1) + getHouseInteriorSize(b).extraResidents;
          return st.sims.filter((s) => s.homeBuildingId === b.id).length < cap;
        });
        if (freeHome) {
          const res = this.applyAction(
            { type: 'spawnNewSim', homeBuildingId: freeHome.id },
            { playerId: 'ai_mayor', name: 'IA Alcaldesa', color: '#38bdf8' },
          );
          if (res.ok && res.announcement) {
            announcements.push({
              title: '🏡 Nuevo vecino en el poblado',
              message: res.announcement,
              tone: 'info',
            });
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
        const indPolicyMult = eco.policies.industrySubsidy ? 1.25 : 1.0;
        const produced =
          def.productionRatePerHour * staffRatio * (1 + (b.level - 1) * 0.45) * power.efficiency * indPolicyMult * (isDayShift ? 1 : 0.45) * gameHours;
        const maxStock = def.maxStock * b.level;
        b.stock[def.produces] = Math.min(maxStock, b.stock[def.produces] + produced);
        st.dailyStats.goodsProduced += produced;

        if (b.stock[def.produces] >= maxStock * 0.85) {
          b.stock[def.produces] -= 10;
          const hasLog = st.buildings.some((x) => x.typeId === 'logistics_hub' && x.isOpen);
          const marketMult = eco.marketPrices[def.produces] ?? 1.0;
          const cycleExportMult = eco.cycle === 'auge' ? 1.18 : eco.cycle === 'recesion' ? 0.85 : 1.0;
          const exportSubMult = eco.policies.industrySubsidy ? 1.15 : 1.0;
          const val = Math.round(
            10 * GOOD_META[def.produces].baseValue * (hasLog ? 1.15 : 0.9) * marketMult * cycleExportMult * exportSubMult,
          );
          b.revenueToday += val;
          b.revenueTotal += val;
          st.treasury += val;
          st.dailyStats.industryExportRevenue += val;
          const c = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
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
        const fromCurb = getBuildingCurbPoint(supplier, st.buildings, st.unlockedSectors);
        const toCurb = getBuildingCurbPoint(shop, st.buildings, st.unlockedSectors);
        st.deliveries.push({
          id: uid('del'),
          fromBuildingId: supplier.id,
          toBuildingId: shop.id,
          good: neededGood,
          amount: qty,
          progress: 0,
          waypoints: buildRoadWaypoints(fromCurb.x, fromCurb.z, toCurb.x, toCurb.z, st.buildings, st.unlockedSectors),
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
          const cycleDemand = eco.cycle === 'auge' ? 1.22 : eco.cycle === 'recesion' ? 0.84 : 1.0;
          const promoMult = eco.policies.commercePromo ? 1.28 : 1.0;
          const sellChance = clamp(0.32 * demandFactor * cycleDemand * promoMult * civicBonus * popBonus * power.efficiency, 0.1, 0.94);
          if (Math.random() < sellChance) {
            const availGood = def.sells.find((g) => (shop.stock[g] ?? 0) >= 1);
            if (availGood) {
              shop.stock[availGood] -= 1;
              const marketMult = eco.marketPrices[availGood] ?? 1.0;
              const price = Math.round(
                def.basePrice * shop.priceMultiplier * marketMult * eco.costOfLivingMult * (1 + (shop.level - 1) * 0.15),
              );
              shop.revenueToday += price;
              shop.revenueTotal += price;
              shop.salesToday += 1;
              st.treasury += price;
              st.dailyStats.shopRevenue += price;
              st.dailyStats.itemsSold += 1;
              const c = getBuildingWorldCenter(shop.gx, shop.gz, def.widthCells, def.depthCells, shop.rotation);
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

    // Sims continuous aging (3x faster until age 18!), movement, needs, critical-need deaths, skills, object mounting, and autonomous AI
    const deceasedEntries: Array<{ sim: Sim; cause: DeathCause }> = [];
    for (const sim of st.sims) {
      // Children & teens (< 18 years) grow 3x faster (3 years/day); adults grow 1 year/day!
      const ageRateMult = sim.age < 18 ? 3.0 : 1.0;
      sim.ageProgress = (sim.ageProgress ?? 0) + (gameHours / 24) * ageRateMult;
      let diedOfOldAge = false;
      while (sim.ageProgress >= 1) {
        sim.ageProgress -= 1;
        const prevAge = sim.age;
        const prevStage = sim.lifeStage ?? getLifeStage(sim.age);
        sim.age += 1;
        const nextStage = getLifeStage(sim.age);
        sim.lifeStage = nextStage;

        if (applyAgeHairGreying(sim)) {
          this.worldRevision += 1;
        }

        popups.push({
          id: uid('pop'),
          x: sim.x,
          y: 2.9,
          z: sim.z,
          text: `🎂 ${sim.name.split(' ')[0]} (${sim.age}a)`,
          color: '#fbbf24',
          createdAt: Date.now(),
        });

        // Entering mandatory school age at 4 years old
        if (prevAge < 4 && sim.age >= 4) {
          sim.roleTitle = 'Estudiante Escolar';
          announcements.push({
            title: `🎒 ¡${sim.name} empieza el colegio!`,
            message: `Cumple ${sim.age} años. El autobús escolar pasará por su casa para llevarle a clase (9:00–16:00).`,
            tone: 'info',
          });
        }

        if (prevStage !== nextStage) {
          this.worldRevision += 1;
          if (nextStage === 'teen') {
            sim.roleTitle = 'Estudiante Joven';
            announcements.push({
              title: `🎂 ¡${sim.name} ahora es Joven!`,
              message: `Ha crecido rápidamente y cumple ${sim.age} años (sigue yendo a la escuela hasta los 18).`,
              tone: 'info',
            });
          } else if (nextStage === 'adult') {
            sim.roleTitle = 'Joven Emprendedor';
            // Graduate cleanly out of school / school bus & assign first adult job if open!
            if (sim.ridingSchoolBus) {
              sim.ridingSchoolBus = false;
              if (st.schoolBus) {
                st.schoolBus.passengerIds = st.schoolBus.passengerIds.filter((id) => id !== sim.id);
              }
            }
            if (sim.activity === 'at_school' || sim.activity === 'waiting_bus' || sim.activity === 'riding_bus') {
              sim.activity = 'idle';
              sim.activityLabel = '¡Graduado/a!';
              sim.currentBuildingId = null;
              sim.mountY = undefined;
            }
            if (!sim.workBuildingId) {
              const openWork = this.findAndClaimWorkplace(sim.id);
              if (openWork) {
                sim.workBuildingId = openWork.id;
                sim.salaryPerShift = BUILDING_CATALOG[openWork.typeId].category === 'industry' ? 155 : 135;
                sim.roleTitle =
                  openWork.typeId === 'school'
                    ? `Profesor/a en ${openWork.name}`
                    : `Empleado/a en ${openWork.name}`;
              }
            }
            // Independence at 18: children of Baskis move out and build their own brand-new house!
            const builtHouse = this.buildIndependentHouseFor(sim, popups, announcements);
            if (!builtHouse) {
              announcements.push({
                title: `🎓 ¡${sim.name} cumple 18 años y se gradúa!`,
                message: `Ya es adulto/a: su ritmo de edad pasa a normal y puede trabajar, casarse y formar familia.`,
                tone: 'success',
              });
            }
          } else if (nextStage === 'elder') {
            sim.roleTitle = 'Sabio del Casco Viejo';
            announcements.push({
              title: `✨ Etapa dorada de ${sim.name}`,
              message: `Cumple ${sim.age} años y entra en su etapa mayor en ${st.townName}.`,
              tone: 'info',
            });
          }
        }

        // Natural passing of old age (fitness extends healthy lifespan by +1.2y/level!)
        const effectiveMaxAge =
          (sim.maxLifespan ?? 82) + Math.round(getSimSkillValue(sim.skills, 'fitness') * 1.2);
        const reachedMax = sim.age >= effectiveMaxAge;
        const naturalElderChance = sim.age >= 75 && Math.random() < (sim.age - 74) * 0.085;
        if (reachedMax || naturalElderChance) {
          deceasedEntries.push({ sim, cause: 'vejez' });
          diedOfOldAge = true;
          break;
        }
      }
      if (diedOfOldAge) continue;

      const simStage = sim.lifeStage ?? getLifeStage(sim.age);
      const vehSpeedMult = sim.currentBuildingId === null ? (VEHICLE_CATALOG[sim.ownedVehicle ?? 'none']?.speedMult ?? 1) : 1;
      const walkSpeed =
        (simStage === 'elder' ? (sim.age >= 75 ? 2.6 : 3.15) : simStage === 'child' ? 3.2 : 3.8) * vehSpeedMult;

      const comfortDecay = sim.currentBuildingId ? 0.75 : 1.0;
      const fitnessVal = getSimSkillValue(sim.skills, 'fitness');
      const energyDrainMult = 1 - Math.min(0.35, fitnessVal * 0.035);
      const gardenVal = getSimSkillValue(sim.skills, 'gardening');
      const hungerDrainMult = 1 - Math.min(0.25, gardenVal * 0.025);
      const inSchoolCare = sim.activity === 'at_school' || sim.activity === 'riding_bus';
      sim.needs.hunger = clamp(sim.needs.hunger - (inSchoolCare ? 1.8 : 4.0) * hungerDrainMult * gameHours, 0, 100);
      sim.needs.energy = clamp(
        sim.needs.energy - (sim.activity === 'working' ? 5.2 : inSchoolCare ? 1.8 : 3.1) * energyDrainMult * gameHours,
        0,
        100,
      );
      sim.needs.hygiene = clamp(sim.needs.hygiene - (inSchoolCare ? 1.1 : 2.3) * gameHours, 0, 100);
      sim.needs.fun = clamp(sim.needs.fun - (inSchoolCare ? 0.8 : 2.9) * gameHours, 0, 100);
      sim.needs.social = clamp(sim.needs.social - (inSchoolCare ? 0.4 : 2.1) * gameHours, 0, 100);
      sim.needs.comfort = clamp(sim.needs.comfort - 1.9 * comfortDecay * gameHours, 0, 100);

      // CRITICAL NEEDS MORTALITY CHECK (Starvation, Extreme Exhaustion, or Severe Multi-Need Collapse!)
      if (!inSchoolCare) {
        const needVals = [
          sim.needs.hunger,
          sim.needs.energy,
          sim.needs.hygiene,
          sim.needs.fun,
          sim.needs.social,
          sim.needs.comfort,
        ];
        const criticalCount = needVals.filter((v) => v <= 6).length;
        const rawMood = computeMood(sim.needs);

        if (sim.needs.hunger <= 3 && sim.activity !== 'eating') {
          sim.starvationHours = (sim.starvationHours ?? 0) + gameHours;
        } else if (sim.needs.hunger > 12) {
          sim.starvationHours = Math.max(0, (sim.starvationHours ?? 0) - gameHours * 2.5);
        }

        if (sim.needs.energy <= 2 && sim.activity !== 'sleeping') {
          sim.exhaustionHours = (sim.exhaustionHours ?? 0) + gameHours;
        } else if (sim.needs.energy > 12) {
          sim.exhaustionHours = Math.max(0, (sim.exhaustionHours ?? 0) - gameHours * 2.5);
        }

        if (criticalCount >= 3 || rawMood <= 8) {
          sim.neglectHours = (sim.neglectHours ?? 0) + gameHours;
        } else if (criticalCount <= 1 && rawMood > 18) {
          sim.neglectHours = Math.max(0, (sim.neglectHours ?? 0) - gameHours * 2.0);
        }

        let nextDanger: 'hunger' | 'energy' | 'neglect' | null = null;
        if (sim.needs.hunger <= 8 || (sim.starvationHours ?? 0) >= 0.35) nextDanger = 'hunger';
        else if (sim.needs.energy <= 6 || (sim.exhaustionHours ?? 0) >= 0.45) nextDanger = 'energy';
        else if (criticalCount >= 3 || (sim.neglectHours ?? 0) >= 0.55) nextDanger = 'neglect';

        if (nextDanger && sim.vitalDanger !== nextDanger && sim.ownerPlayerId) {
          const dangerMsg =
            nextDanger === 'hunger'
              ? `${sim.name} tiene hambre extrema y puede morir de inanición. ¡Envíale a comer ya!`
              : nextDanger === 'energy'
                ? `${sim.name} está al borde del colapso por agotamiento. ¡Mándale a dormir!`
                : `${sim.name} tiene varias necesidades en estado crítico. ¡Cuídale antes de que colapse!`;
          announcements.push({
            title: `⚠️ ¡Peligro vital para ${sim.name.split(' ')[0]}!`,
            message: dangerMsg,
            tone: 'warning',
          });
        }
        sim.vitalDanger = nextDanger;

        if ((sim.starvationHours ?? 0) >= 3.0) {
          deceasedEntries.push({ sim, cause: 'inanicion' });
          continue;
        }
        if ((sim.exhaustionHours ?? 0) >= 4.0) {
          deceasedEntries.push({ sim, cause: 'agotamiento' });
          continue;
        }
        if ((sim.neglectHours ?? 0) >= 4.5) {
          deceasedEntries.push({ sim, cause: 'colapso_vital' });
          continue;
        }
      } else {
        sim.vitalDanger = null;
      }

      // Skip normal walking/AI while seated aboard the moving yellow School Bus
      if (sim.ridingSchoolBus) {
        sim.mood = computeMood(sim.needs);
        continue;
      }

      const wq = this.walkQueues.get(sim.id);
      if (sim.activity === 'walking' && wq) {
        const nextWp = wq.waypoints[0];
        if (!nextWp) {
          this.walkQueues.delete(sim.id);
          const arrival = wq.onArrive;
          if (arrival) {
            if (arrival.buildingId) {
              const b = st.buildings.find((x) => x.id === arrival.buildingId);
              if (b && BUILDING_CATALOG[b.typeId].hasInterior) {
                const def = BUILDING_CATALOG[b.typeId];
                if (def.category === 'residential') {
                  const chosen =
                    (arrival.furnitureId ? b.furniture.find((f) => f.id === arrival.furnitureId) : null) ??
                    b.furniture.find((f) => FURNITURE_CATALOG[f.type].activity === arrival.activity) ??
                    b.furniture[0];

                  // Just arrived at the front door from outside -> enter house and walk around furniture!
                  if (wq.indoorBuildingId !== b.id) {
                    const { innerD } = getHouseInteriorSize(b);
                    const entryLocalZ = innerD / 2 - INTERIOR_WALL_MARGIN - SIM_RADIUS - 0.15;
                    const entryWorld = resolveIndoorCollision(b, localToBuildingWorld(b, 0, entryLocalZ).x, localToBuildingWorld(b, 0, entryLocalZ).z);
                    sim.x = entryWorld.x;
                    sim.z = entryWorld.z;
                    sim.currentBuildingId = b.id;

                    if (chosen && arrival.activity !== 'idle') {
                      const spot = getFurnitureInteractionSpot(b, chosen);
                      const entryLoc = worldToBuildingLocal(b, sim.x, sim.z);
                      const indoorWps = buildIndoorWaypoints(b, entryLoc.localX, entryLoc.localZ, spot.localX, spot.localZ);
                      this.walkQueues.set(sim.id, {
                        waypoints: indoorWps,
                        indoorBuildingId: b.id,
                        onArrive: {
                          ...arrival,
                          furnitureId: chosen.id,
                          furnitureType: chosen.type,
                          faceWorldAngle: (b.rotation * Math.PI) / 2 + spot.faceLocalAngle,
                        },
                      });
                      sim.targetX = indoorWps[0]?.x ?? sim.x;
                      sim.targetZ = indoorWps[0]?.z ?? sim.z;
                      continue;
                    }
                  }

                  // Arrived indoors at target furniture -> MOUNT / FUSE onto interactive object if applicable!
                  if (chosen && arrival.activity !== 'idle') {
                    const pose = getFurnitureMountPose(b, chosen);
                    const mountWorld = localToBuildingWorld(b, pose.localX, pose.localZ);
                    if (pose.mounted) {
                      sim.x = mountWorld.x;
                      sim.z = mountWorld.z;
                      sim.facing = (b.rotation * Math.PI) / 2 + pose.faceLocalAngle;
                      sim.insideHomeSlot = chosen.id;
                      sim.mountY = pose.mountY;
                      sim.mountedFurnitureType = chosen.type;
                    } else {
                      const safeFinal = resolveIndoorCollision(b, sim.x, sim.z);
                      sim.x = safeFinal.x;
                      sim.z = safeFinal.z;
                      sim.facing = (b.rotation * Math.PI) / 2 + pose.faceLocalAngle;
                      sim.insideHomeSlot = chosen.id;
                      sim.mountY = pose.mountY;
                      sim.mountedFurnitureType = null;
                    }
                  } else {
                    const safeFinal = resolveIndoorCollision(b, sim.x, sim.z);
                    sim.x = safeFinal.x;
                    sim.z = safeFinal.z;
                    sim.insideHomeSlot = undefined;
                    sim.mountY = undefined;
                    sim.mountedFurnitureType = null;
                  }
                } else if (def.category === 'shop') {
                  // Place Baskis visibly INSIDE the shop behind the panoramic glass!
                  const isStaff = arrival.activity === 'working';
                  const lx = (Math.random() - 0.5) * 3.0;
                  const lz = isStaff ? -1.4 : 1.05 + (Math.random() - 0.5) * 0.6;
                  const pt = localToBuildingWorld(b, lx, lz);
                  sim.x = pt.x;
                  sim.z = pt.z;
                  sim.facing = (b.rotation * Math.PI) / 2 + (isStaff ? 0 : Math.PI);
                  sim.mountY = 0.24;
                  sim.mountedFurnitureType = null;
                } else if (def.category === 'industry') {
                  // Place Baskis visibly INSIDE the factory floor at the machinery benches!
                  const lx = (Math.random() - 0.5) * 3.4;
                  const lz = 0.6 + (Math.random() - 0.5) * 0.8;
                  const pt = localToBuildingWorld(b, lx, lz);
                  sim.x = pt.x;
                  sim.z = pt.z;
                  sim.facing = (b.rotation * Math.PI) / 2 + Math.PI;
                  sim.mountY = 0.24;
                  sim.mountedFurnitureType = null;
                } else if (def.typeId === 'school') {
                  // Place students seated cleanly at classroom desks (or teacher at front podium!)
                  if (arrival.activity === 'at_school') {
                    const alreadyInClass = st.sims.filter(
                      (o) => o.id !== sim.id && o.currentBuildingId === b.id && o.activity === 'at_school',
                    ).length;
                    const desk = SCHOOL_DESK_SPOTS[alreadyInClass % SCHOOL_DESK_SPOTS.length];
                    const pt = localToBuildingWorld(b, desk.localX, desk.localZ);
                    sim.x = pt.x;
                    sim.z = pt.z;
                    sim.facing = (b.rotation * Math.PI) / 2 + Math.PI;
                    sim.mountY = 0.28;
                    sim.mountedFurnitureType = null;
                  } else {
                    const pt = localToBuildingWorld(b, 0, -2.55);
                    sim.x = pt.x;
                    sim.z = pt.z;
                    sim.facing = (b.rotation * Math.PI) / 2;
                    sim.mountY = 0.24;
                    sim.mountedFurnitureType = null;
                  }
                }
              }
            }

            sim.activity = arrival.activity;
            sim.activityLabel = arrival.label;
            sim.activityTimer = arrival.duration;
            sim.currentBuildingId = arrival.buildingId ?? null;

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
          let nextX = sim.x;
          let nextZ = sim.z;
          if (dist <= step + 0.16) {
            nextX = nextWp.x;
            nextZ = nextWp.z;
            wq.waypoints.shift();
          } else {
            nextX = sim.x + (dx / dist) * step;
            nextZ = sim.z + (dz / dist) * step;
            sim.facing = Math.atan2(dx, dz);
          }

          // Enforce solid collision every single frame so Baskis NEVER pass through furniture or buildings!
          if (wq.indoorBuildingId) {
            const indoorB = st.buildings.find((x) => x.id === wq.indoorBuildingId);
            if (indoorB) {
              const safe = resolveIndoorCollision(indoorB, nextX, nextZ, sim.currentFloor ?? 0);
              sim.x = safe.x;
              sim.z = safe.z;
            } else {
              sim.x = nextX;
              sim.z = nextZ;
            }
          } else {
            const safe = resolveOutdoorCollision(st.buildings, nextX, nextZ, wq.targetBuildingId, st.unlockedSectors);
            sim.x = safe.x;
            sim.z = safe.z;
          }

          // If solid collision blocked progress on an intermediate waypoint, advance cleanly
          if (Math.hypot(sim.x - nextWp.x, sim.z - nextWp.z) < 0.42 && wq.waypoints.length > 0 && wq.waypoints[0] === nextWp) {
            wq.waypoints.shift();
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
          this.trainSkill(sim, 'culinary', 0.18 * gameHours, popups);
          sim.thought = '¡Qué rico espresso recién hecho!';
        } else if (sim.activity === 'eating') {
          const culinaryMult = 1 + getSimSkillValue(sim.skills, 'culinary') * 0.06;
          sim.needs.hunger = clamp(sim.needs.hunger + 48 * furnBonus * culinaryMult * gameHours, 0, 100);
          this.trainSkill(sim, 'culinary', 0.36 * gameHours, popups);
          if (sim.needs.hunger >= 98) sim.activityTimer = 0;
        } else if (sim.activity === 'showering') {
          sim.needs.hygiene = clamp(sim.needs.hygiene + 65 * furnBonus * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 20 * furnBonus * gameHours, 0, 100);
          if (sim.mountedFurnitureType === 'jacuzzi') {
            sim.needs.fun = clamp(sim.needs.fun + 24 * gameHours, 0, 100);
          }
          if (sim.needs.hygiene >= 99) sim.activityTimer = 0;
        } else if (sim.activity === 'relaxing' || sim.activity === 'reading') {
          sim.needs.fun = clamp(sim.needs.fun + 28 * furnBonus * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 24 * furnBonus * gameHours, 0, 100);
          if (sim.activity === 'reading') {
            this.trainSkill(sim, 'logic', 0.46 * gameHours, popups);
            sim.thought = 'Estudiando para dominar la Lógica...';
          }
        } else if (sim.activity === 'gaming') {
          sim.needs.fun = clamp(sim.needs.fun + 44 * furnBonus * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 15 * gameHours, 0, 100);
          this.trainSkill(sim, 'technology', 0.44 * gameHours, popups);
          this.trainSkill(sim, 'logic', 0.22 * gameHours, popups);
          sim.thought = '¡Programando y jugando en el Setup RGB (+Tecnología)!';
        } else if (sim.activity === 'painting') {
          sim.needs.fun = clamp(sim.needs.fun + 32 * furnBonus * gameHours, 0, 100);
          this.trainSkill(sim, 'creativity', 0.52 * gameHours, popups);
          this.trainSkill(sim, 'charisma', 0.12 * gameHours, popups);
          sim.thought = 'Pintando un lienzo inspirado en La Ría (+Creatividad)...';
        } else if (sim.activity === 'playing_music') {
          sim.needs.fun = clamp(sim.needs.fun + 36 * furnBonus * gameHours, 0, 100);
          this.trainSkill(sim, 'music', 0.52 * gameHours, popups);
          this.trainSkill(sim, 'creativity', 0.18 * gameHours, popups);
          sim.thought = '¡Componiendo acordes con la guitarra (+Música)!';
        } else if (sim.activity === 'gardening') {
          sim.needs.comfort = clamp(sim.needs.comfort + 28 * furnBonus * gameHours, 0, 100);
          sim.needs.fun = clamp(sim.needs.fun + 20 * furnBonus * gameHours, 0, 100);
          this.trainSkill(sim, 'gardening', 0.5 * gameHours, popups);
          sim.thought = 'Cuidando plantas y brotes frescos (+Jardinería)...';
        } else if (sim.activity === 'exercising') {
          sim.needs.fun = clamp(sim.needs.fun + 30 * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 14 * gameHours, 0, 100);
          sim.needs.hygiene = clamp(sim.needs.hygiene - 6 * gameHours, 0, 100);
          this.trainSkill(sim, 'fitness', 0.48 * gameHours, popups);
          sim.thought = '¡Corriendo en la cinta (+Físico)!';
        } else if (sim.activity === 'tinkering') {
          sim.needs.fun = clamp(sim.needs.fun + 26 * furnBonus * gameHours, 0, 100);
          sim.needs.comfort = clamp(sim.needs.comfort + 10 * gameHours, 0, 100);
          this.trainSkill(sim, 'mechanics', 0.48 * gameHours, popups);
          sim.thought = 'Ajustando engranajes en el banco (+Mecánica)...';
        } else if (sim.activity === 'working') {
          const workDef = b ? BUILDING_CATALOG[b.typeId] : null;
          let skillMult = 1;
          if (b) {
            const jobSkill = getJobSkillForBuilding(b.typeId);
            this.trainSkill(sim, jobSkill, 0.28 * gameHours, popups);
            skillMult = 1 + getSimSkillValue(sim.skills, jobSkill) * 0.07;
          }
          if (workDef?.category === 'industry') {
            this.trainSkill(sim, 'logic', 0.1 * gameHours, popups);
            skillMult += getSimSkillValue(sim.skills, 'logic') * 0.035;
          } else {
            this.trainSkill(sim, 'charisma', 0.1 * gameHours, popups);
            skillMult += getSimSkillValue(sim.skills, 'charisma') * 0.035;
          }
          sim.wallet += (sim.salaryPerShift / 4) * skillMult * gameHours;
        } else if (sim.activity === 'at_school') {
          // Mandatory school classes (09:00–16:00): kids learn skills, socialize & eat school lunch!
          const eduBoost = eco.policies.educationGrant ? 1.45 : 1.0;
          this.trainSkill(sim, 'logic', 0.24 * eduBoost * gameHours, popups);
          this.trainSkill(sim, 'creativity', 0.12 * eduBoost * gameHours, popups);
          this.trainSkill(sim, 'charisma', 0.12 * eduBoost * gameHours, popups);
          this.trainSkill(sim, 'fitness', 0.08 * gameHours, popups);
          sim.needs.social = clamp(sim.needs.social + 14 * gameHours, 0, 100);
          sim.needs.fun = clamp(sim.needs.fun + 9 * gameHours, 0, 100);
          if (st.timeOfDay >= 12.25 && st.timeOfDay <= 14.0) {
            // School cafeteria lunch keeps every child healthy during class
            sim.needs.hunger = clamp(sim.needs.hunger + 38 * gameHours, 0, 88);
            sim.thought = '¡Comiendo en el comedor escolar con mis compañeros!';
          } else {
            sim.thought = 'Aprendiendo Lógica y ciencias en la Escuela Bilbo (9:00–16:00).';
          }
          // Stay in class until 16:00 (slight 16:15 buffer so the 16:00 school bus cleanly boards everyone inside!)
          if (st.timeOfDay >= 8.0 && st.timeOfDay < 16.15) {
            sim.activityTimer = Math.max(0.25, 16.15 - st.timeOfDay);
          } else {
            sim.activityTimer = 0;
          }
        } else if (sim.activity === 'waiting_bus') {
          sim.activityTimer = Math.max(0.15, sim.activityTimer);
          sim.thought = 'Esperando al autobús escolar amarillo en la puerta de casa...';
        } else if (sim.activity === 'socializing' || sim.activity === 'flirting') {
          sim.needs.social = clamp(sim.needs.social + 32 * gameHours, 0, 100);
          sim.needs.fun = clamp(sim.needs.fun + 24 * gameHours, 0, 100);
          this.trainSkill(sim, 'charisma', 0.16 * gameHours, popups);
          const nearby = st.sims.find((o) => o.id !== sim.id && Math.hypot(o.x - sim.x, o.z - sim.z) < 7);
          if (nearby) {
            const [la, lb] = ensureSocialLink(sim, nearby);
            la.friendship += 10 * gameHours;
            if (sim.activity === 'flirting') la.romance += 14 * gameHours;
            syncLinkStatus(sim, nearby, la, lb);
          }
        }

        if (sim.activityTimer <= 0) {
          // Selling finished paintings, music gigs, garden harvests, freelance code & mechanical gadgets earns personal euros!
          if (sim.activity === 'painting') {
            const artPrice = 50 + Math.round(getSimSkillValue(sim.skills, 'creativity') * 14);
            sim.wallet += artPrice;
            popups.push({
              id: uid('pop'),
              x: sim.x,
              y: 2.8,
              z: sim.z,
              text: `🎨 Cuadro +€${artPrice}`,
              color: '#f43f5e',
              createdAt: Date.now(),
            });
          } else if (sim.activity === 'playing_music') {
            const gigPay = 32 + Math.round(getSimSkillValue(sim.skills, 'music') * 11);
            sim.wallet += gigPay;
            popups.push({
              id: uid('pop'),
              x: sim.x,
              y: 2.8,
              z: sim.z,
              text: `🎸 Actuación +€${gigPay}`,
              color: '#eab308',
              createdAt: Date.now(),
            });
          } else if (sim.activity === 'gardening') {
            const harvestPay = 26 + Math.round(getSimSkillValue(sim.skills, 'gardening') * 8);
            sim.wallet += harvestPay;
            popups.push({
              id: uid('pop'),
              x: sim.x,
              y: 2.8,
              z: sim.z,
              text: `🌱 Cosecha +€${harvestPay}`,
              color: '#22c55e',
              createdAt: Date.now(),
            });
          } else if (sim.activity === 'gaming') {
            const techPay = 44 + Math.round(getSimSkillValue(sim.skills, 'technology') * 12);
            sim.wallet += techPay;
            popups.push({
              id: uid('pop'),
              x: sim.x,
              y: 2.8,
              z: sim.z,
              text: `💻 Freelance +€${techPay}`,
              color: '#06b6d4',
              createdAt: Date.now(),
            });
          } else if (sim.activity === 'tinkering') {
            const craftPrice = 42 + Math.round(getSimSkillValue(sim.skills, 'mechanics') * 9);
            sim.wallet += craftPrice;
            popups.push({
              id: uid('pop'),
              x: sim.x,
              y: 2.8,
              z: sim.z,
              text: `🔧 Invento +€${craftPrice}`,
              color: '#f59e0b',
              createdAt: Date.now(),
            });
          }
          if (b && BUILDING_CATALOG[b.typeId].category !== 'residential') {
            const def = BUILDING_CATALOG[b.typeId];
            const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
            sim.x = ent.x + (Math.random() - 0.5) * 1.4;
            sim.z = ent.z + (Math.random() - 0.5) * 1.4;
            sim.currentBuildingId = null;
            sim.mountY = undefined;
            sim.mountedFurnitureType = null;
          } else if (b) {
            // Smoothly step off the mounted furniture item and remain cozy inside the house!
            this.dismountSimIfMounted(sim);
          } else {
            this.dismountSimIfMounted(sim);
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
          this.dismountSimIfMounted(sim);
          const def = BUILDING_CATALOG[b.typeId];
          if (sim.currentBuildingId === b.id && def.category === 'residential') {
            const f = furnId ? b.furniture.find((x) => x.id === furnId) : b.furniture[0];
            const curLoc = worldToBuildingLocal(b, sim.x, sim.z);
            const spot = f ? getFurnitureInteractionSpot(b, f) : { localX: 0, localZ: 0, faceLocalAngle: 0 };
            const wps = buildIndoorWaypoints(b, curLoc.localX, curLoc.localZ, spot.localX, spot.localZ);
            this.walkQueues.set(sim.id, {
              waypoints: wps,
              indoorBuildingId: b.id,
              onArrive: {
                buildingId: b.id,
                furnitureId: f?.id,
                furnitureType: f?.type,
                faceWorldAngle: (b.rotation * Math.PI) / 2 + spot.faceLocalAngle,
                activity: act,
                label: lbl,
                duration: dur,
              },
            });
            sim.activity = 'walking';
            sim.activityLabel = `En ${b.name}`;
            return;
          }

          if (sim.currentBuildingId) {
            const curB = st.buildings.find((x) => x.id === sim.currentBuildingId);
            if (curB) {
              const cd = BUILDING_CATALOG[curB.typeId];
              const exitPt = getBuildingEntranceWorld(curB.gx, curB.gz, cd.widthCells, cd.depthCells, curB.rotation);
              sim.x = exitPt.x;
              sim.z = exitPt.z;
            }
            sim.currentBuildingId = null;
          }

          const ent = getBuildingEntranceWorld(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
          const wps = buildOutdoorObstacleWaypoints(st.buildings, sim.x, sim.z, ent.x, ent.z, b.id, st.unlockedSectors);
          this.walkQueues.set(sim.id, {
            waypoints: wps,
            targetBuildingId: b.id,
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
          const hasHomeKitchen = Boolean(home && home.furniture.some((f) => f.type === 'kitchen'));
          const foodShop = stage !== 'child' ? shops.find((s) => (s.stock.food ?? 0) >= 1 && sim.wallet >= 25) : undefined;
          if (foodShop && Math.random() < (hasHomeKitchen ? 0.65 : 0.92)) {
            go(foodShop, 'shopping', `Comprando en ${foodShop.name}`, 0.8);
          } else if (home) {
            const k = home.furniture.find((f) => f.type === 'kitchen');
            go(home, 'eating', k ? `Cocinando en ${home.name}` : `Picando algo en ${home.name}`, 0.85, k?.id);
          }
        } else if (work && st.timeOfDay >= 8.5 && st.timeOfDay <= 16.5 && sim.needs.energy > 38) {
          go(work, 'working', `Trabajando en ${work.name}`, 3.5);
        } else if (sim.needs.social < 62 || (st.timeOfDay >= 17.5 && st.timeOfDay <= 21.5 && Math.random() < 0.25)) {
          // Autonomous socializing, romance, weddings & families among AI Baskis!
          const peer = this.pickAutonomousSocialPeer(sim);
          if (peer && Math.random() < 0.65) {
            this.runAutonomousSocialStep(sim, peer, popups, announcements);
          } else if (plazas.length > 0 && Math.random() < 0.5) {
            go(plazas[0], 'socializing', `Paseando por ${plazas[0].name}`, 1.4);
          } else if (shops.length > 0 && stage !== 'child') {
            const pickShop = shops[Math.floor(Math.random() * shops.length)];
            go(pickShop, 'shopping', `De compras en ${pickShop.name}`, 0.85);
          }
        } else if (home && home.furniture.length > 0 && Math.random() < 0.35) {
          // Autonomously use fun & skill objects around the house!
          const funObjs = home.furniture.filter((f) =>
            ['coffee_bar', 'tv_desk', 'gaming_pc', 'bookshelf', 'easel', 'guitar', 'treadmill', 'workbench', 'sofa', 'fireplace'].includes(f.type),
          );
          const pickObj = funObjs.length > 0 ? funObjs[Math.floor(Math.random() * funObjs.length)] : home.furniture[0];
          const cat = FURNITURE_CATALOG[pickObj.type];
          go(home, cat.activity, `${cat.actionLabel} en ${home.name}`, 1.25, pickObj.id);
        }
      }

      sim.mood = computeMood(sim.needs);
    }

    // Process deaths (old age & critical needs) cleanly after simulation loop
    for (const entry of deceasedEntries) {
      this.handleSimDeath(entry.sim, entry.cause, popups, announcements);
    }

    // Autonomous AI-to-AI relationships, romances, weddings & baby Baskis!
    this.tickAiSocialAndFamilies(dt, popups, announcements);

    // Mandatory school attendance (09:00–16:00) + 3D yellow School Bus house-to-house route!
    this.tickSchoolBus(dt, popups, announcements);

    // Dramatic & lethal random events (lightning strikes, meteors, domestic shocks/fires, festivals!)
    this.tickRandomEvents(dt, popups, announcements);

    // Autonomous AI Mayor expands the town unless a human Admin has taken control!
    if ((st.townControlMode ?? 'ai') === 'ai') {
      this.tickAiMayor(dt, power, popups, announcements);
    }

    // Autonomous AI Baskis furnish & partition their own unfurnished homes as they earn money!
    this.tickAiHomeFurnishing(dt, popups);

    // Tick living Pets, active House Parties, Fire Truck / Police Patrol dispatches & seasonal illnesses!
    this.tickPetsPartiesAndServices(dt, gameHours, popups, announcements);

    return { dayRolled, popups, announcements };
  }

  /**
   * Finds the best valid, strictly non-overlapping plot (testing EXACT rotated footprints against roads,
   * river/quays, locked sectors, and all other buildings!) for AI Mayor & 18yo independent houses.
   */
  public findBestBuildingPlot(
    typeId: BuildingTypeId,
    zonePref: 'north' | 'south' | 'any',
    ignoreTreasury = false,
  ): { gx: number; gz: number; rotation: 0 | 1 | 2 | 3 } | null {
    const st = this.state;
    const def = BUILDING_CATALOG[typeId];
    const unlocked = normalizeUnlockedSectors(st.unlockedSectors);
    const roadTiles = new Set(
      st.buildings.filter((x) => x.typeId === 'road_tile').map((x) => `${x.gx},${x.gz}`),
    );
    const isRoad = (rx: number, rz: number) =>
      isBuiltInRoadCell(rx, rz, unlocked) || roadTiles.has(`${rx},${rz}`);

    const candidates: Array<{ gx: number; gz: number; rotation: 0 | 1 | 2 | 3; score: number }> = [];
    const rotOrder: Array<0 | 1 | 2 | 3> = zonePref === 'south' ? [2, 0, 1, 3] : [0, 2, 1, 3];

    for (const key of unlocked) {
      const { sx, sz } = parseSectorKey(key);
      const bounds = getSectorGridBounds(sx, sz);
      for (const rot of rotOrder) {
        const fp = getRotatedFootprint(def, rot);
        for (let gz = bounds.minGz; gz <= bounds.maxGz - fp.depthCells + 1; gz += 1) {
          if (zonePref === 'north' && gz >= 0) continue;
          if (zonePref === 'south' && gz <= 4) continue;

          for (let gx = bounds.minGx; gx <= bounds.maxGx - fp.widthCells + 1; gx += 1) {
            // Validate EXACT rotated footprint against roads, bridges, river, and existing buildings!
            if (!this.canPlaceBuilding(typeId, gx, gz, rot, ignoreTreasury).ok) continue;

            // Check that the front entrance direction actually faces a nearby road!
            let roadAdj = 0;
            const southRoad = isRoad(gx + Math.floor(fp.widthCells / 2), gz + fp.depthCells);
            const northRoad = isRoad(gx + Math.floor(fp.widthCells / 2), gz - 1);
            const eastRoad = isRoad(gx + fp.widthCells, gz + Math.floor(fp.depthCells / 2));
            const westRoad = isRoad(gx - 1, gz + Math.floor(fp.depthCells / 2));
            if (rot === 0 && southRoad) roadAdj += 4;
            else if (rot === 2 && northRoad) roadAdj += 4;
            else if (rot === 1 && eastRoad) roadAdj += 3;
            else if (rot === 3 && westRoad) roadAdj += 3;
            if (southRoad || northRoad || eastRoad || westRoad) roadAdj += 1;

            const distOrigin = Math.hypot(gx, gz);
            const score = roadAdj * 14 - distOrigin * 0.45 + Math.random() * 2.5;
            candidates.push({ gx, gz, rotation: rot, score });
          }
        }
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score);
    return { gx: candidates[0].gx, gz: candidates[0].gz, rotation: candidates[0].rotation };
  }

  /** Builds a brand-new independent home when a child Baski turns 18 and moves out from their parents! */
  private buildIndependentHouseFor(
    sim: Sim,
    popups: FloatingPopup[],
    announcements: TickResult['announcements'],
  ): Building | null {
    const st = this.state;
    const isChildOfParents = (sim.parentIds?.length ?? 0) > 0;
    const housemates = sim.homeBuildingId
      ? st.sims.filter((o) => o.id !== sim.id && o.homeBuildingId === sim.homeBuildingId)
      : [];
    if (!isChildOfParents && housemates.length === 0) return null;

    // Parents gift a small independence fund (if they have savings) so the young adult starts strong!
    for (const pid of sim.parentIds ?? []) {
      const parent = st.sims.find((s) => s.id === pid);
      if (parent && parent.wallet > 700) {
        const gift = Math.min(450, Math.floor((parent.wallet - 450) * 0.35));
        if (gift > 0) {
          parent.wallet = Math.round((parent.wallet - gift) * 100) / 100;
          sim.wallet = Math.round((sim.wallet + gift) * 100) / 100;
        }
      }
    }
    if (sim.wallet < 750) {
      sim.wallet = 750;
    }

    const houseChoices: BuildingTypeId[] =
      sim.wallet >= 2200
        ? ['modern_villa', 'basque_caserio', 'basque_townhouse']
        : ['studio_loft', 'basque_townhouse', 'basque_caserio'];
    const houseType: BuildingTypeId = houseChoices[Math.floor(Math.random() * houseChoices.length)];
    let plot =
      this.findBestBuildingPlot(houseType, 'north', true) ??
      this.findBestBuildingPlot('basque_townhouse', 'north', true) ??
      this.findBestBuildingPlot('basque_townhouse', 'any', true);

    // If current sector is full, try expanding into an adjacent map sector if affordable
    if (!plot) {
      const unlocked = normalizeUnlockedSectors(st.unlockedSectors);
      const extraCount = Math.max(0, unlocked.length - 1);
      const nextCost = getSectorPurchaseCost(extraCount);
      const adj = MAP_SECTORS.find((m) => isSectorAdjacentToUnlocked(m.sx, m.sz, unlocked));
      if (adj && st.treasury >= nextCost + 1500) {
        const expRes = this.applyAction(
          { type: 'unlockMapSector', sx: adj.sx, sz: adj.sz },
          { playerId: 'ai_mayor', name: 'IA Alcaldesa', color: '#38bdf8' },
        );
        if (expRes.ok) {
          plot =
            this.findBestBuildingPlot(houseType, 'north', true) ??
            this.findBestBuildingPlot('basque_townhouse', 'any', true);
        }
      }
    }

    if (!plot) {
      // Fallback: move into another residential house with free room if map is 100% full
      const otherHome = st.buildings.find((b) => {
        if (b.id === sim.homeBuildingId) return false;
        const def = BUILDING_CATALOG[b.typeId];
        if (def.category !== 'residential') return false;
        const cap = def.residentCapacity + (b.level - 1) + getHouseInteriorSize(b).extraResidents;
        return st.sims.filter((s) => s.homeBuildingId === b.id).length < cap;
      });
      if (otherHome) {
        sim.homeBuildingId = otherHome.id;
        announcements.push({
          title: `🏡 ¡${sim.name} se independiza a los 18 años!`,
          message: `Se mudó a ${otherHome.name} para iniciar su vida adulta.`,
          tone: 'success',
        });
      }
      return null;
    }

    const chosenType: BuildingTypeId = this.canPlaceBuilding(houseType, plot.gx, plot.gz, plot.rotation, true).ok
      ? houseType
      : 'basque_townhouse';
    const def = BUILDING_CATALOG[chosenType];
    const firstName = sim.name.split(' ')[0];
    const newHouse: Building = {
      id: uid('b'),
      typeId: chosenType,
      name: `Casa de ${firstName}`,
      gx: plot.gx,
      gz: plot.gz,
      rotation: plot.rotation,
      level: 1,
      expansionLevel: 0,
      stock: { food: 0, goods: 0, tech: 0, energy: 0 },
      priceMultiplier: 1.0,
      hiredNpcWorkers: 0,
      revenueToday: 0,
      revenueTotal: 0,
      salesToday: 0,
      condition: 100,
      furniture: [],
      archElements: [],
      isOpen: true,
      builtBy: 'Alcaldía · Vivienda Joven',
      ownerSimId: null,
      ownerName: null,
    };

    st.buildings.push(newHouse);
    sim.homeBuildingId = newHouse.id;
    this.worldRevision += 1;

    // Walk proudly to the entrance of their brand-new independent home!
    const ent = getBuildingEntranceWorld(newHouse.gx, newHouse.gz, def.widthCells, def.depthCells, newHouse.rotation);
    const wps = buildOutdoorObstacleWaypoints(st.buildings, sim.x, sim.z, ent.x, ent.z, newHouse.id, st.unlockedSectors);
    this.walkQueues.set(sim.id, {
      waypoints: wps,
      targetBuildingId: newHouse.id,
      onArrive: { buildingId: newHouse.id, activity: 'idle', label: `Estrenando ${newHouse.name}`, duration: 0 },
    });
    sim.activity = 'walking';
    sim.activityLabel = `Mudándose a ${newHouse.name}`;
    sim.thought = `¡Cumplo 18 años! La Alcaldía me construyó "${newHouse.name}" en alquiler hasta que ahorre para comprarla.`;

    const center = getBuildingWorldCenter(newHouse.gx, newHouse.gz, def.widthCells, def.depthCells, newHouse.rotation);
    const rent = getHouseDailyRent(newHouse, st.economy?.costOfLivingMult ?? 1);
    popups.push({
      id: uid('pop'),
      x: center.x,
      y: 4.8,
      z: center.z,
      text: `🏡 ¡${newHouse.name}! (€${rent}/d)`,
      color: '#34d399',
      createdAt: Date.now(),
    });
    announcements.push({
      title: `🏡 ¡${sim.name} cumple 18 años y se independiza!`,
      message: `La Alcaldía construyó "${newHouse.name}" (alquiler €${rent}/día). Cuando ahorre lo suficiente podrá comprarla y ampliarla.`,
      tone: 'success',
    });
    return newHouse;
  }

  /**
   * Triggers a dramatic / potentially lethal random world event (lightning strike, meteor,
   * domestic electric shock, kitchen fire, or industrial accident) with 3D visual effects!
   */
  public triggerRandomHazard(
    forcedKind?: 'lightning' | 'meteor' | 'fire' | 'electric_shock' | 'industrial_accident',
    forcedSimId?: string,
    forceFatal = false,
  ): { triggered: boolean; kind?: string; killedSimId?: string; popups: FloatingPopup[]; announcements: TickResult['announcements'] } {
    const st = this.state;
    const popups: FloatingPopup[] = [];
    const announcements: TickResult['announcements'] = [];
    if (!Array.isArray(st.hazardEffects)) st.hazardEffects = [];

    const pushEffect = (kind: WorldHazardEffect['kind'], x: number, z: number, durationMs = 2000) => {
      st.hazardEffects!.push({
        id: uid('hz'),
        kind,
        x,
        z,
        createdAt: Date.now(),
        durationMs,
      });
      if (st.hazardEffects!.length > 10) st.hazardEffects!.shift();
    };

    const pickTarget = (filterFn: (s: Sim) => boolean): Sim | undefined => {
      if (forcedSimId) return st.sims.find((s) => s.id === forcedSimId);
      const pool = st.sims.filter((s) => !s.ridingSchoolBus && s.activity !== 'at_school' && filterFn(s));
      if (pool.length === 0) return undefined;
      // Slightly prefer adult/teen targets when outdoors
      const older = pool.filter((s) => s.age >= 12);
      const src = older.length > 0 ? older : pool;
      return src[Math.floor(Math.random() * src.length)];
    };

    let kind = forcedKind;
    if (!kind) {
      const outdoorCount = st.sims.filter((s) => s.currentBuildingId === null && !s.ridingSchoolBus).length;
      if (st.weather === 'rain' && outdoorCount > 0 && Math.random() < 0.65) {
        kind = 'lightning';
      } else {
        const roll = Math.random();
        if (roll < 0.36 && outdoorCount > 0) kind = 'lightning';
        else if (roll < 0.5 && outdoorCount > 0) kind = 'meteor';
        else if (roll < 0.7) kind = 'electric_shock';
        else if (roll < 0.88) kind = 'fire';
        else kind = 'industrial_accident';
      }
    }

    if (kind === 'lightning') {
      const target = pickTarget((s) => s.currentBuildingId === null);
      if (!target) return { triggered: false, popups, announcements };
      pushEffect('lightning', target.x, target.z, 2100);
      const fatal = forceFatal || Math.random() < (target.needs.energy < 35 ? 0.8 : 0.65);
      if (fatal) {
        popups.push({
          id: uid('pop'),
          x: target.x,
          y: 3.6,
          z: target.z,
          text: `⚡ ¡RAYO sobre ${target.name.split(' ')[0]}!`,
          color: '#38bdf8',
          createdAt: Date.now(),
        });
        this.handleSimDeath(target, 'rayo', popups, announcements);
        return { triggered: true, kind: 'lightning', killedSimId: target.id, popups, announcements };
      } else {
        target.needs.energy = Math.min(target.needs.energy, 12);
        target.needs.hygiene = Math.min(target.needs.hygiene, 10);
        target.needs.comfort = Math.min(target.needs.comfort, 12);
        target.thought = '¡Me ha caído un rayo! ¡De milagro sigo vivo, necesito refugio!';
        popups.push({
          id: uid('pop'),
          x: target.x,
          y: 3.4,
          z: target.z,
          text: `⚡ ¡${target.name.split(' ')[0]} sobrevivió a un rayo!`,
          color: '#facc15',
          createdAt: Date.now(),
        });
        announcements.push({
          title: '⚡ ¡Impacto de rayo!',
          message: `Un rayo alcanzó a ${target.name} en plena calle, pero logró sobrevivir con un gran susto.`,
          tone: 'warning',
        });
        return { triggered: true, kind: 'lightning', popups, announcements };
      }
    }

    if (kind === 'meteor') {
      const target = pickTarget((s) => s.currentBuildingId === null);
      if (!target) return { triggered: false, popups, announcements };
      pushEffect('meteor', target.x, target.z, 2500);
      popups.push({
        id: uid('pop'),
        x: target.x,
        y: 4.0,
        z: target.z,
        text: `☄️ ¡METEORITO!`,
        color: '#fb923c',
        createdAt: Date.now(),
      });
      this.handleSimDeath(target, 'meteorito', popups, announcements);
      return { triggered: true, kind: 'meteor', killedSimId: target.id, popups, announcements };
    }

    if (kind === 'electric_shock') {
      const target = pickTarget(
        (s) =>
          (s.activity === 'gaming' || s.activity === 'tinkering' || s.activity === 'coffee' || s.mountedFurnitureType === 'tv_desk') &&
          getSimSkillValue(s.skills, 'mechanics') < 2.5,
      );
      if (!target) return { triggered: false, popups, announcements };
      pushEffect('electric_shock', target.x, target.z, 1900);
      const fatal = forceFatal || Math.random() < 0.55;
      if (fatal) {
        this.handleSimDeath(target, 'electrocucion', popups, announcements);
        return { triggered: true, kind: 'electric_shock', killedSimId: target.id, popups, announcements };
      }
      target.needs.energy = Math.min(target.needs.energy, 15);
      target.needs.comfort = Math.min(target.needs.comfort, 15);
      target.thought = '¡Menudo calambrazo eléctrico! Debería entrenar Mecánica.';
      announcements.push({
        title: '⚡ Cortocircuito doméstico',
        message: `${target.name} sufrió una fuerte descarga eléctrica pero se recuperó.`,
        tone: 'warning',
      });
      return { triggered: true, kind: 'electric_shock', popups, announcements };
    }

    if (kind === 'fire') {
      const target = pickTarget((s) => s.activity === 'eating' && getSimSkillValue(s.skills, 'culinary') < 2.2);
      if (!target) return { triggered: false, popups, announcements };
      pushEffect('fire', target.x, target.z, 6500);

      // If Bilbao Fire Station is built & open, dispatch the 3D Fire Truck with water spray to save the Baski!
      const fireStation = st.buildings.find((b) => b.typeId === 'fire_station' && b.isOpen);
      if (fireStation && !forceFatal) {
        this.dispatchEmergencyVehicle('fire_truck', fireStation, target.x, target.z, `Apagando incendio en casa de ${target.name.split(' ')[0]}`);
        target.needs.hygiene = Math.min(target.needs.hygiene, 25);
        target.needs.comfort = Math.min(target.needs.comfort, 25);
        target.thought = '¡Menos mal que vinieron los Bomberos de Bilbao a apagar el fuego!';
        popups.push({
          id: uid('pop'),
          x: target.x,
          y: 3.6,
          z: target.z,
          text: `🚒 ¡Bomberos en camino!`,
          color: '#ef4444',
          createdAt: Date.now(),
        });
        announcements.push({
          title: '🚒 ¡Bomberos de Bilbao al rescate!',
          message: `Se declaró un incendio cerca de ${target.name}. El camión 3D de Bomberos acude con sirenas y agua para sofocarlo.`,
          tone: 'warning',
        });
        return { triggered: true, kind: 'fire', popups, announcements };
      }

      const fatal = forceFatal || Math.random() < 0.5;
      if (fatal) {
        this.handleSimDeath(target, 'incendio', popups, announcements);
        return { triggered: true, kind: 'fire', killedSimId: target.id, popups, announcements };
      }
      target.needs.hygiene = Math.min(target.needs.hygiene, 15);
      target.needs.comfort = Math.min(target.needs.comfort, 18);
      target.thought = '¡Casi quemo la cocina entera! Necesito practicar Cocina.';
      announcements.push({
        title: '🔥 Sustazo en los fogones',
        message: `Se incendió la sartén de ${target.name}, aunque logró apagarlo a tiempo.`,
        tone: 'warning',
      });
      return { triggered: true, kind: 'fire', popups, announcements };
    }

    if (kind === 'industrial_accident') {
      const target = pickTarget(
        (s) =>
          s.activity === 'working' &&
          s.currentBuildingId !== null &&
          s.needs.energy < 24 &&
          getSimSkillValue(s.skills, 'mechanics') < 2.2,
      );
      if (!target) return { triggered: false, popups, announcements };
      pushEffect('electric_shock', target.x, target.z, 2000);
      const fatal = forceFatal || Math.random() < 0.5;
      if (fatal) {
        this.handleSimDeath(target, 'accidente', popups, announcements);
        return { triggered: true, kind: 'industrial_accident', killedSimId: target.id, popups, announcements };
      }
      target.needs.energy = 8;
      announcements.push({
        title: '🏗️ Incidente laboral',
        message: `${target.name} sufrió un susto trabajando agotado/a en la nave industrial.`,
        tone: 'warning',
      });
      return { triggered: true, kind: 'industrial_accident', popups, announcements };
    }

    return { triggered: false, popups, announcements };
  }

  /** Periodic random events director: weather storms, lethal lightning/hazards, and economic festivals! */
  private tickRandomEvents(
    dt: number,
    popups: FloatingPopup[],
    announcements: TickResult['announcements'],
  ) {
    this.randomEventCooldown -= dt;
    if (this.randomEventCooldown > 0) return;
    this.randomEventCooldown = 52.0 + Math.random() * 34.0;

    const st = this.state;
    const eco = (st.economy = st.economy ?? createDefaultTownEconomy());
    const roll = Math.random();

    // 1. Dynamic Bilbao weather shifts (creates natural electric storms where lightning can strike!)
    if (roll < 0.28) {
      if (st.weather !== 'rain' && Math.random() < 0.48) {
        st.weather = 'rain';
        announcements.push({
          title: '⛈️ Tormenta eléctrica en BilboSim',
          message: 'Cae una fuerte tormenta sobre La Ría. ¡Los Baskis al aire libre corren riesgo de que les caiga un rayo!',
          tone: 'warning',
        });
      } else if (st.weather === 'rain') {
        st.weather = Math.random() < 0.68 ? 'sunny' : 'cloudy';
        announcements.push({
          title: '🌤️ Escampa la tormenta',
          message: `El cielo se despeja sobre ${st.townName}.`,
          tone: 'info',
        });
      }
      return;
    }

    // 2. Lethal / Dramatic Hazard Event (genuinely dangerous during storms, rare & memorable on clear days!)
    const hazardThreshold = st.weather === 'rain' ? 0.56 : 0.36;
    if (roll < hazardThreshold && st.sims.length > 3) {
      const res = this.triggerRandomHazard();
      if (res.popups.length > 0) popups.push(...res.popups);
      if (res.announcements.length > 0) announcements.push(...res.announcements);
      return;
    }

    // 3. Positive Economic / Civic Town Event
    if (roll < 0.84) {
      const bonus = 240 + Math.round(st.sims.length * 25);
      st.treasury += bonus;
      st.dailyStats.shopRevenue += bonus;
      eco.bilboIndexPrice = clamp(Math.round(eco.bilboIndexPrice * 1.04), 48, 280);
      eco.bilboIndexChangePct = Number((eco.bilboIndexChangePct + 4.0).toFixed(1));
      for (const s of st.sims) {
        s.needs.fun = clamp(s.needs.fun + 10, 0, 100);
      }
      announcements.push({
        title: '🎉 Feria de Pintxos y Diseño en La Ría',
        message: `Turistas y vecinos llenan los comercios (+€${bonus} tesorería · Bolsa +4% · +Ánimo vecinal).`,
        tone: 'economy',
      });
    }
  }

  /** Autonomous AI Mayor: organically builds houses, shops, factories, solar plants, plazas, roads, and sectors */
  private tickAiMayor(
    dt: number,
    power: ReturnType<typeof computePowerSummaryShared>,
    popups: FloatingPopup[],
    announcements: TickResult['announcements'],
  ) {
    this.aiMayorCooldown -= dt;
    if (this.aiMayorCooldown > 0) return;
    this.aiMayorCooldown = 20.0;

    const st = this.state;
    const unlocked = normalizeUnlockedSectors(st.unlockedSectors);
    const aiActor = { playerId: 'ai_mayor', name: 'IA Alcaldesa', color: '#38bdf8' };

    const tryBuild = (typeId: BuildingTypeId, zonePref: 'north' | 'south' | 'any', reserve = 1500): boolean => {
      const def = BUILDING_CATALOG[typeId];
      if (st.treasury < def.cost + reserve) return false;
      const plot = this.findBestBuildingPlot(typeId, zonePref) ?? this.findBestBuildingPlot(typeId, 'any');
      if (!plot) return false;
      const res = this.applyAction(
        { type: 'placeBuilding', typeId, gx: plot.gx, gz: plot.gz, rotation: plot.rotation },
        aiActor,
      );
      if (res.ok) {
        if (res.popups) popups.push(...res.popups);
        announcements.push({
          title: '🏛️ IA Alcaldesa amplió la ciudad',
          message: `${res.announcement ?? `Construyó ${def.name}`} (Tesorería €${Math.round(st.treasury).toLocaleString('es-ES')})`,
          tone: 'info',
        });
        return true;
      }
      return false;
    };

    const houses = st.buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'residential');
    const shops = st.buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'shop');
    const factories = st.buildings.filter(
      (b) => BUILDING_CATALOG[b.typeId].category === 'industry' && b.typeId !== 'solar_plant' && b.typeId !== 'wind_turbine_park',
    );
    const plazas = st.buildings.filter((b) => b.typeId === 'plaza_park');
    const totalResCap = houses.reduce(
      (sum, h) => sum + BUILDING_CATALOG[h.typeId].residentCapacity + (h.level - 1) + getHouseInteriorSize(h).extraResidents,
      0,
    );

    // 1. Power stability first (mixes Solar Plants & animated 3D Wind Turbine Parks!)
    if (power.net < 25) {
      const powerType: BuildingTypeId = st.treasury > 5200 && Math.random() < 0.55 ? 'wind_turbine_park' : 'solar_plant';
      if (tryBuild(powerType, 'south', 1000)) return;
    }

    // 1b. Guarantee the town always has an open School if none exists
    if (!st.buildings.some((b) => b.typeId === 'school')) {
      if (tryBuild('school', 'north', 1200)) return;
    }

    // 2. Municipal Housing built by the Alcaldía (full variety of 6 residential types, rented initially!)
    if (st.sims.length >= totalResCap - 1 || (houses.length < 7 && st.treasury > 6500 && Math.random() < 0.45)) {
      const houseOrder: BuildingTypeId[] =
        st.treasury > 11000
          ? ['luxury_chalet', 'basque_caserio', 'modern_villa', 'studio_loft', 'apartment_block', 'basque_townhouse']
          : ['studio_loft', 'basque_caserio', 'basque_townhouse', 'apartment_block', 'modern_villa'];
      houseOrder.sort(
        (a, b) => houses.filter((x) => x.typeId === a).length - houses.filter((x) => x.typeId === b).length,
      );
      for (const hType of houseOrder) {
        if (tryBuild(hType, 'north', 1600)) return;
      }
    }

    // 3. Commercial diversity across all 8 shop types!
    if (shops.length < Math.max(6, Math.ceil(st.sims.length / 2.0))) {
      const shopTypes: BuildingTypeId[] = [
        'bakery_cafe',
        'pintxos_bar',
        'supermarket',
        'tech_home_shop',
        'fashion_boutique',
        'bookstore_cafe',
        'pharmacy_wellness',
        'cinema_arcade',
      ];
      shopTypes.sort(
        (a, b) => shops.filter((x) => x.typeId === a).length - shops.filter((x) => x.typeId === b).length,
      );
      if (tryBuild(shopTypes[0], 'north', 1600)) return;
    }

    // 4. Industrial supply & export diversity across all 7 production plants!
    if (factories.length < Math.max(6, shops.length)) {
      const indTypes: BuildingTypeId[] = [
        'agro_mill',
        'craft_workshop',
        'tech_factory',
        'logistics_hub',
        'txakoli_winery',
        'shipyard_metal',
        'recycling_ecopark',
      ];
      indTypes.sort(
        (a, b) => factories.filter((x) => x.typeId === a).length - factories.filter((x) => x.typeId === b).length,
      );
      if (tryBuild(indTypes[0], 'south', 1800)) return;
    }

    // 5. Civic parks (strictly checked with rotated footprint so plazas NEVER touch any road!)
    if (plazas.length < Math.max(2, Math.floor(houses.length / 2))) {
      if (tryBuild('plaza_park', 'north', 1400)) return;
    }

    // 6. Smart Map Sector Expansion ONLY when funds & growth sustainably support the extra daily tax!
    const extraCount = Math.max(0, unlocked.length - 1);
    const nextSectorCost = getSectorPurchaseCost(extraCount);
    const nextSectorDailyTax = getExtraSectorsDailyTax(extraCount + 1);
    const noRoomForHouse = !this.findBestBuildingPlot('basque_townhouse', 'north');
    if (
      unlocked.length < MAP_SECTORS.length &&
      (noRoomForHouse || st.buildings.length >= 16 + extraCount * 10) &&
      st.treasury >= nextSectorCost + 5500 + nextSectorDailyTax * 4
    ) {
      const adj = MAP_SECTORS.find((m) => isSectorAdjacentToUnlocked(m.sx, m.sz, unlocked));
      if (adj) {
        const res = this.applyAction({ type: 'unlockMapSector', sx: adj.sx, sz: adj.sz }, aiActor);
        if (res.ok) {
          if (res.popups) popups.push(...res.popups);
          announcements.push({
            title: '🗺️ IA Alcaldesa amplió el Valle',
            message: res.announcement ?? `Desbloqueó ${adj.name}`,
            tone: 'success',
          });
        }
      }
    }
  }

  /** Smartly picks a social/romantic partner for an autonomous AI Baski instead of always picking index 0 */
  private pickAutonomousSocialPeer(sim: Sim): Sim | undefined {
    const st = this.state;
    const stage = sim.lifeStage ?? getLifeStage(sim.age);
    const candidates = st.sims.filter((o) => {
      if (o.id === sim.id || o.ridingSchoolBus || o.activity === 'at_school') return false;
      const oStage = o.lifeStage ?? getLifeStage(o.age);
      if (stage === 'child' || stage === 'teen') {
        return oStage === 'child' || oStage === 'teen' || sim.parentIds?.includes(o.id);
      }
      return oStage === 'adult' || oStage === 'elder';
    });
    if (candidates.length === 0) return undefined;

    // 1) Strongly prioritize spouse for AI couples
    if (sim.spouseId && !sim.ownerPlayerId) {
      const spouse = candidates.find((o) => o.id === sim.spouseId && !o.ownerPlayerId);
      if (spouse && Math.random() < 0.65) return spouse;
    }

    // 2) Prioritize existing romantic partner / crush among AI adults
    if (!sim.ownerPlayerId && (stage === 'adult' || stage === 'elder')) {
      const romantic = candidates.filter((o) => {
        if (o.ownerPlayerId) return false;
        const link = sim.socialLinks?.[o.id];
        if (!link || link.status === 'familia') return false;
        if (o.spouseId && o.spouseId !== sim.id) return false;
        return link.status === 'pareja' || link.romance >= 20;
      });
      if (romantic.length > 0 && Math.random() < 0.7) {
        return romantic[Math.floor(Math.random() * romantic.length)];
      }

      // 3) Single AI adults seek compatible single AI neighbors (especially roommates or friends!)
      if (!sim.spouseId) {
        const singles = candidates.filter((o) => {
          if (o.ownerPlayerId || o.spouseId) return false;
          const link = sim.socialLinks?.[o.id];
          const isFam =
            link?.status === 'familia' ||
            sim.parentIds?.includes(o.id) ||
            o.parentIds?.includes(sim.id) ||
            sim.childrenIds?.includes(o.id);
          return !isFam;
        });
        if (singles.length > 0 && Math.random() < 0.72) {
          // Prefer roommate or friend with existing rapport
          const weighted = [...singles].sort((a, b) => {
            const sa = (a.homeBuildingId === sim.homeBuildingId ? 25 : 0) + (sim.relationships[a.id] ?? 0);
            const sb = (b.homeBuildingId === sim.homeBuildingId ? 25 : 0) + (sim.relationships[b.id] ?? 0);
            return sb - sa;
          });
          const poolSize = Math.min(3, weighted.length);
          return weighted[Math.floor(Math.random() * poolSize)];
        }
      }
    }

    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  /** Executes one autonomous friendship, romance, wedding, or childbirth step between AI Baskis */
  private runAutonomousSocialStep(
    sim: Sim,
    peer: Sim,
    popups: FloatingPopup[],
    announcements: TickResult['announcements'],
  ) {
    const st = this.state;
    const stage = sim.lifeStage ?? getLifeStage(sim.age);
    const peerStage = peer.lifeStage ?? getLifeStage(peer.age);
    const [la] = ensureSocialLink(sim, peer);
    const isFamily =
      la.status === 'familia' ||
      sim.parentIds?.includes(peer.id) ||
      peer.parentIds?.includes(sim.id) ||
      sim.childrenIds?.includes(peer.id);

    // Never force human-owned Baskis into unrequested AI marriages/babies; only AI-to-AI pairs progress romance autonomously!
    const bothAiAdults =
      !sim.ownerPlayerId &&
      !peer.ownerPlayerId &&
      (stage === 'adult' || stage === 'elder') &&
      (peerStage === 'adult' || peerStage === 'elder') &&
      !isFamily &&
      (!sim.spouseId || sim.spouseId === peer.id) &&
      (!peer.spouseId || peer.spouseId === sim.id);

    if (bothAiAdults && la.status === 'pareja' && la.romance >= 72 && !sim.spouseId && !peer.spouseId) {
      const res = this.applyAction({ type: 'socialInteract', simId: sim.id, targetSimId: peer.id, interaction: 'marry' });
      if (res.popups) popups.push(...res.popups);
      if (res.announcement) announcements.push({ title: '💍 ¡Boda entre vecinos!', message: res.announcement, tone: 'success' });
      return;
    }

    const canHaveAiBaby =
      bothAiAdults &&
      (la.status === 'casado' || (la.status === 'pareja' && la.romance >= 82)) &&
      sim.age <= 54 &&
      peer.age <= 54 &&
      st.sims.length < 22 &&
      (sim.childrenIds?.length ?? 0) < 2 &&
      (peer.childrenIds?.length ?? 0) < 2 &&
      st.day - (sim.lastBabyDay ?? -99) >= 1 &&
      st.day - (peer.lastBabyDay ?? -99) >= 1;

    if (canHaveAiBaby && Math.random() < 0.42) {
      // Auto-equip a crib if the couple's home has space and savings
      const coupleHome = st.buildings.find((b) => b.id === (sim.homeBuildingId ?? peer.homeBuildingId));
      if (coupleHome && !coupleHome.furniture.some((f) => f.type === 'crib') && sim.wallet >= 320) {
        const cribSpot = findFreeFurnitureSpot(coupleHome, 'crib', 0);
        if (cribSpot) {
          this.applyAction({
            type: 'buyFurniture',
            buildingId: coupleHome.id,
            furnitureType: 'crib',
            localX: cribSpot.localX,
            localZ: cribSpot.localZ,
            rotation: cribSpot.rotation,
            payerSimId: sim.id,
          });
        }
      }
      sim.lastBabyDay = st.day;
      peer.lastBabyDay = st.day;
      const res = this.applyAction({ type: 'socialInteract', simId: sim.id, targetSimId: peer.id, interaction: 'have_baby' });
      if (res.popups) popups.push(...res.popups);
      if (res.announcement) announcements.push({ title: '👶 ¡Nueva familia Baski!', message: res.announcement, tone: 'success' });
      return;
    }

    if (bothAiAdults && la.friendship >= 35) {
      const nextAct =
        la.romance >= 45 && la.status !== 'pareja' && la.status !== 'casado' ? 'date' : 'flirt';
      const res = this.applyAction({ type: 'socialInteract', simId: sim.id, targetSimId: peer.id, interaction: nextAct });
      if (res.popups) popups.push(...res.popups);
      if (res.announcement) announcements.push({ title: '❤️ ¡Amor en el poblado!', message: res.announcement, tone: 'info' });
      return;
    }

    const act = Math.random() < 0.45 ? 'joke' : 'chat';
    const res = this.applyAction({ type: 'socialInteract', simId: sim.id, targetSimId: peer.id, interaction: act });
    if (res.popups) popups.push(...res.popups);
  }

  /** Periodic autonomous AI social engine so NPC Baskis actively form friendships, couples, marriages & families! */
  private tickAiSocialAndFamilies(
    dt: number,
    popups: FloatingPopup[],
    announcements: TickResult['announcements'],
  ) {
    this.aiSocialCooldown -= dt;
    if (this.aiSocialCooldown > 0) return;
    this.aiSocialCooldown = 7.5;

    const st = this.state;
    if (st.timeOfDay < 6.5 || st.timeOfDay > 23.0) return;

    const availableAiAdults = st.sims.filter(
      (s) =>
        !s.ownerPlayerId &&
        s.age >= 18 &&
        !s.ridingSchoolBus &&
        s.activity !== 'sleeping' &&
        s.activity !== 'working' &&
        s.needs.hunger > 22 &&
        s.needs.energy > 22,
    );
    if (availableAiAdults.length < 2) return;

    const actorSim = availableAiAdults[Math.floor(Math.random() * availableAiAdults.length)];
    const peer = this.pickAutonomousSocialPeer(actorSim);
    if (!peer || peer.ownerPlayerId) return;

    this.runAutonomousSocialStep(actorSim, peer, popups, announcements);
  }

  /** Seats a child cleanly at an available classroom desk inside the School */
  private seatStudentInSchool(student: Sim, school: Building) {
    const alreadyInClass = this.state.sims.filter(
      (o) => o.id !== student.id && o.currentBuildingId === school.id && o.activity === 'at_school',
    ).length;
    const desk = SCHOOL_DESK_SPOTS[alreadyInClass % SCHOOL_DESK_SPOTS.length];
    const pt = localToBuildingWorld(school, desk.localX, desk.localZ);
    this.walkQueues.delete(student.id);
    student.x = pt.x;
    student.z = pt.z;
    student.targetX = pt.x;
    student.targetZ = pt.z;
    student.facing = (school.rotation * Math.PI) / 2 + Math.PI;
    student.currentBuildingId = school.id;
    student.ridingSchoolBus = false;
    student.insideHomeSlot = undefined;
    student.mountY = 0.28;
    student.mountedFurnitureType = null;
    student.activity = 'at_school';
    student.activityLabel = `En clase en ${school.name} (9:00–16:00)`;
    student.activityTimer = Math.max(0.5, 16.0 - this.state.timeOfDay);
    student.thought = '¡En clase aprendiendo con mis compañeros!';
  }

  /** Safely disembarks any remaining bus passengers and parks the yellow School Bus at the School */
  private resetSchoolBusToParked() {
    const st = this.state;
    const bus = st.schoolBus;
    if (!bus) return;
    const school = st.buildings.find((b) => b.typeId === 'school');
    for (const pid of bus.passengerIds) {
      const sim = st.sims.find((s) => s.id === pid);
      if (!sim) continue;
      sim.ridingSchoolBus = false;
      const home = st.buildings.find((b) => b.id === sim.homeBuildingId);
      if (home) {
        const hd = BUILDING_CATALOG[home.typeId];
        const ent = getBuildingEntranceWorld(home.gx, home.gz, hd.widthCells, hd.depthCells, home.rotation);
        sim.x = ent.x;
        sim.z = ent.z;
      }
      sim.currentBuildingId = null;
      sim.activity = 'idle';
      sim.activityLabel = 'En casa';
    }
    for (const sim of st.sims) {
      if (sim.activity === 'waiting_bus' || sim.activity === 'riding_bus') {
        sim.ridingSchoolBus = false;
        sim.activity = 'idle';
        sim.activityLabel = 'Libre';
      }
    }
    const curb = school ? getBuildingCurbPoint(school, st.buildings, st.unlockedSectors) : { x: bus.x, z: bus.z };
    bus.active = Boolean(school);
    bus.schoolBuildingId = school?.id ?? null;
    bus.phase = 'parked';
    bus.x = curb.x;
    bus.z = curb.z;
    bus.yaw = -Math.PI / 2;
    bus.flashingLights = false;
    bus.currentStopBuildingId = null;
    bus.currentStopName = null;
    bus.passengerIds = [];
    bus.stops = [];
    bus.waypoints = [];
    bus.segmentProgress = 0;
    bus.waitTimer = 0;
  }

  /** Builds ordered house-by-house road stops for a list of school-age students */
  private buildSchoolBusStops(students: Sim[], startX: number, startZ: number): SchoolBusStop[] {
    const st = this.state;
    const byHome = new Map<string, { building: Building; studentIds: string[] }>();
    const fallbackHome = st.buildings.find((b) => BUILDING_CATALOG[b.typeId].category === 'residential');

    for (const kid of students) {
      const home = st.buildings.find((b) => b.id === kid.homeBuildingId) ?? fallbackHome;
      if (!home) continue;
      const existing = byHome.get(home.id);
      if (existing) {
        existing.studentIds.push(kid.id);
      } else {
        byHome.set(home.id, { building: home, studentIds: [kid.id] });
      }
    }

    const unsorted: SchoolBusStop[] = Array.from(byHome.values()).map(({ building, studentIds }) => {
      const curb = getBuildingCurbPoint(building, st.buildings, st.unlockedSectors);
      return {
        buildingId: building.id,
        buildingName: building.name,
        x: curb.x,
        z: curb.z,
        studentIds,
      };
    });

    // Nearest-neighbor ordering so the bus follows a tidy, logical neighborhood route!
    const ordered: SchoolBusStop[] = [];
    let cx = startX;
    let cz = startZ;
    while (unsorted.length > 0) {
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < unsorted.length; i++) {
        const d = Math.hypot(unsorted[i].x - cx, unsorted[i].z - cz);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      const next = unsorted.splice(bestIdx, 1)[0];
      ordered.push(next);
      cx = next.x;
      cz = next.z;
    }
    return ordered;
  }

  /** Authoritative 3D School Bus & mandatory school schedule (09:00–16:00) */
  private tickSchoolBus(
    dt: number,
    popups: FloatingPopup[],
    announcements: TickResult['announcements'],
  ) {
    const st = this.state;
    const school = st.buildings.find((b) => b.typeId === 'school' && b.isOpen);
    if (!st.schoolBus) return;
    const bus = st.schoolBus;

    if (!school) {
      bus.active = false;
      bus.schoolBuildingId = null;
      return;
    }

    bus.active = true;
    bus.schoolBuildingId = school.id;
    const schoolCurb = getBuildingCurbPoint(school, st.buildings, st.unlockedSectors);
    const schoolKids = st.sims.filter((s) => isSchoolAge(s));

    // Helper to walk a student outside to a street curb spot
    const sendStudentToCurb = (kid: Sim, targetX: number, targetZ: number, label: string) => {
      this.dismountSimIfMounted(kid);
      if (kid.currentBuildingId) {
        const curB = st.buildings.find((x) => x.id === kid.currentBuildingId);
        if (curB) {
          const cd = BUILDING_CATALOG[curB.typeId];
          const exitPt = getBuildingEntranceWorld(curB.gx, curB.gz, cd.widthCells, cd.depthCells, curB.rotation);
          kid.x = exitPt.x;
          kid.z = exitPt.z;
        }
        kid.currentBuildingId = null;
      }
      const wps = buildOutdoorObstacleWaypoints(st.buildings, kid.x, kid.z, targetX, targetZ, null, st.unlockedSectors);
      this.walkQueues.set(kid.id, {
        waypoints: wps,
        onArrive: { activity: 'waiting_bus', label, duration: 2.0 },
      });
      kid.activity = 'walking';
      kid.activityLabel = label;
      kid.targetX = wps[0]?.x ?? targetX;
      kid.targetZ = wps[0]?.z ?? targetZ;
    };

    // 1. MORNING PICKUP ROUTE TRIGGER (~07:55 – 09:30): collect school-age Baskis house-by-house!
    if (
      st.timeOfDay >= 7.95 &&
      st.timeOfDay < 9.4 &&
      bus.lastMorningDay !== st.day &&
      bus.phase === 'parked' &&
      schoolKids.length > 0
    ) {
      const toPickUp = schoolKids.filter((k) => k.activity !== 'at_school' && !k.ridingSchoolBus);
      if (toPickUp.length > 0) {
        const stops = this.buildSchoolBusStops(toPickUp, schoolCurb.x, schoolCurb.z);
        if (stops.length > 0) {
          bus.lastMorningDay = st.day;
          bus.stops = stops;
          bus.passengerIds = [];
          bus.phase = 'pickup_drive';
          bus.flashingLights = false;
          bus.currentStopBuildingId = stops[0].buildingId;
          bus.currentStopName = stops[0].buildingName;
          bus.waypoints = buildRoadWaypoints(bus.x, bus.z, stops[0].x, stops[0].z, st.buildings, st.unlockedSectors);
          bus.segmentProgress = 0;

          // Alert students at the first stop to walk out to the curb
          for (const sid of stops[0].studentIds) {
            const kid = st.sims.find((s) => s.id === sid);
            if (kid) sendStudentToCurb(kid, stops[0].x, stops[0].z, `Saliendo al bus escolar (${stops[0].buildingName})`);
          }

          announcements.push({
            title: '🚌 Bus escolar en ruta',
            message: `Recogiendo a ${toPickUp.length} niño(s) por ${stops.length} casa(s) para ir a ${school.name} (9:00–16:00).`,
            tone: 'info',
          });
        }
      }
    }

    // 2. AFTERNOON DROP-OFF ROUTE TRIGGER (16:00 – 17:30): drive kids safely back to each house!
    if (
      st.timeOfDay >= 16.0 &&
      st.timeOfDay < 17.6 &&
      bus.lastAfternoonDay !== st.day &&
      bus.phase === 'parked'
    ) {
      const leavingSchool = schoolKids.filter(
        (k) => k.currentBuildingId === school.id || k.activity === 'at_school',
      );
      if (leavingSchool.length > 0) {
        const stops = this.buildSchoolBusStops(leavingSchool, schoolCurb.x, schoolCurb.z);
        if (stops.length > 0) {
          bus.lastAfternoonDay = st.day;
          bus.stops = stops;
          bus.passengerIds = leavingSchool.map((k) => k.id);
          for (const kid of leavingSchool) {
            this.walkQueues.delete(kid.id);
            kid.currentBuildingId = null;
            kid.ridingSchoolBus = true;
            kid.mountY = undefined;
            kid.x = schoolCurb.x;
            kid.z = schoolCurb.z;
            kid.activity = 'riding_bus';
            kid.activityLabel = 'Volviendo a casa en el bus escolar';
            kid.thought = '¡Qué bien lo hemos pasado hoy en la escuela!';
          }
          bus.x = schoolCurb.x;
          bus.z = schoolCurb.z;
          bus.phase = 'dropoff_drive';
          bus.flashingLights = false;
          bus.currentStopBuildingId = stops[0].buildingId;
          bus.currentStopName = stops[0].buildingName;
          bus.waypoints = buildRoadWaypoints(bus.x, bus.z, stops[0].x, stops[0].z, st.buildings, st.unlockedSectors);
          bus.segmentProgress = 0;

          announcements.push({
            title: '🚌 Salida del colegio (16:00)',
            message: `El autobús escolar lleva a ${leavingSchool.length} estudiante(s) de vuelta a sus casas.`,
            tone: 'info',
          });
        }
      }
    }

    // 3. ADVANCE SCHOOL BUS ALONG ITS ACTIVE PHASE
    const busSpeedMps = 11.5;

    const advanceAlongRoad = (): boolean => {
      if (bus.waypoints.length < 2) return true;
      const len = Math.max(0.5, polylineLength(bus.waypoints));
      bus.segmentProgress = clamp(bus.segmentProgress + (busSpeedMps * dt) / len, 0, 1);
      const pt = sampleRoadPolyline(bus.waypoints, bus.segmentProgress);
      bus.x = pt.x;
      bus.z = pt.z;
      bus.yaw = pt.yaw;
      return bus.segmentProgress >= 1;
    };

    if (bus.phase === 'pickup_drive') {
      if (advanceAlongRoad()) {
        const stop = bus.stops[0];
        bus.phase = 'pickup_wait';
        bus.flashingLights = true;
        bus.waitTimer = 4.5;
        if (stop) {
          popups.push({
            id: uid('pop'),
            x: bus.x,
            y: 3.1,
            z: bus.z,
            text: `🚌 Parada: ${stop.buildingName}`,
            color: '#facc15',
            createdAt: Date.now(),
          });
          for (const sid of stop.studentIds) {
            const kid = st.sims.find((s) => s.id === sid);
            if (kid && !kid.ridingSchoolBus) {
              sendStudentToCurb(kid, bus.x, bus.z, 'Subiendo al bus escolar');
            }
          }
        }
      }
    } else if (bus.phase === 'pickup_wait') {
      bus.flashingLights = true;
      bus.waitTimer -= dt;
      const stop = bus.stops[0];
      let remainingAtStop = 0;
      if (stop) {
        for (const sid of stop.studentIds) {
          const kid = st.sims.find((s) => s.id === sid);
          if (!kid || !isSchoolAge(kid) || kid.ridingSchoolBus) continue;
          const dist = Math.hypot(kid.x - bus.x, kid.z - bus.z);
          if (dist <= 3.6 || bus.waitTimer <= 0) {
            // Board the yellow School Bus!
            this.walkQueues.delete(kid.id);
            kid.currentBuildingId = null;
            kid.ridingSchoolBus = true;
            kid.mountY = undefined;
            kid.x = bus.x;
            kid.z = bus.z;
            kid.activity = 'riding_bus';
            kid.activityLabel = `En el bus escolar hacia ${school.name}`;
            kid.thought = '¡Camino a clase en el autobús escolar amarillo!';
            if (!bus.passengerIds.includes(kid.id)) bus.passengerIds.push(kid.id);
            popups.push({
              id: uid('pop'),
              x: bus.x,
              y: 3.2,
              z: bus.z,
              text: `🚌 ${kid.name.split(' ')[0]} subió al bus`,
              color: '#facc15',
              createdAt: Date.now(),
            });
          } else {
            remainingAtStop += 1;
          }
        }
      }

      if (remainingAtStop === 0 || bus.waitTimer <= 0) {
        bus.stops.shift();
        bus.flashingLights = false;
        if (bus.stops.length > 0) {
          const nextStop = bus.stops[0];
          bus.phase = 'pickup_drive';
          bus.currentStopBuildingId = nextStop.buildingId;
          bus.currentStopName = nextStop.buildingName;
          bus.waypoints = buildRoadWaypoints(bus.x, bus.z, nextStop.x, nextStop.z, st.buildings, st.unlockedSectors);
          bus.segmentProgress = 0;
          for (const sid of nextStop.studentIds) {
            const kid = st.sims.find((s) => s.id === sid);
            if (kid && !kid.ridingSchoolBus) {
              sendStudentToCurb(kid, nextStop.x, nextStop.z, `Esperando bus en ${nextStop.buildingName}`);
            }
          }
        } else {
          bus.phase = 'to_school';
          bus.currentStopBuildingId = school.id;
          bus.currentStopName = school.name;
          bus.waypoints = buildRoadWaypoints(bus.x, bus.z, schoolCurb.x, schoolCurb.z, st.buildings, st.unlockedSectors);
          bus.segmentProgress = 0;
        }
      }
    } else if (bus.phase === 'to_school') {
      if (advanceAlongRoad()) {
        for (const pid of bus.passengerIds) {
          const kid = st.sims.find((s) => s.id === pid);
          if (kid && isSchoolAge(kid)) {
            this.seatStudentInSchool(kid, school);
          }
        }
        if (bus.passengerIds.length > 0) {
          popups.push({
            id: uid('pop'),
            x: schoolCurb.x,
            y: 3.6,
            z: schoolCurb.z,
            text: `🏫 ¡${bus.passengerIds.length} alumnos en clase!`,
            color: '#facc15',
            createdAt: Date.now(),
          });
        }
        bus.passengerIds = [];
        bus.phase = 'parked';
        bus.flashingLights = false;
        bus.currentStopBuildingId = null;
        bus.currentStopName = null;
        bus.waypoints = [];
        bus.x = schoolCurb.x;
        bus.z = schoolCurb.z;
        bus.yaw = -Math.PI / 2;
      }
    } else if (bus.phase === 'dropoff_drive') {
      if (advanceAlongRoad()) {
        const stop = bus.stops[0];
        bus.phase = 'dropoff_wait';
        bus.flashingLights = true;
        bus.waitTimer = 2.6;
        if (stop) {
          const home = st.buildings.find((b) => b.id === stop.buildingId);
          for (const sid of stop.studentIds) {
            const kid = st.sims.find((s) => s.id === sid);
            if (!kid) continue;
            kid.ridingSchoolBus = false;
            bus.passengerIds = bus.passengerIds.filter((id) => id !== sid);
            kid.x = bus.x + (Math.random() - 0.5) * 1.2;
            kid.z = bus.z + (Math.random() - 0.5) * 1.2;
            kid.currentBuildingId = null;
            if (home) {
              const hDef = BUILDING_CATALOG[home.typeId];
              const ent = getBuildingEntranceWorld(home.gx, home.gz, hDef.widthCells, hDef.depthCells, home.rotation);
              const wps = buildOutdoorObstacleWaypoints(st.buildings, kid.x, kid.z, ent.x, ent.z, home.id, st.unlockedSectors);
              this.walkQueues.set(kid.id, {
                waypoints: wps,
                targetBuildingId: home.id,
                onArrive: { buildingId: home.id, activity: 'idle', label: `De vuelta en ${home.name}`, duration: 0 },
              });
              kid.activity = 'walking';
              kid.activityLabel = `Bajando del bus en ${home.name}`;
            } else {
              kid.activity = 'idle';
              kid.activityLabel = 'Libre tras la escuela';
            }
            popups.push({
              id: uid('pop'),
              x: bus.x,
              y: 3.1,
              z: bus.z,
              text: `🏠 ${kid.name.split(' ')[0]} llegó a casa`,
              color: '#34d399',
              createdAt: Date.now(),
            });
          }
        }
      }
    } else if (bus.phase === 'dropoff_wait') {
      bus.flashingLights = true;
      bus.waitTimer -= dt;
      if (bus.waitTimer <= 0) {
        bus.stops.shift();
        bus.flashingLights = false;
        if (bus.stops.length > 0) {
          const nextStop = bus.stops[0];
          bus.phase = 'dropoff_drive';
          bus.currentStopBuildingId = nextStop.buildingId;
          bus.currentStopName = nextStop.buildingName;
          bus.waypoints = buildRoadWaypoints(bus.x, bus.z, nextStop.x, nextStop.z, st.buildings, st.unlockedSectors);
          bus.segmentProgress = 0;
        } else {
          // Ensure any leftover passenger disembarks cleanly
          for (const pid of bus.passengerIds) {
            const kid = st.sims.find((s) => s.id === pid);
            if (kid) {
              kid.ridingSchoolBus = false;
              kid.activity = 'idle';
              kid.activityLabel = 'Libre tras la escuela';
            }
          }
          bus.passengerIds = [];
          bus.phase = 'returning';
          bus.currentStopBuildingId = school.id;
          bus.currentStopName = school.name;
          bus.waypoints = buildRoadWaypoints(bus.x, bus.z, schoolCurb.x, schoolCurb.z, st.buildings, st.unlockedSectors);
          bus.segmentProgress = 0;
        }
      }
    } else if (bus.phase === 'returning') {
      if (advanceAlongRoad()) {
        bus.phase = 'parked';
        bus.flashingLights = false;
        bus.currentStopBuildingId = null;
        bus.currentStopName = null;
        bus.waypoints = [];
        bus.x = schoolCurb.x;
        bus.z = schoolCurb.z;
        bus.yaw = -Math.PI / 2;
      }
    }

    // Keep all boarded passengers synced exactly to the yellow School Bus world position
    for (const pid of bus.passengerIds) {
      const kid = st.sims.find((s) => s.id === pid);
      if (kid) {
        kid.x = bus.x;
        kid.z = bus.z;
        kid.targetX = bus.x;
        kid.targetZ = bus.z;
        kid.facing = bus.yaw;
        kid.ridingSchoolBus = true;
      }
    }

    // 4. MANDATORY CLASS ATTENDANCE (09:00–16:00): any school-age kid who missed the bus walks straight to School!
    if (st.timeOfDay >= 9.0 && st.timeOfDay < 15.6) {
      const scheduledInBus = new Set<string>([
        ...bus.passengerIds,
        ...bus.stops.flatMap((stop) => stop.studentIds),
      ]);
      for (const kid of schoolKids) {
        if (kid.activity === 'at_school' || kid.ridingSchoolBus || scheduledInBus.has(kid.id)) continue;
        const wq = this.walkQueues.get(kid.id);
        if (wq?.targetBuildingId === school.id || wq?.onArrive?.activity === 'at_school') continue;
        this.dismountSimIfMounted(kid);
        if (kid.currentBuildingId) {
          const curB = st.buildings.find((x) => x.id === kid.currentBuildingId);
          if (curB) {
            const cd = BUILDING_CATALOG[curB.typeId];
            const exitPt = getBuildingEntranceWorld(curB.gx, curB.gz, cd.widthCells, cd.depthCells, curB.rotation);
            kid.x = exitPt.x;
            kid.z = exitPt.z;
          }
          kid.currentBuildingId = null;
        }
        const sDef = BUILDING_CATALOG[school.typeId];
        const sEnt = getBuildingEntranceWorld(school.gx, school.gz, sDef.widthCells, sDef.depthCells, school.rotation);
        const wps = buildOutdoorObstacleWaypoints(st.buildings, kid.x, kid.z, sEnt.x, sEnt.z, school.id, st.unlockedSectors);
        this.walkQueues.set(kid.id, {
          waypoints: wps,
          targetBuildingId: school.id,
          onArrive: {
            buildingId: school.id,
            activity: 'at_school',
            label: `En clase en ${school.name} (9:00–16:00)`,
            duration: Math.max(0.6, 16.0 - st.timeOfDay),
          },
        });
        kid.activity = 'walking';
        kid.activityLabel = `Yendo a clase (${school.name})`;
      }
    }
  }

  /** Handles respectful death (old age OR critical needs), wallet inheritance, memorial record, bus cleanup, and heir continuity */
  private handleSimDeath(
    sim: Sim,
    cause: DeathCause,
    popups: FloatingPopup[],
    announcements: TickResult['announcements'],
  ) {
    const st = this.state;
    const idx = st.sims.findIndex((s) => s.id === sim.id);
    if (idx === -1) return;

    this.walkQueues.delete(sim.id);
    st.sims.splice(idx, 1);

    // Clean out from school bus if needed
    if (st.schoolBus) {
      st.schoolBus.passengerIds = st.schoolBus.passengerIds.filter((id) => id !== sim.id);
      for (const stop of st.schoolBus.stops) {
        stop.studentIds = stop.studentIds.filter((id) => id !== sim.id);
      }
    }

    // Record in town memorial log with exact cause of death
    if (!Array.isArray(st.memorials)) st.memorials = [];
    st.memorials.unshift({
      id: uid('mem'),
      name: sim.name,
      ageAtDeath: sim.age,
      diedOnDay: st.day,
      roleTitle: sim.roleTitle,
      cause,
      ownerPlayerId: sim.ownerPlayerId,
    });
    if (st.memorials.length > 40) st.memorials.length = 40;

    // Clear spouse reference on surviving partner
    const spouse = sim.spouseId ? st.sims.find((s) => s.id === sim.spouseId) : undefined;
    if (spouse && spouse.spouseId === sim.id) {
      spouse.spouseId = null;
    }

    // Collect living family beneficiaries (children & spouse) for personal wallet inheritance
    const livingChildren = st.sims
      .filter((s) => sim.childrenIds?.includes(s.id) || s.parentIds?.includes(sim.id))
      .sort((a, b) => b.age - a.age);
    const heirs = [...livingChildren];
    if (spouse) heirs.push(spouse);

    // Transfer private house ownership to heir if deceased owned a home (or return to Alcaldía for rent!)
    const propertyHeir = livingChildren[0] ?? spouse ?? null;
    for (const b of st.buildings) {
      if (b.ownerSimId === sim.id) {
        if (propertyHeir) {
          b.ownerSimId = propertyHeir.id;
          b.ownerName = propertyHeir.name;
        } else {
          b.ownerSimId = null;
          b.ownerName = null;
        }
      }
    }

    const stockVal = Math.round((sim.stockShares ?? 0) * (st.economy?.bilboIndexPrice ?? 100));
    const savings = Math.max(0, Math.round(sim.wallet + (sim.bankSavings ?? 0) + stockVal));
    if (savings > 0) {
      if (heirs.length > 0) {
        const share = Math.floor(savings / heirs.length);
        for (const h of heirs) {
          h.wallet = Math.round((h.wallet + share) * 100) / 100;
        }
      } else {
        st.treasury += savings;
      }
    }

    const causeDesc =
      cause === 'inanicion'
        ? 'por hambre extrema (inanición)'
        : cause === 'agotamiento'
          ? 'por agotamiento extremo'
          : cause === 'colapso_vital'
            ? 'por abandono grave de sus necesidades'
            : cause === 'rayo'
              ? 'fulminado/a por un rayo en plena tormenta'
              : cause === 'meteorito'
                ? 'al caerle un meteorito del cielo'
                : cause === 'electrocucion'
                  ? 'por una descarga eléctrica doméstica'
                  : cause === 'incendio'
                    ? 'en un incendio doméstico en la cocina'
                    : cause === 'accidente'
                      ? 'en un accidente laboral por agotamiento'
                      : 'de vejez';
    this.pushChronicle(
      cause === 'vejez' ? '🕊️' : '⚡',
      `Fallecimiento de ${sim.name}`,
      `${sim.name} (${sim.age} años) falleció ${causeDesc}.`,
      cause === 'vejez' ? 'life' : 'hazard',
    );
    const icon =
      cause === 'vejez'
        ? '🕊️'
        : cause === 'rayo' || cause === 'electrocucion'
          ? '⚡'
          : cause === 'meteorito'
            ? '☄️'
            : cause === 'incendio'
              ? '🔥'
              : cause === 'accidente'
                ? '🏗️'
                : '💔';

    popups.push({
      id: uid('pop'),
      x: sim.x,
      y: 3.1,
      z: sim.z,
      text: `${icon} ${sim.name} (${sim.age}a)`,
      color: cause === 'vejez' ? '#cbd5e1' : '#fb7185',
      createdAt: Date.now(),
    });

    // If this was a human player's Baski, transfer legacy to an eligible living descendant/spouse if one exists!
    if (sim.ownerPlayerId) {
      const eligibleHeir =
        livingChildren.find((c) => !c.ownerPlayerId) ??
        (spouse && !spouse.ownerPlayerId ? spouse : undefined);
      if (eligibleHeir) {
        eligibleHeir.ownerPlayerId = sim.ownerPlayerId;
        eligibleHeir.ownerPlayerName = sim.ownerPlayerName;
        eligibleHeir.ownerColor = sim.ownerColor;
        eligibleHeir.isPlayable = true;
        eligibleHeir.autonomous = false;
        announcements.push({
          title: `${icon} Descansa en paz ${sim.name}`,
          message: `Falleció ${causeDesc} a los ${sim.age} años. Continúas su legado con ${eligibleHeir.name} (${eligibleHeir.age}a).`,
          tone: cause === 'vejez' ? 'info' : 'warning',
        });
      } else {
        announcements.push({
          title: `${icon} Ha fallecido ${sim.name}`,
          message: `Falleció ${causeDesc} a los ${sim.age} años. Crea un nuevo Baski en el Creador 3D para continuar.`,
          tone: 'warning',
        });
      }
    } else {
      announcements.push({
        title: `${icon} Despedida en ${st.townName}`,
        message: `${sim.name} falleció ${causeDesc} a los ${sim.age} años.`,
        tone: cause === 'vejez' ? 'info' : 'warning',
      });
    }

    this.worldRevision += 1;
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
    const childHair = Math.random() < 0.5 ? parentA.originalHairColor ?? parentA.appearance.hairColor : parentB.originalHairColor ?? parentB.appearance.hairColor;
    const baby: Sim = {
      id: uid('child'),
      name: fullName,
      roleTitle: 'Niño/a Baski',
      age: 1,
      lifeStage: 'child',
      ageProgress: 0,
      maxLifespan: rollNaturalLifespan(1),
      originalHairColor: childHair,
      isPlayable: false,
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
      // Newborn Baskis always start with ALL skills strictly at level 0!
      skills: createZeroSkills(),
      appearance: {
        skinColor: Math.random() < 0.5 ? parentA.appearance.skinColor : parentB.appearance.skinColor,
        hairColor: childHair,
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

  /** Dispatches a 3D Fire Truck or Police Patrol along paved roads to a target coordinate */
  private dispatchEmergencyVehicle(
    kind: 'fire_truck' | 'police_car',
    station: Building,
    targetX: number,
    targetZ: number,
    missionLabel: string,
  ) {
    const st = this.state;
    if (!Array.isArray(st.emergencyVehicles)) st.emergencyVehicles = [];
    const def = BUILDING_CATALOG[station.typeId];
    const startPt = getBuildingEntranceWorld(station.gx, station.gz, def.widthCells, def.depthCells, station.rotation);
    const roadTarget = { x: targetX, z: targetZ };
    const wps = buildRoadWaypoints(startPt.x, startPt.z, roadTarget.x, roadTarget.z, st.buildings, st.unlockedSectors);
    // Keep at most 1 active vehicle per kind so roads stay clean
    st.emergencyVehicles = st.emergencyVehicles.filter((v) => v.kind !== kind);
    const veh: EmergencyVehicleState = {
      id: uid(kind === 'fire_truck' ? 'fire' : 'pol'),
      kind,
      stationBuildingId: station.id,
      x: startPt.x,
      z: startPt.z,
      yaw: (station.rotation * Math.PI) / 2,
      flashing: true,
      sprayingWater: false,
      targetX: roadTarget.x,
      targetZ: roadTarget.z,
      waypoints: wps.length >= 2 ? wps : [startPt, roadTarget],
      segmentProgress: 0,
      activeTimer: kind === 'fire_truck' ? 5.0 : 12.0,
      missionLabel: missionLabel || def.name,
    };
    st.emergencyVehicles.push(veh);
  }

  /** Updates living Pets, active House Parties, Emergency Services (Fire/Police) & seasonal Illnesses */
  private tickPetsPartiesAndServices(
    dt: number,
    gameHours: number,
    popups: FloatingPopup[],
    announcements: TickResult['announcements'],
  ) {
    const st = this.state;

    // 1. Living Pets (trot around owner/home, boost nearby owner's fun & comfort)
    if (Array.isArray(st.pets)) {
      for (const pet of st.pets) {
        pet.hunger = clamp(pet.hunger - gameHours * 1.6, 10, 100);
        pet.happiness = clamp(pet.happiness - gameHours * 1.1, 15, 100);
        pet.energy = clamp(pet.energy + gameHours * 1.4, 20, 100);

        const owner = st.sims.find((s) => s.id === pet.ownerSimId);
        const dx = pet.targetX - pet.x;
        const dz = pet.targetZ - pet.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.22) {
          const step = Math.min(dist, 2.4 * dt);
          pet.x += (dx / dist) * step;
          pet.z += (dz / dist) * step;
          pet.facing = Math.atan2(dx, dz);
        } else if (Math.random() < dt * 0.25) {
          // Pick a nearby playful wander target near owner (when outdoors) or home yard
          if (owner && owner.currentBuildingId === null) {
            pet.targetX = owner.x + (Math.random() - 0.5) * 3.2;
            pet.targetZ = owner.z + (Math.random() - 0.5) * 3.2;
            pet.moodLabel = `Siguiendo a ${owner.name.split(' ')[0]}`;
          } else {
            const home = st.buildings.find((b) => b.id === pet.homeBuildingId);
            if (home) {
              const hd = BUILDING_CATALOG[home.typeId];
              const ent = getBuildingEntranceWorld(home.gx, home.gz, hd.widthCells, hd.depthCells, home.rotation);
              pet.targetX = ent.x + (Math.random() - 0.5) * 4.2;
              pet.targetZ = ent.z + (Math.random() - 0.5) * 2.4;
              pet.moodLabel = pet.happiness > 70 ? 'Juguetón' : 'Quiere mimos';
            }
          }
        }
        if (owner && Math.hypot(owner.x - pet.x, owner.z - pet.z) < 6) {
          owner.needs.fun = clamp(owner.needs.fun + gameHours * 2.2, 0, 100);
          owner.needs.comfort = clamp(owner.needs.comfort + gameHours * 1.5, 0, 100);
        }
      }
    }

    // 2. Active House Parties (keep guests celebrating & expire cleanly after ~3.5h)
    if (Array.isArray(st.activeParties) && st.activeParties.length > 0) {
      st.activeParties = st.activeParties.filter((p) => {
        const elapsedDays = st.day - p.startedDay;
        if (elapsedDays > 1 || (elapsedDays === 0 && st.timeOfDay > p.endsAtHour && p.endsAtHour > 3.5)) {
          return false;
        }
        return true;
      });
    }

    // 3. Aste Nagusia summer festival passive happiness boost!
    if (isAsteNagusiaActive(st.day, st.timeOfDay, st.seasonOverride)) {
      for (const s of st.sims) {
        s.needs.fun = clamp(s.needs.fun + gameHours * 5.0, 0, 100);
      }
    }

    // 4. Police Safety Index + Autonomous Police Patrol & Fire Truck Movement
    const policeStation = st.buildings.find((b) => b.typeId === 'police_station' && b.isOpen);
    st.townSafetyScore = policeStation ? 96 : 64;
    if (!Array.isArray(st.emergencyVehicles)) st.emergencyVehicles = [];

    if (policeStation && !st.emergencyVehicles.some((v) => v.kind === 'police_car') && Math.random() < dt * 0.04) {
      const patrolStops = [
        { x: -24, z: -4 },
        { x: 0, z: -4 },
        { x: 28, z: -4 },
        { x: 0, z: 20 },
      ];
      const stop = patrolStops[Math.floor(Math.random() * patrolStops.length)];
      this.dispatchEmergencyVehicle('police_car', policeStation, stop.x, stop.z, 'Patrullando avenidas de Bilbao');
    }

    for (let i = st.emergencyVehicles.length - 1; i >= 0; i--) {
      const v = st.emergencyVehicles[i];
      const speed = v.kind === 'fire_truck' ? 11.5 : 8.2;
      if (v.waypoints.length >= 2) {
        const nextPt = v.waypoints[1];
        const dx = nextPt.x - v.x;
        const dz = nextPt.z - v.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= speed * dt + 0.2) {
          v.x = nextPt.x;
          v.z = nextPt.z;
          v.waypoints.shift();
        } else {
          v.x += (dx / dist) * speed * dt;
          v.z += (dz / dist) * speed * dt;
          v.yaw = Math.atan2(dx, dz);
        }
      } else {
        // Reached destination! Fire truck sprays pressurized water to extinguish blaze!
        if (v.kind === 'fire_truck') {
          v.sprayingWater = true;
          v.activeTimer -= dt;
          if (v.activeTimer <= 0) {
            st.hazardEffects = (st.hazardEffects ?? []).filter((h) => h.kind !== 'fire');
            popups.push({
              id: uid('pop'),
              x: v.x,
              y: 3.2,
              z: v.z,
              text: '🚒 ¡Incendio extinguido!',
              color: '#38bdf8',
              createdAt: Date.now(),
            });
            st.emergencyVehicles.splice(i, 1);
          }
        } else {
          v.activeTimer -= dt;
          if (v.activeTimer <= 0) {
            st.emergencyVehicles.splice(i, 1);
          }
        }
      }
    }

    // 5. Occasional seasonal cold/flu (higher chance in rainy winter) — curable at Hospital Basurto!
    const season = getSeasonForDay(st.day, st.seasonOverride);
    const illRate = season === 'winter' && st.weather === 'rain' ? 0.0022 : 0.0005;
    if (Math.random() < gameHours * illRate && st.sims.length > 0) {
      const cand = st.sims[Math.floor(Math.random() * st.sims.length)];
      if (!cand.illness && cand.age >= 10) {
        const names = ['Resfriado de La Ría', 'Gripe Bilbaína', 'Fatiga Estacional'];
        cand.illness = { name: names[Math.floor(Math.random() * names.length)], severity: 45 };
        cand.thought = `¡Achuús! He pillado ${cand.illness.name}, debería pasarme por el Hospital Basurto.`;
        if (cand.isPlayable) {
          announcements.push({
            title: `🤒 ${cand.name.split(' ')[0]} se encuentra enfermo`,
            message: `Tiene "${cand.illness.name}". Llévalo al Hospital Basurto desde su panel para curarlo al instante.`,
            tone: 'warning',
          });
        }
      }
    }
    // Mild energy drain while sick + autonomous NPC Baskis heal themselves at Hospital
    const hospital = st.buildings.find((b) => b.typeId === 'hospital' && b.isOpen);
    for (const s of st.sims) {
      if (!s.illness) continue;
      s.needs.energy = clamp(s.needs.energy - gameHours * 3.5, 5, 100);
      if (s.autonomous && !s.isPlayable && hospital && Math.random() < gameHours * 0.35) {
        s.illness = null;
        s.needs.energy = clamp(s.needs.energy + 35, 0, 100);
      }
    }
  }

  /**
   * Autonomous AI Home Furnishing: since every home starts empty & unfurnished, AI Baskis save up
   * from their jobs and progressively furnish their own houses (and even build a connected interior
   * bedroom wall + door!). Never modifies a human player's home.
   */
  private tickAiHomeFurnishing(dt: number, popups: FloatingPopup[]) {
    this.aiFurnishCooldown -= dt;
    if (this.aiFurnishCooldown > 0) return;
    this.aiFurnishCooldown = 5.5;

    const st = this.state;
    const priorityWishlist: FurnitureType[] = [
      'bed',
      'kitchen',
      'shower',
      'dining_table',
      'sofa',
      'floor_lamp',
      'bookshelf',
      'tv_desk',
      'plant',
      'coffee_bar',
      'easel',
      'guitar',
      'workbench',
      'treadmill',
      'ceiling_lamp',
      'fireplace',
      'gaming_pc',
    ];

    for (const home of st.buildings) {
      if (BUILDING_CATALOG[home.typeId].category !== 'residential') continue;
      const residents = st.sims.filter((s) => s.homeBuildingId === home.id);
      if (residents.length === 0) continue;
      // Never auto-decorate a house inhabited by a human player — let players design their own home!
      if (residents.some((r) => Boolean(r.ownerPlayerId))) continue;

      const maxItems = 8 + (home.expansionLevel ?? 0) * 3;
      const adultBuyers = residents
        .filter((r) => r.autonomous && r.age >= 18)
        .sort((a, b) => b.wallet - a.wallet);
      if (adultBuyers.length === 0) continue;
      const buyer = adultBuyers[0];

      // 1) Buy next missing essential / lifestyle furniture item out of the AI Baski's personal wallet
      if (home.furniture.length < maxItems) {
        const isMarried = residents.some((r) => Boolean(r.spouseId));
        const wishlist: FurnitureType[] = isMarried ? [...priorityWishlist.slice(0, 4), 'crib', ...priorityWishlist.slice(4)] : priorityWishlist;
        const missing = wishlist.find((t) => !home.furniture.some((f) => f.type === t));
        if (missing) {
          const cat = FURNITURE_CATALOG[missing];
          if (buyer.wallet >= cat.cost + 90) {
            const spot = findFreeFurnitureSpot(home, missing, 0, 0);
            if (spot) {
              buyer.wallet = Math.round((buyer.wallet - cat.cost) * 100) / 100;
              home.furniture.push({
                id: uid('f'),
                type: missing,
                localX: spot.localX,
                localZ: spot.localZ,
                rotation: spot.rotation,
                floor: 0,
              });
              this.worldRevision += 1;
              const def = BUILDING_CATALOG[home.typeId];
              const c = getBuildingWorldCenter(home.gx, home.gz, def.widthCells, def.depthCells, home.rotation);
              popups.push({
                id: uid('pop'),
                x: c.x,
                y: 3.5,
                z: c.z,
                text: `🛋️ ${buyer.name.split(' ')[0]} compró ${cat.name.split(' ')[0]}`,
                color: '#fbbf24',
                createdAt: Date.now(),
              });
              return; // 1 AI purchase per tick cycle for crisp pacing & performance
            }
          }
        }
      }

      // 2) Once the AI home has >= 4 furniture pieces and no interior partitions yet, build a connected bedroom wall + door!
      if (home.furniture.length >= 4 && (home.archElements?.length ?? 0) === 0 && buyer.wallet >= 260) {
        const { innerD } = getHouseInteriorSize(home);
        const backSnap = snapArchElementPlacement(home, 'wall', -1.5, -(innerD / 2 - 1.2), Math.PI / 2, 0);
        if (canPlaceArchElementAt(home, 'wall', backSnap.localX, backSnap.localZ, Math.PI / 2, 0).ok) {
          if (!Array.isArray(home.archElements)) home.archElements = [];
          buyer.wallet = Math.round((buyer.wallet - ARCH_CATALOG.wall.cost) * 100) / 100;
          home.archElements.push({
            id: uid('arch'),
            kind: 'wall',
            localX: backSnap.localX,
            localZ: backSnap.localZ,
            rotation: Math.PI / 2,
            floor: 0,
          });
          // Chain a passable door directly onto the new wall's open end!
          const doorSnap = snapArchElementPlacement(home, 'door', backSnap.localX, backSnap.localZ + 2.0, Math.PI / 2, 0);
          if (
            buyer.wallet >= ARCH_CATALOG.door.cost + 80 &&
            canPlaceArchElementAt(home, 'door', doorSnap.localX, doorSnap.localZ, Math.PI / 2, 0).ok
          ) {
            buyer.wallet = Math.round((buyer.wallet - ARCH_CATALOG.door.cost) * 100) / 100;
            home.archElements.push({
              id: uid('arch'),
              kind: 'door',
              localX: doorSnap.localX,
              localZ: doorSnap.localZ,
              rotation: Math.PI / 2,
              floor: 0,
            });
          }
          this.worldRevision += 1;
          return;
        }
      }
    }
  }
}
