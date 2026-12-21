import {
  BuildingDefinition,
  BuildingTypeId,
  FurnitureCatalogItem,
  FurnitureItem,
  FurnitureType,
  GoodType,
} from '../types/game';

export const CELL_SIZE = 4; // 4 meters per grid tile
export const GRID_MIN_X = -13;
export const GRID_MAX_X = 13;
export const GRID_MIN_Z = -12;
export const GRID_MAX_Z = 12;

export const GOOD_META: Record<
  GoodType,
  { label: string; unit: string; baseValue: number; color: string }
> = {
  food: { label: 'Alimentos y Panadería', unit: 'ud', baseValue: 18, color: '#f59e0b' },
  goods: { label: 'Bienes de Hogar', unit: 'ud', baseValue: 34, color: '#38bdf8' },
  tech: { label: 'Electrónica y Acero', unit: 'ud', baseValue: 68, color: '#a855f7' },
  energy: { label: 'Energía Limpia', unit: 'kW', baseValue: 10, color: '#22c55e' },
};

export const BUILDING_CATALOG: Record<BuildingTypeId, BuildingDefinition> = {
  basque_townhouse: {
    typeId: 'basque_townhouse',
    name: 'Casa Vasca Urbana',
    shortDesc: 'Vivienda de piedra caliza con jardín privado para ampliar sin invadir la acera (2 Baskis).',
    category: 'residential',
    cost: 1200,
    upkeepPerDay: 25,
    widthCells: 3,
    depthCells: 3,
    residentCapacity: 2,
    workerSlots: 0,
    powerDelta: -6,
    maxStock: 0,
    accentColor: '#d97757',
    hasInterior: true,
  },
  apartment_block: {
    typeId: 'apartment_block',
    name: 'Edificio Residencial',
    shortDesc: 'Bloque europeo con balcones y jardín perimetral amplio para ampliaciones (4 Baskis).',
    category: 'residential',
    cost: 2600,
    upkeepPerDay: 55,
    widthCells: 4,
    depthCells: 3,
    residentCapacity: 4,
    workerSlots: 0,
    powerDelta: -14,
    maxStock: 0,
    accentColor: '#c26d4f',
    hasInterior: true,
  },
  modern_villa: {
    typeId: 'modern_villa',
    name: 'Villa Contemporánea',
    shortDesc: 'Residencia de lujo con ventanales y amplio jardín propio ampliable (2 Baskis).',
    category: 'residential',
    cost: 3400,
    upkeepPerDay: 70,
    widthCells: 3,
    depthCells: 3,
    residentCapacity: 2,
    workerSlots: 0,
    powerDelta: -10,
    maxStock: 0,
    accentColor: '#64748b',
    hasInterior: true,
  },
  bakery_cafe: {
    typeId: 'bakery_cafe',
    name: 'Panadería y Cafetería',
    shortDesc: 'Vende pan artesanal y café con interior visible. Sube hambre y ánimo.',
    category: 'shop',
    cost: 1500,
    upkeepPerDay: 45,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 2,
    powerDelta: -8,
    consumes: ['food'],
    sells: ['food'],
    basePrice: 24,
    maxStock: 40,
    accentColor: '#d97706',
    hasInterior: true,
    visitorNeedBoost: { hunger: 45, comfort: 18, social: 14 },
  },
  supermarket: {
    typeId: 'supermarket',
    name: 'Supermercado de Barrio',
    shortDesc: 'Gran surtido de alimentos y productos de hogar con pasillos visibles en 3D.',
    category: 'shop',
    cost: 2400,
    upkeepPerDay: 75,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 3,
    powerDelta: -14,
    consumes: ['food', 'goods'],
    sells: ['food', 'goods'],
    basePrice: 32,
    maxStock: 75,
    accentColor: '#16a34a',
    hasInterior: true,
    visitorNeedBoost: { hunger: 35, comfort: 22 },
  },
  pintxos_bar: {
    typeId: 'pintxos_bar',
    name: 'Bar de Pintxos y Ocio',
    shortDesc: 'Punto de encuentro bilbaíno con barra interior visible: ideal para citas y amistades.',
    category: 'shop',
    cost: 1900,
    upkeepPerDay: 60,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 2,
    powerDelta: -10,
    consumes: ['food'],
    sells: ['food'],
    basePrice: 28,
    maxStock: 45,
    accentColor: '#dc2626',
    hasInterior: true,
    visitorNeedBoost: { hunger: 36, fun: 42, social: 38 },
  },
  tech_home_shop: {
    typeId: 'tech_home_shop',
    name: 'Tienda de Hogar y Tech',
    shortDesc: 'Comercio moderno de muebles y electrónica con exposición interior visible.',
    category: 'shop',
    cost: 2900,
    upkeepPerDay: 85,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 3,
    powerDelta: -12,
    consumes: ['goods', 'tech'],
    sells: ['goods', 'tech'],
    basePrice: 66,
    maxStock: 60,
    accentColor: '#0284c7',
    hasInterior: true,
    visitorNeedBoost: { fun: 32, comfort: 30 },
  },
  agro_mill: {
    typeId: 'agro_mill',
    name: 'Molino y Granja Nervión',
    shortDesc: 'Produce alimentos frescos con nave interior visible donde trabajan los Baskis.',
    category: 'industry',
    cost: 2100,
    upkeepPerDay: 70,
    widthCells: 3,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 3,
    powerDelta: -12,
    produces: 'food',
    productionRatePerHour: 5.5,
    maxStock: 80,
    accentColor: '#eab308',
    hasInterior: true,
  },
  craft_workshop: {
    typeId: 'craft_workshop',
    name: 'Taller Textil y Muebles',
    shortDesc: 'Industria ligera con bancos de carpintería visibles en 3D para tus Baskis.',
    category: 'industry',
    cost: 2800,
    upkeepPerDay: 90,
    widthCells: 3,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 4,
    powerDelta: -18,
    produces: 'goods',
    productionRatePerHour: 4.2,
    maxStock: 70,
    accentColor: '#0ea5e9',
    hasInterior: true,
  },
  tech_factory: {
    typeId: 'tech_factory',
    name: 'Fábrica de Acero y Tech',
    shortDesc: 'Planta avanzada con línea de montaje interior visible y exportación de alto valor.',
    category: 'industry',
    cost: 4600,
    upkeepPerDay: 140,
    widthCells: 3,
    depthCells: 3,
    residentCapacity: 0,
    workerSlots: 5,
    powerDelta: -28,
    produces: 'tech',
    productionRatePerHour: 3.4,
    maxStock: 65,
    accentColor: '#7c3aed',
    hasInterior: true,
  },
  solar_plant: {
    typeId: 'solar_plant',
    name: 'Planta Solar Artxanda',
    shortDesc: 'Genera +165 kW de energía limpia y silenciosa para viviendas, comercios e industria.',
    category: 'industry',
    cost: 2200,
    upkeepPerDay: 35,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 1,
    powerDelta: 165,
    produces: 'energy',
    maxStock: 0,
    accentColor: '#22c55e',
  },
  logistics_hub: {
    typeId: 'logistics_hub',
    name: 'Centro Logístico Ría',
    shortDesc: 'Almacén distribuidor con zona interior visible que acelera el reparto en camión.',
    category: 'industry',
    cost: 2500,
    upkeepPerDay: 65,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 2,
    powerDelta: -10,
    maxStock: 180,
    accentColor: '#f97316',
    hasInterior: true,
  },
  plaza_park: {
    typeId: 'plaza_park',
    name: 'Plaza con Fuente y Jardín',
    shortDesc: 'Espacio verde urbano que aumenta la felicidad vecinal, el ocio y las relaciones.',
    category: 'civic',
    cost: 950,
    upkeepPerDay: 20,
    widthCells: 3,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 0,
    powerDelta: -2,
    maxStock: 0,
    accentColor: '#10b981',
    visitorNeedBoost: { fun: 34, social: 32, comfort: 24 },
  },
  road_tile: {
    typeId: 'road_tile',
    name: 'Tramo de Calzada',
    shortDesc: 'Amplía las calles asfaltadas con aceras de piedra para nuevos barrios o naves.',
    category: 'infrastructure',
    cost: 120,
    upkeepPerDay: 2,
    widthCells: 1,
    depthCells: 1,
    residentCapacity: 0,
    workerSlots: 0,
    powerDelta: 0,
    maxStock: 0,
    accentColor: '#475569',
  },
};

