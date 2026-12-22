import { create } from 'zustand';
import {
  ArchElementKind,
  BaskiCustomProfile,
  BuildingTypeId,
  BuildingVisionMode,
  FloatingPopup,
  FloorMaterialId,
  FurnitureType,
  GameMode,
  GameNotification,
  GameStateData,
  GraphicsQuality,
  MunicipalPolicies,
  PetSpecies,
  SeasonType,
  TownControlMode,
  VehicleType,
  WallPaintId,
  WeatherType,
} from '../types/game';
import {
  ChatMessage,
  ClientAction,
  OnlinePlayer,
  PersistentServerMeta,
  PublicUserAccount,
  RoomJoinedPayload,
  ServerSummary,
  WorldSyncPayload,
} from '../types/multiplayer';
import {
  BUILDING_CATALOG,
  canPlaceFurnitureAt,
  getBuildingWorldCenter,
  getHouseInteriorSize,
} from '../data/catalog';
import { createInitialGameState } from '../data/initialWorld';
import { AuthoritativeWorldSim, computePowerSummaryShared } from '../engine/simulationCore';
import { soundManager } from '../engine/audio';
import {
  PlayerProfile,
  loadOrCreatePlayerProfile,
  mpClient,
  savePlayerProfile,
} from '../multiplayer/mpClient';
import {
  apiLogin,
  apiLoginWithGoogle,
  apiRegister,
  apiSaveAccountBaski,
  fetchAuthConfig,
  fetchCurrentUser,
  loadLocalBaski,
  loadStoredToken,
  saveLocalBaski,
  saveStoredToken,
} from '../multiplayer/authClient';

const STORAGE_PREFIX = 'bilbosimlife_save_v1_';
const AUTOSAVE_KEY = `${STORAGE_PREFIX}autosave`;

