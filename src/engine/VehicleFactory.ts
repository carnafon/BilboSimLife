import * as THREE from 'three';
import { PetItem, VehicleType } from '../types/game';
import { createSoftShadowTexture } from './textures';

export interface VehicleVisual {
  group: THREE.Group;
  headlights: THREE.MeshStandardMaterial;
  taillights: THREE.MeshStandardMaterial;
}

export interface SchoolBusVisual extends VehicleVisual {
  flashers: THREE.MeshStandardMaterial;
  stopSignPivot: THREE.Group;
  passengerHeads: THREE.Object3D[];
}

export interface EmergencyVehicleVisual extends VehicleVisual {
  sirenRed: THREE.MeshStandardMaterial;
  sirenBlue: THREE.MeshStandardMaterial;
  waterJet?: THREE.Mesh;
}

export interface PetVisualRig {
  root: THREE.Group;
  legs: THREE.Mesh[];
  tailPivot: THREE.Group;
  headGroup: THREE.Group;
  species: 'dog' | 'cat';
}

const WHEEL_GEO = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 14);
WHEEL_GEO.rotateZ(Math.PI / 2);
const WHEEL_MAT = new THREE.MeshStandardMaterial({ color: '#141519', roughness: 0.86 });
const RIM_MAT = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.22, metalness: 0.88 });
const CHROME_MAT = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.16, metalness: 0.92 });
const GLASS_MAT = new THREE.MeshPhysicalMaterial({
  color: '#172536',
  roughness: 0.06,
  metalness: 0.25,
  clearcoat: 1.0,
  clearcoatRoughness: 0.05,
  envMapIntensity: 1.45,
});

let sharedVehShadowMat: THREE.MeshBasicMaterial | null = null;
function addGroundContactShadow(group: THREE.Group, w: number, l: number) {
  if (!sharedVehShadowMat) {
    sharedVehShadowMat = new THREE.MeshBasicMaterial({
      map: createSoftShadowTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
  }
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(w, l), sharedVehShadowMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.02, 0);
  group.add(pad);
}

function addWheels(group: THREE.Group, positions: Array<[number, number, number]>) {
  for (const [x, y, z] of positions) {
    const w = new THREE.Mesh(WHEEL_GEO, WHEEL_MAT);
    w.position.set(x, y, z);
    w.castShadow = true;
    group.add(w);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 8), RIM_MAT);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(x, y, z);
    group.add(rim);
  }
}

export function createDeliveryTruckMesh(cargoColor: string): VehicleVisual {
  const group = new THREE.Group();
  addGroundContactShadow(group, 2.55, 5.25);

  const cabMat = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    roughness: 0.22,
    metalness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.3,
  });
  const cargoMat = new THREE.MeshPhysicalMaterial({
    color: cargoColor,
    roughness: 0.36,
    metalness: 0.16,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.7,
    metalness: 0.4,
  });

  // Chassis + chrome front bumper
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 4.4), chassisMat);
  chassis.position.set(0, 0.48, 0);
  chassis.castShadow = true;
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 0.16), CHROME_MAT);
  bumper.position.set(0, 0.56, 2.2);
  group.add(chassis, bumper);

  // Cab (front is +Z) + aerodynamic roof fairing + grille + side mirrors
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.38, 1.35), cabMat);
  cab.position.set(0, 1.28, 1.48);
  cab.castShadow = true;
  const fairing = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.34, 0.85), cabMat);
  fairing.position.set(0, 2.12, 1.18);
  fairing.rotation.x = 0.22;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.36, 0.08), CHROME_MAT);
  grille.position.set(0, 0.94, 2.16);
  [-0.94, 0.94].forEach((mx) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.14), chassisMat);
    mirror.position.set(mx, 1.45, 1.9);
    group.add(mirror);
  });
  group.add(cab, fairing, grille);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.62, 0.1), GLASS_MAT);
  windshield.position.set(0, 1.5, 2.13);
  group.add(windshield);

  // Cargo box
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.78, 2.85), cargoMat);
  cargo.position.set(0, 1.5, -0.72);
  cargo.castShadow = true;
  group.add(cargo);

  // White stripe on cargo
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.22, 2.65),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }),
  );
  stripe.position.set(0, 1.5, -0.72);
  group.add(stripe);

  // Lights
  const headlights = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 0.3,
  });
  const taillights = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#ef4444',
    emissiveIntensity: 0.3,
  });

  [-0.58, 0.58].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headlights);
    hl.position.set(x, 0.85, 2.16);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.08), taillights);
    tl.position.set(x, 0.68, -2.18);
    group.add(tl);
  });

  addWheels(group, [
    [-0.86, 0.32, 1.45],
    [0.86, 0.32, 1.45],
    [-0.86, 0.32, -1.25],
    [0.86, 0.32, -1.25],
  ]);

  return { group, headlights, taillights };
}

