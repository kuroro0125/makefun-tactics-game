// CINDERBANNER orchestration: screens, battle flow, enemy phase, save, shots.
import { MISSIONS } from './data/missions.js';
import { TERRAIN_BY_CHAR, terrainById } from './data/terrain.js';
import { ROSTER_SEED, ENEMY_NAMES } from './data/names.js';
import { ACHIEVEMENTS } from './data/achievements.js';
import { VICTORY_LINES, DEFEAT_LINES, LEVELUP_LINES } from './data/dialogue.js';
import { WEAPON_BY_ID } from './data/weapons.js';
import { ITEMS } from './data/items.js';
import { makeRng } from './systems/rng.js';
import { key, parseKey, terrainAt, unitAt, moveRange, pathTo, attackTiles, targetsFrom, threatTiles } from './systems/grid.js';
import { forecast, resolveCombat, healAmount } from './systems/combat.js';
import { planUnit } from './systems/ai.js';
import { createUnit, expGain, gainExp, canPromote, promote } from './systems/progression.js';
import { checkObjective, objectiveText } from './systems/objectives.js';
import { defaultSave, loadSave, storeSave } from './systems/save.js';
import { runSelfTests } from './systems/selftest.js';
import { drawBoard, TILE } from './ui/board.js';
import { drawTitleScene } from './ui/title.js';
import { portraitCanvas } from './ui/portrait.js';
import { el, byId, classOf, weaponOf, skillOf, renderTopBar, renderUnitCard, renderForecast, renderTurnStrip, feedLog, legendCard } from './ui/hud.js';
import { missionPanel, shopPanel, ledgerPanel, rosterPanel, helpPanel, skirmishPanel, rosterCard } from './ui/panels.js';
import * as sfx from './ui/audio.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SELFTEST = params.get('selftest');
const OBJECTIVE_LABEL = { rout: 'Rout the enemy', boss: 'Defeat the boss', defend: 'Defend the standard', seize: 'Seize the marked tile', escape: 'The lord must escape' };
const clone = (o) => JSON.parse(JSON.stringify(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let save = loadSave() || defaultSave();
if (!save.settings) save.settings = { permadeath: true, muted: false, fastAnim: false, difficulty: 'normal' };
if (!save.records) save.records = { wins: 0, losses: 0, kills: 0, turns: 0, crits: 0, healed: 0, bestTurns: {} };
sfx.setMuted(!!save.settings.muted);
let screenToken = 0; // invalidates rAF loops when the screen changes
let B = null;        // battle state

function persist() { if (!SHOT) storeSave(save); }
// BGM theme switch ('title' | 'battle'); no-op if the export is missing.
function bgm(kind) { if (typeof sfx.startBgm === 'function') sfx.startBgm(kind); }

// Shared convoy of healing draughts (vulnerary/elixir), bought at the camp
// market and drunk in battle via the Item action. Kept under its own storage
// key because the campaign save shape is fixed; never touched in shot mode.
const CONVOY_KEY = 'cinderbanner-convoy-v1';
function loadConvoy() {
  if (SHOT) return { vulnerary: 2, elixir: 1 };
  try {
    const raw = JSON.parse(localStorage.getItem(CONVOY_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return { vulnerary: Math.max(0, raw.vulnerary | 0), elixir: Math.max(0, raw.elixir | 0) };
    }
  } catch (e) { /* fall through to the starting stock */ }
  return { vulnerary: 2, elixir: 0 };
}
let convoy = loadConvoy();
function persistConvoy() {
  if (SHOT) return;
  try { localStorage.setItem(CONVOY_KEY, JSON.stringify(convoy)); } catch (e) { /* storage unavailable */ }
}
const convoyTotal = () => (convoy.vulnerary || 0) + (convoy.elixir || 0);
function quoteFor(name) {
  const seed = (ROSTER_SEED || []).find((r) => r.name === name);
  return seed ? seed.quote : null;
}
function toast(html) {
  let box = app.querySelector('.toasts');
  if (!box) { box = el('div', 'toasts'); app.appendChild(box); }
  const t = el('div', 'toast'); t.innerHTML = html;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 450); }, 3400);
}

// ---------- roster ----------
function ensureRoster() {
  if (Array.isArray(save.roster) && save.roster.length) {
    save.roster.forEach((u) => {
      u.side = 'player'; u.acted = false;
      if (!(u.hp > 0)) u.hp = u.maxHp;
      if (u.classId === 'bannerlord') u.isLord = true;
    });
    return save.roster;
  }
  const rng = makeRng('cinderbanner-roster');
  save.roster = (ROSTER_SEED || []).map((seed, i) => {
    const u = createUnit({
      classId: seed.classId, level: seed.level || 1, side: 'player', x: i, y: 0,
      name: seed.name, weaponId: seed.weaponId, hue: seed.hue, ai: 'aggressive',
    }, rng);
    u.isLord = seed.classId === 'bannerlord';
    return u;
  });
  persist();
  return save.roster;
}

// ---------- achievements (explicit conditions by achievement ID) ----------
function chapterLastMissionId(chapter) {
  const inChapter = (MISSIONS || []).filter((m) => m.chapter === chapter);
  return inChapter.length ? inChapter[inChapter.length - 1].id : null;
}
function checkAchievements(ctx) {
  ctx = ctx || {};
  const have = new Set(save.achievements || []);
  const rec = save.records;
  const roster = save.roster || [];
  const cleared = new Set(save.cleared || []);
  const conditions = {
    'first-ember': () => (rec.wins || 0) >= 1,
    'chapter-one': () => cleared.has(chapterLastMissionId(1)),
    'chapter-two': () => cleared.has(chapterLastMissionId(2)),
    'chapter-three': () => cleared.has(chapterLastMissionId(3)),
    campaign: () => (MISSIONS || []).length > 0 && (MISSIONS || []).every((m) => cleared.has(m.id)),
    'rout-master': () => !!ctx.routed,
    'boss-slayer': () => !!ctx.bossKilled,
    flawless: () => !!ctx.flawless,
    'swift-victory': () => ctx.turnsUsed != null && ctx.turnsUsed <= 6,
    promotion: () => !!ctx.promoted || roster.some((u) => u.promoted),
    'level-ten': () => roster.some((u) => (u.level || 1) >= 10),
    'rich-company': () => (save.gold || 0) >= 5000,
    skirmisher: () => (save.skirmishWins || 0) >= 1,
    'skirmish-veteran': () => (save.skirmishWins || 0) >= 5,
    'crit-storm': () => (rec.crits || 0) >= 10,
    healer: () => (rec.healed || 0) >= 100,
  };
  for (const a of ACHIEVEMENTS || []) {
    if (have.has(a.id)) continue;
    const cond = conditions[a.id];
    if (cond && cond()) {
      have.add(a.id);
      toast(`✦ Honour earned: <b>${a.name}</b>`);
      sfx.coin();
    }
  }
  save.achievements = [...have];
}

// ---------- generic screen mount ----------
function mount(node) {
  screenToken++;
  app.innerHTML = '';
  app.appendChild(node);
  return screenToken;
}

