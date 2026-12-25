export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type LaneIndex = 0 | 1 | 2;

export type ObstacleKind = 'pothole' | 'barricade' | 'cow' | 'scooter';

export type PowerUpKind = 'magnet' | 'shield' | 'nitro' | 'slowmo';

export interface ActivePowerUps {
  magnet: number;
  shield: number;
  nitro: number;
  slowmo: number;
}

export interface ObstacleHitSpec {
  halfW: number;
  halfZ: number;
  height: number;
  jumpable: boolean;
}

export interface PlayerState {
  lane: LaneIndex;
  targetLane: LaneIndex;
  x: number;
  y: number;
  vy: number;
  isJumping: boolean;
  jumpBufferTimer: number;
  slamActive: boolean;
  bankAngle: number;
  suspensionBounce: number;
  invulnTimer: number;
  hitFlashTimer: number;
}

export interface ComboState {
  count: number;
  multiplier: number;
  timer: number;
  maxTimer: number;
}

export interface SpawnedObstacle {
  kind: ObstacleKind;
  lane: LaneIndex;
  zOffset: number;
}

export interface SpawnedPickup {
  kind: 'chai' | PowerUpKind;
  lane: LaneIndex;
  zOffset: number;
  yOffset: number;
}

export interface SpawnPattern {
  obstacles: SpawnedObstacle[];
  pickups: SpawnedPickup[];
  length: number;
}

export interface ProjectedPopup {
  id: number;
  text: string;
  color: string;
  x: number;
  y: number;
}

export interface MilestoneToast {
  id: number;
  text: string;
  accent: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  distance: number;
  chaiCount: number;
  comboCount: number;
  comboMultiplier: number;
  comboFraction: number;
  speedKmh: number;
  muted: boolean;
  powerUps: ActivePowerUps;
  crashReason: string;
  isNewBest: boolean;
}

export const LANE_WIDTH = 3.2;
export const LANE_X: readonly [number, number, number] = [-LANE_WIDTH, 0, LANE_WIDTH];
export const ROAD_WIDTH = 11.4;
export const SEGMENT_LENGTH = 36;
export const SEGMENT_COUNT = 6;

export const BASE_SPEED = 20;
export const MAX_SPEED = 42;
export const SPEED_RAMP_PER_SEC = 0.28;
export const NITRO_SPEED_BONUS = 20;
export const SLOWMO_TIME_SCALE = 0.56;

export const JUMP_VELOCITY = 13.8;
export const GRAVITY = 36.5;
export const SLAM_VELOCITY = -24;
export const JUMP_BUFFER_SEC = 0.12;
export const JUMP_CUT_FACTOR = 0.55;

export const PLAYER_HALF_W = 0.72;
export const PLAYER_HALF_Z = 1.2;

export const MAGNET_PULL_RADIUS = 13.5;

export const POWERUP_DURATIONS: Record<PowerUpKind, number> = {
  magnet: 9.0,
  shield: 12.0,
  nitro: 5.0,
  slowmo: 6.5,
};

export const POWERUP_LABELS: Record<PowerUpKind, string> = {
  magnet: 'Magnet',
  shield: 'Waterproof Shield',
  nitro: 'Nitro Boost',
  slowmo: 'Slow-Mo Raincoat',
};

export const POWERUP_COLORS: Record<PowerUpKind, string> = {
  magnet: '#38bdf8',
  shield: '#34d399',
  nitro: '#fb923c',
  slowmo: '#facc15',
};

export const OBSTACLE_SPECS: Record<ObstacleKind, ObstacleHitSpec> = {
  pothole: { halfW: 0.92, halfZ: 0.85, height: 0.48, jumpable: true },
  barricade: { halfW: 1.02, halfZ: 0.34, height: 1.6, jumpable: false },
  cow: { halfW: 0.78, halfZ: 1.05, height: 1.75, jumpable: false },
  scooter: { halfW: 0.56, halfZ: 0.98, height: 1.35, jumpable: false },
};

export const OBSTACLE_NAMES: Record<ObstacleKind, string> = {
  pothole: 'Flooded Pothole',
  barricade: 'Barricade',
  cow: 'Stray Cow',
  scooter: 'Parked Scooter',
};
