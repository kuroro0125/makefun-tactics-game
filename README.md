# CINDERBANNER — turn-based tactics on the ash coast

![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)
![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kuroro0125/makefun-tactics-game/rank.svg)
![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kuroro0125/makefun-tactics-game/reward.svg)

Entered in the make.fun bounty [Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

**Scope inventory:** Ember Standard lord aura (+10 hit/avoid within 3
tiles, ring drawn on the board) · 14 campaign missions in 4 chapters +
skirmish mode ·
10 unit classes (+ promoted forms) · 16 weapons · 10 signature skills ·
9 terrain types · 5 objective types (rout, defeat the boss, defend, seize,
escape) · weapon triangle · damage forecast with counter/doubling ·
danger-zone (threat) overlay · zone of control · line of sight ·
enemy AI that focus-fires, holds forts, heals and guards · EXP, level-ups
with growth rolls, promotion · shop and gold · permadeath/casual toggle ·
difficulty tiers · war ledger (records, fallen memorial, achievements) ·
saved campaign in localStorage · procedural WebAudio · keyboard, mouse
and touch · engineered `?shot=` scenes · `?selftest=1` logic suite.

## The game

You command the Cinderbanner, a mercenary company carrying the last
ember-standard across a drowned, ash-grey coast. Each battle is a grid:
move along real paths through forest, hills, forts and villages, check the
forecast before you commit, mind the red danger zone, and keep your
bannerlord standing — if she falls, the standard falls with her. Between
missions, spend gold in the shop, promote veterans, and read the war
ledger: every victory, every name you lost.

## Controls

- Mouse / touch: select a unit, click a blue tile to move, then Attack,
  Heal, Wait, or Cancel to take the move back. Click a red-marked enemy
  to see the forecast, confirm to fight.
- Keyboard: arrows or WASD move the cursor, Enter/Space selects and
  confirms, Esc cancels, **E** ends the turn, **D** toggles the danger
  zone, **M** mutes.
- Click during the enemy phase to fast-forward it.

## Rules worth knowing

- Weapon triangle: sword beats axe, axe beats lance, lance beats sword
  (±15 hit, ±1 damage).
- Bows strike at range 2 (longbows 2–3) and cannot counter adjacent foes.
- A speed advantage of 4+ strikes twice; brave weapons strike twice more.
- Forest and walls block line of sight for ranged attacks; you can shoot
  out of a forest, not through one. Hit chance uses true-hit (the average
  of two rolls), and the forecast numbers are the exact numbers resolution
  uses.
- Entering a tile beside an enemy ends movement there (zone of control);
  fliers ignore terrain cost and zone of control but not walls.
- Forts and villages restore HP each turn. Permadeath is on by default;
  switch to casual on the title screen if you prefer.

## Running

Open `game/index.html` in a desktop browser — static files, no network,
no build step. `main.ts` (Node 22) is the make.fun hand-in program: it
copies `game/` and `screenshots/` to the output directory and writes the
dossier with `vendor/makefun-game.ts`.

MIT licensed. Original names, art (procedural canvas), and sounds
(procedural WebAudio) throughout.