export const FURNITURE_CATALOG: Record<FurnitureType, FurnitureCatalogItem> = {
  bed: {
    type: 'bed',
    name: 'Cama Matrimonial Nórdica',
    actionLabel: 'Dormir',
    category: 'descanso',
    description: 'Recupera Energía rápidamente durante el descanso nocturno.',
    cost: 320,
    comfortBonus: 14,
    needRestored: 'energy',
    restoreRate: 28,
    activity: 'sleeping',
    color: '#60a5fa',
    footprintW: 1.76,
    footprintD: 2.08,
  },
  crib: {
    type: 'crib',
    name: 'Cuna de Bebé Baski',
    actionLabel: 'Mimar / Descansar',
    category: 'descanso',
    description: 'Prepara el hogar para tener hijos Baskis y mejora el ánimo familiar.',
    cost: 260,
    comfortBonus: 12,
    needRestored: 'social',
    restoreRate: 20,
    activity: 'relaxing',
    color: '#f472b6',
    footprintW: 1.18,
    footprintD: 0.78,
  },
  sofa: {
    type: 'sofa',
    name: 'Sofá de Diseño',
    actionLabel: 'Relajarse',
    category: 'descanso',
    description: 'Mejora el Confort y la Diversión al descansar en el salón.',
    cost: 280,
    comfortBonus: 12,
    needRestored: 'comfort',
    restoreRate: 24,
    activity: 'relaxing',
    color: '#f59e0b',
    footprintW: 2.08,
    footprintD: 1.56,
  },
  fireplace: {
    type: 'fireplace',
    name: 'Chimenea Vasca de Piedra',
    actionLabel: 'Calentarse al fuego',
    category: 'lujo',
    description: 'Fuego animado en piedra caliza que irradia confort a toda la casa.',
    cost: 540,
    comfortBonus: 18,
    needRestored: 'comfort',
    restoreRate: 26,
    activity: 'relaxing',
    color: '#ea580c',
    footprintW: 1.92,
    footprintD: 0.9,
  },
  kitchen: {
    type: 'kitchen',
    name: 'Cocina Equipada',
    actionLabel: 'Cocinar plato casero',
    category: 'cocina_bano',
    description: 'Prepara comida casera para saciar el Hambre y subir Cocina.',
    cost: 420,
    comfortBonus: 10,
    needRestored: 'hunger',
    restoreRate: 48,
    activity: 'eating',
    color: '#e2e8f0',
    footprintW: 2.96,
    footprintD: 0.82,
  },
  coffee_bar: {
    type: 'coffee_bar',
    name: 'Cafetera Espresso Barista',
    actionLabel: 'Tomar café espresso',
    category: 'cocina_bano',
    description: 'Chute rápido de Energía y ánimo para empezar la mañana.',
    cost: 230,
    comfortBonus: 8,
    needRestored: 'energy',
    restoreRate: 36,
    activity: 'coffee',
    color: '#92400e',
    footprintW: 1.2,
    footprintD: 0.68,
  },
  dining_table: {
    type: 'dining_table',
    name: 'Mesa de Comedor de Roble',
    actionLabel: 'Comer en la mesa',
    category: 'cocina_bano',
    description: 'Ideal para cenas familiares y charlas relajadas.',
    cost: 240,
    comfortBonus: 8,
    needRestored: 'social',
    restoreRate: 22,
    activity: 'eating',
    color: '#b45309',
    footprintW: 2.02,
    footprintD: 1.0,
  },
  shower: {
    type: 'shower',
    name: 'Cabina de Ducha Spa',
    actionLabel: 'Ducharse',
    category: 'cocina_bano',
    description: 'Restaura la Higiene al máximo en pocos minutos.',
    cost: 350,
    comfortBonus: 10,
    needRestored: 'hygiene',
    restoreRate: 62,
    activity: 'showering',
    color: '#38bdf8',
    footprintW: 1.22,
    footprintD: 1.22,
  },
  jacuzzi: {
    type: 'jacuzzi',
    name: 'Bañera Jacuzzi Spa',
    actionLabel: 'Baño relajante',
    category: 'lujo',
    description: 'Hidromasaje de lujo que sube Higiene, Confort y Diversión a la vez.',
    cost: 780,
    comfortBonus: 22,
    needRestored: 'hygiene',
    restoreRate: 58,
    activity: 'showering',
    color: '#06b6d4',
    footprintW: 2.24,
    footprintD: 2.1,
  },
  tv_desk: {
    type: 'tv_desk',
    name: 'Centro TV 4K y Escritorio',
    actionLabel: 'Ver pelis / series',
    category: 'ocio',
    description: 'Entretenimiento 4K que dispara la Diversión.',
    cost: 460,
    comfortBonus: 14,
    needRestored: 'fun',
    restoreRate: 32,
    activity: 'relaxing',
    color: '#818cf8',
    footprintW: 1.8,
    footprintD: 0.72,
  },
  gaming_pc: {
    type: 'gaming_pc',
    name: 'Setup Gaming RGB',
    actionLabel: 'Jugar online',
    category: 'ocio',
    description: 'PC gamer con doble monitor: sube Diversión e Ingeniería al máximo.',
    cost: 620,
    comfortBonus: 15,
    needRestored: 'fun',
    restoreRate: 44,
    activity: 'gaming',
    color: '#a855f7',
    footprintW: 1.84,
    footprintD: 1.28,
  },
  bookshelf: {
    type: 'bookshelf',
    name: 'Librería Clásica',
    actionLabel: 'Leer un libro',
    category: 'ocio',
    description: 'Fomenta la lectura y sube habilidades intelectuales.',
    cost: 210,
    comfortBonus: 9,
    needRestored: 'fun',
    restoreRate: 24,
    activity: 'reading',
    color: '#92400e',
    footprintW: 1.34,
    footprintD: 0.5,
  },
  easel: {
    type: 'easel',
    name: 'Caballete de Pintura',
    actionLabel: 'Pintar cuadro (+€)',
    category: 'ocio',
    description: 'Pinta cuadros de La Ría: sube Diversión, Carisma y ganas euros vendiéndolos.',
    cost: 290,
    comfortBonus: 10,
    needRestored: 'fun',
    restoreRate: 30,
    activity: 'painting',
    color: '#f97316',
    footprintW: 1.0,
    footprintD: 0.86,
  },
  guitar: {
    type: 'guitar',
    name: 'Guitarra Acústica y Ampli',
    actionLabel: 'Tocar música',
    category: 'ocio',
    description: 'Practica acordes para subir Carisma, Diversión y enamorar a otros Baskis.',
    cost: 310,
    comfortBonus: 10,
    needRestored: 'fun',
    restoreRate: 34,
    activity: 'playing_music',
    color: '#eab308',
    footprintW: 1.12,
    footprintD: 0.58,
  },
  treadmill: {
    type: 'treadmill',
    name: 'Cinta de Correr Fitness',
    actionLabel: 'Entrenar cardio',
    category: 'lujo',
    description: 'Mantén en forma a tu Baski: sube Diversión y mejora su vitalidad.',
    cost: 490,
    comfortBonus: 12,
    needRestored: 'fun',
    restoreRate: 32,
    activity: 'exercising',
    color: '#10b981',
    footprintW: 0.92,
    footprintD: 1.9,
  },
  plant: {
    type: 'plant',
    name: 'Ficus Interior Decorativo',
    actionLabel: 'Regar y admirar',
    category: 'descanso',
    description: 'Aporta frescura natural y un extra de confort permanente.',
    cost: 95,
    comfortBonus: 6,
    needRestored: 'comfort',
    restoreRate: 14,
    activity: 'relaxing',
    color: '#22c55e',
    footprintW: 0.72,
    footprintD: 0.72,
  },
};

