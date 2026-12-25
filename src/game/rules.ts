import {
  ActivePowerUps,
  BASE_SPEED,
  ComboState,
  GRAVITY,
  JUMP_BUFFER_SEC,
  JUMP_CUT_FACTOR,
  JUMP_VELOCITY,
  LANE_X,
  LaneIndex,
  MAX_SPEED,
  NITRO_SPEED_BONUS,
  OBSTACLE_SPECS,
  ObstacleKind,
  PLAYER_HALF_W,
  PLAYER_HALF_Z,
  POWERUP_DURATIONS,
  PowerUpKind,
  SLAM_VELOCITY,
  SLOWMO_TIME_SCALE,
  SPEED_RAMP_PER_SEC,
  SpawnPattern,
  SpawnedObstacle,
  SpawnedPickup,
} from './types';

export function clampDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt < 0) return 0;
  return Math.min(rawDt, 0.05);
}

export function createInitialPlayer() {
  return {
    lane: 1 as LaneIndex,
    targetLane: 1 as LaneIndex,
    x: LANE_X[1],
    y: 0,
    vy: 0,
    isJumping: false,
    jumpBufferTimer: 0,
    slamActive: false,
    bankAngle: 0,
    suspensionBounce: 0,
    invulnTimer: 0,
    hitFlashTimer: 0,
  };
}

export function createInitialPowerUps(): ActivePowerUps {
  return {
    magnet: 0,
    shield: 0,
    nitro: 0,
    slowmo: 0,
  };
}

export function createInitialCombo(): ComboState {
  return {
    count: 0,
    multiplier: 1,
    timer: 0,
    maxTimer: 4.5,
  };
}

export function shiftLane(current: LaneIndex, delta: -1 | 1): LaneIndex {
  const next = current + delta;
  if (next < 0) return 0;
  if (next > 2) return 2;
  return next as LaneIndex;
}

export function computeTargetSpeed(elapsedRunSec: number, powerUps: ActivePowerUps): number {
  const ramp = Math.min(MAX_SPEED, BASE_SPEED + Math.max(0, elapsedRunSec) * SPEED_RAMP_PER_SEC);
  const withNitro = powerUps.nitro > 0 ? ramp + NITRO_SPEED_BONUS : ramp;
  return withNitro;
}

export function computeEffectiveTimeScale(powerUps: ActivePowerUps): number {
  return powerUps.slowmo > 0 ? SLOWMO_TIME_SCALE : 1;
}

export function tickPowerUps(powerUps: ActivePowerUps, realDt: number): void {
  const dt = Math.max(0, realDt);
  powerUps.magnet = Math.max(0, powerUps.magnet - dt);
  powerUps.shield = Math.max(0, powerUps.shield - dt);
  powerUps.nitro = Math.max(0, powerUps.nitro - dt);
  powerUps.slowmo = Math.max(0, powerUps.slowmo - dt);
}

export function activatePowerUp(powerUps: ActivePowerUps, kind: PowerUpKind): void {
  powerUps[kind] = POWERUP_DURATIONS[kind];
}

export function computeMultiplierForCombo(comboCount: number): number {
  if (comboCount >= 24) return 5;
  if (comboCount >= 16) return 4;
  if (comboCount >= 10) return 3;
  if (comboCount >= 5) return 2;
  return 1;
}

export function advanceComboOnPickup(combo: ComboState): {
  newMultiplier: number;
  tieredUp: boolean;
  pointsAwarded: number;
} {
  const prevMultiplier = combo.multiplier;
  combo.count += 1;
  combo.multiplier = computeMultiplierForCombo(combo.count);
  // Generous combo timer slightly eases at very high multipliers so runs stay exciting
  combo.maxTimer = Math.max(3.4, 4.8 - (combo.multiplier - 1) * 0.28);
  combo.timer = combo.maxTimer;
  return {
    newMultiplier: combo.multiplier,
    tieredUp: combo.multiplier > prevMultiplier,
    pointsAwarded: 10 * combo.multiplier,
  };
}

export function decayCombo(combo: ComboState, dt: number): void {
  if (combo.timer <= 0) return;
  combo.timer = Math.max(0, combo.timer - dt);
  if (combo.timer === 0) {
    combo.count = 0;
    combo.multiplier = 1;
    combo.maxTimer = 4.5;
  }
}

