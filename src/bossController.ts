import {
  ColliderLayer,
  Entity,
  GltfContainer,
  RaycastQueryType,
  Transform,
  engine,
  raycastSystem
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { AnimationController } from './animationController'
import { ARENA_CONFIG, BOSS_CONFIG, BossDifficultyPhase, GameState, getBossDifficultyPhase } from './types'

export interface BossCallbacks {
  getState: () => GameState
  setState: (next: GameState) => void
  getBossHealth: () => number
  onBossAttackStart: () => void
  onBossSpecialAttackStart: () => void
  onBossStrikePlayer: () => void
  onBossDeathComplete: () => void
}

export class BossController {
  public readonly entity: Entity
  private readonly anim: AnimationController

  private attackCooldownTimer: number = 0
  private specialAttackTimer: number = BOSS_CONFIG.specialAttackInterval
  private stateElapsed: number = 0
  private strikeAppliedInCurrentAttack: boolean = false

  // Special attack root-motion tracking
  private specialAttackStartPos: Vector3 = Vector3.clone(BOSS_CONFIG.spawnPosition)
  private specialAttackDir: Vector3 = Vector3.create(0, 0, -1)

  // Brief impact delay before playing Hit animation
  private pendingHitDelay: number = -1

  // Active animation speed for current Attack / Special_Attack
  private currentAttackSpeed: number = 1.0
  private currentSpecialSpeed: number = 1.0

  // Tracks active Walk cycle (0..1.4s) to avoid the frozen tail (1.417s..2.683s) in Final_Boss.glb
  private walkCycleElapsed: number = 0
  private isWalking: boolean = false
  private walkResetPending: boolean = false

  // Ground drop & raycast-based surface tracking
  private detectedGroundY: number = ARENA_CONFIG.groundY
  private hasLanded: boolean = false
  private verticalVelocity: number = 0

  // Horizontal obstacle detection against _collider meshes
  private forwardObstacleDist: number = Infinity
  private forwardObstacleNormal: Vector3 | null = null

  constructor(anim: AnimationController) {
    this.entity = engine.addEntity()
    GltfContainer.create(this.entity, {
      src: 'models/Final_Boss.glb'
    })
    Transform.create(this.entity, {
      position: Vector3.clone(BOSS_CONFIG.spawnPosition),
      rotation: Quaternion.fromEulerDegrees(0, 180, 0),
      scale: Vector3.clone(BOSS_CONFIG.scale)
    })

    this.anim = anim
    this.anim.registerBoss(this.entity)

    // Continuous downward raycast to detect the actual battlefield collider surface
    raycastSystem.registerGlobalDirectionRaycast(
      {
        entity: this.entity,
        opts: {
          direction: Vector3.Down(),
          originOffset: Vector3.create(0, 2.5, 0),
          maxDistance: 14.0,
          queryType: RaycastQueryType.RQT_HIT_FIRST,
          continuous: true,
          collisionMask: ColliderLayer.CL_PHYSICS
        }
      },
      (result) => {
        if (result.hits.length > 0 && result.hits[0].position) {
          const hitY = result.hits[0].position.y
          if (hitY >= ARENA_CONFIG.minGroundY && hitY <= ARENA_CONFIG.maxGroundY) {
            this.detectedGroundY = hitY
          }
        }
      }
    )

    // Continuous forward raycast so the boss does not walk or lunge through _collider walls
    raycastSystem.registerLocalDirectionRaycast(
      {
        entity: this.entity,
        opts: {
          direction: Vector3.Forward(),
          originOffset: Vector3.create(0, 1.4, 0),
          maxDistance: 2.4,
          queryType: RaycastQueryType.RQT_HIT_FIRST,
          continuous: true,
          collisionMask: ColliderLayer.CL_PHYSICS
        }
      },
      (result) => {
        const hit = result.hits.find((h) => h.entityId !== this.entity)
        if (hit && hit.length > 0) {
          this.forwardObstacleDist = hit.length
          this.forwardObstacleNormal = hit.normalHit
            ? Vector3.create(hit.normalHit.x, 0, hit.normalHit.z)
            : null
        } else {
          this.forwardObstacleDist = Infinity
          this.forwardObstacleNormal = null
        }
      }
    )
  }

  public getPosition(): Vector3 {
    return Transform.get(this.entity).position
  }

  /**
   * Returns the boss's current visual center position (accounting for Special_Attack root motion).
   */
  public getVisualPosition(state: GameState): Vector3 {
    const pos = Transform.get(this.entity).position
    if (state === GameState.BOSS_SPECIAL_ATTACK) {
      const scaledDuration = BOSS_CONFIG.clipDurations.Special_Attack / this.currentSpecialSpeed
      const progress = Math.min(1, this.stateElapsed / scaledDuration)
      const offset = BOSS_CONFIG.specialAttackForwardDistance * progress
      return this.clampToArena(
        pos.x + this.specialAttackDir.x * offset,
        pos.z + this.specialAttackDir.z * offset
      )
    }
    return pos
  }

  public reset(): void {
    const transform = Transform.getMutable(this.entity)
    transform.position = Vector3.clone(BOSS_CONFIG.spawnPosition)
    transform.rotation = Quaternion.fromEulerDegrees(0, 180, 0)
    transform.scale = Vector3.clone(BOSS_CONFIG.scale)

    this.attackCooldownTimer = 0
    this.specialAttackTimer = BOSS_CONFIG.specialAttackInterval
    this.stateElapsed = 0
    this.strikeAppliedInCurrentAttack = false
    this.pendingHitDelay = -1
    this.currentAttackSpeed = 1.0
    this.currentSpecialSpeed = 1.0
    this.walkCycleElapsed = 0
    this.isWalking = false
    this.walkResetPending = false
    this.detectedGroundY = ARENA_CONFIG.groundY
    this.hasLanded = false
    this.verticalVelocity = 0
    this.forwardObstacleDist = Infinity
    this.forwardObstacleNormal = null
    this.specialAttackStartPos = Vector3.clone(BOSS_CONFIG.spawnPosition)
    this.specialAttackDir = Vector3.create(0, 0, -1)
  }

  public startTalk(): void {
    this.stopWalk()
    this.anim.playBossClip('Talk', true, 1.0)
  }

  public stopTalk(): void {
    this.anim.stopBossAnimations()
  }

  public scheduleHit(callbacks: BossCallbacks): void {
    const state = callbacks.getState()
    if (
      state === GameState.INTRO ||
      state === GameState.WEAPON_SELECT ||
      state === GameState.BOSS_INTRO ||
      state === GameState.BOSS_DYING ||
      state === GameState.VICTORY ||
      state === GameState.DEFEAT ||
      state === GameState.BOSS_SPECIAL_ATTACK ||
      state === GameState.BOSS_HIT
    ) {
      return
    }

    if (this.pendingHitDelay < 0) {
      this.pendingHitDelay = BOSS_CONFIG.hitReactionDelay
    }
  }

  public triggerDeath(callbacks: BossCallbacks): void {
    const state = callbacks.getState()
    if (state === GameState.BOSS_DYING || state === GameState.VICTORY) {
      return
    }

    // If dying mid-Special_Attack, bake current root-motion displacement into Transform
    if (state === GameState.BOSS_SPECIAL_ATTACK) {
      const scaledDuration = BOSS_CONFIG.clipDurations.Special_Attack / this.currentSpecialSpeed
      const progress = Math.min(1, this.stateElapsed / scaledDuration)
      this.commitSpecialAttackDisplacement(BOSS_CONFIG.specialAttackForwardDistance * progress)
    }

    this.pendingHitDelay = -1
    this.walkCycleElapsed = 0
    this.isWalking = false
    this.walkResetPending = false
    this.walkResetPending = false
    this.stateElapsed = 0
    this.strikeAppliedInCurrentAttack = false
    callbacks.setState(GameState.BOSS_DYING)
    this.anim.playBossClip('Die', true)
  }

  public update(dt: number, playerPos: Vector3, callbacks: BossCallbacks): void {
    // Always keep the boss dropping onto and grounded on the battlefield collider
    this.updateGroundDrop(dt)

    const state = callbacks.getState()

    if (
      state === GameState.INTRO ||
      state === GameState.WEAPON_SELECT ||
      state === GameState.BOSS_INTRO ||
      state === GameState.VICTORY ||
      state === GameState.DEFEAT
    ) {
      return
    }

    if (state === GameState.BOSS_DYING) {
      this.stateElapsed += dt
      if (this.stateElapsed >= BOSS_CONFIG.clipDurations.Die) {
        callbacks.onBossDeathComplete()
      }
      return
    }

    // Handle brief impact delay before Hit reaction
    if (this.pendingHitDelay >= 0) {
      this.pendingHitDelay -= dt
      if (this.pendingHitDelay <= 0) {
        this.pendingHitDelay = -1
        this.executeHitReaction(callbacks)
        return
      }
    }

    const phase = getBossDifficultyPhase(callbacks.getBossHealth())

    // Tick timers while battle is active (clamp special timer to current phase's interval)
    if (this.attackCooldownTimer > 0) {
      this.attackCooldownTimer = Math.max(0, this.attackCooldownTimer - dt)
    }
    this.specialAttackTimer = Math.min(this.specialAttackTimer - dt, phase.specialAttackInterval)

    if (state === GameState.BOSS_HIT) {
      this.stateElapsed += dt
      if (this.stateElapsed >= BOSS_CONFIG.clipDurations.Hit) {
        callbacks.setState(GameState.PLAYING)
      }
      return
    }

    if (state === GameState.BOSS_SPECIAL_ATTACK) {
      this.stateElapsed += dt
      const hitTime = BOSS_CONFIG.specialAttackHitTime / this.currentSpecialSpeed
      const clipDuration = BOSS_CONFIG.clipDurations.Special_Attack / this.currentSpecialSpeed

      if (!this.strikeAppliedInCurrentAttack && this.stateElapsed >= hitTime) {
        this.strikeAppliedInCurrentAttack = true
        const visualPos = this.getVisualPosition(state)
        const dist = this.distanceXZ(visualPos, playerPos)
        if (dist <= BOSS_CONFIG.attackRange + 0.9) {
          callbacks.onBossStrikePlayer()
        }
      }

      if (this.stateElapsed >= clipDuration) {
        if (callbacks.getState() === GameState.BOSS_SPECIAL_ATTACK) {
          // Commit the GLB root-motion displacement to Transform on the exact tick Walk resumes
          this.commitSpecialAttackDisplacement(BOSS_CONFIG.specialAttackForwardDistance)
          this.attackCooldownTimer = phase.attackCooldown
          callbacks.setState(GameState.PLAYING)

          const newPos = this.getPosition()
          const nextDist = this.distanceXZ(newPos, playerPos)
          if (nextDist > BOSS_CONFIG.attackRange) {
            const walkSpeed = phase.followSpeed / BOSS_CONFIG.followSpeed
            this.startOrContinueWalk(0, walkSpeed)
          } else {
            this.stopWalk()
            this.anim.stopBossAnimations()
          }
        }
      }
      return
    }

    if (state === GameState.BOSS_ATTACKING) {
      this.stateElapsed += dt
      this.facePlayer(playerPos, dt)
      const hitTime = BOSS_CONFIG.attackHitTime / this.currentAttackSpeed
      const clipDuration = BOSS_CONFIG.clipDurations.Attack / this.currentAttackSpeed

      if (!this.strikeAppliedInCurrentAttack && this.stateElapsed >= hitTime) {
        this.strikeAppliedInCurrentAttack = true
        const dist = this.distanceXZ(this.getPosition(), playerPos)
        if (dist <= BOSS_CONFIG.attackRange + 0.85) {
          callbacks.onBossStrikePlayer()
        }
      }

      if (this.stateElapsed >= clipDuration) {
        if (callbacks.getState() === GameState.BOSS_ATTACKING) {
          this.attackCooldownTimer = phase.attackCooldown
          callbacks.setState(GameState.PLAYING)
        }
      }
      return
    }

    // state === GameState.PLAYING
    const bossPos = this.getPosition()
    const dist = this.distanceXZ(bossPos, playerPos)

    this.facePlayer(playerPos, dt)

    // Dynamic special attack interval check
    if (this.specialAttackTimer <= 0) {
      this.specialAttackTimer = phase.specialAttackInterval
      if (dist <= BOSS_CONFIG.attackRange) {
        this.startSpecialAttack(playerPos, phase, callbacks)
        return
      }
    }

    if (dist <= BOSS_CONFIG.attackRange) {
      this.stopWalk()
      if (this.attackCooldownTimer <= 0) {
        this.startNormalAttack(phase, callbacks)
      } else {
        this.anim.stopBossAnimations()
      }
      return
    }

    // Move toward player at current phase's followSpeed
    this.moveTowardPlayer(playerPos, dist, phase.followSpeed, dt)
    const walkSpeed = phase.followSpeed / BOSS_CONFIG.followSpeed
    this.startOrContinueWalk(dt, walkSpeed)
  }

  private startOrContinueWalk(dt: number, walkSpeed: number): void {
    if (this.walkResetPending) {
      // Second tick of 1-frame reset: transition playing false -> true with shouldReset=true
      this.walkResetPending = false
      this.walkCycleElapsed = 0
      this.anim.playBossClip('Walk', true, walkSpeed)
      return
    }

    if (!this.isWalking) {
      this.isWalking = true
      this.walkCycleElapsed = 0
      this.anim.playBossClip('Walk', true, walkSpeed)
      return
    }

    this.walkCycleElapsed += dt * walkSpeed
    if (this.walkCycleElapsed >= BOSS_CONFIG.clipDurations.Walk) {
      // First tick of 1-frame reset: stop Walk so next tick's false -> true triggers shouldReset
      this.walkResetPending = true
      this.anim.stopBossAnimations()
    }
  }

  private stopWalk(): void {
    this.isWalking = false
    this.walkResetPending = false
    this.walkCycleElapsed = 0
  }

  private executeHitReaction(callbacks: BossCallbacks): void {
    const state = callbacks.getState()
    if (
      state === GameState.INTRO ||
      state === GameState.WEAPON_SELECT ||
      state === GameState.BOSS_INTRO ||
      state === GameState.BOSS_DYING ||
      state === GameState.VICTORY ||
      state === GameState.DEFEAT ||
      state === GameState.BOSS_SPECIAL_ATTACK ||
      state === GameState.BOSS_HIT
    ) {
      return
    }

    this.stopWalk()
    this.stateElapsed = 0
    this.strikeAppliedInCurrentAttack = false
    callbacks.setState(GameState.BOSS_HIT)
    this.anim.playBossClip('Hit', true)
  }

  private startNormalAttack(phase: BossDifficultyPhase, callbacks: BossCallbacks): void {
    this.stopWalk()
    this.currentAttackSpeed = phase.attackAnimSpeed
    this.stateElapsed = 0
    this.strikeAppliedInCurrentAttack = false
    callbacks.setState(GameState.BOSS_ATTACKING)
    this.anim.playBossClip('Attack', true, this.currentAttackSpeed)
    callbacks.onBossAttackStart()
  }

  private startSpecialAttack(playerPos: Vector3, phase: BossDifficultyPhase, callbacks: BossCallbacks): void {
    this.stopWalk()
    this.currentSpecialSpeed = phase.specialAttackAnimSpeed
    const transform = Transform.getMutable(this.entity)
    const dx = playerPos.x - transform.position.x
    const dz = playerPos.z - transform.position.z
    const len = Math.sqrt(dx * dx + dz * dz)

    if (len > 0.001) {
      this.specialAttackDir = Vector3.create(dx / len, 0, dz / len)
      const yawDeg = (Math.atan2(dx, dz) * 180) / Math.PI
      transform.rotation = Quaternion.fromEulerDegrees(0, yawDeg, 0)
    } else {
      const fwd = Vector3.rotate(Vector3.Forward(), transform.rotation)
      this.specialAttackDir = Vector3.normalize(Vector3.create(fwd.x, 0, fwd.z))
    }

    this.specialAttackStartPos = Vector3.clone(transform.position)
    this.stateElapsed = 0
    this.strikeAppliedInCurrentAttack = false
    callbacks.setState(GameState.BOSS_SPECIAL_ATTACK)
    this.anim.playBossClip('Special_Attack', true, this.currentSpecialSpeed)
    callbacks.onBossSpecialAttackStart()
  }

  private commitSpecialAttackDisplacement(distance: number): void {
    const safeDistance =
      this.forwardObstacleDist < distance
        ? Math.max(0, this.forwardObstacleDist - 1.2)
        : distance
    const transform = Transform.getMutable(this.entity)
    transform.position = this.clampToArena(
      this.specialAttackStartPos.x + this.specialAttackDir.x * safeDistance,
      this.specialAttackStartPos.z + this.specialAttackDir.z * safeDistance
    )
  }

  private moveTowardPlayer(playerPos: Vector3, currentDist: number, followSpeed: number, dt: number): void {
    if (currentDist <= BOSS_CONFIG.minSeparation) {
      return
    }

    const transform = Transform.getMutable(this.entity)
    const dx = playerPos.x - transform.position.x
    const dz = playerPos.z - transform.position.z
    const len = Math.sqrt(dx * dx + dz * dz)
    if (len < 0.001) return

    let moveDir = Vector3.create(dx / len, 0, dz / len)

    // Respect _collider walls: slide along wall tangent or stop if blocked head-on
    if (this.forwardObstacleDist <= 1.65) {
      if (this.forwardObstacleNormal && Vector3.lengthSquared(this.forwardObstacleNormal) > 0.001) {
        const n = Vector3.normalize(this.forwardObstacleNormal)
        const intoWall = Vector3.dot(moveDir, n)
        if (intoWall < 0) {
          moveDir = Vector3.subtract(moveDir, Vector3.scale(n, intoWall))
          const slideLen = Vector3.length(moveDir)
          if (slideLen < 0.05) {
            return
          }
          moveDir = Vector3.scale(moveDir, 1 / slideLen)
        }
      } else {
        return
      }
    }

    const step = Math.min(followSpeed * dt, currentDist - BOSS_CONFIG.minSeparation)
    transform.position = this.clampToArena(
      transform.position.x + moveDir.x * step,
      transform.position.z + moveDir.z * step
    )
  }

  private updateGroundDrop(dt: number): void {
    const transform = Transform.getMutable(this.entity)
    const targetY = this.detectedGroundY + BOSS_CONFIG.groundFootOffset
    if (!this.hasLanded) {
      this.verticalVelocity -= BOSS_CONFIG.dropGravity * dt
      const nextY = transform.position.y + this.verticalVelocity * dt
      if (nextY <= targetY) {
        transform.position = Vector3.create(transform.position.x, targetY, transform.position.z)
        this.verticalVelocity = 0
        this.hasLanded = true
      } else {
        transform.position = Vector3.create(transform.position.x, nextY, transform.position.z)
      }
      return
    }

    // Keep grounded on the detected battlefield surface with foot offset
    if (Math.abs(transform.position.y - targetY) > 0.01) {
      transform.position = Vector3.create(transform.position.x, targetY, transform.position.z)
    }
  }

  private clampToArena(x: number, z: number): Vector3 {
    const y = this.hasLanded
      ? this.detectedGroundY + BOSS_CONFIG.groundFootOffset
      : Transform.get(this.entity).position.y
    return Vector3.create(
      Math.max(ARENA_CONFIG.minX, Math.min(ARENA_CONFIG.maxX, x)),
      y,
      Math.max(ARENA_CONFIG.minZ, Math.min(ARENA_CONFIG.maxZ, z))
    )
  }

  private facePlayer(playerPos: Vector3, dt: number): void {
    const transform = Transform.getMutable(this.entity)
    const dx = playerPos.x - transform.position.x
    const dz = playerPos.z - transform.position.z
    if (dx * dx + dz * dz < 0.02) {
      return
    }

    const targetYawDeg = (Math.atan2(dx, dz) * 180) / Math.PI
    const targetRot = Quaternion.fromEulerDegrees(0, targetYawDeg, 0)
    const t = Math.min(1, dt * 8)
    transform.rotation = Quaternion.slerp(transform.rotation, targetRot, t)
  }

  private distanceXZ(a: Vector3, b: Vector3): number {
    const dx = a.x - b.x
    const dz = a.z - b.z
    return Math.sqrt(dx * dx + dz * dz)
  }
}
