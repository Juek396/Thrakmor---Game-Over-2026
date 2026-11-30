import { Quaternion, Vector3 } from '@dcl/sdk/math'

export enum GameState {
  INTRO = 'INTRO',
  WEAPON_SELECT = 'WEAPON_SELECT',
  BOSS_INTRO = 'BOSS_INTRO',
  PLAYING = 'PLAYING',
  BOSS_ATTACKING = 'BOSS_ATTACKING',
  BOSS_SPECIAL_ATTACK = 'BOSS_SPECIAL_ATTACK',
  BOSS_HIT = 'BOSS_HIT',
  BOSS_DYING = 'BOSS_DYING',
  VICTORY = 'VICTORY',
  DEFEAT = 'DEFEAT'
}

export type SelectableWeapon = 'AXE' | 'SWORD' | 'KNIFE'
export type WeaponType = SelectableWeapon | 'HAMMER'

export type BossAnimationClip = 'Walk' | 'Attack' | 'Special_Attack' | 'Hit' | 'Die' | 'Talk'
export type CombatAnnouncement = 'brutal' | 'Smash' | 'Devastate' | null

export const HUD_ASSETS = {
  startUi: 'assets/UI/HUD/Start_UI.png',
  clickToBegin: 'assets/UI/HUD/Click_To_Begin.png',
  chooseWeapon: 'assets/UI/HUD/Choose_Weapon.png',
  axeCard: 'assets/UI/HUD/Axe.png',
  swordCard: 'assets/UI/HUD/Sword.png',
  knifeCard: 'assets/UI/HUD/Knife.png',
  brutal: 'assets/UI/HUD/brutal.png',
  smash: 'assets/UI/HUD/Smash.png',
  devastate: 'assets/UI/HUD/Devastate.png',
  victory: 'assets/UI/HUD/Victory.png',
  lose: 'assets/UI/HUD/Loose.png',
  play: 'assets/UI/HUD/Play.png',
  retry: 'assets/UI/HUD/Retry.png'
} as const

export const AUDIO_ASSETS = {
  bg: 'audios/BG.mp3',
  bossSpeech: 'audios/Boss_Speech.mp3',
  playerAttack: 'audios/Player_Attack.mp3',
  bossAttack: 'audios/Boss_Attack.mp3',
  brutal: 'audios/Brutal.mp3',
  devastate: 'audios/Devastate.mp3',
  smash: 'audios/Smash.mp3',
  thunder: 'audios/Thunder.mp3',
  dieSpeech: 'audios/Die_Speech.mp3',
  victoryAnthem: 'audios/Victory_Anthem.mp3',
  victory: 'audios/Victory.mp3',
  youLose: 'audios/You_Loose.mp3'
} as const

export const AUDIO_CONFIG = {
  bgVolume: 0.45,
  bossSpeechDurationSec: 21.32,
  dieSpeechDurationSec: 15.73,
  speechMaxWaitAllowanceSec: 8.0
} as const

export interface BossDifficultyPhase {
  minHealth: number
  followSpeed: number
  attackAnimSpeed: number
  attackCooldown: number
  specialAttackInterval: number
  specialAttackAnimSpeed: number
}

export const BOSS_DIFFICULTY_PHASES: readonly BossDifficultyPhase[] = [
  // Phase 1: 100% (81 - 100)
  {
    minHealth: 81,
    followSpeed: 1.75,
    attackAnimSpeed: 1.0,
    attackCooldown: 2.0,
    specialAttackInterval: 30.0,
    specialAttackAnimSpeed: 1.0
  },
  // Phase 2: 80% (61 - 80)
  {
    minHealth: 61,
    followSpeed: 2.0,
    attackAnimSpeed: 1.15,
    attackCooldown: 1.7,
    specialAttackInterval: 24.0,
    specialAttackAnimSpeed: 1.1
  },
  // Phase 3: 60% (41 - 60)
  {
    minHealth: 41,
    followSpeed: 2.25,
    attackAnimSpeed: 1.3,
    attackCooldown: 1.4,
    specialAttackInterval: 18.0,
    specialAttackAnimSpeed: 1.2
  },
  // Phase 4: 40% (21 - 40)
  {
    minHealth: 21,
    followSpeed: 2.55,
    attackAnimSpeed: 1.45,
    attackCooldown: 1.1,
    specialAttackInterval: 13.0,
    specialAttackAnimSpeed: 1.35
  },
  // Phase 5: 20% Final Enraged Phase (0 - 20)
  {
    minHealth: 0,
    followSpeed: 2.9,
    attackAnimSpeed: 1.7,
    attackCooldown: 0.75,
    specialAttackInterval: 8.0,
    specialAttackAnimSpeed: 1.5
  }
]

