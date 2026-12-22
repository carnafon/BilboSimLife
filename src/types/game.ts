export type GameMode = 'life' | 'town' | 'build' | 'interior';

export type BuildingVisionMode = 'auto' | 'cutaway' | 'exterior';

export type TownControlMode = 'ai' | 'admin';

export type BuildingCategory = 'residential' | 'shop' | 'industry' | 'civic' | 'infrastructure';

export type GoodType = 'food' | 'goods' | 'tech' | 'energy';

export type WeatherType = 'sunny' | 'cloudy' | 'rain';

export type GraphicsQuality = 'high' | 'medium' | 'low';

export type SimActivity =
  | 'idle'
  | 'walking'
  | 'sleeping'
  | 'eating'
  | 'showering'
  | 'relaxing'
  | 'working'
  | 'shopping'
  | 'socializing'
  | 'flirting'
  | 'exercising'
  | 'painting'
  | 'playing_music'
  | 'gaming'
  | 'reading'
  | 'coffee'
  | 'tinkering';

export type LifeStage = 'child' | 'teen' | 'adult' | 'elder';

export type RelationshipStatus =
  | 'conocido'
  | 'amigo'
  | 'mejor_amigo'
  | 'pareja'
  | 'casado'
  | 'familia';

export interface RelationshipLink {
  friendship: number; // 0..100
  romance: number;    // 0..100
  status: RelationshipStatus;
}

export interface SimNeeds {
  energy: number;   // 0..100
  hunger: number;   // 0..100
  hygiene: number;  // 0..100
  fun: number;      // 0..100
  social: number;   // 0..100
  comfort: number;  // 0..100
}

export type HairStyle = 'short' | 'bob' | 'bun' | 'wavy' | 'curly' | 'ponytail' | 'buzz';
export type FacialHairStyle = 'none' | 'stubble' | 'beard' | 'mustache';
export type HatStyle = 'none' | 'txapela' | 'cap';
export type GlassesStyle = 'none' | 'classic' | 'sunglasses';
export type TopStyle = 'tshirt' | 'jacket' | 'sweater' | 'shirt';
export type BaskiTrait = 'emprendedor' | 'sociable' | 'creativo' | 'deportista' | 'gourmet';

export interface SimAppearance {
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  accentColor: string;
  heightScale: number;
  hairStyle: HairStyle;
  // Extended Baski Creator attributes (optional for full backwards-compatibility)
  buildScale?: number;
  eyeColor?: string;
  facialHair?: FacialHairStyle;
  hat?: HatStyle;
  hatColor?: string;
  glasses?: GlassesStyle;
  topStyle?: TopStyle;
  shoeColor?: string;
}

export interface BaskiCustomProfile {
  name: string;
  age: number;
  roleTitle: string;
  trait: BaskiTrait;
  appearance: SimAppearance;
}

export type SkillKey = 'logic' | 'fitness' | 'mechanics' | 'culinary' | 'charisma' | 'commerce';

export interface SimSkills {
  culinary: number;     // 0..10 (Cocina)
  commerce: number;     // 0..10 (Comercio)
  engineering: number;  // 0..10 (alias legacy de Mecánica)
  charisma: number;     // 0..10 (Carisma)
  logic?: number;       // 0..10 (Lógica)
  fitness?: number;     // 0..10 (Físico)
  mechanics?: number;   // 0..10 (Mecánica)
}

export interface Sim {
  id: string;
  name: string;
  roleTitle: string;
  age: number;
  isPlayable: boolean;
  wallet: number;
  homeBuildingId: string | null;
  workBuildingId: string | null;
  salaryPerShift: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  facing: number;
  currentBuildingId: string | null;
  activity: SimActivity;
  activityLabel: string;
  activityTimer: number;
  needs: SimNeeds;
  skills: SimSkills;
  appearance: SimAppearance;
  trait?: BaskiTrait;
  relationships: Record<string, number>; // legacy friendship score 0..100
  socialLinks?: Record<string, RelationshipLink>; // full friendship + romance + status
  lifeStage?: LifeStage;
  ageProgress?: number; // 0..1 fraction toward next birthday
  maxLifespan?: number; // natural base lifespan in years (extended by Físico skill)
  originalHairColor?: string; // saved so hair grays gradually with age
  spouseId?: string | null;
  parentIds?: string[];
  childrenIds?: string[];
  thought: string;
  mood: number; // computed 0..100
  autonomous: boolean;
  insideHomeSlot?: string; // furniture slot id when visible inside building
  mountY?: number; // vertical mount offset when fused onto an object (bed, treadmill, sofa, jacuzzi...)
  mountedFurnitureType?: FurnitureType | null;
  ownerPlayerId?: string;
  ownerPlayerName?: string;
  ownerColor?: string;
}

export type FurnitureCategory = 'descanso' | 'cocina_bano' | 'ocio' | 'lujo';