export const BUILDING_LIST = Object.values(BUILDING_CATALOG);
export const FURNITURE_LIST = Object.values(FURNITURE_CATALOG);

export const HOUSE_EXPANSION_TIERS = [
  { level: 0, label: 'Planta Base (con Jardín)', cost: 0, extraW: 0, extraD: 0, extraResidents: 0 },
  { level: 1, label: 'Ampliación I (Salón + Ala)', cost: 950, extraW: 1.4, extraD: 1.4, extraResidents: 1 },
  { level: 2, label: 'Ampliación II (Gran Mansión)', cost: 1850, extraW: 2.8, extraD: 2.8, extraResidents: 2 },
  { level: 3, label: 'Ampliación III (Palacio Bilbaíno)', cost: 3100, extraW: 4.0, extraD: 4.0, extraResidents: 3 },
] as const;

export const MAX_HOUSE_EXPANSION = 3;
export const FURNITURE_CLEARANCE = 0.14;
export const INTERIOR_WALL_MARGIN = 0.28;
/** Minimum private garden setback preserved inside every residential plot even at max expansion */
export const GARDEN_MIN_SETBACK = 0.6;

type HouseLike = { typeId: BuildingTypeId; expansionLevel?: number };
type FurnishedHouseLike = {
  typeId: BuildingTypeId;
  expansionLevel?: number;
  furniture: FurnitureItem[];
};

