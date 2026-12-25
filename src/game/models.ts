import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ProceduralTextureSet } from './textures';
import { ObstacleKind, PowerUpKind, ROAD_WIDTH, SEGMENT_LENGTH } from './types';

export interface AutorickshawRig {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Group[];
  wiper: THREE.Object3D;
  shieldDome: THREE.Mesh;
  magnetRing: THREE.Mesh;
  nitroFlames: THREE.Group;
  slowmoAura: THREE.Mesh;
  bodyMats: THREE.MeshStandardMaterial[];
  headlightTarget: THREE.Object3D;
}

export interface ObstacleRig {
  root: THREE.Group;
  kind: ObstacleKind;
  animParts: {
    head?: THREE.Object3D;
    tail?: THREE.Object3D;
    beacons?: THREE.Mesh[];
    ripple?: THREE.Mesh;
    body?: THREE.Object3D;
  };
}

export interface PickupRig {
  root: THREE.Group;
  spinner: THREE.Object3D;
  kind: 'chai' | PowerUpKind;
}

export function createAutorickshawRig(textures: ProceduralTextureSet): AutorickshawRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Materials with distinct PBR roughness variation (>= 0.25)
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x116b42,
    roughness: 0.34,
    metalness: 0.28,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xf4b41a,
    roughness: 0.3,
    metalness: 0.22,
  });
  const canvasMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.9,
    metalness: 0.04,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.72,
    metalness: 0.45,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.16,
    metalness: 0.92,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x99d5ff,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.44,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.92,
    metalness: 0.02,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x3b2314,
    roughness: 0.78,
    metalness: 0.05,
  });
  const driverMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.85,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x8d5524,
    roughness: 0.72,
    metalness: 0.02,
  });
  const headlightEmissive = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffd166,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const taillightEmissive = new THREE.MeshStandardMaterial({
    color: 0xff4d4d,
    emissive: 0xff1e1e,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.plateMap,
    roughness: 0.45,
    metalness: 0.1,
  });

  // Soft grounded contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.CircleGeometry(1.55, 24),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.02, 0);
  root.add(shadowPlane);

  // Chassis base floorboard
  const chassis = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.16, 2.38, 2, 0.04), chassisMat);
  chassis.position.set(0, 0.34, 0.02);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  body.add(chassis);

  // Lower forest-green rear tub & side panels
  const rearTub = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.56, 1.38, 3, 0.08), greenMat);
  rearTub.position.set(0, 0.68, 0.52);
  rearTub.castShadow = true;
  body.add(rearTub);

  // Iconic marigold-yellow waist belt wrap
  const yellowBelt = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.19, 1.44, 2, 0.04), yellowMat);
  yellowBelt.position.set(0, 0.96, 0.52);
  yellowBelt.castShadow = true;
  body.add(yellowBelt);

  // Rear yellow cowling cap
  const rearUpper = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.36, 0.44, 2, 0.06), yellowMat);
  rearUpper.position.set(0, 1.2, 1.0);
  rearUpper.castShadow = true;
  body.add(rearUpper);

  // Tapered front nose apron (forest-green lower + marigold upper badge)
  const frontLower = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.62, 0.88, 3, 0.1), greenMat);
  frontLower.position.set(0, 0.68, -0.78);
  frontLower.castShadow = true;
  body.add(frontLower);

  const frontCowl = new THREE.Mesh(new RoundedBoxGeometry(1.12, 0.32, 0.66, 3, 0.08), yellowMat);
  frontCowl.position.set(0, 1.06, -0.84);
  frontCowl.castShadow = true;
  body.add(frontCowl);

  // Front mudguard arching over single front wheel
  const mudguard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.34, 0.28, 16, 1, false, 0, Math.PI),
    yellowMat,
  );
  mudguard.rotation.z = Math.PI / 2;
  mudguard.rotation.y = Math.PI / 2;
  mudguard.position.set(0, 0.42, -1.04);
  body.add(mudguard);

  // Chrome front bumper bar
  const bumper = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.18, 10), chromeMat);
  bumper.rotation.z = Math.PI / 2;
  bumper.position.set(0, 0.4, -1.24);
  body.add(bumper);

  // Canopy pillars (4 slender dark rods)
  const pillarGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.96, 8);
  const pillarCoords: Array<[number, number, number, number]> = [
    [-0.58, 1.48, -0.58, -0.14],
    [0.58, 1.48, -0.58, -0.14],
    [-0.66, 1.52, 1.05, 0.08],
    [0.66, 1.52, 1.05, 0.08],
  ];
  for (const [px, py, pz, tilt] of pillarCoords) {
    const p = new THREE.Mesh(pillarGeo, chassisMat);
    p.position.set(px, py, pz);
    p.rotation.x = tilt;
    body.add(p);
  }

  // Ribbed black canvas canopy roof
  const canopyMain = new THREE.Mesh(new RoundedBoxGeometry(1.48, 0.22, 1.98, 3, 0.1), canvasMat);
  canopyMain.position.set(0, 1.94, 0.24);
  canopyMain.castShadow = true;
  body.add(canopyMain);

  // Curved canvas roof arch ribs for authentic silhouette
  const ribGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.42, 8);
  for (const rz of [-0.45, 0.05, 0.55, 0.98]) {
    const rib = new THREE.Mesh(ribGeo, chassisMat);
    rib.rotation.z = Math.PI / 2;
    rib.position.set(0, 2.04, rz);
    body.add(rib);
  }

  // Rear canvas canopy flap
  const rearFlap = new THREE.Mesh(new RoundedBoxGeometry(1.44, 0.62, 0.08, 2, 0.02), canvasMat);
  rearFlap.position.set(0, 1.62, 1.18);
  body.add(rearFlap);

  // Windshield frame + tinted glass + rear peek window
  const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.66, 0.06), chassisMat);
  wsFrame.position.set(0, 1.52, -0.66);
  wsFrame.rotation.x = -0.18;
  body.add(wsFrame);

  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.54), glassMat);
  wsGlass.position.set(0, 1.52, -0.7);
  wsGlass.rotation.x = -0.18;
  wsGlass.rotation.y = Math.PI;
  wsGlass.renderOrder = 2;
  body.add(wsGlass);

  // Rear plastic window inside canvas flap (glowing cab silhouette visible from behind!)
  const rearWin = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.3), glassMat);
  rearWin.position.set(0, 1.64, 1.23);
  rearWin.renderOrder = 2;
  body.add(rearWin);

  // Animated windshield wiper pivoted at bottom center of glass
  const wiper = new THREE.Group();
  wiper.position.set(0, 1.27, -0.73);
  const wiperArm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.025), chassisMat);
  wiperArm.position.set(0, 0.22, 0);
  wiper.add(wiperArm);
  body.add(wiper);

  // Interior cab details: handlebar, dashboard, meter box, driver silhouette, rear seat
  const dash = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.16, 0.28, 2, 0.03), chassisMat);
  dash.position.set(0, 1.14, -0.45);
  body.add(dash);

  const meterBox = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.18, 0.12, 2, 0.02), yellowMat);
  meterBox.position.set(0.32, 1.24, -0.5);
  body.add(meterBox);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.64, 8), chromeMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 1.26, -0.28);
  body.add(handlebar);

  const driverTorso = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.48, 0.26, 2, 0.06), driverMat);
  driverTorso.position.set(0, 1.24, 0.06);
  body.add(driverTorso);
  const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat);
  driverHead.position.set(0, 1.62, 0.06);
  body.add(driverHead);
  const rearSeat = new THREE.Mesh(new RoundedBoxGeometry(1.26, 0.24, 0.42, 2, 0.05), seatMat);
  rearSeat.position.set(0, 0.88, 0.72);
  body.add(rearSeat);

  // Round front chrome headlight + glowing bulb
  const lampBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 16), chromeMat);
  lampBezel.rotation.x = Math.PI / 2;
  lampBezel.position.set(0, 0.88, -1.2);
  body.add(lampBezel);

  const lampBulb = new THREE.Mesh(new THREE.CircleGeometry(0.115, 16), headlightEmissive);
  lampBulb.rotation.y = Math.PI;
  lampBulb.position.set(0, 0.88, -1.275);
  body.add(lampBulb);

  // Soft warm ground-hugging headlight throw pool (no harsh cone edge seam)
  const beamPool = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 13.5),
    new THREE.MeshBasicMaterial({
      map: textures.lightPoolMap,
      color: 0xffd57e,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beamPool.rotation.x = -Math.PI / 2;
  beamPool.position.set(0, 0.045, -7.2);
  body.add(beamPool);

  const beamNear = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: textures.lightPoolMap,
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beamNear.rotation.x = -Math.PI / 2;
  beamNear.position.set(0, 0.05, -3.4);
  body.add(beamNear);

  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0, -14);
  root.add(headlightTarget);

  // Twin rear glowing red taillights, soft brake glow halos & amber turn blinkers
  const tailGeo = new RoundedBoxGeometry(0.24, 0.13, 0.08, 2, 0.02);
  const tailGlowMat = new THREE.MeshBasicMaterial({
    map: textures.lightPoolMap,
    color: 0xff3b3b,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const sx of [-0.48, 0.48]) {
    const tl = new THREE.Mesh(tailGeo, taillightEmissive);
    tl.position.set(sx, 0.82, 1.24);
    body.add(tl);

    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.55), tailGlowMat);
    halo.position.set(sx, 0.82, 1.3);
    body.add(halo);

    const blinker = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.1, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xf97316,
        emissiveIntensity: 1.3,
        roughness: 0.25,
      }),
    );
    blinker.position.set(sx * 1.28, 0.82, 1.24);
    body.add(blinker);
  }

  // Rear MH 01 AR license plate
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.15), plateMat);
  plate.position.set(0, 0.62, 1.23);
  body.add(plate);

  // Exhaust pipe stub
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 10), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.46, 0.28, 1.22);
  body.add(exhaust);

  // 3 Wheels (1 front + 2 rear) with tire treads & chrome hubcaps
  const wheels: THREE.Group[] = [];
  const tireGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.16, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.18, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.19, 0.24, 0.03);

  const wheelPositions: Array<[number, number, number]> = [
    [0, 0.29, -1.04],
    [-0.72, 0.29, 0.68],
    [0.72, 0.29, 0.68],
  ];

  for (const [wx, wy, wz] of wheelPositions) {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    const spoke = new THREE.Mesh(spokeGeo, chassisMat);
    wGroup.add(tire, rim, spoke);
    body.add(wGroup);
    wheels.push(wGroup);
  }

  // Power-up VFX domes / rings (hidden when inactive)
  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.62, 22, 16),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.22,
      wireframe: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  shieldDome.position.set(0, 1.08, 0.05);
  shieldDome.visible = false;
  root.add(shieldDome);

  const magnetRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.055, 10, 36),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  magnetRing.rotation.x = Math.PI / 2;
  magnetRing.position.set(0, 0.95, 0.05);
  magnetRing.visible = false;
  root.add(magnetRing);

  const slowmoAura = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.04, 8, 36),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  slowmoAura.rotation.x = Math.PI / 2;
  slowmoAura.position.set(0, 0.28, 0.05);
  slowmoAura.visible = false;
  root.add(slowmoAura);

  // Fiery Nitro exhaust cones behind rear axle
  const nitroFlames = new THREE.Group();
  const flameOuterGeo = new THREE.ConeGeometry(0.18, 1.15, 12);
  flameOuterGeo.rotateX(Math.PI / 2);
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameInnerGeo = new THREE.ConeGeometry(0.09, 0.72, 10);
  flameInnerGeo.rotateX(Math.PI / 2);
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const fx of [-0.46, 0.46]) {
    const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    outer.position.set(fx, 0.34, 1.72);
    const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    inner.position.set(fx, 0.34, 1.54);
    nitroFlames.add(outer, inner);
  }
  nitroFlames.visible = false;
  body.add(nitroFlames);

  return {
    root,
    body,
    wheels,
    wiper,
    shieldDome,
    magnetRing,
    nitroFlames,
    slowmoAura,
    bodyMats: [greenMat, yellowMat],
    headlightTarget,
  };
}

