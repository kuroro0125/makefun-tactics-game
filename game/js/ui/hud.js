// Battle HUD renderers: top bar, unit card, forecast panel, turn strip, log.
import { CLASS_BY_ID } from '../data/classes.js';
import { WEAPON_BY_ID } from '../data/weapons.js';
import { SKILL_BY_ID } from '../data/skills.js';
import { portraitCanvas } from './portrait.js';

export function byId(map, id) {
  if (!map || id == null) return null;
  if (map instanceof Map) return map.get(id) || null;
  if (Array.isArray(map)) return map.find((e) => e.id === id) || null;
  return map[id] || null;
}
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
export const classOf = (u) => byId(CLASS_BY_ID, u && u.classId);
export const weaponOf = (u) => byId(WEAPON_BY_ID, u && u.weaponId);
export const skillOf = (u) => byId(SKILL_BY_ID, u && u.skillId);

// state: {score, gold, turn, phase, objective, dangerOn, muted, canEndTurn,
//         convoy:{vulnerary,elixir}, fastForward,
//         onEndTurn, onDanger, onMute, onRetreat, onRestart, onFastForward}
export function renderTopBar(elm, state) {
  elm.innerHTML = '';
  const brand = el('div', 'brand');
  brand.innerHTML = 'CINDER<em>BANNER</em>';
  elm.appendChild(brand);
  const chip = (lbl, val, cls) => {
    const c = el('div', 'stat-chip ' + (cls || ''));
    c.appendChild(el('span', 'lbl', lbl));
    c.appendChild(el('span', 'val', String(val)));
    return c;
  };
  elm.appendChild(chip('SCORE', state.score));
  elm.appendChild(chip('TURN', state.turn, 'turn'));
  const convoy = state.convoy || {};
  const convoyChip = chip('CONVOY ✚', (convoy.vulnerary || 0) + (convoy.elixir || 0), 'convoy');
  convoyChip.title = `Convoy: ${convoy.vulnerary || 0} vulnerary · ${convoy.elixir || 0} elixir — use via the Item action`;
  elm.appendChild(convoyChip);
  // Turn-order strip: PLAYER → ENEMY, current phase lit, next named.
  const enemyPhase = state.phase === 'enemy';
  const strip = el('div', 'phase-strip');
  strip.appendChild(el('span', 'ph player' + (enemyPhase ? '' : ' now'), 'PLAYER'));
  strip.appendChild(el('span', 'ph-arrow', '→'));
  strip.appendChild(el('span', 'ph enemy' + (enemyPhase ? ' now' : ''), 'ENEMY'));
  strip.appendChild(el('span', 'ph-next', enemyPhase ? 'Next: Player Phase' : 'Next: Enemy Phase'));
  elm.appendChild(strip);
  const obj = el('div', 'objective');
  obj.appendChild(el('b', null, 'OBJECTIVE'));
  obj.appendChild(document.createTextNode(state.objective || 'Rout the enemy'));
  obj.title = state.objective || '';
  elm.appendChild(obj);
  if (enemyPhase) {
    const ff = el('button', 'btn small ff-btn' + (state.fastForward ? ' on' : ''),
      state.fastForward ? '» Fast-forward ON' : '» Fast-forward');
    ff.onclick = () => state.onFastForward && state.onFastForward();
    elm.appendChild(ff);
  }
  const danger = el('button', 'btn small' + (state.dangerOn ? ' danger-on' : ''), '☠ Danger (T)');
  danger.title = 'Toggle danger zone (T)';
  danger.onclick = () => state.onDanger && state.onDanger();
  elm.appendChild(danger);
  const mute = el('button', 'btn small', state.muted ? '♪̸' : '♪');
  mute.title = state.muted ? 'Sound off — click to unmute (M)' : 'Sound on — click to mute (M)';
  mute.onclick = () => state.onMute && state.onMute();
  elm.appendChild(mute);
  const restart = el('button', 'btn small', '↻ Restart');
  restart.onclick = () => state.onRestart && state.onRestart();
  elm.appendChild(restart);
  const retreat = el('button', 'btn small', 'Retreat');
  retreat.onclick = () => state.onRetreat && state.onRetreat();
  elm.appendChild(retreat);
  const end = el('button', 'btn small primary', 'End Turn (E) ▸');
  end.disabled = !state.canEndTurn;
  end.onclick = () => state.onEndTurn && state.onEndTurn();
  elm.appendChild(end);
}

