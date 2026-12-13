// selftest.js — headless verification of data + systems, incl. full
// simulated battles (both sides driven by the same AI planner). Pure, no DOM.

import { makeRng, hashSeed } from './rng.js';
import {
  key, moveRange, pathTo, lineOfSight, attackTiles, targetsFrom, threatTiles,
  tileCost, standardAura,
} from './grid.js';
import {
  triangleBonus, forecast, resolveCombat, healAmount, canHealTarget,
  expectedDamage,
} from './combat.js';
import { planUnit } from './ai.js';
import {
  createUnit, expGain, expForHeal, gainExp, canPromote, promote, rosterPower,
} from './progression.js';
import { checkObjective, objectiveText } from './objectives.js';
import { defaultSave, loadSave, SAVE_KEY } from './save.js';
import { TERRAIN_BY_CHAR } from '../data/terrain.js';
import { CLASSES } from '../data/classes.js';
import { WEAPONS } from '../data/weapons.js';
import { SKILLS } from '../data/skills.js';
import { MISSIONS } from '../data/missions.js';
import { ROSTER_SEED } from '../data/names.js';
import { ITEMS } from '../data/items.js';
import { WEAPON_BY_ID } from '../data/weapons.js';

function mapFromRows(rows) {
  const h = rows.length;
  const w = rows[0].length;
  const tiles = [];
  for (const row of rows) {
    for (const ch of row) tiles.push(TERRAIN_BY_CHAR[ch] || 'plain');
  }
  return { w, h, tiles };
}

function plainMap(w, h) {
  return { w, h, tiles: new Array(w * h).fill('plain') };
}

function weaponOfType(type, special) {
  return WEAPONS.find(
    (w) => w.type === type && (special === undefined || w.special === special),
  ) || WEAPONS.find((w) => w.type === type);
}

/** Create a unit then pin exact stats/hp so tests are data-independent. */
function makeUnit(classId, side, x, y, weapon, opts) {
  const o = opts || {};
  const unit = createUnit({
    classId,
    side,
    x,
    y,
    level: o.level || 5,
    name: o.name || classId + '-' + side,
    weaponId: weapon ? weapon.id : undefined,
    ai: o.ai || 'aggressive',
    boss: !!o.boss,
  }, makeRng('selftest-unit'));
  if (o.stats) Object.assign(unit.stats, o.stats);
  if (o.hp != null) {
    unit.maxHp = o.maxHp != null ? o.maxHp : o.hp;
    unit.hp = o.hp;
  }
  if (o.skillId !== undefined) unit.skillId = o.skillId;
  return unit;
}

function assert(cond, message) {
  if (!cond) throw new Error(message || 'assertion failed');
  return true;
}

/** Drive a whole battle with planUnit on both sides. Returns result|null. */
function simulateBattle(map, units, mission, maxTurns, seed) {
  const rng = makeRng(seed);
  for (let turn = 1; turn <= maxTurns; turn++) {
    for (const side of ['player', 'enemy']) {
      if (side === 'enemy' && mission && mission.reinforcements) {
        for (const wave of mission.reinforcements) {
          if (wave.turn === turn) {
            for (const spec of wave.units) {
              units.push(createUnit(Object.assign({}, spec, { side: 'enemy' }), rng));
            }
          }
        }
      }
      const actors = units.filter((u) => u.side === side && u.hp > 0);
      for (const unit of actors) {
        if (unit.hp <= 0) continue;
        const plan = planUnit(map, units, unit, rng, 'normal');
        unit.x = plan.moveTo.x;
        unit.y = plan.moveTo.y;
        if (plan.action.kind === 'attack') {
          const target = units.find((u) => u.id === plan.action.targetId);
          if (target && target.hp > 0) resolveCombat(rng, unit, target, map);
        } else if (plan.action.kind === 'heal') {
          const target = units.find((u) => u.id === plan.action.targetId);
          if (target && target.hp > 0) {
            target.hp = Math.min(target.maxHp, target.hp + healAmount(unit));
          }
        }
        const result = checkObjective(mission, units, turn);
        if (result) return { result, turn };
      }
    }
    const result = checkObjective(mission, units, turn);
    if (result) return { result, turn };
  }
  return null;
}

