import * as THREE from 'three';
import type { StadiumId, WeatherType } from '../types/game';
import {
  createLedBoardTexture,
  createNetTexture,
  createPitchTexture,
  GOAL_DEPTH,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  HALF_L,
  HALF_W,
  PITCH_LENGTH,
  PITCH_WIDTH,
} from './textures';

export interface StadiumRig {
  group: THREE.Group;
  crowdMesh: THREE.InstancedMesh;
  crowdBaseMatrices: THREE.Matrix4[];
  weatherParticles: THREE.InstancedMesh | null;
  weatherVelocities: Float32Array;
  leftNetGroup: THREE.Group;
  rightNetGroup: THREE.Group;
  ledTexture: THREE.CanvasTexture;
  update: (dt: number, elapsed: number, crowdExcitement: number) => void;
  dispose: () => void;
}

export function buildStadium(
  scene: THREE.Scene,
  maxAnisotropy: number,
  weather: WeatherType,
  stadiumId: StadiumId,
  homeColor: string,
  awayColor: string,
): StadiumRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Sky / Fog atmosphere based on weather & stadium
  const skyColors: Record<WeatherType, number> = {
    'clear-night': 0x070511,
    'sunset-dusk': 0x1d102b,
    'rainy-night': 0x070a12,
    snowfall: 0x121726,
  };
  const bgColor = skyColors[weather];
  scene.background = new THREE.Color(bgColor);
  scene.fog = new THREE.FogExp2(bgColor, weather === 'rainy-night' ? 0.0046 : 0.0032);

  // Studio + Stadium Lighting Rig (max 2 shadow-casting directional lights)
  const hemiColors: Record<WeatherType, [number, number, number]> = {
    'clear-night': [0x9f7aea, 0x14261c, 0.72],
    'sunset-dusk': [0xfdba74, 0x221738, 0.85],
    'rainy-night': [0x94a3b8, 0x0f1f18, 0.65],
    snowfall: [0xe0e7ff, 0x25323d, 0.9],
  };
  const [skyCol, gndCol, hemiInt] = hemiColors[weather];
  const hemiLight = new THREE.HemisphereLight(skyCol, gndCol, hemiInt);
  hemiLight.position.set(0, 60, 0);
  group.add(hemiLight);

  // Warm main stadium floodlight / sun key light
  const keyLight = new THREE.DirectionalLight(
    weather === 'sunset-dusk' ? 0xffc68a : 0xfff8ed,
    weather === 'rainy-night' ? 1.55 : 1.95,
  );
  keyLight.position.set(38, 62, 42);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 180;
  keyLight.shadow.camera.left = -64;
  keyLight.shadow.camera.right = 64;
  keyLight.shadow.camera.top = 48;
  keyLight.shadow.camera.bottom = -48;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  group.add(keyLight);

  // Cool purple-tinted rim fill light from opposite floodlight bank
  const rimLight = new THREE.DirectionalLight(0xc4b5fd, 0.85);
  rimLight.position.set(-45, 48, -38);
  group.add(rimLight);

  // Pitch Turf Surface
  const pitchTex = createPitchTexture(maxAnisotropy, weather);
  disposables.push(pitchTex);

  const pitchGeo = new THREE.PlaneGeometry(PITCH_LENGTH + 4, PITCH_WIDTH + 4);
  const pitchMat = new THREE.MeshPhysicalMaterial({
    map: pitchTex,
    roughness: weather === 'rainy-night' ? 0.34 : 0.84,
    metalness: 0.02,
    clearcoat: weather === 'rainy-night' ? 0.55 : 0.0,
    clearcoatRoughness: 0.25,
  });
  disposables.push(pitchGeo, pitchMat);

  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.receiveShadow = true;
  group.add(pitchMesh);

  // Synthetic Track / Obsidian Apron surrounding the pitch (offset -0.03 to avoid Z-fighting)
  const apronGeo = new THREE.PlaneGeometry(PITCH_LENGTH + 44, PITCH_WIDTH + 38);
  const apronMat = new THREE.MeshStandardMaterial({
    color: stadiumId === 'vanguard-dome' ? 0x161224 : 0x0b0912,
    roughness: 0.78,
    metalness: 0.12,
  });
  disposables.push(apronGeo, apronMat);

  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.rotation.x = -Math.PI / 2;
  apronMesh.position.y = -0.03;
  apronMesh.receiveShadow = true;
  group.add(apronMesh);

  // Outer Stadium Grounds extending into horizon fog (no floating void!)
  const outerGroundGeo = new THREE.CircleGeometry(280, 48);
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x07060b,
    roughness: 0.95,
    metalness: 0.05,
  });
  disposables.push(outerGroundGeo, outerGroundMat);
  const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.08;
  group.add(outerGround);

  // Perimeter LED Advertising Boards (Black & Purple USHA theme)
  const ledTexture = createLedBoardTexture(maxAnisotropy);
  disposables.push(ledTexture);

  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTexture,
    emissive: new THREE.Color(0x6d28d9),
    emissiveMap: ledTexture,
    emissiveIntensity: 0.72,
    roughness: 0.35,
  });
  disposables.push(ledMat);

  const sideLedGeo = new THREE.BoxGeometry(PITCH_LENGTH + 8, 1.05, 0.35);
  const endLedGeo = new THREE.BoxGeometry(0.35, 1.05, PITCH_WIDTH + 6);
  disposables.push(sideLedGeo, endLedGeo);

  const northLed = new THREE.Mesh(sideLedGeo, ledMat);
  northLed.position.set(0, 0.52, -(HALF_W + 4.8));
  group.add(northLed);

  const southLed = new THREE.Mesh(sideLedGeo, ledMat);
  southLed.position.set(0, 0.52, HALF_W + 4.8);
  group.add(southLed);

  const westLed = new THREE.Mesh(endLedGeo, ledMat);
  westLed.position.set(-(HALF_L + 5.5), 0.52, 0);
  group.add(westLed);

  const eastLed = new THREE.Mesh(endLedGeo, ledMat);
  eastLed.position.set(HALF_L + 5.5, 0.52, 0);
  group.add(eastLed);

  // Goals (Left X = -HALF_L, Right X = +HALF_L)
  const netTex = createNetTexture();
  disposables.push(netTex);

  const buildGoal = (side: -1 | 1): THREE.Group => {
    const goalGroup = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.22,
      metalness: 0.65,
    });
    const netMat = new THREE.MeshStandardMaterial({
      map: netTex,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
      roughness: 0.7,
      opacity: 0.85,
    });
    disposables.push(postMat, netMat);

    const postR = 0.065;
    const postGeo = new THREE.CylinderGeometry(postR, postR, GOAL_HEIGHT, 12);
    const barGeo = new THREE.CylinderGeometry(postR, postR, GOAL_WIDTH + postR * 2, 12);
    const depthBarGeo = new THREE.CylinderGeometry(postR * 0.65, postR * 0.65, GOAL_DEPTH, 10);
    disposables.push(postGeo, barGeo, depthBarGeo);

    // Front posts
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(0, GOAL_HEIGHT / 2, -GOAL_HALF_W);
    leftPost.castShadow = true;
    goalGroup.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(0, GOAL_HEIGHT / 2, GOAL_HALF_W);
    rightPost.castShadow = true;
    goalGroup.add(rightPost);

    // Crossbar
    const crossbar = new THREE.Mesh(barGeo, postMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(0, GOAL_HEIGHT, 0);
    crossbar.castShadow = true;
    goalGroup.add(crossbar);

    // Back stanchions
    const backX = side * GOAL_DEPTH;
    [-GOAL_HALF_W, GOAL_HALF_W].forEach((pz) => {
      const rearPost = new THREE.Mesh(postGeo, postMat);
      rearPost.position.set(backX, GOAL_HEIGHT / 2, pz);
      goalGroup.add(rearPost);

      const topTie = new THREE.Mesh(depthBarGeo, postMat);
      topTie.rotation.z = Math.PI / 2;
      topTie.position.set(backX / 2, GOAL_HEIGHT, pz);
      goalGroup.add(topTie);

      const groundTie = new THREE.Mesh(depthBarGeo, postMat);
      groundTie.rotation.z = Math.PI / 2;
      groundTie.position.set(backX / 2, 0.04, pz);
      goalGroup.add(groundTie);
    });

    const rearCross = new THREE.Mesh(barGeo, postMat);
    rearCross.rotation.x = Math.PI / 2;
    rearCross.position.set(backX, GOAL_HEIGHT, 0);
    goalGroup.add(rearCross);

    // Net Group (animates subtly on goal impact)
    const netGroup = new THREE.Group();
    const backNetGeo = new THREE.PlaneGeometry(GOAL_WIDTH, GOAL_HEIGHT);
    const sideNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT);
    const topNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_WIDTH);
    disposables.push(backNetGeo, sideNetGeo, topNetGeo);

    const backNet = new THREE.Mesh(backNetGeo, netMat);
    backNet.rotation.y = Math.PI / 2;
    backNet.position.set(backX, GOAL_HEIGHT / 2, 0);
    netGroup.add(backNet);

    const sideNetL = new THREE.Mesh(sideNetGeo, netMat);
    sideNetL.position.set(backX / 2, GOAL_HEIGHT / 2, -GOAL_HALF_W);
    netGroup.add(sideNetL);

    const sideNetR = new THREE.Mesh(sideNetGeo, netMat);
    sideNetR.position.set(backX / 2, GOAL_HEIGHT / 2, GOAL_HALF_W);
    netGroup.add(sideNetR);

    const topNet = new THREE.Mesh(topNetGeo, netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(backX / 2, GOAL_HEIGHT, 0);
    netGroup.add(topNet);

    goalGroup.add(netGroup);
    goalGroup.position.set(side * HALF_L, 0, 0);
    goalGroup.userData.netGroup = netGroup;
    return goalGroup;
  };

  const leftGoal = buildGoal(-1);
  const rightGoal = buildGoal(1);
  group.add(leftGoal, rightGoal);

  // Corner Flags (4 composite poles + purple pennants)
  const flagPoleGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.45, 8);
  const flagClothGeo = new THREE.BoxGeometry(0.42, 0.28, 0.02);
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const flagClothMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x4c1d95,
    emissiveIntensity: 0.35,
  });
  disposables.push(flagPoleGeo, flagClothGeo, flagPoleMat, flagClothMat);

  [
    [-HALF_L, -HALF_W],
    [HALF_L, -HALF_W],
    [-HALF_L, HALF_W],
    [HALF_L, HALF_W],
  ].forEach(([fx, fz]) => {
    const pole = new THREE.Mesh(flagPoleGeo, flagPoleMat);
    pole.position.set(fx, 0.72, fz);
    const cloth = new THREE.Mesh(flagClothGeo, flagClothMat);
    cloth.position.set(fx + (fx > 0 ? -0.21 : 0.21), 1.28, fz);
    group.add(pole, cloth);
  });

  // Stadium Stands Architecture (4-sided tiered bowl + purple fascia + roof)
  const standMat = new THREE.MeshStandardMaterial({
    color: 0x120f1c,
    roughness: 0.85,
    metalness: 0.15,
  });
  const fasciaMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    emissive: 0x5b21b6,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: stadiumId === 'metro-night-park' ? 0x171422 : 0x0d0b14,
    roughness: 0.6,
    metalness: 0.35,
  });
  disposables.push(standMat, fasciaMat, roofMat);

  const buildStandBank = (
    length: number,
    posX: number,
    posZ: number,
    rotY: number,
  ) => {
    const bank = new THREE.Group();
    // 3 stepped concrete tiers
    for (let t = 0; t < 3; t++) {
      const tierGeo = new THREE.BoxGeometry(length, 2.2, 6.5);
      disposables.push(tierGeo);
      const tier = new THREE.Mesh(tierGeo, standMat);
      tier.position.set(0, 1.4 + t * 2.4, -t * 5.2);
      tier.receiveShadow = true;
      bank.add(tier);
    }
    // Purple illuminated mid-tier ribbon
    const ribbonGeo = new THREE.BoxGeometry(length, 0.48, 0.4);
    disposables.push(ribbonGeo);
    const ribbon = new THREE.Mesh(ribbonGeo, fasciaMat);
    ribbon.position.set(0, 5.2, -3.5);
    bank.add(ribbon);

    // Cantilevered roof canopy (for Arena & Dome)
    if (stadiumId !== 'metro-night-park') {
      const roofGeo = new THREE.BoxGeometry(length + 2, 0.7, 15);
      disposables.push(roofGeo);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(0, 12.2, -6.8);
      roof.rotation.x = 0.08;
      bank.add(roof);
    }

    bank.position.set(posX, 0, posZ);
    bank.rotation.y = rotY;
    group.add(bank);
  };

  buildStandBank(122, 0, -(HALF_W + 11.5), 0);
  buildStandBank(122, 0, HALF_W + 11.5, Math.PI);
  buildStandBank(82, -(HALF_L + 12.5), 0, Math.PI / 2);
  buildStandBank(82, HALF_L + 12.5, 0, -Math.PI / 2);

  // 4 Corner Floodlight Towers
  const pylonGeo = new THREE.CylinderGeometry(0.45, 0.7, 34, 8);
  const headGeo = new THREE.BoxGeometry(5.8, 2.6, 0.8);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf3e8ff,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  disposables.push(pylonGeo, headGeo, bulbMat);

  [
    [-HALF_L - 15, -HALF_W - 14],
    [HALF_L + 15, -HALF_W - 14],
    [-HALF_L - 15, HALF_W + 14],
    [HALF_L + 15, HALF_W + 14],
  ].forEach(([tx, tz]) => {
    const tower = new THREE.Group();
    const pylon = new THREE.Mesh(pylonGeo, roofMat);
    pylon.position.y = 17;
    tower.add(pylon);

    const head = new THREE.Mesh(headGeo, bulbMat);
    head.position.set(0, 33.5, 0);
    head.lookAt(-tx, 0, -tz);
    tower.add(head);

    tower.position.set(tx, 0, tz);
    group.add(tower);
  });

  // Instanced Stadium Crowd (1,080 animated spectators across the stands)
  const crowdGeo = new THREE.BoxGeometry(0.58, 1.15, 0.45);
  const crowdMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.8,
  });
  disposables.push(crowdGeo, crowdMat);

  const crowdPositions: Array<{ x: number; y: number; z: number; col: THREE.Color }> = [];
  const cHome = new THREE.Color(homeColor);
  const cAway = new THREE.Color(awayColor);
  const cPurple = new THREE.Color(0x8b5cf6);
  const cDark = new THREE.Color(0x27272a);

  const addCrowdStrip = (
    count: number,
    span: number,
    baseX: number,
    baseZ: number,
    axis: 'x' | 'z',
    dirOut: -1 | 1,
    teamBias: THREE.Color,
  ) => {
    for (let i = 0; i < count; i++) {
      const tier = i % 3;
      const along = ((i / count) - 0.5) * span + (Math.random() - 0.5) * 1.2;
      const depthOffset = dirOut * (tier * 5.1 + (Math.random() - 0.5) * 1.6);
      const x = axis === 'x' ? along : baseX + depthOffset;
      const z = axis === 'z' ? along : baseZ + depthOffset;
      const y = 3.0 + tier * 2.4;

      const r = Math.random();
      const col = r < 0.48 ? teamBias : r < 0.72 ? cPurple : cDark;
      crowdPositions.push({ x, y, z, col });
    }
  };

  addCrowdStrip(320, 114, 0, -(HALF_W + 10.5), 'x', -1, cHome);
  addCrowdStrip(320, 114, 0, HALF_W + 10.5, 'x', 1, cHome);
  addCrowdStrip(220, 72, -(HALF_L + 11.5), 0, 'z', -1, cHome);
  addCrowdStrip(220, 72, HALF_L + 11.5, 0, 'z', 1, cAway);

  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdPositions.length);
  const dummy = new THREE.Object3D();
  const crowdBaseMatrices: THREE.Matrix4[] = [];

  crowdPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, Math.atan2(-p.x, -p.z), 0);
    const s = 0.88 + Math.random() * 0.25;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(idx, dummy.matrix);
    crowdMesh.setColorAt(idx, p.col);
    crowdBaseMatrices.push(dummy.matrix.clone());
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);

  // Weather Particles (Rain streaks or Snowflakes)
  let weatherParticles: THREE.InstancedMesh | null = null;
  let weatherVelocities = new Float32Array(0);

  if (weather === 'rainy-night' || weather === 'snowfall') {
    const isRainWeather = weather === 'rainy-night';
    const count = isRainWeather ? 850 : 650;
    const pGeo = isRainWeather
      ? new THREE.CylinderGeometry(0.015, 0.015, 1.05, 4)
      : new THREE.IcosahedronGeometry(0.09, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: isRainWeather ? 0xc4b5fd : 0xf8fafc,
      transparent: true,
      opacity: isRainWeather ? 0.38 : 0.78,
    });
    disposables.push(pGeo, pMat);

    weatherParticles = new THREE.InstancedMesh(pGeo, pMat, count);
    weatherParticles.frustumCulled = false;
    weatherVelocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 124;
      const y = Math.random() * 28 + 1;
      const z = (Math.random() - 0.5) * 86;
      dummy.position.set(x, y, z);
      dummy.rotation.set(isRainWeather ? 0.08 : 0, 0, isRainWeather ? 0.12 : 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      weatherParticles.setMatrixAt(i, dummy.matrix);

      weatherVelocities[i * 3] = isRainWeather ? -2.2 : (Math.random() - 0.5) * 1.4;
      weatherVelocities[i * 3 + 1] = isRainWeather
        ? -(24 + Math.random() * 8)
        : -(2.4 + Math.random() * 1.8);
      weatherVelocities[i * 3 + 2] = isRainWeather ? 0.5 : (Math.random() - 0.5) * 1.2;
    }
    weatherParticles.instanceMatrix.needsUpdate = true;
    group.add(weatherParticles);
  }

  scene.add(group);

  const _m = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();

  const update = (dt: number, elapsed: number, crowdExcitement: number) => {
    // Scroll LED board glow smoothly
    ledTexture.offset.x = (elapsed * 0.04) % 1;

    // Crowd cheering bounce when excited (goals / shots)
    if (crowdExcitement > 0.05) {
      const step = 3; // animate subset smoothly each frame or all lightly
      for (let i = 0; i < crowdBaseMatrices.length; i += step) {
        crowdBaseMatrices[i].decompose(_pos, _quat, _scale);
        const bounce = Math.abs(Math.sin(elapsed * 8.5 + i * 0.7)) * 0.55 * crowdExcitement;
        _pos.y += bounce;
        _m.compose(_pos, _quat, _scale);
        crowdMesh.setMatrixAt(i, _m);
      }
      crowdMesh.instanceMatrix.needsUpdate = true;
    }

    // Weather particles update
    if (weatherParticles) {
      const count = weatherParticles.count;
      for (let i = 0; i < count; i++) {
        weatherParticles.getMatrixAt(i, _m);
        _m.decompose(_pos, _quat, _scale);
        _pos.x += weatherVelocities[i * 3] * dt;
        _pos.y += weatherVelocities[i * 3 + 1] * dt;
        _pos.z += weatherVelocities[i * 3 + 2] * dt;
        if (_pos.y < 0) {
          _pos.y = 28;
          _pos.x = (Math.random() - 0.5) * 124;
          _pos.z = (Math.random() - 0.5) * 86;
        }
        _m.compose(_pos, _quat, _scale);
        weatherParticles.setMatrixAt(i, _m);
      }
      weatherParticles.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    scene.remove(group);
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    crowdMesh,
    crowdBaseMatrices,
    weatherParticles,
    weatherVelocities,
    leftNetGroup: leftGoal.userData.netGroup as THREE.Group,
    rightNetGroup: rightGoal.userData.netGroup as THREE.Group,
    ledTexture,
    update,
    dispose,
  };
}