export function createObstacleRig(
  kind: ObstacleKind,
  textures: ProceduralTextureSet,
): ObstacleRig {
  const root = new THREE.Group();
  const animParts: ObstacleRig['animParts'] = {};

  if (kind === 'pothole') {
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.08, 18),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.92,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.02;
    root.add(rim);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(0.84, 18),
      new THREE.MeshStandardMaterial({
        color: 0x0e3b5c,
        emissive: 0x0284c7,
        emissiveIntensity: 0.32,
        roughness: 0.08,
        metalness: 0.65,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.025;
    root.add(water);

    const ripple = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({
        map: textures.rippleRingMap,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.035;
    root.add(ripple);
    animParts.ripple = ripple;

    // Small orange warning cone on the corner so players spot jumpable potholes easily
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 12), coneMat);
    cone.position.set(0.86, 0.28, -0.35);
    cone.castShadow = true;
    const coneBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 0.1, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    coneBand.position.set(0.86, 0.33, -0.35);
    root.add(cone, coneBand);
  } else if (kind === 'barricade') {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.72,
    });
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.barricadeMap,
      roughness: 0.42,
      metalness: 0.12,
    });

    const board = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.54, 0.14), boardMat);
    board.position.set(0, 1.05, 0);
    board.castShadow = true;
    root.add(board);

    const lowerBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.24, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }),
    );
    lowerBoard.position.set(0, 0.52, 0);
    root.add(lowerBoard);

    for (const lx of [-0.88, 0.88]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.38, 0.12), steelMat);
      leg.position.set(lx, 0.69, 0);
      leg.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.76), steelMat);
      foot.position.set(lx, 0.06, 0);
      root.add(leg, foot);
    }

    const beacons: THREE.Mesh[] = [];
    for (const bx of [-0.88, 0.88]) {
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 10),
        new THREE.MeshStandardMaterial({
          color: 0xffc857,
          emissive: 0xf59e0b,
          emissiveIntensity: 2.0,
          roughness: 0.2,
        }),
      );
      beacon.position.set(bx, 1.44, 0);
      root.add(beacon);
      beacons.push(beacon);
    }
    animParts.beacons = beacons;
  } else if (kind === 'cow') {
    const cowGroup = new THREE.Group();
    root.add(cowGroup);
    animParts.body = cowGroup;

    const coatMat = new THREE.MeshStandardMaterial({
      color: 0xf1ece1,
      roughness: 0.86,
      metalness: 0.02,
    });
    const spotMat = new THREE.MeshStandardMaterial({
      color: 0x7c5a43,
      roughness: 0.88,
      metalness: 0.02,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.5 });
    const garlandMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.28,
      roughness: 0.7,
    });

    // Main torso facing across/slightly angled on road
    const torso = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.76, 1.56, 3, 0.2), coatMat);
    torso.position.set(0, 1.02, 0);
    torso.castShadow = true;
    cowGroup.add(torso);

    // Classic Indian cow shoulder hump
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), coatMat);
    hump.scale.set(0.9, 1.15, 0.95);
    hump.position.set(0, 1.42, 0.36);
    cowGroup.add(hump);

    // Brown patch markings
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), spotMat);
    patch.scale.set(1.42, 0.75, 1.0);
    patch.position.set(0, 1.12, -0.2);
    cowGroup.add(patch);

    // Marigold collar garland
    const garland = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.08, 8, 16), garlandMat);
    garland.position.set(0, 1.12, 0.7);
    garland.rotation.x = 0.45;
    cowGroup.add(garland);

    // Grounded legs
    const legGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.78, 10);
    const hoofGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.1, 10);
    for (const [lx, lz] of [
      [-0.3, -0.52],
      [0.3, -0.52],
      [-0.3, 0.52],
      [0.3, 0.52],
    ]) {
      const leg = new THREE.Mesh(legGeo, coatMat);
      leg.position.set(lx, 0.42, lz);
      leg.castShadow = true;
      const hoof = new THREE.Mesh(hoofGeo, darkMat);
      hoof.position.set(lx, 0.05, lz);
      cowGroup.add(leg, hoof);
    }

    // Articulated head & gentle horns/ears
    const head = new THREE.Group();
    head.position.set(0, 1.24, 0.86);
    const skull = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.42, 0.54, 2, 0.12), coatMat);
    const snout = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.24, 0.26, 2, 0.08), darkMat);
    snout.position.set(0, -0.08, 0.28);
    head.add(skull, snout);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 8), spotMat);
      ear.rotation.z = sx * 1.2;
      ear.position.set(sx * 0.28, 0.06, -0.04);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 8), darkMat);
      horn.rotation.z = -sx * 0.35;
      horn.position.set(sx * 0.16, 0.28, -0.06);
      head.add(ear, horn);
    }
    cowGroup.add(head);
    animParts.head = head;

    // Swishing tail
    const tail = new THREE.Group();
    tail.position.set(0, 1.22, -0.78);
    const tailLine = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.62, 6), coatMat);
    tailLine.position.set(0, -0.31, 0);
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), spotMat);
    tuft.position.set(0, -0.62, 0);
    tail.add(tailLine, tuft);
    cowGroup.add(tail);
    animParts.tail = tail;

    // Slight angled pose reads better from chase camera
    cowGroup.rotation.y = 0.35;
  } else {
    // Parked Indian retro scooter
    const paintMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5a4,
      roughness: 0.28,
      metalness: 0.38,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.85,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.92 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x2d1e14, roughness: 0.8 });

    const deck = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.14, 1.15, 2, 0.04), paintMat);
    deck.position.set(0, 0.28, 0);
    const apron = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.78, 0.32, 2, 0.08), paintMat);
    apron.position.set(0, 0.66, -0.44);
    apron.rotation.x = -0.18;
    apron.castShadow = true;
    const rearPod = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.44, 0.88, 3, 0.12), paintMat);
    rearPod.position.set(0, 0.56, 0.36);
    rearPod.castShadow = true;
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.16, 0.68, 2, 0.05), seatMat);
    seat.position.set(0, 0.86, 0.28);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.68, 8), metalMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 1.12, -0.34);

    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.1, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0xff4d4d,
        emissive: 0xff1e1e,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      }),
    );
    tail.position.set(0, 0.66, 0.82);

    const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.12, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const frontW = new THREE.Mesh(wheelGeo, tireMat);
    frontW.position.set(0, 0.24, -0.62);
    const rearW = new THREE.Mesh(wheelGeo, tireMat);
    rearW.position.set(0, 0.24, 0.58);

    const body = new THREE.Group();
    body.add(deck, apron, rearPod, seat, handle, tail, frontW, rearW);
    body.rotation.z = 0.14; // parked leaning slightly on kickstand
    body.rotation.y = 0.18;
    root.add(body);
  }

  // Contact shadow disc under every obstacle
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(kind === 'pothole' ? 0.9 : 1.15, 16),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: kind === 'pothole' ? 0.25 : 0.52,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  return { root, kind, animParts };
}