// ---------- title ----------
function showTitle() {
  bgm('title');
  ensureRoster();
  const scr = el('div', 'title-screen');
  const canvas = document.createElement('canvas');
  canvas.id = 'title-scene';
  scr.appendChild(canvas);
  scr.appendChild(el('div', 'title-vignette'));
  const panel = el('div', 'title-panel');
  panel.appendChild(el('div', 'title-kicker', 'A TURN-BASED TACTICS CAMPAIGN'));
  const logo = el('div', 'title-logo');
  logo.innerHTML = 'CINDER<em>BANNER</em>';
  panel.appendChild(logo);
  panel.appendChild(el('p', 'title-tag',
    'Command a mercenary company carrying the last ember-standard across a drowned, ash-grey coast. 14 missions · 10 classes · weapon triangle · permadeath if you dare.'));
  const menu = el('div', 'title-menu');
  const mkBtn = (label, cls, fn) => {
    const b = el('button', 'btn ' + (cls || ''), label);
    b.onclick = () => { sfx.click(); fn(); };
    menu.appendChild(b);
    return b;
  };
  const clearedCount = (save.cleared || []).length;
  mkBtn(clearedCount ? `⚑ Continue Campaign (${clearedCount}/${(MISSIONS || []).length})` : '⚑ Begin the Campaign', 'primary', showMissions);
  mkBtn('⚔ Skirmish', '', () => mount(skirmishPanel({
    onBack: showTitle,
    onStart: ({ mission, enemyCount, difficulty }) => showBrief(mission, { skirmish: true, enemyCount, difficulty }),
  })));
  mkBtn('⚖ Camp Market', '', () => showShop(showTitle));
  mkBtn('☰ War Ledger', '', () => mount(ledgerPanel(save, ensureRoster(), { onBack: showTitle })));
  mkBtn('? How to Play', '', () => mount(helpPanel({ onBack: showTitle })));
  panel.appendChild(menu);
  const toggles = el('div', 'title-toggles');
  const toggle = (label, get, set) => {
    const b = el('button', 'toggle' + (get() ? ' on' : ''));
    b.appendChild(el('span', 'dot'));
    b.appendChild(el('span', null, label));
    b.onclick = () => { set(!get()); persist(); sfx.click(); showTitle(); };
    toggles.appendChild(b);
  };
  toggle('Permadeath', () => save.settings.permadeath, (v) => { save.settings.permadeath = v; });
  toggle('Fast animation', () => save.settings.fastAnim, (v) => { save.settings.fastAnim = v; });
  toggle('Muted', () => save.settings.muted, (v) => { save.settings.muted = v; sfx.setMuted(v); });
  const diff = el('button', 'toggle on');
  diff.appendChild(el('span', 'dot'));
  diff.appendChild(el('span', null, 'Difficulty: ' + (save.settings.difficulty || 'normal')));
  diff.onclick = () => {
    const order = ['easy', 'normal', 'hard'];
    const i = order.indexOf(save.settings.difficulty || 'normal');
    save.settings.difficulty = order[(i + 1) % 3];
    persist(); sfx.click(); showTitle();
  };
  toggles.appendChild(diff);
  panel.appendChild(toggles);
  scr.appendChild(panel);
  scr.appendChild(el('div', 'title-foot', 'Mouse / touch · WASD/arrows + Enter · E end turn · T danger zone · M mute'));
  const recs = el('div', 'title-records');
  [['SCORE', save.score || 0], ['GOLD', (save.gold || 0) + ' g'], ['WINS', save.records.wins || 0]].forEach(([l, v]) => {
    const c = el('span', 'chip');
    c.appendChild(el('span', 'lbl', l)); c.appendChild(el('b', null, String(v)));
    recs.appendChild(c);
  });
  scr.appendChild(recs);
  const token = mount(scr);
  const ctx = canvas.getContext('2d');
  const t0 = performance.now();
  const frame = (now) => {
    if (token !== screenToken) return;
    const w = scr.clientWidth || innerWidth, h = scr.clientHeight || innerHeight;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    drawTitleScene(ctx, w, h, (now - t0) / 1000);
    if (SHOT) document.title = 'shot-ready';
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function showMissions() {
  bgm('title');
  mount(missionPanel(save, {
    onBack: showTitle,
    onPick: (m) => showBrief(m, {}),
    onShop: () => showShop(showMissions),
    onLedger: () => mount(ledgerPanel(save, ensureRoster(), { onBack: showMissions })),
  }));
}

// ---------- shop ----------
function showShop(backFn) {
  const roster = ensureRoster();
  mount(shopPanel(save, roster, {
    onBack: backFn,
    convoy,
    onBuy: (item, unit) => {
      if ((save.gold || 0) < item.price) return { ok: false, message: 'Not enough gold.' };
      let message = '';
      if (item.kind === 'heal') {
        // Draughts join the shared convoy; any banner drinks one in battle.
        convoy[item.id] = (convoy[item.id] || 0) + 1;
        persistConvoy();
        message = `${item.name} added to the convoy (now ${convoy[item.id]}). Use it via the Item action in battle.`;
        sfx.coin();
      } else if (!unit) {
        return { ok: false, message: 'No banner chosen.' };
      } else if (item.kind === 'promote') {
        if (!canPromote(unit)) return { ok: false, message: `${unit.name} cannot promote yet (needs Lv 8+ and a promotion path).` };
        const res = promote(unit);
        unit.promoted = true;
        const toCls = classOf(unit);
        message = `${unit.name} promoted${res && res.to ? ' to ' + (toCls ? toCls.name : res.to) : ''}!`;
        sfx.levelup();
        checkAchievements({ promoted: true });
      } else if (item.kind === 'weapon') {
        const wep = byId(WEAPON_BY_ID, item.weaponId);
        const cls = classOf(unit);
        const wType = item.weaponType || (wep && wep.type);
        if (wType && cls && !(cls.weapons || []).includes(wType)) {
          return { ok: false, message: `${unit.name} (${cls.name}) cannot wield ${wType}s.` };
        }
        if (!item.weaponId) return { ok: false, message: 'That weapon is not in stock.' };
        unit.weaponId = item.weaponId;
        message = `${unit.name} now carries ${wep ? wep.name : item.name}.`;
        sfx.coin();
      } else if (item.kind === 'stat') {
        const text = `${item.id} ${item.name} ${item.desc || ''}`.toLowerCase();
        const statMap = [['str', /str|strength|power|might/], ['skl', /skl|skill|dex|accuracy/],
          ['spd', /spd|speed|swift/], ['def', /def|defen[cs]e|guard|shield/], ['res', /res|resistance|ward/],
          ['luk', /luk|luck|fortune/], ['mov', /mov|movement|boots/]];
        const hitStat = statMap.find(([, re]) => re.test(text));
        const amt = item.amount || 2;
        if (/hp|health|vital|life/.test(text) && !hitStat) {
          unit.maxHp += amt; unit.hp += amt;
          message = `${unit.name}: max HP +${amt}.`;
        } else {
          const stat = hitStat ? hitStat[0] : 'str';
          unit.stats[stat] = (unit.stats[stat] || 0) + amt;
          message = `${unit.name}: ${stat.toUpperCase()} +${amt}.`;
        }
        sfx.levelup();
      } else {
        return { ok: false, message: 'The merchant shrugs.' };
      }
      save.gold -= item.price;
      checkAchievements({});
      persist();
      toast(message);
      showShop(backFn);
      return { ok: true, message };
    },
  }));
}

// ---------- brief / deploy ----------
function showBrief(mission, opts) {
  opts = opts || {};
  const roster = ensureRoster();
  const spots = mission.playerSpots || [];
  const deployCount = Math.min(spots.length || 6, roster.length);
  const chosen = new Set();
  const lord = roster.find((u) => u.isLord || u.classId === 'bannerlord');
  if (lord) chosen.add(lord.id);
  for (const u of roster) { if (chosen.size >= deployCount) break; chosen.add(u.id); }

  const scr = el('div', 'screen');
  const head = el('div', 'screen-head');
  const back = el('button', 'btn small', '◂ Back');
  back.onclick = () => (opts.skirmish ? showTitle() : showMissions());
  head.appendChild(back);
  const titles = el('div');
  titles.appendChild(el('h2', null, opts.skirmish ? mission.title + ' — Skirmish' : mission.title));
  titles.appendChild(el('div', 'sub', `Chapter ${mission.chapter} · ${OBJECTIVE_LABEL[opts.skirmish ? 'rout' : mission.objective] || mission.objective}`));
  head.appendChild(titles);
  head.appendChild(el('div', 'spacer'));
  const shopBtn = el('button', 'btn small', '⚖ Shop');
  shopBtn.onclick = () => showShop(() => showBrief(mission, opts));
  head.appendChild(shopBtn);
  const startBtn = el('button', 'btn primary', '⚔ Start Battle');
  head.appendChild(startBtn);
  scr.appendChild(head);
  const body = el('div', 'screen-body');
  const brief = el('div', 'brief-box');
  brief.appendChild(el('h3', null, 'Mission Brief'));
  const tags = el('div', 'b-obj');
  tags.appendChild(el('span', 'tag', OBJECTIVE_LABEL[opts.skirmish ? 'rout' : mission.objective] || mission.objective));
  tags.appendChild(el('span', 'tag', `${opts.skirmish ? opts.enemyCount : (mission.enemies || []).length} foes`));
  if (mission.turnLimit && !opts.skirmish) tags.appendChild(el('span', 'tag', `within ${mission.turnLimit} turns`));
  if (mission.defendTurns && !opts.skirmish) tags.appendChild(el('span', 'tag', `hold ${mission.defendTurns} turns`));
  tags.appendChild(el('span', 'tag', `reward ${opts.skirmish ? 250 + opts.enemyCount * 40 : mission.rewardGold || 0} g`));
  tags.appendChild(el('span', 'tag', save.settings.permadeath ? '☠ permadeath' : 'casual — the fallen return'));
  brief.appendChild(tags);
  brief.appendChild(el('p', null, opts.skirmish
    ? 'A free battle on a known field. Rout every rust banner and take their gold. The ledger still records the fallen.'
    : mission.brief || ''));
  if (!opts.skirmish && (mission.intro || []).length) {
    const lines = el('div', 'intro-lines');
    mission.intro.forEach((line) => lines.appendChild(el('div', 'line', line)));
    brief.appendChild(lines);
  }
  body.appendChild(brief);
  const note = el('p', 'deploy-note');
  body.appendChild(el('div', 'section-title', 'CHOOSE YOUR BANNERS'));
  body.appendChild(note);
  const grid = el('div', 'roster-grid');
  body.appendChild(grid);
  const renderDeploy = () => {
    note.textContent = `Deploying ${chosen.size} of ${deployCount} banners. The ★ lord must march. Click a card to toggle.`;
    grid.innerHTML = '';
    roster.forEach((u) => {
      grid.appendChild(rosterCard(u, {
        selected: chosen.has(u.id),
        quote: quoteFor(u.name),
        onClick: () => {
          sfx.click();
          if (chosen.has(u.id)) {
            if (u.isLord || u.classId === 'bannerlord') { toast('The lord must march.'); return; }
            chosen.delete(u.id);
          } else if (chosen.size < deployCount) chosen.add(u.id);
          else toast(`Only ${deployCount} banners can deploy here — stand one down first.`);
          renderDeploy();
        },
      }));
    });
    startBtn.disabled = chosen.size === 0;
  };
  renderDeploy();
  startBtn.onclick = () => {
    sfx.phaseHorn();
    startBattle(mission, { ...opts, deployIds: [...chosen] });
  };
  scr.appendChild(body);
  mount(scr);
}

// ---------- battle setup ----------
function buildMap(mission) {
  const rows = mission.mapRows || [];
  const h = rows.length, w = rows[0] ? rows[0].length : 0;
  const tiles = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x] || '.';
    tiles.push((TERRAIN_BY_CHAR && TERRAIN_BY_CHAR[ch]) || 'plain');
  }
  return { w, h, tiles };
}
function freeTileNear(map, units, x, y) {
  for (let r = 0; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
      const terr = terrainAt(map, nx, ny);
      if (terr && terr.moveCost >= 99) continue;
      if (unitAt(units, nx, ny)) continue;
      return { x: nx, y: ny };
    }
  }
  return null;
}
function spawnEnemy(spec, map, units, rng, idx, difficulty) {
  const spot = freeTileNear(map, units, spec.x, spec.y);
  if (!spot) return null;
  const u = createUnit({
    classId: spec.classId, level: spec.level || 1, side: 'enemy', x: spot.x, y: spot.y,
    name: spec.name || (ENEMY_NAMES || [])[Math.floor(rng.next() * (ENEMY_NAMES || ['Rust']).length)] || 'Rust',
    weaponId: spec.weaponId, ai: spec.ai || 'aggressive', boss: !!spec.boss,
    hue: 6 + Math.floor(rng.next() * 26),
  }, rng);
  u.boss = !!spec.boss;
  u.acted = false;
  // Difficulty stat modifiers: easy foes hit softer, hard foes hit harder.
  const mod = difficulty === 'easy' ? -2 : difficulty === 'hard' ? 2 : 0;
  if (mod && u.stats) {
    u.stats.str = Math.max(0, (u.stats.str || 0) + mod);
    u.stats.def = Math.max(0, (u.stats.def || 0) + mod);
  }
  units.push(u);
  return u;
}