// Unit card with stats, gear, and the terrain under the cursor/selection.
export function renderUnitCard(elm, unit, terrain) {
  elm.innerHTML = '';
  elm.className = 'side-card';
  if (!unit) {
    elm.appendChild(el('h3', null, 'FIELD REPORT'));
    const p = el('div', 'empty-card',
      'Select a teal banner to move. Blue tiles are reach, red tiles are striking range, purple hatching is the enemy danger zone.');
    elm.appendChild(p);
    if (terrain) elm.appendChild(terrainLine(terrain));
    return;
  }
  const cls = classOf(unit), wep = weaponOf(unit), sk = skillOf(unit);
  const card = el('div', 'unit-card' + (unit.side === 'enemy' ? ' enemy' : ''));
  card.appendChild(portraitCanvas(unit, 56));
  const right = el('div');
  const nameRow = el('div');
  const nm = el('span', 'u-name', (unit.boss ? '♛ ' : '') + unit.name);
  nameRow.appendChild(nm);
  right.appendChild(nameRow);
  const sub = el('div', 'u-sub',
    `${cls ? cls.name : unit.classId} · Lv ${unit.level}` +
    (unit.classId === 'bannerlord' || unit.isLord ? ' · ★ Lord' : '') +
    (unit.side === 'enemy' ? ` · ${unit.ai || 'aggressive'}` : unit.acted ? ' · acted' : ' · ready'));
  right.appendChild(sub);
  const hpRow = el('div', 'hp-row');
  hpRow.appendChild(el('span', 'muted', 'HP'));
  const hpBar = el('div', 'bar hp' + (unit.hp / Math.max(1, unit.maxHp) <= 0.3 ? ' low' : ''));
  const hpFill = el('i'); hpFill.style.width = Math.max(0, Math.min(100, (unit.hp / Math.max(1, unit.maxHp)) * 100)) + '%';
  hpBar.appendChild(hpFill); hpRow.appendChild(hpBar);
  hpRow.appendChild(el('span', 'hp-num', `${Math.max(0, unit.hp)}/${unit.maxHp}`));
  right.appendChild(hpRow);
  if (unit.side === 'player') {
    const exRow = el('div', 'exp-row');
    exRow.appendChild(el('span', null, 'EXP'));
    const exBar = el('div', 'bar exp');
    const exFill = el('i'); exFill.style.width = Math.min(100, unit.exp || 0) + '%';
    exBar.appendChild(exFill); exRow.appendChild(exBar);
    exRow.appendChild(el('span', null, `${unit.exp || 0}/100`));
    right.appendChild(exRow);
  }
  card.appendChild(right);
  elm.appendChild(card);
  const s = unit.stats || {};
  const grid = el('div', 'stat-grid');
  [['STR', s.str], ['SKL', s.skl], ['SPD', s.spd], ['DEF', s.def],
   ['RES', s.res], ['LUK', s.luk], ['MOV', s.mov], ['HP', unit.maxHp]].forEach(([k, v]) => {
    const st = el('div', 'st');
    st.appendChild(el('span', null, k));
    st.appendChild(el('b', null, String(v != null ? v : '—')));
    grid.appendChild(st);
  });
  elm.appendChild(grid);
  const gear = el('div', 'gear-line');
  if (wep) {
    const w = el('div');
    w.appendChild(el('span', 'w', `${wep.glyph || '⚔'} ${wep.name}`));
    w.appendChild(document.createTextNode(
      `  Mt ${wep.might} · Hit ${wep.hit} · Crit ${wep.crit} · Rng ${wep.minR}${wep.maxR > wep.minR ? '–' + wep.maxR : ''}` +
      (wep.special ? ` · ${wep.special}` : '')));
    gear.appendChild(w);
  }
  if (sk) {
    const d = el('div');
    d.appendChild(el('span', 'sk', `✦ ${sk.name}`));
    d.appendChild(document.createTextNode(' — ' + (sk.desc || '')));
    gear.appendChild(d);
  }
  elm.appendChild(gear);
  if (terrain) elm.appendChild(terrainLine(terrain));
}

function terrainLine(terrain) {
  const d = el('div', 'terrain-line');
  const head = el('div');
  head.appendChild(el('b', null, `${terrain.glyph || ''} ${terrain.name}`));
  const bits = [];
  if (terrain.def) bits.push(`DEF +${terrain.def}`);
  if (terrain.avo) bits.push(`Avoid +${terrain.avo}`);
  if (terrain.heal) bits.push(`heals ${terrain.heal}/turn`);
  bits.push(terrain.moveCost >= 99 ? 'impassable' : `move cost ${terrain.moveCost}`);
  if (terrain.blocksLos) bits.push('blocks sight');
  head.appendChild(document.createTextNode('  ·  ' + bits.join(' · ')));
  d.appendChild(head);
  return d;
}

