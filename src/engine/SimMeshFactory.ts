import * as THREE from 'three';
import { Sim } from '../types/game';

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
}

export function createSimRig(sim: Sim): SimVisualRig {
  const root = new THREE.Group();
  root.userData = { entityType: 'sim', simId: sim.id };

  const scale = sim.appearance.heightScale || 1;
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(scale);
  root.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({
    color: sim.appearance.skinColor,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: sim.appearance.hairColor,
    roughness: 0.72,
    metalness: 0.06,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: sim.appearance.shirtColor,
    roughness: 0.78,
    metalness: 0.03,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: sim.appearance.pantsColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: '#1e1b18',
    roughness: 0.55,
    metalness: 0.08,
  });

  // Legs
  const makeLeg = (xOffset: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOffset, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.42, 10), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    legGroup.add(thigh);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.36, 10), pantsMat);
    calf.position.y = -0.57;
    calf.castShadow = true;
    legGroup.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.22), shoeMat);
    shoe.position.set(0, -0.74, 0.04);
    shoe.castShadow = true;
    legGroup.add(shoe);

    return legGroup;
  };

  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);
  bodyPivot.add(leftLeg, rightLeg);

  // Pelvis + Torso (natural tapered silhouette)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.18, 12), pantsMat);
  pelvis.position.y = 0.84;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.155, 0.52, 12), shirtMat);
  torso.position.y = 1.16;
  torso.scale.set(1.08, 1, 0.72);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Collar / scarf accent
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 0.08, 10),
    new THREE.MeshStandardMaterial({ color: sim.appearance.accentColor, roughness: 0.7 }),
  );
  collar.position.y = 1.41;
  bodyPivot.add(collar);

  // Arms
  const makeArm = (xOffset: number) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(xOffset, 1.37, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.28, 10), shirtMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.26, 10), skinMat);
    forearm.position.y = -0.39;
    forearm.castShadow = true;
    armGroup.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    hand.position.y = -0.53;
    armGroup.add(hand);

    return armGroup;
  };

  const leftArm = makeArm(-0.25);
  const rightArm = makeArm(0.25);
  bodyPivot.add(leftArm, rightArm);

  // Neck + Head
  const head = new THREE.Group();
  head.position.y = 1.48;
  bodyPivot.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.1, 10), skinMat);
  neck.position.y = 0.02;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), skinMat);
  skull.position.y = 0.18;
  skull.scale.set(0.92, 1.05, 0.96);
  skull.castShadow = true;
  head.add(skull);

  // Subtle realistic facial features (eyes)
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.2 });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), eyeMat);
  leftEye.position.set(-0.046, 0.195, 0.125);
  const rightEye = leftEye.clone();
  rightEye.position.x = 0.046;
  head.add(leftEye, rightEye);

  // Hair styles
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.156, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairCap.position.set(0, 0.2, -0.01);
  hairCap.castShadow = true;
  head.add(hairCap);

  if (sim.appearance.hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), hairMat);
    bun.position.set(0, 0.26, -0.14);
    head.add(bun);
  } else if (sim.appearance.hairStyle === 'wavy' || sim.appearance.hairStyle === 'bob') {
    const backHair = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.15, sim.appearance.hairStyle === 'wavy' ? 0.24 : 0.16, 12),
      hairMat,
    );
    backHair.position.set(0, 0.11, -0.045);
    head.add(backHair);
  }

  // Sims-style translucent Plumbob diamond above head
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
  plumbob.position.y = 2.35;
  plumbob.visible = false;
  root.add(plumbob);

  // Subtle selection ground ring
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

  // Make all meshes clickable via raycaster
  root.traverse((obj) => {
    obj.userData.entityType = 'sim';
    obj.userData.simId = sim.id;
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
    simId: sim.id,
  };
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
    // Smooth shortest-angle yaw interpolation
    let deltaAngle = sim.facing - rig.root.rotation.y;
    while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
    while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
    rig.root.rotation.y += deltaAngle * smoothLerpAlpha;
  } else {
    rig.root.position.set(sim.x, 0, sim.z);
    rig.root.rotation.y = sim.facing;
  }

  // Reset base pose
  rig.bodyPivot.position.set(0, 0, 0);
  rig.bodyPivot.rotation.set(0, 0, 0);

  if (sim.activity === 'walking') {
    const phase = elapsed * 8.5 + sim.x * 0.4;
    const swing = Math.sin(phase) * 0.58;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.72;
    rig.rightArm.rotation.x = swing * 0.72;
    rig.bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.05;
  } else if (sim.activity === 'sleeping') {
    // Lying down on bed inside interior!
    rig.bodyPivot.position.set(0, 0.68, -0.4);
    rig.bodyPivot.rotation.x = -Math.PI / 2;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = 0.1;
    rig.rightArm.rotation.x = -0.1;
  } else if (sim.activity === 'relaxing' || sim.activity === 'eating') {
    // Sitting pose
    rig.bodyPivot.position.y = -0.22;
    rig.leftLeg.rotation.x = -1.15;
    rig.rightLeg.rotation.x = -1.15;
    rig.leftArm.rotation.x = -0.45 + Math.sin(elapsed * 2.2) * 0.08;
    rig.rightArm.rotation.x = -0.45 - Math.sin(elapsed * 2.2) * 0.08;
  } else if (sim.activity === 'socializing' || sim.activity === 'working') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -0.3 + Math.sin(elapsed * 3.8) * 0.25;
    rig.rightArm.rotation.x = -0.3 + Math.cos(elapsed * 3.4) * 0.25;
    rig.head.rotation.y = Math.sin(elapsed * 1.8) * 0.22;
  } else {
    // Idle gentle breathing
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = Math.sin(elapsed * 1.4) * 0.04;
    rig.rightArm.rotation.x = -Math.sin(elapsed * 1.4) * 0.04;
    rig.head.rotation.y = Math.sin(elapsed * 0.9) * 0.14;
  }

  // Plumbob indicator for selected Sim (or subtle for playable)
  rig.plumbob.visible = isSelected;
  rig.selectionRing.visible = isSelected;
  if (isSelected) {
    rig.plumbob.rotation.y = elapsed * 1.8;
    rig.plumbob.position.y = 2.3 + Math.sin(elapsed * 3.2) * 0.1;
    const mat = rig.plumbob.material as THREE.MeshStandardMaterial;
    const hex = sim.mood >= 65 ? '#10b981' : sim.mood >= 40 ? '#f59e0b' : '#ef4444';
    mat.color.set(hex);
    mat.emissive.set(hex);
  }
}