let uidCounter = 1;
const makeId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${uidCounter++}`;

export const computePowerSummary = computePowerSummaryShared;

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

export interface PendingBuildPlacement {
  typeId: BuildingTypeId;
  gx: number;
  gz: number;
  ok: boolean;
  reason?: string;
}

export interface PendingFurniturePlacement {
  buildingId: string;
  type: FurnitureType;
  localX: number;
  localZ: number;
  ok: boolean;
  reason?: string;
  movingFurnitureId?: string;
}

function detectTouchControlsDefault(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth < 1024
  );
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
    // fallback to fresh starter town
  }
  return createInitialGameState();
}

function cloneState(s: GameStateData): GameStateData {
  return {
    ...s,
    townControlMode: s.townControlMode ?? 'ai',
    townAdminName: s.townAdminName ?? null,
    unlockedSectors: [...(s.unlockedSectors ?? ['0,0'])],
    memorials: [...(s.memorials ?? [])],
    schoolBus: s.schoolBus
      ? {
          ...s.schoolBus,
          passengerIds: [...s.schoolBus.passengerIds],
          stops: s.schoolBus.stops.map((st) => ({ ...st, studentIds: [...st.studentIds] })),
          waypoints: s.schoolBus.waypoints.map((w) => ({ ...w })),
        }
      : undefined,
    economy: s.economy
      ? {
          ...s.economy,
          marketPrices: { ...s.economy.marketPrices },
          policies: { ...s.economy.policies },
        }
      : undefined,
    hazardEffects: [...(s.hazardEffects ?? [])],
    chronicle: [...(s.chronicle ?? [])],
    seasonOverride: s.seasonOverride ?? null,
    pets: (s.pets ?? []).map((p) => ({ ...p })),
    activeParties: (s.activeParties ?? []).map((pt) => ({ ...pt, guestSimIds: [...pt.guestSimIds] })),
    emergencyVehicles: (s.emergencyVehicles ?? []).map((ev) => ({
      ...ev,
      waypoints: ev.waypoints.map((w) => ({ ...w })),
    })),
    townSafetyScore: s.townSafetyScore ?? 85,
    buildings: s.buildings.map((b) => ({
      ...b,
      stock: { ...b.stock },
      furniture: [...b.furniture],
      archElements: [...(b.archElements ?? [])],
    })),
    sims: s.sims.map((sim) => ({
      ...sim,
      needs: { ...sim.needs },
      skills: { ...sim.skills },
      relationships: { ...sim.relationships },
      claimedMilestones: [...(sim.claimedMilestones ?? [])],
      illness: sim.illness ? { ...sim.illness } : null,
    })),
    deliveries: s.deliveries.map((d) => ({ ...d })),
    townStorage: { ...s.townStorage },
    economyHistory: [...s.economyHistory],
    dailyStats: { ...s.dailyStats },
  };
}

const initialProfile = loadOrCreatePlayerProfile();
const initialLocalBaski = loadLocalBaski(initialProfile.name);

function initSoloEngineWithOwner(
  rawState: GameStateData,
  profile: PlayerProfile,
  baski: BaskiCustomProfile,
  autoSpawnIfMissing = true,
): { engine: AuthoritativeWorldSim; ownedSimId: string | null } {
  const engine = new AuthoritativeWorldSim(rawState);
  let owned = engine.state.sims.find((s) => s.ownerPlayerId === profile.playerId) ?? null;
  if (!owned && autoSpawnIfMissing) {
    // Only auto-spawn if this player doesn't already have a deceased Baski waiting for manual recreation
    const hadDeceased = (engine.state.memorials ?? []).some((m) => m.ownerPlayerId === profile.playerId);
    if (!hadDeceased) {
      owned = engine.ensurePlayerSim(profile.playerId, baski.name || profile.name, profile.color, baski);
    }
  }
  return { engine, ownedSimId: owned?.id ?? null };
}

const bootedSolo = initSoloEngineWithOwner(loadInitialOrAutosave(), initialProfile, initialLocalBaski, true);
let soloEngine = bootedSolo.engine;
let lastSoloWorldRevision = soloEngine.worldRevision;
let lastSoloUiFlushAt = 0;
let soloPendingPopups: FloatingPopup[] = [];
let soloPendingAnnouncements: Array<{ title: string; message: string; tone: GameNotification['tone'] }> = [];
let cameraReqCounter = 1;
let mpInitialized = false;

export interface GameStore extends GameStateData {
  // UI & Runtime state
  mode: GameMode;
  buildingVision: BuildingVisionMode;
  simSpeed: 0 | 1 | 2 | 4;
  selectedSimId: string | null;
  selectedBuildingId: string | null;
  interiorBuildingId: string | null;
  activeInteriorFloor: 0 | 1;
  buildToolType: BuildingTypeId | null;
  buildRotation: 0 | 1 | 2 | 3;
  pendingBuildPlacement: PendingBuildPlacement | null;
  furnitureToolType: FurnitureType | null;
  archToolKind: ArchElementKind | null;
  furnitureRotation: 0 | 1 | 2 | 3;
  furnitureMoveMode: boolean;
  movingFurnitureId: string | null;
  pendingFurniturePlacement: PendingFurniturePlacement | null;
  followSelectedSim: boolean;
  touchControlsVisible: boolean;
  touchDragMode: 'pan' | 'orbit';
  graphicsQuality: GraphicsQuality;
  soundEnabled: boolean;
  ambienceEnabled: boolean;
  showEconomyModal: boolean;
  showSaveModal: boolean;
  showServerModal: boolean;
  showAuthModal: boolean;
  showSocialModal: boolean;
  showSkillsModal: boolean;
  showMapModal: boolean;
  showAspirationsModal: boolean;
  showChronicleModal: boolean;
  showLifestyleModal: boolean;
  showMiniMap: boolean;
  photoMode: boolean;
  showBaskiCreator: boolean;
  baskiCreatorMode: 'account' | 'edit_sim' | 'spawn';
  baskiCreatorTargetSimId: string | null;
  baskiCreatorSpawnHomeId: string | null;
  showWelcome: boolean;
  notifications: GameNotification[];
  popups: FloatingPopup[];
  cameraRequest: CameraRequest | null;
  worldRevision: number;

  // User Accounts & Custom Baski
  authUser: PublicUserAccount | null;
  authToken: string | null;
  googleClientId: string | null;
  customBaski: BaskiCustomProfile;

  // Multiplayer & Persistent Server state
  mpProfile: PlayerProfile;
  mpSocketOnline: boolean;
  mpPingMs: number;
  mpStorageKind: string;
  mpServerList: ServerSummary[];
  mpConnectedServer: PersistentServerMeta | null;
  mpPlayers: OnlinePlayer[];
  mpChat: ChatMessage[];
  mpYourSimId: string | null;

  // UI & Camera actions
  setMode: (mode: GameMode) => void;
  setBuildingVision: (vision: BuildingVisionMode) => void;
  setSimSpeed: (speed: 0 | 1 | 2 | 4) => void;
  selectSim: (simId: string | null, focusCamera?: boolean) => void;
  selectBuilding: (buildingId: string | null, focusCamera?: boolean) => void;
  enterInterior: (buildingId: string) => void;
  exitInterior: () => void;
  setActiveInteriorFloor: (floor: 0 | 1) => void;
  setBuildTool: (typeId: BuildingTypeId | null) => void;
  rotateBuildTool: () => void;
  setPendingBuildPlacement: (pending: PendingBuildPlacement | null) => void;
  confirmPendingBuildPlacement: () => boolean;
  setFurnitureTool: (type: FurnitureType | null) => void;
  setArchTool: (kind: ArchElementKind | null) => void;
  setFurnitureMoveMode: (active: boolean) => void;
  startMovingFurniture: (buildingId: string, furnitureId: string) => void;
  cancelMovingFurniture: () => void;
  rotateFurnitureTool: () => void;
  setPendingFurniturePlacement: (pending: PendingFurniturePlacement | null) => void;
  confirmPendingFurniturePlacement: () => boolean;
  setFollowSelectedSim: (follow: boolean) => void;
  setTouchControlsVisible: (visible: boolean) => void;
  setTouchDragMode: (mode: 'pan' | 'orbit') => void;
  setGraphicsQuality: (q: GraphicsQuality) => void;
  toggleSound: () => void;
  toggleAmbience: () => void;
  setWeather: (w: WeatherType) => void;
  setSeasonOverride: (season: SeasonType | null) => void;
  setTimeOfDay: (hour: number) => void;
  setTaxRate: (rate: number) => void;
  setShowEconomyModal: (open: boolean) => void;
  setShowSaveModal: (open: boolean) => void;
  setShowServerModal: (open: boolean) => void;
  setShowAuthModal: (open: boolean) => void;
  setShowSocialModal: (open: boolean) => void;
  setShowSkillsModal: (open: boolean) => void;
  setShowMapModal: (open: boolean) => void;
  setShowAspirationsModal: (open: boolean) => void;
  setShowChronicleModal: (open: boolean) => void;
  setShowLifestyleModal: (open: boolean) => void;
  setShowMiniMap: (open: boolean) => void;
  setPhotoMode: (active: boolean) => void;
  openBaskiCreator: (opts?: { mode?: 'account' | 'edit_sim' | 'spawn'; simId?: string; homeBuildingId?: string }) => void;
  closeBaskiCreator: () => void;
  dismissWelcome: () => void;
  requestCameraFocus: (x: number, z: number, distance?: number, polar?: number) => void;

  // Accounts & Custom Baski actions
  initAuth: () => Promise<void>;
  registerAccount: (opts: { email: string; password: string; displayName: string }) => Promise<{ ok: boolean; error?: string }>;
  loginAccount: (opts: { email: string; password: string }) => Promise<{ ok: boolean; error?: string }>;
  loginWithGoogle: (credential: string) => Promise<{ ok: boolean; isNew?: boolean; error?: string }>;
  logoutAccount: () => void;
  saveCustomBaski: (baski: BaskiCustomProfile) => Promise<void>;

  // Gameplay actions (automatically solo OR server-authoritative multiplayer!)
  canPlaceBuilding: (typeId: BuildingTypeId, gx: number, gz: number, rotation?: 0 | 1 | 2 | 3) => { ok: boolean; reason?: string };
  placeBuilding: (typeId: BuildingTypeId, gx: number, gz: number, rotation?: 0 | 1 | 2 | 3) => boolean;
  upgradeBuilding: (buildingId: string) => boolean;
  expandHouse: (buildingId: string) => boolean;
  buyHouse: (buildingId: string) => boolean;
  demolishBuilding: (buildingId: string) => void;
  setShopPriceMultiplier: (buildingId: string, mult: number) => void;
  adjustNpcWorkers: (buildingId: string, delta: number) => void;
  toggleBuildingOpen: (buildingId: string) => void;
  buyFurniture: (buildingId: string, type: FurnitureType, localX?: number, localZ?: number, rotation?: number) => boolean;
  moveFurniture: (buildingId: string, furnitureId: string, localX: number, localZ: number, rotation: number) => boolean;
  removeFurniture: (buildingId: string, furnitureId: string) => void;
  placeArchElement: (buildingId: string, kind: ArchElementKind, localX: number, localZ: number, rotation: number) => boolean;
  removeArchElement: (buildingId: string, elementId: string) => void;
  customizeHouse: (buildingId: string, opts: { floorMaterial?: FloorMaterialId; wallPaint?: WallPaintId }) => boolean;
  buildSecondFloor: (buildingId: string) => boolean;
  adoptPet: (simId: string, species: PetSpecies, name: string, breedColor: string) => boolean;
  carePet: (simId: string, petId: string, care: 'feed' | 'walk' | 'play') => boolean;
  buyVehicle: (simId: string, vehicle: VehicleType) => boolean;
  useMetro: (simId: string, targetStationId: string) => boolean;
  hostParty: (buildingId: string, hostSimId: string, theme: 'cena' | 'cumpleanos' | 'fiesta', guestSimIds: string[]) => boolean;
  buyBusiness: (buildingId: string) => boolean;
  hireBusinessBaski: (buildingId: string, targetSimId: string, fire?: boolean) => boolean;
  visitHospital: (simId: string, hospitalBuildingId?: string) => boolean;
  spawnNewSim: (homeBuildingId: string, customBaski?: BaskiCustomProfile) => boolean;
  commandSimMove: (simId: string, worldX: number, worldZ: number, silent?: boolean, insideBuildingId?: string | null) => void;
  commandSimAtBuilding: (
    simId: string,
    buildingId: string,
    preferredAction?: 'sleep' | 'eat' | 'shower' | 'relax' | 'work' | 'shop' | 'socialize',
  ) => void;
  commandSimSocialize: (simId: string, targetSimId: string) => void;
  socialInteract: (
    simId: string,
    targetSimId: string,
    interaction: 'chat' | 'joke' | 'flirt' | 'date' | 'marry' | 'have_baby',
  ) => void;
  useFurniture: (simId: string, buildingId: string, furnitureId: string) => void;
  assignSimHome: (simId: string, buildingId: string) => void;
  assignSimJob: (simId: string, buildingId: string) => void;
  toggleSimAutonomous: (simId: string) => void;
  setTownControlMode: (mode: TownControlMode) => boolean;
  unlockMapSector: (sx: number, sz: number) => boolean;
  togglePolicy: (policy: keyof MunicipalPolicies) => boolean;
  municipalLoan: (mode: 'borrow' | 'repay', amount: number) => boolean;
  baskiFinance: (
    simId: string,
    operation: 'deposit_savings' | 'withdraw_savings' | 'buy_stock' | 'sell_stock',
    amount: number,
  ) => boolean;
  claimMilestone: (simId: string, milestoneId: string) => boolean;

  // Simulation Loop
  tickSimulation: (realDtSeconds: number) => void;

  // Multiplayer Actions
  initMultiplayer: () => void;
  refreshServers: () => Promise<void>;
  updatePlayerProfile: (patch: Partial<PlayerProfile>) => void;
  createAndJoinServer: (opts: {
    name: string;
    description: string;
    password?: string;
    alwaysRunning: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  joinMultiplayerServer: (serverId: string, password?: string) => Promise<{ ok: boolean; error?: string }>;
  leaveMultiplayerServer: () => void;
  resetActiveServer: () => Promise<{ ok: boolean; error?: string }>;
  sendChatMessage: (text: string) => void;

  // Local Solo Persistence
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

const initialSnapshot = cloneState(soloEngine.state);

export const useGameStore = create<GameStore>((set, get) => {
  /** Re-associates a solo player's existing owned Baski when their playerId changes on account login */
  const syncSoloOwnerId = (oldPlayerId: string, newProfile: PlayerProfile, baski: BaskiCustomProfile) => {
    if (get().mpConnectedServer) return;
    const existingNew = soloEngine.state.sims.find((s) => s.ownerPlayerId === newProfile.playerId);
    const existingOld = soloEngine.state.sims.find((s) => s.ownerPlayerId === oldPlayerId);
    let owned = existingNew ?? existingOld ?? null;
    if (owned) {
      owned.ownerPlayerId = newProfile.playerId;
      owned.ownerPlayerName = newProfile.name;
      owned.ownerColor = newProfile.color;
      owned.isPlayable = true;
    } else {
      owned = soloEngine.ensurePlayerSim(newProfile.playerId, baski.name || newProfile.name, newProfile.color, baski);
    }
    set((s) => ({
      ...cloneState(soloEngine.state),
      selectedSimId: owned?.id ?? null,
      worldRevision: s.worldRevision + 1,
    }));
  };

  /** Shared dispatcher: sends action to persistent server when online, or runs locally in solo mode */
  const runAction = (action: ClientAction, soundKind: 'click' | 'build' | 'none' = 'click'): boolean => {
    const state = get();
    if (state.mpConnectedServer) {
      if (soundKind === 'build') soundManager.playBuild();
      else if (soundKind === 'click') soundManager.playClick();
      mpClient.dispatchAction(action, (err) => {
        soundManager.playError();
        get().pushNotification('Acción rechazada', err, 'warning');
      });
      return true;
    }

    const res = soloEngine.applyAction(action, {
      playerId: state.mpProfile.playerId,
      name: state.mpProfile.name,
      color: state.mpProfile.color,
    });
    if (!res.ok) {
      soundManager.playError();
      if (res.error) get().pushNotification('No se puede realizar', res.error, 'warning');
      return false;
    }
    if (soundKind === 'build') soundManager.playBuild();
    else if (soundKind === 'click') soundManager.playClick();

    const myOwned = soloEngine.state.sims.find((sim) => sim.ownerPlayerId === state.mpProfile.playerId);
    lastSoloWorldRevision = soloEngine.worldRevision;
    set((s) => ({
      ...cloneState(soloEngine.state),
      simSpeed: soloEngine.simSpeed,
      selectedSimId: myOwned?.id ?? null,
      worldRevision: res.meshChanged ? s.worldRevision + 1 : s.worldRevision,
      popups: res.popups ? [...s.popups.slice(-14), ...res.popups] : s.popups,
    }));

    if (res.announcement) {
      get().pushNotification('Actualización', res.announcement, 'success');
    }
    return true;
  };

  const applyJoinedRoom = (payload: RoomJoinedPayload) => {
    soundManager.playBuild();
    const mySim =
      payload.state.sims.find((x) => x.id === payload.yourSimId) ??
      payload.state.sims.find((x) => x.ownerPlayerId === payload.yourPlayerId) ??
      null;
    set((s) => ({
      ...cloneState(payload.state),
      simSpeed: payload.simSpeed,
      mpConnectedServer: payload.server,
      mpPlayers: payload.players,
      mpChat: payload.chat,
      mpYourSimId: mySim?.id ?? null,
      selectedSimId: mySim?.id ?? null,
      selectedBuildingId: null,
      interiorBuildingId: null,
      pendingBuildPlacement: null,
      mode: 'life',
      showServerModal: false,
      showWelcome: false,
      worldRevision: s.worldRevision + 1,
      popups: [],
    }));
    get().pushNotification(
      `Conectado a ${payload.server.name}`,
      `${payload.players.length} jugador(es) online · Solo controlas a tu Baski.`,
      'success',
    );
  };

  return {
    ...initialSnapshot,

    mode: 'life',
    buildingVision: 'auto',
    simSpeed: 1,
    selectedSimId: bootedSolo.ownedSimId,
    selectedBuildingId: null,
    interiorBuildingId: null,
    activeInteriorFloor: 0,
    buildToolType: null,
    buildRotation: 0,
    pendingBuildPlacement: null,
    furnitureToolType: null,
    archToolKind: null,
    furnitureRotation: 0,
    furnitureMoveMode: false,
    movingFurnitureId: null,
    pendingFurniturePlacement: null,
    followSelectedSim: false,
    touchControlsVisible: detectTouchControlsDefault(),
    touchDragMode: 'pan',
    graphicsQuality: 'high',
    soundEnabled: true,
    ambienceEnabled: true,
    showEconomyModal: false,
    showSaveModal: false,
    showServerModal: false,
    showAuthModal: false,
    showSocialModal: false,
    showSkillsModal: false,
    showMapModal: false,
    showAspirationsModal: false,
    showChronicleModal: false,
    showLifestyleModal: false,
    showMiniMap: false,
    photoMode: false,
    showBaskiCreator: false,
    baskiCreatorMode: 'account',
    baskiCreatorTargetSimId: null,
    baskiCreatorSpawnHomeId: null,
    showWelcome: true,
    notifications: [
      {
        id: 'welcome_notif',
        timestamp: Date.now(),
        title: 'BilboSimLife 3D · Baskis Online',
        message: 'Crea tu cuenta con Gmail, diseña tu Baski 3D y únete a servidores persistentes.',
        tone: 'info',
      },
    ],
    popups: [],
    cameraRequest: null,
    worldRevision: 1,

    authUser: null,
    authToken: loadStoredToken(),
    googleClientId: null,
    customBaski: initialLocalBaski,

    mpProfile: initialProfile,
    mpSocketOnline: false,
    mpPingMs: 0,
    mpStorageKind: 'local',
    mpServerList: [],
    mpConnectedServer: null,
    mpPlayers: [],
    mpChat: [],
    mpYourSimId: null,

    pushNotification: (title, message, tone = 'info') => {
      const notif: GameNotification = { id: makeId('n'), timestamp: Date.now(), title, message, tone };
      set((state) => ({ notifications: [notif, ...state.notifications].slice(0, 6) }));
    },

    dismissNotification: (id) =>
      set((state) => ({ notifications: state.notifications.filter((n) => n.id !== id) })),

    setMode: (mode) => {
      soundManager.playClick();
      set((state) => {
        const patch: Partial<GameStore> = {
          mode,
          buildToolType: mode === 'build' ? state.buildToolType ?? 'basque_townhouse' : null,
          pendingBuildPlacement: null,
          furnitureToolType: mode === 'interior' ? state.furnitureToolType : null,
          furnitureMoveMode: mode === 'interior' ? state.furnitureMoveMode : false,
          movingFurnitureId: mode === 'interior' ? state.movingFurnitureId : null,
          pendingFurniturePlacement: mode === 'interior' ? state.pendingFurniturePlacement : null,
        };
        if (mode !== 'interior') patch.interiorBuildingId = null;
        if (mode === 'town' || mode === 'build') {
          patch.followSelectedSim = false;
          if (state.mode !== 'town' && state.mode !== 'build') {
            // Panoramic urban planner camera when entering Town / Build mode
            patch.cameraRequest = {
              id: ++cameraReqCounter,
              x: 0,
              y: 1,
              z: 2,
              distance: 64,
              polar: 0.74,
            };
          }
        } else if (mode === 'life' && state.mode !== 'life') {
          const active = state.sims.find((s) => s.id === state.selectedSimId) ?? state.sims[0];
          if (active) {
            // Personal closer Baski camera when entering Life mode
            patch.cameraRequest = {
              id: ++cameraReqCounter,
              x: active.x,
              y: 1,
              z: active.z,
              distance: 24,
              polar: 0.9,
            };
          }
        }
        return patch;
      });
    },

    setBuildingVision: (buildingVision) => {
      soundManager.playClick();
      set({ buildingVision });
    },

    setSimSpeed: (speed) => {
      runAction({ type: 'setSimSpeed', speed });
    },

    selectSim: (simId, focusCamera = false) => {
      soundManager.playClick();
      const state = get();
      const target = state.sims.find((s) => s.id === simId);
      const mySim = state.sims.find((s) => s.ownerPlayerId === state.mpProfile.playerId) ?? null;
      // Strict single-Baski control: never switch active control away from your own Baski!
      const isMine = Boolean(target && mySim && target.id === mySim.id);
      set((s) => ({
        selectedSimId: mySim?.id ?? null,
        selectedBuildingId: isMine ? null : s.selectedBuildingId,
        followSelectedSim: isMine ? s.followSelectedSim : false,
        cameraRequest:
          focusCamera && target
            ? {
                id: ++cameraReqCounter,
                x: target.x,
                y: 1,
                z: target.z,
                distance: 22,
                polar: 0.92,
                followSimId: isMine && s.followSelectedSim ? target.id : null,
              }
            : s.cameraRequest,
      }));
    },

    selectBuilding: (buildingId, focusCamera = false) => {
      soundManager.playClick();
      const b = get().buildings.find((item) => item.id === buildingId);
      let camReq = get().cameraRequest;
      if (focusCamera && b) {
        const def = BUILDING_CATALOG[b.typeId];
        const c = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
        camReq = { id: ++cameraReqCounter, x: c.x, y: 1.5, z: c.z, distance: 26, polar: 0.88 };
      }
      set({ selectedBuildingId: buildingId, followSelectedSim: false, cameraRequest: camReq });
    },

    enterInterior: (buildingId) => {
      const b = get().buildings.find((item) => item.id === buildingId);
      if (!b || !BUILDING_CATALOG[b.typeId].hasInterior) return;
      soundManager.playClick();
      const def = BUILDING_CATALOG[b.typeId];
      const c = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
      const { expansionLevel } = getHouseInteriorSize(b);
      set({
        mode: 'interior',
        interiorBuildingId: buildingId,
        activeInteriorFloor: 0,
        selectedBuildingId: buildingId,
        buildToolType: null,
        pendingBuildPlacement: null,
        furnitureToolType: null,
        furnitureMoveMode: false,
        movingFurnitureId: null,
        pendingFurniturePlacement: null,
        followSelectedSim: false,
        cameraRequest: {
          id: ++cameraReqCounter,
          x: c.x,
          y: 1.2,
          z: c.z,
          distance: 14.5 + expansionLevel * 3.5,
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
        activeInteriorFloor: 0,
        furnitureToolType: null,
        archToolKind: null,
        furnitureMoveMode: false,
        movingFurnitureId: null,
        pendingBuildPlacement: null,
        pendingFurniturePlacement: null,
      });
    },

    setActiveInteriorFloor: (activeInteriorFloor) => {
      soundManager.playClick();
      set({
        activeInteriorFloor,
        movingFurnitureId: null,
        pendingFurniturePlacement: null,
      });
    },

    setBuildTool: (typeId) => {
      soundManager.playClick();
      set({
        buildToolType: typeId,
        pendingBuildPlacement: null,
        pendingFurniturePlacement: null,
        mode: typeId ? 'build' : 'town',
        interiorBuildingId: null,
        followSelectedSim: false,
      });
    },

    rotateBuildTool: () => {
      soundManager.playClick();
      set((s) => ({ buildRotation: ((s.buildRotation + 1) % 4) as 0 | 1 | 2 | 3 }));
    },

    setPendingBuildPlacement: (pendingBuildPlacement) => {
      set({ pendingBuildPlacement });
    },

    confirmPendingBuildPlacement: () => {
      const state = get();
      const pending = state.pendingBuildPlacement;
      if (!pending) return false;
      const check = state.canPlaceBuilding(pending.typeId, pending.gx, pending.gz, state.buildRotation);
      if (!check.ok) {
        soundManager.playError();
        if (check.reason) state.pushNotification('Parcela no válida', check.reason, 'warning');
        set({ pendingBuildPlacement: { ...pending, ok: false, reason: check.reason } });
        return false;
      }
      const placed = state.placeBuilding(pending.typeId, pending.gx, pending.gz, state.buildRotation);
      if (placed) {
        set({ pendingBuildPlacement: null });
      }
      return placed;
    },

    setFurnitureTool: (furnitureToolType) => {
      soundManager.playClick();
      set({
        furnitureToolType,
        archToolKind: furnitureToolType ? null : get().archToolKind,
        furnitureMoveMode: furnitureToolType ? false : get().furnitureMoveMode,
        movingFurnitureId: null,
        pendingFurniturePlacement: null,
      });
    },

    setArchTool: (archToolKind) => {
      soundManager.playClick();
      set({
        archToolKind,
        furnitureToolType: archToolKind ? null : get().furnitureToolType,
        furnitureMoveMode: archToolKind ? false : get().furnitureMoveMode,
        movingFurnitureId: null,
        pendingFurniturePlacement: null,
      });
    },

    setFurnitureMoveMode: (furnitureMoveMode) => {
      soundManager.playClick();
      set({
        furnitureMoveMode,
        furnitureToolType: furnitureMoveMode ? null : get().furnitureToolType,
        archToolKind: furnitureMoveMode ? null : get().archToolKind,
        movingFurnitureId: null,
        pendingFurniturePlacement: null,
      });
    },

    startMovingFurniture: (buildingId, furnitureId) => {
      const b = get().buildings.find((x) => x.id === buildingId);
      const furn = b?.furniture.find((f) => f.id === furnitureId);
      if (!b || !furn) return;
      soundManager.playClick();
      const rotSteps = ((((Math.round(furn.rotation / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3);
      set({
        furnitureMoveMode: true,
        furnitureToolType: null,
        movingFurnitureId: furnitureId,
        furnitureRotation: rotSteps,
        pendingFurniturePlacement: null,
      });
    },

    cancelMovingFurniture: () => {
      soundManager.playClick();
      set({ movingFurnitureId: null, pendingFurniturePlacement: null });
    },

    rotateFurnitureTool: () => {
      soundManager.playClick();
      set((s) => {
        const nextRot = ((s.furnitureRotation + 1) % 4) as 0 | 1 | 2 | 3;
        let nextPending = s.pendingFurniturePlacement;
        if (nextPending) {
          const b = s.buildings.find((x) => x.id === nextPending!.buildingId);
          if (b) {
            const check = canPlaceFurnitureAt(
              b,
              nextPending.type,
              nextPending.localX,
              nextPending.localZ,
              (nextRot * Math.PI) / 2,
              nextPending.movingFurnitureId,
            );
            nextPending = { ...nextPending, ok: check.ok, reason: check.reason };
          }
        }
        return { furnitureRotation: nextRot, pendingFurniturePlacement: nextPending };
      });
    },

    setPendingFurniturePlacement: (pendingFurniturePlacement) => {
      set({ pendingFurniturePlacement });
    },

    confirmPendingFurniturePlacement: () => {
      const state = get();
      const pending = state.pendingFurniturePlacement;
      if (!pending) return false;
      const b = state.buildings.find((x) => x.id === pending.buildingId);
      if (!b) return false;
      const rotRad = (state.furnitureRotation * Math.PI) / 2;
      const check = canPlaceFurnitureAt(
        b,
        pending.type,
        pending.localX,
        pending.localZ,
        rotRad,
        pending.movingFurnitureId,
      );
      if (!check.ok) {
        soundManager.playError();
        if (check.reason) state.pushNotification('No se puede colocar aquí', check.reason, 'warning');
        set({ pendingFurniturePlacement: { ...pending, ok: false, reason: check.reason } });
        return false;
      }
      if (pending.movingFurnitureId) {
        const ok = state.moveFurniture(b.id, pending.movingFurnitureId, pending.localX, pending.localZ, rotRad);
        if (ok) {
          set({ pendingFurniturePlacement: null, movingFurnitureId: null });
        }
        return ok;
      }
      const ok = state.buyFurniture(b.id, pending.type, pending.localX, pending.localZ, rotRad);
      if (ok) {
        set({ pendingFurniturePlacement: null, furnitureToolType: null });
      }
      return ok;
    },

    setFollowSelectedSim: (followSelectedSim) => {
      soundManager.playClick();
      const sim = get().sims.find((s) => s.id === get().selectedSimId);
      set((state) => ({
        followSelectedSim,
        cameraRequest:
          followSelectedSim && sim
            ? { id: ++cameraReqCounter, x: sim.x, y: 1, z: sim.z, distance: 18, polar: 0.95, followSimId: sim.id }
            : state.cameraRequest,
      }));
    },

    setTouchControlsVisible: (touchControlsVisible) => {
      soundManager.playClick();
      set({ touchControlsVisible });
    },

    setTouchDragMode: (touchDragMode) => {
      soundManager.playClick();
      set({ touchDragMode });
    },

    setGraphicsQuality: (graphicsQuality) => {
      soundManager.playClick();
      set({ graphicsQuality });
    },

    toggleSound: () => {
      const next = !get().soundEnabled;
      soundManager.setEnabled(next);
      if (next) soundManager.playClick();
      set({ soundEnabled: next });
    },

    toggleAmbience: () => {
      const next = !get().ambienceEnabled;
      soundManager.setAmbienceEnabled(next);
      soundManager.playClick();
      set({ ambienceEnabled: next });
    },

    setWeather: (weather) => {
      runAction({ type: 'setWeather', weather });
    },

    setSeasonOverride: (season) => {
      runAction({ type: 'setSeasonOverride', season });
    },

    setTimeOfDay: (hour) => {
      runAction({ type: 'setTimeOfDay', hour });
    },

    setTaxRate: (rate) => {
      runAction({ type: 'setTaxRate', rate });
    },

    setShowEconomyModal: (showEconomyModal) => {
      soundManager.playClick();
      set({ showEconomyModal });
    },

    setShowSaveModal: (showSaveModal) => {
      soundManager.playClick();
      set({ showSaveModal });
    },

    setShowLifestyleModal: (showLifestyleModal) => {
      soundManager.playClick();
      set({ showLifestyleModal });
    },

    setShowServerModal: (showServerModal) => {
      soundManager.playClick();
      set({ showServerModal });
      if (showServerModal) {
        void get().refreshServers();
      }
    },

    setShowAuthModal: (showAuthModal) => {
      soundManager.playClick();
      set({ showAuthModal });
    },

    setShowSocialModal: (showSocialModal) => {
      soundManager.playClick();
      set({ showSocialModal });
    },

    setShowSkillsModal: (showSkillsModal) => {
      soundManager.playClick();
      set({ showSkillsModal });
    },

    setShowMapModal: (showMapModal) => {
      soundManager.playClick();
      set({ showMapModal });
    },

    setShowAspirationsModal: (showAspirationsModal) => {
      soundManager.playClick();
      set({ showAspirationsModal });
    },

    setShowChronicleModal: (showChronicleModal) => {
      soundManager.playClick();
      set({ showChronicleModal });
    },

    setShowMiniMap: (showMiniMap) => {
      soundManager.playClick();
      set({ showMiniMap });
    },

    setPhotoMode: (photoMode) => {
      soundManager.playClick();
      set({ photoMode });
    },

    openBaskiCreator: (opts) => {
      soundManager.playClick();
      set({
        showBaskiCreator: true,
        baskiCreatorMode: opts?.mode ?? 'account',
        baskiCreatorTargetSimId: opts?.simId ?? null,
        baskiCreatorSpawnHomeId: opts?.homeBuildingId ?? null,
      });
    },

    closeBaskiCreator: () => {
      soundManager.playClick();
      set({
        showBaskiCreator: false,
        baskiCreatorTargetSimId: null,
        baskiCreatorSpawnHomeId: null,
      });
    },

    initAuth: async () => {
      const cfg = await fetchAuthConfig();
      set({ googleClientId: cfg.googleClientId });

      const token = get().authToken;
      if (!token) return;
      const user = await fetchCurrentUser(token);
      if (user) {
        const oldPlayerId = get().mpProfile.playerId;
        const syncedProfile: PlayerProfile = {
          playerId: user.id,
          name: user.baski.name || user.displayName,
          color: user.avatarColor,
        };
        savePlayerProfile(syncedProfile);
        saveLocalBaski(user.baski);
        set({
          authUser: user,
          customBaski: user.baski,
          mpProfile: syncedProfile,
        });
        syncSoloOwnerId(oldPlayerId, syncedProfile, user.baski);
      } else {
        saveStoredToken(null);
        set({ authToken: null, authUser: null });
      }
    },

    registerAccount: async ({ email, password, displayName }) => {
      const baseBaski = get().customBaski;
      const baskiPayload: BaskiCustomProfile = {
        ...baseBaski,
        name: displayName.trim().slice(0, 24) || baseBaski.name,
      };
      const res = await apiRegister({ email, password, displayName, baski: baskiPayload });
      if (!res.ok) return { ok: false, error: res.error };

      const oldPlayerId = get().mpProfile.playerId;
      saveStoredToken(res.token);
      saveLocalBaski(res.user.baski);
      const profile: PlayerProfile = {
        playerId: res.user.id,
        name: res.user.baski.name,
        color: res.user.avatarColor,
      };
      savePlayerProfile(profile);
      soundManager.playBuild();
      set({
        authToken: res.token,
        authUser: res.user,
        customBaski: res.user.baski,
        mpProfile: profile,
      });
      syncSoloOwnerId(oldPlayerId, profile, res.user.baski);
      get().pushNotification(
        `¡Cuenta creada, ${res.user.displayName}!`,
        'Ahora puedes personalizar tu Baski 3D y jugar en cualquier servidor.',
        'success',
      );
      return { ok: true };
    },

    loginAccount: async ({ email, password }) => {
      const res = await apiLogin({ email, password });
      if (!res.ok) return { ok: false, error: res.error };

      const oldPlayerId = get().mpProfile.playerId;
      saveStoredToken(res.token);
      saveLocalBaski(res.user.baski);
      const profile: PlayerProfile = {
        playerId: res.user.id,
        name: res.user.baski.name,
        color: res.user.avatarColor,
      };
      savePlayerProfile(profile);
      soundManager.playBuild();
      set({
        authToken: res.token,
        authUser: res.user,
        customBaski: res.user.baski,
        mpProfile: profile,
      });
      syncSoloOwnerId(oldPlayerId, profile, res.user.baski);
      get().pushNotification(
        `¡Hola de nuevo, ${res.user.displayName}!`,
        'Tu Baski guardado en la nube está listo.',
        'success',
      );
      return { ok: true };
    },

    loginWithGoogle: async (credential) => {
      const res = await apiLoginWithGoogle(credential);
      if (!res.ok) return { ok: false, error: res.error };

      const oldPlayerId = get().mpProfile.playerId;
      saveStoredToken(res.token);
      saveLocalBaski(res.user.baski);
      const profile: PlayerProfile = {
        playerId: res.user.id,
        name: res.user.baski.name,
        color: res.user.avatarColor,
      };
      savePlayerProfile(profile);
      soundManager.playBuild();
      set({
        authToken: res.token,
        authUser: res.user,
        customBaski: res.user.baski,
        mpProfile: profile,
      });
      syncSoloOwnerId(oldPlayerId, profile, res.user.baski);
      get().pushNotification(
        `Conectado con Gmail (${res.user.displayName})`,
        res.isNew ? 'Cuenta creada con Google. ¡Diseña tu Baski 3D!' : 'Sesión restaurada con tu Baski.',
        'success',
      );
      return { ok: true, isNew: res.isNew };
    },

    logoutAccount: () => {
      saveStoredToken(null);
      soundManager.playClick();
      set({ authToken: null, authUser: null });
      get().pushNotification('Sesión cerrada', 'Sigues jugando como invitado.', 'info');
    },

    saveCustomBaski: async (baski) => {
      const state = get();
      const mode = state.baskiCreatorMode;

      // Case 1: Admin spawning a brand-new autonomous NPC neighbor into a residential home (all skills = 0)
      if (mode === 'spawn' && state.baskiCreatorSpawnHomeId) {
        runAction({ type: 'spawnNewSim', homeBuildingId: state.baskiCreatorSpawnHomeId, customBaski: baski }, 'build');
        return;
      }

      // Case 2 & 3: Saving/creating player's own personal Baski (local + cloud account + live world sync!)
      saveLocalBaski(baski);
      const updatedProfile: PlayerProfile = {
        ...state.mpProfile,
        name: baski.name.trim().slice(0, 24) || state.mpProfile.name,
        color: baski.appearance.shirtColor,
      };
      savePlayerProfile(updatedProfile);
      set({ customBaski: baski, mpProfile: updatedProfile });

      if (state.authToken && state.authUser) {
        const saved = await apiSaveAccountBaski(state.authToken, baski);
        if (saved.ok) {
          set({ authUser: saved.user });
        }
      }

      const mySim = state.sims.find((s) => s.ownerPlayerId === updatedProfile.playerId);
      if (mySim) {
        runAction({ type: 'updateBaski', simId: mySim.id, baski }, 'build');
      } else {
        // Player's previous Baski passed away (or starting fresh) -> spawn brand-new owned Baski with ALL skills at 0!
        runAction({ type: 'createPlayerBaski', baski }, 'build');
      }
    },

    dismissWelcome: () => set({ showWelcome: false }),

    requestCameraFocus: (x, z, distance = 28, polar = 0.85) => {
      set({
        followSelectedSim: false,
        cameraRequest: { id: ++cameraReqCounter, x, y: 1, z, distance, polar },
      });
    },

    canPlaceBuilding: (typeId, gx, gz, rotationOverride) => {
      const state = get();
      const rot = rotationOverride ?? state.buildRotation;
      const tempEngine = new AuthoritativeWorldSim({
        version: state.version,
        townName: state.townName,
        day: state.day,
        timeOfDay: state.timeOfDay,
        treasury: state.treasury,
        taxRate: state.taxRate,
        weather: state.weather,
        buildings: state.buildings,
        sims: state.sims,
        deliveries: state.deliveries,
        townStorage: state.townStorage,
        economyHistory: state.economyHistory,
        townControlMode: state.townControlMode,
        townAdminName: state.townAdminName,
        unlockedSectors: state.unlockedSectors,
        dailyStats: state.dailyStats,
      });
      return tempEngine.canPlaceBuilding(typeId, gx, gz, rot);
    },

    placeBuilding: (typeId, gx, gz, rotationOverride) => {
      const rotation = rotationOverride ?? get().buildRotation;
      return runAction({ type: 'placeBuilding', typeId, gx, gz, rotation }, 'build');
    },

    upgradeBuilding: (buildingId) => runAction({ type: 'upgradeBuilding', buildingId }, 'build'),

    buyHouse: (buildingId) => {
      const simId = get().selectedSimId ?? undefined;
      return runAction({ type: 'buyHouse', buildingId, simId }, 'build');
    },

    expandHouse: (buildingId) => {
      const payerSimId = get().selectedSimId ?? undefined;
      const ok = runAction({ type: 'expandHouse', buildingId, payerSimId }, 'build');
      if (ok && get().mode === 'interior' && get().interiorBuildingId === buildingId) {
        const b = get().buildings.find((x) => x.id === buildingId);
        if (b) {
          const def = BUILDING_CATALOG[b.typeId];
          const c = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
          const { expansionLevel } = getHouseInteriorSize(b);
          set({
            cameraRequest: {
              id: ++cameraReqCounter,
              x: c.x,
              y: 1.2,
              z: c.z,
              distance: 14.5 + expansionLevel * 3.5,
              polar: 0.72,
              azimuth: 0.55,
            },
          });
        }
      }
      return ok;
    },

    demolishBuilding: (buildingId) => {
      const ok = runAction({ type: 'demolishBuilding', buildingId }, 'build');
      if (ok && get().selectedBuildingId === buildingId) {
        set({ selectedBuildingId: null, interiorBuildingId: null });
      }
    },

    setShopPriceMultiplier: (buildingId, mult) => {
      runAction({ type: 'setShopPriceMultiplier', buildingId, mult });
    },

    adjustNpcWorkers: (buildingId, delta) => {
      runAction({ type: 'adjustNpcWorkers', buildingId, delta });
    },

    toggleBuildingOpen: (buildingId) => {
      runAction({ type: 'toggleBuildingOpen', buildingId });
    },

    buyFurniture: (buildingId, furnitureType, localX, localZ, rotation) => {
      const payerSimId = get().selectedSimId ?? undefined;
      const floor = get().activeInteriorFloor;
      return runAction(
        { type: 'buyFurniture', buildingId, furnitureType, localX, localZ, rotation, floor, payerSimId },
        'build',
      );
    },

    moveFurniture: (buildingId, furnitureId, localX, localZ, rotation) => {
      const floor = get().activeInteriorFloor;
      return runAction({ type: 'moveFurniture', buildingId, furnitureId, localX, localZ, rotation, floor }, 'build');
    },

    removeFurniture: (buildingId, furnitureId) => {
      const payerSimId = get().selectedSimId ?? undefined;
      runAction({ type: 'removeFurniture', buildingId, furnitureId, payerSimId });
    },

    placeArchElement: (buildingId, kind, localX, localZ, rotation) => {
      const payerSimId = get().selectedSimId ?? undefined;
      const floor = get().activeInteriorFloor;
      return runAction(
        { type: 'placeArchElement', buildingId, kind, localX, localZ, rotation, floor, payerSimId },
        'build',
      );
    },

    removeArchElement: (buildingId, elementId) => {
      const payerSimId = get().selectedSimId ?? undefined;
      runAction({ type: 'removeArchElement', buildingId, elementId, payerSimId });
    },

    customizeHouse: (buildingId, opts) => {
      const payerSimId = get().selectedSimId ?? undefined;
      return runAction(
        { type: 'customizeHouse', buildingId, floorMaterial: opts.floorMaterial, wallPaint: opts.wallPaint, payerSimId },
        'build',
      );
    },

    buildSecondFloor: (buildingId) => {
      const payerSimId = get().selectedSimId ?? undefined;
      const ok = runAction({ type: 'buildSecondFloor', buildingId, payerSimId }, 'build');
      if (ok) set({ activeInteriorFloor: 1 });
      return ok;
    },

    adoptPet: (simId, species, name, breedColor) => {
      const ok = runAction({ type: 'adoptPet', simId, species, name, breedColor }, 'none');
      if (ok) soundManager.playPet(species);
      return ok;
    },

    carePet: (simId, petId, care) => {
      const pet = (get().pets ?? []).find((p) => p.id === petId);
      const ok = runAction({ type: 'carePet', simId, petId, care }, 'none');
      if (ok) soundManager.playPet(pet?.species ?? 'dog');
      return ok;
    },

    buyVehicle: (simId, vehicle) => runAction({ type: 'buyVehicle', simId, vehicle }, 'build'),

    useMetro: (simId, targetStationId) => {
      const ok = runAction({ type: 'useMetro', simId, targetStationId }, 'none');
      if (ok) {
        soundManager.playMetro();
        const st = get().buildings.find((b) => b.id === targetStationId);
        if (st) {
          const def = BUILDING_CATALOG[st.typeId];
          const c = getBuildingWorldCenter(st.gx, st.gz, def.widthCells, def.depthCells, st.rotation);
          get().requestCameraFocus(c.x, c.z, 26, 0.88);
        }
      }
      return ok;
    },

    hostParty: (buildingId, hostSimId, theme, guestSimIds) => {
      const ok = runAction({ type: 'hostParty', buildingId, hostSimId, theme, guestSimIds }, 'none');
      if (ok) soundManager.playParty();
      return ok;
    },

    buyBusiness: (buildingId) => {
      const simId = get().selectedSimId ?? undefined;
      return runAction({ type: 'buyBusiness', buildingId, simId }, 'build');
    },

    hireBusinessBaski: (buildingId, targetSimId, fire = false) =>
      runAction({ type: 'hireBusinessBaski', buildingId, targetSimId, fire }, 'click'),

    visitHospital: (simId, hospitalBuildingId) =>
      runAction({ type: 'visitHospital', simId, hospitalBuildingId }, 'build'),

    spawnNewSim: (homeBuildingId, customBaski) =>
      runAction({ type: 'spawnNewSim', homeBuildingId, customBaski }, 'build'),

    commandSimMove: (simId, worldX, worldZ, silent = false, insideBuildingId = null) => {
      runAction({ type: 'commandSimMove', simId, worldX, worldZ, insideBuildingId }, silent ? 'none' : 'click');
    },

    commandSimAtBuilding: (simId, buildingId, preferredAction) => {
      runAction({ type: 'commandSimAtBuilding', simId, buildingId, preferredAction });
    },

    commandSimSocialize: (simId, targetSimId) => {
      runAction({ type: 'commandSimSocialize', simId, targetSimId });
    },

    socialInteract: (simId, targetSimId, interaction) => {
      runAction({ type: 'socialInteract', simId, targetSimId, interaction }, interaction === 'marry' || interaction === 'have_baby' ? 'build' : 'click');
    },

    useFurniture: (simId, buildingId, furnitureId) => {
      runAction({ type: 'useFurniture', simId, buildingId, furnitureId });
    },

    assignSimHome: (simId, buildingId) => {
      runAction({ type: 'assignSimHome', simId, buildingId });
    },

    assignSimJob: (simId, buildingId) => {
      runAction({ type: 'assignSimJob', simId, buildingId });
    },

    toggleSimAutonomous: (simId) => {
      runAction({ type: 'toggleSimAutonomous', simId });
    },

    setTownControlMode: (mode) => runAction({ type: 'setTownControlMode', mode }, 'build'),

    unlockMapSector: (sx, sz) => runAction({ type: 'unlockMapSector', sx, sz }, 'build'),

    togglePolicy: (policy) => runAction({ type: 'togglePolicy', policy }, 'build'),

    municipalLoan: (mode, amount) => runAction({ type: 'municipalLoan', mode, amount }, 'build'),

    baskiFinance: (simId, operation, amount) =>
      runAction({ type: 'baskiFinance', simId, operation, amount }, 'click'),

    claimMilestone: (simId, milestoneId) =>
      runAction({ type: 'claimMilestone', simId, milestoneId }, 'build'),

    tickSimulation: (realDtSeconds) => {
      const state = get();
      // In Multiplayer mode, the authoritative persistent server ticks the world!
      if (state.mpConnectedServer) {
        const now = Date.now();
        if (state.popups.some((p) => now - p.createdAt >= 2200)) {
          set((s) => ({ popups: s.popups.filter((p) => now - p.createdAt < 2200) }));
        }
        return;
      }

      if (state.simSpeed === 0) return;
      const res = soloEngine.tick(realDtSeconds);
      const now = Date.now();
      const meshDirty = soloEngine.worldRevision !== lastSoloWorldRevision;
      if (res.popups.length > 0) soloPendingPopups.push(...res.popups);
      if (res.announcements.length > 0) soloPendingAnnouncements.push(...res.announcements);

      // Throttle solo React store sync to 10 Hz (100ms) unless world geometry, day, or announcements changed!
      const shouldFlush =
        meshDirty ||
        res.dayRolled ||
        soloPendingAnnouncements.length > 0 ||
        now - lastSoloUiFlushAt >= 100;
      if (!shouldFlush) return;

      lastSoloUiFlushAt = now;
      lastSoloWorldRevision = soloEngine.worldRevision;
      const flushPopups = soloPendingPopups;
      const flushAnns = soloPendingAnnouncements;
      soloPendingPopups = [];
      soloPendingAnnouncements = [];
      const myOwned = soloEngine.state.sims.find((s) => s.ownerPlayerId === state.mpProfile.playerId) ?? null;

      set((prev) => ({
        ...cloneState(soloEngine.state),
        selectedSimId: myOwned?.id ?? null,
        worldRevision: meshDirty ? prev.worldRevision + 1 : prev.worldRevision,
        popups: [...prev.popups.filter((p) => now - p.createdAt < 2200), ...flushPopups].slice(-18),
        notifications:
          flushAnns.length > 0
            ? [
                ...flushAnns.map((a) => ({ id: makeId('n'), timestamp: now, ...a })),
                ...prev.notifications,
              ].slice(0, 6)
            : prev.notifications,
      }));

      if (res.dayRolled) {
        get().saveToSlot('autosave');
      }
    },

    // =========================================================================
    // MULTIPLAYER & PERSISTENT SERVERS
    // =========================================================================
    initMultiplayer: () => {
      if (mpInitialized) return;
      mpInitialized = true;

      let lastServerRev = -1;

      mpClient.connect({
        onConnectionStatus: (connected) => {
          set({ mpSocketOnline: connected });
          if (connected) {
            void get().refreshServers();
          }
        },
        onPingMs: (mpPingMs) => set({ mpPingMs }),
        onServersUpdated: (mpServerList) => set({ mpServerList }),
        onPlayersUpdated: (mpPlayers) => set({ mpPlayers }),
        onChatMessage: (msg) =>
          set((s) => ({
            mpChat: [...s.mpChat, msg].slice(-45),
          })),
        onAnnouncement: (ann) => get().pushNotification(ann.title, ann.message, ann.tone),
        onWorldSync: (payload: WorldSyncPayload) => {
          const state = get();
          if (!state.mpConnectedServer) return;
          const now = Date.now();
          const meshDirty = payload.worldRevision !== lastServerRev;
          lastServerRev = payload.worldRevision;
          const myPlayerId = state.authUser?.id ?? state.mpProfile.playerId;
          const myOwned = payload.state.sims.find((s) => s.ownerPlayerId === myPlayerId) ?? null;

          set((prev) => ({
            ...cloneState(payload.state),
            simSpeed: payload.simSpeed,
            mpPlayers: payload.players,
            mpYourSimId: myOwned?.id ?? null,
            selectedSimId: myOwned?.id ?? null,
            worldRevision: meshDirty ? prev.worldRevision + 1 : prev.worldRevision,
            popups: [
              ...prev.popups.filter((p) => now - p.createdAt < 2200),
              ...payload.popups,
            ].slice(-18),
          }));
        },
      });

      void get().refreshServers();
    },

    refreshServers: async () => {
      const res = await mpClient.fetchServerList();
      if (res) {
        set({ mpServerList: res.servers, mpStorageKind: res.storage });
      }
    },

    updatePlayerProfile: (patch) => {
      const next = { ...get().mpProfile, ...patch };
      savePlayerProfile(next);
      set({ mpProfile: next });
    },

    createAndJoinServer: async (opts) => {
      const profile = get().mpProfile;
      const created = await mpClient.createPersistentServer({
        name: opts.name,
        description: opts.description,
        creatorName: profile.name,
        password: opts.password,
        alwaysRunning: opts.alwaysRunning,
      });
      if (!created.ok || !created.server) {
        return { ok: false, error: created.error ?? 'Error al crear servidor' };
      }
      return get().joinMultiplayerServer(created.server.id, opts.password);
    },

    joinMultiplayerServer: async (serverId, password) => {
      const state = get();
      const res = await mpClient.joinServer({
        serverId,
        profile: state.mpProfile,
        password,
        baski: state.customBaski,
        authToken: state.authToken,
      });
      if (!res.ok || !res.payload) {
        soundManager.playError();
        return { ok: false, error: res.error ?? 'No se pudo conectar al servidor' };
      }
      applyJoinedRoom(res.payload);
      return { ok: true };
    },

    leaveMultiplayerServer: () => {
      mpClient.leaveServer();
      soundManager.playClick();
      const state = get();
      const booted = initSoloEngineWithOwner(loadInitialOrAutosave(), state.mpProfile, state.customBaski, true);
      soloEngine = booted.engine;
      lastSoloWorldRevision = soloEngine.worldRevision;
      const snap = cloneState(soloEngine.state);
      set((s) => ({
        ...snap,
        simSpeed: 1,
        mpConnectedServer: null,
        mpPlayers: [],
        mpChat: [],
        mpYourSimId: null,
        selectedSimId: booted.ownedSimId,
        selectedBuildingId: null,
        interiorBuildingId: null,
        mode: 'life',
        worldRevision: s.worldRevision + 1,
      }));
      get().pushNotification('Modo Solitario', 'Has regresado a tu partida local.', 'info');
    },

    resetActiveServer: async () => {
      const state = get();
      if (state.mpConnectedServer) {
        const res = await mpClient.resetCurrentServer();
        if (!res.ok) {
          soundManager.playError();
          get().pushNotification('No autorizado', res.error ?? 'Activa Admin Manual para resetear.', 'warning');
          return res;
        }
        soundManager.playBuild();
        set({
          mode: 'town',
          interiorBuildingId: null,
          selectedBuildingId: null,
          archToolKind: null,
          furnitureToolType: null,
        });
        return { ok: true };
      }

      if ((state.townControlMode ?? 'ai') !== 'admin') {
        soundManager.playError();
        const msg = 'Activa "Admin Manual" en Modo Poblado para poder resetear el poblado.';
        get().pushNotification('Solo Admin', msg, 'warning');
        return { ok: false, error: msg };
      }
      const fresh = createInitialGameState();
      fresh.townControlMode = 'admin';
      fresh.townAdminName = state.townAdminName ?? state.mpProfile.name;
      const booted = initSoloEngineWithOwner(fresh, state.mpProfile, state.customBaski, true);
      soloEngine = booted.engine;
      lastSoloWorldRevision = soloEngine.worldRevision;
      soundManager.playBuild();
      set((s) => ({
        ...cloneState(soloEngine.state),
        mode: 'town',
        interiorBuildingId: null,
        selectedBuildingId: null,
        archToolKind: null,
        furnitureToolType: null,
        selectedSimId: booted.ownedSimId,
        worldRevision: s.worldRevision + 1,
      }));
      get().pushNotification('🔄 Poblado reseteado', 'El mundo ha vuelto al Día 1 con viviendas más grandes.', 'warning');
      return { ok: true };
    },

    sendChatMessage: (text) => {
      mpClient.sendChat(text);
    },

    // =========================================================================
    // LOCAL SOLO PERSISTENCE
    // =========================================================================
    saveToSlot: (slotName = 'autosave') => {
      try {
        const s = get();
        const data: GameStateData = {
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
          townControlMode: s.townControlMode,
          townAdminName: s.townAdminName,
          unlockedSectors: s.unlockedSectors,
          memorials: s.memorials,
          schoolBus: s.schoolBus,
          economy: s.economy,
          dailyStats: s.dailyStats,
        };
        localStorage.setItem(`${STORAGE_PREFIX}${slotName}`, JSON.stringify({ ...data, savedAt: new Date().toISOString() }));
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
        if (get().mpConnectedServer) mpClient.leaveServer();
        const raw = localStorage.getItem(`${STORAGE_PREFIX}${slotName}`);
        if (!raw) return false;
        const parsed = JSON.parse(raw) as GameStateData;
        if (!parsed || !Array.isArray(parsed.buildings) || !Array.isArray(parsed.sims)) return false;
        const curState = get();
        const booted = initSoloEngineWithOwner(parsed, curState.mpProfile, curState.customBaski, true);
        soloEngine = booted.engine;
        lastSoloWorldRevision = soloEngine.worldRevision;
        soundManager.playBuild();
        set((s) => ({
          ...cloneState(soloEngine.state),
          mpConnectedServer: null,
          mpPlayers: [],
          mpChat: [],
          selectedSimId: booted.ownedSimId,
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
            // skip
          }
        }
      }
      return slots.sort((a, b) => (a.name === 'autosave' ? -1 : b.savedAt.localeCompare(a.savedAt)));
    },

    deleteSaveSlot: (slotName) => {
      localStorage.removeItem(`${STORAGE_PREFIX}${slotName}`);
    },

    exportSaveJson: () => {
      const s = get();
      return JSON.stringify(
        {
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
          townControlMode: s.townControlMode,
          townAdminName: s.townAdminName,
          unlockedSectors: s.unlockedSectors,
          memorials: s.memorials,
          schoolBus: s.schoolBus,
          economy: s.economy,
          dailyStats: s.dailyStats,
        },
        null,
        2,
      );
    },

    importSaveJson: (json) => {
      try {
        const parsed = JSON.parse(json) as GameStateData;
        if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.buildings) || !Array.isArray(parsed.sims)) {
          return { ok: false, error: 'Formato JSON inválido o versión incompatible.' };
        }
        if (get().mpConnectedServer) mpClient.leaveServer();
        const curState = get();
        const booted = initSoloEngineWithOwner(parsed, curState.mpProfile, curState.customBaski, true);
        soloEngine = booted.engine;
        lastSoloWorldRevision = soloEngine.worldRevision;
        soundManager.playBuild();
        set((s) => ({
          ...cloneState(soloEngine.state),
          mpConnectedServer: null,
          mpPlayers: [],
          mpChat: [],
          selectedSimId: booted.ownedSimId,
          selectedBuildingId: null,
          interiorBuildingId: null,
          mode: 'life',
          worldRevision: s.worldRevision + 1,
        }));
        get().saveToSlot('autosave');
        return { ok: true };
      } catch {
        return { ok: false, error: 'No se pudo leer el archivo JSON.' };
      }
    },

    resetWorld: () => {
      if (get().mpConnectedServer) mpClient.leaveServer();
      const curState = get();
      const booted = initSoloEngineWithOwner(createInitialGameState(), curState.mpProfile, curState.customBaski, true);
      soloEngine = booted.engine;
      lastSoloWorldRevision = soloEngine.worldRevision;
      soundManager.playBuild();
      set((s) => ({
        ...cloneState(soloEngine.state),
        mpConnectedServer: null,
        mpPlayers: [],
        mpChat: [],
        selectedSimId: booted.ownedSimId,
        selectedBuildingId: null,
        interiorBuildingId: null,
        mode: 'life',
        worldRevision: s.worldRevision + 1,
      }));
      get().saveToSlot('autosave');
      get().pushNotification('Nueva ciudad iniciada', 'BilboSim ha sido reiniciada con tu Baski en Nv.0.', 'info');
    },
  };
});
