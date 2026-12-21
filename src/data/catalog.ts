import {
  BuildingDefinition,
  BuildingTypeId,
  FurnitureCatalogItem,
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
    shortDesc: 'Vivienda de piedra caliza con balcones e interior amueblable para 2 Sims.',
    category: 'residential',
    cost: 1200,
    upkeepPerDay: 25,
    widthCells: 2,
    depthCells: 2,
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
    shortDesc: 'Bloque europeo con miradores de ladrillo, balcones e interior amplio para 4 Sims.',
    category: 'residential',
    cost: 2600,
    upkeepPerDay: 55,
    widthCells: 3,
    depthCells: 2,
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
    shortDesc: 'Residencia de lujo con ventanales, terraza y alto confort para 2 Sims.',
    category: 'residential',
    cost: 3400,
    upkeepPerDay: 70,
    widthCells: 2,
    depthCells: 2,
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
    shortDesc: 'Vende pan artesanal y café usando alimentos locales. Sube hambre y ánimo.',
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
    visitorNeedBoost: { hunger: 45, comfort: 18, social: 14 },
  },
  supermarket: {
    typeId: 'supermarket',
    name: 'Supermercado de Barrio',
    shortDesc: 'Gran surtido de alimentos y productos de hogar para todos los vecinos.',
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
    visitorNeedBoost: { hunger: 35, comfort: 22 },
  },
  pintxos_bar: {
    typeId: 'pintxos_bar',
    name: 'Bar de Pintxos y Ocio',
    shortDesc: 'Punto de encuentro bilbaíno: gastronomía, diversión y vida social al atardecer.',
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
    visitorNeedBoost: { hunger: 36, fun: 42, social: 38 },
  },
  tech_home_shop: {
    typeId: 'tech_home_shop',
    name: 'Tienda de Hogar y Tech',
    shortDesc: 'Comercio moderno de muebles, diseño y electrónica con altos márgenes.',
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
    visitorNeedBoost: { fun: 32, comfort: 30 },
  },
  agro_mill: {
    typeId: 'agro_mill',
    name: 'Molino y Granja Nervión',
    shortDesc: 'Produce alimentos frescos y harina que suministran a panaderías, bares y súper.',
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
  },
  craft_workshop: {
    typeId: 'craft_workshop',
    name: 'Taller Textil y Muebles',
    shortDesc: 'Industria ligera que fabrica bienes de hogar y mobiliario para las tiendas.',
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
  },
  tech_factory: {
    typeId: 'tech_factory',
    name: 'Fábrica de Acero y Tech',
    shortDesc: 'Planta industrial avanzada: produce electrónica de alto valor y exporta excedentes.',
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
    shortDesc: 'Almacén distribuidor: acelera el reparto en camión y exporta excedentes al exterior.',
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
    description: 'Recupera Energía rápidamente durante el descanso nocturno.',
    cost: 320,
    comfortBonus: 14,
    needRestored: 'energy',
    restoreRate: 24,
    color: '#60a5fa',
  },
  sofa: {
    type: 'sofa',
    name: 'Sofá de Diseño',
    description: 'Mejora el Confort y la Diversión al relajarse en el salón.',
    cost: 280,
    comfortBonus: 12,
    needRestored: 'comfort',
    restoreRate: 20,
    color: '#f59e0b',
  },
  kitchen: {
    type: 'kitchen',
    name: 'Cocina Equipada',
    description: 'Permite preparar platos caseros para saciar el Hambre sin salir.',
    cost: 420,
    comfortBonus: 10,
    needRestored: 'hunger',
    restoreRate: 26,
    color: '#e2e8f0',
  },
  shower: {
    type: 'shower',
    name: 'Cabina de Ducha Spa',
    description: 'Restaura la Higiene al máximo en pocos minutos.',
    cost: 350,
    comfortBonus: 10,
    needRestored: 'hygiene',
    restoreRate: 30,
    color: '#38bdf8',
  },
  tv_desk: {
    type: 'tv_desk',
    name: 'Centro TV y Escritorio',
    description: 'Entretenimiento 4K y teletrabajo que dispara la Diversión.',
    cost: 460,
    comfortBonus: 14,
    needRestored: 'fun',
    restoreRate: 26,
    color: '#818cf8',
  },
  dining_table: {
    type: 'dining_table',
    name: 'Mesa de Comedor de Roble',
    description: 'Ideal para cenas sociales y desayunos tranquilos.',
    cost: 240,
    comfortBonus: 8,
    needRestored: 'social',
    restoreRate: 16,
    color: '#b45309',
  },
  bookshelf: {
    type: 'bookshelf',
    name: 'Librería Clásica',
    description: 'Aumenta el confort del hogar y fomenta el aprendizaje.',
    cost: 210,
    comfortBonus: 9,
    needRestored: 'fun',
    restoreRate: 14,
    color: '#92400e',
  },
  plant: {
    type: 'plant',
    name: 'Ficus Interior Decorativo',
    description: 'Aporta frescura natural y un extra de confort permanente.',
    cost: 95,
    comfortBonus: 6,
    needRestored: 'comfort',
    restoreRate: 8,
    color: '#22c55e',
  },
};

export const BUILDING_LIST = Object.values(BUILDING_CATALOG);
export const FURNITURE_LIST = Object.values(FURNITURE_CATALOG);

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
