import * as THREE from 'three';
import { Building, FurnitureItem } from '../types/game';
import { BUILDING_CATALOG, CELL_SIZE, getBuildingWorldCenter } from '../data/catalog';
import { TextureLibrary, createShopSignTexture } from './textures';

export interface BuildingMeshHandle {
  buildingId: string;
  root: THREE.Group;
  exteriorShell: THREE.Group | null;
  interiorGroup: THREE.Group | null;
  interiorLight: THREE.PointLight | null;
  selectionOutline: THREE.Mesh;
  animatedParts: Array<{ obj: THREE.Object3D; kind: 'smoke' | 'fountain' | 'beacon'; phase: number }>;
}

const IRON_MAT = new THREE.MeshStandardMaterial({
  color: '#1f2937',
  roughness: 0.45,
  metalness: 0.78,
});
const WHITE_TRIM_MAT = new THREE.MeshStandardMaterial({
  color: '#efeae0',
  roughness: 0.72,
  metalness: 0.04,
});
const WARM_GLOW_MAT = new THREE.MeshStandardMaterial({
  color: '#fef3c7',
  emissive: '#fbbf24',
  emissiveIntensity: 0.8,
  roughness: 0.3,
});

function addShadow(mesh: THREE.Object3D, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/** Creates detailed 3D furniture inside residential buildings */
function buildFurnitureMesh(item: FurnitureItem, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  g.position.set(item.localX, 0.24, item.localZ);
  g.rotation.y = item.rotation;

  const woodMat = tex.mats.woodWarm;
  const fabricBlue = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.88 });
  const fabricWarm = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.88 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.08 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.2, metalness: 0.85 });

  switch (item.type) {
    case 'bed': {
      // Frame + Headboard + Mattress + Pillows + Folded blanket
      g.add(addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 2.05), woodMat)).translateY(0.16));
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.9, 0.14), woodMat);
      head.position.set(0, 0.55, -0.96);
      g.add(addShadow(head));
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.24, 1.9), ceramicMat);
      mattress.position.set(0, 0.4, 0);
      g.add(addShadow(mattress));
      const duvet = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.16, 1.25), fabricBlue);
      duvet.position.set(0, 0.48, 0.32);
      g.add(addShadow(duvet));
      [-0.42, 0.42].forEach((px) => {
        const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.38), ceramicMat);
        pillow.position.set(px, 0.56, -0.64);
        g.add(addShadow(pillow));
      });
      break;
    }
    case 'sofa': {
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.38, 0.9), fabricWarm);
      base.position.set(0, 0.24, 0);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.52, 0.22), fabricWarm);
      back.position.set(0, 0.58, -0.34);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 0.9), fabricWarm);
      armL.position.set(-0.92, 0.44, 0);
      const armR = armL.clone();
      armR.position.x = 0.92;
      const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 0.55), woodMat);
      coffeeTable.position.set(0, 0.18, 0.92);
      g.add(addShadow(base), addShadow(back), addShadow(armL), addShadow(armR), addShadow(coffeeTable));
      break;
    }
    case 'kitchen': {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 0.7), ceramicMat);
      counter.position.set(0, 0.43, 0);
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(2.24, 0.08, 0.74),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.2 }),
      );
      top.position.set(0, 0.88, 0);
      const stove = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.52), IRON_MAT);
      stove.position.set(-0.4, 0.93, 0);
      const sink = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.44), chromeMat);
      sink.position.set(0.45, 0.93, 0);
      const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.82, 0.72), chromeMat);
      fridge.position.set(1.48, 0.91, 0);
      g.add(addShadow(counter), addShadow(top), stove, sink, addShadow(fridge));
      break;
    }
    case 'shower': {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 1.15), ceramicMat);
      tray.position.set(0, 0.07, 0);
      const glassWall1 = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.95, 0.05), tex.mats.shopGlass);
      glassWall1.position.set(0, 1.05, 0.55);
      const glassWall2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.95, 1.12), tex.mats.shopGlass);
      glassWall2.position.set(0.55, 1.05, 0);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 8), chromeMat);
      pipe.position.set(-0.46, 1.0, -0.46);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.06, 10), chromeMat);
      head.position.set(-0.28, 1.9, -0.28);
      g.add(addShadow(tray), glassWall1, glassWall2, pipe, head);
      break;
    }
    case 'tv_desk': {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 0.65), woodMat);
      desk.position.set(0, 0.33, 0);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(1.32, 0.76, 0.07),
        new THREE.MeshStandardMaterial({
          color: '#0f172a',
          emissive: '#38bdf8',
          emissiveIntensity: 0.42,
          roughness: 0.12,
          metalness: 0.5,
        }),
      );
      screen.position.set(0, 1.1, -0.1);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.12), IRON_MAT);
      stand.position.set(0, 0.72, -0.1);
      g.add(addShadow(desk), addShadow(screen), stand);
      break;
    }
    case 'dining_table': {
      const tabletop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.95), woodMat);
      tabletop.position.set(0, 0.76, 0);
      g.add(addShadow(tabletop));
      [
        [-0.6, -0.38],
        [0.6, -0.38],
        [-0.6, 0.38],
        [0.6, 0.38],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.08), woodMat);
        leg.position.set(lx, 0.37, lz);
        g.add(leg);
      });
      // Two chairs
      [-0.78, 0.78].forEach((cx) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), fabricWarm);
        seat.position.set(cx, 0.46, 0);
        const legBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.36), woodMat);
        legBase.position.set(cx, 0.22, 0);
        g.add(addShadow(seat), addShadow(legBase));
      });
      break;
    }
    case 'bookshelf': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.9, 0.42), woodMat);
      frame.position.set(0, 0.95, 0);
      g.add(addShadow(frame));
      const bookColors = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];
      for (let shelf = 0; shelf < 4; shelf++) {
        for (let i = 0; i < 4; i++) {
          const bk = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.28, 0.3),
            new THREE.MeshStandardMaterial({
              color: bookColors[(shelf + i) % bookColors.length],
              roughness: 0.75,
            }),
          );
          bk.position.set(-0.42 + i * 0.28, 0.35 + shelf * 0.42, 0.08);
          g.add(bk);
        }
      }
      break;
    }
    case 'plant': {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.17, 0.42, 10),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.8 }),
      );
      pot.position.y = 0.21;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.65, 6), woodMat);
      stem.position.y = 0.68;
      const foliageMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.78 });
      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), foliageMat);
      crown1.position.set(0, 1.08, 0);
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 1), foliageMat);
      crown2.position.set(0.16, 1.24, 0.1);
      g.add(addShadow(pot), stem, addShadow(crown1), addShadow(crown2));
      break;
    }
  }

  return g;
}

