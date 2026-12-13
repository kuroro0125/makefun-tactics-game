// combat.js — weapon triangle, damage forecasts, strike resolution, healing.
// Aura skills (Banner Rally, Shieldwall) and the Ember Standard need the
// full unit list: pass it as forecast(att, def, map, {units}) (or a bare
// array as 4th arg) and resolveCombat(rng, att, def, map, units). Omitting
// it keeps the old behaviour (no auras). Quick Fingers needs no list: each
// damaging hit by a 'steal' unit emits a {kind:'steal', gold} event and
// the returned array carries .goldStolen — the UI adds that to save.gold.

import {
  terrainAt, lineOfSight, manhattan, weaponOf, skillKindOf, standardAura,
} from './grid.js';

export { standardAura };

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function skillKind(unit) {
  return skillKindOf(unit);
}

/** Living ally (not `unit` itself) with skill `kind` within `range` of (x,y). */
function allyWithSkill(units, unit, kind, x, y, range) {
  if (!units) return null;
  for (const u of units) {
    if (!u || u.hp <= 0 || u.id === unit.id || u.side !== unit.side) continue;
    if (skillKind(u) === kind && manhattan(x, y, u.x, u.y) <= range) return u;
  }
  return null;
}

/**
 * Weapon triangle: sword > axe > lance > sword.
 * Advantage: +15 hit, +1 damage. Disadvantage: -15 hit, -1 damage.
 * Bows, tomes and staves are neutral.
 */
export function triangleBonus(attType, defType) {
  const beats = { sword: 'axe', axe: 'lance', lance: 'sword' };
  if (beats[attType] === defType) return { hit: 15, dmg: 1 };
  if (beats[defType] === attType) return { hit: -15, dmg: -1 };
  return { hit: 0, dmg: 0 };
}

function strikeCount(unit, foe, weapon) {
  const brave = weapon && (weapon.special === 'brave' || skillKind(unit) === 'brave');
  const base = brave ? 2 : 1;
  const doubles = unit.stats.spd - foe.stats.spd >= 4;
  return doubles ? base * 2 : base;
}

/**
 * One side's forecast numbers for `unit` (standing on ctx.unitX/unitY)
 * striking `foe` who stands on foeTile. ctx.units (optional) enables the
 * aura skills + Ember Standard:
 *  - Banner Rally ('rally'): ally within 2 of the striker -> +2 damage.
 *  - Shieldwall ('guard'): ally adjacent to the foe -> foe takes -2/hit.
 *  - Ember Standard: striker within 3 of own lord -> +10 hit; foe within
 *    3 of its lord -> +10 avoid. Forestwalker in forest -> +10 avoid.
 * The returned flags (rally/guarded/standard) let the UI show why.
 */
function sideForecast(unit, foe, weapon, foeWeapon, foeTile, ctx) {
  const units = ctx && ctx.units;
  const unitX = ctx && ctx.unitX != null ? ctx.unitX : unit.x;
  const unitY = ctx && ctx.unitY != null ? ctx.unitY : unit.y;
  const tri = triangleBonus(weapon.type, foeWeapon ? foeWeapon.type : '');
  const isMagic = weapon.type === 'tome';
  const foeX = ctx && ctx.foeX != null ? ctx.foeX : foe.x;
  const foeY = ctx && ctx.foeY != null ? ctx.foeY : foe.y;
  const rally = !!allyWithSkill(units, unit, 'rally', unitX, unitY, 2);
  const guarded = !!allyWithSkill(units, foe, 'guard', foeX, foeY, 1);
  const standard = standardAura(units, unit, unitX, unitY);
  const foeStandard = standardAura(units, foe, foeX, foeY);
  const mitigation = (isMagic ? foe.stats.res : foe.stats.def) + (foeTile ? foeTile.def : 0);
  const dmg = Math.max(
    0,
    unit.stats.str + weapon.might + tri.dmg + (rally ? 2 : 0)
      - mitigation - (guarded ? 2 : 0),
  );
  let avoid = foe.stats.spd * 2 + foe.stats.luk + (foeTile ? foeTile.avo : 0);
  if (foeStandard) avoid += 10;
  if (skillKind(foe) === 'terrain' && foeTile && foeTile.id === 'forest') avoid += 10;
  const hit = clamp(
    Math.round(
      weapon.hit + unit.stats.skl * 2 + unit.stats.luk / 2 + tri.hit
        + (standard ? 10 : 0) - avoid,
    ),
    0, 100,
  );
  let crit = weapon.crit + unit.stats.skl / 2 - foe.stats.luk;
  if (skillKind(unit) === 'crit') crit += 15;
  crit = clamp(Math.round(crit), 0, 100);
  return {
    dmg,
    hit,
    crit,
    strikes: strikeCount(unit, foe, weapon),
    weaponId: weapon.id,
    weaponName: weapon.name,
    rally,
    guarded,
    standard,
  };
}

