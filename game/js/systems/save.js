// save.js — campaign persistence in localStorage, fully guarded.

export const SAVE_KEY = 'cinderbanner-save-v1';

/** A fresh save object with the canonical shape. */
export function defaultSave() {
  return {
    gold: 600,
    cleared: [],
    roster: null,
    fallen: [],
    records: { wins: 0, losses: 0, kills: 0, turns: 0, crits: 0, healed: 0, bestTurns: {} },
    achievements: [],
    settings: { permadeath: true, muted: false, fastAnim: false, difficulty: 'normal' },
    score: 0,
    skirmishWins: 0,
  };
}

function storage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch (err) {
    // Access itself can throw in some sandboxed frames.
  }
  return null;
}

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Merge a parsed save over defaults so missing/old fields stay sane. */
function normalize(raw) {
  const save = defaultSave();
  if (!isPlainObject(raw)) return save;
  if (Number.isFinite(raw.gold)) save.gold = raw.gold;
  if (Array.isArray(raw.cleared)) save.cleared = raw.cleared.slice();
  if (Array.isArray(raw.roster)) save.roster = raw.roster;
  if (Array.isArray(raw.fallen)) save.fallen = raw.fallen.slice();
  if (isPlainObject(raw.records)) {
    for (const k of ['wins', 'losses', 'kills', 'turns', 'crits', 'healed']) {
      if (Number.isFinite(raw.records[k])) save.records[k] = raw.records[k];
    }
    if (isPlainObject(raw.records.bestTurns)) {
      save.records.bestTurns = Object.assign({}, raw.records.bestTurns);
    }
  }
  if (Array.isArray(raw.achievements)) save.achievements = raw.achievements.slice();
  if (isPlainObject(raw.settings)) {
    save.settings.permadeath = raw.settings.permadeath !== false;
    save.settings.muted = raw.settings.muted === true;
    save.settings.fastAnim = raw.settings.fastAnim === true;
    if (['easy', 'normal', 'hard'].includes(raw.settings.difficulty)) {
      save.settings.difficulty = raw.settings.difficulty;
    }
  }
  if (Number.isFinite(raw.score)) save.score = raw.score;
  if (Number.isFinite(raw.skirmishWins)) save.skirmishWins = raw.skirmishWins;
  return save;
}

/** Load the save; returns a default save when absent or unreadable. */
export function loadSave() {
  const store = storage();
  if (!store) return defaultSave();
  try {
    const text = store.getItem(SAVE_KEY);
    if (!text) return defaultSave();
    return normalize(JSON.parse(text));
  } catch (err) {
    return defaultSave();
  }
}

/** Persist the save. Returns true on success, false when unavailable. */
export function storeSave(save) {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(normalize(save)));
    return true;
  } catch (err) {
    return false;
  }
}
