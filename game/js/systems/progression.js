// progression.js — unit creation, EXP/level-ups, promotion, roster power.

import { CLASS_BY_ID, PROMOTIONS } from '../data/classes.js';
import { WEAPONS } from '../data/weapons.js';

let unitCounter = 0;

const GROWTH_STATS = ['hp', 'str', 'skl', 'spd', 'def', 'res', 'luk'];

/** Class definition for a base or promoted class id, or null. */
export function classDefOf(classId) {
  return CLASS_BY_ID[classId] || (PROMOTIONS && PROMOTIONS[classId]) || null;
}

function defaultWeaponFor(cls) {
  if (!cls || !cls.weapons || cls.weapons.length === 0) return '';
  const found = WEAPONS.find((w) => cls.weapons.includes(w.type));
  return found ? found.id : '';
}

/**
 * Create a Unit from spec {classId, level, side, x, y, name, weaponId,
 * ai, boss, hue, id?, exp?, skillId?, isLord?}.
 * Stats = class base + growth% x (level-1), rounded. HP starts full.
 */
export function createUnit(spec, rng) {
  const cls = classDefOf(spec.classId) || classDefOf('knight');
  const level = Math.max(1, Math.min(20, spec.level || 1));
  const levelsGained = level - 1;
  const stats = {};
  for (const stat of ['str', 'skl', 'spd', 'def', 'res', 'luk']) {
    const growth = (cls.growth && cls.growth[stat]) || 0;
    stats[stat] = cls.base[stat] + Math.round((growth / 100) * levelsGained);
  }
  stats.mov = cls.base.mov;
  const hpGrowth = (cls.growth && cls.growth.hp) || 0;
  const maxHp = cls.base.hp + Math.round((hpGrowth / 100) * levelsGained);

  unitCounter += 1;
  return {
    id: spec.id || ('u' + unitCounter + '-' + cls.id),
    name: spec.name || cls.name,
    classId: cls.id,
    side: spec.side || 'enemy',
    x: spec.x || 0,
    y: spec.y || 0,
    level,
    exp: spec.exp || 0,
    hp: maxHp,
    maxHp,
    stats,
    weaponId: spec.weaponId || defaultWeaponFor(cls),
    skillId: spec.skillId || cls.skillId || '',
    acted: false,
    boss: !!spec.boss,
    ai: spec.ai || 'aggressive',
    hue: spec.hue != null ? spec.hue : cls.hue,
    glyph: cls.glyph,
    isLord: !!spec.isLord || cls.id === 'bannerlord',
  };
}

/** EXP for landing a hit (10) or a kill (30 + level difference x 3). */
export function expGain(attacker, defender, killed) {
  if (!killed) return 10;
  const diff = (defender ? defender.level : 1) - (attacker ? attacker.level : 1);
  return Math.max(8, Math.min(60, 30 + diff * 3));
}

/** EXP awarded for a heal action. */
export function expForHeal() {
  return 15;
}

/**
 * Grant EXP, rolling growths on each level gained (cap level 20).
 * Mutates the unit. Returns {levels: [{level, gains: {stat: +n, ...}}]}.
 */
export function gainExp(unit, amount, rng) {
  const result = { levels: [] };
  if (!unit || unit.hp <= 0) return result;
  const cls = classDefOf(unit.classId);
  unit.exp += Math.max(0, amount || 0);
  while (unit.exp >= 100 && unit.level < 20) {
    unit.exp -= 100;
    unit.level += 1;
    const gains = {};
    for (const stat of GROWTH_STATS) {
      const growth = cls && cls.growth ? (cls.growth[stat] || 0) : 0;
      const gained = rng && rng.chance(growth / 100) ? 1 : 0;
      gains[stat] = gained;
      if (gained > 0) {
        if (stat === 'hp') {
          unit.maxHp += 1;
          unit.hp += 1;
        } else {
          unit.stats[stat] += 1;
        }
      }
    }
    result.levels.push({ level: unit.level, gains });
  }
  if (unit.level >= 20) unit.exp = Math.min(unit.exp, 99);
  return result;
}

/** Promotion requires level 8+ and a defined promoted class. */
export const PROMOTE_LEVEL = 8;
export function canPromote(unit) {
  if (!unit || unit.level < PROMOTE_LEVEL) return false;
  const cls = classDefOf(unit.classId);
  return !!(cls && cls.promotesTo && PROMOTIONS && PROMOTIONS[cls.promotesTo]);
}

/**
 * Promote a unit in place: class change, promotion bonuses applied to
 * stats and max HP (current HP rises by the HP bonus), new class skill.
 * Returns {from, to, gains} or null when promotion is not possible.
 */
export function promote(unit) {
  if (!canPromote(unit)) return null;
  const fromCls = classDefOf(unit.classId);
  const toCls = PROMOTIONS[fromCls.promotesTo];
  let bonus = fromCls.promoBonus || {};
  const bonusTotal = GROWTH_STATS.reduce((sum, s) => sum + (bonus[s] || 0), 0);
  if (bonusTotal === 0 && toCls.promoBonus) bonus = toCls.promoBonus;

  const gains = {};
  for (const stat of GROWTH_STATS) {
    gains[stat] = bonus[stat] || 0;
    if (gains[stat] !== 0) {
      if (stat === 'hp') {
        unit.maxHp += gains[stat];
        unit.hp += gains[stat];
      } else {
        unit.stats[stat] += gains[stat];
      }
    }
  }
  if (toCls.base && toCls.base.mov) unit.stats.mov = toCls.base.mov;
  const from = unit.classId;
  unit.classId = toCls.id;
  if (toCls.skillId) unit.skillId = toCls.skillId;
  if (toCls.glyph) unit.glyph = toCls.glyph;
  return { from, to: toCls.id, gains };
}

/** Rough total strength of a roster (living units only). */
export function rosterPower(units) {
  let power = 0;
  for (const u of units || []) {
    if (!u || u.hp <= 0) continue;
    const s = u.stats;
    power += u.level * 10 + u.maxHp + s.str * 2 + s.skl + s.spd * 2
      + s.def * 2 + s.res + s.luk;
  }
  return Math.round(power);
}
