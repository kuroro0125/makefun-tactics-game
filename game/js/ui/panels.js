// Full-screen panels: missions, shop, war ledger, roster, help, skirmish.
import { MISSIONS } from '../data/missions.js';
import { CHAPTER_TITLES } from '../data/names.js';
import { ITEMS } from '../data/items.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { byId, el, classOf, weaponOf, skillOf } from './hud.js';
import { CLASS_BY_ID } from '../data/classes.js';
import { portraitCanvas } from './portrait.js';

const OBJECTIVE_LABEL = {
  rout: 'Rout the enemy', boss: 'Defeat the boss', defend: 'Defend the standard',
  seize: 'Seize the tile', escape: 'Lord escapes',
};

function screenShell(title, sub, onBack, extraHead) {
  const scr = el('div', 'screen');
  const head = el('div', 'screen-head');
  if (onBack) {
    const back = el('button', 'btn small', '◂ Back');
    back.onclick = onBack;
    head.appendChild(back);
  }
  const titles = el('div');
  titles.appendChild(el('h2', null, title));
  if (sub) titles.appendChild(el('div', 'sub', sub));
  head.appendChild(titles);
  head.appendChild(el('div', 'spacer'));
  if (extraHead) extraHead.forEach((n) => head.appendChild(n));
  scr.appendChild(head);
  const body = el('div', 'screen-body');
  scr.appendChild(body);
  return { scr, body };
}
function goldChip(save) {
  const c = el('span', 'chip');
  c.appendChild(el('span', 'lbl', 'GOLD'));
  c.appendChild(el('b', null, (save.gold || 0) + ' g'));
  const s = el('span', 'chip');
  s.appendChild(el('span', 'lbl', 'SCORE'));
  s.appendChild(el('b', null, String(save.score || 0)));
  return [c, s];
}

// Chapter/mission list. cb: {onPick(mission), onBack, onShop, onLedger}
export function missionPanel(save, cb) {
  const extra = goldChip(save);
  const shop = el('button', 'btn small', '⚖ Shop');
  shop.onclick = () => cb.onShop && cb.onShop();
  const ledger = el('button', 'btn small', '☰ War Ledger');
  ledger.onclick = () => cb.onLedger && cb.onLedger();
  extra.push(shop, ledger);
  const { scr, body } = screenShell('CAMPAIGN', 'Carry the last ember-standard across the drowned coast.', cb.onBack, extra);
  const cleared = new Set(save.cleared || []);
  const missions = MISSIONS || [];
  let lastChapter = 0;
  missions.forEach((m, idx) => {
    if (m.chapter !== lastChapter) {
      lastChapter = m.chapter;
      const ch = el('div', 'chapter-head');
      // CHAPTER_TITLES already carry the "Chapter N —" prefix.
      ch.appendChild(el('h3', null, (CHAPTER_TITLES || [])[m.chapter - 1] || `Chapter ${m.chapter}`));
      ch.appendChild(el('div', 'rule'));
      body.appendChild(ch);
      const grid = el('div', 'mission-grid');
      grid.id = 'chapter-grid-' + m.chapter;
      body.appendChild(grid);
    }
    const grid = body.querySelector('#chapter-grid-' + m.chapter);
    const unlocked = idx === 0 || cleared.has(missions[idx - 1].id) || cleared.has(m.id);
    const card = el('button', 'mission-card' + (cleared.has(m.id) ? ' cleared' : ''));
    card.disabled = !unlocked;
    const top = el('div', 'm-top');
    top.appendChild(el('span', 'm-num', String(idx + 1)));
    top.appendChild(el('span', 'm-title', m.title));
    if (cleared.has(m.id)) top.appendChild(el('span', 'm-stars', '★'));
    top.appendChild(el('span', 'tag ember', 'Ch ' + m.chapter));
    card.appendChild(top);
    if (!unlocked) card.appendChild(el('span', 'm-lock', '✕'));
    const meta = el('div', 'm-meta');
    meta.appendChild(el('span', 'tag', OBJECTIVE_LABEL[m.objective] || m.objective));
    meta.appendChild(el('span', 'tag', `${(m.enemies || []).length} foes`));
    if (m.turnLimit) meta.appendChild(el('span', 'tag', `${m.turnLimit} turns`));
    if (m.defendTurns) meta.appendChild(el('span', 'tag', `hold ${m.defendTurns} turns`));
    meta.appendChild(el('span', 'tag', `${m.rewardGold || 0} g`));
    const best = save.records && save.records.bestTurns && save.records.bestTurns[m.id];
    if (best) meta.appendChild(el('span', 'tag', `best ${best} turns`));
    card.appendChild(meta);
    card.appendChild(el('div', 'm-brief', m.brief || ''));
    card.onclick = () => cb.onPick && cb.onPick(m);
    grid.appendChild(card);
  });
  return scr;
}