function startBattle(mission, opts) {
  bgm('battle');
  opts = opts || {};
  const roster = ensureRoster();
  const map = buildMap(mission);
  const rng = makeRng(SHOT ? 'shot-' + SHOT : mission.id + '-' + Date.now());
  const units = [];
  const deployIds = opts.deployIds && opts.deployIds.length
    ? opts.deployIds : roster.slice(0, (mission.playerSpots || []).length).map((u) => u.id);
  const deployed = roster.filter((u) => deployIds.includes(u.id));
  deployed.forEach((ru, i) => {
    const spot = (mission.playerSpots || [])[i] || [i, map.h - 1];
    const u = clone(ru);
    u.x = spot[0]; u.y = spot[1]; u.side = 'player'; u.acted = false;
    if (!(u.hp > 0)) u.hp = u.maxHp;
    units.push(u);
  });
  let enemySpecs = clone(mission.enemies || []);
  if (opts.skirmish) {
    const want = opts.enemyCount || 8;
    const specs = [];
    for (let i = 0; i < want; i++) {
      const base = enemySpecs[i % Math.max(1, enemySpecs.length)] || { classId: 'knight', level: 3, x: map.w - 2, y: 2, weaponId: 'iron-sword', ai: 'aggressive' };
      const s = clone(base);
      s.level = (s.level || 1) + Math.floor(i / Math.max(1, enemySpecs.length));
      s.boss = false; s.name = undefined;
      if (i >= enemySpecs.length) { s.x = Math.max(0, map.w - 2 - (i % 3)); s.y = 1 + ((i * 2) % Math.max(1, map.h - 2)); }
      specs.push(s);
    }
    enemySpecs = specs;
  }
  const difficulty = opts.difficulty || save.settings.difficulty || 'normal';
  enemySpecs.forEach((spec, i) => spawnEnemy(spec, map, units, rng, i, difficulty));

  B = {
    mission: opts.skirmish
      ? { ...mission, objective: 'rout', turnLimit: 0, defendTurns: 0, reinforcements: [], seizeTile: null, escapeTile: null, rewardGold: 250 + (opts.enemyCount || 8) * 40 }
      : mission,
    skirmish: !!opts.skirmish,
    difficulty,
    map, units, rng,
    turn: 1, phase: 'player', state: 'idle', busy: false, over: false,
    selectedId: null, previewId: null, moveSet: new Set(), attackSet: new Set(),
    range: null, path: [], cursor: { x: units[0] ? units[0].x : 0, y: units[0] ? units[0].y : 0 },
    dangerOn: false, threat: null, forecastTargetId: null, pendingTargetId: null,
    preMove: null, anim: null, floaters: [], shake: 0, hpOverride: null,
    score: 0, baseScore: save.score || 0, kills: 0, bossKilled: false,
    stats: {}, levelUps: [], fallenNames: [], fastForward: false, levelupOpen: false,
    convoySnapshot: { ...convoy },
    deployIds, spawnedReinforcements: new Set(),
  };
  units.forEach((u) => { B.stats[u.id] = { dmg: 0, kills: 0, heals: 0 }; });
  buildBattleDom();
  logLine(`⚑ ${B.mission.title} — ${objectiveLabel()}`, 'sys');
  if (!opts.skirmish && (mission.intro || [])[0]) logLine(mission.intro[0], 'sys');
  spawnReinforcements(1, true);
  updateAll();
  showPhaseBanner('PLAYER PHASE', false);
  return B;
}

function objectiveLabel() {
  // Short top-bar form (full wording lives in the brief): must fit at 1280px
  // alongside every other chip, so keep it to a verb + the live count.
  const foes = B.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
  const obj = B.mission.objective;
  let text;
  if (obj === 'rout') text = `Rout — ${foes} foe${foes === 1 ? '' : 's'} left`;
  else if (obj === 'boss') text = `Slay the boss — ${foes} left`;
  else if (obj === 'defend') text = B.mission.defendTurns
    ? `Defend — turn ${Math.min(B.turn, B.mission.defendTurns)}/${B.mission.defendTurns}`
    : 'Defend the standard';
  else if (obj === 'seize') text = 'Seize the ★ tile';
  else if (obj === 'escape') text = 'Lord must escape →';
  else {
    try { text = objectiveText(B.mission, B.turn, B.units) || ''; } catch (e) { text = ''; }
    if (!text) text = OBJECTIVE_LABEL[obj] || 'Rout the enemy';
  }
  if (B.mission.turnLimit) text += ` · by T${B.mission.turnLimit}`;
  return text;
}

