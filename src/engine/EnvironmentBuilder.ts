import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import {
  CELL_SIZE,
  SECTOR_WORLD_D,
  SECTOR_WORLD_W,
  getSectorGridBounds,
  getUnlockedWorldBounds,
  isBuiltInRoadCell,
  normalizeUnlockedSectors,
  parseSectorKey,
} from '../data/catalog';
import { GraphicsQuality, SeasonType, WeatherType } from '../types/game';
import { TextureLibrary } from './textures';
import { createDetailedTree } from './BuildingMeshFactory';
import {
  patchArchitectureShader,
  patchCloudShader,
  patchHillsShader,
  patchWaterShader,
} from './proceduralNoiseShaders';

export interface EnvironmentMoodMetrics {
  dayFactor: number;
  nightFactor: number;
  duskFactor: number;
  rainFactor: number;
}

export interface EnvironmentRig {
  group: THREE.Group;
  sky: Sky;
  water: Water | THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  lampLights: THREE.PointLight[];
  lampBulbMats: THREE.MeshStandardMaterial[];
  rainLines: THREE.LineSegments;
  syncUnlockedSectors: (unlockedSectors: string[], tex: TextureLibrary) => void;
  update: (
    timeOfDay: number,
    weather: WeatherType,
    dt: number,
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    tex: TextureLibrary,
    camTarget?: THREE.Vector3,
    camDistance?: number,
    season?: SeasonType,
    asteNagusia?: boolean,
    skipWaterReflection?: boolean,
  ) => EnvironmentMoodMetrics;
  setQuality: (q: GraphicsQuality, renderer: THREE.WebGLRenderer) => void;
  dispose: () => void;
}