export function runSelfTests() {
  const tests = [];
  const test = (name, fn) => {
    try {
      const detail = fn();
      tests.push({ name, ok: true, detail: typeof detail === 'string' ? detail : 'ok' });
    } catch (err) {
      tests.push({ name, ok: false, detail: String(err && err.message ? err.message : err) });
    }
  };

  const sword = weaponOfType('sword', '');
  const axe = weaponOfType('axe', '');
  const lance = weaponOfType('lance', '');
  const bow = weaponOfType('bow', '');
  const staff = weaponOfType('staff');
  const brave = WEAPONS.find((w) => w.special === 'brave');

  test('data counts: 10 classes, 16 weapons, 14 missions, 10 skills', () => {
    assert(CLASSES.length === 10, 'classes=' + CLASSES.length);
    assert(WEAPONS.length === 16, 'weapons=' + WEAPONS.length);
    assert(MISSIONS.length === 14, 'missions=' + MISSIONS.length);
    assert(SKILLS.length === 10, 'skills=' + SKILLS.length);
    return '10/16/14/10';
  });

  test('rng determinism, int range, shuffle is a permutation', () => {
    const a = makeRng('cinder');
    const b = makeRng('cinder');
    for (let i = 0; i < 20; i++) assert(a.next() === b.next(), 'streams diverge');
    assert(hashSeed('x') !== hashSeed('y'), 'hash collision on x/y');
    const rng = makeRng(42);
    for (let i = 0; i < 100; i++) {
      const v = rng.int(3, 7);
      assert(v >= 3 && v <= 7, 'int out of range: ' + v);
    }
    const shuffled = rng.shuffle([1, 2, 3, 4, 5]);
    assert(shuffled.slice().sort().join(',') === '1,2,3,4,5', 'shuffle lost items');
    assert(rng.chance(0) === false && rng.chance(1) === true, 'chance bounds');
    return 'deterministic';
  });

  test('moveRange: water blocks foot units, flyers cross it', () => {
    const map = mapFromRows([
      '....~.....',
      '....~.....',
      '....~.....',
    ]);
    const foot = makeUnit('knight', 'player', 1, 1, sword, { stats: { mov: 6 } });
    const footRange = moveRange(map, foot, [foot]);
    assert(!footRange.has(key(4, 1)), 'foot entered water');
    assert(!footRange.has(key(6, 1)), 'foot crossed the river');
    const flyer = makeUnit('skyrider', 'player', 1, 1, lance, { stats: { mov: 6 } });
    const flyRange = moveRange(map, flyer, [flyer]);
    assert(flyRange.has(key(4, 1)), 'flyer cannot enter water tile');
    assert(flyRange.has(key(6, 1)), 'flyer cannot cross the river');
    return 'water rules ok';
  });

  test('moveRange: zone of control stops movement, flyers ignore it', () => {
    const map = mapFromRows([
      '##########',
      '..........',
      '##########',
    ]);
    const enemy = makeUnit('knight', 'enemy', 5, 0, sword);
    const foot = makeUnit('knight', 'player', 0, 1, sword, { stats: { mov: 9 } });
    const range = moveRange(map, foot, [foot, enemy]);
    assert(range.has(key(5, 1)), 'ZoC tile itself should be enterable');
    assert(!range.has(key(6, 1)), 'moved past ZoC tile');
    const flyer = makeUnit('skyrider', 'player', 0, 1, lance, { stats: { mov: 9 } });
    const flyRange = moveRange(map, flyer, [flyer, enemy]);
    assert(flyRange.has(key(6, 1)), 'flyer stopped by ZoC');
    return 'ZoC ok';
  });

  test('moveRange: pass through allies, never end on them; enemy tiles barred', () => {
    const map = mapFromRows([
      '##########',
      '..........',
      '##########',
    ]);
    const unit = makeUnit('knight', 'player', 0, 1, sword, { stats: { mov: 6 } });
    const ally = makeUnit('archer', 'player', 3, 1, bow);
    const range = moveRange(map, unit, [unit, ally]);
    assert(range.has(key(5, 1)) && range.get(key(5, 1)).endable, 'cannot pass ally');
    assert(range.get(key(3, 1)).endable === false, 'may end on ally');
    const path = pathTo(range, 5, 1);
    assert(path.length === 6 && path[0].x === 0 && path[5].x === 5, 'bad path');
    const enemy = makeUnit('knight', 'enemy', 3, 1, sword);
    const blocked = moveRange(map, unit, [unit, enemy]);
    assert(!blocked.has(key(3, 1)), 'entered enemy tile');
    assert(!blocked.has(key(4, 1)), 'passed through enemy');
    return 'occupancy ok';
  });

  test('bow cannot hit adjacent tiles, can hit at range 2', () => {
    const map = plainMap(9, 9);
    const archer = makeUnit('archer', 'player', 4, 4, bow);
    const tiles = attackTiles(map, archer, 4, 4).map((t) => key(t.x, t.y));
    assert(!tiles.includes(key(4, 5)), 'bow ring includes adjacent');
    assert(tiles.includes(key(4, 6)), 'bow ring missing range-2 tile');
    const near = makeUnit('knight', 'enemy', 4, 5, sword);
    const far = makeUnit('knight', 'enemy', 4, 6, sword);
    const targets = targetsFrom(map, archer, [archer, near, far], 4, 4);
    assert(targets.length === 1 && targets[0].id === far.id, 'bow targets wrong');
    return 'bow ring ok';
  });

  test('line of sight: forest blocks, shooting out of forest works', () => {
    const map = mapFromRows([
      '.......',
      '...F...',
      '.......',
    ]);
    assert(lineOfSight(map, 1, 1, 5, 1) === false, 'forest did not block');
    assert(lineOfSight(map, 3, 1, 5, 1) === true, 'cannot shoot out of forest');
    assert(lineOfSight(map, 1, 1, 3, 1) === true, 'cannot shoot into forest');
    return 'LOS ok';
  });

  test('forecast: weapon triangle shifts hit and damage', () => {
    assert(triangleBonus('sword', 'axe').hit === 15, 'sword>axe');
    assert(triangleBonus('sword', 'lance').hit === -15, 'sword<lance');
    assert(triangleBonus('bow', 'sword').hit === 0, 'bow neutral');
    const map = plainMap(9, 9);
    const stats = { str: 10, skl: 0, spd: 10, def: 5, res: 5, luk: 0, mov: 5 };
    const att = makeUnit('knight', 'player', 4, 4, sword, { stats });
    const vsAxe = makeUnit('knight', 'enemy', 4, 5, axe, { stats });
    const vsLance = makeUnit('knight', 'enemy', 4, 5, lance, { stats });
    const fcAxe = forecast(att, vsAxe, map);
    const fcLance = forecast(att, vsLance, map);
    assert(fcAxe.att.dmg === fcLance.att.dmg + 2, 'triangle dmg delta wrong');
    assert(fcAxe.att.hit === fcLance.att.hit + 30, 'triangle hit delta wrong');
    return 'triangle ok';
  });

  test('forecast: doubling at spd +4 and brave weapons strike twice', () => {
    const map = plainMap(9, 9);
    const fast = makeUnit('thief', 'player', 4, 4, sword, {
      stats: { str: 8, skl: 8, spd: 12, def: 4, res: 4, luk: 4, mov: 6 },
    });
    const slow = makeUnit('bulwark', 'enemy', 4, 5, lance, {
      stats: { str: 8, skl: 8, spd: 5, def: 4, res: 4, luk: 4, mov: 4 },
    });
    assert(forecast(fast, slow, map).att.strikes === 2, 'no doubling');
    assert(forecast(slow, fast, map).att.strikes === 1, 'phantom doubling');
    if (brave) {
      const braveUnit = makeUnit('knight', 'player', 4, 4, brave, {
        stats: { str: 8, skl: 8, spd: 8, def: 4, res: 4, luk: 4, mov: 5 },
      });
      const even = makeUnit('knight', 'enemy', 4, 5, sword, {
        stats: { str: 8, skl: 8, spd: 8, def: 4, res: 4, luk: 4, mov: 5 },
      });
      assert(forecast(braveUnit, even, map).att.strikes === 2, 'brave not double');
    }
    return 'strikes ok';
  });

  test('forecast: no counter out of weapon range', () => {
    const map = plainMap(9, 9);
    const archer = makeUnit('archer', 'player', 4, 4, bow);
    const knight = makeUnit('knight', 'enemy', 4, 6, sword);
    assert(forecast(archer, knight, map).def === null, 'sword countered at range 2');
    const knightNear = makeUnit('knight', 'player', 4, 5, sword);
    assert(forecast(knightNear, archer, map).def === null, 'bow countered adjacent');
    const fc = forecast(knightNear, knight, map);
    assert(fc.def !== null, 'melee counter missing');
    assert(expectedDamage(fc.att) > 0, 'expectedDamage not positive');
    return 'counter rules ok';
  });

  test('resolveCombat kills a weak unit and reports death', () => {
    const map = plainMap(9, 9);
    const att = makeUnit('knight', 'player', 4, 4, sword, {
      stats: { str: 30, skl: 30, spd: 10, def: 5, res: 5, luk: 10, mov: 5 },
    });
    const def = makeUnit('thief', 'enemy', 4, 5, sword, {
      hp: 1,
      stats: { str: 1, skl: 0, spd: 0, def: 0, res: 0, luk: 0, mov: 5 },
    });
    const events = resolveCombat(makeRng('kill-test'), att, def, map);
    assert(def.hp === 0, 'defender survived');
    assert(events.some((e) => e.kind === 'death'), 'no death event');
    assert(events[0].kind === 'hit' || events[0].kind === 'crit', 'first event not a hit');
    return events.map((e) => e.kind).join('>');
  });

  test('AI attacks a target in range', () => {
    const map = plainMap(12, 9);
    const enemy = makeUnit('knight', 'enemy', 6, 4, sword, {
      stats: { str: 12, skl: 10, spd: 8, def: 6, res: 4, luk: 4, mov: 5 },
    });
    const player = makeUnit('archer', 'player', 8, 4, bow, { hp: 18, maxHp: 18 });
    const plan = planUnit(map, [enemy, player], enemy, makeRng('ai-attack'), 'normal');
    assert(plan.action.kind === 'attack', 'AI chose ' + plan.action.kind);
    assert(plan.action.targetId === player.id, 'AI targeted wrong unit');
    return 'AI attacks';
  });

  test('AI healer heals the most wounded ally', () => {
    const map = plainMap(12, 9);
    const healer = makeUnit('cleric', 'enemy', 6, 4, staff, { ai: 'healer' });
    const wounded = makeUnit('knight', 'enemy', 6, 5, sword, { hp: 4, maxHp: 24 });
    const healthy = makeUnit('knight', 'enemy', 5, 4, sword, { hp: 24, maxHp: 24 });
    const player = makeUnit('knight', 'player', 1, 1, sword);
    const plan = planUnit(
      map, [healer, wounded, healthy, player], healer, makeRng('ai-heal'), 'normal',
    );
    assert(plan.action.kind === 'heal', 'healer chose ' + plan.action.kind);
    assert(plan.action.targetId === wounded.id, 'healer targeted wrong ally');
    assert(healAmount(healer) === 8 + healer.stats.str + staff.might, 'heal amount');
    assert(canHealTarget(healer, wounded, map), 'canHealTarget false for wounded');
    assert(!canHealTarget(healer, healthy, map), 'canHealTarget true for full hp');
    return 'healer ok';
  });

  test("AI 'hold' and 'guard' stay put when no foe is near", () => {
    const map = plainMap(14, 9);
    const player = makeUnit('knight', 'player', 1, 4, sword);
    const holder = makeUnit('knight', 'enemy', 12, 4, sword, { ai: 'hold' });
    const holdPlan = planUnit(map, [holder, player], holder, makeRng('hold'), 'normal');
    assert(holdPlan.action.kind === 'wait', 'hold unit acted');
    assert(holdPlan.moveTo.x === 12 && holdPlan.moveTo.y === 4, 'hold unit moved');
    const guard = makeUnit('knight', 'enemy', 12, 4, sword, { ai: 'guard' });
    const guardPlan = planUnit(map, [guard, player], guard, makeRng('guard'), 'normal');
    assert(guardPlan.moveTo.x === 12 && guardPlan.moveTo.y === 4, 'guard stirred early');
    return 'hold/guard ok';
  });

  test('threatTiles covers tiles around an enemy', () => {
    const map = plainMap(12, 9);
    const enemy = makeUnit('knight', 'enemy', 6, 4, sword, { stats: { mov: 5 } });
    const threat = threatTiles(map, [enemy], 'enemy');
    assert(threat.size > 20, 'threat too small: ' + threat.size);
    assert(threat.has(key(6, 5)), 'adjacent tile not threatened');
    assert(threatTiles(map, [enemy], 'player').size === 0, 'wrong side threatened');
    return 'threat=' + threat.size;
  });

  test('gainExp levels up and rolls growths', () => {
    const unit = makeUnit('knight', 'player', 0, 0, sword, { level: 1 });
    unit.exp = 90;
    const result = gainExp(unit, 25, makeRng('levelup'));
    assert(unit.level === 2, 'level=' + unit.level);
    assert(result.levels.length === 1 && result.levels[0].level === 2, 'no level record');
    assert(unit.exp === 15, 'exp remainder=' + unit.exp);
    assert(expGain(unit, unit, false) === 10, 'hit exp');
    assert(expGain(unit, unit, true) === 30, 'kill exp at equal level');
    assert(expForHeal() === 15, 'heal exp');
    return 'level 2';
  });

  test('promote changes class and applies bonuses', () => {
    const promotable = CLASSES.find((c) => c.promotesTo);
    assert(promotable, 'no promotable class in data');
    const unit = makeUnit(promotable.id, 'player', 0, 0, null, { level: 12 });
    assert(canPromote(unit), 'canPromote false at level 12');
    const before = unit.maxHp + unit.stats.str;
    const result = promote(unit);
    assert(result && result.to === promotable.promotesTo, 'promote target wrong');
    assert(unit.classId === promotable.promotesTo, 'classId not changed');
    assert(unit.maxHp + unit.stats.str >= before, 'promotion weakened unit');
    const young = makeUnit(promotable.id, 'player', 0, 0, null, { level: 3 });
    assert(!canPromote(young), 'level 3 can promote');
    assert(rosterPower([unit]) > 0, 'rosterPower not positive');
    return promotable.id + ' -> ' + result.to;
  });

  test('objectives: rout win, defend timer, lord death loses', () => {
    const player = makeUnit('bannerlord', 'player', 1, 1, sword);
    const ally = makeUnit('knight', 'player', 2, 1, sword);
    const enemy = makeUnit('knight', 'enemy', 8, 8, sword);
    const rout = { objective: 'rout', turnLimit: 0, defendTurns: 0 };
    assert(checkObjective(rout, [player, ally], 3) === 'win', 'rout not won');
    assert(checkObjective(rout, [player, ally, enemy], 3) === null, 'rout won early');
    const defend = { objective: 'defend', turnLimit: 0, defendTurns: 5 };
    assert(checkObjective(defend, [player, enemy], 5) === null, 'defend won early');
    assert(checkObjective(defend, [player, enemy], 6) === 'win', 'defend not won');
    const deadLord = makeUnit('bannerlord', 'player', 1, 1, sword, { hp: 0, maxHp: 20 });
    assert(checkObjective(rout, [deadLord, ally, enemy], 2) === 'lose', 'lord death ok?');
    const seize = {
      objective: 'seize', turnLimit: 10, defendTurns: 0, seizeTile: [2, 1],
    };
    assert(checkObjective(seize, [player, ally, enemy], 2) === 'win', 'seize not won');
    assert(objectiveText(rout, 1, [player, enemy]).length > 0, 'no objective text');
    return 'objectives ok';
  });

  test('save default shape and guarded load', () => {
    const save = defaultSave();
    assert(save.gold === 600, 'starting gold');
    assert(save.settings.permadeath === true, 'permadeath default');
    assert(save.settings.difficulty === 'normal', 'difficulty default');
    assert(Array.isArray(save.cleared) && Array.isArray(save.fallen), 'arrays');
    assert(save.records && save.records.bestTurns, 'records shape');
    assert(typeof SAVE_KEY === 'string' && SAVE_KEY.length > 0, 'save key');
    const loaded = loadSave();
    assert(loaded && loaded.settings && loaded.records, 'loadSave shape');
    return 'save ok';
  });

  test('full simulated battle: mission 1 resolves within 30 turns', () => {
    const mission = MISSIONS[0];
    const map = mapFromRows(mission.mapRows);
    const units = [];
    const spots = mission.playerSpots.slice(0, ROSTER_SEED.length);
    spots.forEach((spot, i) => {
      const seed = ROSTER_SEED[i];
      units.push(createUnit({
        classId: seed.classId,
        level: seed.level,
        side: 'player',
        x: spot[0],
        y: spot[1],
        name: seed.name,
        weaponId: seed.weaponId,
        hue: seed.hue,
      }, makeRng('sim-player-' + i)));
    });
    for (const spec of mission.enemies) {
      units.push(createUnit(Object.assign({}, spec, { side: 'enemy' }), makeRng('sim-enemy')));
    }
    const outcome = simulateBattle(map, units, mission, 30, 'mission-1-sim');
    assert(outcome, 'battle did not resolve in 30 turns');
    const playersAlive = units.filter((u) => u.side === 'player' && u.hp > 0).length;
    const enemiesAlive = units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
    return outcome.result + ' on turn ' + outcome.turn
      + ' (players ' + playersAlive + ', enemies ' + enemiesAlive + ' alive)';
  });

  test('defeat path: lone weak unit falls to four strong enemies', () => {
    const map = plainMap(11, 11);
    const weak = makeUnit('knight', 'player', 5, 5, sword, {
      hp: 8,
      maxHp: 8,
      stats: { str: 2, skl: 0, spd: 0, def: 0, res: 0, luk: 0, mov: 4 },
    });
    const units = [weak];
    const spots = [[5, 3], [3, 5], [7, 5], [5, 7]];
    for (const [x, y] of spots) {
      units.push(makeUnit('knight', 'enemy', x, y, sword, {
        hp: 30,
        maxHp: 30,
        stats: { str: 25, skl: 20, spd: 12, def: 10, res: 10, luk: 10, mov: 6 },
      }));
    }
    const mission = { objective: 'rout', turnLimit: 0, defendTurns: 0 };
    const outcome = simulateBattle(map, units, mission, 10, 'defeat-sim');
    assert(outcome && outcome.result === 'lose', 'weak unit survived: ' + JSON.stringify(outcome));
    return 'lost on turn ' + outcome.turn;
  });

  // --- Fixer 2: the four once-dead skills + Ember Standard ---

  const evenStats = { str: 10, skl: 0, spd: 5, def: 5, res: 5, luk: 0, mov: 5 };

  test('skill Forestwalker: forest/hill cost 1, +10 avoid in forest', () => {
    const map = mapFromRows(['.....', '.FH..', '.....']);
    const walker = makeUnit('archer', 'player', 0, 1, bow, { stats: evenStats });
    const plain = makeUnit('knight', 'player', 0, 1, sword, { stats: evenStats });
    assert(tileCost(map, walker, 1, 1) === 1, 'forest cost not 1');
    assert(tileCost(map, walker, 2, 1) === 1, 'hill cost not 1');
    assert(tileCost(map, plain, 1, 1) === 2, 'control forest cost changed');
    // Avoid: same archer in the forest, with and without the skill.
    const foe = makeUnit('knight', 'enemy', 1, 0, sword, { stats: evenStats });
    const inForest = makeUnit('archer', 'player', 1, 1, bow, { stats: evenStats });
    const hitWith = forecast(foe, inForest, map).att.hit;
    inForest.skillId = '';
    const hitWithout = forecast(foe, inForest, map).att.hit;
    assert(hitWithout - hitWith === 10, 'forest avo bonus ' + (hitWithout - hitWith));
    return 'cost 1 + avo 10';
  });

  test('skill Quick Fingers: 25g per damaging hit, +75g on a kill', () => {
    const map = plainMap(9, 9);
    const thief = makeUnit('thief', 'player', 4, 4, sword, {
      stats: { str: 10, skl: 30, spd: 5, def: 5, res: 5, luk: 0, mov: 6 },
    });
    const mark = makeUnit('knight', 'enemy', 4, 5, sword, {
      hp: 40, maxHp: 40, stats: evenStats,
    });
    const events = resolveCombat(makeRng('steal'), thief, mark, map);
    assert(events.goldStolen === 25, 'wound gold=' + events.goldStolen);
    assert(events.some((e) => e.kind === 'steal' && e.gold === 25), 'no steal event');
    const dying = makeUnit('knight', 'enemy', 4, 5, sword, {
      hp: 1, maxHp: 40, stats: evenStats,
    });
    const killEvents = resolveCombat(makeRng('steal-kill'), thief, dying, map);
    assert(dying.hp === 0, 'mark survived');
    assert(killEvents.goldStolen === 100, 'kill gold=' + killEvents.goldStolen);
    return '25g hit / 100g kill';
  });

  test('skill Shieldwall: adjacent allies take -2, holder unprotected', () => {
    const map = plainMap(9, 9);
    const att = makeUnit('knight', 'player', 4, 4, sword, { stats: evenStats });
    const def = makeUnit('knight', 'enemy', 4, 5, sword, { stats: evenStats });
    const wall = makeUnit('bulwark', 'enemy', 4, 6, axe, { stats: evenStats });
    const base = forecast(att, def, map).att.dmg;
    const guarded = forecast(att, def, map, { units: [att, def, wall] });
    assert(guarded.att.dmg === base - 2, 'guard dmg ' + guarded.att.dmg + ' vs ' + base);
    assert(guarded.att.guarded === true, 'guarded flag missing');
    // The bulwark itself gets no protection from its own skill.
    const vsWall = forecast(att, wall, map, { units: [att, def, wall] });
    assert(vsWall.att.guarded === false, 'shieldwall protects itself');
    // Out of adjacency: no effect.
    wall.y = 8;
    assert(forecast(att, def, map, { units: [att, def, wall] }).att.dmg === base,
      'guard applies at range');
    return '-2 adjacent only';
  });

  test('skill Banner Rally: allies within 2 deal +2, holder excluded', () => {
    const map = plainMap(11, 11);
    const lord = makeUnit('bannerlord', 'player', 4, 4, sword, { stats: evenStats });
    const ally = makeUnit('knight', 'player', 4, 6, sword, { stats: evenStats });
    const def = makeUnit('knight', 'enemy', 4, 7, sword, { stats: evenStats });
    const base = forecast(ally, def, map).att.dmg;
    const rallied = forecast(ally, def, map, { units: [lord, ally, def] });
    assert(rallied.att.dmg === base + 2, 'rally dmg ' + rallied.att.dmg + ' vs ' + base);
    assert(rallied.att.rally === true, 'rally flag missing');
    lord.y = 1; // now 5 tiles from the ally
    assert(forecast(ally, def, map, { units: [lord, ally, def] }).att.dmg === base,
      'rally applies at range 5');
    lord.y = 4;
    const lordFc = forecast(lord, def, map, { units: [lord, ally, def] });
    assert(lordFc.att.rally === false, 'rally boosts its own holder');
    return '+2 within 2';
  });

  test('Ember Standard: +10 hit / +10 avoid within 3 of own lord', () => {
    const map = plainMap(13, 13);
    const lord = makeUnit('bannerlord', 'player', 4, 4, sword, { stats: evenStats });
    const ally = makeUnit('knight', 'player', 4, 7, sword, { stats: evenStats });
    const far = makeUnit('knight', 'player', 4, 11, sword, { stats: evenStats });
    const def = makeUnit('knight', 'enemy', 4, 8, sword, { stats: evenStats });
    const units = [lord, ally, far, def];
    assert(standardAura(units, ally) === true, 'ally at 3 not under standard');
    assert(standardAura(units, far) === false, 'ally at 7 under standard');
    assert(standardAura(units, lord) === true, 'lord not under own standard');
    assert(standardAura(units, def) === false, 'enemy under player standard');
    const baseHit = forecast(ally, def, map).att.hit;
    const auraHit = forecast(ally, def, map, { units }).att.hit;
    assert(auraHit - baseHit === 10, 'standard hit bonus ' + (auraHit - baseHit));
    // Avoid side: enemy striking the covered ally loses 10 hit.
    const defBase = forecast(def, ally, map).att.hit;
    const defAura = forecast(def, ally, map, { units }).att.hit;
    assert(defBase - defAura === 10, 'standard avo bonus ' + (defBase - defAura));
    // Dead lord: standard falls.
    lord.hp = 0;
    assert(standardAura(units, ally) === false, 'dead lord still rallies');
    return '+10/+10 within 3';
  });

  test('skill First Flame: vantage only below half HP', () => {
    const map = plainMap(9, 9);
    const sureStats = { str: 5, skl: 30, spd: 5, def: 5, res: 5, luk: 0, mov: 5 };
    const att = makeUnit('knight', 'player', 4, 4, sword, {
      hp: 30, maxHp: 30, stats: sureStats, skillId: '',
    });
    const rider = makeUnit('skyrider', 'enemy', 4, 5, lance, {
      hp: 8, maxHp: 20, stats: sureStats,
    });
    const lowEvents = resolveCombat(makeRng('vantage-low'), att, rider, map);
    assert(lowEvents[0].actor === 'def', 'no vantage strike below half HP');
    const att2 = makeUnit('knight', 'player', 4, 4, sword, {
      hp: 30, maxHp: 30, stats: sureStats, skillId: '',
    });
    const rider2 = makeUnit('skyrider', 'enemy', 4, 5, lance, {
      hp: 20, maxHp: 20, stats: sureStats,
    });
    const fullEvents = resolveCombat(makeRng('vantage-full'), att2, rider2, map);
    assert(fullEvents[0].actor === 'att', 'vantage struck at full HP');
    return 'below-half only';
  });

  test('roster covers all 10 classes; shop covers every weapon type', () => {
    assert(ROSTER_SEED.length === 10, 'roster=' + ROSTER_SEED.length);
    const rosterClasses = new Set(ROSTER_SEED.map((r) => r.classId));
    for (const cls of CLASSES) {
      assert(rosterClasses.has(cls.id), 'no roster unit for ' + cls.id);
    }
    for (const seed of ROSTER_SEED) {
      assert(WEAPON_BY_ID[seed.weaponId], 'roster weapon missing: ' + seed.weaponId);
    }
    const shopTypes = new Set();
    for (const item of ITEMS) {
      if (item.kind !== 'weapon') continue;
      assert(WEAPON_BY_ID[item.weaponId], 'shop weapon missing: ' + item.weaponId);
      shopTypes.add(WEAPON_BY_ID[item.weaponId].type);
    }
    for (const type of ['sword', 'lance', 'axe', 'bow', 'tome', 'staff']) {
      assert(shopTypes.has(type), 'shop sells no ' + type);
    }
    const seal = ITEMS.find((i) => i.id === 'promotion-seal');
    assert(seal && seal.price === 1500, 'seal price=' + (seal && seal.price));
    return '10 roster, 6 weapon types, seal 1500';
  });

  test('promotion opens at level 8', () => {
    const lv8 = makeUnit('knight', 'player', 0, 0, sword, { level: 8 });
    const lv7 = makeUnit('knight', 'player', 0, 0, sword, { level: 7 });
    assert(canPromote(lv8), 'level 8 cannot promote');
    assert(!canPromote(lv7), 'level 7 can promote');
    return 'Lv8 gate';
  });

  return tests;
}
