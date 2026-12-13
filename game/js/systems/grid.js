// grid.js — map geometry: terrain lookup, Dijkstra movement range with
// zone-of-control, line of sight, attack rings and threat union.

import { terrainById } from '../data/terrain.js';
import { CLASS_BY_ID, PROMOTIONS } from '../data/classes.js';
import { WEAPON_BY_ID } from '../data/weapons.js';
import { SKILL_BY_ID } from '../data/skills.js';

/** Skill kind of a unit ('crit'|'terrain'|...), '' when none/unknown. */
export function skillKindOf(unit) {
  if (!unit || !unit.skillId) return '';
  const skill = SKILL_BY_ID[unit.skillId];
  return skill ? skill.kind : '';
}

/** True for a side's standard-bearer: isLord flag or (promoted) lord class. */
export function isLordUnit(unit) {
  return !!unit && (!!unit.isLord
    || unit.classId === 'bannerlord' || unit.classId === 'emberlord');
}

/**
 * Ember Standard (signature mechanic): true when `unit` stands within
 * 3 tiles of a living lord of its own side (the lord itself counts).
 * Optional (x, y) overrides the unit's tile — the AI/forecast use it for
 * hypothetical positions. Combat grants +10 hit / +10 avoid under it.
 */
export function standardAura(units, unit, x, y) {
  if (!units || !unit) return false;
  const ux = x == null ? unit.x : x;
  const uy = y == null ? unit.y : y;
  for (const u of units) {
    if (!u || u.hp <= 0 || u.side !== unit.side || !isLordUnit(u)) continue;
    if (manhattan(ux, uy, u.x, u.y) <= 3) return true;
  }
  return false;
}

/** Canonical map key for a tile. */
export function key(x, y) {
  return x + ',' + y;
}

/** Inverse of key(): "x,y" -> {x, y}. */
export function parseKey(k) {
  const i = String(k).indexOf(',');
  return { x: Number(String(k).slice(0, i)), y: Number(String(k).slice(i + 1)) };
}

export function manhattan(x0, y0, x1, y1) {
  return Math.abs(x1 - x0) + Math.abs(y1 - y0);
}

export function inBounds(map, x, y) {
  return !!map && x >= 0 && y >= 0 && x < map.w && y < map.h;
}

/** Terrain object at a tile (plain fallback for out-of-bounds/unknown). */
export function terrainAt(map, x, y) {
  if (!inBounds(map, x, y)) return terrainById('plain');
  return terrainById(map.tiles[y * map.w + x]) || terrainById('plain');
}

/** Movement type of a unit, resolved through its class definition. */
export function moveTypeOf(unit) {
  if (!unit) return 'foot';
  if (unit.moveType) return unit.moveType;
  const cls = CLASS_BY_ID[unit.classId] || (PROMOTIONS && PROMOTIONS[unit.classId]);
  return (cls && cls.moveType) || 'foot';
}

/**
 * Cost for `unit` to enter tile (x,y). 99 = impassable.
 * Flyers pay 1 everywhere except walls (99); they may cross water.
 * Horses pay +1 in forest and mountains. Forestwalker skill (kind
 * 'terrain') pays 1 for forest and hill. Everyone else pays base cost.
 */
export function tileCost(map, unit, x, y) {
  if (!inBounds(map, x, y)) return 99;
  const t = terrainAt(map, x, y);
  const mt = moveTypeOf(unit);
  if (mt === 'fly') {
    return t.id === 'wall' ? 99 : 1;
  }
  if (t.moveCost >= 99) return 99;
  if (skillKindOf(unit) === 'terrain' && (t.id === 'forest' || t.id === 'hill')) {
    return 1;
  }
  let cost = t.moveCost;
  if (mt === 'horse' && (t.id === 'forest' || t.id === 'mountain')) cost += 1;
  return cost;
}

/** Living unit standing on (x,y), or null. */
export function unitAt(units, x, y) {
  if (!units) return null;
  for (const u of units) {
    if (u && u.hp > 0 && u.x === x && u.y === y) return u;
  }
  return null;
}

function isEnemyOf(unit, other) {
  return other && other.hp > 0 && other.side !== unit.side;
}

/** True if tile (x,y) is orthogonally adjacent to a living enemy of unit. */
export function inZoneOfControl(units, unit, x, y) {
  for (const u of units || []) {
    if (isEnemyOf(unit, u) && manhattan(x, y, u.x, u.y) === 1) return true;
  }
  return false;
}

/**
 * Dijkstra movement range for `unit`.
 * Returns Map key -> {x, y, cost, prevKey, endable}.
 * Rules: impassable terrain (cost 99) cannot be entered; enemy tiles
 * cannot be entered at all; ally tiles may be passed through but not
 * ended on (those entries carry endable:false); entering a tile adjacent
 * to a living enemy (zone of control) ends movement there — flyers ignore
 * ZoC; the start tile is included at cost 0 and may always be left.
 */
