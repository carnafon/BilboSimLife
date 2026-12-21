import { create } from 'zustand';
import {
  BuildingTypeId,
  FloatingPopup,
  FurnitureType,
  GameMode,
  GameNotification,
  GameStateData,
  GraphicsQuality,
  WeatherType,
} from '../types/game';
import {
  ChatMessage,
  ClientAction,
  OnlinePlayer,
  PersistentServerMeta,
  RoomJoinedPayload,
  ServerSummary,
  WorldSyncPayload,
} from '../types/multiplayer';
import {
  BUILDING_CATALOG,
  getBuildingWorldCenter,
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
    buildings: s.buildings.map((b) => ({ ...b, stock: { ...b.stock }, furniture: [...b.furniture] })),
    sims: s.sims.map((sim) => ({
      ...sim,
      needs: { ...sim.needs },
      skills: { ...sim.skills },
      relationships: { ...sim.relationships },
    })),
    deliveries: s.deliveries.map((d) => ({ ...d })),
    townStorage: { ...s.townStorage },
    economyHistory: [...s.economyHistory],
    dailyStats: { ...s.dailyStats },
  };
}

let soloEngine = new AuthoritativeWorldSim(loadInitialOrAutosave());
let cameraReqCounter = 1;
let mpInitialized = false;

export interface GameStore extends GameStateData {
  // UI & Runtime state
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
  showServerModal: boolean;
  showWelcome: boolean;
  notifications: GameNotification[];
  popups: FloatingPopup[];
  cameraRequest: CameraRequest | null;
  worldRevision: number;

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
  setShowServerModal: (open: boolean) => void;
  dismissWelcome: () => void;
  requestCameraFocus: (x: number, z: number, distance?: number, polar?: number) => void;