export function createTownCarMesh(paintHex: string): VehicleVisual {
  const group = new THREE.Group();
  addGroundContactShadow(group, 2.25, 4.15);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    roughness: 0.18,
    metalness: 0.48,
    clearcoat: 0.95,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.4,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.65, metalness: 0.3 });

  // Sculpted lower body + sleek front hood slope + bumpers
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.54, 3.45), bodyMat);
  lower.position.set(0, 0.56, 0);
  lower.castShadow = true;
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.18, 0.14), trimMat);
  frontBumper.position.set(0, 0.38, 1.72);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.18, 0.14), trimMat);
  rearBumper.position.set(0, 0.38, -1.72);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.06), CHROME_MAT);
  grille.position.set(0, 0.58, 1.74);
  group.add(lower, frontBumper, rearBumper, grille);

  // Tapered greenhouse cabin + angled front/rear windshields + side mirrors
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.5, 1.66), bodyMat);
  cabin.position.set(0, 1.04, -0.14);
  cabin.castShadow = true;
  group.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.38, 1.48), GLASS_MAT);
  glass.position.set(0, 1.03, -0.14);
  const frontWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.46, 0.08), GLASS_MAT);
  frontWindshield.position.set(0, 1.01, 0.72);
  frontWindshield.rotation.x = -0.45;
  const rearWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.44, 0.08), GLASS_MAT);
  rearWindshield.position.set(0, 1.01, -0.98);
  rearWindshield.rotation.x = 0.42;
  [-0.84, 0.84].forEach((mx) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.1), bodyMat);
    mirror.position.set(mx, 0.86, 0.46);
    group.add(mirror);
  });
  group.add(glass, frontWindshield, rearWindshield);

  const headlights = new THREE.MeshStandardMaterial({
    color: '#fefce8',
    emissive: '#fef08a',
    emissiveIntensity: 0.3,
  });
  const taillights = new THREE.MeshStandardMaterial({
    color: '#b91c1c',
    emissive: '#ef4444',
    emissiveIntensity: 0.3,
  });

  [-0.52, 0.52].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.06), headlights);
    hl.position.set(x, 0.62, 1.73);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.06), taillights);
    tl.position.set(x, 0.62, -1.73);
    group.add(tl);
  });

  addWheels(group, [
    [-0.78, 0.29, 1.05],
    [0.78, 0.29, 1.05],
    [-0.78, 0.29, -1.05],
    [0.78, 0.29, -1.05],
  ]);

  return { group, headlights, taillights };
}

