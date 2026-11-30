import {
  AvatarAnchorPointType,
  AvatarAttach,
  Entity,
  GltfContainer,
  InputAction,
  PointerEventType,
  Transform,
  engine,
  inputSystem,
  pointerEventsSystem
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { triggerEmote } from '~system/RestrictedActions'
import { ARENA_CONFIG, BOSS_CONFIG, GameState, PLAYER_CONFIG, WEAPON_DEFINITIONS, WeaponType } from './types'

export interface PlayerCombatCallbacks {
  getState: () => GameState
  getBossPosition: () => Vector3
  onPlayerThrow: () => void
  onPlayerHitBoss: () => void
}

export class PlayerCombat {
  public readonly anchorEntity: Entity
  public readonly weaponEntity: Entity
  private readonly projectileEntity: Entity

  private currentWeapon: WeaponType = 'AXE'
  private elapsedTime: number = 0
  private lastAttackTime: number = -999
  private windupTimer: number = -1
  private currentAimYawOffsetDeg: number = 0

  private projectileActive: boolean = false
  private projectilePhase: 'OUTBOUND' | 'RETURN_DELAY' | 'RETURNING' = 'OUTBOUND'
  private projectileHitConsumed: boolean = false
  private projectileVelocity: Vector3 = Vector3.Zero()
  private projectileBaseRot: Quaternion = Quaternion.Identity()
  private projectileFlightElapsed: number = 0
  private projectileReturnDelayTimer: number = 0
  private projectileReturnElapsed: number = 0
  private projectileSpinDeg: number = 0

  constructor(bossEntity: Entity, callbacks: PlayerCombatCallbacks) {
    // Attach weapon to the real Decentraland player avatar's right hand
    this.anchorEntity = engine.addEntity()
    AvatarAttach.create(this.anchorEntity, {
      anchorPointId: AvatarAnchorPointType.AAPT_RIGHT_HAND
    })

    const initialDef = WEAPON_DEFINITIONS[this.currentWeapon]

    this.weaponEntity = engine.addEntity()
    GltfContainer.create(this.weaponEntity, {
      src: initialDef.modelSrc
    })
    Transform.create(this.weaponEntity, {
      parent: this.anchorEntity,
      position: { ...initialDef.handPosition },
      rotation: { ...initialDef.handRotation },
      scale: { ...initialDef.handScale }
    })

    // Reusable projectile entity (hidden when weapon is in player's hand)
    this.projectileEntity = engine.addEntity()
    GltfContainer.create(this.projectileEntity, {
      src: initialDef.modelSrc
    })
    Transform.create(this.projectileEntity, {
      position: Vector3.create(0, -50, 0),
      scale: Vector3.Zero()
    })

    // Allow right-click directly on boss entity as well as global input
    pointerEventsSystem.onPointerDown(
      {
        entity: bossEntity,
        opts: {
          button: InputAction.IA_SECONDARY,
          showFeedback: false
        }
      },
      () => {
        this.tryAttack(callbacks)
      }
    )
  }

  public getCurrentWeapon(): WeaponType {
    return this.currentWeapon
  }

  public getDamageMultiplier(): number {
    return WEAPON_DEFINITIONS[this.currentWeapon].damageMultiplier
  }

  public equipWeapon(weapon: WeaponType): void {
    this.currentWeapon = weapon
    this.windupTimer = -1
    this.hideProjectile()

    const def = WEAPON_DEFINITIONS[weapon]
    GltfContainer.createOrReplace(this.weaponEntity, { src: def.modelSrc })
    GltfContainer.createOrReplace(this.projectileEntity, { src: def.modelSrc })
    this.restoreHandWeapon()
  }

  public activateHammerMode(): void {
    this.equipWeapon('HAMMER')
    void triggerEmote({ predefinedEmote: 'raiseHand' })
  }

  public triggerCombatEntryPose(): void {
    void triggerEmote({ predefinedEmote: 'fistpump' })
  }

  public update(dt: number, callbacks: PlayerCombatCallbacks): void {
    this.elapsedTime += dt

    // Update hand-held weapon wind-up / idle combat pose
    this.updateHandWeaponPose(dt)

    // Complete wind-up and release the thrown weapon projectile
    if (this.windupTimer >= 0) {
      this.windupTimer -= dt
      if (this.windupTimer <= 0) {
        this.windupTimer = -1
        if (this.canPlayerAct(callbacks.getState())) {
          this.releaseWeapon(callbacks)
        } else {
          this.restoreHandWeapon()
        }
      }
    }

    // Update flying weapon projectile physics & return
    if (this.projectileActive) {
      this.updateProjectile(dt, callbacks)
    }

    const state = callbacks.getState()
    if (!this.canPlayerAct(state)) {
      return
    }

    // Both E key (IA_PRIMARY) and Right Click / secondary (IA_SECONDARY) trigger the same throw
    const pressedE = inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)
    const pressedRightClick = inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)

    if (pressedE || pressedRightClick) {
      this.tryAttack(callbacks)
    }
  }

  public tryAttack(callbacks: PlayerCombatCallbacks): void {
    const state = callbacks.getState()
    if (!this.canPlayerAct(state)) {
      return
    }

    // Prevent duplicate projectiles while a weapon is mid-throw/flight
    if (this.windupTimer >= 0 || this.projectileActive) {
      return
    }

    // Timestamp-based 1.5s shared cooldown
    if (this.elapsedTime - this.lastAttackTime < PLAYER_CONFIG.attackCooldown) {
      return
    }

    this.lastAttackTime = this.elapsedTime

    // Compute 360-degree aim yaw relative to avatar facing without teleporting
    const aimDir = this.getAimDirectionXZ()
    const avatarFwd = this.getAvatarForwardXZ()
    const aimYaw = Math.atan2(aimDir.x, aimDir.z)
    const avatarYaw = Math.atan2(avatarFwd.x, avatarFwd.z)
    let deltaDeg = ((aimYaw - avatarYaw) * 180) / Math.PI
    while (deltaDeg > 180) deltaDeg -= 360
    while (deltaDeg < -180) deltaDeg += 360
    this.currentAimYawOffsetDeg = deltaDeg

    this.windupTimer = PLAYER_CONFIG.throwWindupDuration
  }

  public reset(weapon?: WeaponType): void {
    this.lastAttackTime = -999
    this.windupTimer = -1
    this.currentAimYawOffsetDeg = 0
    if (weapon) {
      this.equipWeapon(weapon)
    } else {
      this.hideProjectile()
      this.restoreHandWeapon()
    }
  }

  public getPlayerPosition(): Vector3 {
    const t = Transform.getOrNull(engine.PlayerEntity)
    return t ? t.position : Vector3.create(28.1, ARENA_CONFIG.groundY + 0.35, 26.5)
  }

  private updateHandWeaponPose(dt: number): void {
    if (this.projectileActive) {
      return
    }

    const def = WEAPON_DEFINITIONS[this.currentWeapon]
    const weaponTransform = Transform.getMutable(this.weaponEntity)
    if (this.windupTimer >= 0) {
      const t = Math.min(1, dt * 20)
      const yawRot = Quaternion.fromEulerDegrees(0, this.currentAimYawOffsetDeg, 0)
      const targetRot = Quaternion.multiply(yawRot, def.windupRotation)
      weaponTransform.position = Vector3.lerp(weaponTransform.position, def.windupPosition, t)
      weaponTransform.rotation = Quaternion.slerp(weaponTransform.rotation, targetRot, t)
    } else {
      this.currentAimYawOffsetDeg = 0
      const t = Math.min(1, dt * 12)
      weaponTransform.position = Vector3.lerp(weaponTransform.position, def.handPosition, t)
      weaponTransform.rotation = Quaternion.slerp(weaponTransform.rotation, def.handRotation, t)
    }
  }

  private releaseWeapon(callbacks: PlayerCombatCallbacks): void {
    const playerPos = this.getPlayerPosition()
    const aim3D = this.getAimDirection3D()
    const spawnOrigin = Vector3.create(playerPos.x, playerPos.y + 1.4, playerPos.z)

    // Add slight upward loft for a natural ballistic throwing arc
    const throwDir = Vector3.normalize(
      Vector3.create(aim3D.x, Math.max(0.05, aim3D.y + PLAYER_CONFIG.axeUpwardLoft), aim3D.z)
    )

    // Hide weapon in hand while the thrown projectile is flying
    Transform.getMutable(this.weaponEntity).scale = Vector3.Zero()
    callbacks.onPlayerThrow()

    this.launchProjectile(spawnOrigin, throwDir)
  }

  private launchProjectile(startPos: Vector3, throwDir: Vector3): void {
    const def = WEAPON_DEFINITIONS[this.currentWeapon]
    this.projectileActive = true
    this.projectilePhase = 'OUTBOUND'
    this.projectileHitConsumed = false
    this.projectileVelocity = Vector3.scale(throwDir, def.throwSpeed)
    this.projectileBaseRot = Quaternion.lookRotation(Vector3.normalize(Vector3.create(throwDir.x, 0, throwDir.z)))
    this.projectileFlightElapsed = 0
    this.projectileReturnDelayTimer = 0
    this.projectileReturnElapsed = 0
    this.projectileSpinDeg = 0

    const transform = Transform.getMutable(this.projectileEntity)
    transform.position = Vector3.add(startPos, Vector3.scale(throwDir, 0.55))
    transform.rotation = Quaternion.multiply(this.projectileBaseRot, def.projectileAlignRotation)
    transform.scale = { ...def.projectileScale }
  }

  private updateProjectile(dt: number, callbacks: PlayerCombatCallbacks): void {
    const def = WEAPON_DEFINITIONS[this.currentWeapon]
    const transform = Transform.getMutable(this.projectileEntity)

    if (this.projectilePhase === 'OUTBOUND') {
      this.projectileFlightElapsed += dt
      const prevPos = Vector3.clone(transform.position)

      // Physics update: velocity.y -= gravity * dt; position += velocity * dt
      this.projectileVelocity = Vector3.create(
        this.projectileVelocity.x,
        this.projectileVelocity.y - PLAYER_CONFIG.axeGravity * dt,
        this.projectileVelocity.z
      )
      const nextPos = Vector3.add(prevPos, Vector3.scale(this.projectileVelocity, dt))
      transform.position = nextPos

      // Continuous end-over-end spin
      this.projectileSpinDeg = (this.projectileSpinDeg + def.spinSpeedDeg * dt) % 360
      const spinRot = Quaternion.fromEulerDegrees(this.projectileSpinDeg, 0, 0)
      transform.rotation = Quaternion.multiply(
        Quaternion.multiply(this.projectileBaseRot, spinRot),
        def.projectileAlignRotation
      )

      // Swept segment-capsule collision against boss so fast throws never tunnel through
      if (!this.projectileHitConsumed) {
        const bossPos = callbacks.getBossPosition()
        const bossBase = Vector3.create(bossPos.x, bossPos.y + 0.3, bossPos.z)
        const bossTop = Vector3.create(bossPos.x, bossPos.y + BOSS_CONFIG.chestHeightOffset + 1.8, bossPos.z)

        if (this.segmentHitsCapsule(prevPos, nextPos, bossBase, bossTop, PLAYER_CONFIG.axeHitRadius)) {
          this.projectileHitConsumed = true
          if (this.canPlayerAct(callbacks.getState())) {
            callbacks.onPlayerHitBoss()
          }
          this.projectilePhase = 'RETURN_DELAY'
          this.projectileReturnDelayTimer = PLAYER_CONFIG.axeReturnDelay
          return
        }
      }

      // Stop outbound flight if hitting arena floor or max flight time elapsed
      if (
        nextPos.y <= ARENA_CONFIG.groundY + 0.1 ||
        this.projectileFlightElapsed >= PLAYER_CONFIG.axeMaxFlightTime
      ) {
        this.projectilePhase = 'RETURN_DELAY'
        this.projectileReturnDelayTimer = PLAYER_CONFIG.axeReturnDelay
      }
      return
    }

    if (this.projectilePhase === 'RETURN_DELAY') {
      this.projectileReturnDelayTimer -= dt
      if (this.projectileReturnDelayTimer <= 0) {
        this.projectilePhase = 'RETURNING'
        this.projectileReturnElapsed = 0
      }
      return
    }

    // RETURNING phase: fly smoothly back to the player's hand
    this.projectileReturnElapsed += dt
    const playerPos = this.getPlayerPosition()
    const handTarget = Vector3.create(playerPos.x, playerPos.y + 1.35, playerPos.z)
    const toPlayer = Vector3.subtract(handTarget, transform.position)
    const distToPlayer = Vector3.length(toPlayer)

    if (distToPlayer <= 0.95 || this.projectileReturnElapsed >= PLAYER_CONFIG.axeMaxReturnDuration) {
      this.hideProjectile()
      this.restoreHandWeapon()
      return
    }

    const returnDir = Vector3.normalize(toPlayer)
    const returnStep = Math.min(distToPlayer, PLAYER_CONFIG.axeReturnSpeed * dt)
    transform.position = Vector3.add(transform.position, Vector3.scale(returnDir, returnStep))

    this.projectileSpinDeg = (this.projectileSpinDeg - def.spinSpeedDeg * dt) % 360
    const returnBaseRot = Quaternion.lookRotation(returnDir)
    const spinRot = Quaternion.fromEulerDegrees(this.projectileSpinDeg, 0, 0)
    transform.rotation = Quaternion.multiply(
      Quaternion.multiply(returnBaseRot, spinRot),
      def.projectileAlignRotation
    )
  }

  private segmentHitsCapsule(
    p0: Vector3,
    p1: Vector3,
    c0: Vector3,
    c1: Vector3,
    radius: number
  ): boolean {
    const u = Vector3.subtract(p1, p0)
    const v = Vector3.subtract(c1, c0)
    const w = Vector3.subtract(p0, c0)

    const a = Vector3.dot(u, u)
    const b = Vector3.dot(u, v)
    const c = Vector3.dot(v, v)
    const d = Vector3.dot(u, w)
    const e = Vector3.dot(v, w)
    const denom = a * c - b * b

    let sc = 0
    let tc = 0

    if (denom < 0.00001) {
      sc = 0
      tc = c > 0.00001 ? Math.max(0, Math.min(1, e / c)) : 0
    } else {
      sc = Math.max(0, Math.min(1, (b * e - c * d) / denom))
      tc = (a * e - b * d) / denom
      if (tc < 0) {
        tc = 0
        sc = a > 0.00001 ? Math.max(0, Math.min(1, -d / a)) : 0
      } else if (tc > 1) {
        tc = 1
        sc = a > 0.00001 ? Math.max(0, Math.min(1, (b - d) / a)) : 0
      }
    }

    const closestOnSeg = Vector3.add(p0, Vector3.scale(u, sc))
    const closestOnCap = Vector3.add(c0, Vector3.scale(v, tc))
    const distSq = Vector3.lengthSquared(Vector3.subtract(closestOnSeg, closestOnCap))
    return distSq <= radius * radius
  }

  private hideProjectile(): void {
    this.projectileActive = false
    this.projectilePhase = 'OUTBOUND'
    this.projectileHitConsumed = false
    this.projectileReturnElapsed = 0
    const transform = Transform.getMutable(this.projectileEntity)
    transform.position = Vector3.create(0, -50, 0)
    transform.scale = Vector3.Zero()
  }

  private restoreHandWeapon(): void {
    const def = WEAPON_DEFINITIONS[this.currentWeapon]
    const weaponTransform = Transform.getMutable(this.weaponEntity)
    weaponTransform.position = { ...def.handPosition }
    weaponTransform.rotation = { ...def.handRotation }
    weaponTransform.scale = { ...def.handScale }
  }

  private getAimDirection3D(): Vector3 {
    const cam = Transform.getOrNull(engine.CameraEntity)
    if (cam) {
      const fwd = Vector3.rotate(Vector3.Forward(), cam.rotation)
      if (Vector3.lengthSquared(fwd) > 0.0001) {
        return Vector3.normalize(fwd)
      }
    }
    return this.getAvatarForwardXZ()
  }

  private getAimDirectionXZ(): Vector3 {
    const cam = Transform.getOrNull(engine.CameraEntity)
    if (cam) {
      const fwd = Vector3.rotate(Vector3.Forward(), cam.rotation)
      const lenSq = fwd.x * fwd.x + fwd.z * fwd.z
      if (lenSq > 0.0001) {
        return Vector3.normalize(Vector3.create(fwd.x, 0, fwd.z))
      }
    }
    return this.getAvatarForwardXZ()
  }

  private getAvatarForwardXZ(): Vector3 {
    const player = Transform.getOrNull(engine.PlayerEntity)
    if (player) {
      const fwd = Vector3.rotate(Vector3.Forward(), player.rotation)
      const lenSq = fwd.x * fwd.x + fwd.z * fwd.z
      if (lenSq > 0.0001) {
        return Vector3.normalize(Vector3.create(fwd.x, 0, fwd.z))
      }
    }
    return Vector3.Forward()
  }

  private canPlayerAct(state: GameState): boolean {
    return (
      state === GameState.PLAYING ||
      state === GameState.BOSS_ATTACKING ||
      state === GameState.BOSS_SPECIAL_ATTACK ||
      state === GameState.BOSS_HIT
    )
  }
}