/** Can `defender` counter an attacker standing `dist` tiles away? */
export function canCounter(map, attacker, defender, attX, attY) {
  const weapon = weaponOf(defender);
  if (!weapon || weapon.type === 'staff') return false;
  const ax = attX == null ? attacker.x : attX;
  const ay = attY == null ? attacker.y : attY;
  const dist = manhattan(ax, ay, defender.x, defender.y);
  if (dist < (weapon.minR || 1) || dist > (weapon.maxR || 1)) return false;
  if (dist >= 2 && map && !lineOfSight(map, defender.x, defender.y, ax, ay)) return false;
  return true;
}

/**
 * Full combat forecast. Uses current positions unless opts overrides the
 * attacker's tile ({attX, attY} — used by the AI for hypothetical moves).
 * Pass opts.units (or a bare units array as opts) to enable aura skills
 * and the Ember Standard; without it they simply do not apply.
 * attHpAfter/defHpAfter are the expected outcome if every strike lands
 * (damage x strikes, not hit-weighted); the UI should label them as such.
 * `def` is null when the defender cannot counter.
 */
export function forecast(attacker, defender, map, opts) {
  const o = Array.isArray(opts) ? { units: opts } : (opts || {});
  const units = o.units || null;
  const attX = o.attX != null ? o.attX : attacker.x;
  const attY = o.attY != null ? o.attY : attacker.y;
  const attWeapon = weaponOf(attacker);
  const defWeapon = weaponOf(defender);
  const attTile = map ? terrainAt(map, attX, attY) : null;
  const defTile = map ? terrainAt(map, defender.x, defender.y) : null;

  const att = attWeapon
    ? sideForecast(attacker, defender, attWeapon, defWeapon, defTile,
      { units, unitX: attX, unitY: attY })
    : {
      dmg: 0, hit: 0, crit: 0, strikes: 0, weaponId: '', weaponName: '',
      rally: false, guarded: false, standard: false,
    };

  const defHpAfter = Math.max(0, defender.hp - att.dmg * att.strikes);

  let def = null;
  if (defHpAfter > 0 && canCounter(map, attacker, defender, attX, attY)) {
    def = sideForecast(defender, attacker, defWeapon, attWeapon, attTile,
      { units, unitX: defender.x, unitY: defender.y, foeX: attX, foeY: attY });
  }
  const attHpAfter = def
    ? Math.max(0, attacker.hp - def.dmg * def.strikes)
    : attacker.hp;

  return {
    att,
    def,
    attHpAfter,
    defHpAfter,
    attName: attacker.name,
    defName: defender.name,
    distance: manhattan(attX, attY, defender.x, defender.y),
    canCounter: !!def,
  };
}

/** Hit- and crit-weighted expected damage of one forecast side (for AI). */
export function expectedDamage(side) {
  if (!side) return 0;
  const critFactor = 1 + 2 * (side.crit / 100);
  return side.dmg * side.strikes * (side.hit / 100) * critFactor;
}

/** True-hit roll: average of two 0..100 rolls, skewing toward the middle. */
function rollHit(rng, hit) {
  if (hit >= 100) return true;
  if (hit <= 0) return false;
  const roll = ((rng.next() + rng.next()) / 2) * 100;
  return roll < hit;
}

/** Gold a Quick Fingers ('steal') unit pockets per damaging hit / kill. */
export const STEAL_GOLD_HIT = 25;
export const STEAL_GOLD_KILL_BONUS = 75;

/**
 * Resolve a combat, mutating both units' hp. Strikes alternate between
 * sides (attacker, counter, attacker-double, counter-double, ...);
 * a vantage (First Flame) defender below half HP counters first.
 * Optional 5th arg: the full units array (or {units}) enabling aura
 * skills + Ember Standard, exactly as in forecast().
 * Returns the event list:
 * [{kind, side, actor, actorId, targetId, dmg, crit, counter, text}]
 * with kind in hit|miss|crit|counter-hit|counter-miss|death|steal.
 * Quick Fingers: each damaging hit by a 'steal' unit adds a
 * {kind:'steal', gold, actorId, targetId, text} event (25g, +75g more
 * on the killing blow); events.goldStolen totals them for the UI,
 * which is responsible for adding it to the save's gold.
 */