export function moveRange(map, unit, units) {
  const range = new Map();
  if (!map || !unit) return range;
  const mov = Math.max(0, (unit.stats && unit.stats.mov) || 0);
  const flyer = moveTypeOf(unit) === 'fly';
  const startKey = key(unit.x, unit.y);
  range.set(startKey, { x: unit.x, y: unit.y, cost: 0, prevKey: null, endable: true });

  // Simple priority queue by repeated min-scan; maps are <= 16x12.
  const open = [{ x: unit.x, y: unit.y, cost: 0 }];
  const settled = new Set();
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].cost < open[bestIdx].cost) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const curKey = key(cur.x, cur.y);
    if (settled.has(curKey)) continue;
    const curEntry = range.get(curKey);
    if (!curEntry || cur.cost > curEntry.cost) continue;
    settled.add(curKey);

    // Zone of control: a tile entered next to an enemy is a dead end
    // (the start tile is exempt so a surrounded unit can still retreat).
    if (!flyer && curKey !== startKey && inZoneOfControl(units, unit, cur.x, cur.y)) {
      continue;
    }

    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(map, nx, ny)) continue;
      const step = tileCost(map, unit, nx, ny);
      if (step >= 99) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.id !== unit.id && occupant.side !== unit.side) {
        continue; // cannot enter an enemy tile
      }
      const nCost = cur.cost + step;
      if (nCost > mov) continue;
      const nKey = key(nx, ny);
      const existing = range.get(nKey);
      if (existing && existing.cost <= nCost) continue;
      range.set(nKey, {
        x: nx,
        y: ny,
        cost: nCost,
        prevKey: curKey,
        // May pass through allies, but nobody may end on an occupied tile.
        endable: !occupant || occupant.id === unit.id,
      });
      open.push({ x: nx, y: ny, cost: nCost });
    }
  }
  return range;
}

/** Reconstruct the path start..end from a moveRange map. [] if unreachable. */
export function pathTo(range, x, y) {
  if (!range || !range.has(key(x, y))) return [];
  const path = [];
  let k = key(x, y);
  const guard = new Set();
  while (k && !guard.has(k)) {
    guard.add(k);
    const entry = range.get(k);
    if (!entry) break;
    path.push({ x: entry.x, y: entry.y });
    k = entry.prevKey;
  }
  path.reverse();
  return path;
}

/**
 * Line of sight between tile centers via dense sampling.
 * Forest and wall tiles block; the two endpoint tiles never block
 * (so a unit in a forest can shoot out, and can be shot at).
 */
export function lineOfSight(map, x0, y0, x1, y1) {
  if (x0 === x1 && y0 === y1) return true;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(8, Math.ceil(dist * 16));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    const tx = Math.round(px);
    const ty = Math.round(py);
    if ((tx === x0 && ty === y0) || (tx === x1 && ty === y1)) continue;
    if (terrainAt(map, tx, ty).blocksLos) return false;
  }
  return true;
}

/** Weapon definition equipped by a unit, or null. */
export function weaponOf(unit) {
  if (!unit || !unit.weaponId) return null;
  return WEAPON_BY_ID[unit.weaponId] || null;
}

/**
 * Tiles in the unit's weapon range ring as seen from (fromX, fromY).
 * Ranged tiles (distance >= 2) additionally require line of sight.
 * Staff rings are included (the UI uses them for heal targeting);
 * threatTiles() excludes staff users explicitly.
 */
export function attackTiles(map, unit, fromX, fromY) {
  const out = [];
  const weapon = weaponOf(unit);
  if (!map || !weapon) return out;
  const minR = weapon.minR || 1;
  const maxR = weapon.maxR || 1;
  for (let dy = -maxR; dy <= maxR; dy++) {
    for (let dx = -maxR; dx <= maxR; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d < minR || d > maxR) continue;
      const x = fromX + dx;
      const y = fromY + dy;
      if (!inBounds(map, x, y)) continue;
      if (d >= 2 && !lineOfSight(map, fromX, fromY, x, y)) continue;
      out.push({ x, y });
    }
  }
  return out;
}

/** Enemy units attackable by `unit` standing on (fromX, fromY). */
export function targetsFrom(map, unit, units, fromX, fromY) {
  const weapon = weaponOf(unit);
  if (!weapon || weapon.type === 'staff') return [];
  const tiles = new Set(attackTiles(map, unit, fromX, fromY).map((t) => key(t.x, t.y)));
  return (units || []).filter(
    (u) => isEnemyOf(unit, u) && tiles.has(key(u.x, u.y)),
  );
}

/**
 * Union of tiles threatened by living units of `side`: for each such unit,
 * its attack ring from every tile it could end its move on.
 * Staff users threaten nothing. Returns a Set of keys.
 */
export function threatTiles(map, units, side) {
  const threat = new Set();
  if (!map || !units) return threat;
  for (const unit of units) {
    if (!unit || unit.hp <= 0 || unit.side !== side) continue;
    const weapon = weaponOf(unit);
    if (!weapon || weapon.type === 'staff') continue;
    const range = moveRange(map, unit, units);
    for (const entry of range.values()) {
      if (!entry.endable) continue;
      for (const t of attackTiles(map, unit, entry.x, entry.y)) {
        threat.add(key(t.x, t.y));
      }
    }
  }
  return threat;
}
