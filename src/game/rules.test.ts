import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activatePowerUp,
  advanceComboOnPickup,
  checkObstacleCollision,
  checkPickupCollision,
  chooseAutopilotLane,
  clampDt,
  computeEffectiveTimeScale,
  computeMultiplierForCombo,
  computeTargetSpeed,
  createInitialCombo,
  createInitialPlayer,
  createInitialPowerUps,
  decayCombo,
  generateSpawnPattern,
  isPatternSolvable,
  resolveObstacleHit,
  shiftLane,
  stepPlayerVerticalPhysics,
  tickPowerUps,
} from './rules';
import { LANE_X, NITRO_SPEED_BONUS, POWERUP_DURATIONS, SLOWMO_TIME_SCALE } from './types';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('clampDt caps spikes and rejects negative/NaN values', () => {
  assert.equal(clampDt(0.016), 0.016);
  assert.equal(clampDt(2.5), 0.05);
  assert.equal(clampDt(-1), 0);
  assert.equal(clampDt(Number.NaN), 0);
});

test('shiftLane clamps strictly within the 3 lanes', () => {
  assert.equal(shiftLane(0, -1), 0);
  assert.equal(shiftLane(0, 1), 1);
  assert.equal(shiftLane(1, 1), 2);
  assert.equal(shiftLane(2, 1), 2);
  assert.equal(shiftLane(2, -1), 1);
});

test('jump physics supports jump buffering, variable jump cut, and slam landing', () => {
  const p = createInitialPlayer();
  const start = stepPlayerVerticalPhysics(p, 0.016, true, false, false);
  assert.equal(start.jumped, true);
  assert.equal(p.isJumping, true);
  assert.ok(p.vy > 0);

  const preCutVy = p.vy;
  stepPlayerVerticalPhysics(p, 0.016, false, true, false);
  assert.ok(p.vy < preCutVy * 0.65);

  stepPlayerVerticalPhysics(p, 0.016, false, false, false);
  const slam = stepPlayerVerticalPhysics(p, 0.016, false, false, true);
  assert.equal(slam.slammed, true);

  let landed = false;
  for (let i = 0; i < 60 && !landed; i++) {
    const res = stepPlayerVerticalPhysics(p, 0.016, false, false, false);
    if (res.landed) landed = true;
  }
  assert.equal(landed, true);
  assert.equal(p.y, 0);
  assert.equal(p.isJumping, false);
});

test('forgiving collision clears jumpable potholes while blocking barricades and cows', () => {
  // Ground level hits pothole
  assert.equal(
    checkObstacleCollision({
      playerX: LANE_X[1],
      playerY: 0,
      playerZ: 0,
      obsX: LANE_X[1],
      obsZ: 0,
      kind: 'pothole',
    }),
    true,
  );

  // Mid-jump clears pothole
  assert.equal(
    checkObstacleCollision({
      playerX: LANE_X[1],
      playerY: 0.9,
      playerZ: 0,
      obsX: LANE_X[1],
      obsZ: 0,
      kind: 'pothole',
    }),
    false,
  );

  // Jump still collides with tall barricade
  assert.equal(
    checkObstacleCollision({
      playerX: LANE_X[1],
      playerY: 1.0,
      playerZ: 0,
      obsX: LANE_X[1],
      obsZ: 0,
      kind: 'barricade',
    }),
    true,
  );

  // Adjacent lane misses cleanly
  assert.equal(
    checkObstacleCollision({
      playerX: LANE_X[0],
      playerY: 0,
      playerZ: 0,
      obsX: LANE_X[1],
      obsZ: 0,
      kind: 'cow',
    }),
    false,
  );
});

test('power-up hit resolution handles nitro smash, shield save, invulnerability, and crash', () => {
  const power = createInitialPowerUps();
  assert.equal(resolveObstacleHit(power, 0, true), 'crash');

  activatePowerUp(power, 'shield');
  assert.equal(power.shield, POWERUP_DURATIONS.shield);
  assert.equal(resolveObstacleHit(power, 0, true), 'shield_save');
  assert.equal(power.shield, 0);

  assert.equal(resolveObstacleHit(power, 0.5, true), 'ignored');

  activatePowerUp(power, 'nitro');
  assert.equal(resolveObstacleHit(power, 0, true), 'nitro_smash');
  assert.ok(power.nitro > 0);
});

test('speed ramp, nitro bonus, and slow-mo time scale calculate accurately', () => {
  const power = createInitialPowerUps();
  const base = computeTargetSpeed(0, power);
  const later = computeTargetSpeed(40, power);
  assert.ok(later > base);
  assert.equal(computeEffectiveTimeScale(power), 1);

  activatePowerUp(power, 'nitro');
  assert.equal(computeTargetSpeed(0, power), base + NITRO_SPEED_BONUS);

  activatePowerUp(power, 'slowmo');
  assert.equal(computeEffectiveTimeScale(power), SLOWMO_TIME_SCALE);

  tickPowerUps(power, 2);
  assert.equal(power.nitro, POWERUP_DURATIONS.nitro - 2);
  assert.equal(power.slowmo, POWERUP_DURATIONS.slowmo - 2);
});

test('combo multiplier progression tiers up and decays cleanly', () => {
  const combo = createInitialCombo();
  assert.equal(computeMultiplierForCombo(0), 1);
  assert.equal(computeMultiplierForCombo(5), 2);
  assert.equal(computeMultiplierForCombo(10), 3);
  assert.equal(computeMultiplierForCombo(16), 4);
  assert.equal(computeMultiplierForCombo(24), 5);

  let sawTierUp = false;
  for (let i = 0; i < 6; i++) {
    const r = advanceComboOnPickup(combo);
    if (r.tieredUp) sawTierUp = true;
  }
  assert.equal(sawTierUp, true);
  assert.equal(combo.multiplier, 2);

  decayCombo(combo, 10);
  assert.equal(combo.count, 0);
  assert.equal(combo.multiplier, 1);
});

test('200 generated spawn patterns always preserve a solvable path', () => {
  const rng = makeSeededRng(424242);
  for (let i = 0; i < 200; i++) {
    const elapsed = (i % 10) * 12;
    const pattern = generateSpawnPattern(elapsed, rng);
    assert.equal(
      isPatternSolvable(pattern.obstacles),
      true,
      `Pattern ${i} at t=${elapsed}s blocked all 3 lanes with unjumpable hazards`,
    );
    assert.ok(pattern.length >= 18.5);
  }
});

test('pickup collision and autopilot lane avoidance work deterministically', () => {
  assert.equal(checkPickupCollision(0, 0, 0, 0.3, 0.8, 0.1), true);
  assert.equal(checkPickupCollision(0, 0, 0, 3.2, 0.8, 0.1), false);

  const lane = chooseAutopilotLane(1, [{ lane: 1, z: -8, kind: 'barricade' }]);
  assert.notEqual(lane, 1);
});