/** Iconic yellow 3D School Bus with flashing roof beacons, swing-out red STOP sign & visible child passengers! */
export function createSchoolBusMesh(): SchoolBusVisual {
  const group = new THREE.Group();
  addGroundContactShadow(group, 2.75, 6.3);

  const yellowMat = new THREE.MeshPhysicalMaterial({
    color: '#facc15',
    roughness: 0.22,
    metalness: 0.16,
    clearcoat: 0.88,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.25,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    roughness: 0.35,
    metalness: 0.15,
  });
  const blackTrimMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.65,
    metalness: 0.35,
  });
  const glassBusMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.12,
    metalness: 0.45,
    transparent: true,
    opacity: 0.62,
  });

  // Undercarriage chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.3, 5.55), blackTrimMat);
  chassis.position.set(0, 0.48, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Classic front engine nose (+Z is forward!)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.92, 1.05), yellowMat);
  nose.position.set(0, 1.04, 2.26);
  nose.castShadow = true;
  group.add(nose);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.48, 0.08), blackTrimMat);
  grille.position.set(0, 0.94, 2.79);
  group.add(grille);

  // Main bus lower body (beneath window line)
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.98, 4.45), yellowMat);
  lowerBody.position.set(0, 1.08, -0.45);
  lowerBody.castShadow = true;
  group.add(lowerBody);

  // Iconic black horizontal rub rails along both sides
  [-1.02, 1.02].forEach((sx) => {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 4.46), blackTrimMat);
    stripe.position.set(sx, 1.18, -0.45);
    group.add(stripe);
  });

  // Upper window band + roof cap
  const frontWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.72, 0.08), glassBusMat);
  frontWindshield.position.set(0, 1.9, 1.78);
  group.add(frontWindshield);

  const sideWindowsL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 4.1), glassBusMat);
  sideWindowsL.position.set(-1.0, 1.9, -0.45);
  const sideWindowsR = sideWindowsL.clone();
  sideWindowsR.position.x = 1.0;
  group.add(sideWindowsL, sideWindowsR);

  // Window pillars along bus length
  for (let pz = -2.4; pz <= 1.65; pz += 0.82) {
    [-1.0, 1.0].forEach((sx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.74, 0.1), yellowMat);
      post.position.set(sx, 1.9, pz);
      group.add(post);
    });
  }

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.78, 0.14), yellowMat);
  backWall.position.set(0, 1.9, -2.62);
  group.add(backWall);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.24, 4.55), roofMat);
  roof.position.set(0, 2.38, -0.45);
  roof.castShadow = true;
  group.add(roof);

  // Roof "BUS ESCOLAR" header bar + flashing warning beacons!
  const flashers = new THREE.MeshStandardMaterial({
    color: '#f97316',
    emissive: '#ef4444',
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });
  [-0.72, 0.72].forEach((fx) => {
    const frontFlash = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), flashers);
    frontFlash.position.set(fx, 2.46, 1.82);
    const backFlash = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), flashers);
    backFlash.position.set(fx, 2.46, -2.68);
    group.add(frontFlash, backFlash);
  });

  // Swing-out red STOP sign arm on driver side (-X)
  const stopSignPivot = new THREE.Group();
  stopSignPivot.position.set(-1.04, 1.48, 1.2);
  const stopPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.05, 8),
    new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 0.35 }),
  );
  stopPlate.rotation.z = Math.PI / 2;
  stopPlate.position.set(0, 0, -0.26);
  stopSignPivot.add(stopPlate);
  group.add(stopSignPivot);

  // Visible seated student silhouettes inside the windows (shown dynamically when kids board!)
  const passengerHeads: THREE.Object3D[] = [];
  const headColors = ['#e8be9e', '#edc4a6', '#dfb18d', '#f1ccb0', '#d4a17e', '#e8be9e'];
  const shirtColors = ['#f59e0b', '#0284c7', '#e11d48', '#10b981', '#8b5cf6', '#ec4899'];
  const seatPositions: Array<[number, number]> = [
    [-0.5, 0.9], [0.5, 0.9],
    [-0.5, -0.15], [0.5, -0.15],
    [-0.5, -1.2], [0.5, -1.2],
  ];
  seatPositions.forEach(([px, pz], idx) => {
    const kid = new THREE.Group();
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 8, 8),
      new THREE.MeshStandardMaterial({ color: headColors[idx % headColors.length], roughness: 0.65 }),
    );
    head.position.set(px, 1.94, pz);
    const shoulders = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.26, 0.24),
      new THREE.MeshStandardMaterial({ color: shirtColors[idx % shirtColors.length], roughness: 0.75 }),
    );
    shoulders.position.set(px, 1.72, pz);
    kid.add(head, shoulders);
    kid.visible = false;
    group.add(kid);
    passengerHeads.push(kid);
  });

  // Headlights & Taillights
  const headlights = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 0.35,
  });
  const taillights = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#ef4444',
    emissiveIntensity: 0.35,
  });
  [-0.62, 0.62].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.08), headlights);
    hl.position.set(lx, 0.96, 2.8);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.08), taillights);
    tl.position.set(lx, 0.95, -2.7);
    group.add(hl, tl);
  });

  addWheels(group, [
    [-0.98, 0.34, 1.78],
    [0.98, 0.34, 1.78],
    [-0.98, 0.34, -1.52],
    [0.98, 0.34, -1.52],
  ]);

  return { group, headlights, taillights, flashers, stopSignPivot, passengerHeads };
}

