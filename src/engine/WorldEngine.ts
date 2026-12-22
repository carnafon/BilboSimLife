import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  ARCH_CATALOG,
  BUILDING_CATALOG,
  CELL_SIZE,
  FURNITURE_CATALOG,
  canPlaceArchElementAt,
  canPlaceFurnitureAt,
  getBuildingWorldCenter,
  getHouseInteriorSize,
  getRotatedFootprint,
  getSeasonForDay,
  getUnlockedWorldBounds,
  isAsteNagusiaActive,
  isBuiltInRoadCell,
  normalizeUnlockedSectors,
  snapArchElementPlacement,
} from '../data/catalog';
import { useGameStore } from '../store/useGameStore';
import { ArchElementKind, Building, BuildingTypeId, FurnitureType, GraphicsQuality, WorldHazardEffect } from '../types/game';
import { TextureLibrary } from './textures';
import { BuildingMeshHandle, createBuildingMesh } from './BuildingMeshFactory';
import { SimVisualRig, animateSimRig, createSimRig, hashAppearance } from './SimMeshFactory';
import {
  EmergencyVehicleVisual,
  PetVisualRig,
  SchoolBusVisual,
  VehicleVisual,
  animatePetRig,
  createDeliveryTruckMesh,
  createFireTruckMesh,
  createPersonalVehicleMesh,
  createPetRig,
  createPoliceCarMesh,
  createSchoolBusMesh,
  createTownCarMesh,
  samplePolyline,
} from './VehicleFactory';
import { EnvironmentRig, buildBilbaoEnvironment } from './EnvironmentBuilder';
import { soundManager } from './audio';
import { mpClient } from '../multiplayer/mpClient';
import { touchInput } from './touchInputBridge';

interface AmbientCar {
  visual: VehicleVisual;
  loop: Array<{ x: number; z: number }>;
  t: number;
  speed: number;
}

interface ActivePointerInfo {
  x: number;
  y: number;
  downX: number;
  downY: number;
  pointerType: string;
}

export interface ScreenPopupItem {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  opacity: number;
  isNameplate?: boolean;
}

const TILT_PRESETS = [0.86, 0.46, 1.18] as const;

