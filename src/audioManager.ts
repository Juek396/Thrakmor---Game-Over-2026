import { AudioEvent, AudioSource, Entity, MediaState, Transform, engine } from '@dcl/sdk/ecs'
import { ARENA_CONFIG, AUDIO_ASSETS, AUDIO_CONFIG, CombatAnnouncement } from './types'

interface SpeechTracker {
  lastEventTimestamp: number
  hasStartedPlaying: boolean
  isCurrentlyPlaying: boolean
  totalElapsed: number
  playingElapsed: number
}

function createTracker(entity: Entity): SpeechTracker {
  let maxTs = -1
  for (const ev of AudioEvent.get(entity)) {
    if (ev.timestamp > maxTs) {
      maxTs = ev.timestamp
    }
  }
  return {
    lastEventTimestamp: maxTs,
    hasStartedPlaying: false,
    isCurrentlyPlaying: false,
    totalElapsed: 0,
    playingElapsed: 0
  }
}

export class AudioManager {
  private readonly bgEntity: Entity
  private readonly speechEntity: Entity
  private readonly dieSpeechEntity: Entity
  private readonly playerAttackEntity: Entity
  private readonly bossAttackEntity: Entity
  private readonly brutalEntity: Entity
  private readonly devastateEntity: Entity
  private readonly smashEntity: Entity
  private readonly thunderEntity: Entity
  private readonly victoryAnthemEntity: Entity
  private readonly defeatEntity: Entity

  private bgPlaying: boolean = false
  private bossSpeechTracker: SpeechTracker
  private dieSpeechTracker: SpeechTracker

  constructor() {
    this.bgEntity = this.createAudioEntity(AUDIO_ASSETS.bg, AUDIO_CONFIG.bgVolume, true)
    this.speechEntity = this.createAudioEntity(AUDIO_ASSETS.bossSpeech, 1.0, false)
    this.dieSpeechEntity = this.createAudioEntity(AUDIO_ASSETS.dieSpeech, 1.0, false)
    this.playerAttackEntity = this.createAudioEntity(AUDIO_ASSETS.playerAttack, 0.9, false)
    this.bossAttackEntity = this.createAudioEntity(AUDIO_ASSETS.bossAttack, 0.95, false)
    this.brutalEntity = this.createAudioEntity(AUDIO_ASSETS.brutal, 0.95, false)
    this.devastateEntity = this.createAudioEntity(AUDIO_ASSETS.devastate, 0.95, false)
    this.smashEntity = this.createAudioEntity(AUDIO_ASSETS.smash, 0.95, false)
    this.thunderEntity = this.createAudioEntity(AUDIO_ASSETS.thunder, 1.0, false)
    this.victoryAnthemEntity = this.createAudioEntity(AUDIO_ASSETS.victoryAnthem, 0.9, false)
    this.defeatEntity = this.createAudioEntity(AUDIO_ASSETS.youLose, 1.0, false)

    this.bossSpeechTracker = createTracker(this.speechEntity)
    this.dieSpeechTracker = createTracker(this.dieSpeechEntity)
  }

  public playBossSpeech(): void {
    this.bossSpeechTracker = createTracker(this.speechEntity)
    this.playOneShot(this.speechEntity, AUDIO_ASSETS.bossSpeech)
  }

  public stopBossSpeech(): void {
    AudioSource.stopSound(this.speechEntity, true)
    this.bossSpeechTracker = createTracker(this.speechEntity)
  }

  public updateAndCheckSpeechFinished(dt: number): boolean {
    return this.updateTrackerAndCheckFinished(
      this.speechEntity,
      this.bossSpeechTracker,
      dt,
      AUDIO_CONFIG.bossSpeechDurationSec
    )
  }

  public playDieSpeech(): void {
    this.stopBackgroundMusic()
    this.dieSpeechTracker = createTracker(this.dieSpeechEntity)
    this.playOneShot(this.dieSpeechEntity, AUDIO_ASSETS.dieSpeech)
  }

  public stopDieSpeech(): void {
    AudioSource.stopSound(this.dieSpeechEntity, true)
    this.dieSpeechTracker = createTracker(this.dieSpeechEntity)
  }

  public updateAndCheckDieSpeechFinished(dt: number): boolean {
    return this.updateTrackerAndCheckFinished(
      this.dieSpeechEntity,
      this.dieSpeechTracker,
      dt,
      AUDIO_CONFIG.dieSpeechDurationSec
    )
  }