// Damage forecast panel; fc from systems/combat forecast().
// opts.counterIfSurvives: defender's weapon reaches the attacker, so the
// missing counter is only because the forecast kills them first.
export function renderForecast(elm, fc, att, def, onConfirm, onCancel, opts) {
  elm.innerHTML = '';
  if (!fc) { elm.style.display = 'none'; return; }
  elm.style.display = '';
  elm.className = 'forecast';
  elm.appendChild(el('h3', null, '⚔  COMBAT FORECAST  ⚔'));
  const grid = el('div', 'fc-grid');
  const side = (unit, f, hpAfter) => {
    const d = el('div', 'fc-side');
    d.appendChild(el('div', 'fc-name', unit ? unit.name : '?'));
    const wep = weaponOf(unit);
    d.appendChild(el('div', 'fc-weap', wep ? `${wep.glyph || ''} ${wep.name}` : 'unarmed'));
    if (!f) {
      d.appendChild(el('div', 'fc-dmg', '—'));
      d.appendChild(el('div', 'fc-meta',
        opts && opts.counterIfSurvives ? 'counters if it survives' : 'cannot counter'));
    } else {
      const dmg = el('div', 'fc-dmg');
      dmg.appendChild(document.createTextNode(String(f.dmg)));
      if (f.strikes > 1) dmg.appendChild(el('small', null, ` ×${f.strikes}`));
      d.appendChild(dmg);
      d.appendChild(el('div', 'fc-meta', `Hit ${f.hit}% · Crit ${f.crit}%`));
      // Aura flags from combat.js: say why the numbers moved.
      if (f.standard) d.appendChild(el('div', 'fc-aura', '⚑ Ember Standard +10 hit'));
      if (f.rally) d.appendChild(el('div', 'fc-aura', '⚑ Banner Rally +2 dmg'));
      if (f.guarded) d.appendChild(el('div', 'fc-aura guard', '🛡 Shieldwall −2 dmg'));
    }
    const hp = el('div', 'fc-hp');
    hp.appendChild(document.createTextNode(`HP ${Math.max(0, unit.hp)} → `));
    const after = el('span', hpAfter <= 0 ? 'dead' : null, hpAfter <= 0 ? '0 ☠' : String(hpAfter));
    hp.appendChild(after);
    d.appendChild(hp);
    return d;
  };
  grid.appendChild(side(att, fc.att, fc.attHpAfter));
  grid.appendChild(el('div', 'fc-vs', 'VS'));
  grid.appendChild(side(def, fc.def, fc.defHpAfter));
  elm.appendChild(grid);
  elm.appendChild(el('div', 'fc-note', 'HP-after assumes every strike lands — hit rolls still decide.'));
  const btns = el('div', 'fc-btns');
  const cancel = el('button', 'btn', '◂ Back');
  cancel.onclick = () => onCancel && onCancel();
  const confirm = el('button', 'btn primary', 'Strike! ⚔');
  confirm.onclick = () => onConfirm && onConfirm();
  btns.appendChild(cancel); btns.appendChild(confirm);
  elm.appendChild(btns);
}

// Chips for every living unit, acted ones dimmed.
export function renderTurnStrip(elm, units, phase) {
  elm.innerHTML = '';
  elm.className = 'side-card';
  elm.appendChild(el('h3', null, phase === 'enemy' ? 'ENEMY PHASE — THE RUST ADVANCES' : 'YOUR BANNERS'));
  const strip = el('div', 'turn-strip');
  const living = (units || []).filter((u) => u.hp > 0)
    .slice().sort((a, b) => (a.side === b.side ? a.name.localeCompare(b.name) : a.side === 'player' ? -1 : 1));
  for (const u of living) {
    const chip = el('span', 'tp' + (u.side === 'enemy' ? ' enemy' : '') + (u.acted ? ' acted' : ''));
    chip.appendChild(el('span', 'g', u.glyph || '⚑'));
    chip.appendChild(document.createTextNode(`${u.name} ${Math.max(0, u.hp)}`));
    chip.title = `${u.name} — Lv ${u.level} ${classOf(u) ? classOf(u).name : u.classId}`;
    strip.appendChild(chip);
  }
  if (!living.length) strip.appendChild(el('span', 'muted small', 'No banners standing.'));
  elm.appendChild(strip);
}

// Overlay legend card: what the board's blue / red / purple tiles mean.
export function legendCard() {
  const card = el('div', 'side-card legend-card');
  const row = el('div', 'legend-row');
  [['move', 'Move'], ['attack', 'Attack'], ['danger', 'Danger']].forEach(([cls, label]) => {
    const item = el('span', 'legend-item');
    item.appendChild(el('span', 'swatch ' + cls));
    item.appendChild(document.createTextNode(label));
    row.appendChild(item);
  });
  card.appendChild(row);
  return card;
}

// Append a line to the battle log (kind: hit|kill|hurt|heal|sys|level).
export function feedLog(elm, text, kind) {
  const line = el('div', 'le ' + (kind || ''), text);
  elm.appendChild(line);
  while (elm.children.length > 70) elm.removeChild(elm.firstChild);
  elm.scrollTop = elm.scrollHeight;
  return line;
}