export function getBossDifficultyPhase(bossHealth: number): BossDifficultyPhase {
  for (const phase of BOSS_DIFFICULTY_PHASES) {
    if (bossHealth >= phase.minHealth) {
      return phase
    }
  }
  return BOSS_DIFFICULTY_PHASES[BOSS_DIFFICULTY_PHASES.length - 1]
}

export const ARENA_CONFIG = {
  // Battle_Field.glb (34.07m x 33.76m local) scaled 1.45x (49.4m x 49.0m) and centered
  // strictly inside the 4x4 parcel grid (0..64 x 0..64, center 32,32) with >7.3m edge margin
  elevationOffset: 10.0,
  fieldPosition: Vector3.create(31.05, 10.1, 33.89),
  fieldScale: Vector3.create(1.45, 1.45, 1.45),
  arenaCenter: Vector3.create(28.1, 13.58, 31.8),
  // Playable floor height derived from Battle_Field.glb (10.1 + 2.4 * 1.45 = 13.58m)
  groundY: 13.58,
  minGroundY: 10.0,
  maxGroundY: 25.0,
  // Outer boundaries match the full 1.45x Battle_Field.glb footprint (7.31..56.70 x 7.52..56.47)
  minX: 8.5,
  maxX: 55.5,
  minZ: 8.5,
  maxZ: 55.5,
  // Safety floor covering the entire 49.4m x 49.0m battlefield (top surface at 13.50)
  floorCenter: Vector3.create(32.0, 13.25, 32.0),
  floorSize: Vector3.create(50.0, 0.5, 50.0),
  wallHeight: 4.0,
  wallThickness: 0.6
} as const

export const CAMERA_CONFIG = {
  // Wide elevated third-person/isometric view showing the entire battlefield, player, and boss
  followDistance: 13.5,
  followHeight: 10.5,
  lookAtArenaWeight: 0.55,
  lookAtHeightOffset: 1.2,
  positionSmoothSpeed: 4.5,
  rotationSmoothSpeed: 5.5,
  minGroundClearance: 22.8
} as const

export const BOSS_CONFIG = {
  // Spawn above the 13.58m battlefield surface so the boss drops onto the collider
  spawnPosition: Vector3.create(28.1, 17.5, 36.5),
  dropGravity: 18.0,
  groundFootOffset: 0.05, // Keeps 1.8x boss feet cleanly above collider surface
  scaleFactor: 1.8,
  scale: Vector3.create(1.8, 1.8, 1.8),
  attackRange: 4.0,
  followSpeed: 1.75,
  minSeparation: 2.7,
  attackCooldown: 2.0,
  specialAttackInterval: 30.0,
  chestHeightOffset: 2.52, // 1.4m * 1.8 scale
  // Exact animation durations from Final_Boss.glb
  clipDurations: {
    Walk: 1.4, // Active walk cycle ends at 1.417s (1.417s..2.683s is a static frozen tail)
    Attack: 2.667,
    Special_Attack: 3.533,
    Hit: 0.75,
    Die: 4.583,
    Talk: 9.417
  } as Record<BossAnimationClip, number>,
  // Forward root-motion displacement of mixamorig:Hips (4.14m * 1.8 scale = 7.45m)
  specialAttackForwardDistance: 7.45,
  // Base strike times at 1.0x speed
  attackHitTime: 1.1,
  specialAttackHitTime: 1.5,
  // Brief impact delay after arrow reaches boss before Hit animation plays
  hitReactionDelay: 0.08
} as const

export interface WeaponDefinition {
  type: WeaponType
  modelSrc: string
  handPosition: Vector3
  handRotation: Quaternion
  handScale: Vector3
  windupPosition: Vector3
  windupRotation: Quaternion
  projectileScale: Vector3
  projectileAlignRotation: Quaternion
  throwSpeed: number
  spinSpeedDeg: number
  damageMultiplier: number
}

