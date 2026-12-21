import * as THREE from 'three';

export interface VehicleVisual {
  group: THREE.Group;
  headlights: THREE.MeshStandardMaterial;
  taillights: THREE.MeshStandardMaterial;
}

const WHEEL_GEO = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12);
WHEEL_GEO.rotateZ(Math.PI / 2);
const WHEEL_MAT = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 });
const RIM_MAT = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.3, metalness: 0.8 });
const GLASS_MAT = new THREE.MeshStandardMaterial({
  color: '#1e293b',
  roughness: 0.12,
  metalness: 0.65,
});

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

  const cabMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.3,
    metalness: 0.35,
  });
  const cargoMat = new THREE.MeshStandardMaterial({
    color: cargoColor,
    roughness: 0.45,
    metalness: 0.2,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.7,
    metalness: 0.4,
  });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 4.4), chassisMat);
  chassis.position.set(0, 0.48, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Cab (front is +Z)
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.38, 1.35), cabMat);
  cab.position.set(0, 1.28, 1.48);
  cab.castShadow = true;
  group.add(cab);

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

  const bodyMat = new THREE.MeshStandardMaterial({
    color: paintHex,
    roughness: 0.24,
    metalness: 0.58,
  });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.56, 3.45), bodyMat);
  lower.position.set(0, 0.56, 0);
  lower.castShadow = true;
  group.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.52, 1.72), bodyMat);
  cabin.position.set(0, 1.05, -0.12);
  cabin.castShadow = true;
  group.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 1.56), GLASS_MAT);
  glass.position.set(0, 1.05, -0.1);
  group.add(glass);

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
