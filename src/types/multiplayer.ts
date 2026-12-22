import {
  ArchElementKind,
  BaskiCustomProfile,
  BuildingTypeId,
  FloatingPopup,
  FloorMaterialId,
  FurnitureType,
  GameStateData,
  MunicipalPolicies,
  PetSpecies,
  SeasonType,
  TownControlMode,
  VehicleType,
  WallPaintId,
  WeatherType,
} from './game';

export interface PublicUserAccount {
  id: string;
  email: string;
  displayName: string;
  provider: 'email' | 'google';
  avatarColor: string;
  avatarPicture: string | null;
  baski: BaskiCustomProfile;
  createdAt: string;
}

export interface OnlinePlayer {
  playerId: string;
  socketId: string;
  name: string;
  color: string;
  ownedSimId: string | null;
  joinedAt: number;
  cursorX?: number;
  cursorZ?: number;
  activeZone?: string;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface PersistentServerMeta {
  id: string;
  name: string;
  description: string;
  creatorName: string;
  hasPassword: boolean;
  alwaysRunning: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServerSummary extends PersistentServerMeta {
  onlineCount: number;
  onlinePlayers: Array<{ name: string; color: string }>;
  day: number;
  timeOfDay: number;
  treasury: number;
  population: number;
  buildingCount: number;
  weather: WeatherType;
}

export type ClientAction =
  | { type: 'placeBuilding'; typeId: BuildingTypeId; gx: number; gz: number; rotation: 0 | 1 | 2 | 3 }
  | { type: 'upgradeBuilding'; buildingId: string }
  | { type: 'expandHouse'; buildingId: string; payerSimId?: string }
  | { type: 'buyHouse'; buildingId: string; simId?: string }
  | { type: 'demolishBuilding'; buildingId: string }
  | { type: 'setShopPriceMultiplier'; buildingId: string; mult: number }
  | { type: 'adjustNpcWorkers'; buildingId: string; delta: number }
  | { type: 'toggleBuildingOpen'; buildingId: string }
  | {
      type: 'buyFurniture';
      buildingId: string;
      furnitureType: FurnitureType;
      localX?: number;
      localZ?: number;
      rotation?: number;
      floor?: 0 | 1;
      payerSimId?: string;
    }
  | {
      type: 'moveFurniture';
      buildingId: string;
      furnitureId: string;
      localX: number;
      localZ: number;
      rotation: number;
      floor?: 0 | 1;
    }
  | { type: 'removeFurniture'; buildingId: string; furnitureId: string; payerSimId?: string }
  | {
      type: 'placeArchElement';
      buildingId: string;
      kind: ArchElementKind;
      localX: number;
      localZ: number;
      rotation: number;
      floor?: 0 | 1;
      payerSimId?: string;
    }
  | { type: 'removeArchElement'; buildingId: string; elementId: string; payerSimId?: string }
  | {
      type: 'customizeHouse';
      buildingId: string;
      floorMaterial?: FloorMaterialId;
      wallPaint?: WallPaintId;
      payerSimId?: string;
    }
  | { type: 'buildSecondFloor'; buildingId: string; payerSimId?: string }
  | { type: 'adoptPet'; simId: string; species: PetSpecies; name: string; breedColor: string }
  | { type: 'carePet'; simId: string; petId: string; care: 'feed' | 'walk' | 'play' }
  | { type: 'buyVehicle'; simId: string; vehicle: VehicleType }
  | { type: 'useMetro'; simId: string; targetStationId: string }
  | {
      type: 'hostParty';
      buildingId: string;
      hostSimId: string;
      theme: 'cena' | 'cumpleanos' | 'fiesta';
      guestSimIds: string[];
    }
  | { type: 'buyBusiness'; buildingId: string; simId?: string }
  | { type: 'hireBusinessBaski'; buildingId: string; targetSimId: string; fire?: boolean }
  | { type: 'visitHospital'; simId: string; hospitalBuildingId?: string }
  | { type: 'setSeasonOverride'; season: SeasonType | null }
  | { type: 'spawnNewSim'; homeBuildingId: string; customBaski?: BaskiCustomProfile }
  | { type: 'createPlayerBaski'; baski: BaskiCustomProfile; homeBuildingId?: string }
  | { type: 'updateBaski'; simId: string; baski: BaskiCustomProfile }
  | { type: 'commandSimMove'; simId: string; worldX: number; worldZ: number; insideBuildingId?: string | null }
  | {
      type: 'commandSimAtBuilding';
      simId: string;
      buildingId: string;
      preferredAction?: 'sleep' | 'eat' | 'shower' | 'relax' | 'work' | 'shop' | 'socialize';
    }
  | { type: 'commandSimSocialize'; simId: string; targetSimId: string }
  | {
      type: 'socialInteract';
      simId: string;
      targetSimId: string;
      interaction: 'chat' | 'joke' | 'flirt' | 'date' | 'marry' | 'have_baby';
    }
  | {
      type: 'useFurniture';
      simId: string;
      buildingId: string;
      furnitureId: string;
    }
  | { type: 'assignSimHome'; simId: string; buildingId: string }
  | { type: 'assignSimJob'; simId: string; buildingId: string }
  | { type: 'claimMilestone'; simId: string; milestoneId: string }
  | { type: 'toggleSimAutonomous'; simId: string }
  | { type: 'setWeather'; weather: WeatherType }
  | { type: 'setTimeOfDay'; hour: number }
  | { type: 'setSimSpeed'; speed: 0 | 1 | 2 | 4 }
  | { type: 'setTaxRate'; rate: number }
  | { type: 'setTownControlMode'; mode: TownControlMode }
  | { type: 'unlockMapSector'; sx: number; sz: number }
  | { type: 'togglePolicy'; policy: keyof MunicipalPolicies }
  | { type: 'municipalLoan'; mode: 'borrow' | 'repay'; amount: number }
  | {
      type: 'baskiFinance';
      simId: string;
      operation: 'deposit_savings' | 'withdraw_savings' | 'buy_stock' | 'sell_stock';
      amount: number;
    };

export interface RoomJoinedPayload {
  server: PersistentServerMeta;
  state: GameStateData;
  simSpeed: 0 | 1 | 2 | 4;
  worldRevision: number;
  players: OnlinePlayer[];
  chat: ChatMessage[];
  yourPlayerId: string;
  yourSimId: string | null;
}

export interface WorldSyncPayload {
  state: GameStateData;
  simSpeed: 0 | 1 | 2 | 4;
  worldRevision: number;
  players: OnlinePlayer[];
  popups: FloatingPopup[];
}
