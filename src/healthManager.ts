import { HEALTH_CONFIG } from './types'

export interface HitResult {
  healthChanged: boolean
  isDead: boolean
  newHealth: number
}

const HERO_HEALTH_IMAGES: Record<number, string> = {
  0: 'assets/UI/Hero_Health/0.png',
  20: 'assets/UI/Hero_Health/20.png',
  40: 'assets/UI/Hero_Health/40.png',
  60: 'assets/UI/Hero_Health/60.png',
  80: 'assets/UI/Hero_Health/80.png',
  100: 'assets/UI/Hero_Health/100.png'
}

const MONSTER_HEALTH_IMAGES: Record<number, string> = {}
for (let hp = HEALTH_CONFIG.minHealth; hp <= HEALTH_CONFIG.maxHealth; hp += HEALTH_CONFIG.bossDamageStep) {
  MONSTER_HEALTH_IMAGES[hp] = `assets/UI/Monster_Health/${hp}.png`
}

export class HealthManager {
  private heroHealth: number = HEALTH_CONFIG.maxHealth
  private bossHealth: number = HEALTH_CONFIG.maxHealth
  private heroHitCount: number = 0
  private bossHitCount: number = 0

  public getHeroHealth(): number {
    return this.heroHealth
  }

  public getBossHealth(): number {
    return this.bossHealth
  }

  public getHeroHitCount(): number {
    return this.heroHitCount
  }

  public getBossHitCount(): number {
    return this.bossHitCount
  }

  /**
   * Registers one successful boss attack against the hero.
   * Every 2 boss hits reduce hero health by 20, clamped to [0, 100].
   */
  public registerHeroHit(): HitResult {
    if (this.heroHealth <= HEALTH_CONFIG.minHealth) {
      return { healthChanged: false, isDead: true, newHealth: HEALTH_CONFIG.minHealth }
    }

    this.heroHitCount += 1
    let healthChanged = false

    if (this.heroHitCount >= HEALTH_CONFIG.bossHitsPerStep) {
      this.heroHitCount = 0
      const next = Math.max(HEALTH_CONFIG.minHealth, this.heroHealth - HEALTH_CONFIG.heroDamageStep)
      if (next !== this.heroHealth) {
        this.heroHealth = next
        healthChanged = true
      }
    }

    return {
      healthChanged,
      isDead: this.heroHealth <= HEALTH_CONFIG.minHealth,
      newHealth: this.heroHealth
    }
  }

  /**
   * Registers one successful player attack against the boss.
   * Normal damage = 2.5 HP per hit (every 2 hits = -5 HP).
   * Hammer Rage Mode (damageMultiplier = 3) = 7.5 HP per hit.
   */
  public registerBossHit(damageMultiplier: number = 1.0): HitResult {
    if (this.bossHealth <= HEALTH_CONFIG.minHealth) {
      return { healthChanged: false, isDead: true, newHealth: HEALTH_CONFIG.minHealth }
    }

    const prevDisplayedStep = this.getBossDisplayStep()
    let healthChanged = false

    if (damageMultiplier === 1.0) {
      this.bossHitCount += 1
      if (this.bossHitCount >= HEALTH_CONFIG.playerHitsPerStep) {
        this.bossHitCount = 0
        const next = Math.max(HEALTH_CONFIG.minHealth, this.bossHealth - HEALTH_CONFIG.bossDamageStep)
        if (next !== this.bossHealth) {
          this.bossHealth = next
          healthChanged = true
        }
      }
    } else {
      const damagePerHit = (HEALTH_CONFIG.bossDamageStep / HEALTH_CONFIG.playerHitsPerStep) * damageMultiplier
      const next = Math.max(HEALTH_CONFIG.minHealth, this.bossHealth - damagePerHit)
      if (next !== this.bossHealth) {
        this.bossHealth = next
        healthChanged = this.getBossDisplayStep() !== prevDisplayedStep || this.bossHealth <= HEALTH_CONFIG.minHealth
      }
    }

    return {
      healthChanged,
      isDead: this.bossHealth <= HEALTH_CONFIG.minHealth,
      newHealth: this.bossHealth
    }
  }

  public getHeroHealthImage(): string {
    const step = this.clampStep(this.heroHealth, HEALTH_CONFIG.heroDamageStep)
    return HERO_HEALTH_IMAGES[step] ?? HERO_HEALTH_IMAGES[HEALTH_CONFIG.maxHealth]
  }

  public getBossHealthImage(): string {
    const step = this.getBossDisplayStep()
    return MONSTER_HEALTH_IMAGES[step] ?? MONSTER_HEALTH_IMAGES[HEALTH_CONFIG.maxHealth]
  }

  private getBossDisplayStep(): number {
    if (this.bossHealth <= HEALTH_CONFIG.minHealth) {
      return HEALTH_CONFIG.minHealth
    }
    const step = Math.ceil(this.bossHealth / HEALTH_CONFIG.bossDamageStep) * HEALTH_CONFIG.bossDamageStep
    return Math.min(HEALTH_CONFIG.maxHealth, Math.max(HEALTH_CONFIG.bossDamageStep, step))
  }

  public reset(): void {
    this.heroHealth = HEALTH_CONFIG.maxHealth
    this.bossHealth = HEALTH_CONFIG.maxHealth
    this.heroHitCount = 0
    this.bossHitCount = 0
  }

  private clampStep(value: number, step: number): number {
    const clamped = Math.max(HEALTH_CONFIG.minHealth, Math.min(HEALTH_CONFIG.maxHealth, value))
    return Math.round(clamped / step) * step
  }
}
