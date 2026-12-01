import { loadAdminConfig } from './admin';
import { soundEngine } from './audio';
import { formatMissionRewardText } from './missions';
import { pickRandomPowerUpType, POWER_UP_CONFIGS } from './powerups';
import { getSkinById, getWormAbility, WORM_SKINS } from './skins';
import {
  addWalletCoins,
  CASUAL_COIN_EARN_RATE,
  getModeBestScore,
  loadDailyMissions,
  loadHighScores,
  loadWalletCoins,
  recordGameResult,
  saveDailyMissions,
  unlockSkin,
} from './storage';
import {
  ActivePowerUpStatus,
  AiPersonality,
  DailyMissionsData,
  FloatingText,
  GameMode,
  GameStatus,
  Hazard,
  HudSnapshot,
  LeaderboardEntry,
  MissionCompletionBanner,
  Orb,
  Particle,
  PlayerInputState,
  PowerUpItem,
  PowerUpType,
  Vec2,
  WormAbility,
  WormEntity,
} from './types';

export const WORLD_RADIUS = 2100;
const ORB_TARGET_COUNT = 340;
const POWERUP_TARGET_COUNT = 12;
const AI_TARGET_COUNT = 16;
const RANKED_BR_AI_COUNT = 20;
const RANKED_ZONE_MIN_RADIUS = 680;
const RANKED_ZONE_GRACE_SEC = 10;
const RANKED_ZONE_SHRINK_RATE = 10.5;
const TITLE_AI_COUNT = 12;
const PARTICLE_POOL_SIZE = 420;
const TEXT_POOL_SIZE = 40;

const ORB_COLORS = [
  '#38BDF8', // sky
  '#10B981', // emerald
  '#F59E0B', // amber
  '#F43F5E', // rose
  '#A78BFA', // violet
  '#22D3EE', // cyan
  '#84CC16', // lime
  '#FB923C', // orange
];

const AI_NAMES = [
  'NagaCyber',
  'KobraX',
  'ViperZero',
  'MambaNova',
  'RajaUlar',
  'SancaPro',
  'Krait99',
  'BlazeTail',
  'ApexCoil',
  'NeonFang',
  'ShadowScale',
  'PulseViper',
  'Vortex',
  'Garuda',
  'Phantom',
  'TitanWorm',
  'Surya',
  'Astra',
];

const AI_PERSONALITIES: AiPersonality[] = ['hunter', 'scavenger', 'interceptor', 'cautious'];

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, maxStep: number): number {
  const diff = normalizeAngle(target - current);
  if (Math.abs(diff) <= maxStep) return target;
  return normalizeAngle(current + Math.sign(diff) * maxStep);
}

function randomInArena(margin = 220): Vec2 {
  const r = Math.sqrt(Math.random()) * (WORLD_RADIUS - margin);
  const theta = Math.random() * Math.PI * 2;
  return { x: Math.cos(theta) * r, y: Math.sin(theta) * r };
}

export class GameEngine {
  public status: GameStatus = 'TITLE';
  public mode: GameMode = 'battle';
  public worms: WormEntity[] = [];
  public orbs: Orb[] = [];
  public powerUps: PowerUpItem[] = [];
  public activePowerUps: Partial<Record<PowerUpType, number>> = {};
  public hazards: Hazard[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];

  public camera: Vec2 = { x: 0, y: 0 };
  public cameraZoom = 1;
  public shakeTime = 0;
  public shakeIntensity = 0;
  public hitstopTimer = 0;
  public worldTime = 0;
  public survivalTime = 0;
  public playerFlashTimer = 0;
  public currentArenaRadius = WORLD_RADIUS;

  private nextOrbId = 1;
  private nextPowerUpId = 1;
  private nextHazardId = 1;
  private nextAiId = 1;
  private aiRespawnTimer = 0;
  private powerUpSpawnTimer = 0;
  private playerLevel = 1;
  private levelBannerTimer = 0;
  private levelBannerNumber: number | null = null;
  private missionBannerTimer = 0;
  private activeMissionBanner: MissionCompletionBanner | null = null;
  private sessionPowerUpsCollected = 0;
  private bankedMatchCoins = 0;
  private coinRemainder = 0;
  private walletCoins = 0;
  private dailyMissionsData: DailyMissionsData = { dateKey: '', missions: [] };
  private deathReason = '';
  private isNewRecord = false;
  private isVictory = false;
  private currentHighScore = 0;
  private hudEmitTimer = 0;

  private playerName = 'Pemain';
  private playerSkinId = 'cyber-viper';
  private playerAbility: WormAbility = getWormAbility('cyber-viper');
  private passiveShieldCooldown = 0;

  public input: PlayerInputState = {
    targetAngle: null,
    hasPointerDirection: false,
    boostHeld: false,
    keyVector: { x: 0, y: 0 },
  };

  private onHudUpdate?: (snapshot: HudSnapshot) => void;
  private onGameOver?: (snapshot: HudSnapshot) => void;
  private onMissionCompleted?: () => void;

