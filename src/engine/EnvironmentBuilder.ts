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
import { GraphicsQuality, WeatherType } from '../types/game';
import { TextureLibrary } from './textures';
import { createDetailedTree } from './BuildingMeshFactory';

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
  ) => void;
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

  // PMREM for realistic specular IBL reflections on glass, cars, and metal
  const pmremGen = new THREE.PMREMGenerator(renderer);
  pmremGen.compileEquirectangularShader();
  let envRT: THREE.WebGLRenderTarget | null = null;
  let lastEnvPhase = -1;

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
  const hillsMesh = new THREE.Mesh(hillsGeo, hillsMat);
  hillsMesh.receiveShadow = true;
  group.add(hillsMesh);

  // =========================================================================
  // 3. LA RÍA DEL NERVIÓN (REALISTIC ANIMATED REFLECTIVE WATER + QUAYS)
  // =========================================================================
  const waterGeo = new THREE.PlaneGeometry(500, 14.2);
  let water: Water | THREE.Mesh;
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
    const rtSize = quality === 'high' ? 512 : 256;
    water = new Water(waterGeo, {
      textureWidth: rtSize,
      textureHeight: rtSize,
      waterNormals: tex.mats.waterNormals,
      sunDirection: new THREE.Vector3(0.5, 0.7, 0.4).normalize(),
      sunColor: 0xfff5e0,
      waterColor: 0x123e54,
      distortionScale: 1.9,
      fog: true,
    });
  }
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.34, 8);
  group.add(water);

  // Carved stone river embankments ("Muelles") + North Promenade + South Pier
  const quayCobbleMat = tex.mats.cobble.clone();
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
  treeSpots.forEach(([tx, tz, sc], idx) => {
    const t = createDetailedTree(sc, idx);
    t.position.set(tx, 0, tz);
    group.add(t);
  });

  // Distant hillside forest using InstancedMesh (220 lush trees at 1 draw call!)
  const forestCount = 220;
  const coneGeo = new THREE.ConeGeometry(2.6, 8.2, 6);
  const forestMat = new THREE.MeshStandardMaterial({ color: '#264f2d', roughness: 0.9 });
  const forestInst = new THREE.InstancedMesh(coneGeo, forestMat, forestCount);
  const dummy = new THREE.Object3D();
  const populateHillsideForest = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const padX = 10;
    const padZ = 10;
    const baseRad = Math.max(Math.abs(minX), Math.abs(maxX), Math.abs(minZ), Math.abs(maxZ)) + 22;
    let placed = 0;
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

      const sc = 0.75 + ((i * 19) % 10) * 0.09;
      dummy.position.set(fx, fy + 3.2 * sc, fz);
      dummy.scale.set(sc, sc, sc);
      dummy.rotation.y = i * 1.1;
      dummy.updateMatrix();
      forestInst.setMatrixAt(placed++, dummy.matrix);
    }
    forestInst.count = placed;
    forestInst.instanceMatrix.needsUpdate = true;
  };
  populateHillsideForest(-54, 54, -50, 50);
  group.add(forestInst);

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
  // DYNAMIC UPDATE LOOP (DAY/NIGHT SKY, LIGHTING, WATER, RAIN)
  // =========================================================================
  const sunVec = new THREE.Vector3();
  const dayFog = new THREE.Color('#b8d1e8');
  const sunsetFog = new THREE.Color('#d98d68');
  const nightFog = new THREE.Color('#0c1526');
  const rainFog = new THREE.Color('#6b7b8c');

  const update = (
    timeOfDay: number,
    weather: WeatherType,
    dt: number,
    ren: THREE.WebGLRenderer,
    sc: THREE.Scene,
    textures: TextureLibrary,
  ) => {
    // Solar arc: 6:00 sunrise (0 rad) -> 12:00 zenith (PI/2) -> 18:00 sunset (PI) -> midnight (-PI/2)
    const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const elevation = Math.sin(sunAngle); // -1..+1
    const azimuth = Math.cos(sunAngle);

    sunVec.set(azimuth * 95, Math.max(-25, elevation * 95), -42 + Math.cos(sunAngle * 0.5) * 20);
    const sunDir = sunVec.clone().normalize();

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

    // Position DirectionalLight (Sun by day, soft cool Moon by night)
    if (elevation > -0.05) {
      sunLight.position.copy(sunDir).multiplyScalar(110);
      const sunCol = new THREE.Color('#fff7e8').lerp(new THREE.Color('#ff8e53'), duskFactor * 0.78);
      if (isCloudy) sunCol.lerp(new THREE.Color('#cbd5e1'), 0.45);
      sunLight.color.copy(sunCol);
      sunLight.intensity = (isRain ? 0.85 : isCloudy ? 1.55 : 2.75) * Math.max(0.15, dayFactor);
    } else {
      // Soft silver moonlight from opposite arc
      sunLight.position.set(-sunDir.x * 95, 70, 35);
      sunLight.color.set('#7aa2d8');
      sunLight.intensity = 0.48;
    }

    // Hemisphere & Ambient fill
    hemiLight.color.set('#b8d6f5').lerp(new THREE.Color('#1d2e4d'), nightFactor);
    if (isRain) hemiLight.color.lerp(new THREE.Color('#7f8fa3'), 0.55);
    hemiLight.groundColor.set('#556b48').lerp(new THREE.Color('#141c29'), nightFactor);
    hemiLight.intensity = 0.75 * dayFactor + 0.32 * nightFactor;
    ambientLight.intensity = 0.22 + nightFactor * 0.2;

    // Atmospheric fog color
    fog.color.copy(dayFog).lerp(sunsetFog, duskFactor * 0.65).lerp(nightFog, nightFactor);
    if (isRain) fog.color.lerp(rainFog, dayFactor * 0.7);
    fog.density = isRain ? 0.0068 : weather === 'cloudy' ? 0.0046 : 0.0032;

    // Refresh PMREM sky reflection probe cleanly when sun phase changes noticeably
    const envPhase = Math.floor(timeOfDay * 0.8) + (isRain ? 100 : 0);
    if (envPhase !== lastEnvPhase) {
      lastEnvPhase = envPhase;
      if (envRT) envRT.dispose();
      envRT = pmremGen.fromScene(sky as unknown as THREE.Scene, 0.04);
      sc.environment = envRT.texture;
    }

    // Update glowing windows & wet asphalt roughness
    textures.updateEnvironmentMood(nightFactor, isRain ? 1 : 0);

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
        .lerp(new THREE.Color('#091929'), nightFactor)
        .lerp(new THREE.Color('#273b47'), rainFactor * 0.45);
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
  };

  const setQuality = (q: GraphicsQuality, ren: THREE.WebGLRenderer) => {
    const shadowRes = q === 'high' ? 2048 : q === 'medium' ? 1024 : 512;
    sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    if (sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }
    ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1));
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