/** Adds rows of realistic recessed windows + optional Basque wrought-iron balconies */
function addFacadeWindows(
  group: THREE.Group,
  tex: TextureLibrary,
  opts: {
    width: number;
    depth: number;
    floors: number;
    startY: number;
    floorHeight: number;
    colsFront: number;
    colsSide: number;
    withBalconies?: boolean;
  },
) {
  const { width, depth, floors, startY, floorHeight, colsFront, colsSide, withBalconies } = opts;

  for (let f = 0; f < floors; f++) {
    const wy = startY + f * floorHeight + floorHeight * 0.52;

    // Front (+Z) and Back (-Z)
    for (const side of [1, -1]) {
      for (let c = 0; c < colsFront; c++) {
        const wx = ((c + 0.5) / colsFront - 0.5) * (width - 1.2);
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.48, 0.12), tex.mats.windowGlass);
        win.position.set(wx, wy, side * (depth / 2 + 0.02));
        group.add(win);

        // Stone sill
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 0.28), WHITE_TRIM_MAT);
        sill.position.set(wx, wy - 0.78, side * (depth / 2 + 0.1));
        group.add(sill);

        // Iconic Basque wrought-iron balcony on front upper stories
        if (withBalconies && side === 1) {
          const slab = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.14, 0.72), WHITE_TRIM_MAT);
          slab.position.set(wx, wy - 0.85, depth / 2 + 0.36);
          addShadow(slab);
          group.add(slab);

          const railTop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.06), IRON_MAT);
          railTop.position.set(wx, wy - 0.12, depth / 2 + 0.68);
          group.add(railTop);

          // Vertical iron balusters
          for (let b = -3; b <= 3; b++) {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.04), IRON_MAT);
            bar.position.set(wx + b * 0.22, wy - 0.48, depth / 2 + 0.68);
            group.add(bar);
          }

          // Flower planter touch
          if ((c + f) % 2 === 0) {
            const box = new THREE.Mesh(
              new THREE.BoxGeometry(0.65, 0.16, 0.18),
              new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.85 }),
            );
            box.position.set(wx, wy - 0.16, depth / 2 + 0.74);
            const flowers = new THREE.Mesh(
              new THREE.BoxGeometry(0.6, 0.14, 0.16),
              new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.8 }),
            );
            flowers.position.set(wx, wy - 0.04, depth / 2 + 0.74);
            group.add(box, flowers);
          }
        }
      }
    }

    // Left (-X) and Right (+X)
    for (const side of [1, -1]) {
      for (let c = 0; c < colsSide; c++) {
        const wz = ((c + 0.5) / colsSide - 0.5) * (depth - 1.4);
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.38, 1.0), tex.mats.windowGlass);
        win.position.set(side * (width / 2 + 0.02), wy, wz);
        group.add(win);
      }
    }
  }
}

