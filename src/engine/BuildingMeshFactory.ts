import * as THREE from 'three';
import { ArchElementItem, Building, FurnitureItem } from '../types/game';
import {
  BUILDING_CATALOG,
  CELL_SIZE,
  getBuildingWorldCenter,
  getHouseInteriorSize,
} from '../data/catalog';
import { TextureLibrary, createShopSignTexture, createSoftShadowTexture } from './textures';

export interface BuildingMeshHandle {
  buildingId: string;
  root: THREE.Group;
  exteriorShell: THREE.Group | null;
  interiorGroup: THREE.Group | null;
  secondFloorGroup: THREE.Group | null;
  interiorLight: THREE.PointLight | null;
  lampLights: Array<{ light: THREE.PointLight; bulbMat: THREE.MeshStandardMaterial; floor: 0 | 1 }>;
  alwaysShowInterior: boolean;
  selectionOutline: THREE.Mesh;
  animatedParts: Array<{
    obj: THREE.Object3D;
    kind: 'smoke' | 'fountain' | 'beacon' | 'flame' | 'rotor';
    phase: number;
    baseY?: number;
  }>;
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
// Cached shared materials across furniture, walls & gardens (cuts WebGL shader compiles & GC overhead!)
const FABRIC_BLUE_MAT = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.88 });
const FABRIC_WARM_MAT = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.88 });
const CERAMIC_MAT = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.08 });
const CHROME_MAT = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.2, metalness: 0.85 });
const BRASS_MAT = new THREE.MeshStandardMaterial({ color: '#d4a038', roughness: 0.25, metalness: 0.85 });
const HEDGE_MAT = new THREE.MeshStandardMaterial({ color: '#2f6d34', roughness: 0.88 });

function addShadow(mesh: THREE.Object3D, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/** Creates detailed 3D furniture inside residential buildings */
function buildFurnitureMesh(
  item: FurnitureItem,
  buildingId: string,
  tex: TextureLibrary,
  animatedParts: BuildingMeshHandle['animatedParts'],
  lampLights?: BuildingMeshHandle['lampLights'],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(item.localX, 0.24, item.localZ);
  g.rotation.y = item.rotation;

  const woodMat = tex.mats.woodWarm;
  const fabricBlue = FABRIC_BLUE_MAT;
  const fabricWarm = FABRIC_WARM_MAT;
  const ceramicMat = CERAMIC_MAT;
  const chromeMat = CHROME_MAT;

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
      base.position.set(0, 0.24, -0.32);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.52, 0.22), fabricWarm);
      back.position.set(0, 0.58, -0.66);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 0.9), fabricWarm);
      armL.position.set(-0.92, 0.44, -0.32);
      const armR = armL.clone();
      armR.position.x = 0.92;
      const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 0.52), woodMat);
      coffeeTable.position.set(0, 0.18, 0.5);
      g.add(addShadow(base), addShadow(back), addShadow(armL), addShadow(armR), addShadow(coffeeTable));
      break;
    }
    case 'kitchen': {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.85, 0.7), ceramicMat);
      counter.position.set(-0.38, 0.43, 0);
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(2.18, 0.08, 0.74),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.2 }),
      );
      top.position.set(-0.38, 0.88, 0);
      const stove = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.52), IRON_MAT);
      stove.position.set(-0.78, 0.93, 0);
      const sink = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.44), chromeMat);
      sink.position.set(0.06, 0.93, 0);
      const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.82, 0.72), chromeMat);
      fridge.position.set(1.08, 0.91, 0);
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
    case 'crib': {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 0.72), ceramicMat);
      base.position.y = 0.25;
      const mattress = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.14, 0.64),
        new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.9 }),
      );
      mattress.position.y = 0.42;
      const railMat = woodMat;
      [-0.52, 0.52].forEach((rx) => {
        const end = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.72), railMat);
        end.position.set(rx, 0.55, 0);
        g.add(addShadow(end));
      });
      [-0.34, 0.34].forEach((rz) => {
        const barTop = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 0.06), railMat);
        barTop.position.set(0, 0.92, rz);
        g.add(barTop);
        for (let b = -4; b <= 4; b++) {
          const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.52, 6), ceramicMat);
          slat.position.set(b * 0.11, 0.65, rz);
          g.add(slat);
        }
      });
      g.add(addShadow(base), mattress);
      break;
    }
    case 'coffee_bar': {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.86, 0.62), woodMat);
      stand.position.y = 0.43;
      const machine = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.38), chromeMat);
      machine.position.set(-0.18, 1.08, 0);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 8), ceramicMat);
      cup.position.set(0.28, 0.91, 0.08);
      g.add(addShadow(stand), addShadow(machine), cup);
      break;
    }
    case 'jacuzzi': {
      const tub = new THREE.Mesh(
        new THREE.BoxGeometry(2.15, 0.78, 2.0),
        new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45 }),
      );
      tub.position.y = 0.39;
      const rim = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.1, 2.08), ceramicMat);
      rim.position.y = 0.78;
      const water = new THREE.Mesh(
        new THREE.BoxGeometry(1.88, 0.12, 1.72),
        new THREE.MeshPhysicalMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.35,
          roughness: 0.08,
          transparent: true,
          opacity: 0.85,
        }),
      );
      water.position.y = 0.76;
      g.add(addShadow(tub), rim, water);
      break;
    }
    case 'gaming_pc': {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.72, 0.72), IRON_MAT);
      desk.position.set(0, 0.36, -0.24);
      const monitorMat = new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#a855f7',
        emissiveIntensity: 0.7,
        roughness: 0.12,
      });
      const mon1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 0.06), monitorMat);
      mon1.position.set(-0.36, 1.08, -0.38);
      mon1.rotation.y = 0.18;
      const mon2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 0.06), monitorMat);
      mon2.position.set(0.36, 1.08, -0.38);
      mon2.rotation.y = -0.18;
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.56, 0.5),
        new THREE.MeshStandardMaterial({ color: '#1e1b4b', emissive: '#ec4899', emissiveIntensity: 0.4 }),
      );
      tower.position.set(0.76, 1.0, -0.24);
      const chair = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.92, 0.55),
        new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 0.65 }),
      );
      chair.position.set(0, 0.5, 0.34);
      g.add(addShadow(desk), mon1, mon2, tower, addShadow(chair));
      break;
    }
    case 'easel': {
      const legMat = woodMat;
      const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.75, 0.07), legMat);
      backLeg.position.set(0, 0.85, -0.35);
      backLeg.rotation.x = 0.32;
      const frontL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.75, 0.07), legMat);
      frontL.position.set(-0.34, 0.85, 0.1);
      frontL.rotation.x = -0.15;
      const frontR = frontL.clone();
      frontR.position.x = 0.34;
      const canvas = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.78, 0.05),
        new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.9 }),
      );
      canvas.position.set(0, 1.25, 0.08);
      canvas.rotation.x = -0.15;
      const artAccent = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.35, 0.06),
        new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.7 }),
      );
      artAccent.position.set(0, 1.32, 0.09);
      artAccent.rotation.x = -0.15;
      g.add(backLeg, frontL, frontR, addShadow(canvas), artAccent);
      break;
    }
    case 'guitar': {
      const amp = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.58, 0.36), IRON_MAT);
      amp.position.set(-0.35, 0.29, 0);
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.26, 0.12, 14),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.4 }),
      );
      body.rotation.x = Math.PI / 2;
      body.position.set(0.26, 0.44, 0);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.05), woodMat);
      neck.position.set(0.26, 0.96, 0);
      g.add(addShadow(amp), addShadow(body), neck);
      break;
    }
    case 'treadmill': {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 1.85), IRON_MAT);
      belt.position.set(0, 0.1, 0);
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 8), chromeMat);
      postL.position.set(-0.38, 0.72, -0.74);
      const postR = postL.clone();
      postR.position.x = 0.38;
      const consoleBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.26, 0.32),
        new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#10b981', emissiveIntensity: 0.45 }),
      );
      consoleBox.position.set(0, 1.32, -0.74);
      consoleBox.rotation.x = 0.35;
      g.add(addShadow(belt), postL, postR, consoleBox);
      break;
    }
    case 'workbench': {
      // Heavy timber tabletop + industrial steel legs + pegboard + red toolbox + vise!
      const tabletop = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.1, 0.76), woodMat);
      tabletop.position.set(0, 0.86, 0);
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.64), woodMat);
      shelf.position.set(0, 0.28, 0);
      g.add(addShadow(tabletop), addShadow(shelf));
      [
        [-0.76, -0.32],
        [0.76, -0.32],
        [-0.76, 0.32],
        [0.76, 0.32],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.08), IRON_MAT);
        leg.position.set(lx, 0.43, lz);
        g.add(addShadow(leg));
      });
      // Back tool pegboard
      const pegboard = new THREE.Mesh(
        new THREE.BoxGeometry(1.66, 0.78, 0.06),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75, metalness: 0.35 }),
      );
      pegboard.position.set(0, 1.3, -0.35);
      // Red steel toolbox on top left
      const toolbox = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.24, 0.26),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.55 }),
      );
      toolbox.position.set(-0.5, 1.03, -0.14);
      // Bench vise on front-right corner
      const vise = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.18, 0.24),
        new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4, metalness: 0.75 }),
      );
      vise.position.set(0.54, 0.99, 0.22);
      // Hanging tools on pegboard + warm desk lamp
      [-0.35, -0.12, 0.12, 0.35].forEach((tx, idx) => {
        const tool = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, idx % 2 === 0 ? 0.32 : 0.24, 0.04),
          idx === 1 ? new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 }) : chromeMat,
        );
        tool.position.set(tx, 1.34, -0.3);
        g.add(tool);
      });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), WARM_GLOW_MAT);
      lamp.position.set(0.66, 1.56, -0.24);
      g.add(addShadow(pegboard), addShadow(toolbox), addShadow(vise), lamp);
      break;
    }
    case 'fireplace': {
      const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 0.72), tex.mats.limestone);
      hearth.position.y = 0.72;
      const mantle = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.84), woodMat);
      mantle.position.y = 1.48;
      const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.46), IRON_MAT);
      firebox.position.set(0, 0.44, 0.16);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.56, 8),
        new THREE.MeshStandardMaterial({
          color: '#fb923c',
          emissive: '#f97316',
          emissiveIntensity: 2.2,
          roughness: 0.2,
        }),
      );
      flame.position.set(0, 0.42, 0.24);
      animatedParts.push({ obj: flame, kind: 'flame', phase: Math.random() * 6 });
      g.add(addShadow(hearth), addShadow(mantle), firebox, flame);
      break;
    }
    case 'floor_lamp': {
      const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a038', roughness: 0.26, metalness: 0.82 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.06, 14), brassMat);
      base.position.y = 0.03;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.62, 10), brassMat);
      pole.position.y = 0.84;
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#ffb84d',
        emissiveIntensity: 1.4,
        roughness: 0.35,
      });
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.36, 14, 1, true), bulbMat);
      shade.material.side = THREE.DoubleSide;
      shade.position.y = 1.66;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), bulbMat);
      bulb.position.y = 1.62;
      g.add(addShadow(base), addShadow(pole), shade, bulb);
      if (lampLights && lampLights.length < 3) {
        const pl = new THREE.PointLight('#ffcf7c', 0, 11, 1.5);
        pl.position.set(0, 1.72, 0);
        g.add(pl);
        lampLights.push({ light: pl, bulbMat, floor: item.floor ?? 0 });
      }
      break;
    }
    case 'ceiling_lamp': {
      const brassMat = new THREE.MeshStandardMaterial({ color: '#c99b3b', roughness: 0.24, metalness: 0.86 });
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.65, 8), IRON_MAT);
      cord.position.y = 2.24;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 8, 18), brassMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.92;
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fffbeb',
        emissive: '#ffc46b',
        emissiveIntensity: 1.65,
        roughness: 0.2,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), bulbMat);
      dome.position.y = 1.92;
      // Subtle floor medallion marking spot cleanly for clicking/moving
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.24, 16),
        new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = 0.02;
      g.add(cord, ring, dome, marker);
      if (lampLights && lampLights.length < 3) {
        const pl = new THREE.PointLight('#ffd691', 0, 14, 1.4);
        pl.position.set(0, 1.85, 0);
        g.add(pl);
        lampLights.push({ light: pl, bulbMat, floor: item.floor ?? 0 });
      }
      break;
    }
  }

  g.traverse((child) => {
    child.userData.entityType = 'furniture';
    child.userData.buildingId = buildingId;
    child.userData.furnitureId = item.id;
    child.userData.furnitureType = item.type;
  });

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

  // Panoramic transparent shop glass (so Baskis inside are clearly visible!)
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.95, 2.55, 0.08), tex.mats.shopGlass);
  glass.position.set(0, 1.48, frontZ + 0.04);
  group.add(glass);

  // Dark metal storefront mullions + open archway door framing
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(width - 0.7, 0.22, 0.22), IRON_MAT);
  frameTop.position.set(0, 2.82, frontZ + 0.08);
  const doorPostL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.45, 0.18), IRON_MAT);
  doorPostL.position.set(-0.62, 1.42, frontZ + 0.08);
  const doorPostR = doorPostL.clone();
  doorPostR.position.x = 0.62;
  group.add(frameTop, doorPostL, doorPostR);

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