  public startBackgroundMusic(): void {
    if (this.bgPlaying) {
      return
    }
    this.bgPlaying = true
    const audio = AudioSource.getMutable(this.bgEntity)
    audio.volume = AUDIO_CONFIG.bgVolume
    AudioSource.playSound(this.bgEntity, AUDIO_ASSETS.bg, true)
  }

  public stopBackgroundMusic(): void {
    if (!this.bgPlaying) {
      return
    }
    this.bgPlaying = false
    AudioSource.stopSound(this.bgEntity, true)
  }

  public playPlayerAttack(): void {
    this.playOneShot(this.playerAttackEntity, AUDIO_ASSETS.playerAttack)
  }

  public playBossAttack(): void {
    this.playOneShot(this.bossAttackEntity, AUDIO_ASSETS.bossAttack)
  }

  public playThunder(): void {
    this.playOneShot(this.thunderEntity, AUDIO_ASSETS.thunder)
  }

  public playAnnouncement(announcement: Exclude<CombatAnnouncement, null>): void {
    if (announcement === 'brutal') {
      this.playOneShot(this.brutalEntity, AUDIO_ASSETS.brutal)
    } else if (announcement === 'Devastate') {
      this.playOneShot(this.devastateEntity, AUDIO_ASSETS.devastate)
    } else if (announcement === 'Smash') {
      this.playOneShot(this.smashEntity, AUDIO_ASSETS.smash)
    }
  }

  public playVictoryAnthem(): void {
    this.stopBackgroundMusic()
    this.playOneShot(this.victoryAnthemEntity, AUDIO_ASSETS.victoryAnthem)
  }

  public playDefeat(): void {
    this.stopBackgroundMusic()
    this.playOneShot(this.defeatEntity, AUDIO_ASSETS.youLose)
  }

  public stopAll(): void {
    this.stopBackgroundMusic()
    this.stopBossSpeech()
    this.stopDieSpeech()
    for (const entity of [
      this.playerAttackEntity,
      this.bossAttackEntity,
      this.brutalEntity,
      this.devastateEntity,
      this.smashEntity,
      this.thunderEntity,
      this.victoryAnthemEntity,
      this.defeatEntity
    ]) {
      AudioSource.stopSound(entity, true)
    }
  }

  private createAudioEntity(audioClipUrl: string, volume: number, loop: boolean): Entity {
    const entity = engine.addEntity()
    Transform.create(entity, {
      position: { ...ARENA_CONFIG.arenaCenter }
    })
    AudioSource.create(entity, {
      audioClipUrl,
      volume,
      loop,
      playing: false,
      global: true
    })
    return entity
  }

  private playOneShot(entity: Entity, audioClipUrl: string): void {
    AudioSource.stopSound(entity, true)
    AudioSource.playSound(entity, audioClipUrl, true)
  }

  private updateTrackerAndCheckFinished(
    entity: Entity,
    tracker: SpeechTracker,
    dt: number,
    clipDurationSec: number
  ): boolean {
    tracker.totalElapsed += dt

    // Only process AudioEvent entries emitted AFTER this speech started
    for (const ev of AudioEvent.get(entity)) {
      if (ev.timestamp <= tracker.lastEventTimestamp) {
        continue
      }
      tracker.lastEventTimestamp = ev.timestamp

      if (ev.state === MediaState.MS_ERROR) {
        return true
      }

      if (ev.state === MediaState.MS_PLAYING) {
        tracker.hasStartedPlaying = true
        tracker.isCurrentlyPlaying = true
      } else if (
        ev.state === MediaState.MS_NONE ||
        ev.state === MediaState.MS_READY ||
        ev.state === MediaState.MS_PAUSED ||
        ev.state === MediaState.MS_BUFFERING
      ) {
        tracker.isCurrentlyPlaying = false
        // Only treat stop/ready as finished if the clip actually played near its full duration
        if (
          tracker.hasStartedPlaying &&
          tracker.playingElapsed >= clipDurationSec * 0.9
        ) {
          return true
        }
      }
    }

    if (tracker.isCurrentlyPlaying) {
      tracker.playingElapsed += dt
    }

    // If MS_PLAYING ran for the full measured duration, speech is complete
    if (tracker.hasStartedPlaying && tracker.playingElapsed >= clipDurationSec) {
      return true
    }

    // Hard safety cap (clip duration + CDN loading allowance) so muted/headless clients never hang
    return tracker.totalElapsed >= clipDurationSec + AUDIO_CONFIG.speechMaxWaitAllowanceSec
  }
}
