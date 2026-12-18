import * as THREE from 'three';
import type { PlayerAnimState, PlayerProfile } from '../types/game';
import { createJerseyTexture } from './textures';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Mesh;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  activeRing: THREE.Mesh;
  targetRing: THREE.Mesh;
  animTime: number;
  dispose: () => void;
}

// Shared static geometries for all 22 footballers to minimize GPU draw/memory overhead
const sharedGeos = {
  shadow: new THREE.CircleGeometry(0.46, 18),
  activeRing: new THREE.RingGeometry(0.56, 0.72, 24),
  targetRing: new THREE.RingGeometry(0.52, 0.62, 20),
  torso: new THREE.BoxGeometry(0.48, 0.6, 0.27),
  neck: new THREE.CylinderGeometry(0.075, 0.085, 0.1, 8),
  head: new THREE.SphereGeometry(0.155, 14, 12),
  hairShort: new THREE.SphereGeometry(0.162, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
  hairLong: new THREE.BoxGeometry(0.32, 0.22, 0.26),
  upperArm: new THREE.CylinderGeometry(0.058, 0.05, 0.28, 8),
  forearm: new THREE.CylinderGeometry(0.048, 0.04, 0.26, 8),
  glove: new THREE.SphereGeometry(0.065, 8, 8),
  shorts: new THREE.CylinderGeometry(0.105, 0.095, 0.28, 10),
  shin: new THREE.CylinderGeometry(0.062, 0.048, 0.36, 8),
  boot: new THREE.BoxGeometry(0.11, 0.09, 0.24),
};

const sharedShadowMat = new THREE.MeshBasicMaterial({
  color: 0x000000,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});

export function buildPlayerRig(
  profile: PlayerProfile,
  jerseyHex: string,
  secondaryHex: string,
  accentHex: string,
  isHome: boolean,
): PlayerRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Ground contact shadow
  const shadow = new THREE.Mesh(sharedGeos.shadow, sharedShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  // Active Controlled Player Ring (Purple for Home, Amber/Red for Away)
  const activeMat = new THREE.MeshBasicMaterial({
    color: isHome ? 0xa855f7 : 0xf59e0b,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const activeRing = new THREE.Mesh(sharedGeos.activeRing, activeMat);
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.025;
  activeRing.visible = false;
  root.add(activeRing);
  disposables.push(activeMat);

  // Secondary Press / Switch Candidate Ring
  const targetMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const targetRing = new THREE.Mesh(sharedGeos.targetRing, targetMat);
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.023;
  targetRing.visible = false;
  root.add(targetRing);
  disposables.push(targetMat);

  // Articulated Body Pivot (bottom-center grounded at y=0)
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const jerseyTex = createJerseyTexture(jerseyHex, secondaryHex, accentHex, profile.number);
  const jerseyMat = new THREE.MeshStandardMaterial({
    map: jerseyTex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: secondaryHex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: profile.skinTone,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: profile.hairColor,
    roughness: 0.85,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: jerseyHex,
    roughness: 0.78,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: profile.bootColor,
    roughness: 0.3,
    metalness: 0.25,
  });
  disposables.push(jerseyTex, jerseyMat, shortsMat, skinMat, hairMat, sockMat, bootMat);

  // 1. Torso
  const torso = new THREE.Mesh(sharedGeos.torso, jerseyMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // 2. Head & Hair Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);

  const neck = new THREE.Mesh(sharedGeos.neck, skinMat);
  neck.position.y = -0.02;
  headGroup.add(neck);

  const head = new THREE.Mesh(sharedGeos.head, skinMat);
  head.position.y = 0.12;
  head.castShadow = true;
  headGroup.add(head);

  if (profile.hairStyle !== 'bald') {
    const hairCap = new THREE.Mesh(sharedGeos.hairShort, hairMat);
    hairCap.position.set(0, 0.135, -0.015);
    hairCap.rotation.x = -0.22;
    headGroup.add(hairCap);
    if (profile.hairStyle === 'long') {
      const hairBack = new THREE.Mesh(sharedGeos.hairLong, hairMat);
      hairBack.position.set(0, 0.06, -0.08);
      headGroup.add(hairBack);
    }
  }
  bodyPivot.add(headGroup);

  // 3. Arms (Left & Right Pivots at shoulders)
  const buildArm = (xOffset: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 1.41, 0);

    const upper = new THREE.Mesh(sharedGeos.upperArm, jerseyMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    armPivot.add(upper);

    const lower = new THREE.Mesh(sharedGeos.forearm, skinMat);
    lower.position.y = -0.38;
    armPivot.add(lower);

    if (profile.role === 'GK') {
      const gloveMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.45,
      });
      disposables.push(gloveMat);
      const glove = new THREE.Mesh(sharedGeos.glove, gloveMat);
      glove.position.y = -0.53;
      armPivot.add(glove);
    }

    bodyPivot.add(armPivot);
    return armPivot;
  };

  const leftArmPivot = buildArm(-0.305);
  const rightArmPivot = buildArm(0.305);

  // 4. Legs (Left & Right Pivots at hips y = 0.88)
  const buildLeg = (xOffset: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.88, 0);

    const shorts = new THREE.Mesh(sharedGeos.shorts, shortsMat);
    shorts.position.y = -0.14;
    shorts.castShadow = true;
    legPivot.add(shorts);

    const shin = new THREE.Mesh(sharedGeos.shin, sockMat);
    shin.position.y = -0.46;
    shin.castShadow = true;
    legPivot.add(shin);

    const boot = new THREE.Mesh(sharedGeos.boot, bootMat);
    boot.position.set(0, -0.78, 0.055);
    boot.castShadow = true;
    legPivot.add(boot);

    bodyPivot.add(legPivot);
    return legPivot;
  };

  const leftLegPivot = buildLeg(-0.125);
  const rightLegPivot = buildLeg(0.125);

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    root,
    bodyPivot,
    torso,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    activeRing,
    targetRing,
    animTime: Math.random() * 10,
    dispose,
  };
}