export const WEAPON_DEFINITIONS: Record<WeaponType, WeaponDefinition> = {
  AXE: {
    type: 'AXE',
    modelSrc: 'models/AXE.glb',
    handPosition: Vector3.create(0.0, -0.02, -0.06),
    handRotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, -75, 0), Quaternion.fromEulerDegrees(142, 0, 0)),
    handScale: Vector3.create(0.95, 0.95, 0.95),
    windupPosition: Vector3.create(-0.04, -0.14, 0.14),
    windupRotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, -85, 0), Quaternion.fromEulerDegrees(55, 0, 0)),
    projectileScale: Vector3.create(1.15, 1.15, 1.15),
    projectileAlignRotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, 90, 0), Quaternion.fromEulerDegrees(-90, 0, 0)),
    throwSpeed: 22.0,
    spinSpeedDeg: 900.0,
    damageMultiplier: 1.0
  },
  SWORD: {
    type: 'SWORD',
    modelSrc: 'models/Sword.glb',
    handPosition: Vector3.create(0.0, -0.02, -0.06),
    handRotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, 105, 0), Quaternion.fromEulerDegrees(135, 0, 0)),
    handScale: Vector3.create(1.4, 1.4, 1.4),
    windupPosition: Vector3.create(-0.04, -0.14, 0.14),
    windupRotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, 95, 0), Quaternion.fromEulerDegrees(55, 0, 0)),
    projectileScale: Vector3.create(1.6, 1.6, 1.6),
    projectileAlignRotation: Quaternion.fromEulerDegrees(180, 0, 0),
    throwSpeed: 25.0,
    spinSpeedDeg: 720.0,
    damageMultiplier: 1.0
  },
  KNIFE: {
    type: 'KNIFE',
    modelSrc: 'models/Knife.glb',
    handPosition: Vector3.create(0.0, -0.02, -0.06),
    handRotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, -75, 0), Quaternion.fromEulerDegrees(145, 0, 0)),
    handScale: Vector3.create(0.065, 0.065, 0.065),
    windupPosition: Vector3.create(-0.04, -0.12, 0.12),
    windupRotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, -85, 0), Quaternion.fromEulerDegrees(60, 0, 0)),
    projectileScale: Vector3.create(0.08, 0.08, 0.08),
    projectileAlignRotation: Quaternion.Identity(),
    throwSpeed: 28.0,
    spinSpeedDeg: 1080.0,
    damageMultiplier: 1.0
  },
  HAMMER: {
    type: 'HAMMER',
    modelSrc: 'models/Hammer.glb',
    handPosition: Vector3.create(0.0, -0.02, -0.08),
    handRotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, -75, 0), Quaternion.fromEulerDegrees(138, 0, 0)),
    handScale: Vector3.create(0.14, 0.14, 0.14),
    windupPosition: Vector3.create(-0.05, -0.16, 0.16),
    windupRotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, -85, 0), Quaternion.fromEulerDegrees(50, 0, 0)),
    projectileScale: Vector3.create(0.16, 0.16, 0.16),
    projectileAlignRotation: Quaternion.fromEulerDegrees(-90, 0, 0),
    throwSpeed: 20.0,
    spinSpeedDeg: 720.0,
    damageMultiplier: 3.0
  }
}

export const PLAYER_CONFIG = {
  axeRange: 15.0,
  attackCooldown: 1.5,
  aimDotThreshold: 0.45,
  axeThrowSpeed: 22.0,
  axeGravity: 9.8,
  axeUpwardLoft: 0.14,
  axeMaxFlightTime: 1.4,
  axeHitRadius: 1.65,
  axeReturnDelay: 0.12,
  axeReturnSpeed: 24.0,
  axeMaxReturnDuration: 1.8,
  throwWindupDuration: 0.16,
  rageHealthThreshold: 50
} as const

export const HEALTH_CONFIG = {
  maxHealth: 100,
  minHealth: 0,
  heroDamageStep: 20,
  bossDamageStep: 5, // Monster_Health PNGs increment by 5 (0, 5, 10, ..., 100)
  bossHitsPerStep: 2, // Every 2 boss hits -> -20 hero health
  playerHitsPerStep: 2 // Every 2 successful player hits -> -5 boss health
} as const