// One roster card (also used by deploy). opts: {selected, onClick, quote}
export function rosterCard(unit, opts) {
  opts = opts || {};
  const cls = classOf(unit), wep = weaponOf(unit), sk = skillOf(unit);
  const card = el(opts.onClick ? 'button' : 'div', 'roster-card' + (opts.selected ? ' selected' : ''));
  const head = el('div', 'r-head');
  head.appendChild(portraitCanvas(unit, 54));
  const mid = el('div');
  mid.appendChild(el('div', 'r-name', (unit.classId === 'bannerlord' || unit.isLord ? '★ ' : '') + unit.name));
  mid.appendChild(el('div', 'r-sub', `${cls ? cls.name : unit.classId} · Lv ${unit.level} · EXP ${unit.exp || 0}`));
  head.appendChild(mid);
  if (opts.onClick) head.appendChild(el('span', 'r-pick', opts.selected ? '⚑' : '○'));
  card.appendChild(head);
  const hpBar = el('div', 'bar hp' + (unit.hp / Math.max(1, unit.maxHp) <= 0.3 ? ' low' : ''));
  const fill = el('i'); fill.style.width = Math.max(0, Math.min(100, (unit.hp / Math.max(1, unit.maxHp)) * 100)) + '%';
  hpBar.appendChild(fill); card.appendChild(hpBar);
  const s = unit.stats || {};
  const stats = el('div', 'r-stats');
  [['HP', `${Math.max(0, unit.hp)}/${unit.maxHp}`], ['STR', s.str], ['SKL', s.skl], ['SPD', s.spd],
   ['DEF', s.def], ['RES', s.res], ['LUK', s.luk], ['MOV', s.mov]].forEach(([k, v]) => {
    const d = el('div');
    d.appendChild(el('span', null, k)); d.appendChild(el('b', null, String(v != null ? v : '—')));
    stats.appendChild(d);
  });
  card.appendChild(stats);
  const gear = el('div', 'r-gear',
    `${wep ? (wep.glyph || '⚔') + ' ' + wep.name : 'unarmed'}${sk ? '  ·  ✦ ' + sk.name : ''}`);
  card.appendChild(gear);
  if (opts.quote) card.appendChild(el('div', 'r-quote', '“' + opts.quote + '”'));
  if (opts.onClick) card.onclick = opts.onClick;
  return card;
}

// Roster overview. cb: {onBack, onPick(unit)?}
export function rosterPanel(roster, cb) {
  cb = cb || {};
  const { scr, body } = screenShell('THE COMPANY', `${(roster || []).length} banners under the ember-standard.`, cb.onBack);
  const grid = el('div', 'roster-grid');
  (roster || []).forEach((u) => grid.appendChild(rosterCard(u, { onClick: cb.onPick ? () => cb.onPick(u) : null })));
  if (!(roster || []).length) body.appendChild(el('p', 'muted', 'No one marches with you yet.'));
  body.appendChild(grid);
  return scr;
}