export function createPickupRig(kind: 'chai' | PowerUpKind): PickupRig {
  const root = new THREE.Group();
  const spinner = new THREE.Group();
  root.add(spinner);

  if (kind === 'chai') {
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.85,
    });
    const chaiMat = new THREE.MeshStandardMaterial({
      color: 0xd98e54,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      roughness: 0.18,
    });
    const glassCup = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.58, 12), brassMat);
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.08, 12), chaiMat);
    liquid.position.y = 0.26;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.025, 8, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.rotation.x = Math.PI / 2;
    spinner.add(glassCup, liquid, halo);
  } else if (kind === 'magnet') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.82,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.65,
      roughness: 0.18,
      metalness: 0.9,
    });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 12, 20, Math.PI), mat);
    arch.rotation.z = Math.PI;
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.32, 12), mat);
    legL.position.set(-0.32, 0.16, 0);
    const legR = legL.clone();
    legR.position.set(0.32, 0.16, 0);
    const tipL = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.12, 12), tipMat);
    tipL.position.set(-0.32, 0.32, 0);
    const tipR = tipL.clone();
    tipR.position.set(0.32, 0.32, 0);
    spinner.add(arch, legL, legR, tipL, tipR);
  } else if (kind === 'shield') {
    const shell = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 1),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x059669,
        emissiveIntensity: 0.85,
        roughness: 0.16,
        metalness: 0.45,
        transparent: true,
        opacity: 0.86,
      }),
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x6ee7b7, blending: THREE.AdditiveBlending }),
    );
    spinner.add(shell, ring);
  } else if (kind === 'nitro') {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.68, 14),
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.72,
      }),
    );
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.255, 0.255, 0.18, 14),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    const nozzle = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.9, roughness: 0.2 }),
    );
    nozzle.position.y = 0.42;
    spinner.add(can, band, nozzle);
    spinner.rotation.z = 0.32;
  } else {
    // Slow-mo Raincoat / umbrella droplet emblem
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(0.46, 0.36, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.7,
        roughness: 0.3,
        metalness: 0.25,
      }),
    );
    canopy.position.y = 0.16;
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.56, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.8, roughness: 0.25 }),
    );
    handle.position.y = -0.14;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.035, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, blending: THREE.AdditiveBlending }),
    );
    ring.rotation.x = Math.PI / 2;
    spinner.add(canopy, handle, ring);
  }

  return { root, spinner, kind };
}

