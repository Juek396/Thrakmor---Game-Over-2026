# Final Boss – The Ultimate Battle

*Created for Game Over 2026 – Decentraland Game Jam.*

## Play Online

**Final Boss** is deployed live in Decentraland! Visitors can simply visit the link below and start playing immediately—no local setup required:

👉 **[Play Final Boss in Decentraland](https://decentraland.org/events?world=juek396.dcl.eth)**

---

## Game Description

**Final Boss** is a 5-minute boss fight experience built on Decentraland SDK 7.

Enter an ancient battlefield and face a powerful monster in an intense survival battle. Choose your weapon, learn the boss's attack patterns, dodge incoming attacks, and deal enough damage to defeat the monster before it defeats you.

Your goal is simple: **survive the battle and defeat the Final Boss.**

---

## Previewing the Scene Locally

If you want to run or modify the project locally:

### Option 1: Decentraland Editor (Visual Studio Code)
1. Download or clone this repository.
2. Install the [Decentraland Editor](https://docs.decentraland.org/creator/development-guide/sdk7/editor/) extension in Visual Studio Code.
3. Open a Visual Studio Code window directly on this scene's root folder (not on the root folder of the whole repo if nested).
4. Open the **Decentraland Editor** tab and press **Run Scene**.

### Option 2: Command Line
Inside this scene's root directory, run:

```bash
npm install
npm run start
```

---

## The Story

An ancient monster stands in the middle of a forgotten battlefield. It has awakened, and its power threatens anyone who dares to challenge it.

You enter the arena as the challenger. Before the battle begins, you must choose your weapon. The monster then introduces itself, and the fight begins.

There is no easy way out. You must use your skills, timing, and strategy to survive.

---

## Choose Your Weapon

Before entering the fight, choose one of three weapons to define your fighting style:

- **Axe:** A powerful throwing weapon. Aim at the boss and throw the axe to deal damage. The axe returns automatically after the throw.
- **Sword:** A close-combat weapon for attacking the boss.
- **Knife:** A lightweight weapon for quick attacks.

---

## Gameplay

The game is designed as a short, approximately 5-minute boss fight. Once you select your weapon, the boss appears and delivers its introduction. When the speech ends, the battle begins.

### During the Fight
- Move around the battlefield to avoid attacks.
- Aim and attack the boss using your selected weapon.
- Watch the boss's movements and react to its attacks.
- Avoid getting hit by normal and special attacks.
- Keep track of your health and the boss's health.
- Find opportunities to attack when the boss is vulnerable (**the boss cannot be damaged during its attack animations**).

The boss has multiple attack animations and becomes more aggressive as its health decreases.

---

## The Boss

The ancient monster is the main challenge of the game and features dynamic combat behaviors:

- **Normal Attack:** The boss attacks the player when they are within its attack range.
- **Special Attack:** A stronger attack that makes the battle significantly more dangerous.
- **Movement:** The boss moves around the battlefield and actively approaches the player.
- **Damage Reaction:** The boss reacts when successfully hit during vulnerable windows.
- **Increasing Aggression:** As its health decreases, its attack speed and special-attack frequency increase.

---

## Rage Mode – Unlock the Hammer

The battle becomes more intense when your health drops **below 50%**. At this point, you enter **Rage Mode**:

- Your current weapon is replaced with a powerful **Hammer**.
- A thunder effect announces the transformation.
- Your character performs an excited jump animation.
- Hammer attacks deal **3 times** the normal damage.

Rage Mode gives you a final opportunity to turn the battle around.

---

## Health and Combat

Both the player and the boss have health indicators:

- Successful attacks reduce the boss's health.
- Boss attacks reduce the player's health.
- Avoiding damage is just as important as attacking.
- The boss becomes more aggressive as it gets weaker.

Keep an eye on both health bars—one mistake can end the fight.

---

## Victory & Game Over

- **Victory:** When the boss's health reaches zero, the monster is defeated. The boss performs its death animation and delivers its final speech. After the speech finishes, the victory screen appears with a victory anthem.
- **Game Over:** If the player's health reaches zero before the boss is defeated, the player loses the battle. The defeat screen appears, and the player can try again.

---

## Controls

| Key / Input | Action |
| :--- | :--- |
| **W / A / S / D** | Move the player |
| **Mouse** | Aim |
| **Left Click** *(or primary attack input)* | Attack with the selected weapon |
| **E** | Throw the axe *(when using the Axe weapon)* |

---

## The Experience

**Final Boss** is designed to deliver a complete boss-fight experience in a short session. It combines weapon selection, character animations, enemy AI, combat, special attacks, a rage transformation, sound effects, background music, and victory and defeat sequences.

*Choose your weapon. Enter the battlefield. Survive the monster's attacks. You have five minutes. Defeat the Final Boss!*
