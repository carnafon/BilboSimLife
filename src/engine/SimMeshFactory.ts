import * as THREE from 'three';
import { Sim, SimAppearance } from '../types/game';

export interface SimVisualRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
  plumbob: THREE.Mesh;
  selectionRing: THREE.Mesh;
  simId: string;
  appearanceHash: string;
}

export function hashAppearance(a: SimAppearance): string {
  return JSON.stringify(a);
}

/**
 * Builds a realistic articulated 3D Baski character from a SimAppearance.
 * Reused both inside the live 3D Bilbao world and inside the 3D Baski Creator Studio!
 */
export function createBaskiModel(appearance: SimAppearance, simId = 'preview'): SimVisualRig {
  const root = new THREE.Group();
  root.userData = { entityType: 'sim', simId };

  const heightScale = appearance.heightScale || 1;
  const buildScale = appearance.buildScale || 1;
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.set(buildScale, heightScale, buildScale);
  root.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({
    color: appearance.skinColor,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: appearance.hairColor,
    roughness: 0.72,
    metalness: 0.06,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: appearance.shirtColor,
    roughness: 0.76,
    metalness: 0.04,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: appearance.accentColor,
    roughness: 0.68,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: appearance.pantsColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: appearance.shoeColor || '#1e1b18',
    roughness: 0.5,
    metalness: 0.08,
  });

  // Legs
  const makeLeg = (xOffset: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOffset, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.42, 12), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    legGroup.add(thigh);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.36, 12), pantsMat);
    calf.position.y = -0.57;
    calf.castShadow = true;
    legGroup.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.085, 0.23), shoeMat);
    shoe.position.set(0, -0.74, 0.04);
    shoe.castShadow = true;
    legGroup.add(shoe);

    return legGroup;
  };

  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);
  bodyPivot.add(leftLeg, rightLeg);

  // Pelvis + Belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.18, 14), pantsMat);
  pelvis.position.y = 0.84;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.175, 0.045, 14),
    new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.45, metalness: 0.3 }),
  );
  belt.position.y = 0.91;
  bodyPivot.add(belt);

  // Torso (styled by topStyle)
  const topStyle = appearance.topStyle || 'tshirt';
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.158, 0.52, 14), shirtMat);
  torso.position.y = 1.16;
  torso.scale.set(1.08, 1, 0.74);
  torso.castShadow = true;
  bodyPivot.add(torso);

  if (topStyle === 'jacket') {
    // Open jacket lapels & inner shirt front
    const innerShirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.08), accentMat);
    innerShirt.position.set(0, 1.16, 0.125);
    bodyPivot.add(innerShirt);

    const coatTail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.2, 12, 1, true), shirtMat);
    coatTail.position.y = 0.86;
    coatTail.scale.set(1.06, 1, 0.78);
    bodyPivot.add(coatTail);
  } else if (topStyle === 'shirt') {
    // Crisp collar + tie/placket accent
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.06), accentMat);
    placket.position.set(0, 1.16, 0.13);
    bodyPivot.add(placket);
  } else if (topStyle === 'sweater') {
    // Knit turtleneck / scarf collar
    const knitCollar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.036, 8, 16), accentMat);
    knitCollar.rotation.x = Math.PI / 2;
    knitCollar.position.y = 1.43;
    bodyPivot.add(knitCollar);
  }

  // Subtle shoulder collar trim
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.145, 0.075, 12), accentMat);
  collar.position.y = 1.41;
  bodyPivot.add(collar);

  // Arms
  const longSleeve = topStyle === 'jacket' || topStyle === 'sweater' || topStyle === 'shirt';
  const makeArm = (xOffset: number) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(xOffset, 1.37, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.056, 0.28, 10), shirtMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.044, 0.26, 10),
      longSleeve ? shirtMat : skinMat,
    );
    forearm.position.y = -0.39;
    forearm.castShadow = true;
    armGroup.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    hand.position.y = -0.53;
    armGroup.add(hand);

    return armGroup;
  };

  const leftArm = makeArm(-0.255);
  const rightArm = makeArm(0.255);
  bodyPivot.add(leftArm, rightArm);

  // Neck + Head
  const head = new THREE.Group();
  head.position.y = 1.48;
  bodyPivot.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.1, 10), skinMat);
  neck.position.y = 0.02;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.148, 18, 16), skinMat);
  skull.position.y = 0.18;
  skull.scale.set(0.92, 1.05, 0.96);
  skull.castShadow = true;
  head.add(skull);

  // Eyes (sclera + colored iris)
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2 });
  const irisMat = new THREE.MeshStandardMaterial({
    color: appearance.eyeColor || '#2c1e16',
    roughness: 0.15,
  });
  [-0.047, 0.047].forEach((ex) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), scleraMat);
    sclera.position.set(ex, 0.195, 0.123);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), irisMat);
    iris.position.set(ex, 0.195, 0.134);
    head.add(sclera, iris);
  });

  // Eyebrows
  [-0.047, 0.047].forEach((ex) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.01, 0.015), hairMat);
    brow.position.set(ex, 0.226, 0.128);
    head.add(brow);
  });

  // Facial hair
  const facialHair = appearance.facialHair || 'none';
  if (facialHair === 'beard' || facialHair === 'stubble') {
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.142, 14, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.42),
      hairMat,
    );
    beard.position.set(0, facialHair === 'beard' ? 0.155 : 0.165, 0.018);
    beard.scale.set(0.94, facialHair === 'beard' ? 1.06 : 0.85, 0.95);
    head.add(beard);
  }
  if (facialHair === 'mustache' || facialHair === 'beard') {
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.022, 0.028), hairMat);
    stache.position.set(0, 0.132, 0.132);
    head.add(stache);
  }

  // Hair styles
  const hairStyle = appearance.hairStyle || 'short';
  if (hairStyle !== 'buzz') {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.158, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat,
    );
    hairCap.position.set(0, 0.2, -0.01);
    hairCap.castShadow = true;
    head.add(hairCap);
  } else {
    const buzz = new THREE.Mesh(
      new THREE.SphereGeometry(0.151, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hairMat,
    );
    buzz.position.set(0, 0.195, -0.005);
    head.add(buzz);
  }

  if (hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), hairMat);
    bun.position.set(0, 0.27, -0.14);
    head.add(bun);
  } else if (hairStyle === 'ponytail') {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 10), hairMat);
    tail.position.set(0, 0.14, -0.17);
    tail.rotation.x = 0.28;
    head.add(tail);
  } else if (hairStyle === 'wavy' || hairStyle === 'bob') {
    const backHair = new THREE.Mesh(
      new THREE.CylinderGeometry(0.142, 0.154, hairStyle === 'wavy' ? 0.26 : 0.16, 14),
      hairMat,
    );
    backHair.position.set(0, hairStyle === 'wavy' ? 0.09 : 0.12, -0.045);
    head.add(backHair);
  } else if (hairStyle === 'curly') {
    const curls: Array<[number, number, number, number]> = [
      [0, 0.31, -0.01, 0.095],
      [-0.1, 0.27, 0.02, 0.085],
      [0.1, 0.27, 0.02, 0.085],
      [-0.11, 0.22, -0.07, 0.08],
      [0.11, 0.22, -0.07, 0.08],
      [0, 0.26, -0.11, 0.09],
    ];
    for (const [cx, cy, cz, r] of curls) {
      const c = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), hairMat);
      c.position.set(cx, cy, cz);
      head.add(c);
    }
  }

  // Glasses / Sunglasses
  const glasses = appearance.glasses || 'none';
  if (glasses !== 'none') {
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.3,
      metalness: 0.7,
    });
    const lensMat =
      glasses === 'sunglasses'
        ? new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.1, metalness: 0.85 })
        : new THREE.MeshStandardMaterial({
            color: '#bae6fd',
            transparent: true,
            opacity: 0.35,
            roughness: 0.1,
          });
    [-0.048, 0.048].forEach((gx) => {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0055, 6, 14), frameMat);
      frame.position.set(gx, 0.195, 0.145);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.028, 12), lensMat);
      lens.position.set(gx, 0.195, 0.144);
      head.add(frame, lens);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.007, 0.008), frameMat);
    bridge.position.set(0, 0.198, 0.145);
    head.add(bridge);
  }

  // Hats — including the iconic Basque Txapela!!
  const hat = appearance.hat || 'none';
  const hatMat = new THREE.MeshStandardMaterial({
    color: appearance.hatColor || '#111827',
    roughness: 0.88,
    metalness: 0.04,
  });
  if (hat === 'txapela') {
    // Classic flat tilted Basque beret (Txapela) with top txortena stem!
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.165, 0.068, 22), hatMat);
    beret.position.set(0.018, 0.325, -0.01);
    beret.rotation.z = -0.14;
    beret.rotation.x = -0.08;
    beret.castShadow = true;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.042, 6), hatMat);
    stem.position.set(0.025, 0.37, -0.012);
    head.add(beret, stem);
  } else if (hat === 'cap') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.162, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hatMat,
    );
    dome.position.set(0, 0.215, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.14), hatMat);
    visor.position.set(0, 0.255, 0.145);
    visor.rotation.x = 0.12;
    head.add(dome, visor);
  }

  // Translucent Baski Plumbob crystal above head
  const plumbobGeo = new THREE.OctahedronGeometry(0.18, 0);
  plumbobGeo.scale(0.75, 1.45, 0.75);
  const plumbobMat = new THREE.MeshStandardMaterial({
    color: '#10b981',
    emissive: '#10b981',
    emissiveIntensity: 0.65,
    roughness: 0.15,
    metalness: 0.2,
    transparent: true,
    opacity: 0.92,
  });
  const plumbob = new THREE.Mesh(plumbobGeo, plumbobMat);
  plumbob.position.y = 2.4;
  plumbob.visible = false;
  root.add(plumbob);

  const ringGeo = new THREE.RingGeometry(0.45, 0.6, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide,
  });
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.position.y = 0.04;
  selectionRing.visible = false;
  root.add(selectionRing);

  root.traverse((obj: THREE.Object3D) => {
    obj.userData.entityType = 'sim';
    obj.userData.simId = simId;
  });

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    plumbob,
    selectionRing,
    simId,
    appearanceHash: hashAppearance(appearance),
  };
}