export function createRoadSegment(
  textures: ProceduralTextureSet,
  segmentIndex: number,
): THREE.Group {
  const seg = new THREE.Group();

  // Wet asphalt deck
  const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, SEGMENT_LENGTH);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.roadMap,
    roughnessMap: textures.roadRoughnessMap,
    bumpMap: textures.roadBumpMap,
    bumpScale: 0.035,
    roughness: 0.92,
    metalness: 0.28,
  });
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  seg.add(road);

  // Raised yellow-black painted curbs & sidewalks
  const curbGeo = new THREE.BoxGeometry(0.42, 0.24, SEGMENT_LENGTH);
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.curbMap,
    roughness: 0.65,
  });
  const sidewalkGeo = new THREE.BoxGeometry(5.2, 0.2, SEGMENT_LENGTH);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sidewalkMap,
    roughness: 0.72,
    metalness: 0.12,
  });

  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(side * (ROAD_WIDTH / 2 + 0.2), 0.12, 0);
    curb.receiveShadow = true;
    seg.add(curb);

    const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
    sw.position.set(side * (ROAD_WIDTH / 2 + 2.95), 0.1, 0);
    sw.receiveShadow = true;
    seg.add(sw);
  }

  // Mumbai streetlamps with warm amber sodium bulbs & ground light pools
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.78,
  });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  const poolMat = new THREE.MeshBasicMaterial({
    map: textures.lightPoolMap,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  for (const zOff of [-SEGMENT_LENGTH * 0.28, SEGMENT_LENGTH * 0.28]) {
    for (const side of [-1, 1]) {
      const lx = side * (ROAD_WIDTH / 2 + 0.75);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.8, 8), poleMat);
      pole.position.set(lx, 3.4, zOff);
      seg.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.09), poleMat);
      arm.position.set(lx - side * 0.7, 6.72, zOff);
      seg.add(arm);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.28), bulbMat);
      bulb.position.set(lx - side * 1.35, 6.62, zOff);
      seg.add(bulb);

      const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lx - side * 2.1, 0.03, zOff);
      seg.add(pool);
    }
  }

  // Multi-story Mumbai buildings lining both sides with rooftop water tanks & neon shop signs
  const tankMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.15,
  });
  const slotCount = 3;
  const slotZLen = SEGMENT_LENGTH / slotCount;

  for (const side of [-1, 1]) {
    for (let i = 0; i < slotCount; i++) {
      const hash = segmentIndex * 17 + i * 7 + (side > 0 ? 5 : 1);
      const bWidth = 6.2 + (hash % 3) * 0.9;
      const bDepth = slotZLen - 0.8;
      const bHeight = 14 + (hash % 5) * 4.5;
      const fIdx = hash % textures.buildingFacades.length;

      const bMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.buildingFacades[fIdx],
        emissive: 0xffffff,
        emissiveMap: textures.buildingEmissives[fIdx],
        emissiveIntensity: 0.72,
        roughness: 0.82,
        metalness: 0.08,
      });

      const bx = side * (ROAD_WIDTH / 2 + 5.2 + bWidth / 2);
      const bz = -SEGMENT_LENGTH / 2 + slotZLen * (i + 0.5);

      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bWidth, bHeight, bDepth), bMat);
      bldg.position.set(bx, bHeight / 2, bz);
      seg.add(bldg);

      // Rooftop black water tank (iconic Mumbai skyline silhouette detail!)
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.72, 1.5, 10), tankMat);
      tank.position.set(bx - side * 1.4, bHeight + 0.75, bz + ((hash % 3) - 1) * 1.8);
      seg.add(tank);

      // Glowing neon storefront sign facing the street
      const sIdx = (hash + i * 3) % textures.neonSigns.length;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 1.7),
        new THREE.MeshBasicMaterial({
          map: textures.neonSigns[sIdx],
          toneMapped: false,
        }),
      );
      sign.position.set(
        side * (ROAD_WIDTH / 2 + 5.05),
        4.1 + (hash % 2) * 0.5,
        bz,
      );
      sign.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      seg.add(sign);

      // Secondary upper projecting neon blade sign anchored flush with steel brackets
      if (i % 2 === 0) {
        const bladeY = 7.6 + (hash % 3) * 1.2;
        const bladeX = side * (ROAD_WIDTH / 2 + 4.05);
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 1.2, 0.16),
          new THREE.MeshBasicMaterial({
            map: textures.neonSigns[(sIdx + 2) % textures.neonSigns.length],
            toneMapped: false,
          }),
        );
        blade.position.set(bladeX, bladeY, bz);
        seg.add(blade);

        const wallEdgeX = side * (ROAD_WIDTH / 2 + 5.2);
        const bracketGeo = new THREE.BoxGeometry(Math.abs(wallEdgeX - bladeX) + 0.5, 0.08, 0.08);
        for (const dy of [-0.42, 0.42]) {
          const arm = new THREE.Mesh(bracketGeo, poleMat);
          arm.position.set((bladeX + wallEdgeX) / 2, bladeY + dy, bz);
          seg.add(arm);
        }
      }
    }
  }

  return seg;
}

