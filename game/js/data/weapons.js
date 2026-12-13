// All sixteen weapons, indexed by id and filterable by type.
import { WEAPONS_A } from './weapons-a.js';
import { WEAPONS_B } from './weapons-b.js';

export const WEAPONS = [...WEAPONS_A, ...WEAPONS_B];
export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
export function weaponsOfType(t) { return WEAPONS.filter(w => w.type === t); }