/** Builds a realistic pitched gable/hipped European roof */
function addPitchedRoof(
  group: THREE.Group,
  mat: THREE.Material,
  width: number,
  depth: number,
  baseY: number,
  ridgeHeight: number,
) {
  const overW = width + 0.75;
  const overD = depth + 0.75;

  // Classic hipped roof via 4-sided cone stretched to match rectangle
  const roofGeo = new THREE.ConeGeometry(1, ridgeHeight, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, mat);
  roof.scale.set(overW / Math.SQRT2, 1, overD / Math.SQRT2);
  roof.position.y = baseY + ridgeHeight / 2;
  addShadow(roof);
  group.add(roof);

  // Cornice molding beneath eaves
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(width + 0.36, 0.28, depth + 0.36), WHITE_TRIM_MAT);
  cornice.position.y = baseY - 0.08;
  group.add(cornice);

  // Stone chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, ridgeHeight * 0.9, 0.68),
    new THREE.MeshStandardMaterial({ color: '#9a5a44', roughness: 0.85 }),
  );
  chimney.position.set(width * 0.24, baseY + ridgeHeight * 0.65, -depth * 0.16);
  addShadow(chimney);
  group.add(chimney);
}

/** Creates an authentic European ground-floor shopfront with striped awning & illuminated signboard */
function addShopfront(
  group: THREE.Group,
  tex: TextureLibrary,
  opts: {
    width: number;
    depth: number;
    title: string;
    subtitle: string;
    awningHex: string;
    signHex: string;
  },
) {
  const { width, depth, title, subtitle, awningHex, signHex } = opts;
  const frontZ = depth / 2;

  // Warm illuminated recessed interior backing behind shop window
  const backing = new THREE.Mesh(new THREE.BoxGeometry(width - 1.1, 2.55, 0.2), WARM_GLOW_MAT);
  backing.position.set(0, 1.48, frontZ - 0.25);
  group.add(backing);

  // Panoramic shop glass
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.95, 2.55, 0.12), tex.mats.shopGlass);
  glass.position.set(0, 1.48, frontZ + 0.04);
  group.add(glass);

  // Dark metal storefront mullions + entrance door
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(width - 0.7, 0.22, 0.22), IRON_MAT);
  frameTop.position.set(0, 2.82, frontZ + 0.08);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.45, 0.18), IRON_MAT);
  doorFrame.position.set(0, 1.42, frontZ + 0.08);
  group.add(frameTop, doorFrame);

  // Sloped fabric awning with stripes
  const awningMat = new THREE.MeshStandardMaterial({ color: awningHex, roughness: 0.82 });
  const awning = new THREE.Mesh(new THREE.BoxGeometry(width - 0.65, 0.14, 1.35), awningMat);
  awning.position.set(0, 2.95, frontZ + 0.62);
  awning.rotation.x = 0.28;
  addShadow(awning);
  group.add(awning);

  // Illuminated shop signboard above awning
  const signTex = createShopSignTexture(title, signHex, subtitle);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.32,
    roughness: 0.35,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(width - 1.1, 0.82, 0.16), signMat);
  sign.position.set(0, 3.55, frontZ + 0.14);
  group.add(sign);
}