export function resolveCombat(rng, attacker, defender, map, unitsOrOpts) {
  const units = Array.isArray(unitsOrOpts)
    ? unitsOrOpts
    : (unitsOrOpts && unitsOrOpts.units) || null;
  const events = [];
  events.goldStolen = 0;
  const fc = forecast(attacker, defender, map, { units });
  const attStrikes = fc.att.strikes;
  const defStrikes = fc.def ? fc.def.strikes : 0;

  // Build the strike order, alternating sides strike by strike.
  const order = [];
  const vantageFirst = defStrikes > 0 && skillKind(defender) === 'vantage'
    && defender.hp * 2 < defender.maxHp;
  let aLeft = attStrikes;
  let dLeft = defStrikes;
  let turn = vantageFirst ? 'def' : 'att';
  while (aLeft > 0 || dLeft > 0) {
    if (turn === 'att' && aLeft > 0) {
      order.push('att');
      aLeft--;
      turn = 'def';
    } else if (turn === 'def' && dLeft > 0) {
      order.push('def');
      dLeft--;
      turn = 'att';
    } else {
      turn = turn === 'att' ? 'def' : 'att';
    }
  }

  for (const actor of order) {
    if (attacker.hp <= 0 || defender.hp <= 0) break;
    const isAtt = actor === 'att';
    const striker = isAtt ? attacker : defender;
    const target = isAtt ? defender : attacker;
    const side = isAtt ? fc.att : fc.def;
    const counter = !isAtt;

    if (!rollHit(rng, side.hit)) {
      events.push({
        kind: counter ? 'counter-miss' : 'miss',
        side: striker.side,
        actor,
        actorId: striker.id,
        targetId: target.id,
        dmg: 0,
        crit: false,
        counter,
        text: striker.name + ' misses ' + target.name + '.',
      });
      continue;
    }
    const isCrit = rng.next() * 100 < side.crit;
    const dmg = side.dmg * (isCrit ? 3 : 1);
    target.hp = Math.max(0, target.hp - dmg);
    events.push({
      kind: isCrit ? 'crit' : (counter ? 'counter-hit' : 'hit'),
      side: striker.side,
      actor,
      actorId: striker.id,
      targetId: target.id,
      dmg,
      crit: isCrit,
      counter,
      text: striker.name + (isCrit ? ' lands a critical hit on ' : ' hits ')
        + target.name + ' for ' + dmg + '.',
    });
    if (dmg > 0 && skillKind(striker) === 'steal') {
      const gold = STEAL_GOLD_HIT + (target.hp <= 0 ? STEAL_GOLD_KILL_BONUS : 0);
      events.goldStolen += gold;
      events.push({
        kind: 'steal',
        side: striker.side,
        actor,
        actorId: striker.id,
        targetId: target.id,
        dmg: 0,
        gold,
        crit: false,
        counter,
        text: striker.name + ' lifts ' + gold + ' gold from '
          + target.name + "'s purse.",
      });
    }
    if (target.hp <= 0) {
      events.push({
        kind: 'death',
        side: target.side,
        actor: isAtt ? 'def' : 'att',
        actorId: target.id,
        targetId: striker.id,
        dmg: 0,
        crit: false,
        counter: false,
        text: target.name + ' has fallen.',
      });
      break;
    }
  }
  return events;
}

/** HP restored by a staff user: 8 + strength + staff might. */
export function healAmount(unit) {
  const weapon = weaponOf(unit);
  const might = weapon && weapon.type === 'staff' ? weapon.might : 0;
  return 8 + ((unit && unit.stats && unit.stats.str) || 0) + might;
}

/** Can `healer` heal `target` from the healer's current (or given) tile? */
export function canHealTarget(healer, target, map, fromX, fromY) {
  const weapon = weaponOf(healer);
  if (!weapon || weapon.type !== 'staff') return false;
  if (!target || target.hp <= 0 || target.hp >= target.maxHp) return false;
  if (target.side !== healer.side || target.id === healer.id) return false;
  const hx = fromX == null ? healer.x : fromX;
  const hy = fromY == null ? healer.y : fromY;
  const dist = manhattan(hx, hy, target.x, target.y);
  if (dist < (weapon.minR || 1) || dist > (weapon.maxR || 1)) return false;
  if (dist >= 2 && map && !lineOfSight(map, hx, hy, target.x, target.y)) return false;
  return true;
}

/** Wounded allies `healer` could heal standing on (fromX, fromY). */
export function healTargetsFrom(map, healer, units, fromX, fromY) {
  return (units || []).filter((u) => canHealTarget(healer, u, map, fromX, fromY));
}