const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uWarmth: { value: 0.0 },
    uVignette: { value: 0.16 },
    uSaturation: { value: 1.07 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uWarmth;
    uniform float uVignette;
    uniform float uSaturation;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      // Subtle saturation & crisp cinematic contrast
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      // Warm golden-hour tint during sunrise/sunset
      col.r *= 1.0 + uWarmth * 0.08;
      col.g *= 1.0 + uWarmth * 0.025;
      col.b *= 1.0 - uWarmth * 0.055;
      // Gentle atmospheric corner vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette * 2.2;
      col *= clamp(vig, 0.72, 1.0);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
    }
  `,
};

export class WorldEngine {
  private container: HTMLElement;
  private onPopupsUpdate?: (items: ScreenPopupItem[]) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TextureLibrary;
  private env: EnvironmentRig;
  private composer: EffectComposer | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private gtaoPass: GTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private interiorWarmLight: THREE.PointLight;
  private resizeObserver: ResizeObserver | null = null;

  private buildingHandles = new Map<string, BuildingMeshHandle>();
  private buildingHashes = new Map<string, string>();
  private simRigs = new Map<string, SimVisualRig>();
  private simVehicles = new Map<string, { type: string; mesh: THREE.Group }>();
  private petRigs = new Map<string, PetVisualRig>();
  private emergencyVisuals = new Map<string, { kind: 'fire_truck' | 'police_car'; visual: EmergencyVehicleVisual }>();
  private lastPopupEmitAt = 0;
  private deliveryMeshes = new Map<string, VehicleVisual>();
  private schoolBusVisual: SchoolBusVisual | null = null;
  private hazardVisuals = new Map<
    string,
    {
      group: THREE.Group;
      light: THREE.PointLight;
      effect: WorldHazardEffect;
      meteorObj?: THREE.Object3D;
      blastRing?: THREE.Mesh;
    }
  >();
  private ambientCars: AmbientCar[] = [];

  private buildingsGroup = new THREE.Group();
  private simsGroup = new THREE.Group();
  private petsGroup = new THREE.Group();
  private vehiclesGroup = new THREE.Group();
  private hazardsGroup = new THREE.Group();

  // Build ghost preview + ground click marker
  private buildGhost: THREE.Mesh;
  private buildGridHelper: THREE.GridHelper;
  private hoverCell: { gx: number; gz: number } | null = null;
  private clickRipple: THREE.Mesh;
  private clickRippleAge = 99;

  // Camera spherical rig
  private camTarget = new THREE.Vector3(0, 0.5, -6);
  private desiredTarget = new THREE.Vector3(0, 0.5, -6);
  private camDistance = 52;
  private desiredDistance = 52;
  private camPolar = 0.86; // radians from vertical
  private desiredPolar = 0.86;
  private camAzimuth = 0.42;
  private desiredAzimuth = 0.42;

  // Input state (mouse + multi-touch)
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private keys = new Set<string>();
  private dragMode: 'none' | 'pan' | 'orbit' = 'none';
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private activePointers = new Map<number, ActivePointerInfo>();
  private hadMultiTouch = false;
  private lastPinchDist = 0;
  private lastPinchAngle = 0;
  private lastPinchMid = { x: 0, y: 0 };
  private lastTiltPresetReq = 0;
  private tiltPresetIdx = 0;
  private lastResetCamReq = 0;
  private baskiJoyThrottle = 0;

  // Lifecycle tracking
  private rafId = 0;
  private lastFrameTime = performance.now();
  private elapsed = 0;
  private lastWorldRevision = -1;
  private lastCameraRequestId = -1;
  private lastQuality: GraphicsQuality = 'high';
  private shadowFrameCounter = 0;
  private lastPopupCount = 0;
  private lastUnlockedSectorsKey = '';
  private openCutawayIds = new Set<string>();
  private disposed = false;

  constructor(container: HTMLElement, onPopupsUpdate?: (items: ScreenPopupItem[]) => void) {
    this.container = container;
    this.onPopupsUpdate = onPopupsUpdate;

    const quality = useGameStore.getState().graphicsQuality;
    this.lastQuality = quality;

    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    const isPortrait = initH > initW;
    if (isPortrait) {
      this.camDistance = 64;
      this.desiredDistance = 64;
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(initW, initH);
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : quality === 'medium' ? 1.15 : 1),
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      isPortrait ? 52 : 46,
      initW / Math.max(1, initH),
      0.5,
      900,
    );

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = new TextureLibrary(maxAniso);
    this.env = buildBilbaoEnvironment(this.scene, this.renderer, this.textures, quality);

    this.scene.add(this.buildingsGroup, this.simsGroup, this.petsGroup, this.vehiclesGroup, this.hazardsGroup);

    // Movable cozy indoor light for open house interiors
    this.interiorWarmLight = new THREE.PointLight('#ffd699', 0, 22, 1.4);
    this.interiorWarmLight.position.set(0, 4.2, 0);
    this.scene.add(this.interiorWarmLight);

    // Build EffectComposer postprocessing pipeline (Bloom + Output + Cinematic Grade)
    this.setupPostProcessing(initW, initH, quality);

    // Subtle build-mode grid overlay
    this.buildGridHelper = new THREE.GridHelper(112, 28, '#38bdf8', '#475569');
    this.buildGridHelper.position.y = 0.14;
    (this.buildGridHelper.material as THREE.Material).transparent = true;
    (this.buildGridHelper.material as THREE.Material).opacity = 0.25;
    this.buildGridHelper.visible = false;
    this.scene.add(this.buildGridHelper);

    // Placement ghost preview box
    this.buildGhost = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0.48,
        roughness: 0.3,
      }),
    );
    this.buildGhost.visible = false;
    this.scene.add(this.buildGhost);

    // Ground walk-to destination ripple
    const rippleGeo = new THREE.RingGeometry(0.25, 0.45, 24);
    rippleGeo.rotateX(-Math.PI / 2);
    this.clickRipple = new THREE.Mesh(
      rippleGeo,
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      }),
    );
    this.clickRipple.position.y = 0.12;
    this.scene.add(this.clickRipple);

    this.spawnAmbientTraffic();
    this.syncWorldMeshes();
    this.attachEvents();
    this.updateCameraTransform(1);
    this.animate();
  }

  private setupPostProcessing(w: number, h: number, quality: GraphicsQuality) {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (this.composerTarget) {
      this.composerTarget.dispose();
      this.composerTarget = null;
    }
    if (this.gtaoPass) {
      this.gtaoPass.dispose();
      this.gtaoPass = null;
    }
    this.bloomPass = null;
    this.gradePass = null;

    if (quality === 'low') return;

    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const rt = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
      type: THREE.HalfFloatType,
      samples: isWebGL2 && quality === 'high' ? 4 : 0,
    });
    this.composerTarget = rt;

    const composer = new EffectComposer(this.renderer, rt);
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(w, h);

    const renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(renderPass);

    // Half-resolution Ground-Truth Ambient Occlusion (GTAO): same soft contact shadows at ~75% lower GPU cost!
    if (quality === 'high' && isWebGL2) {
      const gtaoW = Math.max(1, Math.floor(w * 0.5));
      const gtaoH = Math.max(1, Math.floor(h * 0.5));
      const gtaoPass = new GTAOPass(this.scene, this.camera, gtaoW, gtaoH);
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.blendIntensity = 0.46;
      gtaoPass.updateGtaoMaterial({
        radius: 0.72,
        distanceExponent: 1.4,
        thickness: 1.0,
        scale: 1.0,
        samples: 8,
        distanceFallOff: 0.9,
      });
      gtaoPass.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 4,
        radiusExponent: 1,
        rings: 2,
        samples: 8,
      });
      composer.addPass(gtaoPass);
      this.gtaoPass = gtaoPass;
    }

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, w), Math.max(1, h)),
      quality === 'high' ? 0.28 : 0.2,
      0.52,
      0.95,
    );
    const outputPass = new OutputPass();
    const gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
    gradePass.enabled = quality === 'high';

    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    composer.addPass(gradePass);

    this.composer = composer;
    this.bloomPass = bloomPass;
    this.gradePass = gradePass;
  }

  private spawnAmbientTraffic() {
    // Strictly aligned to real paved avenues: Z = -4 (gz=-1), Z = -28 (gz=-7), Z = 20 (gz=5), Z = 40 (gz=10)
    // and real vertical streets / bridges: X = -24 (gx=-6), X = 0 (gx=0), X = 28 (gx=7). ZERO grass shortcuts!
    const northWestLoop = [
      { x: -24, z: -4 },
      { x: 0, z: -4 },
      { x: 0, z: -28 },
      { x: -24, z: -28 },
      { x: -24, z: -4 },
    ];
    const northEastLoop = [
      { x: 0, z: -4 },
      { x: 28, z: -4 },
      { x: 28, z: -28 },
      { x: 0, z: -28 },
      { x: 0, z: -4 },
    ];
    const bridgeLoop = [
      { x: 0, z: -4 },
      { x: 0, z: 20 },
      { x: 28, z: 20 },
      { x: 28, z: -4 },
      { x: 0, z: -4 },
    ];
    const southLoop = [
      { x: -24, z: 20 },
      { x: 28, z: 20 },
      { x: 28, z: 40 },
      { x: -24, z: 40 },
      { x: -24, z: 20 },
    ];

    const specs: Array<{ color: string; loop: Array<{ x: number; z: number }>; t: number; speed: number }> = [
      { color: '#cbd5e1', loop: northWestLoop, t: 0.12, speed: 0.048 },
      { color: '#1d4ed8', loop: northEastLoop, t: 0.56, speed: 0.044 },
      { color: '#b91c1c', loop: bridgeLoop, t: 0.25, speed: 0.044 },
      { color: '#f8fafc', loop: bridgeLoop, t: 0.72, speed: 0.038 },
      { color: '#334155', loop: southLoop, t: 0.4, speed: 0.035 },
    ];

    for (const s of specs) {
      const visual = createTownCarMesh(s.color);
      this.vehiclesGroup.add(visual.group);
      this.ambientCars.push({ visual, loop: s.loop, t: s.t, speed: s.speed });
    }
  }

  private disposeBuildingObject(root: THREE.Object3D) {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
      }
    });
  }

  private syncWorldMeshes() {
    const state = useGameStore.getState();
    this.lastWorldRevision = state.worldRevision;

    const placedRoadSet = new Set(
      state.buildings.filter((b) => b.typeId === 'road_tile').map((b) => `${b.gx},${b.gz}`),
    );
    const roadCtx = {
      hasRoadAt: (gx: number, gz: number) =>
        placedRoadSet.has(`${gx},${gz}`) || isBuiltInRoadCell(gx, gz, state.unlockedSectors),
    };

    // Differential / incremental building sync: ONLY rebuild buildings that actually changed (eliminates stutters + VRAM leaks!)
    const activeBuildingIds = new Set(state.buildings.map((b) => b.id));
    for (const [id, handle] of this.buildingHandles.entries()) {
      if (!activeBuildingIds.has(id)) {
        this.buildingsGroup.remove(handle.root);
        this.disposeBuildingObject(handle.root);
        this.buildingHandles.delete(id);
        this.buildingHashes.delete(id);
      }
    }

    for (const b of state.buildings) {
      const roadMask =
        b.typeId === 'road_tile'
          ? `${Number(roadCtx.hasRoadAt(b.gx, b.gz - 1))}${Number(roadCtx.hasRoadAt(b.gx, b.gz + 1))}${Number(roadCtx.hasRoadAt(b.gx + 1, b.gz))}${Number(roadCtx.hasRoadAt(b.gx - 1, b.gz))}${Number(roadCtx.hasRoadAt(b.gx + 1, b.gz + 1))}${Number(roadCtx.hasRoadAt(b.gx - 1, b.gz + 1))}${Number(roadCtx.hasRoadAt(b.gx + 1, b.gz - 1))}${Number(roadCtx.hasRoadAt(b.gx - 1, b.gz - 1))}`
          : '';
      const nextHash = JSON.stringify([
        b.typeId,
        b.name,
        b.gx,
        b.gz,
        b.rotation,
        b.level,
        b.expansionLevel ?? 0,
        b.floorMaterial ?? 'parquet',
        b.wallPaint ?? 'crema',
        Boolean(b.hasSecondFloor),
        b.ownerSimId ?? null,
        b.isOpen,
        roadMask,
        b.furniture,
        b.archElements ?? null,
      ]);
      if (this.buildingHashes.get(b.id) === nextHash && this.buildingHandles.has(b.id)) {
        continue;
      }
      const prev = this.buildingHandles.get(b.id);
      if (prev) {
        this.buildingsGroup.remove(prev.root);
        this.disposeBuildingObject(prev.root);
      }
      const handle = createBuildingMesh(b, this.textures, roadCtx);
      this.buildingsGroup.add(handle.root);
      this.buildingHandles.set(b.id, handle);
      this.buildingHashes.set(b.id, nextHash);
    }

    // Sync Sim rigs (preserve existing rigs, add new ones, remove deleted ones)
    const activeIds = new Set(state.sims.map((s) => s.id));
    for (const [id, rig] of this.simRigs.entries()) {
      if (!activeIds.has(id)) {
        this.simsGroup.remove(rig.root);
        this.simRigs.delete(id);
      }
    }
    for (const sim of state.sims) {
      const existing = this.simRigs.get(sim.id);
      const nextHash = hashAppearance(sim.appearance);
      if (!existing || existing.appearanceHash !== nextHash) {
        if (existing) {
          this.simsGroup.remove(existing.root);
        }
        const rig = createSimRig(sim);
        rig.root.position.set(sim.x, 0, sim.z);
        rig.root.rotation.y = sim.facing;
        this.simsGroup.add(rig.root);
        this.simRigs.set(sim.id, rig);
      }
    }

    // Dynamically expand terrain, La Ría quays/bridges, and build grid when map sectors unlock!
    const sectors = normalizeUnlockedSectors(state.unlockedSectors);
    const sectorsKey = [...sectors].sort().join('|');
    if (sectorsKey !== this.lastUnlockedSectorsKey) {
      this.lastUnlockedSectorsKey = sectorsKey;
      this.env.syncUnlockedSectors(sectors, this.textures);
      const wb = getUnlockedWorldBounds(sectors);
      const maxSpan = Math.max(wb.maxX - wb.minX, wb.maxZ - wb.minZ);
      const gridSize = Math.ceil(maxSpan / CELL_SIZE) * CELL_SIZE;
      const divisions = Math.max(28, Math.round(gridSize / CELL_SIZE));
      this.scene.remove(this.buildGridHelper);
      this.buildGridHelper = new THREE.GridHelper(gridSize, divisions, '#38bdf8', '#475569');
      this.buildGridHelper.position.set((wb.minX + wb.maxX) / 2, 0.14, (wb.minZ + wb.maxZ) / 2);
      (this.buildGridHelper.material as THREE.Material).transparent = true;
      (this.buildGridHelper.material as THREE.Material).opacity = 0.25;
      this.buildGridHelper.visible = state.mode === 'build';
      this.scene.add(this.buildGridHelper);
    }
  }

  private syncSchoolBus(nightFactor: number, dt: number) {
    const bus = useGameStore.getState().schoolBus;
    if (!bus || !bus.active) {
      if (this.schoolBusVisual) {
        this.schoolBusVisual.group.visible = false;
      }
      return;
    }

    if (!this.schoolBusVisual) {
      this.schoolBusVisual = createSchoolBusMesh();
      this.schoolBusVisual.group.position.set(bus.x, 0.08, bus.z);
      this.schoolBusVisual.group.rotation.y = bus.yaw;
      this.vehiclesGroup.add(this.schoolBusVisual.group);
    }

    const vis = this.schoolBusVisual;
    vis.group.visible = true;

    const alpha = Math.min(1, dt * 11);
    const dist = Math.hypot(bus.x - vis.group.position.x, bus.z - vis.group.position.z);
    if (dist > 14) {
      vis.group.position.set(bus.x, 0.08, bus.z);
      vis.group.rotation.y = bus.yaw;
    } else {
      vis.group.position.x += (bus.x - vis.group.position.x) * alpha;
      vis.group.position.z += (bus.z - vis.group.position.z) * alpha;
      let dYaw = bus.yaw - vis.group.rotation.y;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      vis.group.rotation.y += dYaw * Math.min(1, dt * 10);
    }

    vis.headlights.emissiveIntensity = 0.35 + nightFactor * 2.5;
    vis.taillights.emissiveIntensity = 0.3 + nightFactor * 2.0;

    // Flashing red/amber warning beacons & swing-out STOP sign when stopping at a house!
    const pulse = bus.flashingLights ? (Math.sin(this.elapsed * 12) > 0 ? 2.6 : 0.2) : 0.1;
    vis.flashers.emissiveIntensity = pulse;
    const targetStopAngle = bus.flashingLights ? -Math.PI / 2 : 0;
    vis.stopSignPivot.rotation.y += (targetStopAngle - vis.stopSignPivot.rotation.y) * Math.min(1, dt * 10);

    // Show child passenger silhouettes inside the bus windows
    const count = bus.passengerIds.length;
    vis.passengerHeads.forEach((head, idx) => {
      head.visible = idx < count;
    });
  }

  private syncHazardEffects() {
    const effects = useGameStore.getState().hazardEffects ?? [];
    const now = Date.now();
    const activeIds = new Set(effects.filter((e) => now - e.createdAt < e.durationMs).map((e) => e.id));

    for (const [id, item] of this.hazardVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.hazardsGroup.remove(item.group);
        this.hazardVisuals.delete(id);
      }
    }

    for (const eff of effects) {
      if (!activeIds.has(eff.id)) continue;
      let vis = this.hazardVisuals.get(eff.id);
      if (!vis) {
        const g = new THREE.Group();
        g.position.set(eff.x, 0, eff.z);
        const light = new THREE.PointLight('#bae6fd', 24, 52, 1.4);
        light.position.set(0, 6, 0);
        g.add(light);

        let meteorObj: THREE.Object3D | undefined;
        let blastRing: THREE.Mesh | undefined;

        if (eff.kind === 'lightning') {
          const boltMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.96 });
          const glowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55 });
          let prevX = 0;
          let prevZ = 0;
          const segs = 10;
          for (let i = 0; i < segs; i++) {
            const y0 = (i / segs) * 34;
            const y1 = ((i + 1) / segs) * 34;
            const nextX = i === segs - 1 ? 0 : (Math.random() - 0.5) * 2.4;
            const nextZ = i === segs - 1 ? 0 : (Math.random() - 0.5) * 2.4;
            const dx = nextX - prevX;
            const dy = y1 - y0;
            const dz = nextZ - prevZ;
            const len = Math.hypot(dx, dy, dz);
            const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, len, 6), boltMat);
            const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, len, 6), glowMat);
            const mid = new THREE.Vector3((prevX + nextX) / 2, (y0 + y1) / 2, (prevZ + nextZ) / 2);
            const dir = new THREE.Vector3(dx, dy, dz).normalize();
            const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
            core.position.copy(mid);
            core.quaternion.copy(quat);
            halo.position.copy(mid);
            halo.quaternion.copy(quat);
            g.add(core, halo);
            prevX = nextX;
            prevZ = nextZ;
          }
          const ringGeo = new THREE.RingGeometry(0.4, 1.4, 24);
          ringGeo.rotateX(-Math.PI / 2);
          blastRing = new THREE.Mesh(
            ringGeo,
            new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
          );
          blastRing.position.y = 0.16;
          g.add(blastRing);
          light.color.set('#e0f2fe');
          light.intensity = 48;
        } else if (eff.kind === 'meteor') {
          const mg = new THREE.Group();
          const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.95, 1),
            new THREE.MeshStandardMaterial({ color: '#7c2d12', emissive: '#ea580c', emissiveIntensity: 2.0, roughness: 0.6 }),
          );
          const tail = new THREE.Mesh(
            new THREE.ConeGeometry(1.15, 7.5, 10),
            new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.72 }),
          );
          tail.position.y = 4.0;
          mg.add(rock, tail);
          mg.rotation.z = -0.35;
          mg.position.set(12, 34, -8);
          g.add(mg);
          meteorObj = mg;

          const ringGeo = new THREE.RingGeometry(0.5, 2.0, 24);
          ringGeo.rotateX(-Math.PI / 2);
          blastRing = new THREE.Mesh(
            ringGeo,
            new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
          );
          blastRing.position.y = 0.18;
          blastRing.visible = false;
          g.add(blastRing);
          light.color.set('#fb923c');
        } else if (eff.kind === 'fire') {
          const flameMat = new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.85 });
          const innerMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 });
          for (let i = 0; i < 5; i++) {
            const ang = (i / 5) * Math.PI * 2;
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.9, 8), i % 2 === 0 ? flameMat : innerMat);
            cone.position.set(Math.cos(ang) * 0.45, 0.95, Math.sin(ang) * 0.45);
            g.add(cone);
          }
          light.color.set('#f97316');
          light.position.y = 2.2;
        } else {
          // electric_shock
          const sparkMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.9 });
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const arc = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), sparkMat);
            arc.position.set(Math.cos(ang) * 0.55, 1.15, Math.sin(ang) * 0.55);
            arc.rotation.set(Math.random(), ang, (Math.random() - 0.5) * 1.2);
            g.add(arc);
          }
          light.color.set('#38bdf8');
          light.position.y = 2.0;
        }

        this.hazardsGroup.add(g);
        vis = { group: g, light, effect: eff, meteorObj, blastRing };
        this.hazardVisuals.set(eff.id, vis);
      }

      const t = Math.max(0, Math.min(1, (now - eff.createdAt) / Math.max(100, eff.durationMs)));
      if (eff.kind === 'lightning') {
        const flicker = t < 0.35 ? (Math.sin(t * 90) > -0.2 ? 1 : 0.2) : Math.max(0, 1 - (t - 0.35) / 0.65);
        vis.light.intensity = 52 * flicker;
        if (vis.blastRing) {
          vis.blastRing.scale.setScalar(1 + t * 3.8);
          (vis.blastRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
        }
      } else if (eff.kind === 'meteor') {
        if (t < 0.32 && vis.meteorObj) {
          const p = t / 0.32;
          vis.meteorObj.position.set(12 * (1 - p), 34 * (1 - p) + 0.5, -8 * (1 - p));
          vis.light.intensity = 28;
        } else {
          if (vis.meteorObj) vis.meteorObj.visible = false;
          if (vis.blastRing) {
            const bt = (t - 0.32) / 0.68;
            vis.blastRing.visible = true;
            vis.blastRing.scale.setScalar(1 + bt * 5.2);
            (vis.blastRing.material as THREE.MeshBasicMaterial).opacity = (1 - bt) * 0.9;
            vis.light.intensity = 42 * (1 - bt);
          }
        }
      } else if (eff.kind === 'fire') {
        vis.group.scale.y = 0.85 + Math.sin(this.elapsed * 22) * 0.25;
        vis.light.intensity = (1 - t * 0.7) * (16 + Math.sin(this.elapsed * 28) * 6);
      } else {
        vis.group.rotation.y += 0.25;
        vis.light.intensity = (1 - t) * (Math.sin(this.elapsed * 45) > 0 ? 28 : 4);
      }
    }
  }

  private syncDeliveries(nightFactor: number) {
    const deliveries = useGameStore.getState().deliveries;
    const activeIds = new Set(deliveries.map((d) => d.id));

    for (const [id, vis] of this.deliveryMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.vehiclesGroup.remove(vis.group);
        this.deliveryMeshes.delete(id);
      }
    }

    for (const del of deliveries) {
      let vis = this.deliveryMeshes.get(del.id);
      if (!vis) {
        vis = createDeliveryTruckMesh(del.color);
        this.vehiclesGroup.add(vis.group);
        this.deliveryMeshes.set(del.id, vis);
      }
      const pt = samplePolyline(del.waypoints, del.progress);
      vis.group.position.set(pt.x, 0.08, pt.z);
      vis.group.rotation.y = pt.yaw;
      vis.headlights.emissiveIntensity = 0.25 + nightFactor * 2.5;
      vis.taillights.emissiveIntensity = 0.25 + nightFactor * 2.0;
    }
  }

  private attachEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.fov = h > w ? 52 : 46;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    if (this.gtaoPass) {
      this.gtaoPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const k = e.key.toLowerCase();
    this.keys.add(k);

    const store = useGameStore.getState();
    if (k === 'r' && store.mode === 'build') {
      store.rotateBuildTool();
    } else if (k === 'r' && store.mode === 'interior' && (store.furnitureToolType || store.archToolKind || store.movingFurnitureId)) {
      store.rotateFurnitureTool();
    } else if (k === 'escape') {
      if (store.mode === 'interior') {
        if (store.movingFurnitureId) store.cancelMovingFurniture();
        else if (store.furnitureMoveMode) store.setFurnitureMoveMode(false);
        else if (store.archToolKind) store.setArchTool(null);
        else if (store.furnitureToolType) store.setFurnitureTool(null);
        else store.exitInterior();
      } else if (store.mode === 'build') store.setBuildTool(null);
      else {
        store.selectBuilding(null);
      }
    } else if (k === ' ') {
      e.preventDefault();
      store.setSimSpeed(store.simSpeed === 0 ? 1 : 0);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private updatePointerNDC(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getActiveInteriorFloorY(): number {
    const store = useGameStore.getState();
    if (store.mode === 'interior' && store.interiorBuildingId && store.activeInteriorFloor === 1) {
      const b = store.buildings.find((item) => item.id === store.interiorBuildingId);
      if (b?.hasSecondFloor) return 2.86;
    }
    return 0;
  }

  private raycastGround(): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const fy = this.getActiveInteriorFloorY();
    this.groundPlane.constant = -fy;
    const pt = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, pt) ? pt : null;
  }

  private getTwoPointerMetrics() {
    const pts = Array.from(this.activePointers.values());
    const p1 = pts[0];
    const p2 = pts[1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return {
      dist: Math.hypot(dx, dy),
      angle: Math.atan2(dy, dx),
      mid: { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 },
    };
  }

  private onPointerDown = (e: PointerEvent) => {
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    this.activePointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      downX: e.clientX,
      downY: e.clientY,
      pointerType: e.pointerType,
    });

    if (this.activePointers.size === 1) {
      this.hadMultiTouch = false;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastPointerPos = { x: e.clientX, y: e.clientY };
      if (e.pointerType === 'touch') {
        this.dragMode = useGameStore.getState().touchDragMode;
      } else if (e.button === 2 || e.button === 1 || e.shiftKey) {
        this.dragMode = 'orbit';
      } else if (e.button === 0) {
        this.dragMode = 'pan';
      }
    } else if (this.activePointers.size >= 2) {
      this.hadMultiTouch = true;
      this.dragMode = 'none';
      const m = this.getTwoPointerMetrics();
      this.lastPinchDist = m.dist;
      this.lastPinchAngle = m.angle;
      this.lastPinchMid = m.mid;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const tracked = this.activePointers.get(e.pointerId);
    if (tracked) {
      tracked.x = e.clientX;
      tracked.y = e.clientY;
    }

    // Two-finger multi-touch: pinch zoom + twist rotate + vertical tilt
    if (this.activePointers.size >= 2 && tracked) {
      const m = this.getTwoPointerMetrics();
      if (this.lastPinchDist > 12 && m.dist > 12) {
        const ratio = Math.max(0.85, Math.min(1.18, this.lastPinchDist / m.dist));
        const maxZoom = (useGameStore.getState().unlockedSectors?.length ?? 1) > 1 ? 142 : 96;
        this.desiredDistance = Math.max(10, Math.min(maxZoom, this.desiredDistance * ratio));
      }

      let dAngle = m.angle - this.lastPinchAngle;
      if (dAngle > Math.PI) dAngle -= Math.PI * 2;
      if (dAngle < -Math.PI) dAngle += Math.PI * 2;
      if (Math.abs(dAngle) < 0.45) {
        this.desiredAzimuth -= dAngle * 0.9;
      }

      const midDy = m.mid.y - this.lastPinchMid.y;
      if (Math.abs(midDy) < 40) {
        this.desiredPolar = Math.max(0.32, Math.min(1.36, this.desiredPolar - midDy * 0.0045));
      }

      this.lastPinchDist = m.dist;
      this.lastPinchAngle = m.angle;
      this.lastPinchMid = m.mid;
      if (useGameStore.getState().followSelectedSim) {
        useGameStore.getState().setFollowSelectedSim(false);
      }
      return;
    }

    this.updatePointerNDC(e);

    if (tracked && !this.hadMultiTouch) {
      const dx = e.clientX - this.lastPointerPos.x;
      const dy = e.clientY - this.lastPointerPos.y;
      this.lastPointerPos = { x: e.clientX, y: e.clientY };

      const movedSinceDown = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y,
      );
      const dragThreshold = e.pointerType === 'touch' ? 9 : 4;

      if (this.dragMode === 'orbit' && movedSinceDown > dragThreshold) {
        const rotScale = e.pointerType === 'touch' ? 0.0075 : 0.0065;
        this.desiredAzimuth -= dx * rotScale;
        this.desiredPolar = Math.max(0.32, Math.min(1.36, this.desiredPolar - dy * 0.0055));
        if (useGameStore.getState().followSelectedSim) {
          useGameStore.getState().setFollowSelectedSim(false);
        }
      } else if (this.dragMode === 'pan' && movedSinceDown > dragThreshold) {
        const panScale = this.camDistance * (e.pointerType === 'touch' ? 0.0019 : 0.0016);
        const forward = new THREE.Vector3(-Math.sin(this.camAzimuth), 0, -Math.cos(this.camAzimuth));
        const right = new THREE.Vector3(Math.cos(this.camAzimuth), 0, -Math.sin(this.camAzimuth));
        this.desiredTarget.addScaledVector(right, -dx * panScale);
        this.desiredTarget.addScaledVector(forward, dy * panScale);
        this.clampCameraTarget();
        if (useGameStore.getState().followSelectedSim) {
          useGameStore.getState().setFollowSelectedSim(false);
        }
      }
    }

    // Update live build-mode ghost preview on desktop mouse hover
    // Update live build-mode OR interior furniture ghost preview on desktop mouse hover
    if (e.pointerType !== 'touch') {
      const store = useGameStore.getState();
      if (store.mode === 'build' && store.buildToolType) {
        const hit = this.raycastGround();
        if (hit) {
          const def = BUILDING_CATALOG[store.buildToolType];
          const fp = getRotatedFootprint(def, store.buildRotation);
          const gx = Math.round(hit.x / CELL_SIZE - (fp.widthCells - 1) / 2);
          const gz = Math.round(hit.z / CELL_SIZE - (fp.depthCells - 1) / 2);
          this.hoverCell = { gx, gz };
          this.updateBuildGhost(store.buildToolType, gx, gz);
        }
      } else if (store.mode === 'interior' && store.interiorBuildingId && store.movingFurnitureId) {
        const b = store.buildings.find((item) => item.id === store.interiorBuildingId);
        const movingItem = b?.furniture.find((f) => f.id === store.movingFurnitureId);
        const hit = this.raycastGround();
        if (b && movingItem && hit) {
          const local = this.worldToLocal(b, hit.x, hit.z);
          this.updateFurnitureGhost(
            b,
            movingItem.type,
            local.localX,
            local.localZ,
            (store.furnitureRotation * Math.PI) / 2,
            movingItem.id,
          );
        }
      } else if (store.mode === 'interior' && store.interiorBuildingId && store.archToolKind) {
        const b = store.buildings.find((item) => item.id === store.interiorBuildingId);
        const hit = this.raycastGround();
        if (b && hit) {
          const local = this.worldToLocal(b, hit.x, hit.z);
          this.updateArchGhost(b, store.archToolKind, local.localX, local.localZ, (store.furnitureRotation * Math.PI) / 2);
        }
      } else if (store.mode === 'interior' && store.interiorBuildingId && store.furnitureToolType) {
        const b = store.buildings.find((item) => item.id === store.interiorBuildingId);
        const hit = this.raycastGround();
        if (b && hit) {
          const local = this.worldToLocal(b, hit.x, hit.z);
          this.updateFurnitureGhost(b, store.furnitureToolType, local.localX, local.localZ, (store.furnitureRotation * Math.PI) / 2);
        }
      } else if (!store.pendingBuildPlacement && !store.pendingFurniturePlacement) {
        this.buildGhost.visible = false;
        this.hoverCell = null;
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const tracked = this.activePointers.get(e.pointerId);
    if (!tracked) return;

    try {
      if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    this.activePointers.delete(e.pointerId);

    const isTouch = tracked.pointerType === 'touch';
    const moved = Math.hypot(e.clientX - tracked.downX, e.clientY - tracked.downY);
    const tapThreshold = isTouch ? 14 : 6;
    const wasButton = e.button;

    if (this.activePointers.size === 1) {
      // Transition cleanly back to 1 remaining finger without jump
      const [remaining] = Array.from(this.activePointers.values());
      this.pointerDownPos = { x: remaining.x, y: remaining.y };
      this.lastPointerPos = { x: remaining.x, y: remaining.y };
      this.dragMode = 'none';
      return;
    }

    if (this.activePointers.size === 0) {
      const wasMulti = this.hadMultiTouch;
      this.dragMode = 'none';
      this.hadMultiTouch = false;

      if (e.type === 'pointerup' && !wasMulti && moved < tapThreshold) {
        this.updatePointerNDC(e);
        if (!isTouch && wasButton === 2) {
          const st = useGameStore.getState();
          if (st.mode === 'build') st.rotateBuildTool();
          else if (st.mode === 'interior' && (st.furnitureToolType || st.archToolKind || st.movingFurnitureId)) st.rotateFurnitureTool();
          return;
        }
        if (isTouch || wasButton === 0) {
          this.handleSceneClick(isTouch);
        }
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = 1 + Math.sign(e.deltaY) * 0.12;
    const maxZoom = (useGameStore.getState().unlockedSectors?.length ?? 1) > 1 ? 142 : 96;
    this.desiredDistance = Math.max(10, Math.min(maxZoom, this.desiredDistance * factor));
  };

  private worldToLocal(b: Building, worldX: number, worldZ: number) {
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

  private localToWorld(b: Building, localX: number, localZ: number) {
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

  private updateBuildGhost(typeId: BuildingTypeId, gx: number, gz: number) {
    const def = BUILDING_CATALOG[typeId];
    const store = useGameStore.getState();
    const center = getBuildingWorldCenter(gx, gz, def.widthCells, def.depthCells, store.buildRotation);
    const check = store.canPlaceBuilding(typeId, gx, gz, store.buildRotation);

    this.buildGhost.visible = true;
    const h = typeId === 'road_tile' ? 0.35 : def.category === 'civic' && !def.hasInterior ? 1.0 : 5.0;
    this.buildGhost.scale.set(def.widthCells * CELL_SIZE - 0.2, h, def.depthCells * CELL_SIZE - 0.2);
    this.buildGhost.position.set(center.x, h / 2 + 0.1, center.z);
    this.buildGhost.rotation.y = (store.buildRotation * Math.PI) / 2;
    const mat = this.buildGhost.material as THREE.MeshStandardMaterial;
    mat.color.set(check.ok ? '#22c55e' : '#ef4444');
    return check;
  }

  private updateFurnitureGhost(
    b: Building,
    type: FurnitureType,
    localX: number,
    localZ: number,
    localRot: number,
    ignoreFurnitureId?: string,
  ) {
    const floor = useGameStore.getState().activeInteriorFloor;
    const cat = FURNITURE_CATALOG[type];
    const check = canPlaceFurnitureAt(b, type, localX, localZ, localRot, ignoreFurnitureId, floor);
    const worldPt = this.localToWorld(b, localX, localZ);
    const h = 1.05;
    const floorY = floor === 1 && b.hasSecondFloor ? 2.86 : 0;

    this.buildGhost.visible = true;
    this.buildGhost.scale.set(cat.footprintW, h, cat.footprintD);
    this.buildGhost.position.set(worldPt.x, floorY + 0.28 + h / 2, worldPt.z);
    this.buildGhost.rotation.y = (b.rotation * Math.PI) / 2 + localRot;
    const mat = this.buildGhost.material as THREE.MeshStandardMaterial;
    mat.color.set(check.ok ? '#22c55e' : '#ef4444');
    return check;
  }

  private updateArchGhost(
    b: Building,
    kind: ArchElementKind,
    localX: number,
    localZ: number,
    localRot: number,
  ) {
    const floor = useGameStore.getState().activeInteriorFloor;
    const snapped = snapArchElementPlacement(b, kind, localX, localZ, localRot, floor);
    const cat = ARCH_CATALOG[kind];
    const check = canPlaceArchElementAt(b, kind, snapped.localX, snapped.localZ, localRot, floor);
    const worldPt = this.localToWorld(b, snapped.localX, snapped.localZ);
    const h = 2.65;
    const floorY = floor === 1 && b.hasSecondFloor ? 2.86 : 0;

    this.buildGhost.visible = true;
    this.buildGhost.scale.set(cat.width, h, Math.max(0.28, cat.thickness));
    this.buildGhost.position.set(worldPt.x, floorY + 0.24 + h / 2, worldPt.z);
    this.buildGhost.rotation.y = (b.rotation * Math.PI) / 2 + localRot;
    const mat = this.buildGhost.material as THREE.MeshStandardMaterial;
    mat.color.set(check.ok ? '#22c55e' : '#ef4444');
    return check;
  }

  private handleSceneClick(isTouch = false) {
    const store = useGameStore.getState();

    // 1. BUILD MODE PLACEMENT (Touch uses tap-to-preview + confirm or double-tap same cell)
    if (store.mode === 'build' && store.buildToolType) {
      const hit = this.raycastGround();
      if (!hit) return;
      const def = BUILDING_CATALOG[store.buildToolType];
      const fp = getRotatedFootprint(def, store.buildRotation);
      const gx = Math.round(hit.x / CELL_SIZE - (fp.widthCells - 1) / 2);
      const gz = Math.round(hit.z / CELL_SIZE - (fp.depthCells - 1) / 2);

      if (isTouch) {
        const pending = store.pendingBuildPlacement;
        if (
          pending &&
          pending.typeId === store.buildToolType &&
          pending.gx === gx &&
          pending.gz === gz &&
          pending.ok
        ) {
          store.confirmPendingBuildPlacement();
          return;
        }
        const check = this.updateBuildGhost(store.buildToolType, gx, gz);
        store.setPendingBuildPlacement({
          typeId: store.buildToolType,
          gx,
          gz,
          ok: check.ok,
          reason: check.reason,
        });
        return;
      }

      store.placeBuilding(store.buildToolType, gx, gz, store.buildRotation);
      return;
    }

    // 2. INTERIOR MODE: MOVE EXISTING FURNITURE, PLACE NEW FURNITURE (NO OVERLAP), USE 3D OBJECT, OR WALK!
    if (store.mode === 'interior' && store.interiorBuildingId) {
      const openBuilding = store.buildings.find((item) => item.id === store.interiorBuildingId);

      // 2A. Currently holding an existing furniture item -> drop it at the clicked spot!
      if (store.movingFurnitureId && openBuilding) {
        const movingItem = openBuilding.furniture.find((f) => f.id === store.movingFurnitureId);
        if (movingItem) {
          const hit = this.raycastGround();
          if (hit) {
            const { localX, localZ } = this.worldToLocal(openBuilding, hit.x, hit.z);
            const rotRad = (store.furnitureRotation * Math.PI) / 2;

            if (isTouch) {
              const pending = store.pendingFurniturePlacement;
              if (
                pending &&
                pending.buildingId === openBuilding.id &&
                pending.movingFurnitureId === movingItem.id &&
                pending.ok &&
                Math.hypot(pending.localX - localX, pending.localZ - localZ) < 0.75
              ) {
                store.confirmPendingFurniturePlacement();
                return;
              }
              const check = this.updateFurnitureGhost(openBuilding, movingItem.type, localX, localZ, rotRad, movingItem.id);
              store.setPendingFurniturePlacement({
                buildingId: openBuilding.id,
                type: movingItem.type,
                localX: Number(localX.toFixed(2)),
                localZ: Number(localZ.toFixed(2)),
                ok: check.ok,
                reason: check.reason,
                movingFurnitureId: movingItem.id,
              });
              return;
            }

            const moved = store.moveFurniture(openBuilding.id, movingItem.id, localX, localZ, rotRad);
            if (moved) {
              store.cancelMovingFurniture();
            }
          }
          return;
        }
      }

      // 2A-bis. Building interior architectural walls, doors, windows, arches & pillars (magnetically snapped!)
      if (store.archToolKind && openBuilding) {
        const hit = this.raycastGround();
        if (hit) {
          const { localX, localZ } = this.worldToLocal(openBuilding, hit.x, hit.z);
          const rotRad = (store.furnitureRotation * Math.PI) / 2;
          const snapped = snapArchElementPlacement(
            openBuilding,
            store.archToolKind,
            localX,
            localZ,
            rotRad,
            store.activeInteriorFloor,
          );
          this.updateArchGhost(openBuilding, store.archToolKind, snapped.localX, snapped.localZ, rotRad);
          store.placeArchElement(openBuilding.id, store.archToolKind, snapped.localX, snapped.localZ, rotRad);
        }
        return;
      }

      // 2B. Buying & placing a new furniture item
      if (store.furnitureToolType && openBuilding) {
        const hit = this.raycastGround();
        if (hit) {
          const { localX, localZ } = this.worldToLocal(openBuilding, hit.x, hit.z);
          const rotRad = (store.furnitureRotation * Math.PI) / 2;

          if (isTouch) {
            const pending = store.pendingFurniturePlacement;
            if (
              pending &&
              pending.buildingId === openBuilding.id &&
              pending.type === store.furnitureToolType &&
              pending.ok &&
              Math.hypot(pending.localX - localX, pending.localZ - localZ) < 0.75
            ) {
              store.confirmPendingFurniturePlacement();
              return;
            }
            const check = this.updateFurnitureGhost(openBuilding, store.furnitureToolType, localX, localZ, rotRad);
            store.setPendingFurniturePlacement({
              buildingId: openBuilding.id,
              type: store.furnitureToolType,
              localX: Number(localX.toFixed(2)),
              localZ: Number(localZ.toFixed(2)),
              ok: check.ok,
              reason: check.reason,
            });
            return;
          }

          const placed = store.buyFurniture(openBuilding.id, store.furnitureToolType, localX, localZ, rotRad);
          if (placed) {
            store.setFurnitureTool(null);
          }
        }
        return;
      }

      // 2C. Raycast 3D furniture inside the open house: in Move Mode -> pick it up; otherwise -> command Baski to use it!
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const furnHits = this.raycaster.intersectObjects(this.buildingsGroup.children, true);
      const furnHit = furnHits.find((h) => h.object.userData?.entityType === 'furniture');
      if (furnHit) {
        const bId = furnHit.object.userData.buildingId as string;
        const fId = furnHit.object.userData.furnitureId as string;
        if (store.furnitureMoveMode && bId === store.interiorBuildingId) {
          store.startMovingFurniture(bId, fId);
          return;
        }
        if (store.selectedSimId) {
          store.useFurniture(store.selectedSimId, bId, fId);
          return;
        }
      }

      // Clicking empty floor inside the open residential house walks your Baski there around all objects!
      if (openBuilding && BUILDING_CATALOG[openBuilding.typeId].category === 'residential' && store.selectedSimId) {
        const hit = this.raycastGround();
        if (hit) {
          const { localX, localZ } = this.worldToLocal(openBuilding, hit.x, hit.z);
          const { innerW, innerD } = getHouseInteriorSize(openBuilding);
          if (Math.abs(localX) <= innerW / 2 && Math.abs(localZ) <= innerD / 2) {
            const activeSim = store.sims.find((s) => s.id === store.selectedSimId);
            if (activeSim && activeSim.isPlayable) {
              store.commandSimMove(activeSim.id, hit.x, hit.z, false, openBuilding.id);
              this.clickRipple.position.set(hit.x, 0.3, hit.z);
              this.clickRippleAge = 0;
              return;
            }
          }
        }
      }
    }

    // 3. RAYCAST SIMS, VISIBLE CUTAWAY FURNITURE (EVEN IN LIFE MODE!) AND BUILDINGS
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const simHits = this.raycaster.intersectObjects(this.simsGroup.children, true);
    if (simHits.length > 0) {
      const simId = simHits[0].object.userData?.simId as string | undefined;
      if (simId) {
        const mySim = store.sims.find((s) => s.id === store.selectedSimId) ?? null;
        if (mySim && simId === mySim.id) {
          store.selectSim(simId, false);
        } else if (mySim && store.mode === 'life') {
          // Clicking another Baski never transfers control -> send YOUR Baski to chat with them!
          store.commandSimSocialize(mySim.id, simId);
        }
        return;
      }
    }

    const buildingHits = this.raycaster.intersectObjects(this.buildingsGroup.children, true);
    if (buildingHits.length > 0) {
      // In Life Mode, if a building's interior is open (Auto on entry or Cutaway), clicking 3D furniture immediately uses it!
      if (store.mode === 'life' && store.selectedSimId) {
        const furnHit = buildingHits.find(
          (h) => h.object.userData?.entityType === 'furniture' && this.openCutawayIds.has(h.object.userData.buildingId),
        );
        if (furnHit) {
          store.useFurniture(
            store.selectedSimId,
            furnHit.object.userData.buildingId as string,
            furnHit.object.userData.furnitureId as string,
          );
          return;
        }
      }

      // Clicking inside the floor of an open cutaway house in Life Mode walks the Baski right into/around that room!
      const hitBId = buildingHits[0].object.userData?.buildingId as string | undefined;
      if (store.mode === 'life' && hitBId && this.openCutawayIds.has(hitBId) && store.selectedSimId) {
        const hitB = store.buildings.find((x) => x.id === hitBId);
        const activeSim = store.sims.find((s) => s.id === store.selectedSimId);
        if (hitB && BUILDING_CATALOG[hitB.typeId].category === 'residential' && activeSim?.isPlayable) {
          const gHit = this.raycastGround();
          if (gHit) {
            const { localX, localZ } = this.worldToLocal(hitB, gHit.x, gHit.z);
            const { innerW, innerD } = getHouseInteriorSize(hitB);
            if (Math.abs(localX) <= innerW / 2 - 0.15 && Math.abs(localZ) <= innerD / 2 - 0.15) {
              store.commandSimMove(activeSim.id, gHit.x, gHit.z, false, hitB.id);
              this.clickRipple.position.set(gHit.x, 0.3, gHit.z);
              this.clickRippleAge = 0;
              return;
            }
          }
        }
      }

      if (hitBId && hitBId !== store.interiorBuildingId) {
        store.selectBuilding(hitBId, false);
        return;
      }
    }

    // 4. CLICK ON GROUND -> IN LIFE MODE WALK SELECTED SIM THERE!
    const groundPt = this.raycastGround();
    if (groundPt) {
      if (store.mpConnectedServer) {
        mpClient.sendCursor(groundPt.x, groundPt.z);
      }
      if (store.mode === 'life' && store.selectedSimId) {
        const activeSim = store.sims.find((s) => s.id === store.selectedSimId);
        if (activeSim && activeSim.isPlayable) {
          store.commandSimMove(activeSim.id, groundPt.x, groundPt.z);
          this.clickRipple.position.set(groundPt.x, 0.14, groundPt.z);
          this.clickRippleAge = 0;
        }
      }
    }
  }

  private clampCameraTarget() {
    const wb = getUnlockedWorldBounds(useGameStore.getState().unlockedSectors);
    this.desiredTarget.x = Math.max(wb.minX - 4, Math.min(wb.maxX + 4, this.desiredTarget.x));
    this.desiredTarget.z = Math.max(wb.minZ - 4, Math.min(wb.maxZ + 4, this.desiredTarget.z));
  }

  private updateCameraTransform(lerpAlpha: number) {
    this.camTarget.lerp(this.desiredTarget, lerpAlpha);
    this.camDistance += (this.desiredDistance - this.camDistance) * lerpAlpha;
    this.camPolar += (this.desiredPolar - this.camPolar) * lerpAlpha;
    this.camAzimuth += (this.desiredAzimuth - this.camAzimuth) * lerpAlpha;

    const sinP = Math.sin(this.camPolar);
    const cx = this.camTarget.x + this.camDistance * sinP * Math.sin(this.camAzimuth);
    const cy = this.camTarget.y + this.camDistance * Math.cos(this.camPolar);
    const cz = this.camTarget.z + this.camDistance * sinP * Math.cos(this.camAzimuth);

    this.camera.position.set(cx, Math.max(2.2, cy), cz);
    this.camera.lookAt(this.camTarget);
  }

  private handleKeyboardPan(dt: number) {
    const speed = this.camDistance * 0.72 * dt;
    const forward = new THREE.Vector3(-Math.sin(this.camAzimuth), 0, -Math.cos(this.camAzimuth));
    const right = new THREE.Vector3(Math.cos(this.camAzimuth), 0, -Math.sin(this.camAzimuth));
    let moved = false;

    if (this.keys.has('w') || this.keys.has('arrowup')) {
      this.desiredTarget.addScaledVector(forward, speed);
      moved = true;
    }
    if (this.keys.has('s') || this.keys.has('arrowdown')) {
      this.desiredTarget.addScaledVector(forward, -speed);
      moved = true;
    }
    if (this.keys.has('a') || this.keys.has('arrowleft')) {
      this.desiredTarget.addScaledVector(right, -speed);
      moved = true;
    }
    if (this.keys.has('d') || this.keys.has('arrowright')) {
      this.desiredTarget.addScaledVector(right, speed);
      moved = true;
    }
    if (this.keys.has('q')) this.desiredAzimuth += 1.6 * dt;
    if (this.keys.has('e')) this.desiredAzimuth -= 1.6 * dt;

    if (moved) {
      this.clampCameraTarget();
      if (useGameStore.getState().followSelectedSim) {
        useGameStore.getState().setFollowSelectedSim(false);
      }
    }
  }

  private handleTouchBridge(dt: number) {
    // Continuous hold-button zoom & orbit
    if (touchInput.zoomDir !== 0) {
      const factor = 1 + touchInput.zoomDir * 1.15 * dt;
      const maxZoom = (useGameStore.getState().unlockedSectors?.length ?? 1) > 1 ? 142 : 96;
      this.desiredDistance = Math.max(10, Math.min(maxZoom, this.desiredDistance * factor));
    }
    if (touchInput.orbitDir !== 0) {
      this.desiredAzimuth += touchInput.orbitDir * 1.75 * dt;
    }

    // One-shot tilt preset cycle
    if (touchInput.tiltPresetRequest !== this.lastTiltPresetReq) {
      this.lastTiltPresetReq = touchInput.tiltPresetRequest;
      this.tiltPresetIdx = (this.tiltPresetIdx + 1) % TILT_PRESETS.length;
      this.desiredPolar = TILT_PRESETS[this.tiltPresetIdx];
    }

    // One-shot reset camera view
    if (touchInput.resetCameraRequest !== this.lastResetCamReq) {
      this.lastResetCamReq = touchInput.resetCameraRequest;
      this.desiredTarget.set(0, 0.5, -6);
      this.desiredDistance = this.camera.aspect < 1 ? 62 : 50;
      this.desiredPolar = 0.86;
      this.desiredAzimuth = 0.42;
      if (useGameStore.getState().followSelectedSim) {
        useGameStore.getState().setFollowSelectedSim(false);
      }
    }

    // Virtual analog joystick (camera pan OR direct Baski walking)
    const mag = Math.hypot(touchInput.joyX, touchInput.joyY);
    if (mag > 0.08) {
      const forward = new THREE.Vector3(-Math.sin(this.camAzimuth), 0, -Math.cos(this.camAzimuth));
      const right = new THREE.Vector3(Math.cos(this.camAzimuth), 0, -Math.sin(this.camAzimuth));

      if (touchInput.joyTarget === 'camera') {
        const speed = this.camDistance * 0.82 * dt;
        this.desiredTarget.addScaledVector(right, touchInput.joyX * speed);
        this.desiredTarget.addScaledVector(forward, -touchInput.joyY * speed);
        this.clampCameraTarget();
        if (useGameStore.getState().followSelectedSim) {
          useGameStore.getState().setFollowSelectedSim(false);
        }
      } else {
        this.baskiJoyThrottle -= dt;
        if (this.baskiJoyThrottle <= 0) {
          this.baskiJoyThrottle = 0.16;
          const store = useGameStore.getState();
          const activeSim = store.sims.find((s) => s.id === store.selectedSimId);
          if (activeSim && activeSim.isPlayable) {
            const insideHome =
              store.mode === 'interior' && store.interiorBuildingId
                ? store.interiorBuildingId
                : null;
            const step = insideHome ? 1.8 : 3.6;
            const moveVec = new THREE.Vector3()
              .addScaledVector(right, touchInput.joyX)
              .addScaledVector(forward, -touchInput.joyY)
              .normalize();
            const wb = getUnlockedWorldBounds(store.unlockedSectors);
            const tx = Math.max(wb.minX + 2, Math.min(wb.maxX - 2, activeSim.x + moveVec.x * step));
            const tz = Math.max(wb.minZ + 2, Math.min(wb.maxZ - 2, activeSim.z + moveVec.z * step));
            store.commandSimMove(activeSim.id, tx, tz, true, insideHome);
          }
        }
      }
    } else {
      this.baskiJoyThrottle = 0;
    }
  }

  private projectPopups() {
    if (!this.onPopupsUpdate) return;
    const popups = useGameStore.getState().popups;
    const now = Date.now();
    const w = this.renderer.domElement.clientWidth;
    const h = this.renderer.domElement.clientHeight;
    const projected: ScreenPopupItem[] = [];
    const v = new THREE.Vector3();

    for (const p of popups) {
      const age = (now - p.createdAt) / 2200;
      if (age < 0 || age > 1) continue;
      v.set(p.x, p.y + age * 2.4, p.z);
      v.project(this.camera);
      if (v.z > 1) continue;
      projected.push({
        id: p.id,
        x: (v.x * 0.5 + 0.5) * w,
        y: (-v.y * 0.5 + 0.5) * h,
        text: p.text,
        color: p.color,
        opacity: age < 0.7 ? 1 : Math.max(0, (1 - age) / 0.3),
      });
    }

    // Project multiplayer player nameplates above online player-owned Sims
    const state = useGameStore.getState();
    if (state.mpConnectedServer) {
      for (const sim of state.sims) {
        if (!sim.ownerPlayerName) continue;
        const rig = this.simRigs.get(sim.id);
        if (!rig || !rig.root.visible) continue;
        v.set(rig.root.position.x, 2.7, rig.root.position.z);
        v.project(this.camera);
        if (v.z > 1) continue;
        projected.push({
          id: `np_${sim.id}`,
          x: (v.x * 0.5 + 0.5) * w,
          y: (-v.y * 0.5 + 0.5) * h,
          text: sim.ownerPlayerName,
          color: sim.ownerColor ?? '#38bdf8',
          opacity: 0.95,
          isNameplate: true,
        });
      }
    }

    // Project live floating badge over the 3D School Bus when actively picking up or dropping off kids!
    const bus = state.schoolBus;
    if (bus && bus.active && bus.phase !== 'parked' && this.schoolBusVisual?.group.visible) {
      v.set(this.schoolBusVisual.group.position.x, 3.25, this.schoolBusVisual.group.position.z);
      v.project(this.camera);
      if (v.z <= 1) {
        const busText =
          bus.phase === 'pickup_wait'
            ? `🚌 Recogiendo en ${bus.currentStopName ?? 'casa'}`
            : bus.phase === 'dropoff_wait'
              ? `🚌 Bajando en ${bus.currentStopName ?? 'casa'}`
              : bus.phase === 'to_school'
                ? `🚌 Bus Escolar → Escuela (${bus.passengerIds.length})`
                : bus.phase === 'dropoff_drive'
                  ? `🚌 Bus Escolar → Casas (${bus.passengerIds.length})`
                  : `🚌 Bus Escolar (${bus.passengerIds.length})`;
        projected.push({
          id: 'school_bus_tag',
          x: (v.x * 0.5 + 0.5) * w,
          y: (-v.y * 0.5 + 0.5) * h,
          text: busText,
          color: '#facc15',
          opacity: 0.96,
          isNameplate: true,
        });
      }
    }

    if (projected.length > 0 || this.lastPopupCount > 0) {
      this.lastPopupCount = projected.length;
      this.onPopupsUpdate(projected);
    }
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.08, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.elapsed += dt;

    const store = useGameStore.getState();

    // Advance core simulation
    store.tickSimulation(dt);
    const freshState = useGameStore.getState();

    // Quality change check
    if (freshState.graphicsQuality !== this.lastQuality) {
      this.lastQuality = freshState.graphicsQuality;
      this.env.setQuality(this.lastQuality, this.renderer);
      const cw = this.container.clientWidth || window.innerWidth;
      const ch = this.container.clientHeight || window.innerHeight;
      this.setupPostProcessing(cw, ch, this.lastQuality);
    }

    // Sync added/upgraded/furnished buildings & Sims
    if (freshState.worldRevision !== this.lastWorldRevision) {
      this.syncWorldMeshes();
    }

    // Handle one-shot camera focus requests from UI
    if (freshState.cameraRequest && freshState.cameraRequest.id !== this.lastCameraRequestId) {
      const req = freshState.cameraRequest;
      this.lastCameraRequestId = req.id;
      this.desiredTarget.set(req.x, req.y, req.z);
      if (req.distance !== undefined) this.desiredDistance = req.distance;
      if (req.polar !== undefined) this.desiredPolar = req.polar;
      if (req.azimuth !== undefined) this.desiredAzimuth = req.azimuth;
    }

    // Follow active Sim mode
    if (freshState.followSelectedSim && freshState.selectedSimId) {
      const sim = freshState.sims.find((s) => s.id === freshState.selectedSimId);
      if (sim) {
        this.desiredTarget.set(sim.x, 1.0, sim.z);
      }
    }

    this.handleKeyboardPan(dt);
    this.handleTouchBridge(dt);
    this.updateCameraTransform(Math.min(1, dt * 8.5));

    // Update sky, camera-centered sharp shadows, reflective river, clouds, streetlamps, rain
    const season = getSeasonForDay(freshState.day, freshState.seasonOverride);
    const asteNagusia = isAsteNagusiaActive(freshState.day, freshState.timeOfDay, freshState.seasonOverride);
    const mood = this.env.update(
      freshState.timeOfDay,
      freshState.weather,
      dt,
      this.renderer,
      this.scene,
      this.textures,
      this.camTarget,
      this.camDistance,
      season,
      asteNagusia,
      freshState.mode === 'interior',
    );
    const nightFactor = mood.nightFactor;

    // Smart shadow-map update throttling (50–75% fewer full-scene shadow passes per second!)
    this.shadowFrameCounter++;
    const shadowStride = this.lastQuality === 'high' ? 2 : this.lastQuality === 'medium' ? 3 : 4;
    if (this.shadowFrameCounter === 1 || this.shadowFrameCounter % shadowStride === 0 || freshState.worldRevision !== this.lastWorldRevision) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    // Update 3D procedural ambient soundscape (rain, La Ría seagulls, city murmur) & relaxing music
    soundManager.updateAmbience({
      dt,
      weather: freshState.weather,
      mode: freshState.mode,
      isNight: nightFactor > 0.45,
      nearRiver: Math.abs(this.camTarget.z - 8) < 36,
      camDistance: this.camDistance,
      asteNagusia,
    });

    // Dynamically tune selective Bloom & golden-hour color grade
    if (this.bloomPass) {
      const high = this.lastQuality === 'high';
      const baseStrength = high ? 0.16 : 0.12;
      const nightBoost = high ? 0.3 : 0.18;
      this.bloomPass.strength = baseStrength + nightFactor * nightBoost + mood.duskFactor * 0.1;
    }
    if (this.gradePass) {
      this.gradePass.uniforms['uWarmth'].value = mood.duskFactor * 0.9;
      this.gradePass.uniforms['uVignette'].value = 0.14 + nightFactor * 0.08;
      this.gradePass.uniforms['uSaturation'].value = mood.rainFactor > 0.5 ? 1.02 : 1.07 + mood.duskFactor * 0.05;
    }

    // Position cozy warm interior light inside the actively viewed home interior
    if (freshState.mode === 'interior' && freshState.interiorBuildingId) {
      const openB = freshState.buildings.find((x) => x.id === freshState.interiorBuildingId);
      if (openB) {
        const def = BUILDING_CATALOG[openB.typeId];
        const c = getBuildingWorldCenter(openB.gx, openB.gz, def.widthCells, def.depthCells, openB.rotation);
        this.interiorWarmLight.position.set(c.x, 4.4, c.z);
        this.interiorWarmLight.intensity = 5.5 + nightFactor * 5.0;
      } else {
        this.interiorWarmLight.intensity = 0;
      }
    } else {
      this.interiorWarmLight.intensity = 0;
    }

    // Toggle build grid & sync touch pending build/furniture ghosts
    this.buildGridHelper.visible = freshState.mode === 'build';
    if (freshState.mode === 'build' && freshState.pendingBuildPlacement) {
      const p = freshState.pendingBuildPlacement;
      this.updateBuildGhost(p.typeId, p.gx, p.gz);
    } else if (freshState.mode === 'interior' && freshState.pendingFurniturePlacement) {
      const pf = freshState.pendingFurniturePlacement;
      const openB = freshState.buildings.find((x) => x.id === pf.buildingId);
      if (openB) {
        this.updateFurnitureGhost(
          openB,
          pf.type,
          pf.localX,
          pf.localZ,
          (freshState.furnitureRotation * Math.PI) / 2,
          pf.movingFurnitureId,
        );
      }
    } else if (
      !(freshState.mode === 'build' && freshState.buildToolType) &&
      !(freshState.mode === 'interior' && (freshState.furnitureToolType || freshState.archToolKind || freshState.movingFurnitureId))
    ) {
      this.buildGhost.visible = false;
    }

    // Compute open expanded house world bounds so neighboring buildings never visually clip into an expanded interior
    let openHouseBounds: { cx: number; cz: number; hw: number; hd: number } | null = null;
    if (freshState.mode === 'interior' && freshState.interiorBuildingId) {
      const openB = freshState.buildings.find((x) => x.id === freshState.interiorBuildingId);
      if (openB && (openB.expansionLevel ?? 0) > 0) {
        const def = BUILDING_CATALOG[openB.typeId];
        const c = getBuildingWorldCenter(openB.gx, openB.gz, def.widthCells, def.depthCells, openB.rotation);
        const { innerW, innerD } = getHouseInteriorSize(openB);
        const rotated = openB.rotation % 2 === 1;
        openHouseBounds = {
          cx: c.x,
          cz: c.z,
          hw: (rotated ? innerD : innerW) / 2 + 1.0,
          hd: (rotated ? innerW : innerD) / 2 + 1.0,
        };
      }
    }

    // Update buildings: switchable Building Vision (Tejados / Auto / Interiores) + automatic cutaway the instant a Baski enters ANY building!
    this.openCutawayIds.clear();
    const vision = freshState.buildingVision;
    const activeSim = freshState.sims.find((s) => s.id === freshState.selectedSimId);
    const activeSimBuildingId = activeSim?.currentBuildingId ?? null;

    for (const [id, handle] of this.buildingHandles.entries()) {
      const isSelected = freshState.selectedBuildingId === id;
      const isExplicitInterior = freshState.mode === 'interior' && freshState.interiorBuildingId === id;
      const hasInterior = Boolean(handle.interiorGroup);
      const isAutoCutaway =
        vision === 'auto' &&
        freshState.mode === 'life' &&
        hasInterior &&
        activeSimBuildingId === id;
      const isAllCutaway =
        vision === 'cutaway' &&
        hasInterior &&
        freshState.mode !== 'build';
      const isCutawayOpen = isExplicitInterior || isAutoCutaway || isAllCutaway;

      if (isCutawayOpen) {
        this.openCutawayIds.add(id);
      }

      // Temporarily hide adjacent buildings that overlap an expanded open interior
      let hideForExpandedInterior = false;
      if (openHouseBounds && !isExplicitInterior) {
        const other = freshState.buildings.find((x) => x.id === id);
        if (other && other.typeId !== 'road_tile') {
          const oDef = BUILDING_CATALOG[other.typeId];
          const oFp = getRotatedFootprint(oDef, other.rotation);
          const oc = getBuildingWorldCenter(other.gx, other.gz, oDef.widthCells, oDef.depthCells, other.rotation);
          const ohw = (oFp.widthCells * CELL_SIZE) / 2;
          const ohd = (oFp.depthCells * CELL_SIZE) / 2;
          if (
            Math.abs(oc.x - openHouseBounds.cx) < openHouseBounds.hw + ohw &&
            Math.abs(oc.z - openHouseBounds.cz) < openHouseBounds.hd + ohd
          ) {
            hideForExpandedInterior = true;
          }
        }
      }
      handle.root.visible = !hideForExpandedInterior;

      handle.selectionOutline.visible = isSelected && !isExplicitInterior;
      if (handle.exteriorShell) {
        handle.exteriorShell.visible = !isCutawayOpen;
      }
      if (handle.interiorGroup) {
        handle.interiorGroup.visible = handle.alwaysShowInterior || isCutawayOpen;
        // Gently hover/bob the specific furniture item currently picked up in Move Mode!
        if (isExplicitInterior) {
          for (const child of handle.interiorGroup.children) {
            if (child.userData?.entityType === 'furniture') {
              const isMoving = freshState.movingFurnitureId === child.userData.furnitureId;
              child.position.y = isMoving ? 0.52 + Math.sin(this.elapsed * 6.5) * 0.08 : 0.24;
            }
          }
        }
      }
      if (handle.secondFloorGroup) {
        const show2nd = isExplicitInterior && freshState.activeInteriorFloor === 1;
        handle.secondFloorGroup.visible = show2nd;
        if (show2nd) {
          for (const child of handle.secondFloorGroup.children) {
            if (child.userData?.entityType === 'furniture') {
              const isMoving = freshState.movingFurnitureId === child.userData.furnitureId;
              child.position.y = isMoving ? 0.52 + Math.sin(this.elapsed * 6.5) * 0.08 : 0.24;
            }
          }
        }
      }
      if (handle.interiorLight) {
        handle.interiorLight.intensity = isCutawayOpen ? 9.5 : handle.alwaysShowInterior ? 2.8 : 0;
      }
      // Real interior floor/ceiling lamps illuminate nearby furniture warmly at night or when open!
      for (const lp of handle.lampLights) {
        const onActiveFloor = !isExplicitInterior || lp.floor === freshState.activeInteriorFloor;
        const glowOn = isCutawayOpen && onActiveFloor;
        lp.light.intensity = glowOn ? 4.2 + nightFactor * 5.8 : 0;
        lp.bulbMat.emissiveIntensity = glowOn ? 1.15 + nightFactor * 1.35 : 0.2;
      }

      for (const part of handle.animatedParts) {
        if (part.kind === 'smoke') {
          const cycle = (this.elapsed * 0.55 + part.phase) % 3;
          const baseY = part.baseY ?? 10.2;
          part.obj.position.y = baseY + cycle * 1.25;
          const sc = 0.55 + cycle * 0.48;
          part.obj.scale.setScalar(sc);
          const smMat = (part.obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (smMat && smMat.transparent) {
            smMat.opacity = Math.max(0.04, (1 - cycle / 3) * 0.42);
          }
        } else if (part.kind === 'fountain') {
          part.obj.scale.y = 0.85 + Math.sin(this.elapsed * 7) * 0.2;
          part.obj.rotation.y = this.elapsed * 2.5;
        } else if (part.kind === 'beacon') {
          const mat = (part.obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = 0.7 + Math.sin(this.elapsed * 3.5) * 0.6;
        } else if (part.kind === 'flame') {
          part.obj.scale.set(
            0.9 + Math.sin(this.elapsed * 11 + part.phase) * 0.14,
            0.85 + Math.cos(this.elapsed * 15 + part.phase) * 0.22,
            0.9 + Math.sin(this.elapsed * 9 + part.phase) * 0.14,
          );
        } else if (part.kind === 'rotor') {
          part.obj.rotation.z = -(this.elapsed * 1.9 + part.phase);
        }
      }
    }

    // Update Baskis (ALWAYS visible outdoors, inside Shops & Factories, and inside ANY open/cutaway building!)
    // Smooth interpolation in BOTH solo (10Hz React store sync) and multiplayer (4Hz server sync)!
    const simLerp = Math.min(1, dt * (freshState.mpConnectedServer ? 10 : 14));
    for (const sim of freshState.sims) {
      const rig = this.simRigs.get(sim.id);
      if (!rig) continue;
      let visible = !sim.ridingSchoolBus;
      if (visible && sim.currentBuildingId !== null) {
        const b = freshState.buildings.find((x) => x.id === sim.currentBuildingId);
        const cat = b ? BUILDING_CATALOG[b.typeId].category : 'residential';
        const isAlwaysVisibleInterior = cat === 'shop' || cat === 'industry' || b?.typeId === 'school';
        const isOpenCutaway = this.openCutawayIds.has(sim.currentBuildingId);
        visible = isAlwaysVisibleInterior || isOpenCutaway;
      }
      animateSimRig(
        rig,
        sim,
        this.elapsed,
        freshState.selectedSimId === sim.id,
        visible,
        simLerp,
      );

      // Render personal Bike / Electric Scooter / EV Car directly underneath commuting Baskis outdoors!
      const vType = sim.ownedVehicle && sim.ownedVehicle !== 'none' ? sim.ownedVehicle : null;
      const showPersonalVeh = Boolean(visible && vType && sim.currentBuildingId === null && sim.activity === 'walking');
      let sv = this.simVehicles.get(sim.id);
      if (showPersonalVeh && vType) {
        if (!sv || sv.type !== vType) {
          if (sv) this.vehiclesGroup.remove(sv.mesh);
          const mesh = createPersonalVehicleMesh(vType);
          this.vehiclesGroup.add(mesh);
          sv = { type: vType, mesh };
          this.simVehicles.set(sim.id, sv);
        }
        sv.mesh.visible = true;
        sv.mesh.position.set(rig.root.position.x, 0.04, rig.root.position.z);
        sv.mesh.rotation.y = rig.root.rotation.y;
      } else if (sv) {
        sv.mesh.visible = false;
      }
    }

    // Update 3D Pets (dogs & cats with wagging tails and trotting legs!)
    const pets = freshState.pets ?? [];
    const activePetIds = new Set(pets.map((p) => p.id));
    for (const [id, rig] of this.petRigs.entries()) {
      if (!activePetIds.has(id)) {
        this.petsGroup.remove(rig.root);
        this.petRigs.delete(id);
      }
    }
    for (const pet of pets) {
      let rig = this.petRigs.get(pet.id);
      if (!rig) {
        rig = createPetRig(pet);
        rig.root.position.set(pet.x, 0, pet.z);
        this.petsGroup.add(rig.root);
        this.petRigs.set(pet.id, rig);
      }
      const prevX = rig.root.position.x;
      const prevZ = rig.root.position.z;
      rig.root.position.x += (pet.x - prevX) * simLerp;
      rig.root.position.z += (pet.z - prevZ) * simLerp;
      let dAng = pet.facing - rig.root.rotation.y;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      rig.root.rotation.y += dAng * simLerp;
      const moving = Math.hypot(pet.targetX - pet.x, pet.targetZ - pet.z) > 0.25;
      animatePetRig(rig, moving, this.elapsed);
    }

    // Update 3D Emergency Vehicles (Fire Truck with flashing sirens + water jet, Police Patrol Car!)
    const emergList = freshState.emergencyVehicles ?? [];
    const activeEmergIds = new Set(emergList.map((e) => e.id));
    for (const [id, item] of this.emergencyVisuals.entries()) {
      if (!activeEmergIds.has(id)) {
        this.vehiclesGroup.remove(item.visual.group);
        this.emergencyVisuals.delete(id);
      }
    }
    for (const ev of emergList) {
      let item = this.emergencyVisuals.get(ev.id);
      if (!item) {
        const visual = ev.kind === 'fire_truck' ? createFireTruckMesh() : createPoliceCarMesh();
        visual.group.position.set(ev.x, 0.08, ev.z);
        visual.group.rotation.y = ev.yaw;
        this.vehiclesGroup.add(visual.group);
        item = { kind: ev.kind, visual };
        this.emergencyVisuals.set(ev.id, item);
      }
      item.visual.group.position.x += (ev.x - item.visual.group.position.x) * simLerp;
      item.visual.group.position.z += (ev.z - item.visual.group.position.z) * simLerp;
      let dYaw = ev.yaw - item.visual.group.rotation.y;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      item.visual.group.rotation.y += dYaw * simLerp;
      const flashA = Math.sin(this.elapsed * 16) > 0;
      item.visual.sirenRed.emissiveIntensity = ev.flashing && flashA ? 3.2 : 0.2;
      item.visual.sirenBlue.emissiveIntensity = ev.flashing && !flashA ? 3.2 : 0.2;
      item.visual.headlights.emissiveIntensity = 0.6 + nightFactor * 2.4;
      if (item.visual.waterJet) {
        item.visual.waterJet.visible = ev.sprayingWater;
        if (ev.sprayingWater) {
          item.visual.waterJet.rotation.z = Math.sin(this.elapsed * 14) * 0.25;
        }
      }
    }

    // Update school bus, 3D hazard effects (lightning/meteor/fire/shock), delivery trucks & ambient cars
    this.syncSchoolBus(nightFactor, dt);
    this.syncHazardEffects();
    this.syncDeliveries(nightFactor);
    const trafficSpeedScale = freshState.simSpeed === 0 ? 0 : 0.7 + freshState.simSpeed * 0.3;
    for (const car of this.ambientCars) {
      car.t = (car.t + car.speed * dt * trafficSpeedScale) % 1;
      const pt = samplePolyline(car.loop, car.t);
      car.visual.group.position.set(pt.x, 0.08, pt.z);
      car.visual.group.rotation.y = pt.yaw;
      car.visual.headlights.emissiveIntensity = 0.2 + nightFactor * 2.5;
      car.visual.taillights.emissiveIntensity = 0.2 + nightFactor * 2.0;
    }

    // Ground walk click ripple animation
    if (this.clickRippleAge < 1.1) {
      this.clickRippleAge += dt;
      const p = Math.min(1, this.clickRippleAge / 1.1);
      this.clickRipple.scale.setScalar(0.8 + p * 2.4);
      (this.clickRipple.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    } else {
      (this.clickRipple.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    // Throttle floating screen-space popup updates to ~20 Hz to prevent React layout churn
    const nowPerf = performance.now();
    if (nowPerf - this.lastPopupEmitAt >= 50) {
      this.lastPopupEmitAt = nowPerf;
      this.projectPopups();
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (this.composerTarget) {
      this.composerTarget.dispose();
      this.composerTarget = null;
    }
    this.env.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