export function buildBilbaoEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  tex: TextureLibrary,
  quality: GraphicsQuality,
): EnvironmentRig {
  const group = new THREE.Group();
  scene.add(group);

  // =========================================================================
  // 1. PHYSICAL SKY + SUN/MOON + HEMISPHERE LIGHTING
  // =========================================================================
  const sky = new Sky();
  sky.scale.setScalar(650);
  scene.add(sky);

  const sunLight = new THREE.DirectionalLight('#fff5e4', 2.6);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  const d = 78;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight('#b6d4f5', '#4c5f42', 0.72);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight('#8aa4c2', 0.25);
  scene.add(ambientLight);

  // Atmospheric distance fog
  const fog = new THREE.FogExp2('#b9d0e6', 0.0036);
  scene.fog = fog;

  // PMREM for realistic specular HDRI IBL reflections on glass, cars, marble, water, and metal
  const pmremGen = new THREE.PMREMGenerator(renderer);
  pmremGen.compileEquirectangularShader();
  let envRT: THREE.WebGLRenderTarget | null = null;
  let lastEnvPhase = -1;

  /** Builds a rich photographic equirectangular sky/horizon/cloud HDRI canvas for crisp reflections */
  const buildPhotographicSkyHDRI = (regime: number, isRain: boolean): THREE.CanvasTexture => {
    const W = 512;
    const H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    // Sky vertical gradient by lighting regime: 0 dawn, 1 day, 2 dusk, 3 night
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    if (isRain) {
      grad.addColorStop(0.0, '#465768');
      grad.addColorStop(0.45, '#7c8ea0');
      grad.addColorStop(0.52, '#91a0ae');
      grad.addColorStop(0.62, '#3a464f');
      grad.addColorStop(1.0, '#1e2830');
    } else if (regime === 0) {
      // Crisp Bilbao dawn
      grad.addColorStop(0.0, '#2a5a96');
      grad.addColorStop(0.34, '#7aaad4');
      grad.addColorStop(0.48, '#ffd4a3');
      grad.addColorStop(0.52, '#f59e6c');
      grad.addColorStop(0.62, '#3c4c44');
      grad.addColorStop(1.0, '#1f2d27');
    } else if (regime === 1) {
      // Bright Atlantic midday sky
      grad.addColorStop(0.0, '#1c63b8');
      grad.addColorStop(0.28, '#4e9be0');
      grad.addColorStop(0.47, '#bfe2fa');
      grad.addColorStop(0.51, '#e8f4fc');
      grad.addColorStop(0.62, '#456142');
      grad.addColorStop(1.0, '#273a28');
    } else if (regime === 2) {
      // Golden-hour crimson/amber sunset
      grad.addColorStop(0.0, '#1c2f59');
      grad.addColorStop(0.3, '#6c5a8a');
      grad.addColorStop(0.45, '#e87e58');
      grad.addColorStop(0.51, '#ffbe6b');
      grad.addColorStop(0.62, '#342c33');
      grad.addColorStop(1.0, '#181822');
    } else {
      // Clear starry night + warm city skyline glow on horizon
      grad.addColorStop(0.0, '#050b18');
      grad.addColorStop(0.38, '#0f1f3d');
      grad.addColorStop(0.49, '#2b3957');
      grad.addColorStop(0.53, '#4f3b2a');
      grad.addColorStop(0.64, '#111824');
      grad.addColorStop(1.0, '#090d14');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Photographic sunlit cloud bands in upper sky dome
    const cloudCount = isRain ? 28 : regime === 3 ? 8 : 22;
    for (let i = 0; i < cloudCount; i++) {
      const cx = ((i * 79 + 23) % W);
      const cy = H * (0.14 + ((i * 37) % 28) / 100);
      const rx = 28 + (i % 5) * 16;
      const ry = 7 + (i % 4) * 4;
      const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      const cCol = isRain
        ? 'rgba(180,192,204,0.34)'
        : regime === 2
          ? 'rgba(255,196,138,0.44)'
          : regime === 3
            ? 'rgba(42,60,92,0.22)'
            : 'rgba(255,255,255,0.42)';
      cg.addColorStop(0, cCol);
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Luminous sun/moon specular disk for crisp reflections on glass & cars
    if (!isRain) {
      const sunX = regime === 0 ? W * 0.25 : regime === 1 ? W * 0.42 : regime === 2 ? W * 0.74 : W * 0.65;
      const sunY = regime === 1 ? H * 0.2 : regime === 3 ? H * 0.24 : H * 0.44;
      const sunR = regime === 3 ? 26 : 58;
      const sg = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, sunR);
      if (regime === 3) {
        sg.addColorStop(0, 'rgba(226,240,255,0.85)');
        sg.addColorStop(0.35, 'rgba(147,197,253,0.28)');
        sg.addColorStop(1, 'rgba(147,197,253,0)');
      } else {
        sg.addColorStop(0, 'rgba(255,255,245,1.0)');
        sg.addColorStop(0.22, regime === 2 ? 'rgba(255,180,95,0.8)' : 'rgba(255,244,214,0.68)');
        sg.addColorStop(1, 'rgba(255,220,160,0)');
      }
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle city warm light dots along horizon at dusk/night for rich car/window reflections
    if (regime >= 2) {
      for (let i = 0; i < 42; i++) {
        const lx = (i / 42) * W + (i % 3) * 4;
        const ly = H * 0.515 + (i % 2) * 3;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,212,130,0.65)' : 'rgba(251,146,60,0.5)';
        ctx.fillRect(lx, ly, 3, 2);
      }
    }

    const hdriTex = new THREE.CanvasTexture(canvas);
    hdriTex.mapping = THREE.EquirectangularReflectionMapping;
    hdriTex.colorSpace = THREE.SRGBColorSpace;
    return hdriTex;
  };

  // =========================================================================
  // 2. TERRAIN & SCULPTED BASQUE VALLEY HILLS ("MONTES DE BILBAO")
  // =========================================================================
  // Urban buildable flat valley floor (north & south banks)
  const northGround = new THREE.Mesh(new THREE.PlaneGeometry(160, 82), tex.mats.grass);
  northGround.rotation.x = -Math.PI / 2;
  northGround.position.set(0, 0, -40);
  northGround.receiveShadow = true;
  northGround.userData = { entityType: 'ground' };
  group.add(northGround);

  const southGround = new THREE.Mesh(new THREE.PlaneGeometry(160, 76), tex.mats.grass);
  southGround.rotation.x = -Math.PI / 2;
  southGround.position.set(0, 0, 53);
  southGround.receiveShadow = true;
  southGround.userData = { entityType: 'ground' };
  group.add(southGround);

  // Riverbed beneath water so translucent areas look realistically deep teal-slate
  const riverBed = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 26),
    new THREE.MeshStandardMaterial({ color: '#0f2532', roughness: 0.95 }),
  );
  riverBed.rotation.x = -Math.PI / 2;
  riverBed.position.set(0, -2.4, 8);
  group.add(riverBed);

  // Surrounding Basque green rolling hills (Monte Artxanda & Pagasarri backdrop — dynamically sculpts around unlocked sectors!)
  const hillsGeo = new THREE.PlaneGeometry(760, 760, 96, 96);
  hillsGeo.rotateX(-Math.PI / 2);
  const posAttr = hillsGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const lowColor = new THREE.Color('#3f6c38');
  const midColor = new THREE.Color('#2d5630');
  const ridgeColor = new THREE.Color('#5a6856');
  const tmpColor = new THREE.Color();

  const sculptHillsAroundBounds = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const padX = 10;
    const padZ = 10;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const distX = x < minX - padX ? (minX - padX) - x : x > maxX + padX ? x - (maxX + padX) : 0;
      const distZ = z < minZ - padZ ? (minZ - padZ) - z : z > maxZ + padZ ? z - (maxZ + padZ) : 0;
      const dist = Math.hypot(distX, distZ);
      const riverNotch = Math.abs(z - 8) < 16 ? Math.min(1, Math.abs(z - 8) / 16) : 1;

      let y = -0.95;
      if (z > 0.5 && z < 15.5) {
        y = -2.8;
      } else if (dist > 0) {
        const wave1 = Math.sin(x * 0.025 + 0.7) * Math.cos(z * 0.022) * 14;
        const wave2 = Math.sin(x * 0.06 - z * 0.05) * 5.5;
        const rise = Math.pow(Math.min(dist / 95, 1.45), 1.45) * 44;
        y = Math.max(-0.95, (rise + Math.abs(wave1) + wave2) * (0.35 + 0.65 * riverNotch));
      }
      posAttr.setY(i, y);

      const t = Math.min(1, Math.max(0, y / 42));
      if (t < 0.6) {
        tmpColor.lerpColors(lowColor, midColor, t / 0.6);
      } else {
        tmpColor.lerpColors(midColor, ridgeColor, (t - 0.6) / 0.4);
      }
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
    posAttr.needsUpdate = true;
    hillsGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    hillsGeo.computeVertexNormals();
  };

  sculptHillsAroundBounds(-54, 54, -50, 50);

  const hillsMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
  });
  patchHillsShader(hillsMat, tex.noiseUniforms);
  const hillsMesh = new THREE.Mesh(hillsGeo, hillsMat);
  hillsMesh.receiveShadow = true;
  group.add(hillsMesh);

  // =========================================================================
  // 3. LA RÍA DEL NERVIÓN (REALISTIC ANIMATED REFLECTIVE WATER + QUAYS)
  // =========================================================================
  const waterGeo = new THREE.PlaneGeometry(500, 14.2);
  let water: Water | THREE.Mesh;
  let waterReflectFrame = 0;
  let waterReflectPaused = false;
  if (quality === 'low') {
    water = new THREE.Mesh(
      waterGeo,
      new THREE.MeshStandardMaterial({
        color: '#1b506c',
        normalMap: tex.mats.waterNormals,
        roughness: 0.14,
        metalness: 0.55,
      }),
    );
  } else {
    const rtSize = quality === 'high' ? 384 : 256;
    const reflectiveWater = new Water(waterGeo, {
      textureWidth: rtSize,
      textureHeight: rtSize,
      waterNormals: tex.mats.waterNormals,
      sunDirection: new THREE.Vector3(0.5, 0.7, 0.4).normalize(),
      sunColor: 0xfff5e0,
      waterColor: 0x123e54,
      distortionScale: 1.9,
      fog: true,
    });
    // Throttle planar mirror re-rendering of the full city (cuts GPU render passes by ~67–100%!)
    const origBeforeRender = reflectiveWater.onBeforeRender;
    reflectiveWater.onBeforeRender = function (ren, sc, cam, geo, mat, grp) {
      // Never capture planar mirror during GTAOPass normal/depth passes (prevents purple normal-map bleed!)
      if (waterReflectPaused || sc.overrideMaterial) return;
      waterReflectFrame++;
      const stride = currentQuality === 'high' ? 3 : 5;
      if (waterReflectFrame === 1 || waterReflectFrame % stride === 0) {
        origBeforeRender.call(this, ren, sc, cam, geo, mat, grp);
      }
    };
    if (reflectiveWater.material instanceof THREE.ShaderMaterial) {
      patchWaterShader(reflectiveWater.material, tex.noiseUniforms);
    }
    water = reflectiveWater;
  }
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.34, 8);
  group.add(water);

  // Carved stone river embankments ("Muelles") + North Promenade + South Pier
  const quayCobbleMat = tex.mats.cobble.clone();
  patchArchitectureShader(quayCobbleMat, tex.noiseUniforms, {
    key: 'quay_cobble',
    weatherStrength: 0.16,
    groundDamp: 0.0,
    puddleStrength: 0.88,
    scale: 0.26,
  });
  if (quayCobbleMat.map) {
    quayCobbleMat.map = quayCobbleMat.map.clone();
    quayCobbleMat.map.repeat.set(34, 1);
    quayCobbleMat.map.needsUpdate = true;
  }
  if (quayCobbleMat.normalMap) {
    quayCobbleMat.normalMap = quayCobbleMat.normalMap.clone();
    quayCobbleMat.normalMap.repeat.set(34, 1);
    quayCobbleMat.normalMap.needsUpdate = true;
  }

  const northQuay = new THREE.Mesh(new THREE.BoxGeometry(150, 2.2, 4.4), tex.mats.concrete);
  northQuay.position.set(0, -0.96, 0);
  northQuay.receiveShadow = true;
  const northWalk = new THREE.Mesh(new THREE.BoxGeometry(148, 0.14, 4.1), quayCobbleMat);
  northWalk.position.set(0, 0.09, 0);
  northWalk.receiveShadow = true;
  northWalk.userData = { entityType: 'ground' };

  const southQuay = new THREE.Mesh(new THREE.BoxGeometry(150, 2.2, 4.4), tex.mats.concrete);
  southQuay.position.set(0, -0.96, 16);
  southQuay.receiveShadow = true;
  const southWalk = new THREE.Mesh(new THREE.BoxGeometry(148, 0.14, 4.1), tex.mats.darkConcrete);
  southWalk.position.set(0, 0.09, 16);
  southWalk.receiveShadow = true;
  southWalk.userData = { entityType: 'ground' };

  group.add(northQuay, northWalk, southQuay, southWalk);

  // Riverside wrought-iron promenade railings (skip bridge entrances x=0 and x=28)
  const railMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.75 });
  for (let x = -54; x <= 54; x += 6) {
    if (Math.abs(x) < 4 || Math.abs(x - 28) < 4) continue;
    const railN = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.07, 0.07), railMat);
    railN.position.set(x, 0.96, 1.95);
    const postN = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.08), railMat);
    postN.position.set(x - 2.8, 0.52, 1.95);
    group.add(railN, postN);

    const railS = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.07, 0.07), railMat);
    railS.position.set(x, 0.96, 14.05);
    const postS = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.08), railMat);
    postS.position.set(x - 2.8, 0.52, 14.05);
    group.add(railS, postS);
  }

  // =========================================================================
  // 4. TWO ICONIC BILBAO BRIDGES OVER LA RÍA
  // =========================================================================
  // A) PUENTE ZUBI-ARTXANDA (x = 0) — White Curved Steel Arch Bridge with cables!
  const buildMainBridge = (bx: number, iconicWhiteArch: boolean) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, 8);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.42, 16.4), tex.mats.asphalt);
    deck.position.y = 0.25;
    deck.castShadow = true;
    deck.receiveShadow = true;
    deck.userData = { entityType: 'ground' };
    bg.add(deck);

    // Sidewalks on bridge
    [-2.4, 2.4].forEach((sx) => {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.48, 16.4), tex.mats.cobble);
      sw.position.set(sx, 0.3, 0);
      sw.receiveShadow = true;
      bg.add(sw);
    });

    if (iconicWhiteArch) {
      // Sweeping parabolic steel arch + suspension hangers
      const archCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0.4, -8.2),
        new THREE.Vector3(0, 10.5, 0),
        new THREE.Vector3(0, 0.4, 8.2),
      );
      const archGeo = new THREE.TubeGeometry(archCurve, 32, 0.34, 10, false);
      [-2.85, 2.85].forEach((ax) => {
        const arch = new THREE.Mesh(archGeo, tex.mats.whiteSteel);
        arch.position.x = ax;
        arch.castShadow = true;
        bg.add(arch);

        // Suspension cables
        for (let i = 1; i <= 7; i++) {
          const t = i / 8;
          const pt = archCurve.getPoint(t);
          const cableH = pt.y - 0.4;
          const cable = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.035, cableH, 6),
            tex.mats.whiteSteel,
          );
          cable.position.set(ax, 0.4 + cableH / 2, pt.z);
          bg.add(cable);
        }
      });

      // Top cross-bracing struts
      [-2.5, 0, 2.5].forEach((z) => {
        const pt = archCurve.getPoint((z + 8.2) / 16.4);
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.7, 8), tex.mats.whiteSteel);
        strut.rotation.z = Math.PI / 2;
        strut.position.set(0, pt.y, z);
        bg.add(strut);
      });
    } else {
      // Industrial East Bridge: concrete piers + red-oxide steel truss sides
      const trussMat = new THREE.MeshStandardMaterial({
        color: '#8f3a2b',
        roughness: 0.5,
        metalness: 0.65,
      });
      [-2.7, 2.7].forEach((ax) => {
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 15.8), trussMat);
        topRail.position.set(ax, 2.8, 0);
        bg.add(topRail);
        for (let z = -7; z <= 7; z += 2.8) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.22), trussMat);
          post.position.set(ax, 1.6, z);
          post.castShadow = true;
          bg.add(post);
        }
      });
      // Stone bridge piers dipping into river
      [-4.2, 4.2].forEach((pz) => {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.2, 1.4), tex.mats.darkConcrete);
        pier.position.set(0, -1.3, pz);
        bg.add(pier);
      });
    }

    group.add(bg);
  };

  buildMainBridge(0, true);
  buildMainBridge(28, false);

  // =========================================================================
  // 5. PRE-BUILT URBAN ROAD NETWORK + CROSSWALKS
  // =========================================================================
  const roadGroup = new THREE.Group();
  const dashMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 });

  for (let gx = -12; gx <= 12; gx++) {
    for (let gz = -11; gz <= 10; gz++) {
      if (!isBuiltInRoadCell(gx, gz)) continue;
      // Skip bridge water tiles (already covered by bridge decks)
      if (gz >= 1 && gz <= 3) continue;

      const wx = gx * CELL_SIZE;
      const wz = gz * CELL_SIZE;

      const tile = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, 0.08, CELL_SIZE), tex.mats.asphalt);
      tile.position.set(wx, 0.04, wz);
      tile.receiveShadow = true;
      tile.userData = { entityType: 'ground' };
      roadGroup.add(tile);

      // Center lane dashes
      const isHoriz = gz === -1 || gz === -7 || gz === 5 || gz === 10;
      const isVert = gx === -6 || gx === 0 || gx === 7;
      if (isHoriz && !isVert) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.14), dashMat);
        dash.position.set(wx, 0.045, wz);
        roadGroup.add(dash);
      } else if (isVert && !isHoriz) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 1.7), dashMat);
        dash.position.set(wx, 0.045, wz);
        roadGroup.add(dash);
      } else if (isHoriz && isVert) {
        // Subtle zebra crosswalk strips around intersections
        for (let s = -1.2; s <= 1.2; s += 0.6) {
          const zStrip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.7), dashMat);
          zStrip.position.set(wx + s, 0.046, wz + 1.5);
          roadGroup.add(zStrip);
        }
      }
    }
  }
  group.add(roadGroup);

  // =========================================================================
  // 6. CLASSICAL BILBAO STREETLAMPS & PROMENADE TREES / SCENERY
  // =========================================================================
  const lampLights: THREE.PointLight[] = [];
  const lampBulbMats: THREE.MeshStandardMaterial[] = [];

  const lampCoords: Array<[number, number, boolean]> = [
    [-22, 1.2, true],
    [-10, 1.2, true],
    [10, 1.2, true],
    [22, 1.2, true],
    [-22, -26, false],
    [-2, -26, true],
    [18, -26, false],
    [-16, 18.2, false],
    [4, 18.2, true],
    [24, 18.2, false],
  ];

  const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.8 });
  for (const [lx, lz, hasRealLight] of lampCoords) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 4.4, 8), poleMat);
    pole.position.set(lx, 2.2, lz);
    pole.castShadow = true;
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fbbf24',
      emissiveIntensity: 0.1,
      roughness: 0.2,
    });
    lampBulbMats.push(bulbMat);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bulbMat);
    lantern.position.set(lx, 4.5, lz);
    group.add(pole, lantern);

    if (hasRealLight) {
      const pl = new THREE.PointLight('#ffca78', 0, 22, 1.6);
      pl.position.set(lx, 4.3, lz);
      group.add(pl);
      lampLights.push(pl);
    }
  }

  // Promenade trees & valley perimeter greenery
  const treeSpots: Array<[number, number, number]> = [
    [-46, 0.3, 1.05],
    [-34, 0.3, 0.95],
    [-16, 0.3, 1.0],
    [-6, 0.3, 0.9],
    [16, 0.3, 1.05],
    [36, 0.3, 0.95],
    [46, 0.3, 1.1],
    [-48, -36, 1.3],
    [-38, -46, 1.4],
    [-12, -48, 1.35],
    [16, -48, 1.25],
    [42, -42, 1.4],
    [52, -20, 1.3],
    [-52, -16, 1.25],
    [-48, 36, 1.3],
    [-28, 48, 1.35],
    [14, 48, 1.3],
    [46, 38, 1.45],
  ];
  const treeActors: Array<{ mesh: THREE.Group; phase: number }> = [];
  treeSpots.forEach(([tx, tz, sc], idx) => {
    const t = createDetailedTree(sc, idx);
    t.position.set(tx, 0, tz);
    group.add(t);
    treeActors.push({ mesh: t, phase: idx * 0.9 });
  });

  // =========================================================================
  // 6A. BILBAO PROMENADE STREET FURNITURE (BENCHES, FLOWER PLANTERS & CURBS)
  // =========================================================================
  const streetFurnitureGroup = new THREE.Group();
  const benchWoodMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.72 });
  const benchIronMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.72 });
  const potMat = new THREE.MeshStandardMaterial({ color: '#b4532a', roughness: 0.82 });
  const bushMat = new THREE.MeshStandardMaterial({ color: '#2d6a3e', roughness: 0.88 });
  const flowerColors = ['#e11d48', '#f59e0b', '#ec4899', '#f43f5e'];

  // Raised carved granite curb strips flanking the main riverfront promenade
  const curbN = new THREE.Mesh(new THREE.BoxGeometry(118, 0.14, 0.24), tex.mats.concrete);
  curbN.position.set(0, 0.09, -1.96);
  curbN.receiveShadow = true;
  const curbS = new THREE.Mesh(new THREE.BoxGeometry(118, 0.14, 0.24), tex.mats.concrete);
  curbS.position.set(0, 0.09, 17.96);
  curbS.receiveShadow = true;
  streetFurnitureGroup.add(curbN, curbS);

  const addBench = (bx: number, bz: number, rotY: number) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0.16, bz);
    bg.rotation.y = rotY;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 0.48), benchWoodMat);
    seat.position.set(0, 0.44, 0);
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.4, 0.07), benchWoodMat);
    back.position.set(0, 0.72, -0.2);
    back.rotation.x = -0.15;
    back.castShadow = true;
    [-0.68, 0.68].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.46), benchIronMat);
      leg.position.set(lx, 0.23, 0);
      bg.add(leg);
    });
    bg.add(seat, back);
    streetFurnitureGroup.add(bg);
  };

  // North promenade benches facing La Ría (skip bridges x=0 and x=28)
  [-38, -28, -14, 8, 18, 38].forEach((bx) => addBench(bx, 1.25, 0));
  // South industrial embankment benches
  [-30, -10, 14].forEach((bx) => addBench(bx, 14.75, Math.PI));

  // Decorative terracotta flower planters with colorful Basque blooms
  const planterCoords: Array<[number, number]> = [
    [-4.3, 1.35],
    [4.3, 1.35],
    [23.7, 1.35],
    [32.3, 1.35],
    [-20, 1.35],
    [13, 1.35],
    [-4.3, 14.65],
    [4.3, 14.65],
    [23.7, 14.65],
    [32.3, 14.65],
  ];
  planterCoords.forEach(([px, pz], idx) => {
    const pg = new THREE.Group();
    pg.position.set(px, 0.16, pz);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.48, 8), potMat);
    pot.position.y = 0.24;
    pot.castShadow = true;
    const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), bushMat);
    shrub.position.y = 0.62;
    shrub.scale.set(1.05, 0.78, 1.05);
    const bloomMat = new THREE.MeshStandardMaterial({
      color: flowerColors[idx % flowerColors.length],
      roughness: 0.7,
    });
    for (let f = 0; f < 4; f++) {
      const ang = (f / 4) * Math.PI * 2 + idx;
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), bloomMat);
      fl.position.set(Math.cos(ang) * 0.24, 0.72 + (f % 2) * 0.08, Math.sin(ang) * 0.24);
      pg.add(fl);
    }
    pg.add(pot, shrub);
    streetFurnitureGroup.add(pg);
  });
  group.add(streetFurnitureGroup);

  // Distant hillside organic forest using GPU InstancedMesh (220 multi-lobe swaying trees in just 2 draw calls!)
  const forestCount = 220;
  const lobesPerTree = 3;
  const trunkGeo = new THREE.CylinderGeometry(0.26, 0.44, 3.2, 6);
  const forestTrunkMat = new THREE.MeshStandardMaterial({ color: '#5c3f28', roughness: 0.92 });
  const forestTrunkInst = new THREE.InstancedMesh(trunkGeo, forestTrunkMat, forestCount);

  // Sculpted organic dodecahedron foliage crown (smooth shading, non-uniform scale per cluster)
  const crownGeo = new THREE.DodecahedronGeometry(2.15, 1);
  const forestCrownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0.0 });
  const forestCrownInst = new THREE.InstancedMesh(crownGeo, forestCrownMat, forestCount * lobesPerTree);

  const dummy = new THREE.Object3D();
  const instColor = new THREE.Color();
  const treeBaseRecords: Array<{ x: number; y: number; z: number; sc: number; rotY: number; tone: number }> = [];

  const applyForestSeasonColors = (season: SeasonType) => {
    const palettes: Record<SeasonType, string[]> = {
      spring: ['#2f7d3a', '#3d9444', '#4ca64e', '#286933', '#5cb558'],
      summer: ['#225c2e', '#2d6e36', '#357a3c', '#1e4f28', '#3c8040'],
      autumn: ['#b45309', '#c2410c', '#ca8a04', '#9a3412', '#657830'],
      winter: ['#5a7a6d', '#739188', '#8aa6a2', '#b8ccd6', '#4c665c'],
    };
    const pal = palettes[season];
    let idx = 0;
    for (let i = 0; i < treeBaseRecords.length; i++) {
      const rec = treeBaseRecords[i];
      for (let l = 0; l < lobesPerTree; l++) {
        instColor.set(pal[(rec.tone + l) % pal.length]);
        forestCrownInst.setColorAt(idx++, instColor);
      }
    }
    if (forestCrownInst.instanceColor) {
      forestCrownInst.instanceColor.needsUpdate = true;
    }
  };

  const populateHillsideForest = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const padX = 10;
    const padZ = 10;
    const baseRad = Math.max(Math.abs(minX), Math.abs(maxX), Math.abs(minZ), Math.abs(maxZ)) + 22;
    treeBaseRecords.length = 0;
    let placed = 0;
    let crownIdx = 0;
    for (let i = 0; i < 750 && placed < forestCount; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const radius = baseRad + ((i * 37) % 115);
      const fx = Math.cos(angle) * radius;
      const fz = Math.sin(angle) * radius;
      if (Math.abs(fz - 8) < 16) continue;
      if (fx > minX - 14 && fx < maxX + 14 && fz > minZ - 14 && fz < maxZ + 14) continue;

      const distX = fx < minX - padX ? (minX - padX) - fx : fx > maxX + padX ? fx - (maxX + padX) : 0;
      const distZ = fz < minZ - padZ ? (minZ - padZ) - fz : fz > maxZ + padZ ? fz - (maxZ + padZ) : 0;
      const dist = Math.hypot(distX, distZ);
      const wave1 = Math.sin(fx * 0.025 + 0.7) * Math.cos(fz * 0.022) * 14;
      const wave2 = Math.sin(fx * 0.06 - fz * 0.05) * 5.5;
      const rise = Math.pow(Math.min(dist / 95, 1.45), 1.45) * 44;
      const fy = Math.max(0, rise + Math.abs(wave1) + wave2);

      const sc = 0.78 + ((i * 19) % 10) * 0.095;
      const rotY = i * 1.1;
      treeBaseRecords.push({ x: fx, y: fy, z: fz, sc, rotY, tone: i % 5 });

      dummy.position.set(fx, fy + 1.4 * sc, fz);
      dummy.scale.set(sc, sc, sc);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();
      forestTrunkInst.setMatrixAt(placed, dummy.matrix);

      // 3 organic clustered foliage puffs forming a natural deciduous crown
      const offsets: Array<[number, number, number, number]> = [
        [0, 3.8, 0, 1.08],
        [0.95, 3.1, 0.55, 0.82],
        [-0.85, 3.25, -0.55, 0.86],
      ];
      for (const [ox, oy, oz, rSc] of offsets) {
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);
        dummy.position.set(fx + (ox * cosR - oz * sinR) * sc, fy + oy * sc, fz + (ox * sinR + oz * cosR) * sc);
        dummy.scale.set(sc * rSc * 1.08, sc * rSc * 0.88, sc * rSc);
        dummy.rotation.set(0.1 * (i % 3), rotY + rSc, 0);
        dummy.updateMatrix();
        forestCrownInst.setMatrixAt(crownIdx++, dummy.matrix);
      }
      placed++;
    }
    forestTrunkInst.count = placed;
    forestCrownInst.count = crownIdx;
    forestTrunkInst.instanceMatrix.needsUpdate = true;
    forestCrownInst.instanceMatrix.needsUpdate = true;
    applyForestSeasonColors(lastAppliedSeason);
  };
  let lastAppliedSeason: SeasonType = 'spring';
  populateHillsideForest(-54, 54, -50, 50);
  group.add(forestTrunkInst, forestCrownInst);

  // =========================================================================
  // 6B. DYNAMIC EXPANDABLE MAP SECTORS (GROUND, QUAYS, BRIDGES & AVENUES)
  // =========================================================================
  const sectorExtensionGroup = new THREE.Group();
  group.add(sectorExtensionGroup);

  const syncUnlockedSectors = (rawSectors: string[], textures: TextureLibrary) => {
    const unlocked = normalizeUnlockedSectors(rawSectors);
    while (sectorExtensionGroup.children.length > 0) {
      sectorExtensionGroup.remove(sectorExtensionGroup.children[0]);
    }

    const wb = getUnlockedWorldBounds(unlocked);
    sculptHillsAroundBounds(wb.minX, wb.maxX, wb.minZ, wb.maxZ);
    populateHillsideForest(wb.minX, wb.maxX, wb.minZ, wb.maxZ);

    // Adjust directional shadow frustum cleanly for expanded cities
    const span = Math.min(165, Math.max(78, Math.max(wb.maxX - wb.minX, wb.maxZ - wb.minZ) * 0.58));
    sunLight.shadow.camera.left = -span;
    sunLight.shadow.camera.right = span;
    sunLight.shadow.camera.top = span;
    sunLight.shadow.camera.bottom = -span;
    sunLight.shadow.camera.updateProjectionMatrix();

    const borderMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.35,
    });

    for (const key of unlocked) {
      const { sx, sz } = parseSectorKey(key);
      const b = getSectorGridBounds(sx, sz);
      const centerX = ((b.minGx + b.maxGx) / 2) * CELL_SIZE;
      const centerZ = ((b.minGz + b.maxGz) / 2) * CELL_SIZE;

      if (key !== '0,0') {
        if (sz === 0) {
          // River-row sector (-1,0) or (1,0): split north & south banks + quays + extra bridge over La Ría!
          const nGround = new THREE.Mesh(new THREE.PlaneGeometry(SECTOR_WORLD_W + 4, 52), textures.mats.grass);
          nGround.rotation.x = -Math.PI / 2;
          nGround.position.set(centerX, 0.005, -26);
          nGround.receiveShadow = true;
          nGround.userData = { entityType: 'ground' };
          sectorExtensionGroup.add(nGround);

          const sGround = new THREE.Mesh(new THREE.PlaneGeometry(SECTOR_WORLD_W + 4, 42), textures.mats.grass);
          sGround.rotation.x = -Math.PI / 2;
          sGround.position.set(centerX, 0.005, 36);
          sGround.receiveShadow = true;
          sGround.userData = { entityType: 'ground' };
          sectorExtensionGroup.add(sGround);

          const nQuay = new THREE.Mesh(new THREE.BoxGeometry(SECTOR_WORLD_W, 2.2, 4.4), textures.mats.concrete);
          nQuay.position.set(centerX, -0.96, 0);
          const nWalk = new THREE.Mesh(new THREE.BoxGeometry(SECTOR_WORLD_W, 0.14, 4.1), quayCobbleMat);
          nWalk.position.set(centerX, 0.09, 0);
          nWalk.userData = { entityType: 'ground' };

          const sQuay = new THREE.Mesh(new THREE.BoxGeometry(SECTOR_WORLD_W, 2.2, 4.4), textures.mats.concrete);
          sQuay.position.set(centerX, -0.96, 16);
          const sWalk = new THREE.Mesh(new THREE.BoxGeometry(SECTOR_WORLD_W, 0.14, 4.1), textures.mats.darkConcrete);
          sWalk.position.set(centerX, 0.09, 16);
          sWalk.userData = { entityType: 'ground' };
          sectorExtensionGroup.add(nQuay, nWalk, sQuay, sWalk);

          // Add extra steel-arch bridge in this river sector at centerX!
          const bridgeGroup = new THREE.Group();
          bridgeGroup.position.set(centerX, 0, 8);
          const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.42, 16.4), textures.mats.asphalt);
          deck.position.y = 0.25;
          deck.receiveShadow = true;
          deck.userData = { entityType: 'ground' };
          bridgeGroup.add(deck);
          [-2.4, 2.4].forEach((offsetX) => {
            const sw = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.48, 16.4), textures.mats.cobble);
            sw.position.set(offsetX, 0.3, 0);
            bridgeGroup.add(sw);
          });
          const archCurve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(0, 0.4, -8.2),
            new THREE.Vector3(0, 8.8, 0),
            new THREE.Vector3(0, 0.4, 8.2),
          );
          const archGeo = new THREE.TubeGeometry(archCurve, 24, 0.28, 8, false);
          [-2.8, 2.8].forEach((ax) => {
            const arch = new THREE.Mesh(archGeo, textures.mats.whiteSteel);
            arch.position.x = ax;
            bridgeGroup.add(arch);
          });
          sectorExtensionGroup.add(bridgeGroup);
        } else {
          // North or South full buildable valley plateau
          const slab = new THREE.Mesh(
            new THREE.PlaneGeometry(SECTOR_WORLD_W + 4, SECTOR_WORLD_D + 4),
            textures.mats.grass,
          );
          slab.rotation.x = -Math.PI / 2;
          slab.position.set(centerX, 0.004, centerZ);
          slab.receiveShadow = true;
          slab.userData = { entityType: 'ground' };
          sectorExtensionGroup.add(slab);
        }

        // Pre-built avenues inside the newly unlocked sector
        for (let gx = b.minGx; gx <= b.maxGx; gx++) {
          for (let gz = b.minGz; gz <= b.maxGz; gz++) {
            if (!isBuiltInRoadCell(gx, gz, unlocked)) continue;
            if (gz >= 1 && gz <= 3) continue;
            const tile = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, 0.08, CELL_SIZE), textures.mats.asphalt);
            tile.position.set(gx * CELL_SIZE, 0.04, gz * CELL_SIZE);
            tile.receiveShadow = true;
            tile.userData = { entityType: 'ground' };
            sectorExtensionGroup.add(tile);
          }
        }
      } else {
        // Add boundary road connector tiles on (0,0) edges when adjacent sectors are unlocked
        for (let gx = b.minGx; gx <= b.maxGx; gx++) {
          for (let gz = b.minGz; gz <= b.maxGz; gz++) {
            const isEdge = gx === b.minGx || gx === b.maxGx || gz === b.minGz || gz >= b.maxGz - 1;
            if (!isEdge) continue;
            if (!isBuiltInRoadCell(gx, gz, unlocked)) continue;
            if (gz >= 1 && gz <= 3) continue;
            const tile = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, 0.08, CELL_SIZE), textures.mats.asphalt);
            tile.position.set(gx * CELL_SIZE, 0.04, gz * CELL_SIZE);
            tile.receiveShadow = true;
            tile.userData = { entityType: 'ground' };
            sectorExtensionGroup.add(tile);
          }
        }
      }

      // Subtle territorial boundary marker strips on extra sectors
      if (key !== '0,0') {
        const w = SECTOR_WORLD_W;
        const d = SECTOR_WORLD_D;
        const northStrip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, 0.25), borderMat);
        northStrip.position.set(centerX, 0.08, centerZ - d / 2);
        const southStrip = northStrip.clone();
        southStrip.position.z = centerZ + d / 2;
        const westStrip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.07, d), borderMat);
        westStrip.position.set(centerX - w / 2, 0.08, centerZ);
        const eastStrip = westStrip.clone();
        eastStrip.position.x = centerX + w / 2;
        sectorExtensionGroup.add(northStrip, southStrip, westStrip, eastStrip);
      }
    }
  };

  // =========================================================================
  // 7. BILBAO RAIN WEATHER PARTICLE SYSTEM
  // =========================================================================
  const rainDropCount = 1400;
  const rainPositions = new Float32Array(rainDropCount * 6);
  for (let i = 0; i < rainDropCount; i++) {
    const rx = (Math.random() - 0.5) * 130;
    const ry = Math.random() * 44;
    const rz = (Math.random() - 0.5) * 120;
    rainPositions[i * 6] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx - 0.12;
    rainPositions[i * 6 + 4] = ry - 1.15;
    rainPositions[i * 6 + 5] = rz - 0.08;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: '#cbd5e1',
    transparent: true,
    opacity: 0.42,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  group.add(rainLines);

  // =========================================================================
  // 8. LIVING LA RÍA & SKY: RIVER BOATS, CANTABRIAN SEAGULLS & NIGHT STARS
  // =========================================================================
  const riverLifeGroup = new THREE.Group();
  const boatCabinMats: THREE.MeshStandardMaterial[] = [];

  const createRiverBoat = (
    hullColor: string,
    stripeColor: string,
    isCargo: boolean,
  ): THREE.Group => {
    const boat = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.45, metalness: 0.25 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#d6c5a9', roughness: 0.78 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.4 });
    const cabinGlassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#fbbf24',
      emissiveIntensity: 0.15,
      roughness: 0.2,
      metalness: 0.45,
    });
    boatCabinMats.push(cabinGlassMat);

    // Main hull + tapered bow
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.52, 1.55), hullMat);
    hull.position.set(0, 0.16, 0);
    hull.castShadow = true;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.45, 4), hullMat);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.scale.set(0.55, 1, 1.15);
    bow.position.set(2.75, 0.18, 0);
    bow.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.26, 0.11, 1.58), stripeMat);
    stripe.position.set(0, 0.34, 0);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.08, 1.38), deckMat);
    deck.position.set(-0.05, 0.44, 0);
    boat.add(hull, bow, stripe, deck);

    if (isCargo) {
      // Wheelhouse aft + two colorful port cargo containers
      const bridgeHouse = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.95, 1.1),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }),
      );
      bridgeHouse.position.set(-1.25, 0.94, 0);
      bridgeHouse.castShadow = true;
      const winBand = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.32, 1.13), cabinGlassMat);
      winBand.position.set(-1.25, 1.1, 0);
      const box1 = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.62, 0.95),
        new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5 }),
      );
      box1.position.set(0.25, 0.78, 0);
      box1.castShadow = true;
      const box2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.56, 0.92),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.5 }),
      );
      box2.position.set(1.42, 0.75, 0);
      box2.castShadow = true;
      boat.add(bridgeHouse, winBand, box1, box2);
    } else {
      // Bilboats panoramic sightseeing riverboat
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(2.55, 0.72, 1.18),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
      );
      cabin.position.set(-0.1, 0.82, 0);
      cabin.castShadow = true;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.36, 1.22), cabinGlassMat);
      glass.position.set(-0.1, 0.88, 0);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.08, 1.26), stripeMat);
      roof.position.set(-0.1, 1.22, 0);
      boat.add(cabin, glass, roof);
    }

    // Soft white wake foam behind stern
    const wake = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 1.1),
      new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      }),
    );
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(-3.2, 0.03, 0);
    boat.add(wake);
    return boat;
  };

  // Boat 1: Sightseeing riverboat gracefully looping west of Puente Zubi-Artxanda (x in [-44, -8], zero bridge clipping!)
  const tourBoat = createRiverBoat('#0f2c59', '#0284c7', false);
  // Boat 2: Bilbao port barge looping in the central basin between the two bridges (x in [7, 21], zero bridge clipping!)
  const cargoBoat = createRiverBoat('#7f1d1d', '#f59e0b', true);
  riverLifeGroup.add(tourBoat, cargoBoat);

  // Cantabrian seagulls gliding high above La Ría during daytime
  interface GullActor {
    root: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    baseY: number;
    speed: number;
    phase: number;
  }
  const gulls: GullActor[] = [];
  const gullMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65, side: THREE.DoubleSide });
  const gullConfigs = [
    { cx: -12, cz: 8, rx: 14, rz: 6.5, baseY: 13.5, speed: 0.38, phase: 0.2 },
    { cx: -6, cz: 7, rx: 12, rz: 5.5, baseY: 15.2, speed: 0.33, phase: 2.1 },
    { cx: 12, cz: 8, rx: 15, rz: 7.0, baseY: 14.0, speed: 0.36, phase: 4.0 },
    { cx: 18, cz: 9, rx: 11, rz: 5.0, baseY: 16.5, speed: 0.3, phase: 1.1 },
    { cx: 2, cz: 5, rx: 18, rz: 8.2, baseY: 17.8, speed: 0.28, phase: 5.1 },
    { cx: -24, cz: 9, rx: 10, rz: 4.8, baseY: 14.6, speed: 0.41, phase: 3.3 },
  ];
  for (const gc of gullConfigs) {
    const root = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.46, 5), gullMat);
    body.rotation.x = Math.PI / 2;
    const wingGeo = new THREE.BoxGeometry(0.52, 0.025, 0.16);
    wingGeo.translate(0.24, 0, 0);
    const leftWing = new THREE.Mesh(wingGeo, gullMat);
    const rightWingGeo = new THREE.BoxGeometry(0.52, 0.025, 0.16);
    rightWingGeo.translate(-0.24, 0, 0);
    const rightWing = new THREE.Mesh(rightWingGeo, gullMat);
    root.add(body, leftWing, rightWing);
    riverLifeGroup.add(root);
    gulls.push({ ...gc, root, leftWing, rightWing });
  }
  group.add(riverLifeGroup);

  // Twinkling night starfield dome above Bilbao valley
  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * (Math.PI * 0.42); // upper sky hemisphere
    const radius = 215 + Math.random() * 35;
    starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = 28 + radius * Math.cos(phi);
    starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#e2e8f0',
    size: 1.55,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const starField = new THREE.Points(starGeo, starMat);
  group.add(starField);

  // =========================================================================
  // 8B. LAYERED 3D VOLUMETRIC-STYLE DRIFTING CLOUDS OVER BILBAO SKY
  // =========================================================================
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.84,
    fog: true,
  });
  patchCloudShader(cloudMat, tex.noiseUniforms);
  const clouds: Array<{ mesh: THREE.Group; speed: number; baseY: number }> = [];
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const lobes = 4 + (i % 3);
    for (let l = 0; l < lobes; l++) {
      const r = 4.2 + ((i * 7 + l * 13) % 5) * 1.1;
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), cloudMat);
      puff.position.set((l - (lobes - 1) / 2) * 4.4, (l % 2) * 1.15, Math.sin(l * 2.1 + i) * 2.3);
      puff.scale.set(1.35, 0.56, 1.05);
      cg.add(puff);
    }
    const cx = -155 + (i / 14) * 310;
    const cz = -120 + ((i * 53) % 240);
    const cy = 56 + (i % 4) * 5.5;
    cg.position.set(cx, cy, cz);
    cloudGroup.add(cg);
    clouds.push({ mesh: cg, speed: 0.85 + (i % 4) * 0.28, baseY: cy });
  }
  group.add(cloudGroup);
  let riverClock = 0;

  // =========================================================================
  // 8C. SEASONS & BILBAO FESTIVALS: AUTUMN LEAVES, WINTER SNOW/CHRISTMAS LIGHTS & ASTE NAGUSIA 3D FIREWORKS!
  // =========================================================================
  // Falling winter snow particles
  const snowCount = 720;
  const snowPositions = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 125;
    snowPositions[i * 3 + 1] = Math.random() * 40;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 115;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = new THREE.PointsMaterial({
    color: '#f8fafc',
    size: 0.42,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.visible = false;
  group.add(snowPoints);

  // Drifting golden autumn leaves
  const leafCount = 340;
  const leafPositions = new Float32Array(leafCount * 3);
  for (let i = 0; i < leafCount; i++) {
    leafPositions[i * 3] = (Math.random() - 0.5) * 110;
    leafPositions[i * 3 + 1] = Math.random() * 22;
    leafPositions[i * 3 + 2] = (Math.random() - 0.5) * 100;
  }
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.BufferAttribute(leafPositions, 3));
  const leafMat = new THREE.PointsMaterial({
    color: '#ea7c23',
    size: 0.36,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const leafPoints = new THREE.Points(leafGeo, leafMat);
  leafPoints.visible = false;
  group.add(leafPoints);

  // Festive Bilbao Christmas lights along La Ría promenades (active in Winter!)
  const christmasGroup = new THREE.Group();
  const xmasColors = ['#fbbf24', '#ef4444', '#38bdf8', '#34d399'];
  const xmasMats = xmasColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.25 }),
  );
  const bulbGeo = new THREE.SphereGeometry(0.14, 6, 6);
  for (let i = 0; i < 38; i++) {
    const x = -46 + (i / 37) * 92;
    const sag = Math.sin(((i % 6) / 5) * Math.PI) * 0.45;
    const bN = new THREE.Mesh(bulbGeo, xmasMats[i % xmasMats.length]);
    bN.position.set(x, 3.85 - sag, 1.3);
    const bS = new THREE.Mesh(bulbGeo, xmasMats[(i + 2) % xmasMats.length]);
    bS.position.set(x, 3.85 - sag, 14.7);
    christmasGroup.add(bN, bS);
  }
  christmasGroup.visible = false;
  group.add(christmasGroup);

  // Aste Nagusia 3D Fireworks bursting above La Ría during Summer festival nights!
  interface FireworkBurst {
    points: THREE.Points;
    velocities: Float32Array;
    age: number;
    maxAge: number;
    originX: number;
    originY: number;
    originZ: number;
  }
  const fireworksGroup = new THREE.Group();
  const fireworkLight = new THREE.PointLight('#fbbf24', 0, 95, 1.3);
  fireworkLight.position.set(0, 26, 8);
  fireworksGroup.add(fireworkLight);
  group.add(fireworksGroup);
  const activeFireworks: FireworkBurst[] = [];
  let fireworkCooldown = 0;
  const fwPalette = ['#f43f5e', '#fbbf24', '#38bdf8', '#a855f7', '#34d399', '#fb923c'];

  const spawnFireworkBurst = () => {
    const count = 72;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const ox = (Math.random() - 0.5) * 44;
    const oy = 18 + Math.random() * 14;
    const oz = 5 + Math.random() * 6;
    for (let i = 0; i < count; i++) {
      pos[i * 3] = ox;
      pos[i * 3 + 1] = oy;
      pos[i * 3 + 2] = oz;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 4.5 + Math.random() * 6.5;
      vel[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
      vel[i * 3 + 1] = Math.cos(phi) * spd + 1.5;
      vel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const col = fwPalette[Math.floor(Math.random() * fwPalette.length)];
    const mat = new THREE.PointsMaterial({
      color: col,
      size: 0.72,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    fireworksGroup.add(pts);
    fireworkLight.color.set(col);
    fireworkLight.position.set(ox, oy, oz);
    fireworkLight.intensity = 34;
    activeFireworks.push({ points: pts, velocities: vel, age: 0, maxAge: 2.1, originX: ox, originY: oy, originZ: oz });
  };

  // =========================================================================
  // DYNAMIC UPDATE LOOP (DAY/NIGHT SKY, LIGHTING, WATER, RAIN)
  // =========================================================================
  const sunVec = new THREE.Vector3();
  const sunDirScratch = new THREE.Vector3();
  const dayFog = new THREE.Color('#b8d1e8');
  const sunsetFog = new THREE.Color('#d98d68');
  const nightFog = new THREE.Color('#0c1526');
  const rainFog = new THREE.Color('#6b7b8c');
  // Pre-allocated scratch colors to guarantee ZERO per-frame GC allocations in update()
  const tmpSunCol = new THREE.Color();
  const cSunWarm = new THREE.Color('#ff8e53');
  const cSunCloud = new THREE.Color('#cbd5e1');
  const cSkyNight = new THREE.Color('#1d2e4d');
  const cSkyRain = new THREE.Color('#7f8fa3');
  const cGroundNight = new THREE.Color('#141c29');
  const cWaterNight = new THREE.Color('#091929');
  const cWaterRain = new THREE.Color('#273b47');
  const cCloudDusk = new THREE.Color('#ffbd8a');
  const cCloudRain = new THREE.Color('#64748b');
  const cCloudNight = new THREE.Color('#1e293b');
  let currentQuality: GraphicsQuality = quality;

  const update = (
    timeOfDay: number,
    weather: WeatherType,
    dt: number,
    _ren: THREE.WebGLRenderer,
    sc: THREE.Scene,
    textures: TextureLibrary,
    camTarget?: THREE.Vector3,
    camDistance?: number,
    season: SeasonType = 'spring',
    asteNagusia = false,
    skipWaterReflection = false,
  ): EnvironmentMoodMetrics => {
    waterReflectPaused = skipWaterReflection;
    // Solar arc: 6:00 sunrise (0 rad) -> 12:00 zenith (PI/2) -> 18:00 sunset (PI) -> midnight (-PI/2)
    const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const elevation = Math.sin(sunAngle); // -1..+1
    const azimuth = Math.cos(sunAngle);

    sunVec.set(azimuth * 95, Math.max(-25, elevation * 95), -42 + Math.cos(sunAngle * 0.5) * 20);
    const sunDir = sunDirScratch.copy(sunVec).normalize();

    // Update Three.js Physical Sky shader
    const skyUniforms = sky.material.uniforms;
    const isRain = weather === 'rain';
    const isCloudy = weather === 'cloudy' || isRain;
    skyUniforms['turbidity'].value = isRain ? 14 : isCloudy ? 9 : 4.2;
    skyUniforms['rayleigh'].value = isRain ? 0.6 : Math.max(0.4, 2.2 - Math.max(0, -elevation) * 1.8);
    skyUniforms['mieCoefficient'].value = isCloudy ? 0.015 : 0.0045;
    skyUniforms['mieDirectionalG'].value = 0.82;
    skyUniforms['sunPosition'].value.copy(sunDir);

    // Compute smooth day/dusk/night blend factors
    const dayFactor = Math.max(0, Math.min(1, (elevation + 0.08) / 0.38));
    const nightFactor = 1 - dayFactor;
    const duskFactor = Math.max(0, 1 - Math.abs(elevation - 0.08) * 5.2) * (isRain ? 0.3 : 1);
    const rainFactor = isRain ? 1 : weather === 'cloudy' ? 0.35 : 0;

    // Position DirectionalLight (Sun by day, soft cool Moon by night) + camera-centered razor-sharp shadows!
    const focusX = camTarget ? camTarget.x : 0;
    const focusZ = camTarget ? camTarget.z : 0;
    const dynamicSpan = camDistance
      ? Math.max(30, Math.min(125, camDistance * 0.92))
      : 78;
    if (Math.abs(sunLight.shadow.camera.right - dynamicSpan) > 2.5) {
      sunLight.shadow.camera.left = -dynamicSpan;
      sunLight.shadow.camera.right = dynamicSpan;
      sunLight.shadow.camera.top = dynamicSpan;
      sunLight.shadow.camera.bottom = -dynamicSpan;
      sunLight.shadow.camera.updateProjectionMatrix();
    }
    // Snap shadow target to texel grid to completely eliminate shadow edge swimming while panning
    const texelStep = (dynamicSpan * 2) / Math.max(512, sunLight.shadow.mapSize.x);
    const snapX = Math.round(focusX / texelStep) * texelStep;
    const snapZ = Math.round(focusZ / texelStep) * texelStep;
    sunLight.target.position.set(snapX, 0, snapZ);
    sunLight.target.updateMatrixWorld();

    if (elevation > -0.05) {
      sunLight.position.set(snapX + sunDir.x * 110, Math.max(18, sunDir.y * 110), snapZ + sunDir.z * 110);
      tmpSunCol.set('#fff7e8').lerp(cSunWarm, duskFactor * 0.82);
      if (isCloudy) tmpSunCol.lerp(cSunCloud, 0.45);
      sunLight.color.copy(tmpSunCol);
      sunLight.intensity = (isRain ? 0.85 : isCloudy ? 1.55 : 2.8) * Math.max(0.15, dayFactor);
    } else {
      // Soft silver moonlight from opposite arc
      sunLight.position.set(snapX - sunDir.x * 95, 70, snapZ + 35);
      sunLight.color.set('#7aa2d8');
      sunLight.intensity = 0.5;
    }

    // Hemisphere & Ambient fill (zero per-frame allocations)
    hemiLight.color.set('#b8d6f5').lerp(cSkyNight, nightFactor);
    if (isRain) hemiLight.color.lerp(cSkyRain, 0.55);
    hemiLight.groundColor.set('#556b48').lerp(cGroundNight, nightFactor);
    hemiLight.intensity = 0.75 * dayFactor + 0.32 * nightFactor;
    ambientLight.intensity = 0.22 + nightFactor * 0.2;

    // Atmospheric fog color
    fog.color.copy(dayFog).lerp(sunsetFog, duskFactor * 0.65).lerp(nightFog, nightFactor);
    if (isRain) fog.color.lerp(rainFog, dayFactor * 0.7);
    fog.density = isRain ? 0.0068 : weather === 'cloudy' ? 0.0046 : 0.0032;

    // Refresh Photographic HDRI PMREM sky probe ONLY on major lighting regime changes (zero frame hitches!)
    const regime =
      timeOfDay >= 6 && timeOfDay < 8.5
        ? 0
        : timeOfDay >= 8.5 && timeOfDay < 17.5
          ? 1
          : timeOfDay >= 17.5 && timeOfDay < 20.5
            ? 2
            : 3;
    const envPhase = regime + (isRain ? 10 : 0);
    if (envPhase !== lastEnvPhase && (currentQuality !== 'low' || lastEnvPhase === -1)) {
      lastEnvPhase = envPhase;
      if (envRT) envRT.dispose();
      const hdriTex = buildPhotographicSkyHDRI(regime, isRain);
      envRT = pmremGen.fromEquirectangular(hdriTex);
      hdriTex.dispose();
      sc.environment = envRT.texture;
    }

    // Apply seasonal foliage, hills & grass color palette smoothly
    textures.setSeason(season);
    if (season !== lastAppliedSeason) {
      lastAppliedSeason = season;
      applyForestSeasonColors(season);
      if (season === 'spring') {
        hillsMat.color.set('#e8ffe8');
        bushMat.color.set('#2d7a42');
      } else if (season === 'summer') {
        hillsMat.color.set('#ffffff');
        bushMat.color.set('#256838');
      } else if (season === 'autumn') {
        hillsMat.color.set('#d8b46a');
        bushMat.color.set('#a85d28');
      } else {
        hillsMat.color.set('#d8e8f5');
        bushMat.color.set('#5a7c7a');
      }
      // Tint promenade trees' foliage cleanly per season
      const promTint =
        season === 'autumn' ? '#d97724' : season === 'winter' ? '#88a8b2' : season === 'spring' ? '#3a8f48' : '#2d743a';
      for (const ta of treeActors) {
        ta.mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.DodecahedronGeometry) {
            (obj.material as THREE.MeshStandardMaterial).color.set(promTint);
          }
        });
      }
    }

    // Update glowing windows & wet asphalt roughness
    textures.updateEnvironmentMood(nightFactor, isRain ? 1 : 0);

    // Sync shared GPU procedural noise uniforms once per frame (0 GC allocations!)
    const nu = textures.noiseUniforms;
    nu.uBilboTime.value = riverClock + dt;
    nu.uBilboRain.value = isRain ? 1.0 : rainFactor;
    nu.uBilboNight.value = nightFactor;
    nu.uBilboDusk.value = duskFactor;
    nu.uBilboAutumn.value = season === 'autumn' ? 1.0 : 0.0;
    nu.uBilboWinter.value = season === 'winter' ? 1.0 : 0.0;
    nu.uBilboSunDir.value.copy(sunDir);

    // Streetlamps fade on smoothly at dusk & night
    const lampStrength = Math.max(0, (nightFactor - 0.2) * 1.25);
    for (const pl of lampLights) {
      pl.intensity = lampStrength * 14;
    }
    for (const mat of lampBulbMats) {
      mat.emissiveIntensity = 0.1 + lampStrength * 2.2;
    }

    // Animate reflective river water
    if ('material' in water && 'uniforms' in (water.material as THREE.ShaderMaterial)) {
      const uniforms = (water.material as THREE.ShaderMaterial).uniforms;
      uniforms['time'].value += dt * (isRain ? 0.62 : 0.34);
      uniforms['sunDirection'].value.copy(sunDir);
      uniforms['sunColor'].value.copy(sunLight.color);
      uniforms['waterColor'].value
        .set('#144a63')
        .lerp(cWaterNight, nightFactor)
        .lerp(cWaterRain, rainFactor * 0.45);
    }

    // Animate falling rain
    rainLines.visible = isRain;
    if (isRain) {
      const pos = rainGeo.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const fall = dt * 36;
      for (let i = 0; i < rainDropCount; i++) {
        let y = arr[i * 6 + 1] - fall;
        if (y < 0) y = 42 + Math.random() * 6;
        arr[i * 6 + 1] = y;
        arr[i * 6 + 4] = y - 1.15;
      }
      pos.needsUpdate = true;
    }

    // Animate La Ría boats, Cantabrian seagulls & starry night sky
    riverClock += dt;
    // Boat 1: elliptical cruise west of Zubi-Artxanda bridge (x in [-43, -9], z in [5.5, 10.5])
    const a1 = riverClock * 0.14;
    const bx1 = -26 + Math.cos(a1) * 16.5;
    const bz1 = 8.0 + Math.sin(a1) * 2.35;
    const vx1 = -Math.sin(a1) * 16.5;
    const vz1 = Math.cos(a1) * 2.35;
    tourBoat.position.set(bx1, -0.34 + Math.sin(riverClock * 2.1) * 0.03, bz1);
    tourBoat.rotation.y = Math.atan2(-vz1, vx1);
    tourBoat.rotation.z = Math.sin(riverClock * 1.7) * 0.03;

    // Boat 2: elliptical cruise inside central basin between bridges x=0 and x=28 (x in [7.2, 20.8], z in [5.8, 10.2])
    const a2 = -riverClock * 0.18 + 1.8;
    const bx2 = 14.0 + Math.cos(a2) * 6.6;
    const bz2 = 8.0 + Math.sin(a2) * 2.15;
    const vx2 = Math.sin(a2) * 6.6;
    const vz2 = -Math.cos(a2) * 2.15;
    cargoBoat.position.set(bx2, -0.34 + Math.cos(riverClock * 1.9) * 0.028, bz2);
    cargoBoat.rotation.y = Math.atan2(-vz2, vx2);
    cargoBoat.rotation.z = Math.cos(riverClock * 1.5) * 0.025;

    for (const cm of boatCabinMats) {
      cm.emissiveIntensity = 0.12 + lampStrength * 1.85;
    }

    // Seagulls glide gracefully during dry daytime
    const showGulls = dayFactor > 0.35 && !isRain;
    for (const g of gulls) {
      g.root.visible = showGulls;
      if (!showGulls) continue;
      const ang = riverClock * g.speed + g.phase;
      const gx = g.cx + Math.cos(ang) * g.rx;
      const gz = g.cz + Math.sin(ang) * g.rz;
      const gy = g.baseY + Math.sin(riverClock * 1.1 + g.phase) * 0.8;
      const dx = -Math.sin(ang) * g.rx;
      const dz = Math.cos(ang) * g.rz;
      g.root.position.set(gx, gy, gz);
      g.root.rotation.y = Math.atan2(dx, dz);
      const flap = Math.sin(riverClock * 6.2 + g.phase * 3) * 0.42;
      g.leftWing.rotation.z = flap;
      g.rightWing.rotation.z = -flap;
    }

    // Starfield fades in smoothly on clear nights
    const starAlpha = Math.max(0, (nightFactor - 0.32) * 1.35) * (isRain ? 0.08 : isCloudy ? 0.35 : 0.9);
    starMat.opacity = starAlpha;
    starField.visible = starAlpha > 0.02;
    starField.rotation.y = riverClock * 0.004;

    // Drifting 3D clouds tinted warmly at golden hour & moodily in rain/night
    cloudMat.color
      .set('#ffffff')
      .lerp(cCloudDusk, duskFactor * 0.72)
      .lerp(cCloudRain, rainFactor * 0.75)
      .lerp(cCloudNight, nightFactor * 0.85);
    cloudMat.opacity = weather === 'sunny' ? 0.62 : isRain ? 0.92 : 0.82;
    const windSpeedMult = isRain ? 2.1 : weather === 'cloudy' ? 1.35 : 0.85;
    for (const c of clouds) {
      c.mesh.position.x += c.speed * windSpeedMult * dt;
      if (c.mesh.position.x > 165) c.mesh.position.x = -165;
    }

    // Subtle Cantabrian breeze swaying promenade trees
    const swayAmp = isRain ? 0.036 : 0.014;
    const swayFreq = isRain ? 2.4 : 1.15;
    for (const ta of treeActors) {
      ta.mesh.rotation.z = Math.sin(riverClock * swayFreq + ta.phase) * swayAmp;
      ta.mesh.rotation.x = Math.cos(riverClock * swayFreq * 0.8 + ta.phase) * swayAmp * 0.6;
    }

    // Seasonal Winter snowfall, Christmas string lights & Autumn falling leaves
    const showSnow = season === 'winter';
    snowPoints.visible = showSnow;
    if (showSnow) {
      const pos = snowGeo.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < snowCount; i++) {
        let y = arr[i * 3 + 1] - dt * (isRain ? 5.2 : 2.6);
        let x = arr[i * 3] + Math.sin(riverClock * 1.4 + i) * dt * 0.9;
        if (y < 0.1) y = 36 + Math.random() * 6;
        if (x > 64) x = -64;
        if (x < -64) x = 64;
        arr[i * 3] = x;
        arr[i * 3 + 1] = y;
      }
      pos.needsUpdate = true;
    }

    christmasGroup.visible = season === 'winter' && nightFactor > 0.18;
    if (christmasGroup.visible) {
      xmasMats.forEach((m, idx) => {
        m.emissiveIntensity = 1.6 + Math.sin(riverClock * 3.8 + idx * 1.5) * 0.9;
      });
    }

    const showLeaves = season === 'autumn';
    leafPoints.visible = showLeaves;
    if (showLeaves) {
      const pos = leafGeo.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < leafCount; i++) {
        let y = arr[i * 3 + 1] - dt * 1.8;
        let x = arr[i * 3] + Math.cos(riverClock * 1.7 + i * 0.7) * dt * 1.3;
        if (y < 0.1) y = 18 + Math.random() * 6;
        if (x > 58) x = -58;
        if (x < -58) x = 58;
        arr[i * 3] = x;
        arr[i * 3 + 1] = y;
      }
      pos.needsUpdate = true;
    }

    // Summer Aste Nagusia 3D fireworks over La Ría!
    if (asteNagusia) {
      fireworkCooldown -= dt;
      if (fireworkCooldown <= 0 && activeFireworks.length < 4) {
        spawnFireworkBurst();
        fireworkCooldown = 0.85 + Math.random() * 0.9;
      }
    }
    fireworkLight.intensity = Math.max(0, fireworkLight.intensity - dt * 24);
    for (let i = activeFireworks.length - 1; i >= 0; i--) {
      const fw = activeFireworks[i];
      fw.age += dt;
      if (fw.age >= fw.maxAge) {
        fireworksGroup.remove(fw.points);
        fw.points.geometry.dispose();
        (fw.points.material as THREE.Material).dispose();
        activeFireworks.splice(i, 1);
        continue;
      }
      const pos = fw.points.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const count = arr.length / 3;
      const drag = Math.pow(0.45, dt);
      for (let p = 0; p < count; p++) {
        fw.velocities[p * 3] *= drag;
        fw.velocities[p * 3 + 1] = fw.velocities[p * 3 + 1] * drag - 4.2 * dt;
        fw.velocities[p * 3 + 2] *= drag;
        arr[p * 3] += fw.velocities[p * 3] * dt;
        arr[p * 3 + 1] += fw.velocities[p * 3 + 1] * dt;
        arr[p * 3 + 2] += fw.velocities[p * 3 + 2] * dt;
      }
      pos.needsUpdate = true;
      (fw.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - fw.age / fw.maxAge);
    }

    return { dayFactor, nightFactor, duskFactor, rainFactor };
  };

  const setQuality = (q: GraphicsQuality, ren: THREE.WebGLRenderer) => {
    currentQuality = q;
    const shadowRes = q === 'high' ? 1536 : q === 'medium' ? 1024 : 512;
    sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    if (sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }
    ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 1.5 : q === 'medium' ? 1.15 : 1));
  };

  const dispose = () => {
    if (envRT) envRT.dispose();
    pmremGen.dispose();
  };

  return {
    group,
    sky,
    water,
    sunLight,
    hemiLight,
    ambientLight,
    lampLights,
    lampBulbMats,
    rainLines,
    syncUnlockedSectors,
    update,
    setQuality,
    dispose,
  };
}