/** Returns exact playable interior dimensions (meters) bounded strictly inside the house's garden plot */
export function getHouseInteriorSize(b: HouseLike): {
  innerW: number;
  innerD: number;
  plotW: number;
  plotD: number;
  gardenMarginX: number;
  gardenMarginZ: number;
  expansionLevel: number;
  areaSqm: number;
  extraResidents: number;
} {
  const def = BUILDING_CATALOG[b.typeId];
  const plotW = def.widthCells * CELL_SIZE;
  const plotD = def.depthCells * CELL_SIZE;
  const exp = Math.max(0, Math.min(MAX_HOUSE_EXPANSION, b.expansionLevel ?? 0));
  const tier = HOUSE_EXPANSION_TIERS[exp];

  if (def.category === 'residential') {
    // Base house sits centered with ~2.6m of private garden on every side;
    // expansions grow cleanly into the garden without ever touching sidewalks or roads!
    const baseW = Math.max(6.8, plotW - 5.2);
    const baseD = Math.max(6.8, plotD - 5.2);
    const maxW = plotW - GARDEN_MIN_SETBACK * 2;
    const maxD = plotD - GARDEN_MIN_SETBACK * 2;
    const innerW = Math.min(maxW, Number((baseW + tier.extraW).toFixed(2)));
    const innerD = Math.min(maxD, Number((baseD + tier.extraD).toFixed(2)));
    return {
      innerW,
      innerD,
      plotW,
      plotD,
      gardenMarginX: Number(((plotW - innerW) / 2).toFixed(2)),
      gardenMarginZ: Number(((plotD - innerD) / 2).toFixed(2)),
      expansionLevel: exp,
      areaSqm: Math.round(innerW * innerD),
      extraResidents: tier.extraResidents,
    };
  }

  const innerW = plotW - 1.1;
  const innerD = plotD - 1.1;
  return {
    innerW,
    innerD,
    plotW,
    plotD,
    gardenMarginX: 0.55,
    gardenMarginZ: 0.55,
    expansionLevel: 0,
    areaSqm: Math.round(innerW * innerD),
    extraResidents: 0,
  };
}

