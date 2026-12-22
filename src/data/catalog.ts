import {
  ArchCatalogItem,
  ArchElementItem,
  ArchElementKind,
  BuildingDefinition,
  BuildingTypeId,
  EconomicCycle,
  FloorMaterialId,
  FurnitureCatalogItem,
  FurnitureItem,
  FurnitureType,
  GoodType,
  MunicipalPolicies,
  PetSpecies,
  SeasonType,
  SimSkills,
  SkillKey,
  TownEconomyState,
  VehicleType,
  WallPaintId,
} from '../types/game';

export const CELL_SIZE = 4; // 4 meters per grid tile
export const GRID_MIN_X = -13;
export const GRID_MAX_X = 13;
export const GRID_MIN_Z = -12;
export const GRID_MAX_Z = 12;

export const SECTOR_W_CELLS = GRID_MAX_X - GRID_MIN_X + 1; // 27 cells = 108m
export const SECTOR_D_CELLS = GRID_MAX_Z - GRID_MIN_Z + 1; // 25 cells = 100m
export const SECTOR_WORLD_W = SECTOR_W_CELLS * CELL_SIZE;  // 108m
export const SECTOR_WORLD_D = SECTOR_D_CELLS * CELL_SIZE;  // 100m
export const DEFAULT_UNLOCKED_SECTORS = ['0,0'];

export interface MapSectorDef {
  sx: number;
  sz: number;
  key: string;
  name: string;
  subtitle: string;
  hasRiver: boolean;
}

export const MAP_SECTORS: MapSectorDef[] = [
  { sx: -1, sz: -1, key: '-1,-1', name: 'Deusto Alto', subtitle: 'Colinas residenciales y campus', hasRiver: false },
  { sx: 0, sz: -1, key: '0,-1', name: 'Artxanda Norte', subtitle: 'Ensanche residencial panorámico', hasRiver: false },
  { sx: 1, sz: -1, key: '1,-1', name: 'Begoña', subtitle: 'Barrio histórico y comercios', hasRiver: false },
  { sx: -1, sz: 0, key: '-1,0', name: 'Zorrozaurre Oeste', subtitle: 'Ribera de La Ría con puente oeste', hasRiver: true },
  { sx: 0, sz: 0, key: '0,0', name: 'Centro · La Ría', subtitle: 'Núcleo fundacional de BilboSim', hasRiver: true },
  { sx: 1, sz: 0, key: '1,0', name: 'Bolueta Este', subtitle: 'Ribera este con puente industrial', hasRiver: true },
  { sx: -1, sz: 1, key: '-1,1', name: 'Zorrotza Industrial', subtitle: 'Polígono logístico suroeste', hasRiver: false },
  { sx: 0, sz: 1, key: '0,1', name: 'Polígono Pagasarri', subtitle: 'Gran ampliación industrial sur', hasRiver: false },
  { sx: 1, sz: 1, key: '1,1', name: 'Miribilla Sur', subtitle: 'Parque energético y talleres', hasRiver: false },
];

export const SKILL_META: Record<
  SkillKey,
  { label: string; icon: string; color: string; description: string; trainedBy: string }
> = {
  logic: {
    label: 'Lógica',
    icon: '🧠',
    color: '#38bdf8',
    description: 'Aumenta ingresos tecnológicos y acelera el aprendizaje de otras habilidades.',
    trainedBy: 'Librería Clásica, Setup Gaming RGB',
  },
  fitness: {
    label: 'Físico',
    icon: '💪',
    color: '#10b981',
    description: 'Reduce el cansancio diario (-35% gasto de energía) y mejora la vitalidad.',
    trainedBy: 'Cinta de Correr Fitness',
  },
  mechanics: {
    label: 'Mecánica',
    icon: '🔧',
    color: '#f59e0b',
    description: 'Aumenta salario industrial, producción en fábricas y valor de inventos caseros.',
    trainedBy: 'Banco de Mecánica, Fábricas y Talleres',
  },
  culinary: {
    label: 'Cocina',
    icon: '🍳',
    color: '#fb923c',
    description: 'Las comidas caseras sacian mucho más y sube el sueldo en hostelería y panaderías.',
    trainedBy: 'Cocina Equipada, Cafetera Barista',
  },
  charisma: {
    label: 'Carisma',
    icon: '💬',
    color: '#ec4899',
    description: 'Acelera amistades, romances y mejora tu éxito social en todo el poblado.',
    trainedBy: 'Socializar, Citas, Farmacia y Spa',
  },
  commerce: {
    label: 'Comercio',
    icon: '🛍️',
    color: '#a855f7',
    description: 'Mejora el salario en tiendas y genera propinas/ventas extra en el comercio local.',
    trainedBy: 'Trabajar en Tiendas y Logística',
  },
  creativity: {
    label: 'Creatividad',
    icon: '🎨',
    color: '#f43f5e',
    description: 'Multiplica el precio de venta de tus cuadros (+18%/nv.) y sube tu sueldo en moda y cultura.',
    trainedBy: 'Caballete de Pintura, Guitarra, Boutique y Librería',
  },
  music: {
    label: 'Música',
    icon: '🎸',
    color: '#eab308',
    description: 'Gana propinas por actuaciones al tocar la guitarra y aumenta tu diversión y atractivo.',
    trainedBy: 'Guitarra Acústica, Cine y Salón Arcade',
  },
  gardening: {
    label: 'Jardinería',
    icon: '🌱',
    color: '#22c55e',
    description: 'Cosecha hierbas y productos frescos (+€), frena el hambre y sube el sueldo agro-ecológico.',
    trainedBy: 'Plantas de Casa, Plazas, Molino, Bodega y Ecoparque',
  },
  technology: {
    label: 'Tecnología',
    icon: '💻',
    color: '#06b6d4',
    description: 'Gana ingresos freelance con proyectos de software y dispara salarios en fábricas y tiendas tech.',
    trainedBy: 'Setup Gaming RGB, TV/Escritorio, Fábrica Tech',
  },
};

export const SKILL_KEYS: SkillKey[] = [
  'logic',
  'fitness',
  'mechanics',
  'culinary',
  'charisma',
  'commerce',
  'creativity',
  'music',
  'gardening',
  'technology',
];

/** All newly created Baskis start strictly with every skill at level 0 */
export function createZeroSkills(): SimSkills {
  return {
    logic: 0,
    fitness: 0,
    mechanics: 0,
    culinary: 0,
    charisma: 0,
    commerce: 0,
    engineering: 0,
    creativity: 0,
    music: 0,
    gardening: 0,
    technology: 0,
  };
}

export function getSimSkillValue(skills: SimSkills | undefined, key: SkillKey): number {
  if (!skills) return 0;
  switch (key) {
    case 'logic':
      return skills.logic ?? 0;
    case 'fitness':
      return skills.fitness ?? 0;
    case 'mechanics':
      return skills.mechanics ?? skills.engineering ?? 0;
    case 'culinary':
      return skills.culinary ?? 0;
    case 'charisma':
      return skills.charisma ?? 0;
    case 'commerce':
      return skills.commerce ?? 0;
    case 'creativity':
      return skills.creativity ?? 0;
    case 'music':
      return skills.music ?? 0;
    case 'gardening':
      return skills.gardening ?? 0;
    case 'technology':
      return skills.technology ?? 0;
  }
}