// Shop: tonics/seals/weapons apply to a chosen banner at once; healing
// draughts go into the shared convoy and are used in battle via Item.
// cb: {onBack, convoy:{vulnerary,elixir}, onBuy(item, unit) -> {ok, message}}
const ITEM_GLYPH = { heal: '✚', stat: '▲', promote: '♛', weapon: '⚔' };
export function shopPanel(save, roster, cb) {
  const convoy = cb.convoy || {};
  const { scr, body } = screenShell('CAMP MARKET',
    `Healing draughts join the convoy (✚ ${convoy.vulnerary || 0} vulnerary · ${convoy.elixir || 0} elixir) for use in battle. Everything else is used on the chosen banner at once.`,
    cb.onBack, goldChip(save));
  const note = el('p', 'deploy-note', '');
  body.appendChild(note);
  const grid = el('div', 'shop-grid');
  (ITEMS || []).forEach((item) => {
    const card = el('div', 'shop-item');
    const head = el('div', 's-head');
    head.appendChild(el('span', 's-glyph', ITEM_GLYPH[item.kind] || '✦'));
    head.appendChild(el('span', 's-name', item.name));
    head.appendChild(el('span', 's-price', item.price + ' g'));
    card.appendChild(head);
    card.appendChild(el('div', 's-desc', item.desc || ''));
    let sel = null;
    if (item.kind === 'heal') {
      card.appendChild(el('div', 's-desc', `In convoy: ${convoy[item.id] || 0} — use via the Item action in battle.`));
    } else {
      sel = document.createElement('select');
      (roster || []).forEach((u) => {
        const o = document.createElement('option');
        o.value = u.id;
        o.textContent = `${u.name} — Lv ${u.level} ${classOf(u) ? classOf(u).name : u.classId} (HP ${Math.max(0, u.hp)}/${u.maxHp})`;
        sel.appendChild(o);
      });
      card.appendChild(sel);
    }
    const buy = el('button', 'btn primary', item.kind === 'heal' ? 'Buy to convoy' : 'Buy & use');
    buy.disabled = (save.gold || 0) < item.price || (item.kind !== 'heal' && !(roster || []).length);
    buy.onclick = () => {
      const unit = sel ? (roster || []).find((u) => u.id === sel.value) : null;
      const res = cb.onBuy && cb.onBuy(item, unit);
      if (res && res.message) note.textContent = res.message;
    };
    card.appendChild(buy);
    grid.appendChild(card);
  });
  body.appendChild(grid);
  return scr;
}