/** Returns info for the next available house expansion, or null if already maxed */
export function getHouseNextExpansion(b: HouseLike) {
  const def = BUILDING_CATALOG[b.typeId];
  if (def.category !== 'residential') return null;
  const cur = Math.max(0, Math.min(MAX_HOUSE_EXPANSION, b.expansionLevel ?? 0));
  if (cur >= MAX_HOUSE_EXPANSION) return null;
  const next = HOUSE_EXPANSION_TIERS[cur + 1];
  const nextSize = getHouseInteriorSize({ typeId: b.typeId, expansionLevel: cur + 1 });
  return {
    nextLevel: next.level,
    label: next.label,
    cost: next.cost,
    extraResidents: 1,
    newAreaSqm: nextSize.areaSqm,
  };
}

/** Returns rotated AABB half-extents of a furniture object */
export function getFurnitureHalfExtents(
  type: FurnitureType,
  rotation = 0,
): { halfW: number; halfD: number } {
  const cat = FURNITURE_CATALOG[type];
  const c = Math.abs(Math.cos(rotation));
  const s = Math.abs(Math.sin(rotation));
  return {
    halfW: (cat.footprintW * c + cat.footprintD * s) / 2,
    halfD: (cat.footprintW * s + cat.footprintD * c) / 2,
  };
}

