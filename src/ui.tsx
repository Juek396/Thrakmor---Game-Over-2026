import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { CombatAnnouncement, GameState, HUD_ASSETS, SelectableWeapon } from './types'

export interface GameUIProps {
  getState: () => GameState
  getBossHealthImage: () => string
  getHeroHealthImage: () => string
  getAnnouncement: () => CombatAnnouncement
  getSelectedWeapon: () => SelectableWeapon
  onBeginFight: () => void
  onSelectWeapon: (weapon: SelectableWeapon) => void
  onRetry: () => void
  onPlayAgain: () => void
}

const WEAPON_CARDS: readonly { weapon: SelectableWeapon; image: string }[] = [
  { weapon: 'AXE', image: HUD_ASSETS.axeCard },
  { weapon: 'SWORD', image: HUD_ASSETS.swordCard },
  { weapon: 'KNIFE', image: HUD_ASSETS.knifeCard }
]

const ANNOUNCEMENT_TEXTURES: Record<Exclude<CombatAnnouncement, null>, string> = {
  brutal: HUD_ASSETS.brutal,
  Smash: HUD_ASSETS.smash,
  Devastate: HUD_ASSETS.devastate
}

export function GameUI(props: GameUIProps) {
  const state = props.getState()
  const bossImage = props.getBossHealthImage()
  const heroImage = props.getHeroHealthImage()
  const announcement = props.getAnnouncement()

  const isIntro = state === GameState.INTRO
  const isWeaponSelect = state === GameState.WEAPON_SELECT
  const isBossIntro = state === GameState.BOSS_INTRO
  const isVictory = state === GameState.VICTORY
  const isDefeat = state === GameState.DEFEAT
  const isBattleActive = !isIntro && !isWeaponSelect && !isBossIntro && !isVictory && !isDefeat

  return (
    <UiEntity
      uiTransform={{
        width: '100%',
        height: '100%',
        positionType: 'absolute',
        position: { top: 0, left: 0 }
      }}
    >
      {/* Top-Center: Boss Health Bar (1376x94 aspect ratio -> 688x47) */}
      <UiEntity
        uiTransform={{
          positionType: 'absolute',
          position: { top: 20, left: '50%' },
          margin: { left: -344 },
          width: 688,
          height: 47
        }}
        uiBackground={{
          textureMode: 'stretch',
          texture: { src: bossImage }
        }}
      />

      {/* Upper-Center Combat Announcement (3061x1312 aspect ratio -> 350x150) */}
      {isBattleActive && announcement !== null && (
        <UiEntity
          uiTransform={{
            positionType: 'absolute',
            position: { top: 82, left: '50%' },
            margin: { left: -175 },
            width: 350,
            height: 150
          }}
          uiBackground={{
            textureMode: 'stretch',
            texture: { src: ANNOUNCEMENT_TEXTURES[announcement] }
          }}
        />
      )}

      {/* Bottom-Left: Hero Health Bar (803x118 aspect ratio -> 320x47) */}
      <UiEntity
        uiTransform={{
          positionType: 'absolute',
          position: { bottom: 24, left: 24 },
          width: 320,
          height: 47
        }}
        uiBackground={{
          textureMode: 'stretch',
          texture: { src: heroImage }
        }}
      />

      {/* Bottom-Right: Attack Controls Hint during active battle */}
      {isBattleActive && (
        <UiEntity
          uiTransform={{
            positionType: 'absolute',
            position: { bottom: 24, right: 24 },
            width: 240,
            height: 42,
            justifyContent: 'center',
            alignItems: 'center'
          }}
          uiBackground={{
            color: Color4.create(0.06, 0.06, 0.1, 0.72)
          }}
        >
          <UiEntity
            uiText={{
              value: 'Right Click / E - Throw Axe',
              fontSize: 15,
              color: Color4.create(0.95, 0.92, 0.82, 1),
              textAlign: 'middle-center'
            }}
            uiTransform={{ width: '100%', height: '100%' }}
          />
        </UiEntity>
      )}

      {/* INTRO SCREEN: Start_UI.png (1376x768 -> 688x384) + Click_To_Begin.png (349x84 native) */}
      {isIntro && (
        <UiEntity
          uiTransform={{
            positionType: 'absolute',
            position: { top: 0, left: 0 },
            width: '100%',
            height: '100%',
            justifyContent: 'center',
            alignItems: 'center',
            flexDirection: 'column'
          }}
          uiBackground={{
            color: Color4.create(0.03, 0.02, 0.05, 0.52)
          }}
          onMouseDown={props.onBeginFight}
        >
          <UiEntity
            uiTransform={{
              width: 688,
              height: 384,
              margin: { bottom: 18 }
            }}
            uiBackground={{
              textureMode: 'stretch',
              texture: { src: HUD_ASSETS.startUi }
            }}
            onMouseDown={props.onBeginFight}
          />
          <UiEntity
            uiTransform={{
              width: 349,
              height: 84,
              margin: { bottom: 14 }
            }}
            uiBackground={{
              textureMode: 'stretch',
              texture: { src: HUD_ASSETS.clickToBegin }
            }}
            onMouseDown={props.onBeginFight}
          />
          <UiEntity
            uiTransform={{
              width: 560,
              height: 36,
              justifyContent: 'center',
              alignItems: 'center'
            }}
            uiBackground={{
              color: Color4.create(0.05, 0.04, 0.08, 0.72)
            }}
          >
            <UiEntity
              uiText={{
                value: 'Use headphones and turn up your volume for the best experience.',
                fontSize: 15,
                color: Color4.create(0.92, 0.9, 0.85, 1),
                textAlign: 'middle-center'
              }}
              uiTransform={{ width: '100%', height: '100%' }}
            />
          </UiEntity>
        </UiEntity>
      )}

      {/* WEAPON SELECTION SCREEN: Axe.png, Sword.png, Knife.png (438x584 -> 220x293) */}
      {isWeaponSelect && (
        <UiEntity
          uiTransform={{
            positionType: 'absolute',
            position: { top: 0, left: 0 },
            width: '100%',
            height: '100%',
            justifyContent: 'center',
            alignItems: 'center',
            flexDirection: 'column'
          }}
          uiBackground={{
            color: Color4.create(0.03, 0.02, 0.06, 0.72)
          }}
        >
          <UiEntity
            uiTransform={{
              width: 320,
              height: 180,
              margin: { bottom: 16 }
            }}
            uiBackground={{
              textureMode: 'stretch',
              texture: { src: HUD_ASSETS.chooseWeapon }
            }}
          />
          <UiEntity
            uiTransform={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center'
            }}
          >
            {WEAPON_CARDS.map((card) => {
              const isSelected = props.getSelectedWeapon() === card.weapon
              return (
                <UiEntity
                  key={card.weapon}
                  uiTransform={{
                    width: 236,
                    height: 309,
                    margin: { left: 16, right: 16 },
                    justifyContent: 'center',
                    alignItems: 'center'
                  }}
                  uiBackground={{
                    color: isSelected
                      ? Color4.create(1, 0.8, 0.2, 0.95)
                      : Color4.create(0.22, 0.2, 0.28, 0.85)
                  }}
                  onMouseDown={() => props.onSelectWeapon(card.weapon)}
                >
                  <UiEntity
                    uiTransform={{
                      width: 220,
                      height: 293
                    }}
                    uiBackground={{
                      textureMode: 'stretch',
                      texture: { src: card.image }
                    }}
                    onMouseDown={() => props.onSelectWeapon(card.weapon)}
                  />
                </UiEntity>
              )
            })}
          </UiEntity>
        </UiEntity>
      )}

      {/* VICTORY SCREEN: Victory.png (2720x841 -> 640x198) + Play.png (1268x398 -> 280x88) */}
      {isVictory && (
        <UiEntity
          uiTransform={{
            positionType: 'absolute',
            position: { top: 0, left: 0 },
            width: '100%',
            height: '100%',
            justifyContent: 'center',
            alignItems: 'center',
            flexDirection: 'column'
          }}
          uiBackground={{
            color: Color4.create(0.02, 0.05, 0.03, 0.58)
          }}
        >
          <UiEntity
            uiTransform={{
              width: 640,
              height: 198,
              margin: { bottom: 24 }
            }}
            uiBackground={{
              textureMode: 'stretch',
              texture: { src: HUD_ASSETS.victory }
            }}
          />
          <UiEntity
            uiTransform={{
              width: 280,
              height: 88
            }}
            uiBackground={{
              textureMode: 'stretch',
              texture: { src: HUD_ASSETS.play }
            }}
            onMouseDown={props.onPlayAgain}
          />
        </UiEntity>
      )}

      {/* DEFEAT SCREEN: Loose.png (2720x863 -> 640x203) + Retry.png (1266x428 -> 280x95) */}
      {isDefeat && (
        <UiEntity
          uiTransform={{
            positionType: 'absolute',
            position: { top: 0, left: 0 },
            width: '100%',
            height: '100%',
            justifyContent: 'center',
            alignItems: 'center',
            flexDirection: 'column'
          }}
          uiBackground={{
            color: Color4.create(0.06, 0.01, 0.01, 0.64)
          }}
        >
          <UiEntity
            uiTransform={{
              width: 640,
              height: 203,
              margin: { bottom: 24 }
            }}
            uiBackground={{
              textureMode: 'stretch',
              texture: { src: HUD_ASSETS.lose }
            }}
          />
          <UiEntity
            uiTransform={{
              width: 280,
              height: 95
            }}
            uiBackground={{
              textureMode: 'stretch',
              texture: { src: HUD_ASSETS.retry }
            }}
            onMouseDown={props.onRetry}
          />
        </UiEntity>
      )}
    </UiEntity>
  )
}