// War ledger: records, the fallen, achievements, company strength.
export function ledgerPanel(save, roster, cb) {
  cb = cb || {};
  const { scr, body } = screenShell('WAR LEDGER', 'Every march, every name, written in ash and ember.', cb.onBack, goldChip(save));
  const cols = el('div', 'ledger-cols');
  const left = el('div'), right = el('div');
  const rec = save.records || {};
  const recCard = el('div', 'ledger-card');
  recCard.appendChild(el('h3', null, 'CAMPAIGN RECORDS'));
  const rg = el('div', 'record-grid');
  const power = (roster || []).reduce((sum, u) => sum + (u.level || 1) * 10 +
    Object.values(u.stats || {}).reduce((a, b) => a + (b || 0), 0), 0);
  [['Victories', rec.wins || 0], ['Defeats', rec.losses || 0], ['Foes felled', rec.kills || 0],
   ['Turns marched', rec.turns || 0], ['Missions cleared', (save.cleared || []).length + ' / ' + (MISSIONS || []).length],
   ['Skirmish wins', save.skirmishWins || 0], ['Lifetime score', save.score || 0],
   ['Company power', power], ['Banners standing', (roster || []).length]].forEach(([l, v]) => {
    const d = el('div', 'rec');
    d.appendChild(el('div', 'v', String(v)));
    d.appendChild(el('div', 'l', l.toUpperCase()));
    rg.appendChild(d);
  });
  recCard.appendChild(rg);
  left.appendChild(recCard);

  const fallenCard = el('div', 'ledger-card');
  fallenCard.appendChild(el('h3', null, '✝ THE FALLEN'));
  const fl = el('div', 'fallen-list');
  const fallen = save.fallen || [];
  if (!fallen.length) fl.appendChild(el('div', 'muted small', 'No names written here. May it stay so.'));
  fallen.forEach((f) => {
    const cls = byId(CLASS_BY_ID, f.classId);
    const row = el('div', 'f');
    row.appendChild(el('span', null, '✝'));
    row.appendChild(el('b', null, f.name));
    row.appendChild(el('span', 'muted', `${cls ? cls.name : f.classId || ''} — fell at ${f.mission || 'an unnamed field'}`));
    fl.appendChild(row);
  });
  fallenCard.appendChild(fl);
  left.appendChild(fallenCard);

  const achCard = el('div', 'ledger-card');
  const unlocked = new Set(save.achievements || []);
  achCard.appendChild(el('h3', null, `✦ HONOURS  ${unlocked.size} / ${(ACHIEVEMENTS || []).length}`));
  const ag = el('div', 'ach-grid');
  const ACH_GLYPH = {
    'first-ember': '✧', 'chapter-one': '⚑', 'chapter-two': '≈', 'chapter-three': '▲',
    campaign: '⚑', 'rout-master': '☠', 'boss-slayer': '♜', flawless: '✦',
    'swift-victory': '»', promotion: '♛', 'level-ten': '★', 'rich-company': '◆',
    skirmisher: '⚔', 'skirmish-veteran': '♛', 'crit-storm': '✺', healer: '✚',
  };
  (ACHIEVEMENTS || []).forEach((a) => {
    const d = el('div', 'ach' + (unlocked.has(a.id) ? ' unlocked' : ''));
    d.appendChild(el('span', 'a-glyph', ACH_GLYPH[a.id] || '✦'));
    const tx = el('div');
    tx.appendChild(el('div', 'a-name', a.name));
    tx.appendChild(el('div', 'a-desc', a.desc || ''));
    d.appendChild(tx);
    ag.appendChild(d);
  });
  achCard.appendChild(ag);
  right.appendChild(achCard);

  const compCard = el('div', 'ledger-card');
  compCard.appendChild(el('h3', null, '⚑ THE COMPANY'));
  const cg = el('div', 'roster-grid');
  (roster || []).forEach((u) => cg.appendChild(rosterCard(u, {})));
  if (!(roster || []).length) compCard.appendChild(el('p', 'muted small', 'The company has not mustered yet.'));
  compCard.appendChild(cg);
  right.appendChild(compCard);

  cols.appendChild(left); cols.appendChild(right);
  body.appendChild(cols);
  return scr;
}