/** Validates whether a furniture item can be placed inside house b without overlapping walls or other objects */
export function canPlaceFurnitureAt(
  b: FurnishedHouseLike,
  type: FurnitureType,
  localX: number,
  localZ: number,
  rotation = 0,
  ignoreFurnitureId?: string,
): { ok: boolean; reason?: string } {
  const { innerW, innerD } = getHouseInteriorSize(b);
  const { halfW, halfD } = getFurnitureHalfExtents(type, rotation);
  const maxX = innerW / 2 - INTERIOR_WALL_MARGIN;
  const maxZ = innerD / 2 - INTERIOR_WALL_MARGIN;

  if (
    localX - halfW < -maxX ||
    localX + halfW > maxX ||
    localZ - halfD < -maxZ ||
    localZ + halfD > maxZ
  ) {
    return {
      ok: false,
      reason: 'Choca con las paredes. Amplía la casa o colócalo más hacia el interior.',
    };
  }

  for (const existing of b.furniture) {
    if (ignoreFurnitureId && existing.id === ignoreFurnitureId) continue;
    const other = getFurnitureHalfExtents(existing.type, existing.rotation);
    const overlapX = Math.abs(localX - existing.localX) < halfW + other.halfW + FURNITURE_CLEARANCE;
    const overlapZ = Math.abs(localZ - existing.localZ) < halfD + other.halfD + FURNITURE_CLEARANCE;
    if (overlapX && overlapZ) {
      return {
        ok: false,
        reason: `Se solapa con ${FURNITURE_CATALOG[existing.type].name}.`,
      };
    }
  }

  return { ok: true };
}

/** Finds a guaranteed non-overlapping interior spot for auto-placement (+ Auto) */
export function findFreeFurnitureSpot(
  b: FurnishedHouseLike,
  type: FurnitureType,
  preferredRotation = 0,
): { localX: number; localZ: number; rotation: number } | null {
  const { innerW, innerD } = getHouseInteriorSize(b);
  const rotations = [preferredRotation, (preferredRotation + Math.PI / 2) % (Math.PI * 2)];
  const step = 0.3;

  for (const rot of rotations) {
    const { halfW, halfD } = getFurnitureHalfExtents(type, rot);
    const minX = -(innerW / 2 - INTERIOR_WALL_MARGIN) + halfW;
    const maxX = innerW / 2 - INTERIOR_WALL_MARGIN - halfW;
    const minZ = -(innerD / 2 - INTERIOR_WALL_MARGIN) + halfD;
    const maxZ = innerD / 2 - INTERIOR_WALL_MARGIN - halfD;
    if (minX > maxX || minZ > maxZ) continue;

    const candidates: Array<{ x: number; z: number; score: number }> = [];
    for (let z = minZ; z <= maxZ + 0.001; z += step) {
      for (let x = minX; x <= maxX + 0.001; x += step) {
        const cx = Math.min(maxX, x);
        const cz = Math.min(maxZ, z);
        if (canPlaceFurnitureAt(b, type, cx, cz, rot).ok) {
          // Prefer perimeter / neatly organized positions over blocking center hallway
          const edgeDist = Math.min(
            Math.abs(cx - minX),
            Math.abs(maxX - cx),
            Math.abs(cz - minZ),
            Math.abs(maxZ - cz),
          );
          candidates.push({ x: cx, z: cz, score: edgeDist });
        }
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, bCand) => a.score - bCand.score);
      return {
        localX: Number(candidates[0].x.toFixed(2)),
        localZ: Number(candidates[0].z.toFixed(2)),
        rotation: rot,
      };
    }
  }
  return null;
}