// ---------- battle DOM ----------
let dom = {};
function buildBattleDom() {
  const scr = el('div', 'battle');
  dom.topbar = el('div', 'topbar');
  scr.appendChild(dom.topbar);
  const main = el('div', 'battle-main');
  dom.boardWrap = el('div', 'board-wrap');
  dom.canvas = document.createElement('canvas');
  dom.canvas.id = 'board';
  dom.canvas.width = B.map.w * TILE * 2;
  dom.canvas.height = B.map.h * TILE * 2;
  dom.boardWrap.appendChild(dom.canvas);
  main.appendChild(dom.boardWrap);
  const side = el('div', 'sidebar');
  dom.forecast = el('div'); dom.forecast.style.display = 'none';
  dom.unitCard = el('div');
  dom.turnStrip = el('div');
  const logCard = el('div', 'side-card log-card');
  logCard.appendChild(el('h3', null, 'BATTLE LOG'));
  dom.log = el('div', 'log-feed');
  logCard.appendChild(dom.log);
  const hint = el('div', 'side-card hint-line');
  hint.innerHTML = '<kbd>WASD</kbd> cursor · <kbd>E</kbd> end turn · <kbd>T</kbd> danger · <kbd>Esc</kbd> cancel · <kbd>F</kbd> fast-forward';
  side.append(dom.forecast, dom.unitCard, dom.turnStrip, legendCard(), logCard, hint);
  main.appendChild(side);
  scr.appendChild(main);
  const token = mount(scr);
  dom.scr = scr;
  dom.canvas.addEventListener('click', onCanvasClick);
  dom.canvas.addEventListener('mousemove', onCanvasMove);
  dom.canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (t) handleTile(tileFromEvent(t));
    e.preventDefault();
  }, { passive: false });
  const ctx = dom.canvas.getContext('2d');
  const frame = (now) => {
    if (token !== screenToken || !B) return;
    const t = now / 1000;
    B.floaters = B.floaters.filter((f) => (f.age = (now - f.born) / 1150) < 1);
    if (B.shake > 0) B.shake = Math.max(0, B.shake - 0.55);
    drawBoard(ctx, {
      map: B.map, units: B.units, selectedId: B.selectedId,
      moveTiles: B.moveSet, attackTiles: B.attackSet,
      threatTiles: B.dangerOn ? B.threat : null,
      cursor: B.cursor, path: B.path, anim: B.anim, phase: B.phase, t,
      shake: B.shake, forecastTargetId: B.forecastTargetId,
      hpOverride: B.hpOverride, floaters: B.floaters,
      seizeTile: B.mission.seizeTile, escapeTile: B.mission.escapeTile,
    }, dom.canvas.width, dom.canvas.height);
    if (SHOT) document.title = 'shot-ready';
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
function logLine(text, kind) { if (dom.log) feedLog(dom.log, text, kind); }
function showPhaseBanner(text, enemy) {
  if (!dom.boardWrap) return;
  const old = dom.boardWrap.querySelector('.phase-banner');
  if (old) old.remove();
  const b = el('div', 'phase-banner' + (enemy ? ' enemy' : ''), text);
  dom.boardWrap.appendChild(b);
  setTimeout(() => b.remove(), 1250);
}
// End Turn is only available from a settled player-phase state: never during
// a forecast, target pick, action menu, canto, level-up card, or animation.
function canEndTurnNow() {
  return !!B && B.phase === 'player' && !B.busy && !B.over && !B.levelupOpen &&
    (B.state === 'idle' || B.state === 'selected');
}
function requestEndTurn() {
  if (!canEndTurnNow()) return;
  const unacted = B.units.filter((u) => u.side === 'player' && u.hp > 0 && !u.acted).length;
  if (unacted > 0 && !SHOT &&
      !confirm(`${unacted} banner${unacted === 1 ? ' has' : 's have'} not acted yet. End the turn anyway?`)) {
    return;
  }
  endPlayerTurn();
}
function restartMission() {
  if (!B) return;
  if (!SHOT && !confirm('Restart this mission from the beginning?')) return;
  const { mission, skirmish, deployIds, difficulty, convoySnapshot } = B;
  if (convoySnapshot) { convoy = { ...convoySnapshot }; persistConvoy(); }
  B = null;
  startBattle(mission, { skirmish, deployIds, difficulty });
}
function updateTop() {
  renderTopBar(dom.topbar, {
    score: B.baseScore + B.score, gold: save.gold || 0, turn: B.turn, phase: B.phase,
    objective: objectiveLabel(), dangerOn: B.dangerOn, muted: !!save.settings.muted,
    convoy, fastForward: B.fastForward,
    canEndTurn: canEndTurnNow(),
    onEndTurn: () => requestEndTurn(),
    onDanger: toggleDanger,
    onMute: toggleMute,
    onFastForward: () => { B.fastForward = !B.fastForward; sfx.click(); updateTop(); },
    onRestart: restartMission,
    onRetreat: () => { if (SHOT || confirm('Retreat from this battle? Progress in it is lost.')) { B = null; showMissions(); } },
  });
}
function cursorUnit() { return unitAt(B.units, B.cursor.x, B.cursor.y) || null; }
function updateCard() {
  const sel = B.units.find((u) => u.id === B.selectedId);
  const unit = sel || cursorUnit();
  let terr = null;
  try { terr = terrainAt(B.map, unit ? unit.x : B.cursor.x, unit ? unit.y : B.cursor.y); } catch (e) { terr = null; }
  renderUnitCard(dom.unitCard, unit && unit.hp > 0 ? unit : null, terr);
}
function updateAll() {
  updateTop(); updateCard();
  renderTurnStrip(dom.turnStrip, B.units, B.phase);
}
function toggleDanger() {
  B.dangerOn = !B.dangerOn;
  if (B.dangerOn) refreshThreat();
  sfx.click(); updateTop();
}
function refreshThreat() {
  try { B.threat = new Set([...threatTiles(B.map, B.units, 'enemy')].map((k) => {
    const p = parseKeySafe(k); return p ? `${p.x},${p.y}` : String(k);
  })); } catch (e) { B.threat = new Set(); }
}
function parseKeySafe(k) {
  try {
    const p = parseKey(k);
    if (Array.isArray(p)) return { x: p[0], y: p[1] };
    if (p && typeof p.x === 'number') return p;
  } catch (e) { /* fall through */ }
  const m = String(k).match(/(-?\d+)\D+(-?\d+)/);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
}
function toggleMute() {
  save.settings.muted = !save.settings.muted;
  sfx.setMuted(save.settings.muted);
  persist(); updateTop();
}

// ---------- selection & overlays ----------
function computeOverlays(unit) {
  B.range = moveRange(B.map, unit, B.units);
  const move = new Set(), attack = new Set();
  const wep = weaponOf(unit);
  const ends = [];
  B.range.forEach((cell) => {
    const occ = unitAt(B.units, cell.x, cell.y);
    if (occ && occ.id !== unit.id) return; // may pass allies, never end on anyone
    move.add(`${cell.x},${cell.y}`);
    ends.push(cell);
  });
  if (wep && wep.type !== 'staff') {
    for (const cell of ends) {
      for (const t of attackTiles(B.map, unit, cell.x, cell.y)) {
        const k = `${t.x},${t.y}`;
        if (!move.has(k)) attack.add(k);
      }
    }
  }
  B.moveSet = move; B.attackSet = attack;
}
function clearOverlays() {
  B.moveSet = new Set(); B.attackSet = new Set(); B.path = []; B.range = null;
}
function selectUnit(unit) {
  B.selectedId = unit.id; B.previewId = null; B.state = 'selected';
  B.cursor = { x: unit.x, y: unit.y };
  computeOverlays(unit);
  sfx.select(); updateAll();
}
function deselect() {
  B.selectedId = null; B.state = 'idle'; B.forecastTargetId = null;
  clearOverlays(); hideForecast(); hideActionMenu(); updateAll();
}
function previewEnemy(unit) {
  B.previewId = unit.id; B.selectedId = null; B.state = 'idle';
  const range = moveRange(B.map, unit, B.units);
  const attack = new Set();
  range.forEach((cell) => {
    const occ = unitAt(B.units, cell.x, cell.y);
    if (occ && occ.id !== unit.id) return;
    for (const t of attackTiles(B.map, unit, cell.x, cell.y)) attack.add(`${t.x},${t.y}`);
  });
  B.moveSet = new Set(); B.attackSet = attack; B.path = [];
  sfx.click(); updateAll();
}

// ---------- input ----------
function tileFromEvent(e) {
  const rect = dom.canvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - rect.left) / rect.width) * B.map.w);
  const y = Math.floor(((e.clientY - rect.top) / rect.height) * B.map.h);
  return { x: Math.max(0, Math.min(B.map.w - 1, x)), y: Math.max(0, Math.min(B.map.h - 1, y)) };
}
function onCanvasClick(e) { handleTile(tileFromEvent(e)); }
function onCanvasMove(e) {
  if (!B || B.busy) return;
  const tile = tileFromEvent(e);
  if (tile.x === B.cursor.x && tile.y === B.cursor.y) return;
  B.cursor = tile;
  if (B.state === 'selected' && B.range && B.moveSet.has(`${tile.x},${tile.y}`)) {
    B.path = pathTo(B.range, tile.x, tile.y) || [];
  } else if (B.state === 'selected') B.path = [];
  updateCard();
}
async function handleTile(tile) {
  if (!B || B.over || B.levelupOpen) return;
  if (B.phase === 'enemy' || B.busy) {
    if (!B.fastForward) { B.fastForward = true; updateTop(); }
    return;
  }
  B.cursor = tile;
  const clicked = unitAt(B.units, tile.x, tile.y);
  const sel = B.units.find((u) => u.id === B.selectedId);

  if (B.state === 'target-attack' && sel) {
    if (clicked && clicked.side === 'enemy' && clicked.hp > 0 &&
        targetsFrom(B.map, sel, B.units, sel.x, sel.y).some((t) => t.id === clicked.id)) {
      openForecast(sel, clicked);
    } else { showActionMenu(sel); }
    return;
  }
  if (B.state === 'target-heal' && sel) {
    if (clicked && healTargets(sel).some((t) => t.id === clicked.id)) await doHeal(sel, clicked);
    else showActionMenu(sel);
    return;
  }
  if (B.state === 'target-refresh' && sel) {
    if (clicked && refreshTargets(sel).some((t) => t.id === clicked.id)) {
      clicked.acted = false;
      logLine(`♪ ${sel.name} refreshes ${clicked.name} — they can act again!`, 'heal');
      sfx.heal();
      await grantExp(sel, 12);
      finishUnit(sel);
    } else showActionMenu(sel);
    return;
  }
  if (B.state === 'forecast') return;
  if (B.state === 'canto' && sel) {
    if (B.moveSet.has(`${tile.x},${tile.y}`) && !(clicked && clicked.id !== sel.id)) {
      const path = pathTo(B.range, tile.x, tile.y) || [];
      await animateMove(sel, path);
      logLine(`➜ ${sel.name} cantos away.`, 'sys');
    }
    finishUnit(sel);
    return;
  }
  if (B.state === 'menu') return; // must pick from the menu
  if (B.state === 'selected' && sel) {
    if (clicked && clicked.id === sel.id) { B.preMove = { x: sel.x, y: sel.y }; showActionMenu(sel); return; }
    if (clicked && clicked.side === 'player' && !clicked.acted && clicked.hp > 0) { selectUnit(clicked); return; }
    if (B.moveSet.has(`${tile.x},${tile.y}`) && !clicked) {
      B.preMove = { x: sel.x, y: sel.y };
      const path = pathTo(B.range, tile.x, tile.y) || [{ x: tile.x, y: tile.y }];
      B.path = path;
      await animateMove(sel, path);
      B.path = [];
      if (checkEnd()) return;
      showActionMenu(sel);
      return;
    }
    deselect();
    return;
  }
  // idle
  if (clicked && clicked.hp > 0) {
    if (clicked.side === 'player' && !clicked.acted) selectUnit(clicked);
    else if (clicked.side === 'enemy') previewEnemy(clicked);
    else { B.cursor = tile; updateCard(); }
  } else {
    B.previewId = null; clearOverlays(); updateAll();
  }
}
document.addEventListener('keydown', (e) => {
  if (!B || !dom.canvas || !document.body.contains(dom.canvas)) return;
  const k = e.key.toLowerCase();
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (k === 't' && !e.metaKey && !e.ctrlKey) { toggleDanger(); return; }
  if (k === 'm') { toggleMute(); return; }
  if (k === 'f') { B.fastForward = !B.fastForward; updateTop(); return; }
  if (k === 'e') { requestEndTurn(); return; }
  if (k === 'escape') {
    if (B.levelupOpen) return;
    if (B.state === 'forecast') cancelForecast();
    else if (B.state.startsWith('target-')) { const sel = B.units.find((u) => u.id === B.selectedId); if (sel) showActionMenu(sel); }
    else if (B.state === 'canto') { const sel = B.units.find((u) => u.id === B.selectedId); if (sel) finishUnit(sel); }
    else if (B.state === 'menu') {
      // Esc after marching cancels the move itself — no free repositioning.
      const sel = B.units.find((u) => u.id === B.selectedId);
      if (sel) cancelMove(sel); else deselect();
    }
    else if (B.state === 'selected') deselect();
    return;
  }
  if (k === 'enter' || k === ' ') { e.preventDefault(); handleTile({ ...B.cursor }); return; }
  const mv = moves[k];
  if (mv) {
    e.preventDefault();
    B.cursor = {
      x: Math.max(0, Math.min(B.map.w - 1, B.cursor.x + mv[0])),
      y: Math.max(0, Math.min(B.map.h - 1, B.cursor.y + mv[1])),
    };
    if (B.state === 'selected' && B.range && B.moveSet.has(`${B.cursor.x},${B.cursor.y}`)) {
      B.path = pathTo(B.range, B.cursor.x, B.cursor.y) || [];
    }
    updateCard();
  }
});

