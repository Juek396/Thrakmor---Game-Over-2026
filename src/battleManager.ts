import {
  CameraModeArea,
  CameraType,
  ColliderLayer,
  Entity,
  GltfContainer,
  MainCamera,
  MeshCollider,
  Transform,
  VirtualCamera,
  engine
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { AnimationController } from './animationController'
import { AudioManager } from './audioManager'
import { BossCallbacks, BossController } from './bossController'
import { HealthManager } from './healthManager'
import { PlayerCombat, PlayerCombatCallbacks } from './playerCombat'
import { ARENA_CONFIG, CAMERA_CONFIG, CombatAnnouncement, GameState, PLAYER_CONFIG, SelectableWeapon } from './types'

export class BattleManager {
  private state: GameState = GameState.INTRO
  private selectedWeapon: SelectableWeapon = 'AXE'
  private introCompleted: boolean = false
  private rageModeTriggered: boolean = false
  private bossDieAnimFinished: boolean = false
  private dieSpeechFinished: boolean = false
  private victoryTriggered: boolean = false
  private activeAnnouncement: CombatAnnouncement = null
  private announcementTimer: number = 0

  private readonly battlefieldEntity: Entity
  private readonly cameraEntity: Entity
  private readonly healthManager: HealthManager
  private readonly animController: AnimationController
  private readonly audioManager: AudioManager
  private readonly bossController: BossController
  private readonly playerCombat: PlayerCombat

  private readonly bossCallbacks: BossCallbacks
  private readonly playerCallbacks: PlayerCombatCallbacks

  constructor() {
    // 1. Load elevated Battle_Field.glb preserving its original colliders (Battle1_collider & Field_collider),
    // scale, orientation, and materials.
    this.battlefieldEntity = engine.addEntity()
    GltfContainer.create(this.battlefieldEntity, {
      src: 'models/Battle_Field.glb'
    })
    Transform.create(this.battlefieldEntity, {
      position: Vector3.clone(ARENA_CONFIG.fieldPosition),
      scale: Vector3.clone(ARENA_CONFIG.fieldScale)
    })

    // 2. Invisible safety floor & perimeter colliders so player cannot fall through or walk off
    this.createArenaColliders()

    // 3. Initialize core managers and controllers
    this.healthManager = new HealthManager()
    this.animController = new AnimationController()
    this.audioManager = new AudioManager()
    this.bossController = new BossController(this.animController)

    this.bossCallbacks = {
      getState: () => this.state,
      setState: (next: GameState) => {
        this.state = next
      },
      getBossHealth: () => this.healthManager.getBossHealth(),
      onBossAttackStart: () => {
        this.audioManager.playBossAttack()
        this.showAnnouncement('Smash', 1.3)
      },
      onBossSpecialAttackStart: () => {
        this.audioManager.playBossAttack()
        this.showAnnouncement('Devastate', 1.8)
      },
      onBossStrikePlayer: () => this.handleBossStrikePlayer(),
      onBossDeathComplete: () => this.handleBossDeathComplete()
    }

    this.playerCallbacks = {
      getState: () => this.state,
      getBossPosition: () => this.bossController.getVisualPosition(this.state),
      onPlayerThrow: () => this.audioManager.playPlayerAttack(),
      onPlayerHitBoss: () => this.handlePlayerHitBoss()
    }

    // 4. Initialize PlayerCombat (attaches AXE.glb to player's avatar hand)
    this.playerCombat = new PlayerCombat(
      this.bossController.entity,
      this.playerCallbacks
    )

    // 5. Setup wider third-person VirtualCamera & CameraModeArea
    this.cameraEntity = this.setupThirdPersonCamera()

    // 6. Register a single update loop for the entire scene
    engine.addSystem((dt: number) => {
      this.update(dt)
    })
  }

  public getState(): GameState {
    return this.state
  }

  public getBossHealthImage(): string {
    return this.healthManager.getBossHealthImage()
  }

  public getHeroHealthImage(): string {
    return this.healthManager.getHeroHealthImage()
  }

  public getAnnouncement(): CombatAnnouncement {
    return this.activeAnnouncement
  }

  public getSelectedWeapon(): SelectableWeapon {
    return this.selectedWeapon
  }

  public startFight(): void {
    if (this.state !== GameState.INTRO) {
      return
    }
    this.activeAnnouncement = null
    this.announcementTimer = 0
    this.state = GameState.WEAPON_SELECT
  }

  public selectWeapon(weapon: SelectableWeapon): void {
    if (this.state !== GameState.WEAPON_SELECT) {
      return
    }
    this.selectedWeapon = weapon
    this.introCompleted = false
    this.playerCombat.equipWeapon(weapon)
    this.state = GameState.BOSS_INTRO
    this.bossController.startTalk()
    this.audioManager.playBossSpeech()
  }

  public retry(): void {
    if (this.state !== GameState.DEFEAT) {
      return
    }
    this.restartBattle()
  }

  public playAgain(): void {
    if (this.state !== GameState.VICTORY) {
      return
    }
    this.restartBattle()
  }

  private restartBattle(): void {
    this.activeAnnouncement = null
    this.announcementTimer = 0
    this.rageModeTriggered = false
    this.bossDieAnimFinished = false
    this.dieSpeechFinished = false
    this.victoryTriggered = false
    this.audioManager.stopAll()
    this.healthManager.reset()
    this.animController.reset()
    this.bossController.reset()
    this.playerCombat.reset(this.selectedWeapon)
    this.state = GameState.PLAYING
    this.audioManager.startBackgroundMusic()
    this.playerCombat.triggerCombatEntryPose()
  }

  private showAnnouncement(announcement: Exclude<CombatAnnouncement, null>, duration: number): void {
    if (
      this.state === GameState.INTRO ||
      this.state === GameState.BOSS_INTRO ||
      this.state === GameState.BOSS_DYING ||
      this.state === GameState.VICTORY ||
      this.state === GameState.DEFEAT
    ) {
      return
    }
    this.activeAnnouncement = announcement
    this.announcementTimer = duration
    this.audioManager.playAnnouncement(announcement)
  }

  private createArenaColliders(): void {
    // Safety floor box (top face sits at ARENA_CONFIG.groundY)
    const floor = engine.addEntity()
    Transform.create(floor, {
      position: Vector3.clone(ARENA_CONFIG.floorCenter),
      scale: Vector3.clone(ARENA_CONFIG.floorSize)
    })
    MeshCollider.setBox(floor, ColliderLayer.CL_PHYSICS)

    // Perimeter invisible walls along minX, maxX, minZ, maxZ
    const spanX = ARENA_CONFIG.maxX - ARENA_CONFIG.minX + 1.0
    const spanZ = ARENA_CONFIG.maxZ - ARENA_CONFIG.minZ + 1.0
    const centerX = (ARENA_CONFIG.minX + ARENA_CONFIG.maxX) / 2
    const centerZ = (ARENA_CONFIG.minZ + ARENA_CONFIG.maxZ) / 2
    const wallY = ARENA_CONFIG.groundY + ARENA_CONFIG.wallHeight / 2
    const t = ARENA_CONFIG.wallThickness

    const walls = [
      { pos: Vector3.create(ARENA_CONFIG.minX - 0.5, wallY, centerZ), scale: Vector3.create(t, ARENA_CONFIG.wallHeight, spanZ) },
      { pos: Vector3.create(ARENA_CONFIG.maxX + 0.5, wallY, centerZ), scale: Vector3.create(t, ARENA_CONFIG.wallHeight, spanZ) },
      { pos: Vector3.create(centerX, wallY, ARENA_CONFIG.minZ - 0.5), scale: Vector3.create(spanX, ARENA_CONFIG.wallHeight, t) },
      { pos: Vector3.create(centerX, wallY, ARENA_CONFIG.maxZ + 0.5), scale: Vector3.create(spanX, ARENA_CONFIG.wallHeight, t) }
    ]

    for (const w of walls) {
      const wall = engine.addEntity()
      Transform.create(wall, { position: w.pos, scale: w.scale })
      MeshCollider.setBox(wall, ColliderLayer.CL_PHYSICS)
    }
  }

  private setupThirdPersonCamera(): Entity {
    // Enforce third-person mode across the entire 4x4 parcel
    const modeArea = engine.addEntity()
    Transform.create(modeArea, {
      position: Vector3.create(32, ARENA_CONFIG.groundY + 6, 32)
    })
    CameraModeArea.create(modeArea, {
      area: Vector3.create(64, 40, 64),
      mode: CameraType.CT_THIRD_PERSON
    })

    // Wide elevated third-person/isometric VirtualCamera
    const cam = engine.addEntity()
    Transform.create(cam, {
      position: Vector3.create(28.1, ARENA_CONFIG.groundY + CAMERA_CONFIG.followHeight, 13.0),
      rotation: Quaternion.fromEulerDegrees(36, 0, 0)
    })
    VirtualCamera.create(cam, {
      defaultTransition: {
        transitionMode: VirtualCamera.Transition.Time(0.4)
      }
    })
    MainCamera.createOrReplace(engine.CameraEntity, {
      virtualCameraEntity: cam
    })
    return cam
  }

  private updateIntroBossCamera(dt: number, bossPos: Vector3): void {
    // Showcase the boss during Boss_Speech.mp3 before restoring gameplay camera
    const desiredPos = Vector3.create(bossPos.x + 2.2, bossPos.y + 3.4, bossPos.z - 7.0)
    const lookTarget = Vector3.create(bossPos.x, bossPos.y + 2.5, bossPos.z)

    const camTransform = Transform.getMutable(this.cameraEntity)
    camTransform.position = Vector3.lerp(camTransform.position, desiredPos, Math.min(1, dt * 3.5))

    const lookDir = Vector3.subtract(lookTarget, camTransform.position)
    if (Vector3.lengthSquared(lookDir) > 0.01) {
      const targetRot = Quaternion.lookRotation(Vector3.normalize(lookDir))
      camTransform.rotation = Quaternion.slerp(camTransform.rotation, targetRot, Math.min(1, dt * 4.5))
    }
  }

  private updateThirdPersonCamera(dt: number, playerPos: Vector3, bossPos: Vector3): void {
    // Anchor camera direction from arena/boss -> player so the entire battlefield stays in frame
    const dx = playerPos.x - bossPos.x
    const dz = playerPos.z - bossPos.z
    const flatDist = Math.sqrt(dx * dx + dz * dz)

    const backDir =
      flatDist > 0.25
        ? Vector3.create(dx / flatDist, 0, dz / flatDist)
        : Vector3.create(0, 0, -1)

    const desiredPos = Vector3.create(
      playerPos.x + backDir.x * CAMERA_CONFIG.followDistance,
      Math.max(CAMERA_CONFIG.minGroundClearance, ARENA_CONFIG.groundY + CAMERA_CONFIG.followHeight),
      playerPos.z + backDir.z * CAMERA_CONFIG.followDistance
    )

    const midpointX = (playerPos.x + bossPos.x) * 0.5
    const midpointZ = (playerPos.z + bossPos.z) * 0.5
    const w = CAMERA_CONFIG.lookAtArenaWeight
    const lookTarget = Vector3.create(
      midpointX * (1 - w) + ARENA_CONFIG.arenaCenter.x * w,
      ARENA_CONFIG.groundY + CAMERA_CONFIG.lookAtHeightOffset,
      midpointZ * (1 - w) + ARENA_CONFIG.arenaCenter.z * w
    )

    const camTransform = Transform.getMutable(this.cameraEntity)
    camTransform.position = Vector3.lerp(
      camTransform.position,
      desiredPos,
      Math.min(1, dt * CAMERA_CONFIG.positionSmoothSpeed)
    )

    const lookDir = Vector3.subtract(lookTarget, camTransform.position)
    if (Vector3.lengthSquared(lookDir) > 0.01) {
      const targetRot = Quaternion.lookRotation(Vector3.normalize(lookDir))
      camTransform.rotation = Quaternion.slerp(
        camTransform.rotation,
        targetRot,
        Math.min(1, dt * CAMERA_CONFIG.rotationSmoothSpeed)
      )
    }
  }

  private update(dt: number): void {
    // Clamp dt to avoid huge jumps on tab-switch or lag spikes
    const safeDt = Math.min(dt, 0.1)

    if (this.announcementTimer > 0) {
      this.announcementTimer = Math.max(0, this.announcementTimer - safeDt)
      if (this.announcementTimer === 0) {
        this.activeAnnouncement = null
      }
    }

    if (this.state === GameState.BOSS_INTRO) {
      const playerPos = this.playerCombat.getPlayerPosition()
      this.bossController.update(safeDt, playerPos, this.bossCallbacks)
      const bossPos = this.bossController.getVisualPosition(this.state)
      this.updateIntroBossCamera(safeDt, bossPos)
      if (!this.introCompleted && this.audioManager.updateAndCheckSpeechFinished(safeDt)) {
        this.introCompleted = true
        this.bossController.stopTalk()
        this.state = GameState.PLAYING
        this.audioManager.startBackgroundMusic()
        this.playerCombat.triggerCombatEntryPose()
      }
      return
    }

    if (this.state === GameState.BOSS_DYING) {
      if (this.audioManager.updateAndCheckDieSpeechFinished(safeDt)) {
        this.dieSpeechFinished = true
      }
      if (this.dieSpeechFinished && this.bossDieAnimFinished && !this.victoryTriggered) {
        this.victoryTriggered = true
        this.state = GameState.VICTORY
        this.audioManager.playVictoryAnthem()
      }
    }

    this.playerCombat.update(safeDt, this.playerCallbacks)
    const playerPos = this.playerCombat.getPlayerPosition()
    this.bossController.update(safeDt, playerPos, this.bossCallbacks)

    const bossVisualPos = this.bossController.getVisualPosition(this.state)
    this.updateThirdPersonCamera(safeDt, playerPos, bossVisualPos)
  }

  private handleBossStrikePlayer(): void {
    if (
      this.state === GameState.INTRO ||
      this.state === GameState.WEAPON_SELECT ||
      this.state === GameState.BOSS_INTRO ||
      this.state === GameState.BOSS_DYING ||
      this.state === GameState.VICTORY ||
      this.state === GameState.DEFEAT
    ) {
      return
    }

    const result = this.healthManager.registerHeroHit()
    if (result.isDead) {
      this.activeAnnouncement = null
      this.announcementTimer = 0
      this.state = GameState.DEFEAT
      this.animController.stopBossAnimations()
      this.playerCombat.reset()
      this.audioManager.playDefeat()
      return
    }

    // Trigger Hammer Rage Mode exactly once when hero health drops below 50%
    if (!this.rageModeTriggered && result.newHealth < PLAYER_CONFIG.rageHealthThreshold) {
      this.rageModeTriggered = true
      this.playerCombat.activateHammerMode()
      this.audioManager.playThunder()
    }
  }

  private handlePlayerHitBoss(): void {
    if (
      this.state === GameState.INTRO ||
      this.state === GameState.WEAPON_SELECT ||
      this.state === GameState.BOSS_INTRO ||
      this.state === GameState.BOSS_ATTACKING ||
      this.state === GameState.BOSS_SPECIAL_ATTACK ||
      this.state === GameState.BOSS_DYING ||
      this.state === GameState.VICTORY ||
      this.state === GameState.DEFEAT
    ) {
      return
    }

    const multiplier = this.playerCombat.getDamageMultiplier()
    const result = this.healthManager.registerBossHit(multiplier)
    if (result.isDead) {
      this.activeAnnouncement = null
      this.announcementTimer = 0
      this.bossDieAnimFinished = false
      this.dieSpeechFinished = false
      this.victoryTriggered = false
      this.audioManager.playDieSpeech()
      this.bossController.triggerDeath(this.bossCallbacks)
    } else {
      if (result.healthChanged) {
        this.showAnnouncement('brutal', 1.3)
      }
      this.bossController.scheduleHit(this.bossCallbacks)
    }
  }

  private handleBossDeathComplete(): void {
    if (this.state === GameState.BOSS_DYING) {
      this.bossDieAnimFinished = true
    }
  }
}
