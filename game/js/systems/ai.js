// ai.js — enemy (and simulated player) turn planner: exhaustive end-tile x
// target scoring with counter-risk, terrain preference and healer logic.

import {
  moveRange, pathTo, targetsFrom, terrainAt, manhattan, weaponOf,
} from './grid.js';
import { forecast, expectedDamage, healAmount, canHealTarget } from './combat.js';

function livingFoes(units, unit) {
  return units.filter((u) => u && u.hp > 0 && u.side !== unit.side);
}

function nearestFoeDist(foes, x, y) {
  let best = Infinity;
  for (const foe of foes) best = Math.min(best, manhattan(x, y, foe.x, foe.y));
  return best;
}

function terrainScore(map, x, y) {
  const t = terrainAt(map, x, y);
  return t.def * 2.5 + t.avo * 0.08 + (t.heal || 0) * 0.6;
}

/**
 * Plan one unit's activation.
 * Returns {moveTo:{x,y}, path:[{x,y}...], action} where action is
 * {kind:'attack',targetId} | {kind:'heal',targetId} | {kind:'wait'}.
 * Deterministic for normal/hard; easy picks randomly among the top 3.
 * 'hold' units never move unless a target is in range from the start tile;
 * 'guard' units only stir when a foe is within mov+2.
 */
export function planUnit(map, units, unit, rng, difficulty) {
  const wait = {
    moveTo: { x: unit.x, y: unit.y },
    path: [{ x: unit.x, y: unit.y }],
    action: { kind: 'wait' },
  };
  if (!map || !unit || unit.hp <= 0) return wait;
  const diff = difficulty || 'normal';
  const foes = livingFoes(units, unit);
  const weapon = weaponOf(unit);
  const isHealer = unit.ai === 'healer' || (weapon && weapon.type === 'staff');

  // Guard: stay put until a foe comes within mov + 2.
  if (unit.ai === 'guard' && foes.length > 0) {
    const stirRange = (unit.stats.mov || 0) + 2;
    if (nearestFoeDist(foes, unit.x, unit.y) > stirRange) return wait;
  }

  const range = moveRange(map, unit, units);
  let endTiles = Array.from(range.values()).filter((e) => e.endable);
  if (unit.ai === 'hold') {
    endTiles = endTiles.filter((e) => e.x === unit.x && e.y === unit.y);
  }
  if (endTiles.length === 0) return wait;

  const plans = [];

  if (isHealer) {
    const allies = units.filter(
      (u) => u && u.hp > 0 && u.side === unit.side && u.id !== unit.id,
    );
    for (const tile of endTiles) {
      for (const ally of allies) {
        if (!canHealTarget(unit, ally, map, tile.x, tile.y)) continue;
        const missing = ally.maxHp - ally.hp;
        const healed = Math.min(missing, healAmount(unit));
        const score = healed * 2.2
          + (missing / ally.maxHp) * 14
          + terrainScore(map, tile.x, tile.y)
          - tile.cost * 0.15
          - Math.max(0, 4 - nearestFoeDist(foes, tile.x, tile.y)) * 1.2;
        plans.push({
          score,
          moveTo: { x: tile.x, y: tile.y },
          path: pathTo(range, tile.x, tile.y),
          action: { kind: 'heal', targetId: ally.id },
        });
      }
    }
    if (plans.length > 0) return choose(plans, rng, diff);
    // No one to heal: keep a safe distance from foes, prefer good terrain.
    if (unit.ai === 'hold') return wait;
    for (const tile of endTiles) {
      const d = nearestFoeDist(foes, tile.x, tile.y);
      const score = Math.min(d, 6) * 2
        + terrainScore(map, tile.x, tile.y)
        - tile.cost * 0.2;
      plans.push({
        score,
        moveTo: { x: tile.x, y: tile.y },
        path: pathTo(range, tile.x, tile.y),
        action: { kind: 'wait' },
      });
    }
    return choose(plans, rng, diff);
  }

  // Attack plans: every end tile x every attackable target.
  const focusBonus = diff === 'easy' ? 0 : (diff === 'hard' ? 16 : 10);
  const killBonus = diff === 'hard' ? 55 : 40;
  for (const tile of endTiles) {
    const targets = targetsFrom(map, unit, units, tile.x, tile.y);
    for (const target of targets) {
      const fc = forecast(unit, target, map, { attX: tile.x, attY: tile.y, units });
      const ev = Math.min(expectedDamage(fc.att), target.hp);
      let score = ev * 2;
      // Kill potential: full damage would finish the target.
      if (fc.att.dmg * fc.att.strikes >= target.hp && fc.att.dmg > 0) {
        score += killBonus * (fc.att.hit / 100);
      }
      // Focus wounded targets.
      score += (1 - target.hp / target.maxHp) * focusBonus;
      // Boss/lord targets are worth extra attention.
      if (target.boss || target.isLord) score += 8;
      // Counter risk, heavier when this unit is already hurt.
      if (fc.def) {
        const counterEv = Math.min(expectedDamage(fc.def), unit.hp);
        const frailty = 0.7 + (1 - unit.hp / unit.maxHp) * 1.1;
        score -= counterEv * frailty;
        if (fc.def.dmg * fc.def.strikes >= unit.hp && fc.def.dmg > 0) {
          score -= 30 * (fc.def.hit / 100);
        }
      }
      score += terrainScore(map, tile.x, tile.y);
      score -= tile.cost * 0.15;
      plans.push({
        score,
        moveTo: { x: tile.x, y: tile.y },
        path: pathTo(range, tile.x, tile.y),
        action: { kind: 'attack', targetId: target.id },
      });
    }
  }

  const attackPlans = plans.filter((p) => p.score > 1);
  if (attackPlans.length > 0) return choose(attackPlans, rng, diff);
  if (unit.ai === 'hold' || foes.length === 0) return wait;

  // No worthwhile attack: advance toward the nearest foe.
  const advance = [];
  for (const tile of endTiles) {
    const d = nearestFoeDist(foes, tile.x, tile.y);
    const score = -d * 4
      + terrainScore(map, tile.x, tile.y)
      - tile.cost * 0.1;
    advance.push({
      score,
      moveTo: { x: tile.x, y: tile.y },
      path: pathTo(range, tile.x, tile.y),
      action: { kind: 'wait' },
    });
  }
  return choose(advance, rng, diff);
}

/** Pick the best plan (easy: random among top 3), deterministic ties. */
function choose(plans, rng, difficulty) {
  const sorted = plans.slice().sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.moveTo.y !== b.moveTo.y) return a.moveTo.y - b.moveTo.y;
    if (a.moveTo.x !== b.moveTo.x) return a.moveTo.x - b.moveTo.x;
    const at = a.action.targetId || '';
    const bt = b.action.targetId || '';
    return at < bt ? -1 : (at > bt ? 1 : 0);
  });
  let chosen = sorted[0];
  if (difficulty === 'easy' && rng && sorted.length > 1) {
    chosen = rng.pick(sorted.slice(0, Math.min(3, sorted.length)));
  }
  return {
    moveTo: chosen.moveTo,
    path: chosen.path,
    action: chosen.action,
    score: chosen.score,
  };
}
