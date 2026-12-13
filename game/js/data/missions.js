// All fourteen campaign missions in play order, indexed by id.
import { MISSIONS_1 } from './missions-1.js';
import { MISSIONS_2 } from './missions-2.js';
import { MISSIONS_3 } from './missions-3.js';
import { MISSIONS_4 } from './missions-4.js';

export const MISSIONS = [...MISSIONS_1, ...MISSIONS_2, ...MISSIONS_3, ...MISSIONS_4];
export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map(m => [m.id, m]));
