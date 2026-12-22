export type GameMode = 'life' | 'town' | 'build' | 'interior';

export type BuildingVisionMode = 'auto' | 'cutaway' | 'exterior';

export type TownControlMode = 'ai' | 'admin';

export type BuildingCategory = 'residential' | 'shop' | 'industry' | 'civic' | 'infrastructure';

export type GoodType = 'food' | 'goods' | 'tech' | 'energy';

export type WeatherType = 'sunny' | 'cloudy' | 'rain';

export type SeasonType = 'spring' | 'summer' | 'autumn' | 'winter';

export type FloorMaterialId = 'parquet' | 'hidraulica' | 'marmol' | 'microcemento' | 'terracota';

export type WallPaintId =
  | 'crema'
  | 'blanco'
  | 'ladrillo'
  | 'azul_ria'
  | 'terracota'
  | 'verde_salvia'
  | 'grafito';

export type VehicleType = 'none' | 'bike' | 'scooter' | 'ev_car';

export type PetSpecies = 'dog' | 'cat';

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
  | 'tinkering'
  | 'gardening'
  | 'at_school'
  | 'waiting_bus'
  | 'riding_bus'
  | 'partying'
  | 'visiting_hospital';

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

export type SkillKey =
  | 'logic'
  | 'fitness'
  | 'mechanics'
  | 'culinary'
  | 'charisma'
  | 'commerce'
  | 'creativity'
  | 'music'
  | 'gardening'
  | 'technology';

export interface SimSkills {
  culinary: number;     // 0..10 (Cocina)
  commerce: number;     // 0..10 (Comercio)
  engineering: number;  // 0..10 (alias legacy de Mecánica)
  charisma: number;     // 0..10 (Carisma)
  logic?: number;       // 0..10 (Lógica)
  fitness?: number;     // 0..10 (Físico)
  mechanics?: number;   // 0..10 (Mecánica)
  creativity?: number;  // 0..10 (Creatividad)
  music?: number;       // 0..10 (Música)
  gardening?: number;   // 0..10 (Jardinería)
  technology?: number;  // 0..10 (Tecnología)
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
  /** True while this Baski student is seated inside the 3D school bus */
  ridingSchoolBus?: boolean;
  /** Critical-need danger accumulators (in-game hours spent at critical thresholds) */
  starvationHours?: number;
  exhaustionHours?: number;
  neglectHours?: number;
  vitalDanger?: 'hunger' | 'energy' | 'neglect' | null;
  /** In-game day of last child birth (prevents rapid duplicate births for AI couples) */
  lastBabyDay?: number;
  /** Personal bank savings earning daily interest */
  bankSavings?: number;
  /** Shares owned in the local Índice BilboSim stock market */
  stockShares?: number;
  /** Career promotion tier earned via skill training (0..4) */
  careerRank?: number;
  /** IDs of claimed life aspirations/milestones */
  claimedMilestones?: string[];
  /** Personal transport owned by this Baski (speeds up outdoor commuting & rendered in 3D) */
  ownedVehicle?: VehicleType;
  /** Active illness that can be cured at the Hospital */
  illness?: { name: string; severity: number } | null;
  /** Floor index when standing inside a 2-story home (0 = ground, 1 = 2nd floor) */
  currentFloor?: 0 | 1;
  ownerPlayerId?: string;
  ownerPlayerName?: string;
  ownerColor?: string;
}

export interface PetItem {
  id: string;
  name: string;
  species: PetSpecies;
  breedColor: string;
  ownerSimId: string;
  homeBuildingId: string | null;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  facing: number;
  happiness: number; // 0..100
  hunger: number; // 0..100
  energy: number; // 0..100
  moodLabel: string;
  lastWalkDay?: number;
}

export interface HouseParty {
  id: string;
  hostSimId: string;
  hostName: string;
  buildingId: string;
  buildingName: string;
  theme: 'cena' | 'cumpleanos' | 'fiesta';
  guestSimIds: string[];
  startedDay: number;
  endsAtHour: number;
}