// ---------- action menu / forecast ----------
function hideActionMenu() {
  const m = dom.boardWrap && dom.boardWrap.querySelector('.action-menu');
  if (m) m.remove();
}
function healTargets(unit) {
  const wep = weaponOf(unit);
  if (!wep || wep.type !== 'staff') return [];
  const tiles = new Set(attackTiles(B.map, unit, unit.x, unit.y).map((t) => `${t.x},${t.y}`));
  return B.units.filter((u) => u.side === 'player' && u.id !== unit.id && u.hp > 0 && u.hp < u.maxHp && tiles.has(`${u.x},${u.y}`));
}
function refreshTargets(unit) {
  const sk = skillOf(unit);
  if (!sk || sk.kind !== 'refresh') return [];
  return B.units.filter((u) => u.side === 'player' && u.id !== unit.id && u.hp > 0 && u.acted &&
    Math.abs(u.x - unit.x) + Math.abs(u.y - unit.y) === 1);
}
// Undo a march that has not been committed by an action: restore the tile
// the unit started from, then reselect it there.
function cancelMove(unit) {
  hideActionMenu();
  if (B.preMove && (B.preMove.x !== unit.x || B.preMove.y !== unit.y)) {
    unit.x = B.preMove.x; unit.y = B.preMove.y;
  }
  B.preMove = null;
  selectUnit(unit);
}
function showActionMenu(unit) {
  B.state = 'menu';
  clearOverlays();
  hideActionMenu(); hideForecast();
  const menu = el('div', 'action-menu');
  menu.appendChild(el('h4', null, `${unit.glyph || '⚑'} ${unit.name}`));
  const wep = weaponOf(unit);
  const targets = wep && wep.type !== 'staff' ? targetsFrom(B.map, unit, B.units, unit.x, unit.y) : [];
  const heals = healTargets(unit);
  const refreshes = refreshTargets(unit);
  const addBtn = (label, count, enabled, fn, cls) => {
    const b = el('button', 'btn ' + (cls || ''));
    b.appendChild(el('span', null, label));
    if (count != null) b.appendChild(el('span', 'cnt', String(count)));
    b.disabled = !enabled;
    b.onclick = () => { sfx.click(); fn(); };
    menu.appendChild(b);
  };
  if (wep && wep.type === 'staff') {
    addBtn('✚ Heal', heals.length, heals.length > 0, () => enterTargetMode(unit, 'target-heal', heals), 'teal');
  } else {
    addBtn('⚔ Attack', targets.length, targets.length > 0, () => enterTargetMode(unit, 'target-attack', targets), 'primary');
  }
  if (refreshes.length || (skillOf(unit) && skillOf(unit).kind === 'refresh')) {
    addBtn('♪ Refresh', refreshes.length, refreshes.length > 0, () => enterTargetMode(unit, 'target-refresh', refreshes));
  }
  if (convoyTotal() > 0) {
    addBtn('✚ Item', convoyTotal(), unit.hp < unit.maxHp, () => showItemMenu(unit));
  }
  addBtn('◷ Wait', null, true, () => finishUnit(unit));
  addBtn('↩ Cancel move', null, true, () => cancelMove(unit));
  dom.boardWrap.appendChild(menu);
  updateAll();
}
// Convoy draught picker, replacing the action menu in place.
function showItemMenu(unit) {
  hideActionMenu();
  const menu = el('div', 'action-menu');
  menu.appendChild(el('h4', null, `✚ Convoy — ${unit.name} HP ${Math.max(0, unit.hp)}/${unit.maxHp}`));
  (ITEMS || []).filter((i) => i.kind === 'heal').forEach((item) => {
    const count = convoy[item.id] || 0;
    const b = el('button', 'btn');
    b.appendChild(el('span', null, `${item.name} (+${item.amount} HP)`));
    b.appendChild(el('span', 'cnt', '×' + count));
    b.disabled = count <= 0;
    b.onclick = () => { sfx.click(); useItem(unit, item); };
    menu.appendChild(b);
  });
  const back = el('button', 'btn', '◂ Back');
  back.onclick = () => { sfx.click(); showActionMenu(unit); };
  menu.appendChild(back);
  dom.boardWrap.appendChild(menu);
}
async function useItem(unit, item) {
  if ((convoy[item.id] || 0) <= 0 || unit.hp >= unit.maxHp) { showActionMenu(unit); return; }
  hideActionMenu();
  B.busy = true; updateTop();
  convoy[item.id]--;
  persistConvoy();
  const amt = Math.min(item.amount || 10, unit.maxHp - unit.hp);
  unit.hp += amt;
  save.records.healed = (save.records.healed || 0) + amt;
  floater(unit.x, unit.y, `+${amt}`, '#7ed491', true);
  logLine(`✚ ${unit.name} drinks a ${item.name.toLowerCase()} from the convoy and recovers ${amt} HP.`, 'heal');
  sfx.heal();
  checkAchievements({});
  updateAll();
  await sleep(animMs(340));
  B.busy = false;
  await afterAction(unit);
}
function enterTargetMode(unit, state, targets) {
  B.state = state;
  hideActionMenu();
  B.moveSet = new Set();
  B.attackSet = new Set(targets.map((t) => `${t.x},${t.y}`));
  B.path = [];
  logLine(state === 'target-attack' ? `Choose a foe for ${unit.name}.`
    : state === 'target-heal' ? `Choose an ally for ${unit.name} to mend.`
    : `Choose an ally for ${unit.name} to refresh.`, 'sys');
  updateAll();
}
function hideForecast() {
  if (dom.forecast) { dom.forecast.style.display = 'none'; dom.forecast.innerHTML = ''; }
  if (B) B.forecastTargetId = null;
}
function openForecast(att, def) {
  B.state = 'forecast';
  B.pendingTargetId = def.id;
  B.forecastTargetId = def.id;
  B.cursor = { x: def.x, y: def.y };
  const fc = forecast(att, def, B.map, { units: B.units });
  // The forecast drops the counter when the defender would die first; note
  // it when their weapon actually reaches the attacker.
  const defWep = weaponOf(def);
  const counterIfSurvives = !fc.def && fc.defHpAfter <= 0 && !!defWep && defWep.type !== 'staff' &&
    attackTiles(B.map, def, def.x, def.y).some((t) => t.x === att.x && t.y === att.y);
  renderForecast(dom.forecast, fc, att, def,
    async () => {
      hideForecast();
      await doCombat(att, def);
      if (B.over) return;
      await afterAction(att);
    },
    cancelForecast,
    { counterIfSurvives });
  sfx.select();
  updateAll();
}
function cancelForecast() {
  const att = B.units.find((u) => u.id === B.selectedId);
  hideForecast();
  if (att) enterTargetMode(att, 'target-attack', targetsFrom(B.map, att, B.units, att.x, att.y));
}
async function afterAction(unit) {
  if (checkEnd()) return;
  const sk = skillOf(unit);
  if (unit.hp > 0 && sk && sk.kind === 'canto') {
    B.state = 'canto';
    B.selectedId = unit.id;
    computeOverlays(unit);
    B.attackSet = new Set();
    logLine(`➜ ${unit.name} may canto — click a blue tile or press Esc.`, 'sys');
    updateAll();
    return;
  }
  finishUnit(unit);
}
function finishUnit(unit) {
  unit.acted = true;
  hideActionMenu(); hideForecast();
  B.selectedId = null; B.state = 'idle'; B.preMove = null;
  clearOverlays();
  if (B.dangerOn) refreshThreat();
  updateAll();
  if (checkEnd()) return;
  const ready = B.units.some((u) => u.side === 'player' && u.hp > 0 && !u.acted);
  if (!ready && B.phase === 'player' && !B.busy) {
    logLine('All banners have acted — the rust phase begins.', 'sys');
    setTimeout(() => { if (B && !B.over && B.phase === 'player') endPlayerTurn(); }, 650);
  }
}