  constructor(callbacks?: {
    onHudUpdate?: (snapshot: HudSnapshot) => void;
    onGameOver?: (snapshot: HudSnapshot) => void;
    onMissionCompleted?: () => void;
  }) {
    this.onHudUpdate = callbacks?.onHudUpdate;
    this.onGameOver = callbacks?.onGameOver;
    this.onMissionCompleted = callbacks?.onMissionCompleted;
    this.walletCoins = loadWalletCoins();
    this.dailyMissionsData = loadDailyMissions();

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 3,
        color: '#38BDF8',
        alpha: 1,
        life: 0,
        maxLife: 0.4,
      });
    }

    for (let i = 0; i < TEXT_POOL_SIZE; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -38,
        text: '',
        color: '#FFFFFF',
        life: 0,
        maxLife: 0.9,
        scale: 1,
      });
    }

    this.initAttractMode();
  }

  private isBattleLike(): boolean {
    return this.mode === 'battle' || this.mode === 'ranked_battle';
  }

  private isSingleLike(): boolean {
    return this.mode === 'single' || this.mode === 'ranked_single';
  }

  private isRanked(): boolean {
    return this.mode === 'ranked_battle' || this.mode === 'ranked_single';
  }

  private accumulateScaledCoins(scaledAmount: number): number {
    this.coinRemainder += Math.max(0, scaledAmount);
    const whole = Math.floor(this.coinRemainder);
    this.coinRemainder -= whole;
    return whole;
  }

  private applyCoinRate(rawCoins: number): number {
    const rate = this.isRanked()
      ? loadAdminConfig().rankedCoinRatePct / 100
      : CASUAL_COIN_EARN_RATE;
    return this.accumulateScaledCoins(Math.max(0, rawCoins) * rate);
  }

  public initAttractMode(): void {
    this.status = 'TITLE';
    this.worms = [];
    this.orbs = [];
    this.powerUps = [];
    this.activePowerUps = {};
    this.hazards = [];
    this.camera = { x: 0, y: 0 };
    this.cameraZoom = 0.85;
    this.survivalTime = 0;
    this.currentArenaRadius = WORLD_RADIUS;
    this.isVictory = false;
    this.coinRemainder = 0;
    this.playerAbility = getWormAbility('cyber-viper');
    this.passiveShieldCooldown = 0;
    this.levelBannerNumber = null;
    this.activeMissionBanner = null;
    this.missionBannerTimer = 0;
    this.walletCoins = loadWalletCoins();
    this.dailyMissionsData = loadDailyMissions();

    for (let i = 0; i < ORB_TARGET_COUNT; i++) {
      this.spawnRandomOrb();
    }
    for (let i = 0; i < 8; i++) {
      this.spawnPowerUp();
    }
    for (let i = 0; i < TITLE_AI_COUNT; i++) {
      this.spawnAiWorm(true);
    }
    this.emitHud();
  }

  public startGame(mode: GameMode, playerName: string, skinId: string): void {
    this.bankCurrentSessionCoins();
    this.mode = mode;
    this.playerName = playerName.trim() || 'Pemain';
    this.playerSkinId = skinId;
    this.playerAbility = getWormAbility(skinId);
    this.passiveShieldCooldown = 0;
    this.status = 'PLAYING';
    this.worms = [];
    this.orbs = [];
    this.powerUps = [];
    this.activePowerUps = {};
    this.hazards = [];
    this.survivalTime = 0;
    this.currentArenaRadius = WORLD_RADIUS;
    this.playerLevel = 1;
    this.levelBannerNumber = null;
    this.levelBannerTimer = 0;
    this.missionBannerTimer = 0;
    this.activeMissionBanner = null;
    this.sessionPowerUpsCollected = 0;
    this.bankedMatchCoins = 0;
    this.coinRemainder = 0;
    this.walletCoins = loadWalletCoins();
    this.dailyMissionsData = loadDailyMissions();
    for (const m of this.dailyMissionsData.missions) {
      m.progress = m.completed ? m.target : 0;
      m.completedThisRun = false;
    }
    this.deathReason = '';
    this.isNewRecord = false;
    this.isVictory = false;
    this.shakeTime = 0;
    this.hitstopTimer = 0;
    this.playerFlashTimer = 0;
    this.aiRespawnTimer = 0;
    this.powerUpSpawnTimer = 0;

    for (const p of this.particles) p.active = false;
    for (const t of this.floatingTexts) t.active = false;

    const highScores = loadHighScores();
    this.currentHighScore = getModeBestScore(highScores, mode);

    // Populate food orbs & initial special power-ups
    for (let i = 0; i < ORB_TARGET_COUNT; i++) {
      this.spawnRandomOrb();
    }
    for (let i = 0; i < POWERUP_TARGET_COUNT; i++) {
      this.spawnPowerUp();
    }

    // Spawn player near center with slight offset + WormAbility starting perks
    const startAngle = Math.random() * Math.PI * 2;
    const player = this.createWorm({
      id: 'player',
      name: this.playerName,
      isPlayer: true,
      skinId: this.playerSkinId,
      x: (Math.random() - 0.5) * 280,
      y: (Math.random() - 0.5) * 280,
      angle: startAngle,
      initialMass: 20 + this.playerAbility.startMassBonus,
    });
    player.spawnProtection = this.playerAbility.spawnShieldSec;
    this.worms.push(player);
    this.camera = { x: player.segments[0].x, y: player.segments[0].y };
    this.cameraZoom = 1;

    if (this.playerAbility.startBuffs && this.playerAbility.startBuffs.length > 0) {
      for (const buff of this.playerAbility.startBuffs) {
        const baseDur = POWER_UP_CONFIGS[buff].duration || 8;
        player.activePowerUps[buff] = Number(
          Math.max(6, baseDur * 0.7 * this.playerAbility.powerUpDurationMult).toFixed(1)
        );
      }
      this.activePowerUps = { ...player.activePowerUps };
    }
    if (this.playerAbility.powerRank >= 30) {
      this.emitFloatingText(
        player.segments[0].x,
        player.segments[0].y - 34,
        this.playerAbility.title.toUpperCase(),
        getSkinById(this.playerSkinId).primary,
        1.15
      );
    }

    if (this.isBattleLike()) {
      const initialAiCount =
        this.mode === 'ranked_battle' ? RANKED_BR_AI_COUNT : AI_TARGET_COUNT;
      for (let i = 0; i < initialAiCount; i++) {
        this.spawnAiWorm(true);
      }
    } else {
      // Single Player progressive hazards
      const initialHazards = this.mode === 'ranked_single' ? 8 : 5;
      for (let i = 0; i < initialHazards; i++) {
        this.spawnHazard(true);
      }
    }

    soundEngine.unlock();
    soundEngine.startMusic();
    this.emitHud();
  }

  public pause(): void {
    if (this.status === 'PLAYING') {
      this.status = 'PAUSED';
      this.input.boostHeld = false;
      this.emitHud();
    }
  }

  public resume(): void {
    if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.bankCurrentSessionCoins();
    soundEngine.stopMusic();
    this.initAttractMode();
  }

  private bankCurrentSessionCoins(): void {
    if (this.status !== 'PLAYING' && this.status !== 'PAUSED') return;
    const player = this.getPlayerWorm();
    if (!player) return;
    const unbanked = Math.max(0, player.coins - this.bankedMatchCoins);
    if (unbanked > 0) {
      this.walletCoins = addWalletCoins(unbanked);
      this.bankedMatchCoins = player.coins;
    }
  }

  private createWorm(opts: {
    id: string;
    name: string;
    isPlayer: boolean;
    aiPersonality?: AiPersonality;
    skinId: string;
    x: number;
    y: number;
    angle: number;
    initialMass: number;
  }): WormEntity {
    const segmentCount = Math.min(220, 14 + Math.floor(opts.initialMass / 5));
    const radius = this.computeRadius(opts.initialMass);
    const spacing = radius * 0.62;
    const segments: Vec2[] = [];
    for (let i = 0; i < segmentCount; i++) {
      segments.push({
        x: opts.x - Math.cos(opts.angle) * spacing * i,
        y: opts.y - Math.sin(opts.angle) * spacing * i,
      });
    }

    return {
      id: opts.id,
      name: opts.name,
      isPlayer: opts.isPlayer,
      aiPersonality: opts.aiPersonality,
      skinId: opts.skinId,
      segments,
      angle: opts.angle,
      targetAngle: opts.angle,
      speed: 210,
      radius,
      score: 0,
      coins: 0,
      mass: opts.initialMass,
      kills: 0,
      boostEnergy: 100,
      isBoosting: false,
      boostCooldown: 0,
      alive: true,
      spawnProtection: 2.0,
      activePowerUps: {},
      passiveShieldCooldown: 0,
      aiTimer: 0,
      aiWanderAngle: opts.angle,
    };
  }

  public hasWormPowerUp(worm: WormEntity, type: PowerUpType): boolean {
    return (worm.activePowerUps[type] ?? 0) > 0;
  }

  public hasPowerUp(type: PowerUpType): boolean {
    const player = this.getPlayerWorm();
    if (player) return this.hasWormPowerUp(player, type);
    return (this.activePowerUps[type] ?? 0) > 0;
  }

  public isWormFrozen(worm: WormEntity): boolean {
    const head = worm.segments[0];
    if (!head) return false;
    for (const other of this.worms) {
      if (!other.alive || other.id === worm.id) continue;
      if (!this.hasWormPowerUp(other, 'freeze')) continue;
      if (other.isPlayer) return true;
      const oHead = other.segments[0];
      if (!oHead) continue;
      const dx = head.x - oHead.x;
      const dy = head.y - oHead.y;
      if (dx * dx + dy * dy <= 760 * 760) {
        return true;
      }
    }
    return false;
  }

  private isNearCamera(x: number, y: number, radius = 920): boolean {
    const dx = x - this.camera.x;
    const dy = y - this.camera.y;
    return dx * dx + dy * dy <= radius * radius;
  }

  private spawnPowerUp(): void {
    const pos = randomInArena(180);
    this.powerUps.push({
      id: this.nextPowerUpId++,
      type: pickRandomPowerUpType(),
      x: pos.x,
      y: pos.y,
      radius: 18,
      pulsePhase: Math.random() * Math.PI * 2,
    });
  }

  private computeRadius(mass: number): number {
    return Math.min(28, 12.5 + Math.sqrt(mass) * 0.42);
  }

  private computeLevel(score: number): { level: number; progress: number } {
    const level = 1 + Math.floor(Math.sqrt(score / 95));
    const currentThreshold = (level - 1) * (level - 1) * 95;
    const nextThreshold = level * level * 95;
    const span = Math.max(1, nextThreshold - currentThreshold);
    const progress = Math.max(0, Math.min(1, (score - currentThreshold) / span));
    return { level, progress };
  }

  private spawnAiWorm(initial = false): void {
    const player = this.getPlayerWorm();
    let pos = randomInArena(340);
    if (player && player.alive) {
      for (let tries = 0; tries < 10; tries++) {
        const candidate = randomInArena(320);
        const dx = candidate.x - player.segments[0].x;
        const dy = candidate.y - player.segments[0].y;
        if (dx * dx + dy * dy > 540 * 540) {
          pos = candidate;
          break;
        }
      }
    }

    const aiSkins = WORM_SKINS.filter((s) => s.id !== this.playerSkinId || this.status === 'TITLE');
    const skin = aiSkins[Math.floor(Math.random() * aiSkins.length)];
    const ability = getWormAbility(skin.id);
    const name = AI_NAMES[Math.floor(Math.random() * AI_NAMES.length)];
    const personality = AI_PERSONALITIES[Math.floor(Math.random() * AI_PERSONALITIES.length)];
    const baseInitialMass = initial
      ? 20 + Math.random() * 90
      : 22 + Math.random() * 40 + this.playerLevel * 8;
    const initialMass = baseInitialMass + ability.startMassBonus;
    const angle = Math.atan2(-pos.y, -pos.x) + (Math.random() - 0.5) * 1.4;

    const worm = this.createWorm({
      id: `ai-${this.nextAiId++}`,
      name,
      isPlayer: false,
      aiPersonality: personality,
      skinId: skin.id,
      x: pos.x,
      y: pos.y,
      angle,
      initialMass,
    });
    worm.spawnProtection = Math.max(2.0, ability.spawnShieldSec);
    if (ability.startBuffs && ability.startBuffs.length > 0) {
      for (const buff of ability.startBuffs) {
        const baseDur = POWER_UP_CONFIGS[buff].duration || 8;
        worm.activePowerUps[buff] = Number(
          Math.max(6, baseDur * 0.7 * ability.powerUpDurationMult).toFixed(1)
        );
      }
    }
    worm.score = Math.floor((baseInitialMass - 20) * 3.5);
    this.worms.push(worm);
  }

  private spawnRandomOrb(forceSuper = false): void {
    const pos = randomInArena(85);
    const isSuper = forceSuper || Math.random() < 0.08;
    const color = isSuper ? '#FACC15' : ORB_COLORS[Math.floor(Math.random() * ORB_COLORS.length)];
    const driftAngle = Math.random() * Math.PI * 2;
    const driftSpeed = isSuper ? 42 + Math.random() * 35 : 0;

    this.orbs.push({
      id: this.nextOrbId++,
      x: pos.x,
      y: pos.y,
      vx: Math.cos(driftAngle) * driftSpeed,
      vy: Math.sin(driftAngle) * driftSpeed,
      radius: isSuper ? 11.5 : 6.2 + Math.random() * 2.4,
      value: isSuper ? 35 : 10,
      color,
      isSuper,
      isLoot: false,
      pulsePhase: Math.random() * Math.PI * 2,
    });
  }

  private spawnHazard(immediateActive = false): void {
    const player = this.getPlayerWorm();
    let pos = randomInArena(240);
    if (player && player.alive) {
      for (let tries = 0; tries < 14; tries++) {
        const candidate = randomInArena(240);
        const dx = candidate.x - player.segments[0].x;
        const dy = candidate.y - player.segments[0].y;
        if (dx * dx + dy * dy > 440 * 440) {
          pos = candidate;
          break;
        }
      }
    }

    const angle = Math.random() * Math.PI * 2;
    const speed = 28 + Math.min(70, this.playerLevel * 7);
    this.hazards.push({
      id: this.nextHazardId++,
      x: pos.x,
      y: pos.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 22 + Math.random() * 10,
      warmupTimer: immediateActive ? 0 : 1.8,
      pulsePhase: Math.random() * Math.PI * 2,
    });
  }

  public getPlayerWorm(): WormEntity | undefined {
    return this.worms.find((w) => w.isPlayer);
  }

  private emitParticles(x: number, y: number, color: string, count: number, speedMax: number, sizeMax: number): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        const a = Math.random() * Math.PI * 2;
        const spd = 30 + Math.random() * speedMax;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(a) * spd;
        p.vy = Math.sin(a) * spd;
        p.radius = 2 + Math.random() * sizeMax;
        p.color = color;
        p.alpha = 1;
        p.maxLife = 0.28 + Math.random() * 0.34;
        p.life = p.maxLife;
        spawned++;
      }
    }
  }

  private emitFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) {
        ft.active = true;
        ft.x = x;
        ft.y = y;
        ft.vy = -44;
        ft.text = text;
        ft.color = color;
        ft.maxLife = 0.95;
        ft.life = ft.maxLife;
        ft.scale = scale;
        return;
      }
    }
  }

  public update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    this.worldTime += dt;

    if (this.status === 'PAUSED' || this.status === 'GAME_OVER') {
      // Decay shake/particles gently even when paused/game over
      this.updateParticles(dt * 0.5);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt * 0.3);
      return;
    }

    if (this.status === 'PLAYING') {
      this.survivalTime += dt;
      if (this.mode === 'ranked_battle' && this.survivalTime > RANKED_ZONE_GRACE_SEC) {
        this.currentArenaRadius = Math.max(
          RANKED_ZONE_MIN_RADIUS,
          this.currentArenaRadius - RANKED_ZONE_SHRINK_RATE * dt
        );
      }
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    if (this.playerFlashTimer > 0) {
      this.playerFlashTimer = Math.max(0, this.playerFlashTimer - dt);
    }

    if (this.levelBannerTimer > 0) {
      this.levelBannerTimer -= dt;
      if (this.levelBannerTimer <= 0) {
        this.levelBannerNumber = null;
      }
    }

    if (this.missionBannerTimer > 0) {
      this.missionBannerTimer -= dt;
      if (this.missionBannerTimer <= 0) {
        this.activeMissionBanner = null;
      }
    }

    // Update Orbs
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.pulsePhase += dt * 4.2;
      if (orb.vx !== 0 || orb.vy !== 0) {
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;
        const distSq = orb.x * orb.x + orb.y * orb.y;
        const maxR = this.currentArenaRadius - 80;
        if (distSq > maxR * maxR) {
          const angle = Math.atan2(orb.y, orb.x);
          orb.x = Math.cos(angle) * maxR;
          orb.y = Math.sin(angle) * maxR;
          orb.vx *= -1;
          orb.vy *= -1;
        }
      }
      if (orb.ttl !== undefined) {
        orb.ttl -= dt;
        if (orb.ttl <= 0) {
          this.orbs.splice(i, 1);
        }
      }
    }

    // Maintain baseline orb density
    while (this.orbs.length < ORB_TARGET_COUNT) {
      this.spawnRandomOrb();
    }

    // Update Power-Ups in arena
    for (const item of this.powerUps) {
      item.pulsePhase += dt * 3.8;
    }
    if (this.powerUps.length < POWERUP_TARGET_COUNT) {
      this.powerUpSpawnTimer += dt;
      if (this.powerUpSpawnTimer >= 2.2) {
        this.powerUpSpawnTimer = 0;
        this.spawnPowerUp();
      }
    }

    // Update Single Player Hazards (slowed by Freeze power-up)
    if (this.status === 'PLAYING' && this.isSingleLike()) {
      const isRankedSingle = this.mode === 'ranked_single';
      const desiredHazards = Math.min(
        isRankedSingle ? 36 : 28,
        (isRankedSingle ? 8 : 5) + (this.playerLevel - 1) * (isRankedSingle ? 4 : 3)
      );
      while (this.hazards.length < desiredHazards) {
        this.spawnHazard(false);
      }
      const hazardSpeedFactor =
        (this.hasPowerUp('freeze') ? 0.35 : 1.0) * (isRankedSingle ? 1.18 : 1.0);
      for (const h of this.hazards) {
        h.pulsePhase += dt * 4;
        if (h.warmupTimer > 0) {
          h.warmupTimer = Math.max(0, h.warmupTimer - dt);
        } else {
          h.x += h.vx * dt * hazardSpeedFactor;
          h.y += h.vy * dt * hazardSpeedFactor;
          const d = Math.hypot(h.x, h.y);
          const bounceLimit = this.currentArenaRadius - 140;
          if (d > bounceLimit) {
            const nx = h.x / d;
            const ny = h.y / d;
            const dot = h.vx * nx + h.vy * ny;
            h.vx -= 2 * dot * nx;
            h.vy -= 2 * dot * ny;
            h.x = nx * (bounceLimit - 2);
            h.y = ny * (bounceLimit - 2);
          }
        }
      }
    }

    // Update all worms (skills, power-up timers, steering, movement, orbs & power-up pickups)
    for (const worm of this.worms) {
      if (!worm.alive) continue;

      if (worm.spawnProtection > 0) {
        worm.spawnProtection = Math.max(0, worm.spawnProtection - dt);
      }

      if (worm.passiveShieldCooldown > 0) {
        worm.passiveShieldCooldown = Math.max(0, worm.passiveShieldCooldown - dt);
      }

      for (const key of Object.keys(worm.activePowerUps) as PowerUpType[]) {
        const rem = worm.activePowerUps[key];
        if (rem !== undefined) {
          if (rem - dt <= 0) {
            delete worm.activePowerUps[key];
          } else {
            worm.activePowerUps[key] = rem - dt;
          }
        }
      }

      if (worm.isPlayer) {
        this.activePowerUps = { ...worm.activePowerUps };
        this.passiveShieldCooldown = worm.passiveShieldCooldown;
        this.updatePlayerInput(worm);
      } else {
        this.updateAiSteering(worm, dt);
      }

      this.moveWorm(worm, dt);
      this.collectOrbs(worm, dt);
      if (this.status === 'PLAYING' || (this.status === 'TITLE' && !worm.isPlayer)) {
        this.collectPowerUps(worm);
      }
      if (worm.isPlayer) {
        this.activePowerUps = { ...worm.activePowerUps };
        this.passiveShieldCooldown = worm.passiveShieldCooldown;
      }
    }

    // Collision detection
    this.resolveCollisions();

    // Remove dead worms
    for (let i = this.worms.length - 1; i >= 0; i--) {
      if (!this.worms[i].alive) {
        this.worms.splice(i, 1);
      }
    }

    // Respawn AI worms smoothly (Battle AI only; Battle Royale Ranked does not respawn)
    const targetAi =
      this.status === 'TITLE' ? TITLE_AI_COUNT : this.mode === 'battle' ? AI_TARGET_COUNT : 0;
    const currentAi = this.worms.filter((w) => !w.isPlayer).length;
    if (currentAi < targetAi) {
      this.aiRespawnTimer += dt;
      if (this.aiRespawnTimer >= 0.65) {
        this.aiRespawnTimer = 0;
        this.spawnAiWorm(false);
      }
    }

    // Battle Royale AI Victory check (player is the last worm standing)
    const activePlayer = this.getPlayerWorm();
    if (
      this.status === 'PLAYING' &&
      this.mode === 'ranked_battle' &&
      activePlayer &&
      activePlayer.alive &&
      currentAi === 0
    ) {
      this.completeBattleRoyaleVictory(activePlayer);
      return;
    }

    // Check player level up
    const player = this.getPlayerWorm();
    if (this.status === 'PLAYING' && player && player.alive) {
      const { level } = this.computeLevel(player.score);
      if (level > this.playerLevel) {
        this.playerLevel = level;
        this.levelBannerNumber = level;
        this.levelBannerTimer = 2.2;
        soundEngine.playLevelUp();
        this.emitFloatingText(
          player.segments[0].x,
          player.segments[0].y - 36,
          `LEVEL ${level}!`,
          '#FACC15',
          1.25
        );
        this.emitParticles(player.segments[0].x, player.segments[0].y, '#FACC15', 20, 180, 4);
      }

      // Evaluate single-session Daily Missions
      this.evaluateDailyMissions(player);

      // Camera tracks player smoothly
      const camLerp = 1 - Math.exp(-10 * dt);
      this.camera.x += (player.segments[0].x - this.camera.x) * camLerp;
      this.camera.y += (player.segments[0].y - this.camera.y) * camLerp;

      const desiredZoom = Math.max(0.72, Math.min(1.04, 1.04 - (player.radius - 13) * 0.016));
      this.cameraZoom += (desiredZoom - this.cameraZoom) * (1 - Math.exp(-4 * dt));
    } else if (this.status === 'TITLE') {
      // Smoothly pan camera toward top AI worm in attract mode
      const leader = this.worms.reduce<WormEntity | null>(
        (best, w) => (!best || w.score > best.score ? w : best),
        null
      );
      if (leader) {
        const camLerp = 1 - Math.exp(-2.5 * dt);
        this.camera.x += (leader.segments[0].x - this.camera.x) * camLerp;
        this.camera.y += (leader.segments[0].y - this.camera.y) * camLerp;
      }
    }

    this.updateParticles(dt);

    // Throttle React HUD updates (~12Hz)
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayerInput(player: WormEntity): void {
    const kv = this.input.keyVector;
    if (kv.x !== 0 || kv.y !== 0) {
      player.targetAngle = Math.atan2(kv.y, kv.x);
    } else if (this.input.hasPointerDirection && this.input.targetAngle !== null) {
      player.targetAngle = this.input.targetAngle;
    }

    const wasBoosting = player.isBoosting;
    if (this.input.boostHeld && player.boostCooldown <= 0 && player.boostEnergy > 4) {
      player.isBoosting = true;
      if (!wasBoosting) {
        soundEngine.playBoostStart();
      }
    } else {
      player.isBoosting = false;
    }
  }

  private updateAiSteering(worm: WormEntity, dt: number): void {
    const head = worm.segments[0];
    worm.aiTimer -= dt;
    worm.isBoosting = false;

    const personality = worm.aiPersonality ?? 'cautious';
    const distFromCenter = Math.hypot(head.x, head.y);

    // 1. Urgent arena wall avoidance (follows shrinking zone in Battle Royale)
    if (distFromCenter > this.currentArenaRadius - 260) {
      const toCenter = Math.atan2(-head.y, -head.x);
      worm.targetAngle = toCenter;
      if (
        distFromCenter > this.currentArenaRadius - 140 &&
        worm.boostEnergy > 25 &&
        worm.boostCooldown <= 0
      ) {
        worm.isBoosting = true;
      }
      return;
    }

    // 2. Raycast danger sensing against other worms
    const probeDist = personality === 'cautious' ? 235 : 175;
    let dangerLeft = 0;
    let dangerRight = 0;
    let dangerFront = false;

    for (const other of this.worms) {
      if (other.id === worm.id || !other.alive) continue;
      if (this.hasWormPowerUp(other, 'invisibility')) continue;

      const step = other.segments.length > 40 ? 2 : 1;
      for (let i = 0; i < other.segments.length; i += step) {
        const seg = other.segments[i];
        const dx = seg.x - head.x;
        const dy = seg.y - head.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < probeDist * probeDist) {
          const angleToSeg = Math.atan2(dy, dx);
          const rel = normalizeAngle(angleToSeg - worm.angle);
          if (Math.abs(rel) < 1.15) {
            const weight = 1 - Math.sqrt(dSq) / probeDist;
            if (Math.abs(rel) < 0.42) dangerFront = true;
            if (rel < 0) dangerLeft += weight;
            else dangerRight += weight;
          }
        }
      }
    }

    if (dangerFront || dangerLeft > 0.35 || dangerRight > 0.35) {
      const steerDir = dangerLeft > dangerRight ? 1 : -1;
      worm.targetAngle = normalizeAngle(worm.angle + steerDir * 1.45);
      if (dangerFront && worm.boostEnergy > 40 && personality !== 'cautious') {
        worm.isBoosting = true;
      }
      return;
    }

    // 3. Personality-driven objective selection (including arena skills/power-ups)
    if (worm.aiTimer <= 0) {
      worm.aiTimer = 0.18 + Math.random() * 0.25;

      // Seek nearby Power-Up skill if inside safe arena zone
      let bestPowerUp: PowerUpItem | null = null;
      let bestPuDistSq = 460 * 460;
      for (const pu of this.powerUps) {
        if (Math.hypot(pu.x, pu.y) > this.currentArenaRadius - 180) continue;
        const dx = pu.x - head.x;
        const dy = pu.y - head.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestPuDistSq) {
          bestPuDistSq = dSq;
          bestPowerUp = pu;
        }
      }

      if (bestPowerUp && (bestPuDistSq < 260 * 260 || personality !== 'hunter')) {
        worm.aiWanderAngle = Math.atan2(bestPowerUp.y - head.y, bestPowerUp.x - head.x);
        if (bestPuDistSq < 240 * 240 && worm.boostEnergy > 38 && worm.boostCooldown <= 0) {
          worm.isBoosting = true;
        }
        worm.targetAngle = worm.aiWanderAngle;
        return;
      }

      // Check for rival targets (Hunter / Interceptor)
      if (personality === 'hunter' || personality === 'interceptor') {
        const wormShielded = this.hasWormPowerUp(worm, 'shield');
        let bestPrey: WormEntity | null = null;
        let bestDistSq = (personality === 'hunter' ? 540 : 480) ** 2;

        for (const other of this.worms) {
          if (other.id === worm.id || !other.alive || other.spawnProtection > 0) continue;
          if (this.hasWormPowerUp(other, 'invisibility')) continue;
          const dSq = (other.segments[0].x - head.x) ** 2 + (other.segments[0].y - head.y) ** 2;
          if (dSq < bestDistSq) {
            if (personality === 'hunter' && !wormShielded && other.mass > worm.mass * 1.3) continue;
            bestDistSq = dSq;
            bestPrey = other;
          }
        }

        if (bestPrey) {
          // Aim slightly ahead of target head to cut off path
          const pHead = bestPrey.segments[0];
          const interceptX = pHead.x + Math.cos(bestPrey.angle) * 110;
          const interceptY = pHead.y + Math.sin(bestPrey.angle) * 110;
          worm.aiWanderAngle = Math.atan2(interceptY - head.y, interceptX - head.x);
          if (bestDistSq < 300 * 300 && worm.boostEnergy > 45 && worm.boostCooldown <= 0) {
            worm.isBoosting = true;
          }
          worm.targetAngle = worm.aiWanderAngle;
          return;
        }
      }

      // Otherwise seek highest-value nearby orb
      let bestOrb: Orb | null = null;
      let bestScore = -Infinity;
      const scanRadiusSq = personality === 'scavenger' ? 680 * 680 : 440 * 440;

      for (let i = 0; i < this.orbs.length; i += 2) {
        const orb = this.orbs[i];
        const dx = orb.x - head.x;
        const dy = orb.y - head.y;
        const dSq = dx * dx + dy * dy;
        if (dSq > scanRadiusSq) continue;
        const valueWeight = orb.isLoot ? 4.5 : orb.isSuper ? 3.0 : 1.0;
        const score = (valueWeight * 1000) / (Math.sqrt(dSq) + 35);
        if (score > bestScore) {
          bestScore = score;
          bestOrb = orb;
        }
      }

      if (bestOrb) {
        worm.aiWanderAngle = Math.atan2(bestOrb.y - head.y, bestOrb.x - head.x);
        if ((bestOrb.isLoot || bestOrb.isSuper) && personality === 'scavenger' && worm.boostEnergy > 35) {
          worm.isBoosting = true;
        }
      } else {
        worm.aiWanderAngle = normalizeAngle(worm.angle + (Math.random() - 0.5) * 1.3);
      }
    }

    worm.targetAngle = worm.aiWanderAngle;
  }

  private moveWorm(worm: WormEntity, dt: number): void {
    const ability = worm.isPlayer ? this.playerAbility : getWormAbility(worm.skinId);

    // Boost stamina update
    if (worm.boostCooldown > 0) {
      worm.boostCooldown = Math.max(0, worm.boostCooldown - dt);
    }

    if (this.hasWormPowerUp(worm, 'super_speed')) {
      worm.boostEnergy = Math.max(worm.boostEnergy, 85);
      worm.boostCooldown = 0;
    }

    if (worm.isBoosting) {
      const drainRate = 29 * ability.boostDrainMult;
      worm.boostEnergy = Math.max(0, worm.boostEnergy - drainRate * dt);
      if (worm.boostEnergy <= 0) {
        worm.isBoosting = false;
        worm.boostCooldown = ability.powerRank >= 80 ? 0.55 : 1.0;
      }
    } else if (worm.boostCooldown <= 0) {
      const regenRate = 18 * ability.boostRegenMult;
      worm.boostEnergy = Math.min(100, worm.boostEnergy + regenRate * dt);
    }

    // Level speed scaling + Power-Up modifiers + WormAbility speed
    const lvl = worm.isPlayer ? this.playerLevel : 1 + Math.floor(Math.sqrt(worm.score / 110));
    const baseSpeed = (205 + Math.min(12, lvl - 1) * 10.5) * ability.speedMult;
    let speed = worm.isBoosting ? baseSpeed * 1.72 : baseSpeed;

    if (this.hasWormPowerUp(worm, 'super_speed')) {
      speed = Math.max(speed, baseSpeed * 1.85);
    } else if (this.hasWormPowerUp(worm, 'speed_boost')) {
      speed *= 1.38;
    }
    if (this.hasWormPowerUp(worm, 'fire_trail')) {
      speed *= 1.1;
    }

    const frozen = this.isWormFrozen(worm);
    if (frozen) {
      speed *= 0.42;
    }

    worm.speed = speed;

    // Smooth angular turn rate
    const baseTurnRate = Math.max(3.6, 5.5 - (worm.radius - 13) * 0.08);
    const turnRate = baseTurnRate * ability.turnMult;
    worm.angle = lerpAngle(worm.angle, worm.targetAngle, turnRate * dt);

    // Move head
    const head = worm.segments[0];
    head.x += Math.cos(worm.angle) * worm.speed * dt;
    head.y += Math.sin(worm.angle) * worm.speed * dt;

    // Boost trail particles
    if (worm.isBoosting && Math.random() < (worm.isPlayer ? 0.55 : 0.35)) {
      const tail = worm.segments[worm.segments.length - 1];
      const skin = getSkinById(worm.skinId);
      this.emitParticles(tail.x, tail.y, skin.accent, 1, 55, 2.5);
    }

    // Fire Trail particles along tail & body
    if (this.hasWormPowerUp(worm, 'fire_trail') && (worm.isPlayer || Math.random() < 0.45)) {
      const fireColors = ['#F97316', '#EF4444', '#FACC15'];
      const tail = worm.segments[worm.segments.length - 1];
      const mid = worm.segments[Math.floor(worm.segments.length * 0.65)] ?? tail;
      this.emitParticles(
        tail.x + (Math.random() - 0.5) * 12,
        tail.y + (Math.random() - 0.5) * 12,
        fireColors[Math.floor(Math.random() * fireColors.length)],
        worm.isPlayer ? 2 : 1,
        75,
        4.2
      );
      if (worm.isPlayer && Math.random() < 0.5) {
        this.emitParticles(mid.x, mid.y, '#F97316', 1, 55, 3.2);
      }
    }

    // Freeze frost particles on slowed worms
    if (frozen && Math.random() < 0.25) {
      this.emitParticles(head.x, head.y, '#93C5FD', 1, 30, 2.2);
    }

    // Follow-the-leader distance constraint for smooth spine
    const spacing = worm.radius * 0.62;
    for (let i = 1; i < worm.segments.length; i++) {
      const prev = worm.segments[i - 1];
      const curr = worm.segments[i];
      const dx = prev.x - curr.x;
      const dy = prev.y - curr.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.0001) {
        curr.x = prev.x - (dx / dist) * spacing;
        curr.y = prev.y - (dy / dist) * spacing;
      }
    }

    // Update radius & segment count from mass
    worm.radius = this.computeRadius(worm.mass);
    const desiredSegments = Math.min(220, 14 + Math.floor(worm.mass / 5));
    while (worm.segments.length < desiredSegments) {
      const tail = worm.segments[worm.segments.length - 1];
      worm.segments.push({ x: tail.x, y: tail.y });
    }
  }

  private collectOrbs(worm: WormEntity, dt: number): void {
    const head = worm.segments[0];
    const eatRadius = worm.radius + 14;
    const ability = worm.isPlayer ? this.playerAbility : getWormAbility(worm.skinId);
    const hasMagnet = this.hasWormPowerUp(worm, 'magnet');
    const baseRange = hasMagnet ? 380 : eatRadius + 24;
    const magnetRange = hasMagnet
      ? baseRange + ability.magnetRadius * 0.65
      : baseRange + ability.magnetRadius;
    const coinMultiplier = this.hasWormPowerUp(worm, 'double_coin') ? 2 : 1;

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      const dx = orb.x - head.x;
      const dy = orb.y - head.y;
      const magnetDist = magnetRange + orb.radius;
      const dSq = dx * dx + dy * dy;

      if (dSq < magnetDist * magnetDist) {
        const d = Math.sqrt(dSq);
        if (d < eatRadius + orb.radius) {
          // Consume orb
          const gainedScore = Math.round(orb.value * coinMultiplier * ability.scoreMult);
          const abilityCoinMult = this.isRanked()
            ? 1 + (ability.coinMult - 1) * 0.35
            : ability.coinMult;
          const rankedDoubleMult = this.isRanked() && coinMultiplier > 1 ? 1.25 : coinMultiplier;
          const rawCoins =
            (orb.isLoot ? (this.isRanked() ? 2 : 3) : orb.isSuper ? (this.isRanked() ? 2 : 4) : 1) *
            rankedDoubleMult *
            abilityCoinMult;
          const gainedCoins = worm.isPlayer
            ? this.applyCoinRate(rawCoins)
            : Math.round(rawCoins);
          worm.score += gainedScore;
          worm.coins += gainedCoins;
          worm.mass += orb.isLoot ? 4.2 : orb.isSuper ? 3.5 : 1.1;
          worm.boostEnergy = Math.min(100, worm.boostEnergy + (orb.isSuper ? 14 : 4));

          if (worm.isPlayer || this.isNearCamera(orb.x, orb.y)) {
            this.emitParticles(orb.x, orb.y, orb.color, orb.isSuper || orb.isLoot ? 8 : 4, 110, 3);
          }
          if (worm.isPlayer) {
            soundEngine.playEat(orb.isSuper || orb.isLoot);
            if (orb.isSuper || orb.isLoot) {
              this.emitFloatingText(orb.x, orb.y - 16, `+${gainedScore}`, orb.color, 1.0);
            }
          }
          this.orbs.splice(i, 1);
        } else {
          // Magnetic pull (wide & fast with Magnet power-up or high-tier worm magnet)
          const pullSpeed = hasMagnet
            ? 560 + ability.magnetRadius * 0.6
            : ability.magnetRadius > 0
              ? Math.max(280, 210 + ability.magnetRadius * 1.15)
              : 280 / Math.max(20, d / 16);
          const step = Math.min(d, pullSpeed * dt);
          orb.x -= (dx / d) * step;
          orb.y -= (dy / d) * step;
        }
      }
    }
  }

  private collectPowerUps(worm: WormEntity): void {
    const head = worm.segments[0];
    const pickupRadius = worm.radius + 10;

    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const item = this.powerUps[i];
      const dx = item.x - head.x;
      const dy = item.y - head.y;
      const rSum = pickupRadius + item.radius;
      if (dx * dx + dy * dy <= rSum * rSum) {
        if (worm.isPlayer && this.status === 'PLAYING') {
          this.sessionPowerUpsCollected += 1;
        }
        this.applyPowerUp(worm, item);
        this.powerUps.splice(i, 1);
      }
    }
  }

  private applyPowerUp(worm: WormEntity, item: PowerUpItem): void {
    const cfg = POWER_UP_CONFIGS[item.type];
    const ability = worm.isPlayer ? this.playerAbility : getWormAbility(worm.skinId);
    const mult = this.hasWormPowerUp(worm, 'double_coin') ? 2 : 1;
    if (worm.isPlayer) {
      soundEngine.playPowerUp(item.type);
    }

    if (cfg.duration > 0) {
      worm.activePowerUps[item.type] = Number(
        (cfg.duration * ability.powerUpDurationMult).toFixed(1)
      );
      if (worm.isPlayer) {
        this.activePowerUps = { ...worm.activePowerUps };
      }
    }

    const coinMultScaled = this.isRanked()
      ? 1 + (ability.coinMult - 1) * 0.35
      : ability.coinMult;
    const doubleCoinScaled = this.isRanked() && mult > 1 ? 1.25 : mult;
    const showFx = worm.isPlayer || this.isNearCamera(item.x, item.y);

    switch (item.type) {
      case 'rainbow_food': {
        const pts = Math.round(150 * mult * ability.scoreMult);
        const rawCns = 15 * doubleCoinScaled * coinMultScaled;
        const cns = worm.isPlayer ? this.applyCoinRate(rawCns) : Math.round(rawCns);
        worm.score += pts;
        worm.coins += cns;
        worm.mass += 8;
        if (showFx) {
          const rainbow = ['#F43F5E', '#F59E0B', '#FACC15', '#10B981', '#38BDF8', '#A855F7'];
          for (const c of rainbow) {
            this.emitParticles(item.x, item.y, c, worm.isPlayer ? 5 : 2, 190, 4);
          }
          this.emitFloatingText(
            item.x,
            item.y - 22,
            worm.isPlayer ? `RAINBOW +${pts}` : `${worm.name}: RAINBOW`,
            '#E879F9',
            worm.isPlayer ? 1.2 : 0.95
          );
        }
        break;
      }
      case 'mega_growth': {
        const pts = Math.round(60 * mult * ability.scoreMult);
        const rawCns = 6 * doubleCoinScaled * coinMultScaled;
        const cns = worm.isPlayer ? this.applyCoinRate(rawCns) : Math.round(rawCns);
        worm.mass += 24;
        worm.score += pts;
        worm.coins += cns;
        if (showFx) {
          this.emitParticles(item.x, item.y, cfg.color, worm.isPlayer ? 22 : 12, 180, 4);
          this.emitFloatingText(
            item.x,
            item.y - 22,
            worm.isPlayer ? 'MEGA GROWTH!' : `${worm.name}: MEGA`,
            cfg.color,
            worm.isPlayer ? 1.2 : 0.95
          );
        }
        break;
      }
      case 'recovery': {
        const pts = Math.round(50 * mult * ability.scoreMult);
        const rawCns = 5 * doubleCoinScaled * coinMultScaled;
        const cns = worm.isPlayer ? this.applyCoinRate(rawCns) : Math.round(rawCns);
        worm.boostEnergy = 100;
        worm.boostCooldown = 0;
        worm.spawnProtection = Math.max(
          worm.spawnProtection,
          cfg.duration * ability.powerUpDurationMult
        );
        worm.score += pts;
        worm.coins += cns;
        if (showFx) {
          this.emitParticles(item.x, item.y, cfg.color, worm.isPlayer ? 20 : 10, 160, 3.8);
          this.emitFloatingText(
            item.x,
            item.y - 22,
            worm.isPlayer ? 'RECOVERY +100%' : `${worm.name}: RECOVERY`,
            cfg.color,
            worm.isPlayer ? 1.15 : 0.95
          );
        }
        break;
      }
      default: {
        if (showFx) {
          this.emitParticles(item.x, item.y, cfg.color, worm.isPlayer ? 18 : 10, 160, 3.5);
          this.emitFloatingText(
            item.x,
            item.y - 22,
            worm.isPlayer ? `${cfg.label.toUpperCase()}!` : `${worm.name}: ${cfg.label.toUpperCase()}`,
            cfg.color,
            worm.isPlayer ? 1.15 : 0.95
          );
        }
        break;
      }
    }

    if (worm.isPlayer) {
      this.emitHud();
    }
  }

  private tryTriggerPassiveShield(worm: WormEntity): boolean {
    const ability = worm.isPlayer ? this.playerAbility : getWormAbility(worm.skinId);
    if (ability.autoShieldCooldownSec <= 0 || worm.passiveShieldCooldown > 0) {
      return false;
    }
    worm.passiveShieldCooldown = ability.autoShieldCooldownSec;
    worm.activePowerUps.shield = Math.max(worm.activePowerUps.shield ?? 0, 2.5);
    worm.spawnProtection = Math.max(worm.spawnProtection, 1.5);

    const head = worm.segments[0];
    if (head && (worm.isPlayer || this.isNearCamera(head.x, head.y))) {
      this.emitParticles(head.x, head.y, '#FACC15', worm.isPlayer ? 22 : 12, 200, 4.2);
      this.emitFloatingText(
        head.x,
        head.y - 28,
        worm.isPlayer ? 'PERISAI PASIF AKTIF!' : `${worm.name}: PERISAI PASIF!`,
        '#FACC15',
        worm.isPlayer ? 1.25 : 0.95
      );
    }

    if (worm.isPlayer) {
      this.passiveShieldCooldown = worm.passiveShieldCooldown;
      this.activePowerUps = { ...worm.activePowerUps };
      soundEngine.playPowerUp('shield');
      this.shakeTime = 0.16;
      this.shakeIntensity = 5;
    }
    return true;
  }

  private resolveCollisions(): void {
    // 1. Arena Wall Collisions & Hazard Collisions
    for (const worm of this.worms) {
      if (!worm.alive) continue;
      const head = worm.segments[0];
      const dist = Math.hypot(head.x, head.y);

      if (dist >= this.currentArenaRadius - worm.radius * 0.85) {
        if (this.hasWormPowerUp(worm, 'shield') || this.tryTriggerPassiveShield(worm)) {
          // Shield safely deflects worm inward from the boundary wall
          const nx = head.x / dist;
          const ny = head.y / dist;
          const safeR = this.currentArenaRadius - worm.radius - 8;
          head.x = nx * safeR;
          head.y = ny * safeR;
          worm.angle = Math.atan2(-ny, -nx);
          worm.targetAngle = worm.angle;
          this.emitParticles(head.x, head.y, '#22D3EE', 6, 120, 3);
          continue;
        }
        this.killWorm(
          worm,
          null,
          this.mode === 'ranked_battle'
            ? 'Keluar dari zona aman Battle Royale'
            : 'Menabrak dinding batas arena'
        );
        continue;
      }

      if (this.isSingleLike() && worm.isPlayer && worm.spawnProtection <= 0) {
        for (let hi = this.hazards.length - 1; hi >= 0; hi--) {
          const h = this.hazards[hi];
          if (h.warmupTimer > 0) continue;
          const dx = head.x - h.x;
          const dy = head.y - h.y;
          const hitR = worm.radius * 0.78 + h.radius * 0.82;
          if (dx * dx + dy * dy <= hitR * hitR) {
            if (this.hasWormPowerUp(worm, 'shield') || this.tryTriggerPassiveShield(worm)) {
              // Shield shatters the hazard cleanly
              this.emitParticles(h.x, h.y, '#22D3EE', 16, 180, 4);
              this.emitFloatingText(h.x, h.y - 16, 'SHIELD BLOCK!', '#22D3EE', 1.0);
              this.hazards.splice(hi, 1);
            } else {
              this.killWorm(worm, null, 'Terkena ranjau plasma arena');
              break;
            }
          }
        }
      }
    }

    // 2. Worm vs Worm Collisions
    for (let i = 0; i < this.worms.length; i++) {
      const a = this.worms[i];
      if (!a.alive || a.spawnProtection > 0) continue;
      const headA = a.segments[0];

      for (let j = 0; j < this.worms.length; j++) {
        if (i === j) continue;
        const b = this.worms[j];
        if (!b.alive || b.spawnProtection > 0) continue;

        let aProtected = this.hasWormPowerUp(a, 'shield');
        let bProtected = this.hasWormPowerUp(b, 'shield');

        // Check head-to-head first
        const headB = b.segments[0];
        const hDx = headA.x - headB.x;
        const hDy = headA.y - headB.y;
        const headHitR = a.radius * 0.78 + b.radius * 0.78;
        if (hDx * hDx + hDy * hDy <= headHitR * headHitR) {
          if (!aProtected && b.mass >= a.mass * 0.9) {
            if (this.tryTriggerPassiveShield(a)) aProtected = true;
          } else if (!bProtected && a.mass >= b.mass * 0.9) {
            if (this.tryTriggerPassiveShield(b)) bProtected = true;
          }

          if (aProtected && !bProtected) {
            this.killWorm(b, a, `Dihancurkan perisai ${a.name}`);
            continue;
          } else if (bProtected && !aProtected) {
            this.killWorm(a, b, `Dihancurkan perisai ${b.name}`);
            break;
          } else if (a.mass < b.mass * 0.9 || (!a.isBoosting && b.isBoosting)) {
            if (this.tryTriggerPassiveShield(a)) {
              this.killWorm(b, a, `Dihancurkan perisai ${a.name}`);
              continue;
            }
            this.killWorm(a, b, `Bertabrakan langsung dengan ${b.name}`);
            break;
          } else if (b.mass < a.mass * 0.9 || (a.isBoosting && !b.isBoosting)) {
            if (this.tryTriggerPassiveShield(b)) {
              this.killWorm(a, b, `Dihancurkan perisai ${b.name}`);
              break;
            }
            this.killWorm(b, a, `Bertabrakan langsung dengan ${a.name}`);
            continue;
          } else {
            this.killWorm(a, b, `Tabrakan adu kepala dengan ${b.name}`);
            this.killWorm(b, a, `Tabrakan adu kepala dengan ${a.name}`);
            break;
          }
        }

        // Check head A against body segments of B
        if (aProtected) continue;

        let hitBody = false;
        const bHasFire = this.hasWormPowerUp(b, 'fire_trail');
        const fireAuraBonus = bHasFire ? 14 : 0;
        const bodyHitR = a.radius * 0.74 + b.radius * 0.76 + fireAuraBonus;
        const bodyHitRSq = bodyHitR * bodyHitR;

        for (let s = 1; s < b.segments.length; s++) {
          const seg = b.segments[s];
          const dx = headA.x - seg.x;
          const dy = headA.y - seg.y;
          if (dx * dx + dy * dy <= bodyHitRSq) {
            if (this.tryTriggerPassiveShield(a)) {
              hitBody = true;
              break;
            }
            this.killWorm(
              a,
              b,
              bHasFire ? `Terbakar jejak api ${b.name}` : `Menabrak tubuh ${b.name}`
            );
            hitBody = true;
            break;
          }
        }

        if (hitBody && !a.alive) break;
      }
    }
  }

  private killWorm(victim: WormEntity, killer: WormEntity | null, reason: string): void {
    if (!victim.alive) return;
    victim.alive = false;

    const skin = getSkinById(victim.skinId);
    const head = victim.segments[0];

    // Drop glowing loot orbs along victim's body
    const dropStep = Math.max(1, Math.floor(victim.segments.length / 26));
    for (let i = 0; i < victim.segments.length; i += dropStep) {
      const seg = victim.segments[i];
      this.orbs.push({
        id: this.nextOrbId++,
        x: seg.x + (Math.random() - 0.5) * 18,
        y: seg.y + (Math.random() - 0.5) * 18,
        vx: 0,
        vy: 0,
        radius: 10.5,
        value: 25,
        color: i % 2 === 0 ? skin.primary : skin.accent,
        isSuper: true,
        isLoot: true,
        pulsePhase: Math.random() * Math.PI * 2,
        ttl: 22,
      });
    }

    // Burst explosion particles
    this.emitParticles(head.x, head.y, skin.primary, 26, 220, 4.5);
    this.emitParticles(head.x, head.y, skin.accent, 14, 160, 3.5);

    if (killer && killer.alive) {
      const killerAbility = killer.isPlayer ? this.playerAbility : getWormAbility(killer.skinId);
      const killMult = this.hasWormPowerUp(killer, 'double_coin') ? 2 : 1;
      const killPts = Math.round(100 * killMult * killerAbility.scoreMult);
      const isRankedKill = killer.isPlayer && this.mode === 'ranked_battle';
      const killRatePct = loadAdminConfig().rankedKillCoinRatePct;
      const killCoins = isRankedKill
        ? this.accumulateScaledCoins(
            Math.min(100, 20 + victim.score * 0.04) *
              (killRatePct / 100) *
              (killMult > 1 ? 1.25 : 1)
          )
        : killer.isPlayer
          ? this.applyCoinRate(20 * killMult * killerAbility.coinMult)
          : Math.round(20 * killMult * killerAbility.coinMult);
      killer.kills += 1;
      killer.score += killPts;
      killer.coins += killCoins;
      if (killer.isPlayer) {
        soundEngine.playKill();
        this.hitstopTimer = 0.045;
        this.shakeTime = 0.22;
        this.shakeIntensity = 7;
        this.emitFloatingText(
          head.x,
          head.y - 24,
          isRankedKill && killCoins > 0
            ? `ELIMINASI +${killPts} · +${killCoins} Koin (${killRatePct}%)`
            : `ELIMINASI +${killPts}`,
          '#10B981',
          1.2
        );
      }
    }

    if (victim.isPlayer && this.status === 'PLAYING') {
      const { level } = this.computeLevel(victim.score);
      this.playerLevel = Math.max(this.playerLevel, level);
      this.evaluateDailyMissions(victim);

      const unbanked = Math.max(0, victim.coins - this.bankedMatchCoins);
      if (unbanked > 0) {
        this.walletCoins = addWalletCoins(unbanked);
        this.bankedMatchCoins = victim.coins;
      }

      this.status = 'GAME_OVER';
      this.isVictory = false;
      this.deathReason = reason;
      this.hitstopTimer = 0.065;
      this.shakeTime = 0.38;
      this.shakeIntensity = 12;
      this.playerFlashTimer = 0.35;
      soundEngine.playGameOver();
      soundEngine.stopMusic();

      const result = recordGameResult({
        playerName: victim.name,
        mode: this.mode,
        score: victim.score,
        length: victim.segments.length,
        level,
        kills: victim.kills,
        skinId: victim.skinId,
      });

      this.currentHighScore = getModeBestScore(result.highScores, this.mode);
      this.isNewRecord = result.isNewRecord;
      saveDailyMissions(this.dailyMissionsData);

      const snapshot = this.buildHudSnapshot();
      this.onHudUpdate?.(snapshot);
      this.onGameOver?.(snapshot);
    }
  }

  private completeBattleRoyaleVictory(player: WormEntity): void {
    player.score += 250;
    const { level } = this.computeLevel(player.score);
    this.playerLevel = Math.max(this.playerLevel, level);
    this.evaluateDailyMissions(player);

    const unbanked = Math.max(0, player.coins - this.bankedMatchCoins);
    if (unbanked > 0) {
      this.walletCoins = addWalletCoins(unbanked);
      this.bankedMatchCoins = player.coins;
    }

    this.status = 'GAME_OVER';
    this.isVictory = true;
    this.deathReason = 'Juara #1 Battle Royale AI!';
    const head = player.segments[0];
    if (head) {
      this.emitParticles(head.x, head.y, '#FACC15', 32, 240, 4.8);
    }
    soundEngine.playMissionComplete();
    soundEngine.stopMusic();

    const result = recordGameResult({
      playerName: player.name,
      mode: this.mode,
      score: player.score,
      length: player.segments.length,
      level,
      kills: player.kills,
      skinId: player.skinId,
    });

    this.currentHighScore = getModeBestScore(result.highScores, this.mode);
    this.isNewRecord = result.isNewRecord;
    saveDailyMissions(this.dailyMissionsData);

    const snapshot = this.buildHudSnapshot();
    this.onHudUpdate?.(snapshot);
    this.onGameOver?.(snapshot);
  }

  private evaluateDailyMissions(player: WormEntity): void {
    let anyCompletedNow = false;
    let shouldPersist = false;

    for (const mission of this.dailyMissionsData.missions) {
      if (mission.completed) continue;

      let value = 0;
      switch (mission.metric) {
        case 'kills':
          value = player.kills;
          break;
        case 'level':
          value = this.playerLevel;
          break;
        case 'score':
          value = player.score;
          break;
        case 'length':
          value = player.segments.length;
          break;
        case 'powerups':
          value = this.sessionPowerUpsCollected;
          break;
        case 'coins':
          value = player.coins;
          break;
        case 'survival':
          value = Math.floor(this.survivalTime);
          break;
      }

      const clamped = Math.min(mission.target, Math.floor(value));
      mission.progress = clamped;
      if (clamped > mission.bestSessionProgress) {
        mission.bestSessionProgress = clamped;
        if (mission.metric === 'kills' || mission.metric === 'level' || mission.metric === 'powerups') {
          shouldPersist = true;
        }
      }

      if (clamped >= mission.target) {
        mission.completed = true;
        mission.completedThisRun = true;
        mission.progress = mission.target;
        mission.bestSessionProgress = mission.target;
        anyCompletedNow = true;
        shouldPersist = true;

        if (mission.reward.bonusCoins > 0) {
          this.walletCoins = addWalletCoins(mission.reward.bonusCoins);
        }
        if (mission.reward.skinId) {
          unlockSkin(mission.reward.skinId);
        }

        this.activeMissionBanner = {
          id: mission.id,
          title: mission.title,
          rewardText: formatMissionRewardText(mission),
          skinName: mission.reward.skinId ? getSkinById(mission.reward.skinId).name : undefined,
        };
        this.missionBannerTimer = 3.8;
      }
    }

    if (anyCompletedNow) {
      soundEngine.playMissionComplete();
      const head = player.segments[0];
      if (head) {
        this.emitFloatingText(head.x, head.y - 44, 'MISI HARIAN SELESAI!', '#10B981', 1.25);
        this.emitParticles(head.x, head.y, '#FACC15', 22, 200, 4.2);
        this.emitParticles(head.x, head.y, '#10B981', 16, 160, 3.6);
      }
      saveDailyMissions(this.dailyMissionsData);
      this.onMissionCompleted?.();
      this.emitHud();
    } else if (shouldPersist) {
      saveDailyMissions(this.dailyMissionsData);
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.alpha = p.life / p.maxLife;
    }

    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  public getLeaderboard(): LeaderboardEntry[] {
    const sorted = [...this.worms]
      .filter((w) => w.alive)
      .sort((a, b) => b.score - a.score);

    return sorted.map((w, index) => ({
      id: w.id,
      name: w.name,
      score: w.score,
      length: w.segments.length,
      isPlayer: w.isPlayer,
      skinColor: getSkinById(w.skinId).primary,
      rank: index + 1,
    }));
  }

  public buildHudSnapshot(): HudSnapshot {
    const player = this.getPlayerWorm();
    const score = player ? player.score : 0;
    const { level, progress } = this.computeLevel(score);
    const fullLeaderboard = this.getLeaderboard();
    const playerRank = fullLeaderboard.find((e) => e.isPlayer)?.rank ?? 1;

    const activePowerUps: ActivePowerUpStatus[] = [];
    for (const type of Object.keys(this.activePowerUps) as PowerUpType[]) {
      const rem = this.activePowerUps[type] ?? 0;
      if (rem > 0) {
        const cfg = POWER_UP_CONFIGS[type];
        activePowerUps.push({
          type,
          label: cfg.label,
          color: cfg.color,
          remaining: rem,
          duration: cfg.duration || 3,
        });
      }
    }
    activePowerUps.sort((a, b) => a.remaining - b.remaining);

    return {
      status: this.status,
      mode: this.mode,
      score,
      coins: player ? player.coins : 0,
      walletCoins: this.walletCoins,
      highScore: Math.max(this.currentHighScore, score),
      length: player ? player.segments.length : 0,
      level,
      levelProgress: progress,
      kills: player ? player.kills : 0,
      boostEnergy: player ? player.boostEnergy : 0,
      isBoosting: player ? player.isBoosting : false,
      rank: playerRank,
      totalWorms: fullLeaderboard.length,
      leaderboard: fullLeaderboard.slice(0, 5),
      activePowerUps,
      missions: this.dailyMissionsData.missions.map((m) => ({ ...m })),
      missionBanner: this.activeMissionBanner,
      isNewRecord: this.isNewRecord,
      isVictory: this.isVictory,
      zoneRadius: Math.round(this.currentArenaRadius),
      wormAbilityTitle: this.playerAbility.title,
      passiveShieldCooldown: this.passiveShieldCooldown,
      passiveShieldMax: this.playerAbility.autoShieldCooldownSec,
      deathReason: this.deathReason,
      survivalTime: this.survivalTime,
      levelBanner: this.levelBannerNumber,
    };
  }

  private emitHud(): void {
    this.onHudUpdate?.(this.buildHudSnapshot());
  }
}
