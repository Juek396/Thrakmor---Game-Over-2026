import ReactEcs, { ReactEcsRenderer } from '@dcl/sdk/react-ecs'
import { BattleManager } from './battleManager'
import { SelectableWeapon } from './types'
import { GameUI } from './ui'

const battleManager = new BattleManager()

ReactEcsRenderer.setUiRenderer(() =>
  ReactEcs.createElement(GameUI, {
    getState: () => battleManager.getState(),
    getBossHealthImage: () => battleManager.getBossHealthImage(),
    getHeroHealthImage: () => battleManager.getHeroHealthImage(),
    getAnnouncement: () => battleManager.getAnnouncement(),
    getSelectedWeapon: () => battleManager.getSelectedWeapon(),
    onBeginFight: () => battleManager.startFight(),
    onSelectWeapon: (weapon: SelectableWeapon) => battleManager.selectWeapon(weapon),
    onRetry: () => battleManager.retry(),
    onPlayAgain: () => battleManager.playAgain()
  })
)
