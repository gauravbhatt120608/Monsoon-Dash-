import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MonsoonAudio } from './audio';
import {
  AutorickshawRig,
  ObstacleRig,
  PickupRig,
  createAutorickshawRig,
  createHorizonLandmark,
  createObstacleRig,
  createPickupRig,
  createRoadSegment,
} from './models';
import {
  activatePowerUp,
  advanceComboOnPickup,
  checkObstacleCollision,
  checkPickupCollision,
  chooseAutopilotLane,
  clampDt,
  computeEffectiveTimeScale,
  computeTargetSpeed,
  createInitialCombo,
  createInitialPlayer,
  createInitialPowerUps,
  decayCombo,
  generateSpawnPattern,
  resolveObstacleHit,
  shiftLane,
  stepPlayerVerticalPhysics,
  tickPowerUps,
} from './rules';
import { ProceduralTextureSet, createProceduralTextures } from './textures';
import {
  ActivePowerUps,
  BASE_SPEED,
  GamePhase,
  HudSnapshot,
  LANE_X,
  LaneIndex,
  MAGNET_PULL_RADIUS,
  MilestoneToast,
  OBSTACLE_NAMES,
  ObstacleKind,
  POWERUP_COLORS,
  POWERUP_LABELS,
  PowerUpKind,
  ProjectedPopup,
  SEGMENT_COUNT,
  SEGMENT_LENGTH,
} from './types';

const BEST_SCORE_STORAGE_KEY = 'monsoon_dash_best_v1';
const RAIN_COUNT = 820;
const PARTICLE_POOL_SIZE = 140;
const RIPPLE_POOL_SIZE = 14;

interface ActiveObstacle {
  rig: ObstacleRig;
  kind: ObstacleKind;
  lane: LaneIndex;
  z: number;
  x: number;
  smashed: boolean;
  smashVy: number;
  smashVx: number;
  smashSpin: number;
}

interface ActivePickup {
  rig: PickupRig;
  kind: 'chai' | PowerUpKind;
  lane: LaneIndex;
  z: number;
  x: number;
  y: number;
  baseY: number;
  collected: boolean;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface PooledRipple {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  maxAge: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPopup: (popup: ProjectedPopup) => void;
  onToast: (toast: MilestoneToast) => void;
  onPowerBarFrame?: (powerUps: ActivePowerUps) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function loadBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(value: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.round(value)));
  } catch {
    // Ignore storage errors
  }
}

// Pre-allocated math scratch objects (zero per-frame GC)
const _projVec = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();
const _sprayColor = new THREE.Color(0xbfe8ff);
const _chaiColor = new THREE.Color(0xfbbf24);
const _shieldColor = new THREE.Color(0x34d399);
const _nitroColor = new THREE.Color(0xfb923c);
const _magnetColor = new THREE.Color(0x38bdf8);
const _slowmoColor = new THREE.Color(0xfacc15);
const _crashColor = new THREE.Color(0xef4444);