export const GOOD_META: Record<
  GoodType,
  { label: string; unit: string; baseValue: number; color: string }
> = {
  food: { label: 'Alimentos y Panadería', unit: 'ud', baseValue: 18, color: '#f59e0b' },
  goods: { label: 'Bienes de Hogar', unit: 'ud', baseValue: 34, color: '#38bdf8' },
  tech: { label: 'Electrónica y Acero', unit: 'ud', baseValue: 68, color: '#a855f7' },
  energy: { label: 'Energía Limpia', unit: 'kW', baseValue: 10, color: '#22c55e' },
};

export const ECONOMIC_CYCLE_META: Record<
  EconomicCycle,
  { label: string; emoji: string; color: string; desc: string }
> = {
  auge: {
    label: 'Auge Económico',
    emoji: '📈',
    color: '#34d399',
    desc: '+22% demanda comercial, +18% exportaciones y bolsa al alza.',
  },
  estable: {
    label: 'Crecimiento Estable',
    emoji: '⚖️',
    color: '#38bdf8',
    desc: 'Precios equilibrados, inflación baja y empleo estable.',
  },
  inflacion: {
    label: 'Inflación Alta',
    emoji: '🔥',
    color: '#fb923c',
    desc: 'Suben precios y coste de vida (+18%), conviene ahorrar o invertir.',
  },
  recesion: {
    label: 'Recesión Local',
    emoji: '📉',
    color: '#fb7185',
    desc: 'Menor consumo (-16%) y bolsa barata para comprar acciones a descuento.',
  },
};

export const MUNICIPAL_POLICY_META: Record<
  keyof MunicipalPolicies,
  { label: string; dailyCost: number; desc: string; icon: string }
> = {
  educationGrant: {
    label: 'Becas y Educación Pública',
    dailyCost: 160,
    desc: '+45% aprendizaje en la Escuela y +Lógica para todos los Baskis.',
    icon: '🎓',
  },
  industrySubsidy: {
    label: 'Plan Renove Industrial',
    dailyCost: 210,
    desc: '+25% producción en fábricas y +15% ingresos por exportación.',
    icon: '🏭',
  },
  commercePromo: {
    label: 'Bonos Comercio Local',
    dailyCost: 140,
    desc: '+28% clientes en tiendas y mayor actividad en el Casco Urbano.',
    icon: '🛍️',
  },
  greenEnergyBonus: {
    label: 'Impulso Solar Verde',
    dailyCost: 110,
    desc: '+22% generación solar y -20% desgaste de mantenimiento urbano.',
    icon: '☀️',
  },
};

export function createDefaultTownEconomy(): TownEconomyState {
  return {
    cycle: 'estable',
    cycleDaysLeft: 3,
    inflationRate: 0.025,
    costOfLivingMult: 1.0,
    marketPrices: { food: 1.0, goods: 1.0, tech: 1.0, energy: 1.0 },
    loanBalance: 0,
    loanInterestRate: 0.04,
    policies: {
      educationGrant: false,
      industrySubsidy: false,
      commercePromo: false,
      greenEnergyBonus: false,
    },
    bilboIndexPrice: 100,
    bilboIndexChangePct: 0.8,
  };
}