/** Computes a walkable standing position right next to a furniture item so Baskis never clip into it */
export function getFurnitureInteractionSpot(
  b: FurnishedHouseLike,
  item: { id: string; type: FurnitureType; localX: number; localZ: number; rotation: number },
): { localX: number; localZ: number; faceLocalAngle: number } {
  const { innerW, innerD } = getHouseInteriorSize(b);
  const { halfW, halfD } = getFurnitureHalfExtents(item.type, item.rotation);
  const simRadius = 0.36;
  const pad = simRadius + 0.14;
  const maxX = innerW / 2 - INTERIOR_WALL_MARGIN - simRadius;
  const maxZ = innerD / 2 - INTERIOR_WALL_MARGIN - simRadius;

  // Candidate stand offsets: front (+Z), right (+X), left (-X), back (-Z)
  const offsets: Array<{ dx: number; dz: number }> = [
    { dx: 0, dz: halfD + pad },
    { dx: halfW + pad, dz: 0 },
    { dx: -(halfW + pad), dz: 0 },
    { dx: 0, dz: -(halfD + pad) },
    { dx: halfW + pad, dz: halfD + pad * 0.6 },
    { dx: -(halfW + pad), dz: halfD + pad * 0.6 },
    { dx: halfW + pad, dz: -(halfD + pad * 0.6) },
    { dx: -(halfW + pad), dz: -(halfD + pad * 0.6) },
  ];

  const isFreeForSim = (lx: number, lz: number) => {
    if (lx < -maxX || lx > maxX || lz < -maxZ || lz > maxZ) return false;
    for (const f of b.furniture) {
      const ext = getFurnitureHalfExtents(f.type, f.rotation);
      if (
        Math.abs(lx - f.localX) < ext.halfW + simRadius - 0.04 &&
        Math.abs(lz - f.localZ) < ext.halfD + simRadius - 0.04
      ) {
        return false;
      }
    }
    return true;
  };

  for (const off of offsets) {
    const sx = item.localX + off.dx;
    const sz = item.localZ + off.dz;
    if (isFreeForSim(sx, sz)) {
      return {
        localX: sx,
        localZ: sz,
        faceLocalAngle: Math.atan2(item.localX - sx, item.localZ - sz),
      };
    }
  }

  // Fallback: closest free clamped point toward center of room
  const dirX = -item.localX;
  const dirZ = -item.localZ;
  const len = Math.hypot(dirX, dirZ) || 1;
  const fx = Math.max(-maxX, Math.min(maxX, item.localX + (dirX / len) * (Math.max(halfW, halfD) + pad)));
  const fz = Math.max(-maxZ, Math.min(maxZ, item.localZ + (dirZ / len) * (Math.max(halfW, halfD) + pad)));
  return {
    localX: fx,
    localZ: fz,
    faceLocalAngle: Math.atan2(item.localX - fx, item.localZ - fz),
  };
}

/** Helper: converts a building's grid top-left + footprint to its exact world center */
export function getBuildingWorldCenter(
  gx: number,
  gz: number,
  widthCells: number,
  depthCells: number,
): { x: number; z: number } {
  return {
    x: (gx + (widthCells - 1) / 2) * CELL_SIZE,
    z: (gz + (depthCells - 1) / 2) * CELL_SIZE,
  };
}

/** Helper: returns world position right in front of a building entrance */
export function getBuildingEntranceWorld(
  gx: number,
  gz: number,
  widthCells: number,
  depthCells: number,
  rotation: 0 | 1 | 2 | 3,
): { x: number; z: number } {
  const center = getBuildingWorldCenter(gx, gz, widthCells, depthCells);
  const halfW = (widthCells * CELL_SIZE) / 2;
  const halfD = (depthCells * CELL_SIZE) / 2;
  switch (rotation) {
    case 0:
      return { x: center.x, z: center.z + halfD + 1.2 };
    case 1:
      return { x: center.x + halfW + 1.2, z: center.z };
    case 2:
      return { x: center.x, z: center.z - halfD - 1.2 };
    case 3:
      return { x: center.x - halfW - 1.2, z: center.z };
  }
}

/** Checks if a grid coordinate is reserved for the river ("La Ría") or quays */
export function isRiverOrQuayCell(gx: number, gz: number): boolean {
  // River channel gz = 1, 2, 3; North quay gz = 0; South quay gz = 4
  if (gz >= 0 && gz <= 4) {
    return true;
  }
  return false;
}

/** Pre-built main town road grid check */
export function isBuiltInRoadCell(gx: number, gz: number): boolean {
  // North bank main avenues
  if ((gz === -1 || gz === -7) && gx >= -12 && gx <= 12) return true;
  // South bank industrial avenues
  if (gz === 5 && gx >= -12 && gx <= 12) return true;
  if (gz === 10 && gx >= -8 && gx <= 10) return true;
  // Cross streets north
  if ((gx === -6 || gx === 0 || gx === 7) && gz >= -11 && gz <= -1) return true;
  // Bridges over quay & river at gx = 0 and gx = 7
  if ((gx === 0 || gx === 7) && gz >= 0 && gz <= 4) return true;
  // Cross streets south
  if ((gx === -6 || gx === 0 || gx === 7) && gz >= 5 && gz <= 10) return true;
  return false;
}
