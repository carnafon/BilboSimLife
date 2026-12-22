import * as THREE from 'three';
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