export const BUILDING_CATALOG: Record<BuildingTypeId, BuildingDefinition> = {
  basque_townhouse: {
    typeId: 'basque_townhouse',
    name: 'Casa Vasca Urbana',
    shortDesc: 'Amplia vivienda de piedra caliza con gran jardín privado y estancias personalizables (2 Baskis).',
    category: 'residential',
    cost: 1200,
    upkeepPerDay: 25,
    widthCells: 4,
    depthCells: 4,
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
    shortDesc: 'Gran bloque europeo con amplias plantas, balcones y jardín perimetral (4 Baskis).',
    category: 'residential',
    cost: 2600,
    upkeepPerDay: 55,
    widthCells: 5,
    depthCells: 4,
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
    shortDesc: 'Residencia amplia de diseño con grandes ventanales y parcela ajardinada (3 Baskis).',
    category: 'residential',
    cost: 3400,
    upkeepPerDay: 70,
    widthCells: 5,
    depthCells: 4,
    residentCapacity: 3,
    workerSlots: 0,
    powerDelta: -10,
    maxStock: 0,
    accentColor: '#64748b',
    hasInterior: true,
  },
  basque_caserio: {
    typeId: 'basque_caserio',
    name: 'Caserío Tradicional Vasco',
    shortDesc: 'Auténtico baserri espacioso con entramado de madera roja, portalón y gran huerta (3 Baskis).',
    category: 'residential',
    cost: 2400,
    upkeepPerDay: 45,
    widthCells: 5,
    depthCells: 4,
    residentCapacity: 3,
    workerSlots: 0,
    powerDelta: -8,
    maxStock: 0,
    accentColor: '#991b1b',
    hasInterior: true,
  },
  studio_loft: {
    typeId: 'studio_loft',
    name: 'Loft Industrial de La Ría',
    shortDesc: 'Loft diáfano de ladrillo visto, parcela holgada y listo para tabicar habitaciones (2 Baskis).',
    category: 'residential',
    cost: 1550,
    upkeepPerDay: 30,
    widthCells: 4,
    depthCells: 4,
    residentCapacity: 2,
    workerSlots: 0,
    powerDelta: -7,
    maxStock: 0,
    accentColor: '#ea580c',
    hasInterior: true,
  },
  luxury_chalet: {
    typeId: 'luxury_chalet',
    name: 'Chalet Señorial Neguri',
    shortDesc: 'Gran mansión vasca en parcela 5×5 con piscina privada, enorme jardín y salón señorial (4 Baskis).',
    category: 'residential',
    cost: 5400,
    upkeepPerDay: 110,
    widthCells: 5,
    depthCells: 5,
    residentCapacity: 4,
    workerSlots: 0,
    powerDelta: -16,
    maxStock: 0,
    accentColor: '#0f766e',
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
  fashion_boutique: {
    typeId: 'fashion_boutique',
    name: 'Boutique Moda Gran Vía',
    shortDesc: 'Moda y diseño bilbaíno con escaparates y percheros visibles. Sube confort y ánimo.',
    category: 'shop',
    cost: 2200,
    upkeepPerDay: 65,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 2,
    powerDelta: -9,
    consumes: ['goods'],
    sells: ['goods'],
    basePrice: 44,
    maxStock: 50,
    accentColor: '#ec4899',
    hasInterior: true,
    visitorNeedBoost: { fun: 36, comfort: 32, social: 18 },
  },
  bookstore_cafe: {
    typeId: 'bookstore_cafe',
    name: 'Librería y Café Cultural',
    shortDesc: 'Libros, tertulias y café de especialidad con estanterías visibles en 3D.',
    category: 'shop',
    cost: 1850,
    upkeepPerDay: 52,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 2,
    powerDelta: -7,
    consumes: ['food', 'goods'],
    sells: ['food', 'goods'],
    basePrice: 30,
    maxStock: 50,
    accentColor: '#059669',
    hasInterior: true,
    visitorNeedBoost: { fun: 38, social: 28, comfort: 26, hunger: 18 },
  },
  pharmacy_wellness: {
    typeId: 'pharmacy_wellness',
    name: 'Farmacia y Spa Urbano',
    shortDesc: 'Cuidado personal y bienestar con cruz verde iluminada. Restaura higiene y energía.',
    category: 'shop',
    cost: 2150,
    upkeepPerDay: 62,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 2,
    powerDelta: -9,
    consumes: ['goods'],
    sells: ['goods'],
    basePrice: 38,
    maxStock: 55,
    accentColor: '#10b981',
    hasInterior: true,
    visitorNeedBoost: { hygiene: 44, energy: 26, comfort: 28 },
  },
  cinema_arcade: {
    typeId: 'cinema_arcade',
    name: 'Cine y Salón Arcade Bilbo',
    shortDesc: 'Ocio con marquesina luminosa, pantalla gigante y recreativas visibles en 3D.',
    category: 'shop',
    cost: 3300,
    upkeepPerDay: 95,
    widthCells: 3,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 3,
    powerDelta: -16,
    consumes: ['food', 'tech'],
    sells: ['food', 'tech'],
    basePrice: 48,
    maxStock: 65,
    accentColor: '#8b5cf6',
    hasInterior: true,
    visitorNeedBoost: { fun: 58, social: 34, hunger: 18 },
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
  txakoli_winery: {
    typeId: 'txakoli_winery',
    name: 'Bodega Txakoli y Conservas',
    shortDesc: 'Bodega artesanal con barricas de roble y cubas visibles que produce alimentos gourmet.',
    category: 'industry',
    cost: 2650,
    upkeepPerDay: 80,
    widthCells: 3,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 3,
    powerDelta: -11,
    produces: 'food',
    productionRatePerHour: 6.4,
    maxStock: 85,
    accentColor: '#84cc16',
    hasInterior: true,
  },
  shipyard_metal: {
    typeId: 'shipyard_metal',
    name: 'Astilleros y Metalurgia Ría',
    shortDesc: 'Gran nave industrial con grúa puente amarilla y fabricación pesada de alta exportación.',
    category: 'industry',
    cost: 4300,
    upkeepPerDay: 130,
    widthCells: 3,
    depthCells: 3,
    residentCapacity: 0,
    workerSlots: 5,
    powerDelta: -24,
    produces: 'tech',
    productionRatePerHour: 3.9,
    maxStock: 75,
    accentColor: '#f59e0b',
    hasInterior: true,
  },
  recycling_ecopark: {
    typeId: 'recycling_ecopark',
    name: 'Ecoparque y Reciclaje Circular',
    shortDesc: 'Planta ecológica que transforma residuos en bienes de hogar con bajo mantenimiento.',
    category: 'industry',
    cost: 2350,
    upkeepPerDay: 55,
    widthCells: 3,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 3,
    powerDelta: -10,
    produces: 'goods',
    productionRatePerHour: 4.8,
    maxStock: 75,
    accentColor: '#14b8a6',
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
  wind_turbine_park: {
    typeId: 'wind_turbine_park',
    name: 'Parque Eólico Pagasarri',
    shortDesc: 'Aerogeneradores animados en 3D que aportan +235 kW de energía renovable constante.',
    category: 'industry',
    cost: 3100,
    upkeepPerDay: 48,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 1,
    powerDelta: 235,
    produces: 'energy',
    maxStock: 0,
    accentColor: '#06b6d4',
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
  school: {
    typeId: 'school',
    name: 'Escuela Bilbo · Ikastola',
    shortDesc: 'Colegio con aulas visibles en 3D (9:00–16:00) y autobús escolar que recoge a los niños por las casas.',
    category: 'civic',
    cost: 2800,
    upkeepPerDay: 55,
    widthCells: 3,
    depthCells: 3,
    residentCapacity: 0,
    workerSlots: 2,
    powerDelta: -10,
    maxStock: 0,
    accentColor: '#eab308',
    hasInterior: true,
    visitorNeedBoost: { fun: 18, social: 30 },
  },
  metro_station: {
    typeId: 'metro_station',
    name: 'Metro Bilbao · Fosterito',
    shortDesc: 'Icónica boca de cristal de Foster: teletransporta instantáneamente a tus Baskis entre estaciones y cuadrículas.',
    category: 'civic',
    cost: 2400,
    upkeepPerDay: 35,
    widthCells: 2,
    depthCells: 2,
    residentCapacity: 0,
    workerSlots: 1,
    powerDelta: -8,
    maxStock: 0,
    accentColor: '#e11d48',
    visitorNeedBoost: { comfort: 12 },
  },
  hospital: {
    typeId: 'hospital',
    name: 'Hospital Basurto',
    shortDesc: 'Centro médico 3D: cura enfermedades y accidentes de Baskis y ofrece empleos sanitarios bien pagados.',
    category: 'civic',
    cost: 6200,
    upkeepPerDay: 115,
    widthCells: 4,
    depthCells: 3,
    residentCapacity: 0,
    workerSlots: 4,
    powerDelta: -22,
    maxStock: 0,
    accentColor: '#ef4444',
    hasInterior: true,
    visitorNeedBoost: { energy: 40, hygiene: 35, comfort: 45 },
  },
  fire_station: {
    typeId: 'fire_station',
    name: 'Parque de Bomberos',
    shortDesc: 'Despacha automáticamente un camión 3D con sirenas y agua para sofocar incendios y salvar vidas.',
    category: 'civic',
    cost: 4200,
    upkeepPerDay: 80,
    widthCells: 3,
    depthCells: 3,
    residentCapacity: 0,
    workerSlots: 3,
    powerDelta: -12,
    maxStock: 0,
    accentColor: '#dc2626',
    hasInterior: true,
  },
  police_station: {
    typeId: 'police_station',
    name: 'Comisaría Municipal',
    shortDesc: 'Patrulla 3D por las avenidas: dispara la seguridad ciudadana, la felicidad y las ventas comerciales.',
    category: 'civic',
    cost: 3800,
    upkeepPerDay: 72,
    widthCells: 3,
    depthCells: 3,
    residentCapacity: 0,
    workerSlots: 3,
    powerDelta: -12,
    maxStock: 0,
    accentColor: '#2563eb',
    hasInterior: true,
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
    trainsSkill: 'culinary',
  },
  coffee_bar: {
    type: 'coffee_bar',
    name: 'Cafetera Espresso Barista',
    actionLabel: 'Tomar café espresso',
    category: 'cocina_bano',
    description: 'Chute rápido de Energía, ánimo y un toque de Cocina.',
    cost: 230,
    comfortBonus: 8,
    needRestored: 'energy',
    restoreRate: 36,
    activity: 'coffee',
    color: '#92400e',
    footprintW: 1.2,
    footprintD: 0.68,
    trainsSkill: 'culinary',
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
    actionLabel: 'Programar / Jugar (+€)',
    category: 'ocio',
    description: 'PC pro con doble monitor: sube Tecnología y Lógica, y gana € haciendo proyectos freelance.',
    cost: 620,
    comfortBonus: 15,
    needRestored: 'fun',
    restoreRate: 44,
    activity: 'gaming',
    color: '#a855f7',
    footprintW: 1.84,
    footprintD: 1.28,
    trainsSkill: 'technology',
  },
  bookshelf: {
    type: 'bookshelf',
    name: 'Librería Clásica',
    actionLabel: 'Estudiar y leer',
    category: 'ocio',
    description: 'Fomenta la lectura y entrena la habilidad de Lógica rápidamente.',
    cost: 210,
    comfortBonus: 9,
    needRestored: 'fun',
    restoreRate: 24,
    activity: 'reading',
    color: '#92400e',
    footprintW: 1.34,
    footprintD: 0.5,
    trainsSkill: 'logic',
  },
  easel: {
    type: 'easel',
    name: 'Caballete de Pintura',
    actionLabel: 'Pintar cuadro (+€)',
    category: 'ocio',
    description: 'Pinta cuadros de La Ría: entrena Creatividad, sube Diversión y gana € vendiendo arte.',
    cost: 290,
    comfortBonus: 10,
    needRestored: 'fun',
    restoreRate: 30,
    activity: 'painting',
    color: '#f97316',
    footprintW: 1.0,
    footprintD: 0.86,
    trainsSkill: 'creativity',
  },
  guitar: {
    type: 'guitar',
    name: 'Guitarra Acústica y Ampli',
    actionLabel: 'Tocar música (+€)',
    category: 'ocio',
    description: 'Entrena Música y Creatividad, dispara la Diversión y gana propinas en actuaciones.',
    cost: 310,
    comfortBonus: 10,
    needRestored: 'fun',
    restoreRate: 34,
    activity: 'playing_music',
    color: '#eab308',
    footprintW: 1.12,
    footprintD: 0.58,
    trainsSkill: 'music',
  },
  treadmill: {
    type: 'treadmill',
    name: 'Cinta de Correr Fitness',
    actionLabel: 'Correr en cinta',
    category: 'lujo',
    description: 'Corre sobre la cinta para entrenar Físico, resistencia y vitalidad.',
    cost: 490,
    comfortBonus: 12,
    needRestored: 'fun',
    restoreRate: 32,
    activity: 'exercising',
    color: '#10b981',
    footprintW: 0.92,
    footprintD: 1.9,
    trainsSkill: 'fitness',
  },
  workbench: {
    type: 'workbench',
    name: 'Banco de Mecánica y Bricolaje',
    actionLabel: 'Fabricar / Reparar (+€)',
    category: 'ocio',
    description: 'Entrena Mecánica con herramientas reales y vende inventos caseros por euros.',
    cost: 360,
    comfortBonus: 11,
    needRestored: 'fun',
    restoreRate: 26,
    activity: 'tinkering',
    color: '#f59e0b',
    footprintW: 1.72,
    footprintD: 0.82,
    trainsSkill: 'mechanics',
  },
  floor_lamp: {
    type: 'floor_lamp',
    name: 'Lámpara de Pie Cálida',
    actionLabel: 'Leer bajo la luz',
    category: 'lujo',
    description: 'Se enciende automáticamente al anochecer proyectando luz cálida real sobre los muebles cercanos.',
    cost: 115,
    comfortBonus: 8,
    needRestored: 'comfort',
    restoreRate: 20,
    activity: 'relaxing',
    color: '#fbbf24',
    footprintW: 0.56,
    footprintD: 0.56,
  },
  ceiling_lamp: {
    type: 'ceiling_lamp',
    name: 'Lámpara de Techo Diseño',
    actionLabel: 'Iluminar salón',
    category: 'lujo',
    description: 'Luminaria suspendida de latón y cristal opal con luz ambiental cálida real en toda la estancia.',
    cost: 165,
    comfortBonus: 11,
    needRestored: 'comfort',
    restoreRate: 22,
    activity: 'relaxing',
    color: '#f59e0b',
    footprintW: 0.62,
    footprintD: 0.62,
  },
  plant: {
    type: 'plant',
    name: 'Ficus y Macetero Botánico',
    actionLabel: 'Cuidar planta (+€)',
    category: 'descanso',
    description: 'Entrena Jardinería, relaja a tu Baski y cosecha hierbas frescas (+€) con confort permanente.',
    cost: 95,
    comfortBonus: 6,
    needRestored: 'comfort',
    restoreRate: 18,
    activity: 'gardening',
    color: '#22c55e',
    footprintW: 0.72,
    footprintD: 0.72,
    trainsSkill: 'gardening',
  },
};

export const FLOOR_MATERIALS: Record<
  FloorMaterialId,
  { id: FloorMaterialId; name: string; cost: number; swatch: string; desc: string }
> = {
  parquet: {
    id: 'parquet',
    name: 'Parquet Roble',
    cost: 0,
    swatch: '#b88652',
    desc: 'Tarima clásica de roble cálido satinado.',
  },
  hidraulica: {
    id: 'hidraulica',
    name: 'Baldosa Hidráulica',
    cost: 140,
    swatch: '#5b8ea8',
    desc: 'Mosaico geométrico modernista del Ensanche bilbaíno.',
  },
  marmol: {
    id: 'marmol',
    name: 'Mármol Carrara',
    cost: 260,
    swatch: '#e8eaed',
    desc: 'Mármol blanco veteado pulido con reflejo real.',
  },
  microcemento: {
    id: 'microcemento',
    name: 'Microcemento Loft',
    cost: 160,
    swatch: '#8f969e',
    desc: 'Acabado arquitectónico minimalista continuo.',
  },
  terracota: {
    id: 'terracota',
    name: 'Barro Terracota',
    cost: 120,
    swatch: '#b86846',
    desc: 'Baldosas artesanales rústicas de caserío vasco.',
  },
};

export const FLOOR_MATERIAL_LIST = Object.values(FLOOR_MATERIALS);

export const WALL_PAINTS: Record<
  WallPaintId,
  { id: WallPaintId; name: string; cost: number; swatch: string; desc: string }
> = {
  crema: { id: 'crema', name: 'Crema Bilbao', cost: 0, swatch: '#eee6d6', desc: 'Yeso cálido atemporal.' },
  blanco: { id: 'blanco', name: 'Blanco Nube', cost: 60, swatch: '#f6f8fa', desc: 'Luminoso y moderno.' },
  ladrillo: { id: 'ladrillo', name: 'Ladrillo Visto', cost: 160, swatch: '#a34f38', desc: 'Estilo loft industrial de La Ría.' },
  azul_ria: { id: 'azul_ria', name: 'Azul Ría', cost: 90, swatch: '#3d6382', desc: 'Elegante azul petróleo cantábrico.' },
  terracota: { id: 'terracota', name: 'Terracota Ocre', cost: 90, swatch: '#cc8460', desc: 'Tono mediterráneo acogedor.' },
  verde_salvia: { id: 'verde_salvia', name: 'Verde Salvia', cost: 90, swatch: '#6d8b74', desc: 'Inspirado en los montes vascos.' },
  grafito: { id: 'grafito', name: 'Grafito Nórdico', cost: 110, swatch: '#3c4654', desc: 'Sofisticado y contemporáneo.' },
};

export const WALL_PAINT_LIST = Object.values(WALL_PAINTS);

export const VEHICLE_CATALOG: Record<
  VehicleType,
  { type: VehicleType; name: string; cost: number; speedMult: number; icon: string; desc: string }
> = {
  none: { type: 'none', name: 'A pie', cost: 0, speedMult: 1.0, icon: '🚶', desc: 'Paseo tranquilo por Bilbao.' },
  bike: {
    type: 'bike',
    name: 'Bicicleta Urbana Bilbaobizi',
    cost: 350,
    speedMult: 1.68,
    icon: '🚲',
    desc: 'Desplazamientos ágiles y ecológicos (+68% velocidad exterior).',
  },
  scooter: {
    type: 'scooter',
    name: 'Moto Eléctrica Urbana',
    cost: 1450,
    speedMult: 2.35,
    icon: '🛵',
    desc: 'Cruza la ciudad y los puentes en segundos (+135% velocidad).',
  },
  ev_car: {
    type: 'ev_car',
    name: 'Coche Eléctrico Deportivo',
    cost: 4800,
    speedMult: 3.1,
    icon: '🚗',
    desc: 'Máximo confort y rapidez por todo Bilbao (+210% velocidad).',
  },
};

export const VEHICLE_LIST = Object.values(VEHICLE_CATALOG).filter((v) => v.type !== 'none');

export const PET_BREEDS: Record<PetSpecies, Array<{ label: string; color: string }>> = {
  dog: [
    { label: 'Pastor Vasco Dorado', color: '#c98e46' },
    { label: 'Husky / Gris', color: '#7b8794' },
    { label: 'Labrador Chocolate', color: '#5c3b28' },
    { label: 'Beagle Blanco/Canela', color: '#d8c5a8' },
  ],
  cat: [
    { label: 'Atigrado Naranja', color: '#d97736' },
    { label: 'Siamés Crema', color: '#dfd2be' },
    { label: 'Pantera Negro', color: '#272c35' },
    { label: 'Azul Ruso Gris', color: '#6b7a8c' },
  ],
};

export const PET_ADOPTION_COST = 240;

export const SEASON_META: Record<
  SeasonType,
  { id: SeasonType; label: string; icon: string; color: string; desc: string }
> = {
  spring: { id: 'spring', label: 'Primavera', icon: '🌸', color: '#4ade80', desc: 'Jardines en flor y brisa templada.' },
  summer: {
    id: 'summer',
    label: 'Verano',
    icon: '☀️',
    color: '#fbbf24',
    desc: 'Días largos y Aste Nagusia con fuegos artificiales en La Ría.',
  },
  autumn: { id: 'autumn', label: 'Otoño', icon: '🍂', color: '#f97316', desc: 'Hojas doradas cayendo sobre el paseo.' },
  winter: {
    id: 'winter',
    label: 'Invierno',
    icon: '❄️',
    color: '#38bdf8',
    desc: 'Nieve suave y luces navideñas en Bilbao.',
  },
};

export const DAYS_PER_SEASON = 5;

export function getSeasonForDay(day: number, override?: SeasonType | null): SeasonType {
  if (override) return override;
  const order: SeasonType[] = ['spring', 'summer', 'autumn', 'winter'];
  const idx = Math.floor(Math.max(0, day - 1) / DAYS_PER_SEASON) % 4;
  return order[idx];
}

export function isAsteNagusiaActive(day: number, timeOfDay: number, override?: SeasonType | null): boolean {
  const season = getSeasonForDay(day, override);
  if (season !== 'summer') return false;
  if (override === 'summer') return timeOfDay >= 20.5 || timeOfDay < 1.5;
  const dayInSeason = ((Math.max(1, day) - 1) % DAYS_PER_SEASON) + 1;
  return dayInSeason >= 2 && dayInSeason <= 4 && (timeOfDay >= 20.5 || timeOfDay < 1.5);
}

export function isChristmasActive(day: number, override?: SeasonType | null): boolean {
  return getSeasonForDay(day, override) === 'winter';
}

export function getSecondFloorCost(b: { typeId: BuildingTypeId; expansionLevel?: number }): number {
  const sz = getHouseInteriorSize(b);
  return Math.round(1450 + sz.areaSqm * 5.5);
}

export function getBusinessPurchasePrice(
  b: { typeId: BuildingTypeId; level?: number },
  costOfLivingMult = 1.0,
): number {
  const def = BUILDING_CATALOG[b.typeId];
  if (!def || (def.category !== 'shop' && def.category !== 'industry')) return 0;
  return Math.round((def.cost * 1.45 + ((b.level ?? 1) - 1) * 900) * costOfLivingMult);
}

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

export const ARCH_CATALOG: Record<ArchElementKind, ArchCatalogItem> = {
  wall: {
    kind: 'wall',
    name: 'Tabique / Pared',
    description: 'Pared interior de 2m con zócalo de roble para separar dormitorios, baños o salón.',
    cost: 45,
    width: 2.0,
    thickness: 0.22,
    passable: false,
    icon: '🧱',
    accentColor: '#cbd5e1',
  },
  door: {
    kind: 'door',
    name: 'Pared con Puerta',
    description: 'Módulo de 2m con puerta de madera entreabierta: tus Baskis atraviesan habitaciones.',
    cost: 85,
    width: 2.0,
    thickness: 0.22,
    passable: true,
    icon: '🚪',
    accentColor: '#d97706',
  },
  window: {
    kind: 'window',
    name: 'Pared con Ventana',
    description: 'Tabique acristalado de 2m con marco de roble y cristales luminosos interiores.',
    cost: 75,
    width: 2.0,
    thickness: 0.22,
    passable: false,
    icon: '🪟',
    accentColor: '#38bdf8',
  },
  arch: {
    kind: 'arch',
    name: 'Arco de Paso',
    description: 'Arco abierto elegante de 2m para dividir cocina y salón sin cerrar el paso.',
    cost: 65,
    width: 2.0,
    thickness: 0.22,
    passable: true,
    icon: '🏛️',
    accentColor: '#f59e0b',
  },
  pillar: {
    kind: 'pillar',
    name: 'Columna de Piedra',
    description: 'Pilar arquitectónico de caliza para rematar esquinas de paredes y salones.',
    cost: 40,
    width: 0.42,
    thickness: 0.42,
    passable: false,
    icon: '🪨',
    accentColor: '#94a3b8',
  },
};

export const ARCH_LIST: ArchCatalogItem[] = Object.values(ARCH_CATALOG);

export function getArchHalfExtents(kind: ArchElementKind, rotation = 0): { halfW: number; halfD: number } {
  const item = ARCH_CATALOG[kind];
  const c = Math.abs(Math.cos(rotation));
  const s = Math.abs(Math.sin(rotation));
  return {
    halfW: (item.width * c + item.thickness * s) / 2,
    halfD: (item.width * s + item.thickness * c) / 2,
  };
}

function distPointToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function getArchSegmentEndpoints(
  kind: ArchElementKind,
  localX: number,
  localZ: number,
  rotation: number,
): { ax: number; az: number; bx: number; bz: number; ux: number; uz: number; halfLen: number } {
  const item = ARCH_CATALOG[kind];
  const halfLen = item.width / 2;
  // In Three.js rotation.y = r rotates local +X to (cos r, -sin r)
  const ux = Math.cos(rotation);
  const uz = -Math.sin(rotation);
  return {
    ax: localX - ux * halfLen,
    az: localZ - uz * halfLen,
    bx: localX + ux * halfLen,
    bz: localZ + uz * halfLen,
    ux,
    uz,
    halfLen,
  };
}

/**
 * Checks whether an interior architectural module (wall/door/window/arch/pillar) is inside the
 * house bounds, non-duplicate, AND properly attached to either an outer house wall or an existing
 * interior wall/column on the same floor (no floating mid-room walls!).
 */
export function canPlaceArchElementAt(
  b: { typeId: BuildingTypeId; expansionLevel?: number; archElements?: ArchElementItem[] },
  kind: ArchElementKind,
  localX: number,
  localZ: number,
  rotation = 0,
  floor: 0 | 1 = 0,
): { ok: boolean; reason?: string } {
  const { innerW, innerD } = getHouseInteriorSize(b);
  const { halfW, halfD } = getArchHalfExtents(kind, rotation);
  // Outer perimeter wall inner plaster face sits at innerW/2 - 0.22; allow flush contact up to innerW/2 - 0.14
  const wallLimitX = innerW / 2 - 0.12;
  const wallLimitZ = innerD / 2 - 0.12;
  if (
    localX - halfW < -wallLimitX ||
    localX + halfW > wallLimitX ||
    localZ - halfD < -wallLimitZ ||
    localZ + halfD > wallLimitZ
  ) {
    return { ok: false, reason: 'Sobresale fuera de los muros exteriores de la casa.' };
  }

  const sameFloor = (b.archElements ?? []).filter((el) => (el.floor ?? 0) === floor);
  for (const el of sameFloor) {
    const dist = Math.hypot(el.localX - localX, el.localZ - localZ);
    const sameAxis = Math.abs(Math.sin(el.rotation - rotation)) < 0.2;
    if (dist < 0.45 && sameAxis) {
      return { ok: false, reason: 'Ya hay un elemento arquitectónico exactamente ahí.' };
    }
  }

  // Mandatory attachment check: MUST connect to an outer house wall OR an existing interior wall/pillar!
  const innerFaceX = innerW / 2 - 0.22;
  const innerFaceZ = innerD / 2 - 0.22;
  const wallTol = 0.24;
  const touchesOuterWall =
    Math.abs(localX - halfW - -innerFaceX) <= wallTol ||
    Math.abs(localX + halfW - innerFaceX) <= wallTol ||
    Math.abs(localZ - halfD - -innerFaceZ) <= wallTol ||
    Math.abs(localZ + halfD - innerFaceZ) <= wallTol ||
    localX - halfW <= -innerFaceX + 0.08 ||
    localX + halfW >= innerFaceX - 0.08 ||
    localZ - halfD <= -innerFaceZ + 0.08 ||
    localZ + halfD >= innerFaceZ - 0.08;

  if (touchesOuterWall) return { ok: true };

  const seg = getArchSegmentEndpoints(kind, localX, localZ, rotation);
  const testPts: Array<[number, number]> =
    kind === 'pillar'
      ? [[localX, localZ]]
      : [
          [seg.ax, seg.az],
          [seg.bx, seg.bz],
          [localX, localZ],
        ];

  for (const el of sameFloor) {
    const oSeg = getArchSegmentEndpoints(el.kind, el.localX, el.localZ, el.rotation);
    for (const [px, pz] of testPts) {
      const d =
        el.kind === 'pillar'
          ? Math.hypot(px - el.localX, pz - el.localZ)
          : distPointToSegment2D(px, pz, oSeg.ax, oSeg.az, oSeg.bx, oSeg.bz);
      if (d <= 0.36) {
        return { ok: true };
      }
    }
    // Also check if an existing endpoint touches our new segment (T-junction)
    if (kind !== 'pillar') {
      const d1 = distPointToSegment2D(oSeg.ax, oSeg.az, seg.ax, seg.az, seg.bx, seg.bz);
      const d2 = distPointToSegment2D(oSeg.bx, oSeg.bz, seg.ax, seg.az, seg.bx, seg.bz);
      if (d1 <= 0.36 || d2 <= 0.36) {
        return { ok: true };
      }
    }
  }

  return {
    ok: false,
    reason: 'Debe enganchar con una pared exterior o con otra pared/columna existente.',
  };
}

/**
 * Magnetic snapping helper for interior walls, doors, windows, arches & pillars:
 * cleanly snaps endpoints flush against outer house walls OR existing interior walls/corners!
 */
export function snapArchElementPlacement(
  b: { typeId: BuildingTypeId; expansionLevel?: number; archElements?: ArchElementItem[] },
  kind: ArchElementKind,
  rawX: number,
  rawZ: number,
  rotation = 0,
  floor: 0 | 1 = 0,
): { localX: number; localZ: number; snapped: boolean } {
  const { innerW, innerD } = getHouseInteriorSize(b);
  const { halfW, halfD } = getArchHalfExtents(kind, rotation);
  const innerFaceX = innerW / 2 - 0.22;
  const innerFaceZ = innerD / 2 - 0.22;
  const baseX = Math.round(rawX * 2) / 2;
  const baseZ = Math.round(rawZ * 2) / 2;

  const ux = Math.cos(rotation);
  const uz = -Math.sin(rotation);
  const halfLen = ARCH_CATALOG[kind].width / 2;

  const candidates: Array<{ x: number; z: number; dist: number }> = [];
  const consider = (cx: number, cz: number, maxSnapDist: number) => {
    const rx = Number(cx.toFixed(2));
    const rz = Number(cz.toFixed(2));
    const d = Math.hypot(rx - rawX, rz - rawZ);
    if (d <= maxSnapDist && canPlaceArchElementAt(b, kind, rx, rz, rotation, floor).ok) {
      candidates.push({ x: rx, z: rz, dist: d });
    }
  };

  // 1) Snap endpoints/sides flush onto existing interior walls/doors/windows/pillars on this floor
  const sameFloor = (b.archElements ?? []).filter((el) => (el.floor ?? 0) === floor);
  for (const el of sameFloor) {
    const oSeg = getArchSegmentEndpoints(el.kind, el.localX, el.localZ, el.rotation);
    const anchors: Array<[number, number]> =
      el.kind === 'pillar'
        ? [[el.localX, el.localZ]]
        : [
            [oSeg.ax, oSeg.az],
            [oSeg.bx, oSeg.bz],
            [el.localX, el.localZ],
          ];
    for (const [ax, az] of anchors) {
      if (kind === 'pillar') {
        consider(ax, az, 0.85);
      } else {
        // Endpoint A touches anchor
        consider(ax + ux * halfLen, az + uz * halfLen, 1.05);
        // Endpoint B touches anchor
        consider(ax - ux * halfLen, az - uz * halfLen, 1.05);
        // Midpoint crosses anchor (T-junction)
        consider(ax, az, 0.85);
      }
    }
  }

  // 2) Snap flush against any of the 4 outer perimeter walls (0.5m along the wall, flush perpendicular!)
  const clampZ = Math.max(-(innerFaceZ - halfD), Math.min(innerFaceZ - halfD, baseZ));
  const clampX = Math.max(-(innerFaceX - halfW), Math.min(innerFaceX - halfW, baseX));
  consider(-innerFaceX + halfW, clampZ, 1.25);
  consider(innerFaceX - halfW, clampZ, 1.25);
  consider(clampX, -innerFaceZ + halfD, 1.25);
  consider(clampX, innerFaceZ - halfD, 1.25);

  if (candidates.length > 0) {
    candidates.sort((a, c) => a.dist - c.dist);
    return { localX: candidates[0].x, localZ: candidates[0].z, snapped: true };
  }

  return { localX: baseX, localZ: baseZ, snapped: false };
}

/** Daily municipal rent paid by tenants living in an Alcaldía-owned house (scales with house m² size!) */
export function getHouseDailyRent(
  b: { typeId: BuildingTypeId; level?: number; expansionLevel?: number },
  costOfLivingMult = 1.0,
): number {
  const def = BUILDING_CATALOG[b.typeId];
  if (!def || def.category !== 'residential') return 0;
  const { areaSqm, expansionLevel } = getHouseInteriorSize(b);
  const luxuryTier = b.typeId === 'luxury_chalet' ? 32 : b.typeId === 'modern_villa' ? 18 : b.typeId === 'basque_caserio' ? 10 : 0;
  return Math.max(
    45,
    Math.round((areaSqm * 0.68 + luxuryTier + ((b.level ?? 1) - 1) * 22 + expansionLevel * 28) * costOfLivingMult),
  );
}

/** Purchase price to buy a municipal house from the Alcaldía (unlocks €0 rent & private house expansions!) */
export function getHousePurchasePrice(
  b: { typeId: BuildingTypeId; level?: number; expansionLevel?: number },
  costOfLivingMult = 1.0,
): number {
  const def = BUILDING_CATALOG[b.typeId];
  if (!def || def.category !== 'residential') return 0;
  const { areaSqm, expansionLevel } = getHouseInteriorSize(b);
  return Math.round(
    (def.cost * 1.15 + areaSqm * 6.8 + ((b.level ?? 1) - 1) * 550 + expansionLevel * 650) * costOfLivingMult,
  );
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
  floor: 0 | 1 = 0,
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
    if ((existing.floor ?? 0) !== floor) continue;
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
  floor: 0 | 1 = 0,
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
        if (canPlaceFurnitureAt(b, type, cx, cz, rot, undefined, floor).ok) {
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

/**
 * Computes the natural mounted / fused pose when a Baski actively USES an object
 * (e.g., running ON the treadmill belt, lying ON the bed mattress, sitting ON the sofa/gaming chair,
 * soaking IN the jacuzzi water, standing IN the shower cabin).
 * Returns { mounted: false } for objects used while standing cleanly in front of them.
 */
export function getFurnitureMountPose(
  b: FurnishedHouseLike,
  item: { id: string; type: FurnitureType; localX: number; localZ: number; rotation: number },
): {
  mounted: boolean;
  localX: number;
  localZ: number;
  mountY: number;
  faceLocalAngle: number;
} {
  const cos = Math.cos(item.rotation);
  const sin = Math.sin(item.rotation);
  const toHouseLocal = (px: number, pz: number) => ({
    localX: item.localX + px * cos + pz * sin,
    localZ: item.localZ - px * sin + pz * cos,
  });

  switch (item.type) {
    case 'treadmill': {
      // Stand & run directly on top of the treadmill belt facing the console (-Z in item local)
      const pt = toHouseLocal(0, 0.14);
      return { mounted: true, localX: pt.localX, localZ: pt.localZ, mountY: 0.34, faceLocalAngle: item.rotation + Math.PI };
    }
    case 'bed': {
      // Lie horizontally on the mattress with head resting on the pillows (-Z in item local)
      const pt = toHouseLocal(0, 0.72);
      return { mounted: true, localX: pt.localX, localZ: pt.localZ, mountY: 0.74, faceLocalAngle: item.rotation };
    }
    case 'sofa': {
      // Sit naturally on the sofa cushion facing forward (+Z over coffee table)
      const pt = toHouseLocal(0, -0.22);
      return { mounted: true, localX: pt.localX, localZ: pt.localZ, mountY: 0.28, faceLocalAngle: item.rotation };
    }
    case 'gaming_pc': {
      // Sit on the RGB gaming chair facing the dual monitors (-Z)
      const pt = toHouseLocal(0, 0.32);
      return { mounted: true, localX: pt.localX, localZ: pt.localZ, mountY: 0.28, faceLocalAngle: item.rotation + Math.PI };
    }
    case 'dining_table': {
      // Sit on the oak chair facing the table (+X)
      const pt = toHouseLocal(-0.78, 0);
      return { mounted: true, localX: pt.localX, localZ: pt.localZ, mountY: 0.28, faceLocalAngle: item.rotation + Math.PI / 2 };
    }
    case 'jacuzzi': {
      // Relax submerged in the warm bubbling spa water
      const pt = toHouseLocal(0, 0);
      return { mounted: true, localX: pt.localX, localZ: pt.localZ, mountY: 0.36, faceLocalAngle: item.rotation };
    }
    case 'shower': {
      // Step inside the glass spa shower tray
      const pt = toHouseLocal(0, 0);
      return { mounted: true, localX: pt.localX, localZ: pt.localZ, mountY: 0.32, faceLocalAngle: item.rotation };
    }
    default: {
      const stand = getFurnitureInteractionSpot(b, item);
      return {
        mounted: false,
        localX: stand.localX,
        localZ: stand.localZ,
        mountY: 0.24,
        faceLocalAngle: stand.faceLocalAngle,
      };
    }
  }
}

/** Map Sector helpers for expandable Bilbao Valley grid (3x3 sectors, each 27x25 cells) */
export function getSectorKey(sx: number, sz: number): string {
  return `${sx},${sz}`;
}

export function parseSectorKey(key: string): { sx: number; sz: number } {
  const [sxStr, szStr] = key.split(',');
  return { sx: Number(sxStr) || 0, sz: Number(szStr) || 0 };
}

export function normalizeUnlockedSectors(sectors?: string[]): string[] {
  const set = new Set<string>(['0,0']);
  if (Array.isArray(sectors)) {
    for (const key of sectors) {
      if (MAP_SECTORS.some((m) => m.key === key)) set.add(key);
    }
  }
  return Array.from(set);
}

export function getSectorGridBounds(sx: number, sz: number) {
  return {
    minGx: sx * SECTOR_W_CELLS + GRID_MIN_X,
    maxGx: sx * SECTOR_W_CELLS + GRID_MAX_X,
    minGz: sz * SECTOR_D_CELLS + GRID_MIN_Z,
    maxGz: sz * SECTOR_D_CELLS + GRID_MAX_Z,
  };
}

export function isCellInUnlockedSectors(gx: number, gz: number, unlockedSectors?: string[]): boolean {
  const unlocked = normalizeUnlockedSectors(unlockedSectors);
  for (const key of unlocked) {
    const { sx, sz } = parseSectorKey(key);
    const b = getSectorGridBounds(sx, sz);
    if (gx >= b.minGx && gx <= b.maxGx && gz >= b.minGz && gz <= b.maxGz) {
      return true;
    }
  }
  return false;
}

export function isSectorAdjacentToUnlocked(sx: number, sz: number, unlockedSectors?: string[]): boolean {
  const unlocked = new Set(normalizeUnlockedSectors(unlockedSectors));
  if (unlocked.has(getSectorKey(sx, sz))) return false;
  const neighbors = [
    getSectorKey(sx - 1, sz),
    getSectorKey(sx + 1, sz),
    getSectorKey(sx, sz - 1),
    getSectorKey(sx, sz + 1),
  ];
  return neighbors.some((k) => unlocked.has(k));
}

export function getUnlockedWorldBounds(unlockedSectors?: string[]): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  const unlocked = normalizeUnlockedSectors(unlockedSectors);
  let minGx = GRID_MIN_X;
  let maxGx = GRID_MAX_X;
  let minGz = GRID_MIN_Z;
  let maxGz = GRID_MAX_Z;
  for (const key of unlocked) {
    const { sx, sz } = parseSectorKey(key);
    const b = getSectorGridBounds(sx, sz);
    if (b.minGx < minGx) minGx = b.minGx;
    if (b.maxGx > maxGx) maxGx = b.maxGx;
    if (b.minGz < minGz) minGz = b.minGz;
    if (b.maxGz > maxGz) maxGz = b.maxGz;
  }
  return {
    minX: minGx * CELL_SIZE - CELL_SIZE / 2,
    maxX: maxGx * CELL_SIZE + CELL_SIZE / 2,
    minZ: minGz * CELL_SIZE - CELL_SIZE / 2,
    maxZ: maxGz * CELL_SIZE + CELL_SIZE / 2,
  };
}

/** Progressive purchase price per additional map sector */
export function getSectorPurchaseCost(extraSectorCount: number): number {
  return 3200 + Math.max(0, extraSectorCount) * 2200;
}

/** Progressive daily territorial tax paid by City Hall per extra sector (prevents unchecked sprawl!) */
export function getExtraSectorsDailyTax(extraSectorCount: number): number {
  const n = Math.max(0, Math.floor(extraSectorCount));
  if (n <= 0) return 0;
  return Math.round(n * (260 + n * 110));
}

/** Active bridge X world coordinates across La Ría (base bridges + unlocked West/East river sectors) */
export function getActiveBridgeXs(unlockedSectors?: string[]): number[] {
  const unlocked = new Set(normalizeUnlockedSectors(unlockedSectors));
  const xs = [0, 28];
  if (unlocked.has('-1,0')) xs.push(-SECTOR_W_CELLS * CELL_SIZE); // -108m
  if (unlocked.has('1,0')) xs.push(SECTOR_W_CELLS * CELL_SIZE);   // +108m
  return xs;
}

/** Returns actual grid footprint (widthCells x depthCells) accounting for 90°/270° building rotation! */
export function getRotatedFootprint(
  def: { widthCells: number; depthCells: number },
  rotation: 0 | 1 | 2 | 3 = 0,
): { widthCells: number; depthCells: number } {
  if (rotation === 1 || rotation === 3) {
    return { widthCells: def.depthCells, depthCells: def.widthCells };
  }
  return { widthCells: def.widthCells, depthCells: def.depthCells };
}

/** Helper: converts a building's grid top-left + footprint to its exact world center */
export function getBuildingWorldCenter(
  gx: number,
  gz: number,
  widthCells: number,
  depthCells: number,
  rotation: 0 | 1 | 2 | 3 = 0,
): { x: number; z: number } {
  const fp = getRotatedFootprint({ widthCells, depthCells }, rotation);
  return {
    x: (gx + (fp.widthCells - 1) / 2) * CELL_SIZE,
    z: (gz + (fp.depthCells - 1) / 2) * CELL_SIZE,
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
  const fp = getRotatedFootprint({ widthCells, depthCells }, rotation);
  const center = getBuildingWorldCenter(gx, gz, widthCells, depthCells, rotation);
  const halfW = (fp.widthCells * CELL_SIZE) / 2;
  const halfD = (fp.depthCells * CELL_SIZE) / 2;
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

/** Pre-built main town road grid check (extends cleanly into unlocked map sectors!) */
export function isBuiltInRoadCell(gx: number, gz: number, unlockedSectors?: string[]): boolean {
  // Base sector (0,0) avenues & bridges
  if (gx >= GRID_MIN_X && gx <= GRID_MAX_X && gz >= GRID_MIN_Z && gz <= GRID_MAX_Z) {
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
    // Seamless avenue connectors to unlocked adjacent sectors
    const unlocked = new Set(normalizeUnlockedSectors(unlockedSectors));
    if (unlocked.has('-1,0') && gx === -13 && (gz === -1 || gz === -7 || gz === 5)) return true;
    if (unlocked.has('1,0') && gx === 13 && (gz === -1 || gz === -7 || gz === 5)) return true;
    if (unlocked.has('0,-1') && gz === -12 && (gx === -6 || gx === 0 || gx === 7)) return true;
    if (unlocked.has('0,1') && (gz === 11 || gz === 12) && (gx === -6 || gx === 0 || gx === 7)) return true;
    return false;
  }

  // Unlocked expansion sectors (sx, sz)
  if (!unlockedSectors || unlockedSectors.length <= 1) return false;
  for (const key of normalizeUnlockedSectors(unlockedSectors)) {
    if (key === '0,0') continue;
    const { sx, sz } = parseSectorKey(key);
    const b = getSectorGridBounds(sx, sz);
    if (gx < b.minGx || gx > b.maxGx || gz < b.minGz || gz > b.maxGz) continue;

    const cx = sx * SECTOR_W_CELLS;
    const cz = sz * SECTOR_D_CELLS;
    if (sz === 0) {
      // River-row sector (-1,0) or (1,0): continue main riverfront avenues + central bridge over La Ría!
      if (gz === -1 || gz === -7 || gz === 5) return true;
      if (gx === cx && gz >= -11 && gz <= 10) return true;
      if ((gx === cx - 7 || gx === cx + 7) && ((gz >= -11 && gz <= -1) || (gz >= 5 && gz <= 10))) return true;
    } else {
      // North (sz = -1) or South (sz = 1) expansion sector: clean urban avenue cross + ring boulevards
      if (gz === cz - 6 || gz === cz + 6) return true;
      if (gx === cx || gx === cx - 6 || gx === cx + 7) return true;
    }
    return false;
  }

  return false;
}