export function stepPlayerVerticalPhysics(
  state: {
    y: number;
    vy: number;
    isJumping: boolean;
    jumpBufferTimer: number;
    slamActive: boolean;
  },
  dt: number,
  jumpRequested: boolean,
  jumpReleased: boolean,
  slamRequested: boolean,
): { jumped: boolean; landed: boolean; slammed: boolean } {
  let jumped = false;
  let landed = false;
  let slammed = false;

  if (jumpRequested) {
    state.jumpBufferTimer = JUMP_BUFFER_SEC;
  } else if (state.jumpBufferTimer > 0) {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  if (state.jumpBufferTimer > 0 && !state.isJumping && state.y <= 0.001) {
    state.vy = JUMP_VELOCITY;
    state.isJumping = true;
    state.slamActive = false;
    state.jumpBufferTimer = 0;
    jumped = true;
  }

  if (jumpReleased && state.isJumping && state.vy > 0 && !state.slamActive) {
    state.vy *= JUMP_CUT_FACTOR;
  }

  if (slamRequested && state.isJumping && !state.slamActive && state.y > 0.2) {
    state.vy = Math.min(state.vy, SLAM_VELOCITY);
    state.slamActive = true;
    slammed = true;
  }

  if (state.isJumping || state.y > 0) {
    state.vy -= GRAVITY * dt;
    state.y += state.vy * dt;
    if (state.y <= 0) {
      state.y = 0;
      state.vy = 0;
      state.isJumping = false;
      state.slamActive = false;
      landed = true;
    }
  }

  return { jumped, landed, slammed };
}

export interface AabbHitInput {
  playerX: number;
  playerY: number;
  playerZ: number;
  obsX: number;
  obsZ: number;
  kind: ObstacleKind;
}

export function checkObstacleCollision(input: AabbHitInput): boolean {
  const spec = OBSTACLE_SPECS[input.kind];
  // Forgiving hitbox padding keeps high-speed arcade dodging fair
  const padX = Math.abs(input.playerX - input.obsX);
  const padZ = Math.abs(input.playerZ - input.obsZ);
  const hitX = PLAYER_HALF_W * 0.8 + spec.halfW * 0.82;
  const hitZ = PLAYER_HALF_Z * 0.78 + spec.halfZ * 0.8;

  if (padX >= hitX || padZ >= hitZ) {
    return false;
  }

  if (spec.jumpable && input.playerY >= spec.height) {
    return false;
  }

  // Non-jumpable obstacles extend high enough that standard jumps cannot clear them
  if (!spec.jumpable && input.playerY >= spec.height + 0.65) {
    return false;
  }

  return true;
}

export type CollisionOutcome = 'none' | 'nitro_smash' | 'shield_save' | 'ignored' | 'crash';

export function resolveObstacleHit(
  powerUps: ActivePowerUps,
  invulnTimer: number,
  collided: boolean,
): CollisionOutcome {
  if (!collided) return 'none';
  if (powerUps.nitro > 0) return 'nitro_smash';
  if (invulnTimer > 0) return 'ignored';
  if (powerUps.shield > 0) {
    powerUps.shield = 0;
    return 'shield_save';
  }
  return 'crash';
}

export function checkPickupCollision(
  playerX: number,
  playerY: number,
  playerZ: number,
  pickX: number,
  pickY: number,
  pickZ: number,
  extraRadius = 0,
): boolean {
  const dx = playerX - pickX;
  const dy = playerY + 0.9 - pickY;
  const dz = playerZ - pickZ;
  const maxDist = 1.45 + extraRadius;
  return dx * dx + dy * dy + dz * dz <= maxDist * maxDist;
}

export function isPatternSolvable(obstacles: readonly SpawnedObstacle[]): boolean {
  // Check at every obstacle Z slice that at least one lane is either clear or jumpable
  const slices = new Set<number>();
  for (const o of obstacles) {
    slices.add(Math.round(o.zOffset));
  }
  for (const z of slices) {
    const blockedUnjumpable = new Set<LaneIndex>();
    for (const o of obstacles) {
      if (Math.abs(o.zOffset - z) < 4.5 && !OBSTACLE_SPECS[o.kind].jumpable) {
        blockedUnjumpable.add(o.lane);
      }
    }
    if (blockedUnjumpable.size >= 3) {
      return false;
    }
  }
  return true;
}

export function pickPowerUpKind(rng: () => number): PowerUpKind {
  const r = rng();
  if (r < 0.3) return 'magnet';
  if (r < 0.56) return 'shield';
  if (r < 0.78) return 'nitro';
  return 'slowmo';
}

function pickRandomObstacleKind(rng: () => number, allowHard: boolean): ObstacleKind {
  const r = rng();
  if (!allowHard) {
    return r < 0.55 ? 'pothole' : 'barricade';
  }
  if (r < 0.28) return 'pothole';
  if (r < 0.54) return 'barricade';
  if (r < 0.78) return 'cow';
  return 'scooter';
}

export function generateSpawnPattern(
  elapsedRunSec: number,
  rng: () => number = Math.random,
): SpawnPattern {
  const allowHard = elapsedRunSec > 6;
  const difficulty = Math.min(1, elapsedRunSec / 95);
  const obstacles: SpawnedObstacle[] = [];
  const pickups: SpawnedPickup[] = [];

  const lanes: LaneIndex[] = [0, 1, 2];
  const safeLane = lanes[Math.floor(rng() * 3)];
  const otherLanes = lanes.filter((l) => l !== safeLane);

  const roll = rng();

  if (roll < 0.28) {
    // Classic single hazard with inviting chai arc on a safe lane
    const blockedLane = otherLanes[Math.floor(rng() * otherLanes.length)];
    const kind = pickRandomObstacleKind(rng, allowHard);
    obstacles.push({ kind, lane: blockedLane, zOffset: 0 });
    const chaiLane = kind === 'pothole' && rng() < 0.45 ? blockedLane : safeLane;
    for (let i = 0; i < 4; i++) {
      const overPothole = chaiLane === blockedLane && kind === 'pothole';
      pickups.push({
        kind: 'chai',
        lane: chaiLane,
        zOffset: -4.5 + i * 3.0,
        yOffset: overPothole && (i === 1 || i === 2) ? 2.1 : 0.78,
      });
    }
  } else if (roll < 0.62) {
    // Two-lane wall with guaranteed open safe lane (or jumpable pothole)
    const k1 = pickRandomObstacleKind(rng, allowHard);
    const k2 = pickRandomObstacleKind(rng, allowHard);
    obstacles.push({ kind: k1, lane: otherLanes[0], zOffset: 0 });
    obstacles.push({ kind: k2, lane: otherLanes[1], zOffset: rng() < 0.4 ? 0 : -1.5 });
    for (let i = 0; i < 3; i++) {
      pickups.push({
        kind: 'chai',
        lane: safeLane,
        zOffset: -3.5 + i * 3.2,
        yOffset: 0.78,
      });
    }
  } else if (roll < 0.84) {
    // Jumpable pothole triple OR staggered chicane
    if (rng() < 0.45) {
      for (const l of lanes) {
        obstacles.push({ kind: 'pothole', lane: l, zOffset: 0 });
      }
      pickups.push({
        kind: 'chai',
        lane: safeLane,
        zOffset: 0,
        yOffset: 2.25,
      });
    } else {
      const firstLane = otherLanes[0];
      const secondLane = otherLanes[1];
      obstacles.push({
        kind: pickRandomObstacleKind(rng, allowHard),
        lane: firstLane,
        zOffset: 0,
      });
      obstacles.push({
        kind: pickRandomObstacleKind(rng, allowHard),
        lane: secondLane,
        zOffset: 10.5 - difficulty * 1.5,
      });
      pickups.push({ kind: 'chai', lane: safeLane, zOffset: 0, yOffset: 0.78 });
      pickups.push({ kind: 'chai', lane: safeLane, zOffset: 3.2, yOffset: 0.78 });
      pickups.push({ kind: 'chai', lane: firstLane, zOffset: 10.5, yOffset: 0.78 });
    }
  } else {
    // High-density late-run weave with single hazard + cow/scooter buddy
    obstacles.push({
      kind: allowHard ? 'cow' : 'barricade',
      lane: otherLanes[0],
      zOffset: 0,
    });
    obstacles.push({
      kind: allowHard ? 'scooter' : 'pothole',
      lane: otherLanes[1],
      zOffset: 0,
    });
    for (let i = 0; i < 4; i++) {
      pickups.push({
        kind: 'chai',
        lane: safeLane,
        zOffset: -5 + i * 3.0,
        yOffset: 0.78,
      });
    }
  }

  // Fair chance to place a gleaming power-up on the safe lane
  const powerChance = elapsedRunSec < 8 ? 0.34 : 0.24;
  if (rng() < powerChance) {
    pickups.push({
      kind: pickPowerUpKind(rng),
      lane: safeLane,
      zOffset: 6.2,
      yOffset: 1.05,
    });
  }

  // Safety guarantee invariant
  if (!isPatternSolvable(obstacles)) {
    obstacles.pop();
  }

  const baseLength = 26 - difficulty * 5.2;
  return {
    obstacles,
    pickups,
    length: Math.max(18.5, baseLength),
  };
}

export function chooseAutopilotLane(
  currentLane: LaneIndex,
  obstacles: ReadonlyArray<{ lane: LaneIndex; z: number; kind: ObstacleKind }>,
): LaneIndex {
  const threatDist = 18;
  const blocked = [false, false, false];

  for (const o of obstacles) {
    if (o.z > -threatDist && o.z < 2.2) {
      blocked[o.lane] = true;
    }
  }

  if (!blocked[currentLane]) return currentLane;

  const preference: LaneIndex[] =
    currentLane === 1 ? [0, 2, 1] : currentLane === 0 ? [1, 2, 0] : [1, 0, 2];

  for (const l of preference) {
    if (!blocked[l]) return l;
  }
  return currentLane;
}

export function formatInteger(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('en-US');
}