export interface EmergencyVehicleState {
  id: string;
  kind: 'fire_truck' | 'police_car';
  stationBuildingId: string;
  x: number;
  z: number;
  yaw: number;
  flashing: boolean;
  sprayingWater: boolean;
  targetX: number;
  targetZ: number;
  waypoints: Array<{ x: number; z: number }>;
  segmentProgress: number;
  activeTimer: number;
  missionLabel: string;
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
  | 'floor_lamp'
  | 'ceiling_lamp'
  | 'plant';

export interface FurnitureItem {
  id: string;
  type: FurnitureType;
  /** Local coordinates inside the home interior */
  localX: number;
  localZ: number;
  rotation: number;
  /** Floor index inside 2-story homes (0 = Planta Baja, 1 = 2ª Planta) */
  floor?: 0 | 1;
}

export type ArchElementKind = 'wall' | 'door' | 'window' | 'arch' | 'pillar';

export interface ArchElementItem {
  id: string;
  kind: ArchElementKind;
  localX: number;
  localZ: number;
  rotation: number; // radians: 0, PI/2, PI, 3*PI/2
  /** Floor index inside 2-story homes (0 = Planta Baja, 1 = 2ª Planta) */
  floor?: 0 | 1;
}

export interface ArchCatalogItem {
  kind: ArchElementKind;
  name: string;
  description: string;
  cost: number;
  width: number;
  thickness: number;
  passable: boolean;
  icon: string;
  accentColor: string;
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
  | 'basque_caserio'
  | 'studio_loft'
  | 'luxury_chalet'
  | 'bakery_cafe'
  | 'supermarket'
  | 'pintxos_bar'
  | 'tech_home_shop'
  | 'fashion_boutique'
  | 'bookstore_cafe'
  | 'pharmacy_wellness'
  | 'cinema_arcade'
  | 'agro_mill'
  | 'craft_workshop'
  | 'tech_factory'
  | 'txakoli_winery'
  | 'shipyard_metal'
  | 'recycling_ecopark'
  | 'solar_plant'
  | 'wind_turbine_park'
  | 'logistics_hub'
  | 'plaza_park'
  | 'school'
  | 'metro_station'
  | 'hospital'
  | 'fire_station'
  | 'police_station'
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
  /** Custom interior walls, doors, windows, arches and pillars built by players inside residential homes */
  archElements?: ArchElementItem[];
  /** Custom floor & wall interior finishes */
  floorMaterial?: FloorMaterialId;
  wallPaint?: WallPaintId;
  /** Whether an owned residential house has built a walkable 2nd floor with oak staircase */
  hasSecondFloor?: boolean;
  isOpen: boolean;
  builtBy?: string;
  /** Private owner Baski ID (for owned houses OR player-owned shops/factories); null/undefined means municipal Alcaldía */
  ownerSimId?: string | null;
  ownerName?: string | null;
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

export type DeathCause =
  | 'vejez'
  | 'inanicion'
  | 'agotamiento'
  | 'colapso_vital'
  | 'rayo'
  | 'meteorito'
  | 'electrocucion'
  | 'incendio'
  | 'accidente';

export type EconomicCycle = 'auge' | 'estable' | 'inflacion' | 'recesion';

export interface MunicipalPolicies {
  educationGrant: boolean;
  industrySubsidy: boolean;
  commercePromo: boolean;
  greenEnergyBonus: boolean;
}

export interface TownEconomyState {
  cycle: EconomicCycle;
  cycleDaysLeft: number;
  inflationRate: number;
  costOfLivingMult: number;
  marketPrices: Record<GoodType, number>;
  loanBalance: number;
  loanInterestRate: number;
  policies: MunicipalPolicies;
  bilboIndexPrice: number;
  bilboIndexChangePct: number;
}

export interface WorldHazardEffect {
  id: string;
  kind: 'lightning' | 'meteor' | 'fire' | 'electric_shock';
  x: number;
  z: number;
  createdAt: number;
  durationMs: number;
}

export interface MemorialRecord {
  id: string;
  name: string;
  ageAtDeath: number;
  diedOnDay: number;
  roleTitle: string;
  cause: DeathCause;
  ownerPlayerId?: string;
}

export type SchoolBusPhase =
  | 'parked'
  | 'pickup_drive'
  | 'pickup_wait'
  | 'to_school'
  | 'dropoff_drive'
  | 'dropoff_wait'
  | 'returning';

export interface SchoolBusStop {
  buildingId: string;
  buildingName: string;
  x: number;
  z: number;
  studentIds: string[];
}

export interface SchoolBusState {
  active: boolean;
  schoolBuildingId: string | null;
  phase: SchoolBusPhase;
  x: number;
  z: number;
  yaw: number;
  flashingLights: boolean;
  currentStopBuildingId: string | null;
  currentStopName: string | null;
  passengerIds: string[];
  stops: SchoolBusStop[];
  waypoints: Array<{ x: number; z: number }>;
  segmentProgress: number;
  waitTimer: number;
  lastMorningDay: number;
  lastAfternoonDay: number;
}

export interface ChronicleEvent {
  id: string;
  day: number;
  timeOfDay: number;
  icon: string;
  title: string;
  message: string;
  tone: 'life' | 'economy' | 'hazard' | 'career' | 'town';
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
  /** Baskis who passed away (old age or critical needs) in this town */
  memorials?: MemorialRecord[];
  /** Synchronized 3D school bus picking up and dropping off children house-by-house */
  schoolBus?: SchoolBusState;
  /** Deep town macroeconomic engine (cycles, dynamic prices, policies, loans, stock index) */
  economy?: TownEconomyState;
  /** Ephemeral 3D visual effects for lethal/dramatic random events (lightning, meteor, fire, shock) */
  hazardEffects?: WorldHazardEffect[];
  /** Persistent town history log (births, weddings, promotions, house purchases, cycles, hazards) */
  chronicle?: ChronicleEvent[];
  /** Optional season override (otherwise cycles automatically every 5 in-game days) */
  seasonOverride?: SeasonType | null;
  /** Adoptable 3D pets (dogs & cats) living in homes and strolling parks */
  pets?: PetItem[];
  /** Active multiplayer/neighbor house parties & dinners */
  activeParties?: HouseParty[];
  /** Dispatched 3D emergency vehicles (Fire Trucks & Police Patrols) */
  emergencyVehicles?: EmergencyVehicleState[];
  /** Municipal public safety index (0..100), boosted by Police Station */
  townSafetyScore?: number;
  dailyStats: {
    shopRevenue: number;
    industryExportRevenue: number;
    taxIncome: number;
    baskiTaxIncome?: number;
    rentIncome?: number;
    sectorTaxPaid?: number;
    policyCostPaid?: number;
    loanInterestPaid?: number;
    upkeepPaid: number;
    itemsSold: number;
    goodsProduced: number;
  };
}