let sharedTreeAoMat: THREE.MeshBasicMaterial | null = null;
function getTreeAoMat(): THREE.MeshBasicMaterial {
  if (!sharedTreeAoMat) {
    sharedTreeAoMat = new THREE.MeshBasicMaterial({
      map: createSoftShadowTexture(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
  }
  return sharedTreeAoMat;
}

/** Builds detailed 3D custom interior architectural elements (walls, doors, windows, arches, pillars) */
function buildArchElementMesh(
  el: ArchElementItem,
  buildingId: string,
  tex: TextureLibrary,
  customWallMat?: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(el.localX, 0.24, el.localZ);
  g.rotation.y = el.rotation;

  const h = 2.55;
  const w = 2.04; // slight 0.04m seam overlap so flush outer-wall & wall-to-wall joints seal with zero cracks!
  const t = 0.22;
  const wallMat = customWallMat ?? tex.mats.plasterCream;
  const woodMat = tex.mats.woodWarm;
  const stoneMat = tex.mats.limestone;
  const brassMat = BRASS_MAT;

  if (el.kind === 'wall') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wallMat);
    body.position.y = h / 2;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.16, t + 0.04), woodMat);
    base.position.y = 0.08;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.1, t + 0.04), WHITE_TRIM_MAT);
    crown.position.y = h - 0.05;
    g.add(addShadow(body), base, crown);
  } else if (el.kind === 'door') {
    const sideW = 0.44;
    const doorH = 2.02;
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, t), wallMat);
    leftPost.position.set(-w / 2 + sideW / 2, h / 2, 0);
    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, t), wallMat);
    rightPost.position.set(w / 2 - sideW / 2, h / 2, 0);
    const header = new THREE.Mesh(new THREE.BoxGeometry(w - sideW * 2, h - doorH, t), wallMat);
    header.position.set(0, doorH + (h - doorH) / 2, 0);
    // Oak frame around doorway
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.08, doorH, t + 0.04), woodMat);
    frameL.position.set(-w / 2 + sideW, doorH / 2, 0);
    const frameR = frameL.clone();
    frameR.position.x = w / 2 - sideW;
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(w - sideW * 2 + 0.12, 0.09, t + 0.05), woodMat);
    frameTop.position.set(0, doorH, 0);
    // Hinged door leaf slightly ajar with brass knob
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-w / 2 + sideW + 0.04, 0, 0);
    doorPivot.rotation.y = 0.55;
    const doorW = w - sideW * 2 - 0.08;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH - 0.06, 0.06), woodMat);
    leaf.position.set(doorW / 2, (doorH - 0.06) / 2, 0);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), brassMat);
    knob.position.set(doorW - 0.14, 0.96, 0.06);
    doorPivot.add(addShadow(leaf), knob);
    g.add(addShadow(leftPost), addShadow(rightPost), addShadow(header), frameL, frameR, frameTop, doorPivot);
  } else if (el.kind === 'window') {
    const sideW = 0.36;
    const sillH = 0.88;
    const topH = 0.44;
    const winH = h - sillH - topH;
    const winW = w - sideW * 2;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, sillH, t), wallMat);
    lower.position.y = sillH / 2;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.15, t + 0.04), woodMat);
    base.position.y = 0.075;
    const leftP = new THREE.Mesh(new THREE.BoxGeometry(sideW, winH, t), wallMat);
    leftP.position.set(-w / 2 + sideW / 2, sillH + winH / 2, 0);
    const rightP = new THREE.Mesh(new THREE.BoxGeometry(sideW, winH, t), wallMat);
    rightP.position.set(w / 2 - sideW / 2, sillH + winH / 2, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, topH, t), wallMat);
    upper.position.y = h - topH / 2;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.14, 0.07, t + 0.1), woodMat);
    sill.position.set(0, sillH, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.05), tex.mats.shopGlass);
    glass.position.set(0, sillH + winH / 2, 0);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH, 0.08), woodMat);
    mullionV.position.set(0, sillH + winH / 2, 0);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.05, 0.08), woodMat);
    mullionH.position.set(0, sillH + winH * 0.55, 0);
    g.add(addShadow(lower), base, addShadow(leftP), addShadow(rightP), addShadow(upper), sill, glass, mullionV, mullionH);
  } else if (el.kind === 'arch') {
    const colW = 0.34;
    const leftCol = new THREE.Mesh(new THREE.BoxGeometry(colW, h, t + 0.02), stoneMat);
    leftCol.position.set(-w / 2 + colW / 2, h / 2, 0);
    const rightCol = new THREE.Mesh(new THREE.BoxGeometry(colW, h, t + 0.02), stoneMat);
    rightCol.position.set(w / 2 - colW / 2, h / 2, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, t + 0.04), wallMat);
    lintel.position.set(0, h - 0.21, 0);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.08, t + 0.08), WHITE_TRIM_MAT);
    trim.position.set(0, h - 0.44, 0);
    g.add(addShadow(leftCol), addShadow(rightCol), addShadow(lintel), trim);
  } else if (el.kind === 'pillar') {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.36, h, 0.36), stoneMat);
    shaft.position.y = h / 2;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.46), WHITE_TRIM_MAT);
    base.position.y = 0.09;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.46), WHITE_TRIM_MAT);
    cap.position.y = h - 0.08;
    g.add(addShadow(shaft), base, cap);
  }

  g.traverse((obj) => {
    obj.userData = { entityType: 'arch', buildingId, elementId: el.id };
  });
  return g;
}

/** Builds a detailed multi-tone organic Basque tree (broadleaf oak or slender cypress) with ground contact AO */
export function createDetailedTree(scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5a3d2e', roughness: 0.94 });

  // Soft contact AO disc grounding the tree naturally onto grass/cobble
  const aoDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.2 * scale, 3.2 * scale), getTreeAoMat());
  aoDisc.rotation.x = -Math.PI / 2;
  aoDisc.position.y = 0.03;
  g.add(aoDisc);

  const isCypress = seed % 5 === 4;
  if (isCypress) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * scale, 0.2 * scale, 1.4 * scale, 8), trunkMat);
    trunk.position.y = 0.7 * scale;
    addShadow(trunk);
    g.add(trunk);

    const deepMat = new THREE.MeshStandardMaterial({ color: '#1f4d2e', roughness: 0.88 });
    const tipMat = new THREE.MeshStandardMaterial({ color: '#2d6a3e', roughness: 0.84 });
    const tiers: Array<[number, number, number]> = [
      [1.8, 0.72, 1.7],
      [2.85, 0.58, 1.65],
      [3.85, 0.42, 1.5],
      [4.65, 0.25, 1.15],
    ];
    tiers.forEach(([py, rad, h], i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rad * scale, h * scale, 9), i >= 2 ? tipMat : deepMat);
      cone.position.y = py * scale;
      addShadow(cone);
      g.add(cone);
    });
    return g;
  }

  const deepPalette = ['#235431', '#2c6338', '#1e4a2b', '#326d3c'];
  const sunPalette = ['#3f8648', '#4d9650', '#387a42', '#5aa054'];
  const lowerMat = new THREE.MeshStandardMaterial({
    color: deepPalette[seed % deepPalette.length],
    roughness: 0.88,
  });
  const upperMat = new THREE.MeshStandardMaterial({
    color: sunPalette[seed % sunPalette.length],
    roughness: 0.82,
  });

  // Slightly flared organic trunk + subtle Y-fork branches
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.25 * scale, 1.9 * scale, 9), trunkMat);
  trunk.position.y = 0.95 * scale;
  addShadow(trunk);
  g.add(trunk);

  const branchL = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.09 * scale, 0.9 * scale, 6), trunkMat);
  branchL.position.set(-0.28 * scale, 1.85 * scale, 0.1 * scale);
  branchL.rotation.z = 0.55;
  const branchR = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.09 * scale, 0.85 * scale, 6), trunkMat);
  branchR.position.set(0.28 * scale, 1.8 * scale, -0.1 * scale);
  branchR.rotation.z = -0.52;
  g.add(branchL, branchR);

  const puffs: Array<[number, number, number, number, boolean]> = [
    [0, 2.35, 0, 1.05, false],
    [0.68, 2.08, 0.36, 0.78, false],
    [-0.64, 2.12, -0.32, 0.82, false],
    [-0.36, 2.15, 0.52, 0.72, false],
    [0.32, 2.86, -0.3, 0.78, true],
    [-0.28, 2.82, 0.38, 0.74, true],
    [0.04, 3.12, 0.04, 0.66, true],
  ];
  for (const [px, py, pz, r, isUpper] of puffs) {
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r * scale, 1),
      isUpper ? upperMat : lowerMat,
    );
    foliage.position.set(px * scale, py * scale, pz * scale);
    foliage.scale.set(1.08, 0.84, 1.08);
    addShadow(foliage);
    g.add(foliage);
  }
  return g;
}

export interface RoadNeighborContext {
  hasRoadAt: (gx: number, gz: number) => boolean;
}