/** Evaluates position & yaw along a polyline for t in [0..1] */
export function samplePolyline(
  pts: Array<{ x: number; z: number }>,
  t: number,
): { x: number; z: number; yaw: number } {
  if (pts.length === 0) return { x: 0, z: 0, yaw: 0 };
  if (pts.length === 1) return { x: pts[0].x, z: pts[0].z, yaw: 0 };

  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    segLens.push(d);
    totalLen += d;
  }
  if (totalLen < 0.001) return { x: pts[0].x, z: pts[0].z, yaw: 0 };

  const targetDist = Math.max(0, Math.min(1, t)) * totalLen;
  let accum = 0;
  for (let i = 0; i < segLens.length; i++) {
    const seg = segLens[i];
    if (accum + seg >= targetDist || i === segLens.length - 1) {
      const localT = seg > 0.0001 ? (targetDist - accum) / seg : 0;
      const a = pts[i];
      const b = pts[i + 1];
      return {
        x: a.x + (b.x - a.x) * localT,
        z: a.z + (b.z - a.z) * localT,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
      };
    }
    accum += seg;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, z: last.z, yaw: 0 };
}

/** 3D Bilbao Red Fire Engine with roof ladder, flashing beacons & water spray jet! */
export function createFireTruckMesh(): EmergencyVehicleVisual {
  const group = new THREE.Group();
  addGroundContactShadow(group, 2.7, 6.0);

  const redMat = new THREE.MeshPhysicalMaterial({
    color: '#dc2626',
    roughness: 0.2,
    metalness: 0.25,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, metalness: 0.35 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 5.2), darkMat);
  chassis.position.set(0, 0.48, 0);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.48, 1.55), redMat);
  cab.position.set(0, 1.34, 1.72);
  cab.castShadow = true;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 0.08), GLASS_MAT);
  windshield.position.set(0, 1.62, 2.5);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.56, 3.35), redMat);
  body.position.set(0, 1.38, -0.78);
  body.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.22, 4.95), whiteMat);
  stripe.position.set(0, 1.18, 0.02);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.24, 0.18), CHROME_MAT);
  bumper.position.set(0, 0.56, 2.62);

  // Chrome extendable roof ladder
  [-0.26, 0.26].forEach((lx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 3.55), CHROME_MAT);
    rail.position.set(lx, 2.3, -0.6);
    group.add(rail);
  });
  for (let r = -2.1; r <= 0.9; r += 0.42) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.06), CHROME_MAT);
    rung.position.set(0, 2.3, r);
    group.add(rung);
  }

  // Flashing red & blue roof lightbar
  const sirenRed = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.4 });
  const sirenBlue = new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#38bdf8', emissiveIntensity: 0.4 });
  const barL = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.24), sirenRed);
  barL.position.set(-0.36, 2.18, 1.9);
  const barR = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.24), sirenBlue);
  barR.position.set(0.36, 2.18, 1.9);

  // Pressurized water spray cone (visible while extinguishing a fire!)
  const waterJet = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 5.2, 12, 1, true),
    new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    }),
  );
  waterJet.rotation.x = Math.PI / 2 - 0.15;
  waterJet.position.set(0, 2.15, 4.4);
  waterJet.visible = false;

  const headlights = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 0.5 });
  const taillights = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 0.5 });
  [-0.64, 0.64].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.08), headlights);
    hl.position.set(x, 0.88, 2.52);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.08), taillights);
    tl.position.set(x, 0.86, -2.48);
    group.add(hl, tl);
  });

  group.add(chassis, cab, windshield, body, stripe, bumper, barL, barR, waterJet);
  addWheels(group, [
    [-0.95, 0.34, 1.65],
    [0.95, 0.34, 1.65],
    [-0.95, 0.34, -1.35],
    [0.95, 0.34, -1.35],
  ]);

  return { group, headlights, taillights, sirenRed, sirenBlue, waterJet };
}

