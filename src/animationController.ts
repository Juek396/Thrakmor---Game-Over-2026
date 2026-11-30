import { Animator, Entity } from '@dcl/sdk/ecs'
import { BossAnimationClip } from './types'

export class AnimationController {
  private bossEntity: Entity | null = null
  private currentBossClip: BossAnimationClip | null = null
  private bossDeathLocked: boolean = false

  public registerBoss(bossEntity: Entity): void {
    this.bossEntity = bossEntity
    Animator.create(this.bossEntity, {
      states: [
        { clip: 'Walk', playing: false, loop: true, shouldReset: false },
        { clip: 'Attack', playing: false, loop: false, shouldReset: true },
        { clip: 'Special_Attack', playing: false, loop: false, shouldReset: true },
        { clip: 'Hit', playing: false, loop: false, shouldReset: true },
        { clip: 'Die', playing: false, loop: false, shouldReset: true },
        { clip: 'Talk', playing: false, loop: true, shouldReset: true }
      ]
    })
  }

  public playBossClip(clip: BossAnimationClip, forceRestart: boolean = false, speed: number = 1.0): void {
    if (this.bossEntity === null) return
    if (this.bossDeathLocked && clip !== 'Die') return

    const clipState = Animator.getClipOrNull(this.bossEntity, clip)
    if (!clipState) return

    if (clip === 'Die') {
      this.bossDeathLocked = true
    }

    clipState.speed = speed

    if (!forceRestart && this.currentBossClip === clip && clip === 'Walk') {
      return
    }

    this.currentBossClip = clip
    Animator.playSingleAnimation(this.bossEntity, clip, forceRestart || clip !== 'Walk')
  }

  public stopBossAnimations(): void {
    if (this.bossEntity === null || this.bossDeathLocked) return
    this.currentBossClip = null
    Animator.stopAllAnimations(this.bossEntity, true)
  }

  public reset(): void {
    this.bossDeathLocked = false
    this.currentBossClip = null
    if (this.bossEntity !== null) {
      Animator.stopAllAnimations(this.bossEntity, true)
    }
  }
}