/** Builds a detailed deciduous tree with organic branching canopy */
export function createDetailedTree(scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.92 });
  const leafPalette = ['#2d6a3e', '#3a7d44', '#265c36', '#468c4c'];
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafPalette[seed % leafPalette.length],
    roughness: 0.84,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * scale, 0.22 * scale, 1.8 * scale, 8), trunkMat);
  trunk.position.y = 0.9 * scale;
  addShadow(trunk);
  g.add(trunk);

  const puffs: Array<[number, number, number, number]> = [
    [0, 2.35, 0, 1.05],
    [0.65, 2.05, 0.35, 0.78],
    [-0.6, 2.1, -0.3, 0.82],
    [0.25, 2.75, -0.35, 0.74],
    [-0.3, 2.65, 0.45, 0.7],
  ];
  for (const [px, py, pz, r] of puffs) {
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), leafMat);
    foliage.position.set(px * scale, py * scale, pz * scale);
    foliage.scale.set(1.05, 0.88, 1.05);
    addShadow(foliage);
    g.add(foliage);
  }
  return g;
}

/** Main entry point: creates the full 3D visual assembly for any Building in the catalog */
export function createBuildingMesh(building: Building, tex: TextureLibrary): BuildingMeshHandle {
  const def = BUILDING_CATALOG[building.typeId];
  const worldW = def.widthCells * CELL_SIZE;
  const worldD = def.depthCells * CELL_SIZE;
  const center = getBuildingWorldCenter(building.gx, building.gz, def.widthCells, def.depthCells);

  const root = new THREE.Group();
  root.position.set(center.x, 0, center.z);
  root.rotation.y = (building.rotation * Math.PI) / 2;

  const animatedParts: BuildingMeshHandle['animatedParts'] = [];
  let exteriorShell: THREE.Group | null = null;
  let interiorGroup: THREE.Group | null = null;
  let interiorLight: THREE.PointLight | null = null;

  // Ground sidewalk / stone plinth (except road tile)
  if (building.typeId !== 'road_tile') {
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(worldW - 0.14, 0.22, worldD - 0.14),
      def.category === 'industry' ? tex.mats.concrete : tex.mats.cobble,
    );
    plinth.position.y = 0.11;
    addShadow(plinth, false, true);
    root.add(plinth);
  }

  // Selection highlight frame around footprint
  const selGeo = new THREE.RingGeometry(
    Math.max(worldW, worldD) * 0.56,
    Math.max(worldW, worldD) * 0.61,
    4,
  );
  selGeo.rotateX(-Math.PI / 2);
  selGeo.rotateY(Math.PI / 4);
  const selectionOutline = new THREE.Mesh(
    selGeo,
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  selectionOutline.position.y = 0.25;
  selectionOutline.visible = false;
  root.add(selectionOutline);

  const bw = worldW - 1.1;
  const bd = worldD - 1.1;

  // =========================================================================
  // RESIDENTIAL BUILDINGS (WITH CUTAWAY 3D INTERIOR & FURNITURE!)
  // =========================================================================
  if (def.hasInterior) {
    // 1) Cutaway Interior Group
    interiorGroup = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.2, 0.08, bd - 0.2), tex.mats.woodFloor);
    floor.position.y = 0.24;
    floor.receiveShadow = true;
    interiorGroup.add(floor);

    // Back & Left full interior walls, Front & Right low cutaway walls so camera sees right inside
    const wallMat = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.85 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.16, 2.3, 0.16), wallMat);
    backWall.position.set(0, 1.38, -(bd / 2 - 0.16));
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, bd - 0.16), wallMat);
    leftWall.position.set(-(bw / 2 - 0.16), 1.38, 0);
    const frontLow = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.16, 0.42, 0.14), wallMat);
    frontLow.position.set(0, 0.44, bd / 2 - 0.16);
    const rightLow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, bd - 0.16), wallMat);
    rightLow.position.set(bw / 2 - 0.16, 0.44, 0);
    interiorGroup.add(addShadow(backWall), addShadow(leftWall), frontLow, rightLow);

    // Cozy rug in the center
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.03, 1.9),
      new THREE.MeshStandardMaterial({ color: '#9f1239', roughness: 0.95 }),
    );
    rug.position.set(0.3, 0.29, 0.3);
    interiorGroup.add(rug);

    // Populate actual 3D furniture from building state
    for (const item of building.furniture) {
      interiorGroup.add(buildFurnitureMesh(item, tex));
    }

    // Warm interior ceiling bounce light (enabled when in interior mode)
    interiorLight = new THREE.PointLight('#ffe4b5', 0, 14, 1.5);
    interiorLight.position.set(0, 3.8, 0);
    interiorGroup.add(interiorLight);
    root.add(interiorGroup);

    // 2) Exterior Architectural Shell
    exteriorShell = new THREE.Group();
    const extraFloors = building.level - 1;

    if (building.typeId === 'basque_townhouse') {
      const stories = 2 + extraFloors;
      const storyH = 2.85;
      const totalH = stories * storyH;
      const body = new THREE.Mesh(new THREE.BoxGeometry(bw, totalH, bd), tex.mats.limestone);
      body.position.y = 0.22 + totalH / 2;
      addShadow(body);
      exteriorShell.add(body);

      // Ground stone base band & wooden front door
      const baseBand = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.16, 0.9, bd + 0.16), tex.mats.darkConcrete);
      baseBand.position.y = 0.65;
      exteriorShell.add(baseBand);

      const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.25, 0.18), tex.mats.woodWarm);
      door.position.set(0, 1.35, bd / 2 + 0.04);
      exteriorShell.add(door);

      addFacadeWindows(exteriorShell, tex, {
        width: bw,
        depth: bd,
        floors: stories,
        startY: 0.22,
        floorHeight: storyH,
        colsFront: 2,
        colsSide: 2,
        withBalconies: true,
      });
      addPitchedRoof(exteriorShell, tex.mats.roofTerracotta, bw, bd, 0.22 + totalH, 2.2);
    } else if (building.typeId === 'apartment_block') {
      const stories = 3 + extraFloors;
      const storyH = 2.75;
      const totalH = stories * storyH;

      // Ground floor limestone arcade + upper terracotta brick stories (Classic Bilbao Ensanche!)
      const groundH = 3.1;
      const groundMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, groundH, bd), tex.mats.limestone);
      groundMesh.position.y = 0.22 + groundH / 2;
      const upperH = totalH - groundH;
      const upperMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, upperH, bd), tex.mats.brick);
      upperMesh.position.y = 0.22 + groundH + upperH / 2;
      addShadow(groundMesh);
      addShadow(upperMesh);
      exteriorShell.add(groundMesh, upperMesh);

      // Iconic white glass bay-window mirador on center facade
      const mirador = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, upperH - 0.5, 0.72),
        WHITE_TRIM_MAT,
      );
      mirador.position.set(0, 0.22 + groundH + upperH / 2, bd / 2 + 0.34);
      addShadow(mirador);
      exteriorShell.add(mirador);

      const miradorGlass = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, upperH - 1.0, 0.1),
        tex.mats.windowGlass,
      );
      miradorGlass.position.set(0, 0.22 + groundH + upperH / 2, bd / 2 + 0.72);
      exteriorShell.add(miradorGlass);

      // Entrance portal
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.2), tex.mats.woodWarm);
      door.position.set(0, 1.42, bd / 2 + 0.06);
      exteriorShell.add(door);

      addFacadeWindows(exteriorShell, tex, {
        width: bw,
        depth: bd,
        floors: stories - 1,
        startY: 0.22 + groundH,
        floorHeight: storyH,
        colsFront: 3,
        colsSide: 2,
        withBalconies: true,
      });
      addPitchedRoof(exteriorShell, tex.mats.roofSlate, bw, bd, 0.22 + totalH, 2.0);
    } else if (building.typeId === 'modern_villa') {
      const stories = 2 + extraFloors;
      const floorH = 2.95;
      const totalH = stories * floorH;
      const mainVol = new THREE.Mesh(new THREE.BoxGeometry(bw, totalH, bd), tex.mats.plasterCream);
      mainVol.position.y = 0.22 + totalH / 2;
      addShadow(mainVol);
      exteriorShell.add(mainVol);

      // Architectural cantilevered timber overhang + large glass sliders
      const woodBand = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.5, 0.36, bd + 0.5), tex.mats.woodWarm);
      woodBand.position.y = 0.22 + floorH;
      addShadow(woodBand);
      exteriorShell.add(woodBand);

      const glassWall = new THREE.Mesh(new THREE.BoxGeometry(bw - 1.2, 2.3, 0.14), tex.mats.windowGlass);
      glassWall.position.set(0, 1.55, bd / 2 + 0.04);
      exteriorShell.add(glassWall);

      const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(bw - 1.4, 2.1, 0.14), tex.mats.windowGlass);
      upperGlass.position.set(0, 0.22 + floorH + 1.5, bd / 2 + 0.04);
      exteriorShell.add(upperGlass);

      // Flat roof terrace with glass railing & parapet
      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.35, 0.32, bd + 0.35), tex.mats.darkConcrete);
      roofCap.position.y = 0.22 + totalH + 0.16;
      exteriorShell.add(roofCap);

      const terraceGlass = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.3, 0.9, 0.08), tex.mats.shopGlass);
      terraceGlass.position.set(0, 0.22 + totalH + 0.72, bd / 2 - 0.1);
      exteriorShell.add(terraceGlass);
    }

    root.add(exteriorShell);
  }

  // =========================================================================
  // SHOPS & COMMERCE (MIXED-USE EUROPEAN STOREFRONTS)
  // =========================================================================
  else if (def.category === 'shop') {
    const stories = 2 + (building.level - 1);
    const groundH = 3.45;
    const upperH = (stories - 1) * 2.75;
    const totalH = groundH + upperH;

    const wallMat =
      building.typeId === 'bakery_cafe'
        ? tex.mats.plasterCream
        : building.typeId === 'pintxos_bar'
          ? tex.mats.plasterTerracotta
          : building.typeId === 'supermarket'
            ? tex.mats.limestone
            : tex.mats.concrete;

    const groundBody = new THREE.Mesh(new THREE.BoxGeometry(bw, groundH, bd), tex.mats.limestone);
    groundBody.position.y = 0.22 + groundH / 2;
    addShadow(groundBody);
    root.add(groundBody);

    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(bw, upperH, bd), wallMat);
    upperBody.position.y = 0.22 + groundH + upperH / 2;
    addShadow(upperBody);
    root.add(upperBody);

    const shopMeta: Record<string, { sub: string; awning: string; sign: string; roof: THREE.Material }> = {
      bakery_cafe: {
        sub: 'Panadería · Café',
        awning: '#b45309',
        sign: '#78350f',
        roof: tex.mats.roofTerracotta,
      },
      supermarket: {
        sub: 'Mercado Fresco',
        awning: '#15803d',
        sign: '#14532d',
        roof: tex.mats.roofSlate,
      },
      pintxos_bar: {
        sub: 'Pintxos · Txakoli',
        awning: '#991b1b',
        sign: '#7f1d1d',
        roof: tex.mats.roofTerracotta,
      },
      tech_home_shop: {
        sub: 'Diseño · Hogar · Tech',
        awning: '#0369a1',
        sign: '#0f172a',
        roof: tex.mats.roofSlate,
      },
    };
    const meta = shopMeta[building.typeId] ?? shopMeta.bakery_cafe;

    addShopfront(root, tex, {
      width: bw,
      depth: bd,
      title: building.name,
      subtitle: meta.sub,
      awningHex: meta.awning,
      signHex: meta.sign,
    });

    addFacadeWindows(root, tex, {
      width: bw,
      depth: bd,
      floors: stories - 1,
      startY: 0.22 + groundH,
      floorHeight: 2.75,
      colsFront: 2,
      colsSide: 2,
      withBalconies: building.typeId !== 'tech_home_shop',
    });

    addPitchedRoof(root, meta.roof, bw, bd, 0.22 + totalH, 1.85);

    // Outdoor café bistro tables for bakery & pintxos bar
    if (building.typeId === 'bakery_cafe' || building.typeId === 'pintxos_bar') {
      [-2.1, 2.1].forEach((tx) => {
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), WHITE_TRIM_MAT);
        tbl.position.set(tx, 0.92, bd / 2 + 0.88);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.72, 8), IRON_MAT);
        leg.position.set(tx, 0.56, bd / 2 + 0.88);
        root.add(addShadow(tbl), leg);
      });
    }
  }

  // =========================================================================
  // INDUSTRY & ENERGY (REALISTIC BASQUE POLÍGONO INDUSTRIAL)
  // =========================================================================
  else if (building.typeId === 'agro_mill') {
    const hallH = 4.6 + (building.level - 1) * 0.9;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.66, hallH, bd), tex.mats.brick);
    hall.position.set(-bw * 0.16, 0.22 + hallH / 2, 0);
    addShadow(hall);
    root.add(hall);
    addPitchedRoof(root, tex.mats.roofTerracotta, bw * 0.66, bd, 0.22 + hallH, 1.9);
    // Align roof over hall
    root.children[root.children.length - 3].position.x = -bw * 0.16;
    root.children[root.children.length - 2].position.x = -bw * 0.16;
    root.children[root.children.length - 1].position.x = -bw * 0.16 + 1;

    // Twin galvanized steel grain silos!
    const siloMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.35,
      metalness: 0.72,
    });
    [-1.4, 1.4].forEach((sz) => {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 6.2, 18), siloMat);
      silo.position.set(bw * 0.34, 3.3, sz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.32, 1.1, 18), siloMat);
      cap.position.set(bw * 0.34, 6.95, sz);
      addShadow(silo);
      addShadow(cap);
      root.add(silo, cap);
    });

    // Bay door
    const bay = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.18), tex.mats.corrugatedSteel);
    bay.position.set(-bw * 0.16, 1.62, bd / 2 + 0.05);
    root.add(bay);
  } else if (building.typeId === 'craft_workshop') {
    const hallH = 4.2 + (building.level - 1) * 0.8;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH * 0.55, bd), tex.mats.brick);
    lower.position.y = 0.22 + hallH * 0.275;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH * 0.45, bd), tex.mats.corrugatedSteel);
    upper.position.y = 0.22 + hallH * 0.775;
    addShadow(lower);
    addShadow(upper);
    root.add(lower, upper);

    // Iconic industrial sawtooth roof bays with north-facing glass clerestory!
    const teeth = 3;
    const toothW = bw / teeth;
    for (let i = 0; i < teeth; i++) {
      const tx = -bw / 2 + toothW * (i + 0.5);
      const slope = new THREE.Mesh(new THREE.BoxGeometry(toothW * 1.04, 0.16, bd + 0.2), tex.mats.darkSteel);
      slope.position.set(tx, 0.22 + hallH + 0.78, 0);
      slope.rotation.z = -0.38;
      addShadow(slope);
      root.add(slope);

      const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, bd - 0.4), tex.mats.windowGlass);
      skylight.position.set(tx - toothW * 0.45, 0.22 + hallH + 0.7, 0);
      root.add(skylight);
    }

    // Timber stack outside
    const timber = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.75, 1.1), tex.mats.woodWarm);
    timber.position.set(bw * 0.28, 0.6, bd / 2 + 0.4);
    addShadow(timber);
    root.add(timber);

    const door = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 0.2), IRON_MAT);
    door.position.set(-bw * 0.18, 1.62, bd / 2 + 0.05);
    root.add(door);
  } else if (building.typeId === 'tech_factory') {
    const hallH = 5.4 + (building.level - 1) * 1.1;
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH, bd * 0.78), tex.mats.darkSteel);
    mainHall.position.set(0, 0.22 + hallH / 2, -bd * 0.08);
    addShadow(mainHall);
    root.add(mainHall);

    // Modern cantilevered blue glass engineering office atrium on front
    const atrium = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.68, hallH * 0.82, bd * 0.32), tex.mats.windowGlass);
    atrium.position.set(-bw * 0.12, 0.22 + hallH * 0.41, bd * 0.34);
    addShadow(atrium);
    root.add(atrium);

    // Glowing cyan/violet tech roof accent stripe
    const accent = new THREE.Mesh(
      new THREE.BoxGeometry(bw + 0.12, 0.22, bd * 0.79),
      new THREE.MeshStandardMaterial({
        color: '#8b5cf6',
        emissive: '#7c3aed',
        emissiveIntensity: 0.75,
        roughness: 0.3,
      }),
    );
    accent.position.set(0, 0.22 + hallH - 0.35, -bd * 0.08);
    root.add(accent);

    // Twin industrial steel smokestacks with gentle rising steam puffs
    const stackMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.45, metalness: 0.7 });
    const steamMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.42,
      roughness: 1,
    });
    [bw * 0.25, bw * 0.38].forEach((sx, idx) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 4.8, 12), stackMat);
      stack.position.set(sx, 0.22 + hallH + 2.1, -bd * 0.26);
      addShadow(stack);
      root.add(stack);

      // 3 animated vapor puffs
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), steamMat);
        puff.position.set(sx, 0.22 + hallH + 4.8, -bd * 0.26);
        root.add(puff);
        animatedParts.push({ obj: puff, kind: 'smoke', phase: p * 2.1 + idx * 1.3 });
      }
    });
  } else if (building.typeId === 'solar_plant') {
    // Rows of realistic angled solar photovoltaic arrays
    const rows = 3;
    const cols = 3;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = ((c + 0.5) / cols - 0.5) * (bw - 0.5);
        const pz = ((r + 0.5) / rows - 0.5) * (bd - 0.8);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.15, 6), IRON_MAT);
        post.position.set(px, 0.75, pz);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.45), tex.mats.solarPanel);
        panel.position.set(px, 1.38, pz);
        panel.rotation.x = 0.42;
        addShadow(panel);
        root.add(post, panel);
      }
    }
    // Crisp white electrical inverter substation + green power beacon
    const sub = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 1.2), tex.mats.whiteSteel);
    sub.position.set(-bw * 0.36, 1.0, -bd * 0.36);
    addShadow(sub);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 10),
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 1.3,
      }),
    );
    beacon.position.set(-bw * 0.36, 1.98, -bd * 0.36);
    animatedParts.push({ obj: beacon, kind: 'beacon', phase: 0 });
    root.add(sub, beacon);
  } else if (building.typeId === 'logistics_hub') {
    const hallH = 4.5 + (building.level - 1) * 0.7;
    const warehouse = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH, bd * 0.74), tex.mats.corrugatedSteel);
    warehouse.position.set(0, 0.22 + hallH / 2, -bd * 0.1);
    addShadow(warehouse);
    root.add(warehouse);

    // Orange logistics stripe
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(bw + 0.1, 0.48, bd * 0.76),
      new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.45 }),
    );
    band.position.set(0, 0.22 + hallH - 0.6, -bd * 0.1);
    root.add(band);

    // 2 Truck loading dock doors
    [-1.7, 1.7].forEach((dx) => {
      const dock = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.6, 0.18), IRON_MAT);
      dock.position.set(dx, 1.6, bd * 0.28);
      root.add(dock);
    });

    // Stacked shipping containers
    const cont1 = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.2, 1.1),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5, metalness: 0.4 }),
    );
    cont1.position.set(-1.8, 0.82, bd * 0.44);
    const cont2 = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.2, 1.1),
      new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.5, metalness: 0.4 }),
    );
    cont2.position.set(1.8, 0.82, bd * 0.44);
    root.add(addShadow(cont1), addShadow(cont2));
  }

  // =========================================================================
  // CIVIC PLAZA WITH FOUNTAIN, TREES & BENCHES
  // =========================================================================
  else if (building.typeId === 'plaza_park') {
    // Central carved stone tiered fountain
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.25, 0.55, 20), tex.mats.limestone);
    basin.position.set(0, 0.48, 0);
    addShadow(basin);
    const waterDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 1.85, 0.12, 20),
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        roughness: 0.08,
        metalness: 0.1,
        transmission: 0.65,
        transparent: true,
        opacity: 0.85,
      }),
    );
    waterDisc.position.set(0, 0.72, 0);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.7, 12), tex.mats.limestone);
    spire.position.set(0, 1.25, 0);
    const waterJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.95, 12),
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.65,
        roughness: 0.1,
      }),
    );
    waterJet.position.set(0, 2.45, 0);
    waterJet.rotation.x = Math.PI;
    animatedParts.push({ obj: waterJet, kind: 'fountain', phase: 0 });
    root.add(basin, waterDisc, addShadow(spire), waterJet);

    // 4 Corner Lush Trees
    [
      [-bw * 0.42, -bd * 0.36],
      [bw * 0.42, -bd * 0.36],
      [-bw * 0.42, bd * 0.36],
      [bw * 0.42, bd * 0.36],
    ].forEach(([tx, tz], i) => {
      const tree = createDetailedTree(0.95, i + 1);
      tree.position.set(tx, 0.22, tz);
      root.add(tree);
    });

    // Park benches facing fountain
    [-3.1, 3.1].forEach((bx) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 1.85), tex.mats.woodWarm);
      bench.position.set(bx, 0.46, 0);
      addShadow(bench);
      root.add(bench);
    });
  }

  // =========================================================================
  // EXPANDABLE ROAD TILE
  // =========================================================================
  else if (building.typeId === 'road_tile') {
    const road = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, 0.08, CELL_SIZE), tex.mats.asphalt);
    road.position.y = 0.04;
    road.receiveShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.09, 1.8),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 }),
    );
    stripe.position.y = 0.045;
    root.add(road, stripe);
  }

  // Tag every child mesh so raycaster identifies this building cleanly
  root.traverse((obj) => {
    obj.userData.entityType = 'building';
    obj.userData.buildingId = building.id;
  });

  return {
    buildingId: building.id,
    root,
    exteriorShell,
    interiorGroup,
    interiorLight,
    selectionOutline,
    animatedParts,
  };
}