/** 3D Bilbao Municipal Police Patrol Car with flashing blue/red lightbar */
export function createPoliceCarMesh(): EmergencyVehicleVisual {
  const base = createTownCarMesh('#f8fafc');
  const navyMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.3, metalness: 0.35 });
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.22, 3.48), navyMat);
  stripe.position.set(0, 0.58, 0);
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 1.15), navyMat);
  hoodStripe.position.set(0, 0.85, 1.05);

  const sirenRed = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.5 });
  const sirenBlue = new THREE.MeshStandardMaterial({ color: '#2563eb', emissive: '#38bdf8', emissiveIntensity: 0.5 });
  const barL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.2), sirenBlue);
  barL.position.set(-0.28, 1.37, -0.14);
  const barR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.2), sirenRed);
  barR.position.set(0.28, 1.37, -0.14);

  base.group.add(stripe, hoodStripe, barL, barR);
  return { ...base, sirenRed, sirenBlue };
}

/** Personal Baski outdoor transport attached cleanly underneath a commuting Baski */
export function createPersonalVehicleMesh(type: Exclude<VehicleType, 'none'>): THREE.Group {
  const g = new THREE.Group();
  const tireMat = WHEEL_MAT;
  const frameColor = type === 'bike' ? '#10b981' : type === 'scooter' ? '#0284c7' : '#ef4444';
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: frameColor,
    roughness: 0.22,
    metalness: 0.55,
    clearcoat: 0.9,
  });

  if (type === 'bike') {
    const wGeo = new THREE.TorusGeometry(0.26, 0.045, 8, 16);
    wGeo.rotateY(Math.PI / 2);
    const wF = new THREE.Mesh(wGeo, tireMat);
    wF.position.set(0, 0.26, 0.52);
    const wB = new THREE.Mesh(wGeo, tireMat);
    wB.position.set(0, 0.26, -0.52);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 1.08), frameMat);
    bar.position.set(0, 0.52, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 6), CHROME_MAT);
    stem.position.set(0, 0.64, 0.44);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.05), tireMat);
    handle.position.set(0, 0.88, 0.44);
    g.add(wF, wB, bar, stem, handle);
  } else if (type === 'scooter') {
    const wGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12);
    wGeo.rotateZ(Math.PI / 2);
    const wF = new THREE.Mesh(wGeo, tireMat);
    wF.position.set(0, 0.2, 0.62);
    const wB = new THREE.Mesh(wGeo, tireMat);
    wB.position.set(0, 0.2, -0.55);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 1.2), frameMat);
    deck.position.set(0, 0.34, 0);
    const frontShield = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.66, 0.24), frameMat);
    frontShield.position.set(0, 0.66, 0.52);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.58), tireMat);
    seat.position.set(0, 0.58, -0.22);
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 1.5 }),
    );
    lamp.position.set(0, 0.82, 0.65);
    g.add(wF, wB, deck, frontShield, seat, lamp);
  } else {
    // Sleek compact EV car (open-top sporty convertible so your Baski stays clearly visible inside!)
    const car = createTownCarMesh('#0ea5e9');
    car.group.scale.setScalar(0.76);
    g.add(car.group);
  }
  return g;
}