export function updatePlayerRigAnimation(
  rig: PlayerRig,
  dt: number,
  speed: number,
  animState: PlayerAnimState,
) {
  const rate = animState === 'sprint' ? 14.5 : animState === 'run' ? 10.5 : 3.2;
  rig.animTime += dt * rate;

  // Target transforms
  let targetBodyY = 0;
  let targetBodyRotX = 0;
  let targetBodyRotZ = 0;
  let legAmp = 0;
  let armAmp = 0;
  let leftLegX = 0;
  let rightLegX = 0;
  let leftArmX = 0;
  let rightArmX = 0;
  let leftArmZ = 0.08;
  let rightArmZ = -0.08;

  if (animState === 'gk-dive-left' || animState === 'gk-dive-right') {
    const dir = animState === 'gk-dive-left' ? 1 : -1;
    targetBodyY = 0.45;
    targetBodyRotZ = dir * 1.28;
    leftArmX = -2.4;
    rightArmX = -2.4;
    leftArmZ = 0.3;
    rightArmZ = -0.3;
  } else if (animState === 'tackle') {
    targetBodyY = -0.32;
    targetBodyRotX = -0.95;
    rightLegX = -1.15;
    leftLegX = 0.55;
    leftArmX = 0.6;
    rightArmX = -0.5;
  } else if (animState === 'kick') {
    targetBodyRotX = 0.14;
    rightLegX = -1.15;
    leftLegX = 0.35;
    leftArmX = -0.65;
    rightArmX = 0.45;
  } else if (animState === 'celebrate') {
    targetBodyY = Math.abs(Math.sin(rig.animTime * 2.2)) * 0.25;
    leftArmZ = 2.65;
    rightArmZ = -2.65;
  } else if (animState === 'gk-ready') {
    targetBodyY = -0.06;
    targetBodyRotX = 0.18;
    leftArmX = -0.65;
    rightArmX = -0.65;
    leftArmZ = 0.36;
    rightArmZ = -0.36;
  } else if (speed > 0.35) {
    const norm = Math.min(1, speed / 9.2);
    legAmp = 0.42 + norm * 0.56;
    armAmp = 0.36 + norm * 0.52;
    const s = Math.sin(rig.animTime);
    leftLegX = s * legAmp;
    rightLegX = -s * legAmp;
    leftArmX = -s * armAmp;
    rightArmX = s * armAmp;
    targetBodyY = Math.abs(Math.cos(rig.animTime)) * 0.06 * norm;
    targetBodyRotX = 0.06 + norm * 0.16;
  } else {
    // Subtle athletic idle breathing
    targetBodyY = Math.sin(rig.animTime) * 0.014;
  }

  const blend = Math.min(1, dt * 16);
  rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, targetBodyY, blend);
  rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, targetBodyRotX, blend);
  rig.bodyPivot.rotation.z = THREE.MathUtils.lerp(rig.bodyPivot.rotation.z, targetBodyRotZ, blend);

  rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(rig.leftLegPivot.rotation.x, leftLegX, blend);
  rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(rig.rightLegPivot.rotation.x, rightLegX, blend);
  rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.x, leftArmX, blend);
  rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.x, rightArmX, blend);
  rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.z, leftArmZ, blend);
  rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.z, rightArmZ, blend);
}