// ---------- animation & combat ----------
function animMs(base) {
  // Fast-forward genuinely compresses every wait, move steps included.
  if (B.fastForward) return Math.min(base * 0.12, 40);
  return save.settings.fastAnim ? base * 0.45 : base;
}
async function animateMove(unit, path) {
  if (!path || path.length < 2) { if (path && path[0]) { unit.x = path[0].x; unit.y = path[0].y; } return; }
  B.busy = true; updateTop();
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = B.fastForward ? 2 : 5;
    for (let sIdx = 1; sIdx <= steps; sIdx++) {
      B.anim = { unitId: unit.id, x: from.x + ((to.x - from.x) * sIdx) / steps, y: from.y + ((to.y - from.y) * sIdx) / steps };
      await sleep(animMs(22));
    }
    unit.x = to.x; unit.y = to.y;
  }
  B.anim = null;
  B.busy = false;
  updateAll();
}
function floater(x, y, text, color, big) {
  B.floaters.push({ x, y, text, color, big: !!big, born: performance.now(), age: 0 });
}
async function doCombat(att, def) {
  B.busy = true; updateTop();
  const hpBefore = { [att.id]: att.hp, [def.id]: def.hp };
  B.hpOverride = { ...hpBefore };
  const events = resolveCombat(B.rng, att, def, B.map, B.units) || [];
  // Events carry actor ('att'|'def'), actorId/targetId, counter and crit
  // flags; a counter crit is kind 'crit' with counter:true, and a death
  // event's actorId is the unit that died. Trust those fields, not kind.
  const byUnitId = (id) => B.units.find((u) => u.id === id) || null;
  // Quick Fingers: pocket the stolen gold into the war chest right away.
  if (events.goldStolen > 0) {
    save.gold = (save.gold || 0) + events.goldStolen;
    const stealEv = events.find((ev) => ev.kind === 'steal');
    const thief = (stealEv && byUnitId(stealEv.actorId)) || att;
    floater(thief.x, thief.y, `+${events.goldStolen} g`, '#f2c14e', true);
    logLine(`✦ ${thief.name}'s quick fingers lift ${events.goldStolen} gold into the war chest.`, 'sys');
    sfx.coin();
    checkAchievements({});
    persist();
  }
  for (const ev of events) {
    if (ev.kind === 'steal') continue; // already credited above; no strike anim
    const actor = byUnitId(ev.actorId) || (ev.actor === 'def' ? def : att);
    const target = byUnitId(ev.targetId) || (actor === att ? def : att);
    if (ev.kind === 'death') {
      floater(actor.x, actor.y, '☠', '#f2c14e', true);
      logLine(ev.text || `${actor.name} has fallen!`, 'kill');
      await sleep(animMs(340));
      continue;
    }
    // lunge toward the target
    const dx = Math.sign(target.x - actor.x), dy = Math.sign(target.y - actor.y);
    B.anim = { unitId: actor.id, x: actor.x + dx * 0.34, y: actor.y + dy * 0.34 };
    await sleep(animMs(120));
    B.anim = null;
    const dmg = ev.dmg || 0;
    B.stats[actor.id].dmg += dmg;
    if (actor.side === 'player') B.score += dmg;
    B.hpOverride[target.id] = Math.max(0, (B.hpOverride[target.id] != null ? B.hpOverride[target.id] : target.hp) - dmg);
    if (ev.kind === 'miss' || ev.kind === 'counter-miss') { floater(target.x, target.y, 'MISS', '#cfd6de'); sfx.miss(); }
    else if (ev.crit || ev.kind === 'crit') {
      floater(target.x, target.y, `CRIT ${dmg}!`, '#ffb347', true); sfx.crit(); B.shake = 7;
      if (actor.side === 'player') {
        save.records.crits = (save.records.crits || 0) + 1;
        checkAchievements({});
      }
    }
    else { floater(target.x, target.y, String(dmg), target.side === 'player' ? '#ff8a75' : '#ffe9b0'); sfx.hit(); B.shake = Math.max(B.shake, 3); }
    logLine(ev.text || `${actor.name} hits ${target.name} for ${dmg}.`,
      target.side === 'player' ? 'hurt' : 'hit');
    updateCard();
    await sleep(animMs(340));
  }
  B.hpOverride = null;
  const defDied = def.hp <= 0, attDied = att.hp <= 0;
  if (defDied) onDeath(def, att);
  if (attDied) onDeath(att, def);
  if (B.dangerOn) refreshThreat();
  updateAll();
  // EXP for the player side of the exchange: the attacker as usual, and a
  // defender who kills on the counter (enemy phase included).
  if (att.side === 'player' && att.hp > 0) {
    await grantExp(att, expGain(att, def, defDied));
  } else if (def.side === 'player' && def.hp > 0 && attDied) {
    await grantExp(def, expGain(def, att, true));
  }
  B.busy = false;
  updateAll();
  return { defDied, attDied };
}
function onDeath(unit, killer) {
  if (unit.side === 'enemy') {
    B.kills++;
    if (killer && killer.side === 'player') { B.score += 50; B.stats[killer.id].kills++; }
    if (unit.boss) B.bossKilled = true;
    logLine(`☠ ${unit.name} is routed! ${killer && killer.side === 'player' ? '+50 score' : ''}`, 'kill');
  } else {
    B.fallenNames.push(unit.name);
    logLine(`✝ ${unit.name} has fallen${save.settings.permadeath ? ' — the ledger will remember' : ''}.`, 'hurt');
  }
  unit.x = -99; unit.y = -99; // free the tile; hp<=0 keeps it off the board
}
async function doHeal(healer, target) {
  // Hold the busy lock until the heal, EXP and follow-up action all finish.
  B.busy = true; updateTop();
  const amt = Math.min(healAmount(healer), target.maxHp - target.hp);
  target.hp += amt;
  B.stats[healer.id].heals += amt;
  save.records.healed = (save.records.healed || 0) + amt;
  floater(target.x, target.y, `+${amt}`, '#7ed491', true);
  logLine(`✚ ${healer.name} mends ${target.name} for ${amt} HP.`, 'heal');
  sfx.heal();
  checkAchievements({});
  updateAll();
  await sleep(animMs(380));
  await grantExp(healer, 15);
  B.busy = false;
  await afterAction(healer);
}
async function grantExp(unit, amount) {
  if (!amount || unit.side !== 'player' || unit.hp <= 0) return;
  const before = unit.level;
  const res = gainExp(unit, amount, B.rng) || { levels: [] };
  logLine(`✦ ${unit.name} gains ${amount} EXP.`, 'level');
  for (const lv of res.levels || []) {
    B.levelUps.push({ name: unit.name, level: lv.level });
    logLine(`⬆ ${unit.name} reaches level ${lv.level}!`, 'level');
    await showLevelUp(unit, before, lv);
  }
  checkAchievements({});
  updateAll();
}
function showLevelUp(unit, fromLevel, lv) {
  return new Promise((resolve) => {
    if (B) B.levelupOpen = true;
    sfx.levelup();
    const overlay = el('div', 'overlay');
    const card = el('div', 'levelup-card');
    card.appendChild(el('div', 'lu-kicker', 'LEVEL UP'));
    card.appendChild(portraitCanvas(unit, 104));
    card.appendChild(el('h3', null, unit.name));
    const lvl = el('div', 'lu-lv');
    lvl.innerHTML = `Level ${fromLevel} → <b>${lv.level}</b> · ${classOf(unit) ? classOf(unit).name : unit.classId}`;
    card.appendChild(lvl);
    const gains = el('div', 'lu-gains');
    const order = [['hp', 'HP'], ['str', 'STR'], ['skl', 'SKL'], ['spd', 'SPD'], ['def', 'DEF'], ['res', 'RES'], ['luk', 'LUK'], ['mov', 'MOV']];
    order.forEach(([k, label]) => {
      const g = (lv.gains && lv.gains[k]) || 0;
      const cell = el('div', 'g' + (g > 0 ? ' up' : ''));
      cell.appendChild(el('b', null, g > 0 ? `+${g}` : '—'));
      cell.appendChild(el('span', null, label));
      gains.appendChild(cell);
    });
    card.appendChild(gains);
    const lines = LEVELUP_LINES || [];
    if (lines.length) card.appendChild(el('div', 'lu-quote', '“' + lines[Math.floor(B.rng.next() * lines.length)] + '”'));
    const btn = el('button', 'btn primary', 'Onward ⚑');
    btn.onclick = () => { overlay.remove(); if (B) B.levelupOpen = false; resolve(); };
    card.appendChild(btn);
    overlay.appendChild(card);
    dom.scr.appendChild(overlay);
    btn.focus();
  });
}