/** Main entry point: creates the full 3D visual assembly for any Building in the catalog */
export function createBuildingMesh(
  building: Building,
  tex: TextureLibrary,
  roadCtx?: RoadNeighborContext,
): BuildingMeshHandle {
  const def = BUILDING_CATALOG[building.typeId];
  const worldW = def.widthCells * CELL_SIZE;
  const worldD = def.depthCells * CELL_SIZE;
  const center = getBuildingWorldCenter(building.gx, building.gz, def.widthCells, def.depthCells, building.rotation);

  const root = new THREE.Group();
  root.position.set(center.x, 0, center.z);
  // Keep road_tile world-aligned so auto-tiling matches cardinal N/S/E/W neighbors cleanly!
  root.rotation.y = building.typeId === 'road_tile' ? 0 : (building.rotation * Math.PI) / 2;

  const animatedParts: BuildingMeshHandle['animatedParts'] = [];

  // Subtle ambient-occlusion contact shadow skirt grounding every building naturally onto the terrain
  if (building.typeId !== 'road_tile' && building.typeId !== 'plaza_park') {
    const aoSkirt = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW + 1.4, worldD + 1.4),
      getTreeAoMat(),
    );
    aoSkirt.rotation.x = -Math.PI / 2;
    aoSkirt.position.y = 0.025;
    root.add(aoSkirt);
  }

  // Helper to attach cozy animated rising smoke puffs to any house chimney or industrial stack
  const addChimneySmoke = (parent: THREE.Object3D, x: number, baseY: number, z: number, dark = false) => {
    for (let i = 0; i < 3; i++) {
      const puffMat = new THREE.MeshStandardMaterial({
        color: dark ? '#94a3b8' : '#e2e8f0',
        roughness: 0.95,
        transparent: true,
        opacity: dark ? 0.42 : 0.34,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(dark ? 0.34 : 0.24, 0), puffMat);
      puff.position.set(x, baseY + i * 0.65, z);
      parent.add(puff);
      animatedParts.push({ obj: puff, kind: 'smoke', phase: i * 1.0, baseY });
    }
  };
  let exteriorShell: THREE.Group | null = null;
  let interiorGroup: THREE.Group | null = null;
  let secondFloorGroup: THREE.Group | null = null;
  let interiorLight: THREE.PointLight | null = null;
  const lampLights: BuildingMeshHandle['lampLights'] = [];
  let alwaysShowInterior = false;

  // Ground sidewalk / stone plinth (residential gets a lush private garden yard instead!)
  if (building.typeId !== 'road_tile' && def.category !== 'residential') {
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
    Math.max(worldW, worldD) * 0.54,
    Math.max(worldW, worldD) * 0.58,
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
  // RESIDENTIAL BUILDINGS (PRIVATE GARDEN PLOT + EXPANDABLE HOUSE & INTERIOR!)
  // =========================================================================
  if (def.category === 'residential') {
    const { innerW, innerD, gardenMarginX, gardenMarginZ, expansionLevel } = getHouseInteriorSize(building);

    // 0) Private Landscaped Garden Yard filling the full plot (worldW x worldD)
    //    Remains visible in BOTH exterior and interior modes so expansions visibly grow into the garden!
    const gardenGroup = new THREE.Group();

    // Stone sidewalk curb framing the residential lot
    const lotCurb = new THREE.Mesh(
      new THREE.BoxGeometry(worldW - 0.08, 0.12, worldD - 0.08),
      tex.mats.cobble,
    );
    lotCurb.position.y = 0.06;
    addShadow(lotCurb, false, true);
    gardenGroup.add(lotCurb);

    // Manicured green private garden lawn inside the curb
    const lawnMat = new THREE.MeshStandardMaterial({
      color: '#4f8f47',
      roughness: 0.92,
      metalness: 0.0,
    });
    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(worldW - 0.52, 0.15, worldD - 0.52),
      lawnMat,
    );
    lawn.position.y = 0.085;
    addShadow(lawn, false, true);
    gardenGroup.add(lawn);

    // Stone patio foundation directly underneath the current house walls (grows with expansion!)
    const housePatio = new THREE.Mesh(
      new THREE.BoxGeometry(innerW + 0.5, 0.22, innerD + 0.5),
      tex.mats.cobble,
    );
    housePatio.position.y = 0.11;
    addShadow(housePatio, false, true);
    gardenGroup.add(housePatio);

    // Cobblestone entrance walkway from the front door straight out to the front garden gate
    const pathLen = Math.max(0.45, worldD / 2 - innerD / 2);
    const frontPath = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.18, pathLen + 0.2),
      tex.mats.cobble,
    );
    frontPath.position.set(0, 0.1, innerD / 2 + pathLen / 2);
    addShadow(frontPath, false, true);
    gardenGroup.add(frontPath);

    // Low charming stone-and-hedge garden perimeter fence with open front gate (never touches road!)
    const hedgeMat = HEDGE_MAT;
    const postMat = tex.mats.limestone;
    const fHalfW = worldW / 2 - 0.22;
    const fHalfD = worldD / 2 - 0.22;
    const fenceH = 0.52;

    // Back, Left & Right hedges
    const backHedge = new THREE.Mesh(new THREE.BoxGeometry(worldW - 0.6, fenceH, 0.26), hedgeMat);
    backHedge.position.set(0, 0.12 + fenceH / 2, -fHalfD);
    const leftHedge = new THREE.Mesh(new THREE.BoxGeometry(0.26, fenceH, worldD - 0.6), hedgeMat);
    leftHedge.position.set(-fHalfW, 0.12 + fenceH / 2, 0);
    const rightHedge = new THREE.Mesh(new THREE.BoxGeometry(0.26, fenceH, worldD - 0.6), hedgeMat);
    rightHedge.position.set(fHalfW, 0.12 + fenceH / 2, 0);
    gardenGroup.add(addShadow(backHedge), addShadow(leftHedge), addShadow(rightHedge));

    // Front hedges split left & right around the 2.3m entrance gate!
    const gateHalf = 1.15;
    const frontSegLen = Math.max(0.6, fHalfW - gateHalf - 0.12);
    [-1, 1].forEach((side) => {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(frontSegLen, fenceH, 0.26), hedgeMat);
      seg.position.set(side * (gateHalf + frontSegLen / 2 + 0.08), 0.12 + fenceH / 2, fHalfD);
      const gatePost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.82, 0.28), postMat);
      gatePost.position.set(side * (gateHalf + 0.08), 0.52, fHalfD);
      gardenGroup.add(addShadow(seg), addShadow(gatePost));
    });

    // Corner limestone pillars
    [
      [-fHalfW, -fHalfD],
      [fHalfW, -fHalfD],
      [-fHalfW, fHalfD],
      [fHalfW, fHalfD],
    ].forEach(([cx, cz]) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.78, 0.3), postMat);
      pillar.position.set(cx, 0.5, cz);
      gardenGroup.add(addShadow(pillar));
    });

    // Garden greenery & flower beds in the yard margins (auto-cleared cleanly as house expands!)
    if (gardenMarginX >= 1.4 && gardenMarginZ >= 1.4) {
      const flowerColors = ['#e11d48', '#f59e0b', '#a855f7', '#ec4899'];
      const shrubSpots: Array<[number, number, number]> = [
        [-fHalfW + 0.9, -fHalfD + 0.9, 0],
        [fHalfW - 0.9, -fHalfD + 0.9, 1],
        [-fHalfW + 0.95, fHalfD - 0.9, 2],
        [fHalfW - 0.95, fHalfD - 0.9, 3],
      ];
      for (const [sx, sz, idx] of shrubSpots) {
        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.46, 1),
          new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? '#2e7d32' : '#388e3c', roughness: 0.86 }),
        );
        bush.position.set(sx, 0.48, sz);
        const blossom = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.22, 0),
          new THREE.MeshStandardMaterial({ color: flowerColors[idx], roughness: 0.75 }),
        );
        blossom.position.set(sx + 0.14, 0.72, sz + 0.1);
        gardenGroup.add(addShadow(bush), blossom);
      }

      // Small ornamental tree in a back corner when plenty of garden margin remains (Level 0–1)
      if (gardenMarginX >= 1.8 && gardenMarginZ >= 1.8) {
        const yardTree = createDetailedTree(0.62, Math.abs(building.gx * 7 + building.gz));
        yardTree.position.set(-fHalfW + 1.15, 0.15, -fHalfD + 1.15);
        gardenGroup.add(yardTree);
      }
    }

    root.add(gardenGroup);

    // 1) Cutaway Interior Group (grows dynamically inside the garden with house expansions!)
    interiorGroup = new THREE.Group();

    const floorMat = tex.mats.floorMats[building.floorMaterial ?? 'parquet'] ?? tex.mats.woodFloor;
    const wallMat = tex.mats.wallMats[building.wallPaint ?? 'crema'] ?? tex.mats.plasterCream;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.16, 0.08, innerD - 0.16), floorMat);
    floor.position.y = 0.24;
    floor.receiveShadow = true;
    interiorGroup.add(floor);

    // Back & Left full interior walls, Front & Right low cutaway walls so camera sees right inside
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.12, 2.35, 0.16), wallMat);
    backWall.position.set(0, 1.4, -(innerD / 2 - 0.14));
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, innerD - 0.12), wallMat);
    leftWall.position.set(-(innerW / 2 - 0.14), 1.4, 0);
    const frontLow = new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.12, 0.42, 0.14), wallMat);
    frontLow.position.set(0, 0.44, innerD / 2 - 0.14);
    const rightLow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, innerD - 0.12), wallMat);
    rightLow.position.set(innerW / 2 - 0.14, 0.44, 0);
    interiorGroup.add(addShadow(backWall), addShadow(leftWall), frontLow, rightLow);

    // Cozy rug(s) scaled with the house expansion
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(2.6 + expansionLevel * 0.45, 0.03, 1.9 + expansionLevel * 0.3),
      new THREE.MeshStandardMaterial({ color: '#9f1239', roughness: 0.95 }),
    );
    rug.position.set(0, 0.29, 0.2);
    interiorGroup.add(rug);

    if (expansionLevel >= 2) {
      const loungeRug = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 0.03, 1.9),
        new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.95 }),
      );
      loungeRug.position.set(innerW * 0.25, 0.29, -innerD * 0.18);
      interiorGroup.add(loungeRug);
    }

    // Ground-floor (floor === 0) interactive furniture & custom architecture
    for (const item of building.furniture) {
      if ((item.floor ?? 0) !== 0) continue;
      interiorGroup.add(buildFurnitureMesh(item, building.id, tex, animatedParts, lampLights));
    }
    for (const archEl of building.archElements ?? []) {
      if ((archEl.floor ?? 0) !== 0) continue;
      interiorGroup.add(buildArchElementMesh(archEl, building.id, tex, wallMat));
    }

    // Oak Staircase + Walkable 2nd Floor when built on an owned home!
    if (building.hasSecondFloor) {
      const stairX = innerW / 2 - 1.35;
      const stairZ = -innerD / 2 + 1.95;
      const steps = 11;
      for (let s = 0; s < steps; s++) {
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.28), tex.mats.woodWarm);
        stepMesh.position.set(stairX, 0.36 + s * 0.24, stairZ + 1.25 - s * 0.24);
        interiorGroup.add(addShadow(stepMesh));
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 3.05), tex.mats.woodWarm);
      rail.position.set(stairX - 0.56, 2.15, stairZ);
      rail.rotation.x = 0.72;
      interiorGroup.add(rail);

      // 2nd Floor Cutaway Group (elevated at y = 2.86m, toggled cleanly in WorldEngine!)
      secondFloorGroup = new THREE.Group();
      secondFloorGroup.position.y = 2.86;
      const f2Slab = new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.16, 0.12, innerD - 0.16), floorMat);
      f2Slab.position.y = 0.22;
      f2Slab.receiveShadow = true;
      secondFloorGroup.add(f2Slab);

      const f2Back = new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.12, 2.35, 0.16), wallMat);
      f2Back.position.set(0, 1.4, -(innerD / 2 - 0.14));
      const f2Left = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, innerD - 0.12), wallMat);
      f2Left.position.set(-(innerW / 2 - 0.14), 1.4, 0);
      const f2FrontLow = new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.12, 0.42, 0.14), wallMat);
      f2FrontLow.position.set(0, 0.44, innerD / 2 - 0.14);
      const f2RightLow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, innerD - 0.12), wallMat);
      f2RightLow.position.set(innerW / 2 - 0.14, 0.44, 0);
      secondFloorGroup.add(addShadow(f2Back), addShadow(f2Left), f2FrontLow, f2RightLow);

      // Stairwell wooden safety balustrade on 2nd floor
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 2.8), tex.mats.woodWarm);
      guard.position.set(stairX - 0.62, 0.68, stairZ);
      secondFloorGroup.add(guard);

      for (const item of building.furniture) {
        if ((item.floor ?? 0) !== 1) continue;
        secondFloorGroup.add(buildFurnitureMesh(item, building.id, tex, animatedParts, lampLights));
      }
      for (const archEl of building.archElements ?? []) {
        if ((archEl.floor ?? 0) !== 1) continue;
        secondFloorGroup.add(buildArchElementMesh(archEl, building.id, tex, wallMat));
      }
      secondFloorGroup.visible = false;
      root.add(secondFloorGroup);
    }

    // Warm interior ceiling bounce light (scaled for expanded rooms)
    interiorLight = new THREE.PointLight('#ffe4b5', 0, 16 + expansionLevel * 5, 1.35);
    interiorLight.position.set(0, 4.2 + expansionLevel * 0.4, 0);
    interiorGroup.add(interiorLight);
    root.add(interiorGroup);

    // 2) Exterior Architectural Shell — matches innerW x innerD so the 3D house
    //    physically expands into its private garden without ever touching the sidewalk/road!
    exteriorShell = new THREE.Group();
    const houseW = innerW;
    const houseD = innerD;
    const extraFloors = building.level - 1 + (expansionLevel >= 2 ? 1 : 0);
    const frontWinCols = houseW >= 10.5 ? 3 : 2;
    const sideWinCols = houseD >= 9.2 ? 3 : 2;

    if (building.typeId === 'basque_townhouse') {
      const stories = 2 + extraFloors;
      const storyH = 2.85;
      const totalH = stories * storyH;
      const body = new THREE.Mesh(new THREE.BoxGeometry(houseW, totalH, houseD), tex.mats.limestone);
      body.position.y = 0.22 + totalH / 2;
      addShadow(body);
      exteriorShell.add(body);

      const baseBand = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.16, 0.9, houseD + 0.16), tex.mats.darkConcrete);
      baseBand.position.y = 0.65;
      exteriorShell.add(baseBand);

      const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.25, 0.18), tex.mats.woodWarm);
      door.position.set(0, 1.35, houseD / 2 + 0.04);
      exteriorShell.add(door);

      addFacadeWindows(exteriorShell, tex, {
        width: houseW,
        depth: houseD,
        floors: stories,
        startY: 0.22,
        floorHeight: storyH,
        colsFront: frontWinCols,
        colsSide: sideWinCols,
        withBalconies: true,
      });
      addPitchedRoof(exteriorShell, tex.mats.roofTerracotta, houseW, houseD, 0.22 + totalH, 2.2);
    } else if (building.typeId === 'apartment_block') {
      const stories = 3 + extraFloors;
      const storyH = 2.75;
      const totalH = stories * storyH;

      const groundH = 3.1;
      const groundMesh = new THREE.Mesh(new THREE.BoxGeometry(houseW, groundH, houseD), tex.mats.limestone);
      groundMesh.position.y = 0.22 + groundH / 2;
      const upperH = totalH - groundH;
      const upperMesh = new THREE.Mesh(new THREE.BoxGeometry(houseW, upperH, houseD), tex.mats.brick);
      upperMesh.position.y = 0.22 + groundH + upperH / 2;
      addShadow(groundMesh);
      addShadow(upperMesh);
      exteriorShell.add(groundMesh, upperMesh);

      const mirador = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, upperH - 0.5, 0.72),
        WHITE_TRIM_MAT,
      );
      mirador.position.set(0, 0.22 + groundH + upperH / 2, houseD / 2 + 0.34);
      addShadow(mirador);
      exteriorShell.add(mirador);

      const miradorGlass = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, upperH - 1.0, 0.1),
        tex.mats.windowGlass,
      );
      miradorGlass.position.set(0, 0.22 + groundH + upperH / 2, houseD / 2 + 0.72);
      exteriorShell.add(miradorGlass);

      const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.2), tex.mats.woodWarm);
      door.position.set(0, 1.42, houseD / 2 + 0.06);
      exteriorShell.add(door);

      addFacadeWindows(exteriorShell, tex, {
        width: houseW,
        depth: houseD,
        floors: stories - 1,
        startY: 0.22 + groundH,
        floorHeight: storyH,
        colsFront: Math.max(3, frontWinCols),
        colsSide: sideWinCols,
        withBalconies: true,
      });
      addPitchedRoof(exteriorShell, tex.mats.roofSlate, houseW, houseD, 0.22 + totalH, 2.0);
    } else if (building.typeId === 'modern_villa') {
      const stories = 2 + extraFloors;
      const floorH = 2.95;
      const totalH = stories * floorH;
      const mainVol = new THREE.Mesh(new THREE.BoxGeometry(houseW, totalH, houseD), tex.mats.plasterCream);
      mainVol.position.y = 0.22 + totalH / 2;
      addShadow(mainVol);
      exteriorShell.add(mainVol);

      const woodBand = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.45, 0.36, houseD + 0.45), tex.mats.woodWarm);
      woodBand.position.y = 0.22 + floorH;
      addShadow(woodBand);
      exteriorShell.add(woodBand);

      const glassWall = new THREE.Mesh(new THREE.BoxGeometry(houseW - 1.2, 2.3, 0.14), tex.mats.windowGlass);
      glassWall.position.set(0, 1.55, houseD / 2 + 0.04);
      exteriorShell.add(glassWall);

      const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(houseW - 1.4, 2.1, 0.14), tex.mats.windowGlass);
      upperGlass.position.set(0, 0.22 + floorH + 1.5, houseD / 2 + 0.04);
      exteriorShell.add(upperGlass);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.32, 0.32, houseD + 0.32), tex.mats.darkConcrete);
      roofCap.position.y = 0.22 + totalH + 0.16;
      exteriorShell.add(roofCap);

      const terraceGlass = new THREE.Mesh(new THREE.BoxGeometry(houseW - 0.3, 0.9, 0.08), tex.mats.shopGlass);
      terraceGlass.position.set(0, 0.22 + totalH + 0.72, houseD / 2 - 0.1);
      exteriorShell.add(terraceGlass);
    } else if (building.typeId === 'basque_caserio') {
      // Iconic Basque Baserri: limestone lower story + white plaster upper with dark red timber framing!
      const groundH = 2.95;
      const upperH = (1 + extraFloors) * 2.75;
      const totalH = groundH + upperH;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(houseW, groundH, houseD), tex.mats.limestone);
      lower.position.y = 0.22 + groundH / 2;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(houseW, upperH, houseD), tex.mats.plasterCream);
      upper.position.y = 0.22 + groundH + upperH / 2;
      addShadow(lower);
      addShadow(upper);
      exteriorShell.add(lower, upper);

      // Authentic red-mahogany Basque timber beam framing (entramado de madera)
      const timberMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.78 });
      const midBeam = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.2, 0.24, houseD + 0.2), timberMat);
      midBeam.position.y = 0.22 + groundH;
      exteriorShell.add(midBeam);
      for (let i = -2; i <= 2; i++) {
        const vx = (i / 2) * (houseW * 0.44);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, upperH, houseD + 0.16), timberMat);
        post.position.set(vx, 0.22 + groundH + upperH / 2, 0);
        exteriorShell.add(post);
      }
      // Grand arched timber entrance door
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.35, 0.22), timberMat);
      door.position.set(0, 1.4, houseD / 2 + 0.05);
      exteriorShell.add(door);

      addFacadeWindows(exteriorShell, tex, {
        width: houseW,
        depth: houseD,
        floors: 1 + extraFloors,
        startY: 0.22 + groundH,
        floorHeight: 2.75,
        colsFront: Math.max(3, frontWinCols),
        colsSide: sideWinCols,
        withBalconies: true,
      });
      addPitchedRoof(exteriorShell, tex.mats.roofTerracotta, houseW + 0.35, houseD + 0.35, 0.22 + totalH, 2.55);
    } else if (building.typeId === 'studio_loft') {
      // Trendy Bilbao Industrial Loft: red brick + dark steel mullions + rooftop glass skylight!
      const stories = 2 + extraFloors;
      const storyH = 2.9;
      const totalH = stories * storyH;
      const body = new THREE.Mesh(new THREE.BoxGeometry(houseW, totalH, houseD), tex.mats.brick);
      body.position.y = 0.22 + totalH / 2;
      addShadow(body);
      exteriorShell.add(body);

      const steelBand = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.22, 0.3, houseD + 0.22), IRON_MAT);
      steelBand.position.y = 0.22 + storyH;
      const roofRim = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.28, 0.36, houseD + 0.28), IRON_MAT);
      roofRim.position.y = 0.22 + totalH + 0.18;
      // Rooftop glowing loft skylight
      const skylight = new THREE.Mesh(new THREE.BoxGeometry(houseW * 0.54, 0.55, houseD * 0.48), tex.mats.shopGlass);
      skylight.position.set(0, 0.22 + totalH + 0.55, 0);
      const loftGlass = new THREE.Mesh(new THREE.BoxGeometry(houseW - 1.3, 2.3, 0.14), tex.mats.windowGlass);
      loftGlass.position.set(0, 1.5, houseD / 2 + 0.05);
      exteriorShell.add(steelBand, roofRim, addShadow(skylight), loftGlass);

      addFacadeWindows(exteriorShell, tex, {
        width: houseW,
        depth: houseD,
        floors: stories - 1,
        startY: 0.22 + storyH,
        floorHeight: storyH,
        colsFront: frontWinCols,
        colsSide: sideWinCols,
        withBalconies: false,
      });
    } else if (building.typeId === 'luxury_chalet') {
      // Grand Neguri Estate Mansion: limestone facade + portico pillars + mansard slate roof + garden pool!
      const stories = 2 + extraFloors;
      const storyH = 3.1;
      const totalH = stories * storyH;
      const body = new THREE.Mesh(new THREE.BoxGeometry(houseW, totalH, houseD), tex.mats.limestone);
      body.position.y = 0.22 + totalH / 2;
      addShadow(body);
      exteriorShell.add(body);

      // Classical entrance portico columns + pediment
      [-1.45, 1.45].forEach((cx) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.0, 12), WHITE_TRIM_MAT);
        col.position.set(cx, 1.72, houseD / 2 + 0.42);
        exteriorShell!.add(addShadow(col));
      });
      const porticoTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.32, 1.05), WHITE_TRIM_MAT);
      porticoTop.position.set(0, 3.25, houseD / 2 + 0.42);
      const grandDoor = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.45, 0.18), tex.mats.woodWarm);
      grandDoor.position.set(0, 1.45, houseD / 2 + 0.05);
      exteriorShell.add(addShadow(porticoTop), grandDoor);

      addFacadeWindows(exteriorShell, tex, {
        width: houseW,
        depth: houseD,
        floors: stories,
        startY: 0.22,
        floorHeight: storyH,
        colsFront: Math.max(3, frontWinCols),
        colsSide: Math.max(3, sideWinCols),
        withBalconies: true,
      });
      addPitchedRoof(exteriorShell, tex.mats.roofSlate, houseW + 0.25, houseD + 0.25, 0.22 + totalH, 2.75);

      // Private sparkling turquoise pool in the side garden when room permits!
      if (gardenMarginX >= 1.5) {
        const poolRim = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.16, 3.4), WHITE_TRIM_MAT);
        poolRim.position.set(worldW / 2 - 1.15, 0.16, -0.4);
        const poolWater = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.18, 3.15),
          new THREE.MeshStandardMaterial({
            color: '#06b6d4',
            emissive: '#0891b2',
            emissiveIntensity: 0.28,
            roughness: 0.1,
          }),
        );
        poolWater.position.set(worldW / 2 - 1.15, 0.18, -0.4);
        gardenGroup.add(poolRim, poolWater);
      }
    }

    // Visual exterior architectural porch/canopy (bounded strictly inside front garden margin!)
    if (expansionLevel >= 1 && gardenMarginZ >= 0.85) {
      const porchDepth = Math.min(0.85, gardenMarginZ - 0.25);
      const porch = new THREE.Mesh(
        new THREE.BoxGeometry(houseW * 0.56, 0.18, porchDepth),
        tex.mats.woodWarm,
      );
      porch.position.set(0, 0.3, houseD / 2 + porchDepth / 2);
      addShadow(porch, false, true);
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(houseW * 0.58, 0.12, porchDepth + 0.08),
        tex.mats.shopGlass,
      );
      canopy.position.set(0, 2.65, houseD / 2 + porchDepth / 2);
      exteriorShell.add(porch, canopy);
    }

    root.add(exteriorShell);
  }

  // =========================================================================
  // SHOPS & COMMERCE (VISIBLE 3D GLASS INTERIORS + CUTAWAY UPPER SHELL)
  // =========================================================================
  else if (def.category === 'shop') {
    alwaysShowInterior = true;
    const stories = 2 + (building.level - 1);
    const groundH = 3.45;
    const upperH = (stories - 1) * 2.75;
    const totalH = groundH + upperH;

    const wallMat =
      building.typeId === 'bakery_cafe' || building.typeId === 'fashion_boutique'
        ? tex.mats.plasterCream
        : building.typeId === 'pintxos_bar' || building.typeId === 'bookstore_cafe'
          ? tex.mats.plasterTerracotta
          : building.typeId === 'supermarket' || building.typeId === 'pharmacy_wellness'
            ? tex.mats.limestone
            : building.typeId === 'cinema_arcade'
              ? tex.mats.darkConcrete
              : tex.mats.concrete;

    // 1) ALWAYS-VISIBLE GROUND FLOOR 3D SHOP INTERIOR (visible through front glass & open cutaway!)
    interiorGroup = new THREE.Group();
    const shopFloor = new THREE.Mesh(
      new THREE.BoxGeometry(bw - 0.16, 0.08, bd - 0.16),
      building.typeId === 'pintxos_bar' ? tex.mats.woodFloor : tex.mats.cobble,
    );
    shopFloor.position.y = 0.25;
    shopFloor.receiveShadow = true;
    interiorGroup.add(shopFloor);

    // 3 perimeter ground-floor walls (Back, Left, Right) leaving front open behind panoramic glass!
    const backW = new THREE.Mesh(new THREE.BoxGeometry(bw, groundH, 0.28), tex.mats.limestone);
    backW.position.set(0, 0.22 + groundH / 2, -bd / 2 + 0.14);
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.28, groundH, bd), tex.mats.limestone);
    leftW.position.set(-bw / 2 + 0.14, 0.22 + groundH / 2, 0);
    const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.28, groundH, bd), tex.mats.limestone);
    rightW.position.set(bw / 2 - 0.14, 0.22 + groundH / 2, 0);
    // Corner front pillars
    [-bw / 2 + 0.28, bw / 2 - 0.28].forEach((px) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, groundH, 0.35), tex.mats.limestone);
      col.position.set(px, 0.22 + groundH / 2, bd / 2 - 0.12);
      interiorGroup!.add(addShadow(col));
    });
    interiorGroup.add(addShadow(backW), addShadow(leftW), addShadow(rightW));

    // Detailed Shop-Specific Interior Props (counters, shelves, pintxos bar, displays!)
    if (building.typeId === 'bakery_cafe') {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(bw - 2.0, 0.96, 0.85), tex.mats.woodWarm);
      counter.position.set(0, 0.74, -bd * 0.18);
      const pastryCase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.52, 0.72), tex.mats.shopGlass);
      pastryCase.position.set(-0.6, 1.48, -bd * 0.18);
      const bread = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.18, 0.45),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.8 }),
      );
      bread.position.set(-0.6, 1.32, -bd * 0.18);
      const oven = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 0.7), tex.mats.brick);
      oven.position.set(1.5, 1.05, -bd * 0.38);
      interiorGroup.add(addShadow(counter), pastryCase, bread, addShadow(oven));
    } else if (building.typeId === 'supermarket') {
      const aisleMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 });
      [-1.5, 1.5].forEach((ax) => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.65, 3.0), aisleMat);
        shelf.position.set(ax, 1.08, -0.4);
        const goods = new THREE.Mesh(
          new THREE.BoxGeometry(0.72, 1.15, 2.7),
          new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.7 }),
        );
        goods.position.set(ax, 1.12, -0.4);
        interiorGroup!.add(addShadow(shelf), goods);
      });
      const checkout = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.88, 0.65), tex.mats.whiteSteel);
      checkout.position.set(0, 0.7, bd * 0.22);
      interiorGroup.add(addShadow(checkout));
    } else if (building.typeId === 'pintxos_bar') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw - 1.8, 1.05, 0.85), tex.mats.woodWarm);
      bar.position.set(0, 0.78, -bd * 0.16);
      const pintxos = new THREE.Mesh(
        new THREE.BoxGeometry(bw - 2.3, 0.18, 0.52),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.6 }),
      );
      pintxos.position.set(0, 1.38, -bd * 0.16);
      interiorGroup.add(addShadow(bar), pintxos);
      [-1.5, -0.5, 0.5, 1.5].forEach((sx) => {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.68, 10), IRON_MAT);
        stool.position.set(sx, 0.6, bd * 0.08);
        interiorGroup!.add(stool);
      });
    } else if (building.typeId === 'fashion_boutique') {
      // Stylish clothing racks + boutique podiums
      const rackMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.55 });
      [-1.55, 1.55].forEach((rx) => {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.45, 2.6), rackMat);
        rack.position.set(rx, 0.98, -0.35);
        interiorGroup!.add(addShadow(rack));
      });
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.92, 0.72), WHITE_TRIM_MAT);
      counter.position.set(0, 0.72, -bd * 0.24);
      interiorGroup.add(addShadow(counter));
    } else if (building.typeId === 'bookstore_cafe') {
      // Warm tall bookcases + reading coffee bar
      const bookMat = new THREE.MeshStandardMaterial({ color: '#047857', roughness: 0.75 });
      [-1.8, 0, 1.8].forEach((bx) => {
        const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.05, 0.45), tex.mats.woodWarm);
        caseMesh.position.set(bx, 1.28, -bd * 0.34);
        const books = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.55, 0.5), bookMat);
        books.position.set(bx, 1.28, -bd * 0.34);
        interiorGroup!.add(addShadow(caseMesh), books);
      });
      const cafeDesk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.88, 0.7), tex.mats.woodWarm);
      cafeDesk.position.set(0, 0.7, bd * 0.14);
      interiorGroup.add(addShadow(cafeDesk));
    } else if (building.typeId === 'pharmacy_wellness') {
      // Clean white pharmacy apothecary shelves & wellness counter
      const pharmaGreen = new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 0.45,
        roughness: 0.4,
      });
      const shelves = new THREE.Mesh(new THREE.BoxGeometry(bw - 1.6, 2.0, 0.45), WHITE_TRIM_MAT);
      shelves.position.set(0, 1.25, -bd * 0.35);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.75), WHITE_TRIM_MAT);
      desk.position.set(0, 0.74, -bd * 0.08);
      const greenStrip = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.18, 0.78), pharmaGreen);
      greenStrip.position.set(0, 1.18, -bd * 0.08);
      interiorGroup.add(addShadow(shelves), addShadow(desk), greenStrip);
    } else if (building.typeId === 'cinema_arcade') {
      // Glowing wide cinema screen + neon arcade cabinets + plush red seats!
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(bw - 2.4, 1.9, 0.14),
        new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#a855f7', emissiveIntensity: 0.85 }),
      );
      screen.position.set(0, 1.65, -bd * 0.38);
      const seatMat = new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.82 });
      for (const sx of [-2.4, -0.8, 0.8, 2.4]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.65), seatMat);
        seat.position.set(sx, 0.62, 0.45);
        interiorGroup.add(addShadow(seat));
      }
      const arcMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#38bdf8', emissiveIntensity: 0.65 });
      [-1.0, 0.6].forEach((az) => {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.55, 0.65), arcMat);
        cab.position.set(-bw * 0.38, 1.04, az);
        interiorGroup!.add(addShadow(cab));
      });
      interiorGroup.add(screen);
    } else {
      // Tech & Home showroom displays
      [-1.5, 0, 1.5].forEach((dx) => {
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.88, 0.95), WHITE_TRIM_MAT);
        ped.position.set(dx, 0.7, -0.5);
        const screen = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.48, 0.08),
          new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#38bdf8', emissiveIntensity: 0.65 }),
        );
        screen.position.set(dx, 1.42, -0.5);
        interiorGroup!.add(addShadow(ped), screen);
      });
    }

    interiorLight = new THREE.PointLight('#ffe7be', 2.4, 12, 1.6);
    interiorLight.position.set(0, 3.0, 0.4);
    interiorGroup.add(interiorLight);
    root.add(interiorGroup);

    // 2) UPPER FLOORS & ROOF (hidden when zooming into Shop Interior 3D cutaway!)
    exteriorShell = new THREE.Group();
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(bw, upperH, bd), wallMat);
    upperBody.position.y = 0.22 + groundH + upperH / 2;
    addShadow(upperBody);
    exteriorShell.add(upperBody);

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
      fashion_boutique: {
        sub: 'Moda · Diseño Bilbo',
        awning: '#be185d',
        sign: '#831843',
        roof: tex.mats.roofSlate,
      },
      bookstore_cafe: {
        sub: 'Libros · Café Cultural',
        awning: '#047857',
        sign: '#064e3b',
        roof: tex.mats.roofTerracotta,
      },
      pharmacy_wellness: {
        sub: 'Farmacia 24h · Spa',
        awning: '#059669',
        sign: '#065f46',
        roof: tex.mats.roofSlate,
      },
      cinema_arcade: {
        sub: 'Cine · Salón Arcade',
        awning: '#6d28d9',
        sign: '#3b0764',
        roof: tex.mats.roofSlate,
      },
    };
    const meta = shopMeta[building.typeId] ?? shopMeta.bakery_cafe;

    addShopfront(exteriorShell, tex, {
      width: bw,
      depth: bd,
      title: building.name,
      subtitle: meta.sub,
      awningHex: meta.awning,
      signHex: meta.sign,
    });

    // Glowing emerald green 3D Pharmacy Cross on facade!
    if (building.typeId === 'pharmacy_wellness') {
      const crossMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#10b981',
        emissiveIntensity: 1.5,
      });
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.96, 0.14), crossMat);
      vBar.position.set(bw * 0.34, groundH + 1.45, bd / 2 + 0.14);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.28, 0.14), crossMat);
      hBar.position.set(bw * 0.34, groundH + 1.45, bd / 2 + 0.14);
      exteriorShell.add(vBar, hBar);
    }

    addFacadeWindows(exteriorShell, tex, {
      width: bw,
      depth: bd,
      floors: stories - 1,
      startY: 0.22 + groundH,
      floorHeight: 2.75,
      colsFront: 2,
      colsSide: 2,
      withBalconies: building.typeId !== 'tech_home_shop',
    });

    addPitchedRoof(exteriorShell, meta.roof, bw, bd, 0.22 + totalH, 1.85);
    root.add(exteriorShell);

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
  // INDUSTRY & ENERGY (VISIBLE 3D FACTORY FLOOR + CUTAWAY UPPER SHELL)
  // =========================================================================
  else if (
    building.typeId === 'agro_mill' ||
    building.typeId === 'craft_workshop' ||
    building.typeId === 'tech_factory' ||
    building.typeId === 'logistics_hub' ||
    building.typeId === 'txakoli_winery' ||
    building.typeId === 'shipyard_metal' ||
    building.typeId === 'recycling_ecopark'
  ) {
    alwaysShowInterior = true;
    interiorGroup = new THREE.Group();
    exteriorShell = new THREE.Group();

    const hallW = building.typeId === 'agro_mill' ? bw * 0.66 : bw;
    const hallOffsetX = building.typeId === 'agro_mill' ? -bw * 0.16 : 0;

    // Concrete factory floor + low industrial walls + visible workbenches & machinery!
    const indFloor = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.2, 0.08, bd - 0.2), tex.mats.darkConcrete);
    indFloor.position.set(hallOffsetX, 0.25, 0);
    indFloor.receiveShadow = true;
    interiorGroup.add(indFloor);

    // Back & Side factory lower interior walls (leaving front viewing glass open so workers are visible!)
    const indBack = new THREE.Mesh(new THREE.BoxGeometry(hallW, 2.8, 0.24), tex.mats.concrete);
    indBack.position.set(hallOffsetX, 1.62, -bd / 2 + 0.14);
    const indLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.8, bd), tex.mats.concrete);
    indLeft.position.set(hallOffsetX - hallW / 2 + 0.14, 1.62, 0);
    const indRight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.8, bd), tex.mats.concrete);
    indRight.position.set(hallOffsetX + hallW / 2 - 0.14, 1.62, 0);
    interiorGroup.add(addShadow(indBack), addShadow(indLeft), addShadow(indRight));

    // Industrial interior workstations (assembly conveyor, control console, crates)
    const benchMat = new THREE.MeshStandardMaterial({
      color: def.accentColor,
      roughness: 0.45,
      metalness: 0.4,
    });
    const bench1 = new THREE.Mesh(new THREE.BoxGeometry(hallW * 0.55, 0.92, 1.05), benchMat);
    bench1.position.set(hallOffsetX, 0.72, -bd * 0.16);
    const consoleScreen = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.65, 0.14),
      new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#38bdf8', emissiveIntensity: 0.65 }),
    );
    consoleScreen.position.set(hallOffsetX - hallW * 0.18, 1.48, -bd * 0.16);
    const crates = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.85, 0.95), tex.mats.woodWarm);
    crates.position.set(hallOffsetX + hallW * 0.24, 0.68, bd * 0.16);
    interiorGroup.add(addShadow(bench1), consoleScreen, addShadow(crates));

    interiorLight = new THREE.PointLight('#dbeafe', 2.4, 14, 1.5);
    interiorLight.position.set(hallOffsetX, 3.6, 0.4);
    interiorGroup.add(interiorLight);
    root.add(interiorGroup);

    // Front transparent industrial viewing window on exterior shell
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(hallW - 1.2, 2.45, 0.08), tex.mats.shopGlass);
    frontGlass.position.set(hallOffsetX, 1.5, bd / 2 - 0.05);
    exteriorShell.add(frontGlass);

    if (building.typeId === 'agro_mill') {
      const hallH = 4.6 + (building.level - 1) * 0.9;
      const upperWall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH - 2.6, bd), tex.mats.brick);
      upperWall.position.set(hallOffsetX, 0.22 + 2.6 + (hallH - 2.6) / 2, 0);
      addShadow(upperWall);
      exteriorShell.add(upperWall);
      const roofHolder = new THREE.Group();
      roofHolder.position.x = hallOffsetX;
      addPitchedRoof(roofHolder, tex.mats.roofTerracotta, hallW, bd, 0.22 + hallH, 1.9);
      exteriorShell.add(roofHolder);

      // Twin galvanized steel grain silos!
      const siloMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.72 });
      [-1.4, 1.4].forEach((sz) => {
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 6.2, 18), siloMat);
        silo.position.set(bw * 0.34, 3.3, sz);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.32, 1.1, 18), siloMat);
        cap.position.set(bw * 0.34, 6.95, sz);
        root.add(addShadow(silo), addShadow(cap));
      });
    } else if (building.typeId === 'craft_workshop') {
      const hallH = 4.2 + (building.level - 1) * 0.8;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH - 2.6, bd), tex.mats.corrugatedSteel);
      upper.position.y = 0.22 + 2.6 + (hallH - 2.6) / 2;
      addShadow(upper);
      exteriorShell.add(upper);

      const teeth = 3;
      const toothW = bw / teeth;
      for (let i = 0; i < teeth; i++) {
        const tx = -bw / 2 + toothW * (i + 0.5);
        const slope = new THREE.Mesh(new THREE.BoxGeometry(toothW * 1.04, 0.16, bd + 0.2), tex.mats.darkSteel);
        slope.position.set(tx, 0.22 + hallH + 0.78, 0);
        slope.rotation.z = -0.38;
        addShadow(slope);
        exteriorShell.add(slope);
        const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, bd - 0.4), tex.mats.windowGlass);
        skylight.position.set(tx - toothW * 0.45, 0.22 + hallH + 0.7, 0);
        exteriorShell.add(skylight);
      }

      const timber = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.75, 1.1), tex.mats.woodWarm);
      timber.position.set(bw * 0.28, 0.6, bd / 2 + 0.4);
      root.add(addShadow(timber));
    } else if (building.typeId === 'tech_factory') {
      const hallH = 5.4 + (building.level - 1) * 1.1;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH - 2.6, bd), tex.mats.darkSteel);
      upper.position.set(0, 0.22 + 2.6 + (hallH - 2.6) / 2, 0);
      addShadow(upper);
      exteriorShell.add(upper);

      const accent = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.12, 0.24, bd + 0.12),
        new THREE.MeshStandardMaterial({
          color: '#8b5cf6',
          emissive: '#7c3aed',
          emissiveIntensity: 0.75,
          roughness: 0.3,
        }),
      );
      accent.position.set(0, 0.22 + hallH - 0.35, 0);
      exteriorShell.add(accent);

      const stackMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.45, metalness: 0.7 });
      const steamMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.42, roughness: 1 });
      [bw * 0.25, bw * 0.38].forEach((sx, idx) => {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 4.8, 12), stackMat);
        stack.position.set(sx, 0.22 + hallH + 2.1, -bd * 0.26);
        exteriorShell!.add(addShadow(stack));
        for (let p = 0; p < 3; p++) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), steamMat);
          puff.position.set(sx, 0.22 + hallH + 4.8, -bd * 0.26);
          exteriorShell!.add(puff);
          animatedParts.push({ obj: puff, kind: 'smoke', phase: p * 2.1 + idx * 1.3 });
        }
      });
    } else if (building.typeId === 'logistics_hub') {
      const hallH = 4.5 + (building.level - 1) * 0.7;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH - 2.6, bd), tex.mats.corrugatedSteel);
      upper.position.set(0, 0.22 + 2.6 + (hallH - 2.6) / 2, 0);
      addShadow(upper);
      exteriorShell.add(upper);

      const band = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.1, 0.48, bd + 0.1),
        new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.45 }),
      );
      band.position.set(0, 0.22 + hallH - 0.6, 0);
      exteriorShell.add(band);

      const cont1 = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 1.2, 1.1),
        new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5, metalness: 0.4 }),
      );
      cont1.position.set(-1.8, 0.82, bd * 0.54);
      const cont2 = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 1.2, 1.1),
        new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.5, metalness: 0.4 }),
      );
      cont2.position.set(1.8, 0.82, bd * 0.54);
      root.add(addShadow(cont1), addShadow(cont2));
    } else if (building.typeId === 'txakoli_winery') {
      // Basque Txakoli Winery: stone upper hall + pitched terracotta roof + oak barrels & vine trellis!
      const hallH = 4.4 + (building.level - 1) * 0.8;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH - 2.6, bd), tex.mats.limestone);
      upper.position.set(0, 0.22 + 2.6 + (hallH - 2.6) / 2, 0);
      addShadow(upper);
      exteriorShell.add(upper);
      addPitchedRoof(exteriorShell, tex.mats.roofTerracotta, bw, bd, 0.22 + hallH, 2.0);

      // Oak barrels visibly lined up inside the cellar!
      const barrelMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 });
      [-2.2, -0.7, 0.8, 2.3].forEach((bx) => {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 12), barrelMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 0.72, -bd * 0.15);
        interiorGroup!.add(addShadow(barrel));
      });
      // Green vineyard trellis out front
      const vine = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.72, 0.55, 0.45),
        new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.85 }),
      );
      vine.position.set(0, 0.52, bd / 2 + 0.35);
      root.add(addShadow(vine));
    } else if (building.typeId === 'shipyard_metal') {
      // Heavy Ría Shipyard & Metallurgy with tall iconic yellow gantry crane spanning above!
      const hallH = 5.2 + (building.level - 1) * 0.9;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH - 2.6, bd), tex.mats.darkSteel);
      upper.position.set(0, 0.22 + 2.6 + (hallH - 2.6) / 2, 0);
      addShadow(upper);
      exteriorShell.add(upper);

      const craneMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.42, metalness: 0.55 });
      [-bw * 0.46, bw * 0.46].forEach((cx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, hallH + 3.4, 0.42), craneMat);
        leg.position.set(cx, 0.22 + (hallH + 3.4) / 2, bd * 0.35);
        exteriorShell!.add(addShadow(leg));
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.98, 0.55, 0.65), craneMat);
      beam.position.set(0, 0.22 + hallH + 3.2, bd * 0.35);
      exteriorShell.add(addShadow(beam));
    } else if (building.typeId === 'recycling_ecopark') {
      // Eco-Circular Recycling Center: teal corrugated upper + color-coded recycling silos!
      const hallH = 4.2 + (building.level - 1) * 0.7;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, hallH - 2.6, bd), tex.mats.whiteSteel);
      upper.position.set(0, 0.22 + 2.6 + (hallH - 2.6) / 2, 0);
      const ecoBand = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.14, 0.45, bd + 0.14),
        new THREE.MeshStandardMaterial({ color: '#14b8a6', roughness: 0.45 }),
      );
      ecoBand.position.set(0, 0.22 + hallH - 0.35, 0);
      exteriorShell.add(addShadow(upper), ecoBand);

      const binColors = ['#2563eb', '#eab308', '#16a34a', '#92400e'];
      binColors.forEach((hex, idx) => {
        const bin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.48, 1.35, 12),
          new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55 }),
        );
        bin.position.set(-2.4 + idx * 1.6, 0.92, bd / 2 + 0.32);
        root.add(addShadow(bin));
      });
    }

    root.add(exteriorShell);
  } else if (building.typeId === 'wind_turbine_park') {
    // 2 Tall Animated 3D Wind Turbines generating +235 kW of clean renewable energy!
    const turbineSpots: Array<[number, number, number, number]> = [
      [-bw * 0.22, -bd * 0.2, 8.6, 0],
      [bw * 0.24, bd * 0.22, 10.2, 1.8],
    ];
    for (const [tx, tz, height, phase] of turbineSpots) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.32, height, 12), tex.mats.whiteSteel);
      mast.position.set(tx, 0.22 + height / 2, tz);
      addShadow(mast);
      const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 1.15), tex.mats.whiteSteel);
      nacelle.position.set(tx, 0.22 + height, tz);
      root.add(mast, addShadow(nacelle));

      const rotorHub = new THREE.Group();
      rotorHub.position.set(tx, 0.22 + height, tz + 0.62);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 10), tex.mats.whiteSteel);
      nose.rotation.x = Math.PI / 2;
      rotorHub.add(nose);
      for (let b = 0; b < 3; b++) {
        const bladeGroup = new THREE.Group();
        bladeGroup.rotation.z = (b * Math.PI * 2) / 3;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.85, 0.06), tex.mats.whiteSteel);
        blade.position.y = 1.48;
        blade.castShadow = true;
        bladeGroup.add(blade);
        rotorHub.add(bladeGroup);
      }
      animatedParts.push({ obj: rotorHub, kind: 'rotor', phase });
      root.add(rotorHub);
    }
    const sub = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, 1.15), tex.mats.whiteSteel);
    sub.position.set(-bw * 0.28, 0.9, bd * 0.28);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#06b6d4', emissiveIntensity: 1.4 }),
    );
    beacon.position.set(-bw * 0.28, 1.72, bd * 0.28);
    animatedParts.push({ obj: beacon, kind: 'beacon', phase: 0 });
    root.add(addShadow(sub), beacon);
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
  }

  // =========================================================================
  // SCHOOL / IKASTOLA (VISIBLE 3D CLASSROOM INTERIOR + BELL TOWER ROOF)
  // =========================================================================
  else if (building.typeId === 'school') {
    alwaysShowInterior = true;
    const groundH = 3.5;
    const upperH = 2.8 + (building.level - 1) * 1.2;
    const totalH = groundH + upperH;

    // 1) ALWAYS-VISIBLE GROUND FLOOR 3D CLASSROOM INTERIOR
    interiorGroup = new THREE.Group();
    const classFloor = new THREE.Mesh(
      new THREE.BoxGeometry(bw - 0.16, 0.08, bd - 0.16),
      tex.mats.woodFloor,
    );
    classFloor.position.y = 0.25;
    classFloor.receiveShadow = true;
    interiorGroup.add(classFloor);

    // Warm sunlit classroom perimeter walls (Back, Left, Right + front corner columns)
    const wallMat = tex.mats.plasterCream;
    const backW = new THREE.Mesh(new THREE.BoxGeometry(bw, groundH, 0.28), wallMat);
    backW.position.set(0, 0.22 + groundH / 2, -bd / 2 + 0.14);
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.28, groundH, bd), wallMat);
    leftW.position.set(-bw / 2 + 0.14, 0.22 + groundH / 2, 0);
    const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.28, groundH, bd), wallMat);
    rightW.position.set(bw / 2 - 0.14, 0.22 + groundH / 2, 0);
    [-bw / 2 + 0.35, bw / 2 - 0.35].forEach((px) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, groundH, 0.36), tex.mats.limestone);
      col.position.set(px, 0.22 + groundH / 2, bd / 2 - 0.14);
      interiorGroup!.add(addShadow(col));
    });
    interiorGroup.add(addShadow(backW), addShadow(leftW), addShadow(rightW));

    // Green Chalkboard on the back wall framed in oak
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.55, 0.12), tex.mats.woodWarm);
    boardFrame.position.set(0, 1.95, -bd / 2 + 0.34);
    const chalkBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.92, 1.32, 0.14),
      new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.9 }),
    );
    chalkBoard.position.set(0, 1.95, -bd / 2 + 0.36);
    interiorGroup.add(addShadow(boardFrame), chalkBoard);

    // Teacher's desk + globe in front of the chalkboard
    const teacherDesk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.82, 0.82), tex.mats.woodWarm);
    teacherDesk.position.set(0, 0.68, -2.55);
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 }),
    );
    globe.position.set(0.75, 1.28, -2.55);
    interiorGroup.add(addShadow(teacherDesk), globe);

    // 6 Student Desks & Chairs matching SCHOOL_DESK_SPOTS exactly ([-2.8, 0, 2.8] x [-0.4, 1.9])
    const chairMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.72 });
    const notebookMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 });
    for (const rowZ of [-0.4, 1.9]) {
      for (const colX of [-2.8, 0, 2.8]) {
        const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.72), tex.mats.woodWarm);
        deskTop.position.set(colX, 0.78, rowZ - 0.56);
        const deskLegL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 0.6), IRON_MAT);
        deskLegL.position.set(colX - 0.56, 0.51, rowZ - 0.56);
        const deskLegR = deskLegL.clone();
        deskLegR.position.x = colX + 0.56;
        const notebook = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.28), notebookMat);
        notebook.position.set(colX, 0.84, rowZ - 0.56);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.44), chairMat);
        seat.position.set(colX, 0.48, rowZ + 0.02);
        const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.07), chairMat);
        seatBack.position.set(colX, 0.7, rowZ + 0.22);
        interiorGroup.add(addShadow(deskTop), deskLegL, deskLegR, notebook, addShadow(seat), seatBack);
      }
    }

    // Classroom bookcase along left wall
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.9, 2.6), tex.mats.woodWarm);
    shelf.position.set(-bw / 2 + 0.52, 1.2, 0.2);
    interiorGroup.add(addShadow(shelf));

    interiorLight = new THREE.PointLight('#fef3c7', 3.0, 18, 1.4);
    interiorLight.position.set(0, 3.2, 0.4);
    interiorGroup.add(interiorLight);
    root.add(interiorGroup);

    // Yellow "BUS ESCOLAR" zone strip painted on the front sidewalk edge
    const busStrip = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.03, 0.52),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.75 }),
    );
    busStrip.position.set(0, 0.23, worldD / 2 - 0.36);
    root.add(busStrip);

    // 2) EXTERIOR SHELL (Upper story, windows, pitched slate roof & School Bell Tower!)
    exteriorShell = new THREE.Group();
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(bw, upperH, bd), tex.mats.brick);
    upperBody.position.y = 0.22 + groundH + upperH / 2;
    addShadow(upperBody);
    exteriorShell.add(upperBody);

    addShopfront(exteriorShell, tex, {
      width: bw,
      depth: bd,
      title: building.name,
      subtitle: 'Clases 09:00–16:00 · Bus Escolar',
      awningHex: '#ca8a04',
      signHex: '#1e3a8a',
    });

    addFacadeWindows(exteriorShell, tex, {
      width: bw,
      depth: bd,
      floors: 1,
      startY: 0.22 + groundH,
      floorHeight: upperH,
      colsFront: 3,
      colsSide: 3,
      withBalconies: false,
    });

    addPitchedRoof(exteriorShell, tex.mats.roofSlate, bw, bd, 0.22 + totalH, 2.1);

    // Iconic School Bell Tower & golden bell on top of the ridge
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.65, 1.75), tex.mats.limestone);
    towerBase.position.set(0, 0.22 + totalH + 2.15, 0);
    const towerCap = new THREE.Mesh(new THREE.ConeGeometry(1.38, 1.35, 4), tex.mats.roofSlate);
    towerCap.rotation.y = Math.PI / 4;
    towerCap.position.set(0, 0.22 + totalH + 3.65, 0);
    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.1, 16),
      new THREE.MeshStandardMaterial({ color: '#fefce8', emissive: '#fef08a', emissiveIntensity: 0.45 }),
    );
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, 0.22 + totalH + 2.2, 0.89);
    const bell = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.78, roughness: 0.28 }),
    );
    bell.position.set(0, 0.22 + totalH + 2.85, 0);
    exteriorShell.add(addShadow(towerBase), addShadow(towerCap), clockFace, bell);

    root.add(exteriorShell);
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
  // METRO BILBAO — ICONIC NORMAN FOSTER GLASS CANOPY ("FOSTERITO")
  // =========================================================================
  else if (building.typeId === 'metro_station') {
    const steelMat = tex.mats.whiteSteel;
    const redMetroMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#f43f5e',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const fosterGlass = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.05,
      metalness: 0.15,
      transmission: 0.65,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1.0,
      envMapIntensity: 1.6,
    });

    // Dark subterranean stairwell pit + descending granite steps
    const pit = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.25, 4.6),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 }),
    );
    pit.position.set(0, 0.14, -0.2);
    root.add(pit);
    for (let s = 0; s < 6; s++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.45), tex.mats.concrete);
      st.position.set(0, 0.28 - s * 0.04, 1.6 - s * 0.52);
      root.add(st);
    }

    // Curved ribbed Fosterito glass tunnel shell (series of inclined parabolic glass-and-steel arches!)
    const canopyGeo = new THREE.CylinderGeometry(2.05, 2.15, 4.8, 16, 1, true, 0, Math.PI);
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.rotateY(Math.PI / 2);
    const canopy = new THREE.Mesh(canopyGeo, fosterGlass);
    canopy.scale.set(1.0, 1.38, 1.0);
    canopy.position.set(0, 0.22, -0.35);
    addShadow(canopy);
    root.add(canopy);

    for (let rib = -2.2; rib <= 1.8; rib += 0.68) {
      const archCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-2.1, 0.24, rib),
        new THREE.Vector3(0, 3.35 + (rib + 2.2) * 0.12, rib + 0.3),
        new THREE.Vector3(2.1, 0.24, rib),
      );
      const ribMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 14, 0.085, 6, false), steelMat);
      root.add(addShadow(ribMesh));
    }

    // Iconic red triple-ring Metro Bilbao totem beside the entrance!
    const totemPole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.4, 12), IRON_MAT);
    totemPole.position.set(2.65, 2.2, 2.45);
    root.add(addShadow(totemPole));
    [0.52, 0.36, 0.21].forEach((r, idx) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 8, 22), redMetroMat);
      ring.position.set(2.65 + (idx - 1) * 0.05, 4.55, 2.45);
      root.add(ring);
    });
  }

  // =========================================================================
  // HOSPITAL BASURTO (MEDICAL PAVILION WITH VISIBLE RECEPTION & BEDS)
  // =========================================================================
  else if (building.typeId === 'hospital') {
    alwaysShowInterior = true;
    const groundH = 3.5;
    const upperH = 5.4;
    const totalH = groundH + upperH;

    interiorGroup = new THREE.Group();
    const hFloor = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.2, 0.08, bd - 0.2), tex.mats.floorMats.marmol);
    hFloor.position.y = 0.24;
    interiorGroup.add(hFloor);
    // Reception desk + 3 medical beds visible inside
    const reception = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.98, 0.78), WHITE_TRIM_MAT);
    reception.position.set(0, 0.72, bd * 0.22);
    interiorGroup.add(addShadow(reception));
    const bedMat = new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.65 });
    [-3.6, 0, 3.6].forEach((bx) => {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 2.2), bedMat);
      bed.position.set(bx, 0.52, -bd * 0.16);
      interiorGroup!.add(addShadow(bed));
    });
    interiorLight = new THREE.PointLight('#e0f2fe', 3.4, 18, 1.4);
    interiorLight.position.set(0, 3.0, 0);
    interiorGroup.add(interiorLight);
    root.add(interiorGroup);

    exteriorShell = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, upperH, bd), tex.mats.limestone);
    upper.position.y = 0.22 + groundH + upperH / 2;
    addShadow(upper);
    exteriorShell.add(upper);

    addShopfront(exteriorShell, tex, {
      width: bw,
      depth: bd,
      title: building.name,
      subtitle: 'Urgencias 24h · Salud Baski',
      awningHex: '#0284c7',
      signHex: '#0f172a',
    });
    addFacadeWindows(exteriorShell, tex, {
      width: bw,
      depth: bd,
      floors: 2,
      startY: 0.22 + groundH,
      floorHeight: 2.7,
      colsFront: 4,
      colsSide: 3,
    });
    const roofPad = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, 0.32, bd + 0.3), tex.mats.concrete);
    roofPad.position.y = 0.22 + totalH + 0.16;
    // Glowing red hospital cross on roof & facade
    const crossMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.0, 0.22), crossMat);
    crossV.position.set(0, 0.22 + totalH + 1.35, bd / 2 - 0.2);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 0.22), crossMat);
    crossH.position.set(0, 0.22 + totalH + 1.35, bd / 2 - 0.2);
    exteriorShell.add(roofPad, crossV, crossH);
    root.add(exteriorShell);
  }

  // =========================================================================
  // PARQUE DE BOMBEROS DE BILBAO (FIRE STATION WITH ARCHED GARAGE BAYS & BELL TOWER)
  // =========================================================================
  else if (building.typeId === 'fire_station') {
    alwaysShowInterior = true;
    const groundH = 3.6;
    const upperH = 3.1;
    const totalH = groundH + upperH;

    interiorGroup = new THREE.Group();
    const fFloor = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.2, 0.08, bd - 0.2), tex.mats.concrete);
    fFloor.position.y = 0.24;
    interiorGroup.add(fFloor);
    // Red fire gear lockers & brass pole inside bay
    const firePole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 3.4, 10),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.88, roughness: 0.2 }),
    );
    firePole.position.set(bw * 0.28, 1.9, -bd * 0.15);
    interiorGroup.add(firePole);
    interiorLight = new THREE.PointLight('#fed7aa', 3.0, 15, 1.4);
    interiorLight.position.set(0, 3.0, 0);
    interiorGroup.add(interiorLight);
    root.add(interiorGroup);

    exteriorShell = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, upperH, bd), tex.mats.brick);
    upper.position.y = 0.22 + groundH + upperH / 2;
    addShadow(upper);
    exteriorShell.add(upper);

    // Twin iconic crimson fire-truck bay doors on facade
    const doorMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.42, metalness: 0.22 });
    [-bw * 0.23, bw * 0.23].forEach((dx) => {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.85, 0.16), doorMat);
      bay.position.set(dx, 1.65, bd / 2 + 0.05);
      exteriorShell!.add(addShadow(bay));
    });
    const signTex = createShopSignTexture(building.name, '#991b1b', 'Emergencias · Camión 3D');
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(bw - 0.8, 0.88, 0.18),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 }),
    );
    signBoard.position.set(0, 3.65, bd / 2 + 0.14);
    exteriorShell.add(signBoard);

    addFacadeWindows(exteriorShell, tex, {
      width: bw,
      depth: bd,
      floors: 1,
      startY: 0.22 + groundH,
      floorHeight: upperH,
      colsFront: 3,
      colsSide: 2,
    });
    addPitchedRoof(exteriorShell, tex.mats.roofTerracotta, bw, bd, 0.22 + totalH, 1.85);
    // Tall hose-drying & siren tower
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.1, 4.4, 2.1), tex.mats.brick);
    tower.position.set(-bw * 0.32, 0.22 + totalH + 2.1, -bd * 0.24);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.8 }),
    );
    beacon.position.set(-bw * 0.32, 0.22 + totalH + 4.5, -bd * 0.24);
    animatedParts.push({ obj: beacon, kind: 'beacon', phase: 0.5 });
    exteriorShell.add(addShadow(tower), beacon);
    root.add(exteriorShell);
  }

  // =========================================================================
  // COMISARÍA MUNICIPAL (POLICE HQ WITH BLUE BEACON & PATROL DISPATCH)
  // =========================================================================
  else if (building.typeId === 'police_station') {
    alwaysShowInterior = true;
    const groundH = 3.5;
    const upperH = 3.4;
    const totalH = groundH + upperH;

    interiorGroup = new THREE.Group();
    const pFloor = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.2, 0.08, bd - 0.2), tex.mats.floorMats.microcemento);
    pFloor.position.y = 0.24;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.96, 0.8), tex.mats.woodWarm);
    desk.position.set(0, 0.72, -0.4);
    interiorGroup.add(pFloor, addShadow(desk));
    interiorLight = new THREE.PointLight('#bae6fd', 3.0, 15, 1.4);
    interiorLight.position.set(0, 3.0, 0);
    interiorGroup.add(interiorLight);
    root.add(interiorGroup);

    exteriorShell = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.BoxGeometry(bw, upperH, bd), tex.mats.limestone);
    upper.position.y = 0.22 + groundH + upperH / 2;
    addShadow(upper);
    const navyBand = new THREE.Mesh(
      new THREE.BoxGeometry(bw + 0.16, 0.48, bd + 0.16),
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.38 }),
    );
    navyBand.position.y = 0.22 + groundH + upperH - 0.24;
    exteriorShell.add(upper, navyBand);

    addShopfront(exteriorShell, tex, {
      width: bw,
      depth: bd,
      title: building.name,
      subtitle: 'Seguridad · Patrulla 3D',
      awningHex: '#1d4ed8',
      signHex: '#1e3a8a',
    });
    addFacadeWindows(exteriorShell, tex, {
      width: bw,
      depth: bd,
      floors: 1,
      startY: 0.22 + groundH,
      floorHeight: upperH,
      colsFront: 3,
      colsSide: 2,
    });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.24, 0.28, bd + 0.24), tex.mats.darkConcrete);
    roof.position.y = 0.22 + totalH + 0.14;
    const blueBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.55, 12),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#2563eb', emissiveIntensity: 2.0 }),
    );
    blueBeacon.position.set(0, 0.22 + totalH + 0.56, bd / 2 - 0.5);
    animatedParts.push({ obj: blueBeacon, kind: 'beacon', phase: 2.1 });
    exteriorShell.add(roof, blueBeacon);
    root.add(exteriorShell);
  }

  // =========================================================================
  // EXPANDABLE AUTO-CONNECTING ROAD TILE (HORIZONTAL, VERTICAL, CORNERS & CROSSINGS)
  // =========================================================================
  else if (building.typeId === 'road_tile') {
    const road = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, 0.08, CELL_SIZE), tex.mats.asphalt);
    road.position.y = 0.04;
    road.receiveShadow = true;
    root.add(road);

    const dashMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 });
    const curbMat = tex.mats.concrete;
    const hasN = Boolean(roadCtx?.hasRoadAt(building.gx, building.gz - 1));
    const hasS = Boolean(roadCtx?.hasRoadAt(building.gx, building.gz + 1));
    const hasE = Boolean(roadCtx?.hasRoadAt(building.gx + 1, building.gz));
    const hasW = Boolean(roadCtx?.hasRoadAt(building.gx - 1, building.gz));
    const hasH = hasE || hasW;
    const hasV = hasN || hasS;
    const half = CELL_SIZE / 2;

    if (hasH && hasV) {
      // Corner, T-junction, or 4-way crossroads: crisp crosswalk markings on connected branches
      const addZebraZ = (zPos: number) => {
        for (let s = -1.1; s <= 1.1; s += 0.55) {
          const zStrip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.62), dashMat);
          zStrip.position.set(s, 0.046, zPos);
          root.add(zStrip);
        }
      };
      const addZebraX = (xPos: number) => {
        for (let s = -1.1; s <= 1.1; s += 0.55) {
          const zStrip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.28), dashMat);
          zStrip.position.set(xPos, 0.046, s);
          root.add(zStrip);
        }
      };
      const connCount = Number(hasN) + Number(hasS) + Number(hasE) + Number(hasW);
      // Avoid noisy repeated crosswalks when road tiles sit side-by-side in a double-wide paved strip
      const hasDiag =
        Boolean(roadCtx?.hasRoadAt(building.gx + 1, building.gz + 1)) ||
        Boolean(roadCtx?.hasRoadAt(building.gx - 1, building.gz + 1)) ||
        Boolean(roadCtx?.hasRoadAt(building.gx + 1, building.gz - 1)) ||
        Boolean(roadCtx?.hasRoadAt(building.gx - 1, building.gz - 1));
      if (connCount >= 3 && !hasDiag) {
        // True single-lane T-junction or 4-way crossroads: single crisp crosswalk on one branch
        if (hasS) addZebraZ(1.45);
        else if (hasN) addZebraZ(-1.45);
      } else if (connCount === 2) {
        // Clean 90-degree curved corner center markings
        if (hasN) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 1.05), dashMat);
          seg.position.set(0, 0.046, -0.52);
          root.add(seg);
        }
        if (hasS) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 1.05), dashMat);
          seg.position.set(0, 0.046, 0.52);
          root.add(seg);
        }
        if (hasE) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.09, 0.14), dashMat);
          seg.position.set(0.52, 0.046, 0);
          root.add(seg);
        }
        if (hasW) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.09, 0.14), dashMat);
          seg.position.set(-0.52, 0.046, 0);
          root.add(seg);
        }
      }
      // Stone curbs along outer edges that do NOT connect to a road
      if (!hasN) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, 0.11, 0.18), curbMat);
        c.position.set(0, 0.055, -half + 0.09);
        root.add(c);
      }
      if (!hasS) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, 0.11, 0.18), curbMat);
        c.position.set(0, 0.055, half - 0.09);
        root.add(c);
      }
      if (!hasW) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, CELL_SIZE), curbMat);
        c.position.set(-half + 0.09, 0.055, 0);
        root.add(c);
      }
      if (!hasE) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, CELL_SIZE), curbMat);
        c.position.set(half - 0.09, 0.055, 0);
        root.add(c);
      }
    } else {
      // Straight road: horizontal if East/West neighbors exist (or isolated tile rotated 90°/270°), otherwise vertical!
      const isHorizontal = hasH ? true : hasV ? false : building.rotation % 2 === 1;
      if (isHorizontal) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.14), dashMat);
        dash.position.y = 0.046;
        const curbN = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, 0.11, 0.18), curbMat);
        curbN.position.set(0, 0.055, -half + 0.09);
        const curbS = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, 0.11, 0.18), curbMat);
        curbS.position.set(0, 0.055, half - 0.09);
        root.add(dash, curbN, curbS);
      } else {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 1.75), dashMat);
        dash.position.y = 0.046;
        const curbW = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, CELL_SIZE), curbMat);
        curbW.position.set(-half + 0.09, 0.055, 0);
        const curbE = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, CELL_SIZE), curbMat);
        curbE.position.set(half - 0.09, 0.055, 0);
        root.add(dash, curbW, curbE);
      }
    }
  }

  // Tag child meshes so raycaster identifies buildings AND preserves furniture tags!
  // Tag child meshes so raycaster identifies buildings AND preserves furniture tags!
  // Also attach cozy animated smoke to key chimneys & factories when open
  if (building.isOpen) {
    if (building.typeId === 'basque_townhouse') {
      addChimneySmoke(exteriorShell ?? root, bw * 0.26, 6.2 + (building.level - 1) * 1.4, -bd * 0.22, false);
    } else if (building.typeId === 'basque_caserio') {
      addChimneySmoke(exteriorShell ?? root, bw * 0.22, 7.6 + (building.level - 1) * 1.3, -bd * 0.18, false);
    } else if (building.typeId === 'bakery_cafe') {
      addChimneySmoke(exteriorShell ?? root, -bw * 0.28, 6.4 + (building.level - 1) * 1.2, -bd * 0.26, false);
    } else if (building.typeId === 'agro_mill' || building.typeId === 'txakoli_winery') {
      addChimneySmoke(exteriorShell ?? root, bw * 0.3, 6.6 + (building.level - 1) * 1.2, -bd * 0.24, true);
    } else if (building.typeId === 'shipyard_metal') {
      addChimneySmoke(exteriorShell ?? root, -bw * 0.32, 8.2 + (building.level - 1) * 1.2, -bd * 0.28, true);
    }
  }

  root.traverse((obj: THREE.Object3D) => {
    if (obj.userData.entityType !== 'furniture' && obj.userData.entityType !== 'arch') {
      obj.userData.entityType = 'building';
      obj.userData.buildingId = building.id;
    }
  });

  return {
    buildingId: building.id,
    root,
    exteriorShell,
    interiorGroup,
    secondFloorGroup,
    interiorLight,
    lampLights,
    alwaysShowInterior,
    selectionOutline,
    animatedParts,
  };
}