export class MonsoonDashEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private audio: MonsoonAudio;

  private rickshaw: AutorickshawRig;
  private segments: THREE.Group[] = [];
  private horizonGroup: THREE.Group;

  private rainGeo: THREE.BufferGeometry;
  private rainPositions: Float32Array;
  private rainSpeeds: Float32Array;

  private particleMesh: THREE.InstancedMesh;
  private particles: PooledParticle[] = [];
  private particleCursor = 0;

  private ripples: PooledRipple[] = [];
  private rippleTimer = 0;

  private obstacles: ActiveObstacle[] = [];
  private pickups: ActivePickup[] = [];
  private nextSpawnDistance = 0;

  // Lighting refs for dynamic lightning
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private lightningLight: THREE.DirectionalLight;
  private headSpot: THREE.SpotLight;
  private lightningTimer = 7.5;
  private lightningFlash = 0;

  // Game state
  private phase: GamePhase = 'title';
  private player = createInitialPlayer();
  private powerUps = createInitialPowerUps();
  private combo = createInitialCombo();
  private speed = BASE_SPEED;
  private distance = 0;
  private score = 0;
  private bestScore = loadBestScore();
  private chaiCount = 0;
  private elapsedRunSec = 0;
  private crashReason = '';
  private isNewBest = false;
  private hitstopTimer = 0;
  private defeatDelayTimer = 0;
  private trauma = 0;
  private wheelSpin = 0;
  private clockTime = 0;
  private hudEmitAccum = 0;
  private popupSeq = 1;
  private toastSeq = 1;
  private lastMilestone = 0;
  private sprayAccum = 0;

  // Input flags
  private jumpRequested = false;
  private jumpReleased = false;
  private slamRequested = false;

  // Loop management
  private frameId = 0;
  private timerId = 0;
  private lastFrameMs = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, autoStart = false) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new MonsoonAudio();
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer configured for ACESFilmicToneMapping + SRGBColorSpace + software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'monsoon-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040716);
    this.scene.fog = new THREE.FogExp2(0x05091b, 0.0124);

    // Procedural Studio Environment Map (PMREMGenerator + RoomEnvironment) on all devices
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.36;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.2, 240);
    this.camera.position.set(0, 4.4, 7.6);
    this.camera.lookAt(0, 1.5, -14);

    // Generate procedural Mumbai textures
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Balanced midnight monsoon lighting rig (cool indigo night vs warm sodium amber)
    this.hemiLight = new THREE.HemisphereLight(0x3a5496, 0x16100a, 0.72);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffcf88, 0.92);
    this.keyLight.position.set(14, 24, 18);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 70;
      this.keyLight.shadow.camera.left = -16;
      this.keyLight.shadow.camera.right = 16;
      this.keyLight.shadow.camera.top = 18;
      this.keyLight.shadow.camera.bottom = -18;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    // Cool moonlight / lightning rim light from ahead
    this.lightningLight = new THREE.DirectionalLight(0xc7e2ff, 0.52);
    this.lightningLight.position.set(-10, 26, -32);
    this.scene.add(this.lightningLight);

    // Build pooling road segments
    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const seg = createRoadSegment(this.textures, i);
      seg.position.z = -i * SEGMENT_LENGTH + SEGMENT_LENGTH * 0.4;
      this.scene.add(seg);
      this.segments.push(seg);
    }

    // Horizon Mumbai Sea Link silhouette landmark
    this.horizonGroup = createHorizonLandmark();
    this.horizonGroup.position.set(0, -1.2, -162);
    this.scene.add(this.horizonGroup);

    // Hero autorickshaw
    this.rickshaw = createAutorickshawRig(this.textures);
    this.rickshaw.root.position.set(0, 0, 0);
    this.scene.add(this.rickshaw.root);

    // Headlight SpotLight mounted onto rickshaw nose
    this.headSpot = new THREE.SpotLight(0xffcf70, 5.2, 34, Math.PI / 5.2, 0.55, 1.3);
    this.headSpot.position.set(0, 0.95, -1.25);
    this.headSpot.target = this.rickshaw.headlightTarget;
    this.rickshaw.root.add(this.headSpot);

    // High-density slanted monsoon rain LineSegments (zero GC update)
    const rainBuild = this.buildRainSystem();
    this.rainGeo = rainBuild.geo;
    this.rainPositions = rainBuild.positions;
    this.rainSpeeds = rainBuild.speeds;
    this.scene.add(rainBuild.lines);

    // Pre-allocated InstancedMesh particle pool for tire spray & bursts
    const pGeo = new THREE.SphereGeometry(0.11, 6, 5);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _dummyObj.position.set(0, -50, 0);
      _dummyObj.scale.setScalar(0.001);
      _dummyObj.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummyObj.matrix);
      this.particleMesh.setColorAt(i, _sprayColor);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Pooled rain puddle ripple rings expanding across the wet road
    const ripGeo = new THREE.PlaneGeometry(1.1, 1.1);
    for (let i = 0; i < RIPPLE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.rippleRingMap,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ripGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, 0.032, -100);
      mesh.visible = false;
      this.scene.add(mesh);
      this.ripples.push({ mesh, active: false, age: 0, maxAge: 0.9 });
    }

    // Seed initial patterns ahead so menu & first run look rich right away
    this.seedInitialPatterns(true);

    // Handle container resize cleanly
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('blur', this.clearInputFlags);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    // Pre-compile shaders on real GPUs to prevent first-frame hitch
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    if (autoStart) {
      this.startGame(true);
    } else {
      this.setPhase('title');
      this.emitHud();
    }

    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  private buildRainSystem() {
    const positions = new Float32Array(RAIN_COUNT * 6);
    const speeds = new Float32Array(RAIN_COUNT);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const x = (Math.random() - 0.5) * 34;
      const y = Math.random() * 20;
      const z = 8 - Math.random() * 72;
      const len = 0.85 + Math.random() * 0.7;
      const idx = i * 6;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
      positions[idx + 3] = x - 0.22;
      positions[idx + 4] = y - len;
      positions[idx + 5] = z + 0.35;
      speeds[i] = 26 + Math.random() * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xc8e4ff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    return { geo, positions, speeds, lines };
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
  }

  public startGame(skipAudioUnlock = false): void {
    if (!skipAudioUnlock) {
      this.audio.unlock();
    }
    this.clearDynamicEntities();
    this.player = createInitialPlayer();
    this.powerUps = createInitialPowerUps();
    this.combo = createInitialCombo();
    this.speed = BASE_SPEED;
    this.distance = 0;
    this.score = 0;
    this.chaiCount = 0;
    this.elapsedRunSec = 0;
    this.crashReason = '';
    this.isNewBest = false;
    this.hitstopTimer = 0;
    this.defeatDelayTimer = 0;
    this.trauma = 0;
    this.lastMilestone = 0;
    this.clearInputFlags();

    this.rickshaw.root.position.set(0, 0, 0);
    this.rickshaw.body.rotation.set(0, 0, 0);
    this.rickshaw.body.scale.set(1, 1, 1);

    this.seedInitialPatterns(false);
    this.setPhase('playing');
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
      this.clearInputFlags();
      this.audio.updateEngine(0, false, false);
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.audio.unlock();
      this.setPhase('playing');
      this.lastFrameMs = performance.now();
      this.emitHud();
    }
  }

  public goToTitle(): void {
    this.clearDynamicEntities();
    this.player = createInitialPlayer();
    this.powerUps = createInitialPowerUps();
    this.combo = createInitialCombo();
    this.speed = BASE_SPEED * 0.85;
    this.defeatDelayTimer = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.clearInputFlags();
    this.seedInitialPatterns(true);
    this.setPhase('title');
    this.emitHud();
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.emitHud();
    return muted;
  }

  public moveLane(delta: -1 | 1): void {
    if (this.phase !== 'playing' || this.defeatDelayTimer > 0) return;
    this.audio.unlock();
    const next = shiftLane(this.player.targetLane, delta);
    if (next !== this.player.targetLane) {
      this.player.targetLane = next;
      this.player.lane = next;
      this.player.bankAngle -= delta * 0.24;
      this.audio.playLaneShift();
    }
  }

  public requestJump(): void {
    if (this.phase !== 'playing' || this.defeatDelayTimer > 0) return;
    this.audio.unlock();
    this.jumpRequested = true;
  }

  public releaseJump(): void {
    this.jumpReleased = true;
  }

  public requestSlam(): void {
    if (this.phase !== 'playing' || this.defeatDelayTimer > 0) return;
    this.audio.unlock();
    this.slamRequested = true;
  }

  private clearInputFlags = (): void => {
    this.jumpRequested = false;
    this.jumpReleased = false;
    this.slamRequested = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearInputFlags();
    }
  };

  private clearDynamicEntities(): void {
    for (const o of this.obstacles) {
      this.scene.remove(o.rig.root);
    }
    this.obstacles.length = 0;
    for (const p of this.pickups) {
      this.scene.remove(p.rig.root);
    }
    this.pickups.length = 0;
    this.nextSpawnDistance = 0;
  }

  private seedInitialPatterns(forMenu: boolean): void {
    // Keep opening 36m completely clear so players have fair reaction time
    let cursorZ = forMenu ? -30 : -44;
    for (let i = 0; i < 4; i++) {
      const len = this.spawnPatternAt(cursorZ, forMenu ? 12 : i * 2);
      cursorZ -= len;
    }
    this.nextSpawnDistance = -cursorZ - 42;
  }

  private spawnPatternAt(baseZ: number, simulatedElapsedSec: number): number {
    const pattern = generateSpawnPattern(simulatedElapsedSec);
    for (const obs of pattern.obstacles) {
      const rig = createObstacleRig(obs.kind, this.textures);
      const x = LANE_X[obs.lane];
      const z = baseZ - obs.zOffset;
      rig.root.position.set(x, 0, z);
      this.scene.add(rig.root);
      this.obstacles.push({
        rig,
        kind: obs.kind,
        lane: obs.lane,
        x,
        z,
        smashed: false,
        smashVy: 0,
        smashVx: 0,
        smashSpin: 0,
      });
    }

    for (const pk of pattern.pickups) {
      const rig = createPickupRig(pk.kind);
      const x = LANE_X[pk.lane];
      const z = baseZ - pk.zOffset;
      rig.root.position.set(x, pk.yOffset, z);
      this.scene.add(rig.root);
      this.pickups.push({
        rig,
        kind: pk.kind,
        lane: pk.lane,
        x,
        z,
        y: pk.yOffset,
        baseY: pk.yOffset,
        collected: false,
      });
    }

    return pattern.length;
  }

  private emitParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    color: THREE.Color,
    spread: number,
    speedY: number,
    maxLife = 0.55,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + (Math.random() - 0.5) * 0.25;
      p.z = z + (Math.random() - 0.5) * 0.4;
      p.vx = (Math.random() - 0.5) * spread;
      p.vy = speedY * (0.5 + Math.random() * 0.7);
      p.vz = (Math.random() - 0.5) * spread + 4;
      p.life = maxLife * (0.6 + Math.random() * 0.5);
      p.maxLife = p.life;
      p.scale = 0.6 + Math.random() * 0.85;
      p.color.copy(color);
    }
  }

  private projectPopup(worldX: number, worldY: number, worldZ: number, text: string, color: string): void {
    _projVec.set(worldX, worldY, worldZ).project(this.camera);
    // Guard against behind-camera projections
    if (_projVec.z < -1 || _projVec.z > 1) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const sx = (_projVec.x * 0.5 + 0.5) * width;
    const sy = (-_projVec.y * 0.5 + 0.5) * height;
    this.callbacks.onPopup({
      id: this.popupSeq++,
      text,
      color,
      x: Math.max(48, Math.min(width - 48, sx)),
      y: Math.max(48, Math.min(height - 48, sy)),
    });
  }

  private pushToast(text: string, accent: string): void {
    this.callbacks.onToast({
      id: this.toastSeq++,
      text,
      accent,
    });
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timerId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.timerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timerId = window.setTimeout(cb, 80);
      }
    };
    this.timerId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = clampDt(rawDt);

    if (this.phase !== 'paused') {
      this.updateSimulation(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateSimulation(realDt: number): void {
    this.clockTime += realDt;

    // Lightning ambiance in the midnight Mumbai sky
    this.lightningTimer -= realDt;
    if (this.lightningTimer <= 0) {
      this.lightningFlash = 1.0;
      this.lightningTimer = 7 + Math.random() * 11;
      if (this.phase === 'playing') {
        this.audio.playThunder();
      }
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - realDt * 2.8);
    }
    const flashPow = this.lightningFlash * this.lightningFlash;
    this.lightningLight.intensity = 0.52 + flashPow * 3.8;
    const skyBase = this.scene.background as THREE.Color;
    skyBase.setRGB(
      0.028 + flashPow * 0.14,
      0.048 + flashPow * 0.18,
      0.118 + flashPow * 0.25,
    );
    (this.scene.fog as THREE.FogExp2).color.copy(skyBase);

    // Hitstop freeze pauses simulation movement briefly while FX & shake stay alive
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - realDt);
      this.updateParticles(realDt);
      this.updateCamera(realDt);
      return;
    }

    // Brief dramatic defeat beat before Game Over modal locks in
    if (this.defeatDelayTimer > 0) {
      this.defeatDelayTimer = Math.max(0, this.defeatDelayTimer - realDt);
      this.updateRain(realDt, 4);
      this.updateParticles(realDt);
      this.updateCamera(realDt);
      this.rickshaw.body.rotation.z = THREE.MathUtils.damp(
        this.rickshaw.body.rotation.z,
        0.32,
        6,
        realDt,
      );
      if (this.defeatDelayTimer === 0) {
        this.finishGameOver();
      }
      return;
    }

    const isPlaying = this.phase === 'playing';
    const isMenu = this.phase === 'title';

    if (isPlaying) {
      this.elapsedRunSec += realDt;
      tickPowerUps(this.powerUps, realDt);
      decayCombo(this.combo, realDt);
    }

    const timeScale = isPlaying ? computeEffectiveTimeScale(this.powerUps) : 1;
    const simDt = realDt * timeScale;

    if (isPlaying) {
      const targetSpeed = computeTargetSpeed(this.elapsedRunSec, this.powerUps);
      this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, 5.5, realDt);
      this.distance += this.speed * simDt;
      this.score += this.speed * simDt * 0.65 * this.combo.multiplier;

      const milestone = Math.floor(this.distance / 250) * 250;
      if (milestone >= 250 && milestone > this.lastMilestone) {
        this.lastMilestone = milestone;
        this.pushToast(`${milestone}m Milestone!`, '#facc15');
      }
    } else if (isMenu) {
      this.speed = 17.5;
      // Autonomous menu cruising autopilot steers around approaching hazards
      const autoLane = chooseAutopilotLane(this.player.targetLane, this.obstacles);
      if (autoLane !== this.player.targetLane) {
        const delta = autoLane > this.player.targetLane ? 1 : -1;
        this.player.targetLane = autoLane;
        this.player.lane = autoLane;
        this.player.bankAngle -= delta * 0.16;
      }
    } else {
      // Game over coast to stop
      this.speed = THREE.MathUtils.damp(this.speed, 0, 4, realDt);
    }

    const travel = this.speed * simDt;
    this.audio.updateEngine(
      Math.max(0, Math.min(1, (this.speed - 14) / 28)),
      isPlaying,
      this.powerUps.nitro > 0,
    );

    // Move & loop road segments seamlessly
    for (const seg of this.segments) {
      seg.position.z += travel;
      if (seg.position.z > SEGMENT_LENGTH * 0.95) {
        seg.position.z -= SEGMENT_LENGTH * SEGMENT_COUNT;
      }
    }

    // Player lateral glide & suspension banking
    const targetX = LANE_X[this.player.targetLane];
    this.player.x = THREE.MathUtils.damp(this.player.x, targetX, 13.5, realDt);
    this.player.bankAngle = THREE.MathUtils.damp(this.player.bankAngle, 0, 7.5, realDt);

    if (this.player.invulnTimer > 0) {
      this.player.invulnTimer = Math.max(0, this.player.invulnTimer - realDt);
    }
    if (this.player.hitFlashTimer > 0) {
      this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - realDt);
    }

    // Vertical jump / slam physics
    const vRes = stepPlayerVerticalPhysics(
      this.player,
      simDt,
      this.jumpRequested,
      this.jumpReleased,
      this.slamRequested,
    );
    this.jumpRequested = false;
    this.jumpReleased = false;
    this.slamRequested = false;

    if (vRes.jumped) {
      this.player.suspensionBounce = 0.22;
      this.audio.playJump();
      this.emitParticles(this.player.x, 0.18, 0.4, 7, _sprayColor, 4.2, 3.2, 0.36);
    }
    if (vRes.landed) {
      this.player.suspensionBounce = -0.26;
      this.trauma = Math.min(1, this.trauma + 0.18);
      this.audio.playLandSplash();
      this.emitParticles(this.player.x, 0.16, 0.6, 12, _sprayColor, 6.2, 3.8, 0.42);
    }

    this.player.suspensionBounce = THREE.MathUtils.damp(
      this.player.suspensionBounce,
      0,
      9,
      realDt,
    );

    // Squash & stretch + engine rumble bob
    const rumbleBob =
      !this.player.isJumping && this.speed > 2
        ? Math.sin(this.clockTime * (14 + this.speed * 0.4)) * 0.025
        : 0;
    const stretchY = 1 + this.player.suspensionBounce;
    const squashXZ = 1 / Math.sqrt(Math.max(0.65, stretchY));

    this.rickshaw.root.position.set(this.player.x, this.player.y, 0);
    this.rickshaw.body.position.y = rumbleBob;
    this.rickshaw.body.rotation.z = this.player.bankAngle + (targetX - this.player.x) * -0.06;
    this.rickshaw.body.rotation.x = this.player.isJumping
      ? THREE.MathUtils.clamp(this.player.vy * 0.018, -0.18, 0.22)
      : this.powerUps.nitro > 0
        ? 0.045
        : 0;
    this.rickshaw.body.scale.set(squashXZ, stretchY, squashXZ);

    // Wheel spin & windshield wiper sweep
    this.wheelSpin += travel * 3.1;
    for (const w of this.rickshaw.wheels) {
      w.rotation.x = -this.wheelSpin;
    }
    this.rickshaw.wiper.rotation.z = Math.sin(this.clockTime * 6.4) * 0.85;

    // Power-up VFX on hero autorickshaw
    this.rickshaw.shieldDome.visible = this.powerUps.shield > 0;
    if (this.powerUps.shield > 0) {
      const s = 1 + Math.sin(this.clockTime * 7) * 0.04;
      this.rickshaw.shieldDome.scale.setScalar(s);
    }
    this.rickshaw.magnetRing.visible = this.powerUps.magnet > 0;
    if (this.powerUps.magnet > 0) {
      this.rickshaw.magnetRing.rotation.z = this.clockTime * 4.2;
    }
    this.rickshaw.slowmoAura.visible = this.powerUps.slowmo > 0;
    if (this.powerUps.slowmo > 0) {
      this.rickshaw.slowmoAura.rotation.z = -this.clockTime * 2.2;
    }
    this.rickshaw.nitroFlames.visible = this.powerUps.nitro > 0;
    if (this.powerUps.nitro > 0) {
      const flick = 0.85 + Math.random() * 0.45;
      this.rickshaw.nitroFlames.scale.set(1, 1, flick);
    }

    // Hit flash tint
    const flashEmissive = this.player.hitFlashTimer > 0 ? 0.65 : 0;
    for (const mat of this.rickshaw.bodyMats) {
      mat.emissive.setHex(flashEmissive > 0 ? 0xffffff : 0x000000);
      mat.emissiveIntensity = flashEmissive;
    }

    // Continuous wet-road tire spray while grounded
    if (!this.player.isJumping && this.speed > 5) {
      this.sprayAccum += realDt;
      if (this.sprayAccum > 0.045) {
        this.sprayAccum = 0;
        this.emitParticles(this.player.x - 0.72, 0.12, 0.9, 1, _sprayColor, 1.1, 1.8, 0.28);
        this.emitParticles(this.player.x + 0.72, 0.12, 0.9, 1, _sprayColor, 1.1, 1.8, 0.28);
      }
    }

    // Spawn upcoming road patterns
    if (isPlaying || isMenu) {
      this.nextSpawnDistance -= travel;
      if (this.nextSpawnDistance <= 0) {
        const len = this.spawnPatternAt(-152, isMenu ? 14 : this.elapsedRunSec);
        this.nextSpawnDistance += len;
      }
    }

    // Advance obstacles & check collisions
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.smashed) {
        o.smashVy -= 26 * realDt;
        o.rig.root.position.x += o.smashVx * realDt;
        o.rig.root.position.y += o.smashVy * realDt;
        o.rig.root.position.z += travel * 0.4;
        o.rig.root.rotation.x += o.smashSpin * realDt;
        o.rig.root.rotation.z += o.smashSpin * 0.7 * realDt;
      } else {
        o.z += travel;
        o.rig.root.position.z = o.z;
      }

      // Subtle living obstacle animations
      if (o.rig.animParts.ripple) {
        const s = 0.6 + ((this.clockTime * 0.8 + i * 0.27) % 1) * 0.95;
        o.rig.animParts.ripple.scale.setScalar(s);
      }
      if (o.rig.animParts.beacons) {
        const blink = Math.sin(this.clockTime * 8 + i) > 0 ? 2.5 : 0.35;
        for (const b of o.rig.animParts.beacons) {
          (b.material as THREE.MeshStandardMaterial).emissiveIntensity = blink;
        }
      }
      if (o.rig.animParts.head) {
        o.rig.animParts.head.rotation.x = Math.sin(this.clockTime * 2.1 + i) * 0.14;
      }
      if (o.rig.animParts.tail) {
        o.rig.animParts.tail.rotation.z = Math.sin(this.clockTime * 4.5 + i) * 0.35;
      }

      if (isPlaying && !o.smashed) {
        const collided = checkObstacleCollision({
          playerX: this.player.x,
          playerY: this.player.y,
          playerZ: 0,
          obsX: o.x,
          obsZ: o.z,
          kind: o.kind,
        });
        const outcome = resolveObstacleHit(this.powerUps, this.player.invulnTimer, collided);
        if (outcome === 'nitro_smash') {
          o.smashed = true;
          o.smashVx = (o.x >= this.player.x ? 1 : -1) * (9 + Math.random() * 5);
          o.smashVy = 11 + Math.random() * 4;
          o.smashSpin = 8;
          this.score += 50 * this.combo.multiplier;
          this.trauma = Math.min(1, this.trauma + 0.38);
          this.emitParticles(o.x, 1.0, o.z, 16, _nitroColor, 8.5, 6.2, 0.55);
          this.projectPopup(o.x, 1.8, o.z, `SMASH +${50 * this.combo.multiplier}`, '#fb923c');
          this.audio.playShieldSave();
        } else if (outcome === 'shield_save') {
          o.smashed = true;
          o.smashVx = (o.x >= this.player.x ? 1 : -1) * 7.5;
          o.smashVy = 9.5;
          o.smashSpin = 6;
          this.player.invulnTimer = 1.0;
          this.player.hitFlashTimer = 0.25;
          this.hitstopTimer = 0.055;
          this.trauma = Math.min(1, this.trauma + 0.5);
          this.emitParticles(this.player.x, 1.1, 0, 20, _shieldColor, 9, 5.5, 0.6);
          this.projectPopup(this.player.x, 2.3, 0, 'SHIELD SAVED!', '#34d399');
          this.audio.playShieldSave();
          this.emitHud();
        } else if (outcome === 'crash') {
          this.triggerCrash(OBSTACLE_NAMES[o.kind]);
          break;
        }
      }

      if (o.z > 14 || o.rig.root.position.y < -12) {
        this.scene.remove(o.rig.root);
        this.obstacles.splice(i, 1);
      }
    }

    // Advance pickups & magnet attraction
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.z += travel;
      p.y = p.baseY + Math.sin(this.clockTime * 3.8 + i * 0.9) * 0.14;

      if (isPlaying && !p.collected && p.kind === 'chai' && this.powerUps.magnet > 0) {
        const dx = this.player.x - p.x;
        const dz = -p.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < MAGNET_PULL_RADIUS * MAGNET_PULL_RADIUS) {
          const pullRate = 11.5 * realDt;
          p.x = THREE.MathUtils.lerp(p.x, this.player.x, Math.min(1, pullRate));
          p.z = THREE.MathUtils.lerp(p.z, 0, Math.min(1, pullRate * 0.85));
          p.y = THREE.MathUtils.lerp(p.y, this.player.y + 0.95, Math.min(1, pullRate));
        }
      }

      p.rig.root.position.set(p.x, p.y, p.z);
      p.rig.spinner.rotation.y += realDt * (p.kind === 'chai' ? 2.4 : 3.2);

      if (isPlaying && !p.collected) {
        const extraR = p.kind === 'chai' && this.powerUps.magnet > 0 ? 0.65 : 0.2;
        if (
          checkPickupCollision(this.player.x, this.player.y, 0, p.x, p.y, p.z, extraR)
        ) {
          p.collected = true;
          this.handlePickup(p);
        }
      }

      if (p.collected || p.z > 12) {
        this.scene.remove(p.rig.root);
        this.pickups.splice(i, 1);
      }
    }

    this.updateRain(realDt, this.speed);
    this.updateRipples(realDt, travel);
    this.updateParticles(realDt);
    this.updateCamera(realDt);

    // Throttled HUD updates (<= 10Hz) plus direct ref callback for smooth power bars
    if (this.callbacks.onPowerBarFrame) {
      this.callbacks.onPowerBarFrame(this.powerUps);
    }
    this.hudEmitAccum += realDt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private handlePickup(p: ActivePickup): void {
    if (p.kind === 'chai') {
      const res = advanceComboOnPickup(this.combo);
      this.chaiCount += 1;
      this.score += res.pointsAwarded;
      this.audio.playChaiPickup(this.combo.count);
      this.emitParticles(p.x, p.y, p.z, 8, _chaiColor, 4.5, 4.0, 0.42);
      this.projectPopup(p.x, p.y + 0.85, p.z, `+${res.pointsAwarded}`, '#fde047');
      if (res.tieredUp) {
        this.pushToast(`${res.newMultiplier}x Combo Multiplier!`, '#fbbf24');
      }
    } else {
      activatePowerUp(this.powerUps, p.kind);
      const colorHex = POWERUP_COLORS[p.kind];
      const fxColor =
        p.kind === 'magnet'
          ? _magnetColor
          : p.kind === 'shield'
            ? _shieldColor
            : p.kind === 'nitro'
              ? _nitroColor
              : _slowmoColor;
      this.audio.playPowerUp();
      this.emitParticles(p.x, p.y, p.z, 16, fxColor, 6.8, 5.2, 0.55);
      this.projectPopup(p.x, p.y + 1.0, p.z, POWERUP_LABELS[p.kind], colorHex);
      this.pushToast(`${POWERUP_LABELS[p.kind]} Active`, colorHex);
      this.emitHud();
    }
  }

  private triggerCrash(reason: string): void {
    this.crashReason = reason;
    this.hitstopTimer = 0.06;
    this.defeatDelayTimer = 0.48;
    this.trauma = 1.0;
    this.player.hitFlashTimer = 0.35;
    this.audio.playCrash();
    this.emitParticles(this.player.x, 1.0, 0, 24, _crashColor, 10, 6.5, 0.65);
    this.emitParticles(this.player.x, 0.7, 0, 12, _chaiColor, 7, 5.0, 0.55);
  }

  private finishGameOver(): void {
    const finalScore = Math.round(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      this.isNewBest = true;
      saveBestScore(this.bestScore);
    }
    this.setPhase('gameover');
    this.audio.updateEngine(0, false, false);
    this.emitHud();
  }

  private updateRain(dt: number, roadSpeed: number): void {
    const pos = this.rainPositions;
    const speeds = this.rainSpeeds;
    for (let i = 0; i < RAIN_COUNT; i++) {
      const idx = i * 6;
      const spd = speeds[i];
      pos[idx] -= 3.8 * dt;
      pos[idx + 1] -= spd * dt;
      pos[idx + 2] += roadSpeed * 0.65 * dt;

      if (pos[idx + 1] < 0 || pos[idx + 2] > 12) {
        pos[idx] = this.player.x + (Math.random() - 0.5) * 32;
        pos[idx + 1] = 14 + Math.random() * 8;
        pos[idx + 2] = -4 - Math.random() * 68;
      }
      pos[idx + 3] = pos[idx] - 0.22;
      pos[idx + 4] = pos[idx + 1] - 1.15;
      pos[idx + 5] = pos[idx + 2] + 0.42;
    }
    (this.rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateRipples(dt: number, travel: number): void {
    this.rippleTimer += dt;
    if (this.rippleTimer > 0.09) {
      this.rippleTimer = 0;
      const slot = this.ripples.find((r) => !r.active);
      if (slot) {
        slot.active = true;
        slot.age = 0;
        slot.maxAge = 0.65 + Math.random() * 0.4;
        slot.mesh.visible = true;
        slot.mesh.position.set(
          (Math.random() - 0.5) * 9.5,
          0.032,
          -4 - Math.random() * 34,
        );
        slot.mesh.scale.setScalar(0.2);
      }
    }
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.age += dt;
      r.mesh.position.z += travel;
      const t = r.age / r.maxAge;
      if (t >= 1 || r.mesh.position.z > 8) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        r.mesh.scale.setScalar(0.2 + t * 1.45);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.5;
      }
    }
  }

  private updateParticles(dt: number): void {
    let anyDirty = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummyObj.position.set(0, -50, 0);
        _dummyObj.scale.setScalar(0.001);
        _dummyObj.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummyObj.matrix);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const alpha = p.life / p.maxLife;
      _dummyObj.position.set(p.x, p.y, p.z);
      _dummyObj.scale.setScalar(p.scale * alpha);
      _dummyObj.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummyObj.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateCamera(dt: number): void {
    const isMenu = this.phase === 'title';
    const desiredX = isMenu
      ? this.player.x * 0.38 + Math.sin(this.clockTime * 0.45) * 1.35
      : this.player.x * 0.62;
    const desiredY = isMenu ? 3.85 + Math.sin(this.clockTime * 0.6) * 0.18 : 4.35 + this.player.y * 0.42;
    const desiredZ = isMenu ? 7.9 : 7.45 + (this.powerUps.nitro > 0 ? 0.85 : 0);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 6.2, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 6.2, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 5.2, dt);

    const targetFov = this.powerUps.nitro > 0 ? 73 : 62;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
      this.camera.updateProjectionMatrix();
    }

    // Decaying trauma^2 camera shake
    this.trauma = Math.max(0, this.trauma - dt * 1.85);
    const shake = this.trauma * this.trauma;
    const sx = shake * (Math.random() * 2 - 1) * 0.35;
    const sy = shake * (Math.random() * 2 - 1) * 0.25;

    this.camera.lookAt(
      this.player.x * 0.36 + sx,
      (isMenu ? 2.1 : 1.55) + this.player.y * 0.35 + sy,
      -16,
    );
    this.camera.rotation.z =
      (this.camera.position.x - this.player.x) * 0.015 + shake * (Math.random() - 0.5) * 0.04;
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate({
      phase: this.phase,
      score: Math.round(this.score),
      bestScore: Math.max(this.bestScore, Math.round(this.score)),
      distance: Math.round(this.distance),
      chaiCount: this.chaiCount,
      comboCount: this.combo.count,
      comboMultiplier: this.combo.multiplier,
      comboFraction: this.combo.maxTimer > 0 ? this.combo.timer / this.combo.maxTimer : 0,
      speedKmh: Math.round(this.speed * 2.4),
      muted: this.audio.isMuted(),
      powerUps: { ...this.powerUps },
      crashReason: this.crashReason,
      isNewBest: this.isNewBest,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.timerId);
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('blur', this.clearInputFlags);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.textures.dispose();
    this.audio.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      if (mat) {
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else {
          mat.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