// ---------- phases ----------
function terrainHealPhase(side) {
  for (const u of B.units) {
    if (u.side !== side || u.hp <= 0) continue;
    const terr = terrainAt(B.map, u.x, u.y);
    if (terr && terr.heal && u.hp < u.maxHp) {
      const amt = Math.min(terr.heal, u.maxHp - u.hp);
      u.hp += amt;
      floater(u.x, u.y, `+${amt}`, '#7ed491');
      logLine(`${terr.glyph || ''} ${u.name} recovers ${amt} HP on the ${terr.name.toLowerCase()}.`, 'heal');
    }
  }
  // heal-aura skills mend adjacent allies
  for (const u of B.units) {
    if (u.side !== side || u.hp <= 0) continue;
    const sk = skillOf(u);
    if (!sk || sk.kind !== 'heal-aura') continue;
    for (const ally of B.units) {
      if (ally.side !== side || ally.id === u.id || ally.hp <= 0 || ally.hp >= ally.maxHp) continue;
      if (Math.abs(ally.x - u.x) + Math.abs(ally.y - u.y) === 1) {
        const amt = Math.min(4, ally.maxHp - ally.hp);
        ally.hp += amt;
        floater(ally.x, ally.y, `+${amt}`, '#7ed491');
        logLine(`✦ ${u.name}'s ${sk.name} mends ${ally.name} for ${amt}.`, 'heal');
      }
    }
  }
}
function spawnReinforcements(turn, silent) {
  const list = B.mission.reinforcements || [];
  list.forEach((wave, wi) => {
    if (wave.turn !== turn || B.spawnedReinforcements.has(wi)) return;
    B.spawnedReinforcements.add(wi);
    let spawned = 0;
    (wave.units || []).forEach((spec, i) => {
      const u = spawnEnemy(spec, B.map, B.units, B.rng, i, B.difficulty);
      if (u) { B.stats[u.id] = { dmg: 0, kills: 0, heals: 0 }; spawned++; }
    });
    if (spawned && !silent) {
      logLine(`⚠ Rust reinforcements arrive — ${spawned} more banners!`, 'sys');
      toast(`⚠ <b>Reinforcements!</b> ${spawned} enemy banners take the field.`);
      sfx.phaseHorn();
    }
  });
}
async function endPlayerTurn() {
  if (!B || B.over || B.phase !== 'player' || B.busy) return;
  deselect();
  B.phase = 'enemy';
  showPhaseBanner('ENEMY PHASE', true);
  sfx.phaseHorn();
  logLine(`— Turn ${B.turn}: the rust advances. (${B.fastForward ? 'Fast-forward on — F to slow down' : 'Click or press F to fast-forward'})`, 'sys');
  updateAll();
  await sleep(animMs(520));
  terrainHealPhase('enemy');
  const enemies = B.units.filter((u) => u.side === 'enemy' && u.hp > 0);
  for (const enemy of enemies) {
    if (B.over || enemy.hp <= 0) continue;
    let plan = null;
    try { plan = planUnit(B.map, B.units, enemy, B.rng, B.difficulty); } catch (e) { plan = null; }
    if (!plan) { enemy.acted = true; continue; }
    B.cursor = { x: enemy.x, y: enemy.y };
    updateCard();
    if (plan.path && plan.path.length > 1) await animateMove(enemy, plan.path);
    else if (plan.moveTo) { enemy.x = plan.moveTo.x; enemy.y = plan.moveTo.y; }
    const action = plan.action || { kind: 'wait' };
    if (action.kind === 'attack') {
      const target = B.units.find((u) => u.id === action.targetId && u.hp > 0);
      if (target) await doCombat(enemy, target);
    } else if (action.kind === 'heal') {
      const target = B.units.find((u) => u.id === action.targetId && u.hp > 0);
      if (target && target.hp < target.maxHp) {
        const amt = Math.min(healAmount(enemy), target.maxHp - target.hp);
        target.hp += amt;
        floater(target.x, target.y, `+${amt}`, '#ff9a8a', true);
        logLine(`✚ ${enemy.name} mends ${target.name} for ${amt} HP.`, 'hurt');
        sfx.heal();
        await sleep(animMs(340));
      }
    }
    enemy.acted = true;
    updateAll();
    if (checkEnd()) return;
    await sleep(animMs(90));
  }
  if (B.over) return;
  // new player turn
  B.turn++;
  save.records.turns = (save.records.turns || 0); // counted at battle end
  B.phase = 'player';
  B.units.forEach((u) => { if (u.side === 'player') u.acted = false; if (u.side === 'enemy') u.acted = false; });
  spawnReinforcements(B.turn, false);
  terrainHealPhase('player');
  showPhaseBanner(`TURN ${B.turn} — PLAYER PHASE`, false);
  sfx.phaseHorn();
  logLine(`— Turn ${B.turn}: your banners stand ready.`, 'sys');
  if (B.dangerOn) refreshThreat();
  updateAll();
  checkEnd();
}

// ---------- battle end ----------
function checkEnd() {
  if (!B || B.over) return B && B.over;
  let result = null;
  try { result = checkObjective(B.mission, B.units, B.turn); } catch (e) { result = null; }
  const lord = B.units.find((u) => u.side === 'player' && (u.isLord || u.classId === 'bannerlord'));
  const playersAlive = B.units.some((u) => u.side === 'player' && u.hp > 0);
  const enemiesAlive = B.units.some((u) => u.side === 'enemy' && u.hp > 0);
  if (!playersAlive || (lord && lord.hp <= 0)) result = 'lose';
  else if (B.mission.objective === 'rout' && !enemiesAlive) result = 'win';
  else if (B.mission.objective === 'boss' && !B.units.some((u) => u.boss && u.hp > 0) && B.bossKilled) result = 'win';
  if (result === 'win') { endBattle(true); return true; }
  if (result === 'lose') { endBattle(false); return true; }
  return false;
}
function endBattle(won) {
  B.over = true; B.busy = false;
  hideActionMenu(); hideForecast(); clearOverlays();
  const mission = B.mission;
  const roster = ensureRoster();
  save.records.turns = (save.records.turns || 0) + B.turn;
  if (won) {
    B.score += 200;
    save.score = B.baseScore + B.score;
    save.gold = (save.gold || 0) + (mission.rewardGold || 0);
    save.records.wins = (save.records.wins || 0) + 1;
    save.records.kills = (save.records.kills || 0) + B.kills;
    if (B.skirmish) save.skirmishWins = (save.skirmishWins || 0) + 1;
    else {
      if (!(save.cleared || []).includes(mission.id)) save.cleared = [...(save.cleared || []), mission.id];
      const best = save.records.bestTurns[mission.id];
      if (!best || B.turn < best) save.records.bestTurns[mission.id] = B.turn;
    }
    // write survivors back; the fallen are remembered or return
    for (const u of B.units.filter((x) => x.side === 'player')) {
      const idx = roster.findIndex((r) => r.id === u.id);
      if (idx < 0) continue;
      if (u.hp > 0) {
        const back = clone(u);
        back.x = idx; back.y = 0; back.acted = false; back.hp = back.maxHp;
        roster[idx] = back;
      } else if (save.settings.permadeath) {
        save.fallen = [...(save.fallen || []), { name: u.name, classId: u.classId, mission: mission.title }];
        roster.splice(idx, 1);
      } else {
        const back = clone(u);
        back.x = idx; back.y = 0; back.acted = false; back.hp = back.maxHp;
        roster[idx] = back;
      }
    }
    save.roster = roster;
    checkAchievements({
      flawless: B.fallenNames.length === 0, bossKilled: B.bossKilled, turnsUsed: B.turn,
      routed: mission.objective === 'rout' && !B.units.some((u) => u.side === 'enemy' && u.hp > 0),
    });
    sfx.victory();
  } else {
    save.score = B.baseScore + B.score;
    save.records.losses = (save.records.losses || 0) + 1;
    sfx.defeat();
  }
  persist();
  const mvp = B.units.filter((u) => u.side === 'player')
    .sort((a, b) => (B.stats[b.id].dmg + B.stats[b.id].kills * 20) - (B.stats[a.id].dmg + B.stats[a.id].kills * 20))[0];
  setTimeout(() => showEndScreen(won, mvp), 650);
  updateAll();
}
function showEndScreen(won, mvp) {
  bgm('title');
  const mission = B.mission, skirmish = B.skirmish, deployIds = B.deployIds, difficulty = B.difficulty;
  const lines = won ? (VICTORY_LINES || []) : (DEFEAT_LINES || []);
  const scr = el('div', 'end-screen' + (won ? '' : ' defeat'));
  const card = el('div', 'end-card' + (won ? '' : ' defeat'));
  card.appendChild(el('div', 'end-kicker', mission.title.toUpperCase()));
  card.appendChild(el('h2', null, won ? 'VICTORY' : 'DEFEAT'));
  card.appendChild(el('div', 'end-line', lines.length ? '“' + lines[Math.floor(Math.random() * lines.length)] + '”' : ''));
  const stats = el('div', 'end-stats');
  [[B.turn, 'TURNS'], [B.kills, 'FOES FELLED'], [won ? '+' + (mission.rewardGold || 0) + ' g' : '—', 'GOLD'],
   ['+' + B.score, 'SCORE']].forEach(([v, l]) => {
    const d = el('div', 'rec');
    d.appendChild(el('div', 'v', String(v)));
    d.appendChild(el('div', 'l', l));
    stats.appendChild(d);
  });
  card.appendChild(stats);
  const list = el('div', 'end-list');
  if (mvp && B.stats[mvp.id].dmg > 0) {
    list.appendChild(el('div', null, `✦ MVP: ${mvp.name} — ${B.stats[mvp.id].dmg} damage, ${B.stats[mvp.id].kills} kills`));
  }
  B.levelUps.forEach((lu) => list.appendChild(el('div', null, `⬆ ${lu.name} reached level ${lu.level}`)));
  if (won && B.fallenNames.length) {
    list.appendChild(el('div', null, save.settings.permadeath
      ? `✝ Fallen, written in the ledger: ${B.fallenNames.join(', ')}`
      : `✝ Down but not out: ${B.fallenNames.join(', ')} will return next mission.`));
  }
  if (!won) list.appendChild(el('div', null, 'The company regroups. No names are lost for a retreat — try the field again.'));
  const goldLine = el('div');
  goldLine.appendChild(document.createTextNode('War chest: '));
  goldLine.appendChild(el('span', 'gold', (save.gold || 0) + ' g'));
  goldLine.appendChild(document.createTextNode(` · Lifetime score: ${save.score || 0}`));
  list.appendChild(goldLine);
  card.appendChild(list);
  const btns = el('div', 'end-btns');
  const addBtn = (label, cls, fn) => {
    const b = el('button', 'btn ' + (cls || ''), label);
    b.onclick = () => { sfx.click(); B = null; fn(); };
    btns.appendChild(b);
  };
  if (won) {
    const idx = (MISSIONS || []).findIndex((m) => m.id === mission.id);
    const next = !skirmish && idx >= 0 ? (MISSIONS || [])[idx + 1] : null;
    if (next) addBtn('⚑ Next Mission', 'primary', () => showBrief(next, {}));
    addBtn('⚖ Camp Market', next ? '' : 'primary', () => showShop(showMissions));
    addBtn('Campaign Map', '', showMissions);
  } else {
    addBtn('↻ Restart Mission', 'primary', () => startBattle(mission, { skirmish, deployIds, difficulty }));
    addBtn('Campaign Map', '', showMissions);
  }
  addBtn('Title', '', showTitle);
  card.appendChild(btns);
  scr.appendChild(card);
  mount(scr);
}