export function createSimRig(sim: Sim): SimVisualRig {
  return createBaskiModel(sim.appearance, sim.id);
}

export function animateSimRig(
  rig: SimVisualRig,
  sim: Sim,
  elapsed: number,
  isSelected: boolean,
  isVisible: boolean,
  smoothLerpAlpha = 1,
) {
  rig.root.visible = isVisible;
  if (!isVisible) return;

  if (smoothLerpAlpha < 1) {
    const dist = Math.hypot(sim.x - rig.root.position.x, sim.z - rig.root.position.z);
    if (dist > 8 || (rig.root.position.x === 0 && rig.root.position.z === 0)) {
      rig.root.position.set(sim.x, 0, sim.z);
    } else {
      rig.root.position.x += (sim.x - rig.root.position.x) * smoothLerpAlpha;
      rig.root.position.z += (sim.z - rig.root.position.z) * smoothLerpAlpha;
    }
    let deltaAngle = sim.facing - rig.root.rotation.y;
    while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
    while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
    rig.root.rotation.y += deltaAngle * smoothLerpAlpha;
  } else {
    rig.root.position.set(sim.x, 0, sim.z);
    rig.root.rotation.y = sim.facing;
  }

  const stage = sim.lifeStage ?? (sim.age < 12 ? 'child' : sim.age < 18 ? 'teen' : sim.age >= 63 ? 'elder' : 'adult');
  const stageHeightMult =
    stage === 'child'
      ? 0.62
      : stage === 'teen'
        ? 0.86
        : stage === 'elder'
          ? sim.age >= 75
            ? 0.9
            : 0.94
          : 1.0;
  const hScale = (sim.appearance.heightScale || 1) * stageHeightMult;
  const bScale = (sim.appearance.buildScale || 1) * (stage === 'child' ? 0.78 : stage === 'elder' && sim.age >= 75 ? 0.95 : 1.0);
  const floorOffset = sim.currentBuildingId && (sim.currentFloor ?? 0) === 1 ? 2.86 : 0;
  const ridingVehicle =
    sim.activity === 'walking' && !sim.currentBuildingId && sim.ownedVehicle && sim.ownedVehicle !== 'none'
      ? sim.ownedVehicle
      : null;
  const baseY =
    (sim.mountY ?? (sim.currentBuildingId ? 0.24 : ridingVehicle ? (ridingVehicle === 'ev_car' ? 0.34 : 0.42) : 0)) +
    floorOffset;
  const mountedType = sim.mountedFurnitureType ?? null;
  rig.bodyPivot.scale.set(bScale, hScale, bScale);
  rig.bodyPivot.position.set(0, baseY, 0);
  // Subtle aged posture stoop for senior elders (72+) when standing/walking
  const elderStoop = stage === 'elder' && sim.age >= 72 ? 0.08 : 0;
  rig.bodyPivot.rotation.set(elderStoop, 0, 0);
  rig.head.rotation.set(0, 0, 0);

  if (sim.activity === 'walking') {
    if (ridingVehicle) {
      // Riding personal Bike / Electric Scooter / EV Car outdoors!
      rig.bodyPivot.position.y = baseY;
      rig.leftLeg.rotation.x = -0.85;
      rig.rightLeg.rotation.x = ridingVehicle === 'bike' ? -0.45 + Math.sin(elapsed * 12) * 0.45 : -0.85;
      rig.leftArm.rotation.x = -0.78;
      rig.rightArm.rotation.x = -0.78;
    } else {
      const phase = elapsed * 8.5 + sim.x * 0.4;
      const swing = Math.sin(phase) * 0.58;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.72;
      rig.rightArm.rotation.x = swing * 0.72;
      rig.bodyPivot.position.y = baseY + Math.abs(Math.sin(phase)) * 0.05;
    }
  } else if (sim.activity === 'partying') {
    // Festive party / birthday dance sway!
    const beat = elapsed * 7.2 + sim.x;
    rig.bodyPivot.position.y = baseY + Math.abs(Math.sin(beat)) * 0.09;
    rig.bodyPivot.rotation.z = Math.sin(beat * 0.5) * 0.08;
    rig.leftArm.rotation.x = -1.6 + Math.sin(beat) * 0.45;
    rig.rightArm.rotation.x = -1.6 - Math.sin(beat) * 0.45;
    rig.leftLeg.rotation.x = Math.sin(beat) * 0.22;
    rig.rightLeg.rotation.x = -Math.sin(beat) * 0.22;
    rig.head.rotation.y = Math.sin(beat * 0.5) * 0.28;
  } else if (sim.activity === 'exercising') {
    // Running smoothly ON TOP of the treadmill belt!
    const phase = elapsed * 13.0;
    const swing = Math.sin(phase) * 0.78;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -0.85 - swing * 0.55;
    rig.rightArm.rotation.x = -0.85 + swing * 0.55;
    rig.bodyPivot.position.y = baseY + Math.abs(Math.sin(phase)) * 0.07;
  } else if (sim.activity === 'sleeping') {
    // Lying flat ON TOP of the bed mattress with head on pillow
    rig.bodyPivot.position.set(0, Math.max(0.72, baseY), 0);
    rig.bodyPivot.rotation.x = -Math.PI / 2;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = 0.08;
    rig.rightArm.rotation.x = -0.08;
  } else if (sim.activity === 'showering') {
    if (mountedType === 'jacuzzi') {
      // Relaxing seated inside the bubbling jacuzzi water!
      rig.bodyPivot.position.y = baseY - 0.14;
      rig.leftLeg.rotation.x = -1.15;
      rig.rightLeg.rotation.x = -1.15;
      rig.leftArm.rotation.x = -0.25 + Math.sin(elapsed * 1.6) * 0.08;
      rig.rightArm.rotation.x = -0.25 - Math.sin(elapsed * 1.6) * 0.08;
      rig.head.rotation.y = Math.sin(elapsed * 1.1) * 0.2;
    } else {
      // Standing inside the glass spa shower cabin washing up!
      rig.bodyPivot.position.y = baseY;
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
      rig.leftArm.rotation.x = -1.15 + Math.sin(elapsed * 5.2) * 0.25;
      rig.rightArm.rotation.x = -1.15 + Math.cos(elapsed * 5.2) * 0.25;
      rig.head.rotation.y = Math.sin(elapsed * 2.2) * 0.15;
    }
  } else if (
    sim.activity === 'at_school' ||
    mountedType === 'sofa' ||
    mountedType === 'gaming_pc' ||
    mountedType === 'dining_table'
  ) {
    // Seated naturally AT a classroom desk / ON the sofa cushion / gaming chair / dining chair!
    rig.bodyPivot.position.y = baseY - 0.18;
    rig.leftLeg.rotation.x = -1.18;
    rig.rightLeg.rotation.x = -1.18;
    const motion =
      sim.activity === 'gaming'
        ? Math.sin(elapsed * 12) * 0.14
        : sim.activity === 'at_school'
          ? Math.sin(elapsed * 3.8) * 0.12
          : sim.activity === 'eating'
            ? Math.sin(elapsed * 4.8) * 0.24
            : Math.sin(elapsed * 2.0) * 0.07;
    rig.leftArm.rotation.x = -0.58 + motion;
    rig.rightArm.rotation.x = -0.58 - motion;
    rig.head.rotation.y = Math.sin(elapsed * 1.5) * 0.12;
  } else if (sim.activity === 'waiting_bus') {
    rig.bodyPivot.position.y = baseY;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -0.25;
    rig.rightArm.rotation.x = -2.2 + Math.sin(elapsed * 6.5) * 0.25;
    rig.head.rotation.y = Math.sin(elapsed * 2.2) * 0.35;
  } else if (sim.activity === 'tinkering') {
    // Working hands-on with tools at the mechanics workbench!
    rig.bodyPivot.position.y = baseY;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -0.72 + Math.sin(elapsed * 6.5) * 0.25;
    rig.rightArm.rotation.x = -0.95 + Math.cos(elapsed * 8.5) * 0.35;
    rig.head.rotation.x = 0.18;
  } else if (
    sim.activity === 'relaxing' ||
    sim.activity === 'eating' ||
    sim.activity === 'gaming' ||
    sim.activity === 'reading'
  ) {
    // Standing front-facing interaction (kitchen counter, bookshelf, fireplace, tv)
    rig.bodyPivot.position.y = baseY;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    const motion = Math.sin(elapsed * 3.2) * 0.16;
    rig.leftArm.rotation.x = -0.52 + motion;
    rig.rightArm.rotation.x = -0.52 - motion;
    rig.head.rotation.y = Math.sin(elapsed * 1.4) * 0.14;
  } else if (sim.activity === 'painting' || sim.activity === 'playing_music' || sim.activity === 'coffee') {
    rig.bodyPivot.position.y = baseY;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -0.55 + Math.sin(elapsed * 4.5) * 0.22;
    rig.rightArm.rotation.x = -0.75 + Math.cos(elapsed * 5.2) * 0.3;
    rig.head.rotation.y = Math.sin(elapsed * 2.0) * 0.18;
  } else if (sim.activity === 'socializing' || sim.activity === 'flirting' || sim.activity === 'working') {
    rig.bodyPivot.position.y = baseY;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -0.35 + Math.sin(elapsed * 3.8) * 0.28;
    rig.rightArm.rotation.x = -0.35 + Math.cos(elapsed * 3.4) * 0.28;
    rig.head.rotation.y = Math.sin(elapsed * 1.8) * 0.24;
  } else {
    rig.bodyPivot.position.y = baseY;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = Math.sin(elapsed * 1.4) * 0.04;
    rig.rightArm.rotation.x = -Math.sin(elapsed * 1.4) * 0.04;
    rig.head.rotation.y = Math.sin(elapsed * 0.9) * 0.14;
  }

  rig.plumbob.visible = isSelected;
  rig.selectionRing.visible = isSelected;
  rig.selectionRing.position.y = Math.max(0.04, baseY + 0.02);
  if (isSelected) {
    rig.plumbob.rotation.y = elapsed * 1.8;
    rig.plumbob.position.y = baseY + 2.35 + Math.sin(elapsed * 3.2) * 0.1;
    const mat = rig.plumbob.material as THREE.MeshStandardMaterial;
    const isDanger = Boolean(sim.vitalDanger);
    const hex = isDanger ? '#ef4444' : sim.mood >= 65 ? '#10b981' : sim.mood >= 40 ? '#f59e0b' : '#ef4444';
    mat.color.set(hex);
    mat.emissive.set(hex);
    mat.emissiveIntensity = isDanger ? 0.8 + Math.abs(Math.sin(elapsed * 10)) * 1.6 : 0.65;
  }
}