export type FurnitureType =
  | 'bed'
  | 'crib'
  | 'sofa'
  | 'kitchen'
  | 'coffee_bar'
  | 'shower'
  | 'jacuzzi'
  | 'tv_desk'
  | 'gaming_pc'
  | 'dining_table'
  | 'bookshelf'
  | 'easel'
  | 'guitar'
  | 'treadmill'
  | 'workbench'
  | 'fireplace'
  | 'plant';

export interface FurnitureItem {
  id: string;
  type: FurnitureType;
  /** Local coordinates inside the home interior (-3..+3) */
  localX: number;
  localZ: number;
  rotation: number;
}

export interface FurnitureCatalogItem {
  type: FurnitureType;
  name: string;
  actionLabel: string;
  category: FurnitureCategory;
  description: string;
  cost: number;
  comfortBonus: number;
  needRestored: keyof SimNeeds;
  restoreRate: number;
  activity: SimActivity;
  color: string;
  /** Physical footprint width in meters (X axis at rotation 0) */
  footprintW: number;
  /** Physical footprint depth in meters (Z axis at rotation 0) */
  footprintD: number;
  /** Optional skill trained while using this object */
  trainsSkill?: SkillKey;
}

export type BuildingTypeId =
  | 'basque_townhouse'
  | 'apartment_block'
  | 'modern_villa'
  | 'bakery_cafe'
  | 'supermarket'
  | 'pintxos_bar'
  | 'tech_home_shop'
  | 'agro_mill'
  | 'craft_workshop'
  | 'tech_factory'
  | 'solar_plant'
  | 'logistics_hub'
  | 'plaza_park'
  | 'road_tile';

export interface BuildingDefinition {
  typeId: BuildingTypeId;
  name: string;
  shortDesc: string;
  category: BuildingCategory;
  cost: number;
  upkeepPerDay: number;
  widthCells: number;
  depthCells: number;
  residentCapacity: number;
  workerSlots: number;
  powerDelta: number; // positive = generates kW, negative = consumes kW
  produces?: GoodType;
  productionRatePerHour?: number;
  consumes?: GoodType[];
  sells?: GoodType[];
  basePrice?: number;
  maxStock: number;
  accentColor: string;
  hasInterior?: boolean;
  /** Which need visiting Sims primarily satisfy here */
  visitorNeedBoost?: Partial<SimNeeds>;
}

export interface Building {
  id: string;
  typeId: BuildingTypeId;
  name: string;
  gx: number;
  gz: number;
  rotation: 0 | 1 | 2 | 3; // 0: South (+z), 1: East (+x), 2: North (-z), 3: West (-x)
  level: number; // 1..3
  /** Optional residential floorplan expansion tier (0..3) */
  expansionLevel?: number;
  stock: Record<GoodType, number>;
  priceMultiplier: number; // 0.7..1.5 for shops
  hiredNpcWorkers: number;
  revenueToday: number;
  revenueTotal: number;
  salesToday: number;
  condition: number; // 0..100
  furniture: FurnitureItem[];
  isOpen: boolean;
  builtBy?: string;
}

export interface DeliveryJob {
  id: string;
  fromBuildingId: string;
  toBuildingId: string;
  good: GoodType;
  amount: number;
  progress: number; // 0..1
  waypoints: Array<{ x: number; z: number }>;
  color: string;
}

export interface EconomySnapshot {
  day: number;
  treasury: number;
  dailyShopRevenue: number;
  dailyIndustryRevenue: number;
  dailyTaxIncome: number;
  dailyUpkeep: number;
  population: number;
  happiness: number;
}

export interface GameNotification {
  id: string;
  timestamp: number;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'economy';
}

export interface FloatingPopup {
  id: string;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  createdAt: number;
}

export interface MemorialRecord {
  id: string;
  name: string;
  ageAtDeath: number;
  diedOnDay: number;
  roleTitle: string;
  cause: 'vejez';
  ownerPlayerId?: string;
}

export interface GameStateData {
  version: number;
  townName: string;
  day: number;
  timeOfDay: number; // 0..24 hours (e.g. 9.5 = 09:30)
  treasury: number;
  taxRate: number; // 0.05..0.25
  weather: WeatherType;
  buildings: Building[];
  sims: Sim[];
  deliveries: DeliveryJob[];
  townStorage: Record<GoodType, number>;
  economyHistory: EconomySnapshot[];
  /** Town governance: autonomous AI Mayor by default unless a human Admin takes over */
  townControlMode?: TownControlMode;
  townAdminName?: string | null;
  /** Unlocked map grid sectors ("sx,sz"), starting with ["0,0"] */
  unlockedSectors?: string[];
  /** Baskis who passed away of old age in this town */
  memorials?: MemorialRecord[];
  dailyStats: {
    shopRevenue: number;
    industryExportRevenue: number;
    taxIncome: number;
    baskiTaxIncome?: number;
    sectorTaxPaid?: number;
    upkeepPaid: number;
    itemsSold: number;
    goodsProduced: number;
  };
}