// ---------- shot scenes (seeded, in-memory save, never persisted) ----------
function shotSave() {
  const s = defaultSave();
  s.gold = 1840; s.score = 1250;
  s.cleared = (MISSIONS || []).slice(0, 5).map((m) => m.id);
  s.records = { wins: 5, losses: 1, kills: 47, turns: 38, bestTurns: {} };
  (MISSIONS || []).slice(0, 5).forEach((m, i) => { s.records.bestTurns[m.id] = 6 + i; });
  s.fallen = [
    { name: 'Old Tam', classId: 'bulwark', mission: (MISSIONS || [])[2] ? MISSIONS[2].title : 'the coast road' },
    { name: 'Pell', classId: 'thief', mission: (MISSIONS || [])[4] ? MISSIONS[4].title : 'the drowned gate' },
  ];
  s.achievements = (ACHIEVEMENTS || []).slice(0, 6).map((a) => a.id);
  s.skirmishWins = 2;
  s.settings = { permadeath: true, muted: true, fastAnim: false, difficulty: 'normal' };
  return s;
}
function shotBattle(withLevelUp) {
  const mission = (MISSIONS || [])[Math.min(4, (MISSIONS || []).length - 1)] || (MISSIONS || [])[0];
  startBattle(mission, {});
  B.turn = 3;
  B.score = 640;
  // mid-battle wear: damage, acted banners, log history
  const players = B.units.filter((u) => u.side === 'player');
  const enemies = B.units.filter((u) => u.side === 'enemy');
  players.forEach((u, i) => { if (i % 2 === 0) u.hp = Math.max(4, u.hp - 5 - i); });
  enemies.forEach((u, i) => { if (i % 3 === 0) u.hp = Math.max(3, u.hp - 7); });
  if (players[3]) players[3].acted = true;
  if (players[4]) players[4].acted = true;
  // place a melee banner beside a foe so the forecast is real; pick the
  // pairing with the strongest forecast and the widest move range (cover shot)
  let attacker = players[0], target = null, bestScore = -Infinity, bestSpot = null;
  for (const cand of players) {
    const w = weaponOf(cand);
    if (!w || w.type === 'staff' || w.minR !== 1 || cand.acted) continue;
    const home = { x: cand.x, y: cand.y };
    for (const e of enemies) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const spot = { x: e.x + dx, y: e.y + dy };
        if (spot.x < 0 || spot.y < 0 || spot.x >= B.map.w || spot.y >= B.map.h) continue;
        if (terrainAt(B.map, spot.x, spot.y).moveCost >= 99) continue;
        if (B.units.some((u) => u.id !== cand.id && u.hp > 0 && u.x === spot.x && u.y === spot.y)) continue;
        cand.x = spot.x; cand.y = spot.y;
        const fc = forecast(cand, e, B.map, { units: B.units });
        const ends = moveRange(B.map, cand, B.units).size;
        const auraBonus = [fc.att, fc.def].reduce((n, f) => n +
          (f ? (f.standard ? 1 : 0) + (f.rally ? 1 : 0) + (f.guarded ? 1 : 0) : 0), 0) * 40;
        const score = auraBonus + fc.att.dmg * fc.att.strikes * 3
          - (fc.def ? fc.def.dmg * fc.def.strikes : 0)
          + ends * 0.35 + (fc.defHpAfter <= 0 ? 18 : 0);
        if (score > bestScore) { bestScore = score; attacker = cand; target = e; bestSpot = spot; }
      }
    }
    cand.x = home.x; cand.y = home.y;
  }
  if (bestSpot) { attacker.x = bestSpot.x; attacker.y = bestSpot.y; }
  B.dangerOn = true;
  refreshThreat();
  logLine('⚔ The embermage scorches a rust lancer for 11.', 'hit');
  logLine('☠ A rust archer is routed! +50 score', 'kill');
  logLine('⚠ The bulwark holds the bridge, HP 9/26.', 'hurt');
  logLine('✚ The cleric mends the lord for 14 HP.', 'heal');
  logLine('— Turn 3: your banners stand ready.', 'sys');
  selectUnit(attacker);
  // show a marching path to a reachable tile
  const ends = [...B.moveSet].map((k) => k.split(',').map(Number))
    .filter(([x, y]) => Math.abs(x - attacker.x) + Math.abs(y - attacker.y) >= 2)
    .sort((a, b) => (Math.abs(b[0] - attacker.x) + Math.abs(b[1] - attacker.y)) -
      (Math.abs(a[0] - attacker.x) + Math.abs(a[1] - attacker.y)));
  if (ends.length && B.range) {
    const [px, py] = ends[0];
    B.path = pathTo(B.range, px, py) || [];
  }
  if (withLevelUp) {
    updateAll();
    showLevelUp(attacker, attacker.level, {
      level: attacker.level + 1,
      gains: { hp: 1, str: 1, skl: 0, spd: 1, def: 0, res: 1, luk: 1, mov: 0 },
    });
  } else if (target) {
    openForecast(attacker, target);
    // keep move/attack overlays visible behind the forecast for the cover shot
    computeOverlays(attacker);
    B.forecastTargetId = target.id;
    B.state = 'forecast';
    updateAll();
  }
  document.title = 'shot-ready';
}

// ---------- selftest ----------
function showSelfTest() {
  const results = runSelfTests() || [];
  const scr = el('div', 'selftest');
  const passed = results.filter((r) => r.ok).length;
  scr.appendChild(el('h2', null, `CINDERBANNER SELFTEST — ${passed}/${results.length} passed`));
  results.forEach((r) => {
    const row = el('div', 'st-row');
    row.appendChild(el('span', r.ok ? 'ok' : 'fail', r.ok ? 'PASS' : 'FAIL'));
    row.appendChild(el('span', null, r.name));
    if (r.detail) row.appendChild(el('span', 'detail', String(r.detail)));
    scr.appendChild(row);
  });
  mount(scr);
  console.log('[cinderbanner selftest]', passed + '/' + results.length, results);
  document.title = 'shot-ready';
}

// ---------- init ----------
if (SELFTEST) {
  showSelfTest();
} else if (SHOT) {
  save = shotSave();
  sfx.setMuted(true);
  ensureRoster();
  if (SHOT === 'title') showTitle();
  else if (SHOT === 'missions') showMissions();
  else if (SHOT === 'ledger') mount(ledgerPanel(save, ensureRoster(), { onBack: showTitle }));
  else if (SHOT === 'levelup') shotBattle(true);
  else shotBattle(false); // battle and anything else
  document.title = 'shot-ready';
} else {
  showTitle();
}