  // Gameplay actions (automatically solo OR server-authoritative multiplayer!)
  canPlaceBuilding: (typeId: BuildingTypeId, gx: number, gz: number) => { ok: boolean; reason?: string };
  placeBuilding: (typeId: BuildingTypeId, gx: number, gz: number, rotation?: 0 | 1 | 2 | 3) => boolean;
  upgradeBuilding: (buildingId: string) => boolean;
  demolishBuilding: (buildingId: string) => void;
  setShopPriceMultiplier: (buildingId: string, mult: number) => void;
  adjustNpcWorkers: (buildingId: string, delta: number) => void;
  toggleBuildingOpen: (buildingId: string) => void;
  buyFurniture: (buildingId: string, type: FurnitureType, localX?: number, localZ?: number) => boolean;
  removeFurniture: (buildingId: string, furnitureId: string) => void;
  spawnNewSim: (homeBuildingId: string) => boolean;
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

const initialProfile = loadOrCreatePlayerProfile();
const initialSnapshot = cloneState(soloEngine.state);

export const useGameStore = create<GameStore>((set, get) => {
  /** Shared dispatcher: sends action to persistent server when online, or runs locally in solo mode */
  const runAction = (action: ClientAction, soundKind: 'click' | 'build' = 'click'): boolean => {
    const state = get();
    if (state.mpConnectedServer) {
      if (soundKind === 'build') soundManager.playBuild();
      else soundManager.playClick();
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
    else soundManager.playClick();

    set((s) => ({
      ...cloneState(soloEngine.state),
      simSpeed: soloEngine.simSpeed,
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
    set((s) => ({
      ...cloneState(payload.state),
      simSpeed: payload.simSpeed,
      mpConnectedServer: payload.server,
      mpPlayers: payload.players,
      mpChat: payload.chat,
      mpYourSimId: payload.yourSimId,
      selectedSimId: payload.yourSimId ?? payload.state.sims[0]?.id ?? null,
      selectedBuildingId: null,
      interiorBuildingId: null,
      mode: 'life',
      showServerModal: false,
      showWelcome: false,
      worldRevision: s.worldRevision + 1,
      popups: [],
    }));
    get().pushNotification(
      `Conectado a ${payload.server.name}`,
      `${payload.players.length} jugador(es) online · Mundo persistente sincronizado.`,
      'success',
    );
  };

  return {
    ...initialSnapshot,

    mode: 'life',
    simSpeed: 1,
    selectedSimId: initialSnapshot.sims[0]?.id ?? null,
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
    showServerModal: false,
    showWelcome: true,
    notifications: [
      {
        id: 'welcome_notif',
        timestamp: Date.now(),
        title: 'BilboSimLife 3D Multijugador',
        message: 'Juega en solitario o únete a un Servidor Persistente online desde la barra superior.',
        tone: 'info',
      },
    ],
    popups: [],
    cameraRequest: null,
    worldRevision: 1,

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
          furnitureToolType: mode === 'interior' ? state.furnitureToolType : null,
        };
        if (mode !== 'interior') patch.interiorBuildingId = null;
        if (mode === 'town' || mode === 'build') patch.followSelectedSim = false;
        return patch;
      });
    },

    setSimSpeed: (speed) => {
      runAction({ type: 'setSimSpeed', speed });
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
        camReq = { id: ++cameraReqCounter, x: c.x, y: 1.5, z: c.z, distance: 26, polar: 0.88 };
      }
      set({ selectedBuildingId: buildingId, followSelectedSim: false, cameraRequest: camReq });
    },

    enterInterior: (buildingId) => {
      const b = get().buildings.find((item) => item.id === buildingId);
      if (!b || !BUILDING_CATALOG[b.typeId].hasInterior) return;
      soundManager.playClick();
      const def = BUILDING_CATALOG[b.typeId];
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
      set({ mode: 'life', interiorBuildingId: null, furnitureToolType: null });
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
            ? { id: ++cameraReqCounter, x: sim.x, y: 1, z: sim.z, distance: 18, polar: 0.95, followSimId: sim.id }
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
      runAction({ type: 'setWeather', weather });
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

    setShowServerModal: (showServerModal) => {
      soundManager.playClick();
      set({ showServerModal });
      if (showServerModal) {
        void get().refreshServers();
      }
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
        dailyStats: state.dailyStats,
      });
      return tempEngine.canPlaceBuilding(typeId, gx, gz);
    },

    placeBuilding: (typeId, gx, gz, rotationOverride) => {
      const rotation = rotationOverride ?? get().buildRotation;
      return runAction({ type: 'placeBuilding', typeId, gx, gz, rotation }, 'build');
    },

    upgradeBuilding: (buildingId) => runAction({ type: 'upgradeBuilding', buildingId }, 'build'),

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

    buyFurniture: (buildingId, furnitureType, localX, localZ) =>
      runAction({ type: 'buyFurniture', buildingId, furnitureType, localX, localZ }, 'build'),

    removeFurniture: (buildingId, furnitureId) => {
      runAction({ type: 'removeFurniture', buildingId, furnitureId });
    },

    spawnNewSim: (homeBuildingId) => runAction({ type: 'spawnNewSim', homeBuildingId }, 'build'),

    commandSimMove: (simId, worldX, worldZ) => {
      runAction({ type: 'commandSimMove', simId, worldX, worldZ });
    },

    commandSimAtBuilding: (simId, buildingId, preferredAction) => {
      runAction({ type: 'commandSimAtBuilding', simId, buildingId, preferredAction });
    },

    commandSimSocialize: (simId, targetSimId) => {
      runAction({ type: 'commandSimSocialize', simId, targetSimId });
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

      set((prev) => ({
        ...cloneState(soloEngine.state),
        popups: [...prev.popups.filter((p) => now - p.createdAt < 2200), ...res.popups].slice(-18),
        notifications:
          res.announcements.length > 0
            ? [
                ...res.announcements.map((a) => ({ id: makeId('n'), timestamp: now, ...a })),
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

          set((prev) => ({
            ...cloneState(payload.state),
            simSpeed: payload.simSpeed,
            mpPlayers: payload.players,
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
      const profile = get().mpProfile;
      const res = await mpClient.joinServer({ serverId, profile, password });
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
      soloEngine = new AuthoritativeWorldSim(loadInitialOrAutosave());
      const snap = cloneState(soloEngine.state);
      set((s) => ({
        ...snap,
        simSpeed: 1,
        mpConnectedServer: null,
        mpPlayers: [],
        mpChat: [],
        mpYourSimId: null,
        selectedSimId: snap.sims[0]?.id ?? null,
        selectedBuildingId: null,
        interiorBuildingId: null,
        mode: 'life',
        worldRevision: s.worldRevision + 1,
      }));
      get().pushNotification('Modo Solitario', 'Has regresado a tu partida local.', 'info');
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
        soloEngine = new AuthoritativeWorldSim(parsed);
        soundManager.playBuild();
        set((s) => ({
          ...cloneState(soloEngine.state),
          mpConnectedServer: null,
          mpPlayers: [],
          mpChat: [],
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
        soloEngine = new AuthoritativeWorldSim(parsed);
        soundManager.playBuild();
        set((s) => ({
          ...cloneState(soloEngine.state),
          mpConnectedServer: null,
          mpPlayers: [],
          mpChat: [],
          selectedSimId: parsed.sims[0]?.id ?? null,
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
      soloEngine = new AuthoritativeWorldSim(createInitialGameState());
      soundManager.playBuild();
      set((s) => ({
        ...cloneState(soloEngine.state),
        mpConnectedServer: null,
        mpPlayers: [],
        mpChat: [],
        selectedSimId: soloEngine.state.sims[0]?.id ?? null,
        selectedBuildingId: null,
        interiorBuildingId: null,
        mode: 'life',
        worldRevision: s.worldRevision + 1,
      }));
      get().saveToSlot('autosave');
      get().pushNotification('Nueva ciudad iniciada', 'BilboSim ha sido reiniciada con éxito.', 'info');
    },
  };
});