export function createHorizonLandmark(): THREE.Group {
  // Iconic Mumbai Sea Link cable-stayed twin pylon silhouette on the horizon
  const group = new THREE.Group();
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x16223d,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.18,
    roughness: 0.65,
  });
  const cableMat = new THREE.LineBasicMaterial({
    color: 0x60a5fa,
    transparent: true,
    opacity: 0.42,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  for (const sx of [-10.5, 10.5]) {
    const legL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 34, 1.6), pylonMat);
    legL.position.set(sx - 2.1, 16, 0);
    legL.rotation.z = -0.1;
    const legR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 34, 1.6), pylonMat);
    legR.position.set(sx + 2.1, 16, 0);
    legR.rotation.z = 0.1;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), beaconMat);
    beacon.position.set(sx, 33.4, 0);
    group.add(legL, legR, beacon);

    // Radiating bridge cables
    const pts: number[] = [];
    for (let k = -5; k <= 5; k++) {
      if (k === 0) continue;
      pts.push(sx, 31, 0, sx + k * 4.2, 4, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.LineSegments(geo, cableMat));
  }

  // Distant deck & skyline silhouettes
  const deck = new THREE.Mesh(new THREE.BoxGeometry(90, 1.2, 3), pylonMat);
  deck.position.set(0, 4, 0);
  group.add(deck);

  return group;
}