// How to play. cb: {onBack}
export function helpPanel(cb) {
  cb = cb || {};
  const { scr, body } = screenShell('HOW TO PLAY', 'Command the Cinderbanner. Keep the lord alive; keep the ember lit.', cb.onBack);
  const cols = el('div', 'help-cols');
  const card = (title, html) => {
    const c = el('div', 'help-card');
    c.appendChild(el('h3', null, title));
    const d = el('div'); d.innerHTML = html;
    c.appendChild(d);
    return c;
  };
  cols.appendChild(card('YOUR TURN', `
    <ul>
      <li>Click a <b>teal banner</b> — blue tiles are where it can move, red tiles where it can strike.</li>
      <li>Click a blue tile to march (the ember path shows the route), then choose <b>Attack</b>, <b>Heal</b>, <b>Item</b>, <b>Refresh</b> or <b>Wait</b>. <b>Cancel move</b> (or <kbd>Esc</kbd>) undoes the march.</li>
      <li>Attacking opens a <b>forecast</b>: damage × strikes, hit %, crit %, and HP after if everything lands. Rolls still decide.</li>
      <li>Blue tiles are <b>move</b> reach, red tiles <b>attack</b> range, purple hatching the enemy <b>danger</b> zone.</li>
      <li>Press <kbd>E</kbd> or <b>End Turn</b> and the rust banners take their phase. Click during it (or the <b>Fast-forward</b> button) to speed it up.</li>
    </ul>`));
  cols.appendChild(card('COMBAT CRAFT', `
    <ul>
      <li><b>Weapon triangle:</b> sword &gt; axe &gt; lance &gt; sword (+15 hit, +1 damage; reversed is −15/−1).</li>
      <li><b>Doubling:</b> 4+ more SPD than the foe strikes twice. Brave weapons strike twice more.</li>
      <li><b>Counters:</b> a defender strikes back if their weapon reaches you — mind bows (range 2–3, cannot hit adjacent) and tomes, which strike RES instead of DEF.</li>
      <li><b>Zone of control:</b> stepping beside a foe ends your march there (flyers ignore it).</li>
    </ul>`));
  cols.appendChild(card('TERRAIN', `
    <ul>
      <li><b>Forest / hill / mountain:</b> slower going, +DEF and avoid; forests also block sight for ranged attacks.</li>
      <li><b>Fort / village:</b> strong cover and healing each turn you hold them.</li>
      <li><b>Water / walls:</b> impassable on foot — skyrider flyers cross water but not walls. Bridges cross the flood.</li>
      <li>Press <kbd>T</kbd> for the <b>danger zone</b>: every tile the enemy can strike next phase, hatched purple.</li>
    </ul>`));
  cols.appendChild(card('THE CAMPAIGN', `
    <ul>
      <li>14 missions, 4 chapters, plus skirmishes. Objectives: rout, defeat the boss, defend, seize, escape.</li>
      <li>Units gain EXP, level up, and can <b>promote</b> with a seal from the camp market. Gold and score carry between missions. Vulneraries and elixirs bought there join the <b>convoy</b> — any banner can drink one via the <b>Item</b> action.</li>
      <li><b>Permadeath</b> (toggle on the title screen): the fallen are written into the War Ledger and march no more. If the ★ lord falls, the mission is lost either way.</li>
      <li>Keys: <kbd>←↑↓→</kbd>/<kbd>WASD</kbd> cursor · <kbd>Enter</kbd> confirm · <kbd>Esc</kbd> cancel · <kbd>E</kbd> end turn · <kbd>T</kbd> danger · <kbd>M</kbd> mute.</li>
    </ul>`));
  body.appendChild(cols);
  return scr;
}

// Skirmish setup. cb: {onBack, onStart({mission, enemyCount, difficulty})}
export function skirmishPanel(cb) {
  const { scr, body } = screenShell('SKIRMISH', 'A free battle on a known field. Rout the rust; take their gold.', cb.onBack);
  const box = el('div', 'skirmish-box');
  box.appendChild(el('label', null, 'BATTLEFIELD'));
  const mapSel = document.createElement('select');
  (MISSIONS || []).forEach((m, i) => {
    const o = document.createElement('option');
    o.value = m.id;
    o.textContent = `${i + 1}. ${m.title} (Chapter ${m.chapter})`;
    mapSel.appendChild(o);
  });
  box.appendChild(mapSel);
  box.appendChild(el('label', null, 'ENEMY BANNERS'));
  const count = document.createElement('input');
  count.type = 'range'; count.min = '4'; count.max = '12'; count.value = '8';
  const countVal = el('div', 'small');
  const syncCount = () => { countVal.innerHTML = ''; countVal.appendChild(el('span', 'range-val', count.value)); countVal.appendChild(document.createTextNode(' foes will take the field')); };
  count.oninput = syncCount; syncCount();
  box.appendChild(count); box.appendChild(countVal);
  box.appendChild(el('label', null, 'DIFFICULTY'));
  const diffSel = document.createElement('select');
  [['easy', 'Easy — rust makes mistakes'], ['normal', 'Normal — a fair fight'], ['hard', 'Hard — the rust hunts your wounded']]
    .forEach(([v, label]) => {
      const o = document.createElement('option');
      o.value = v; o.textContent = label;
      if (v === 'normal') o.selected = true;
      diffSel.appendChild(o);
    });
  box.appendChild(diffSel);
  const start = el('button', 'btn primary', '⚔ Take the field');
  start.style.cssText = 'width:100%;margin-top:20px;padding:13px;font-size:17px';
  start.onclick = () => {
    const mission = (MISSIONS || []).find((m) => m.id === mapSel.value) || (MISSIONS || [])[0];
    cb.onStart && cb.onStart({ mission, enemyCount: Number(count.value), difficulty: diffSel.value });
  };
  box.appendChild(start);
  body.appendChild(box);
  return scr;
}