/** Adorable 3D Pet Rig (Dog or Cat) with ears, snout, collar, trotting legs & wagging tail */
export function createPetRig(pet: PetItem): PetVisualRig {
  const root = new THREE.Group();
  const isDog = pet.species === 'dog';
  const furMat = new THREE.MeshStandardMaterial({ color: pet.breedColor || '#c98e46', roughness: 0.85 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35 });
  const collarMat = new THREE.MeshStandardMaterial({ color: isDog ? '#ef4444' : '#38bdf8', roughness: 0.4 });
  const scale = isDog ? 1.0 : 0.78;

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32 * scale, 0.26 * scale, 0.56 * scale), furMat);
  body.position.set(0, 0.3 * scale, 0);
  body.castShadow = true;
  root.add(body);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14 * scale, 0.025 * scale, 6, 12), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.36 * scale, 0.24 * scale);
  root.add(collar);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.44 * scale, 0.3 * scale);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26 * scale, 0.24 * scale, 0.26 * scale), furMat);
  head.castShadow = true;
  const snout = new THREE.Mesh(
    new THREE.BoxGeometry((isDog ? 0.14 : 0.1) * scale, 0.11 * scale, (isDog ? 0.14 : 0.08) * scale),
    furMat,
  );
  snout.position.set(0, -0.04 * scale, 0.16 * scale);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03 * scale, 6, 6), noseMat);
  nose.position.set(0, -0.01 * scale, (isDog ? 0.23 : 0.2) * scale);
  headGroup.add(head, snout, nose);

  // Eyes
  [-0.065, 0.065].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024 * scale, 6, 6), noseMat);
    eye.position.set(ex * scale, 0.04 * scale, 0.13 * scale);
    headGroup.add(eye);
  });

  // Ears (floppy for dog, pointy triangles for cat)
  [-0.1, 0.1].forEach((ex) => {
    const ear = isDog
      ? new THREE.Mesh(new THREE.BoxGeometry(0.07 * scale, 0.16 * scale, 0.09 * scale), furMat)
      : new THREE.Mesh(new THREE.ConeGeometry(0.065 * scale, 0.14 * scale, 4), furMat);
    ear.position.set(ex * scale, (isDog ? 0.03 : 0.16) * scale, 0.01);
    headGroup.add(ear);
  });
  root.add(headGroup);

  // 4 animated legs
  const legGeo = new THREE.BoxGeometry(0.08 * scale, 0.22 * scale, 0.08 * scale);
  const legs: THREE.Mesh[] = [];
  for (const [lx, lz] of [
    [-0.1, 0.18],
    [0.1, 0.18],
    [-0.1, -0.18],
    [0.1, -0.18],
  ]) {
    const leg = new THREE.Mesh(legGeo, furMat);
    leg.position.set(lx * scale, 0.11 * scale, lz * scale);
    leg.castShadow = true;
    root.add(leg);
    legs.push(leg);
  }

  // Animated wagging tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.36 * scale, -0.28 * scale);
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.06 * scale, 0.06 * scale, (isDog ? 0.26 : 0.36) * scale),
    furMat,
  );
  tail.position.set(0, 0.08 * scale, -(isDog ? 0.12 : 0.16) * scale);
  tail.rotation.x = isDog ? 0.6 : 0.95;
  tailPivot.add(tail);
  root.add(tailPivot);

  return { root, legs, tailPivot, headGroup, species: pet.species };
}

export function animatePetRig(rig: PetVisualRig, isMoving: boolean, elapsed: number) {
  const phase = elapsed * (isMoving ? 13 : 3.2);
  if (isMoving) {
    rig.legs[0].rotation.x = Math.sin(phase) * 0.55;
    rig.legs[3].rotation.x = Math.sin(phase) * 0.55;
    rig.legs[1].rotation.x = -Math.sin(phase) * 0.55;
    rig.legs[2].rotation.x = -Math.sin(phase) * 0.55;
    rig.root.position.y = Math.abs(Math.sin(phase)) * 0.04;
  } else {
    rig.legs.forEach((l) => (l.rotation.x *= 0.85));
    rig.root.position.y = 0;
  }
  rig.tailPivot.rotation.y = Math.sin(elapsed * (rig.species === 'dog' ? 9.5 : 3.2)) * (rig.species === 'dog' ? 0.55 : 0.32);
  rig.headGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.12;
}
