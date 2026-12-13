// Procedural unit portraits: class headgear/armour + name-hashed hair,
// face and marks, so roster members read as people, not recolors.
import { CLASS_BY_ID } from '../data/classes.js';

function hashInt(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function lookup(map, id) {
  if (!map || !id) return null;
  if (map instanceof Map) return map.get(id) || null;
  if (Array.isArray(map)) return map.find((e) => e.id === id) || null;
  return map[id] || null;
}

// Hair colours: natural range plus two dyed ash-coast tones.
const HAIR = [
  [24, 32, 14], [32, 48, 22], [14, 42, 30], [44, 62, 52], [38, 30, 66],
  [0, 8, 16], [210, 14, 62], [350, 38, 34], [174, 42, 34], [272, 30, 40],
];
const EYE = ['#2a1c12', '#3a2410', '#1d3a4a', '#274a2e', '#4a2a4e', '#6a3410'];
const HELM = {
  knight: 'helm', cinderpaladin: 'helm', cavalier: 'helm', bannerknight: 'helm',
  bulwark: 'horned', ironwall: 'horned', skyrider: 'winged', stormrider: 'winged',
  thief: 'hood', shadowblade: 'hood', embermage: 'hat', pyrearchon: 'hat',
  cleric: 'veil', dawnkeeper: 'veil', bard: 'cap', warsinger: 'cap',
  bannerlord: 'circlet', emberlord: 'circlet', archer: 'band', ashranger: 'hood',
};
const ARMORED = new Set(['knight', 'cinderpaladin', 'bulwark', 'ironwall',
  'cavalier', 'bannerknight', 'skyrider', 'stormrider']);

// Draw a portrait of `unit` into ctx at (x,y) with square `size`.
export function drawPortrait(ctx, unit, x, y, size) {
  const hue = (unit && typeof unit.hue === 'number') ? unit.hue : 24;
  const name = (unit && unit.name) || '?';
  const classId = (unit && unit.classId) || '';
  const enemy = unit && unit.side === 'enemy';
  // Independent hashed picks per feature (name + salt).
  const pick = (arr, salt) => arr[hashInt(name + salt) % arr.length];
  const roll = (salt) => (hashInt(name + salt) % 1000) / 1000;
  const hair = pick(HAIR, '#hair');
  const hairCss = `hsl(${hair[0]},${hair[1]}%,${hair[2]}%)`;
  const hairDark = `hsl(${hair[0]},${hair[1]}%,${Math.max(6, hair[2] - 9)}%)`;
  const gear = HELM[classId] || 'hair';
  const hairStyle = pick(['long', 'spiky', 'bun', 'curly', 'braid', 'crop', 'mohawk', 'swept'], '#style');
  const hasBeard = roll('#beard') < 0.3 && gear !== 'hood' && gear !== 'veil';
  const beardStyle = pick(['full', 'goatee', 'stubble'], '#beardstyle');
  const hasPatch = roll('#patch') < 0.16 && gear !== 'veil';
  const patchSide = roll('#patchside') < 0.5 ? -1 : 1;
  const hasScar = roll('#scar') < 0.22;
  const hasFreckles = roll('#freck') < 0.3;
  const hasEarring = roll('#ear') < 0.28;
  const faceW = 0.76 + roll('#facew') * 0.14; // narrow..broad faces

  ctx.save();
  ctx.translate(x, y);
  // banner backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, `hsl(${hue},42%,${enemy ? 26 : 34}%)`);
  bg.addColorStop(1, `hsl(${(hue + 40) % 360},48%,${enemy ? 13 : 17}%)`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 4; i++) ctx.fillRect(size * (0.08 + i * 0.24), 0, size * 0.09, size);
  const glow = ctx.createRadialGradient(size / 2, size * 0.42, 2, size / 2, size * 0.42, size * 0.55);
  glow.addColorStop(0, enemy ? 'rgba(217,85,58,0.55)' : 'rgba(255,150,60,0.5)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2, cy = size * 0.46, fr = size * 0.27;
  // back hair mass (long / curly / braid fall behind the shoulders)
  if (gear === 'hair' || gear === 'band' || gear === 'circlet' || gear === 'cap') {
    ctx.fillStyle = hairDark;
    if (hairStyle === 'long' || hairStyle === 'braid') {
      ctx.beginPath();
      ctx.ellipse(cx, cy + fr * 0.55, fr * 1.02, fr * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (hairStyle === 'curly') {
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.95 + i * 0.18);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * fr * 0.88, cy + Math.sin(a) * fr * 0.8, fr * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // shoulders / cloak, with class dressing
  ctx.fillStyle = `hsl(${hue},45%,${enemy ? 20 : 27}%)`;
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.42, size);
  ctx.quadraticCurveTo(cx - size * 0.4, size * 0.72, cx - fr * 0.7, size * 0.68);
  ctx.lineTo(cx + fr * 0.7, size * 0.68);
  ctx.quadraticCurveTo(cx + size * 0.4, size * 0.72, cx + size * 0.42, size);
  ctx.closePath(); ctx.fill();
  if (ARMORED.has(classId)) { // pauldrons + breastplate sheen
    for (const s of [-1, 1]) {
      const pg = ctx.createRadialGradient(cx + s * size * 0.3, size * 0.74, 2, cx + s * size * 0.3, size * 0.78, size * 0.2);
      pg.addColorStop(0, '#c8ccd4'); pg.addColorStop(1, '#6a707c');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.ellipse(cx + s * size * 0.31, size * 0.8, size * 0.17, size * 0.13, s * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(30,34,44,0.6)'; ctx.lineWidth = Math.max(1, size * 0.012); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(200,205,215,0.5)';
    ctx.beginPath();
    ctx.moveTo(cx - fr * 0.55, size * 0.72); ctx.lineTo(cx + fr * 0.55, size * 0.72);
    ctx.lineTo(cx + fr * 0.3, size); ctx.lineTo(cx - fr * 0.3, size);
    ctx.closePath(); ctx.fill();
  } else if (classId === 'thief' || classId === 'shadowblade' || classId === 'archer' || classId === 'ashranger') {
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = size * 0.055; // chest strap
    ctx.beginPath(); ctx.moveTo(cx - size * 0.3, size * 0.74); ctx.lineTo(cx + size * 0.26, size); ctx.stroke();
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(cx - size * 0.03, size * 0.85, size * 0.06, size * 0.05);
  }
  ctx.strokeStyle = enemy ? '#d9553a' : '#ffb347';
  ctx.lineWidth = Math.max(1.5, size * 0.025);
  ctx.beginPath();
  ctx.moveTo(cx - fr * 0.7, size * 0.68); ctx.lineTo(cx, size * 0.86); ctx.lineTo(cx + fr * 0.7, size * 0.68);
  ctx.stroke();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(cx, size * 0.85, size * 0.045, 0, Math.PI * 2); ctx.fill();

  // face (skin tone + width vary by name)
  const skinL = 52 + roll('#skin') * 30;
  const skin = `hsl(${24 + roll('#skinh') * 14},${38 + roll('#skins') * 26}%,${skinL}%)`;
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.ellipse(cx, cy, fr * faceW, fr, 0, 0, Math.PI * 2); ctx.fill();
  // ears + earring
  ctx.beginPath(); ctx.ellipse(cx - fr * faceW, cy + fr * 0.1, fr * 0.13, fr * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + fr * faceW, cy + fr * 0.1, fr * 0.13, fr * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  if (hasEarring) {
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = Math.max(1.4, size * 0.018);
    ctx.beginPath(); ctx.arc(cx + fr * faceW, cy + fr * 0.34, fr * 0.11, 0, Math.PI * 2); ctx.stroke();
  }

  // beard under the mouth line
  if (hasBeard) {
    ctx.fillStyle = `hsl(${hair[0]},${Math.min(hair[1], 34)}%,${hair[2]}%)`;
    if (beardStyle === 'full') {
      ctx.beginPath();
      ctx.ellipse(cx, cy + fr * 0.62, fr * faceW * 0.92, fr * 0.52, 0, 0, Math.PI);
      ctx.quadraticCurveTo(cx, cy + fr * 1.28, cx - fr * faceW * 0.92, cy + fr * 0.62);
      ctx.closePath(); ctx.fill();
    } else if (beardStyle === 'goatee') {
      ctx.beginPath(); ctx.ellipse(cx, cy + fr * 0.82, fr * 0.3, fr * 0.34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(cx - fr * 0.26, cy + fr * 0.4, fr * 0.52, fr * 0.12); // moustache
    } else { // stubble
      ctx.fillStyle = hairDark; ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.ellipse(cx, cy + fr * 0.58, fr * faceW * 0.9, fr * 0.48, 0, 0, Math.PI); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // ---- headgear / hair front ----
  const steel = '#9aa1ad', steelDark = '#5f6672';
  if (gear === 'helm' || gear === 'horned' || gear === 'winged') {
    const hg = ctx.createLinearGradient(cx - fr, cy - fr, cx + fr, cy);
    hg.addColorStop(0, '#c8ccd4'); hg.addColorStop(0.6, steel); hg.addColorStop(1, steelDark);
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(cx, cy - fr * 0.22, fr * 0.98, fr * 0.86, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - fr * 0.98, cy - fr * 0.26, fr * 1.96, fr * 0.2); // brow band
    ctx.fillRect(cx - fr * 0.09, cy - fr * 0.1, fr * 0.18, fr * 0.62); // nasal guard
    ctx.strokeStyle = 'rgba(30,34,44,0.55)'; ctx.lineWidth = Math.max(1, size * 0.014);
    ctx.beginPath(); ctx.moveTo(cx - fr * 0.98, cy - fr * 0.06); ctx.lineTo(cx + fr * 0.98, cy - fr * 0.06); ctx.stroke();
    if (gear === 'helm') { // crest plume in side colour
      ctx.fillStyle = enemy ? '#d9553a' : '#ff7a2f';
      ctx.beginPath();
      ctx.moveTo(cx - fr * 0.14, cy - fr * 1.02);
      ctx.quadraticCurveTo(cx + fr * 0.1, cy - fr * 1.5, cx + fr * 0.34, cy - fr * 1.28);
      ctx.quadraticCurveTo(cx + fr * 0.18, cy - fr * 1.0, cx + fr * 0.14, cy - fr * 0.92);
      ctx.lineTo(cx - fr * 0.14, cy - fr * 0.92);
      ctx.closePath(); ctx.fill();
    } else if (gear === 'horned') {
      ctx.fillStyle = '#e6d7b4';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * fr * 0.85, cy - fr * 0.55);
        ctx.quadraticCurveTo(cx + s * fr * 1.5, cy - fr * 0.75, cx + s * fr * 1.42, cy - fr * 1.3);
        ctx.quadraticCurveTo(cx + s * fr * 1.12, cy - fr * 0.85, cx + s * fr * 0.8, cy - fr * 0.3);
        ctx.closePath(); ctx.fill();
      }
    } else { // winged: feather wings sweeping back
      ctx.fillStyle = '#eef2f4';
      for (const s of [-1, 1]) for (let f = 0; f < 3; f++) {
        ctx.beginPath();
        ctx.moveTo(cx + s * fr * 0.7, cy - fr * (0.35 + f * 0.22));
        ctx.quadraticCurveTo(cx + s * fr * 1.55, cy - fr * (0.95 + f * 0.2), cx + s * fr * 1.6, cy - fr * (0.45 + f * 0.24));
        ctx.quadraticCurveTo(cx + s * fr * 1.05, cy - fr * (0.3 + f * 0.2), cx + s * fr * 0.72, cy - fr * (0.12 + f * 0.2));
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (gear === 'hood') {
    ctx.fillStyle = `hsl(${hue},40%,${enemy ? 18 : 24}%)`;
    ctx.beginPath();
    ctx.ellipse(cx, cy - fr * 0.1, fr * 1.14, fr * 1.2, 0, Math.PI * 0.92, Math.PI * 2.08);
    ctx.quadraticCurveTo(cx + fr * 1.08, cy + fr * 0.95, cx + fr * 0.58, cy + fr * 0.78);
    ctx.quadraticCurveTo(cx + fr * 0.86, cy - fr * 0.05, cx, cy - fr * 0.74);
    ctx.quadraticCurveTo(cx - fr * 0.86, cy - fr * 0.05, cx - fr * 0.58, cy + fr * 0.78);
    ctx.quadraticCurveTo(cx - fr * 1.08, cy + fr * 0.95, cx - fr * 1.14, cy - fr * 0.1);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,71,0.65)'; ctx.lineWidth = Math.max(1.2, size * 0.016);
    ctx.beginPath(); ctx.ellipse(cx, cy - fr * 0.02, fr * 0.88, fr * 0.98, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  } else if (gear === 'hat') { // mage: bent pointed hat
    ctx.fillStyle = `hsl(${hue},46%,26%)`;
    ctx.beginPath(); ctx.ellipse(cx, cy - fr * 0.52, fr * 1.25, fr * 0.3, -0.06, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - fr * 0.78, cy - fr * 0.55);
    ctx.quadraticCurveTo(cx - fr * 0.4, cy - fr * 1.55, cx + fr * 0.66, cy - fr * 1.6);
    ctx.quadraticCurveTo(cx + fr * 0.3, cy - fr * 1.15, cx + fr * 0.78, cy - fr * 0.55);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(cx - fr * 0.8, cy - fr * 0.72, fr * 1.6, fr * 0.17);
    ctx.beginPath(); ctx.arc(cx + fr * 0.66, cy - fr * 1.6, fr * 0.13, 0, Math.PI * 2); ctx.fill();
  } else if (gear === 'veil') { // cleric: veil + circlet
    ctx.fillStyle = 'rgba(240,234,218,0.92)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - fr * 0.16, fr * 1.04, fr * 1.1, 0, Math.PI * 0.98, Math.PI * 2.02);
    ctx.quadraticCurveTo(cx + fr * 1.0, cy + fr * 1.05, cx + fr * 0.62, cy + fr * 0.8);
    ctx.quadraticCurveTo(cx + fr * 0.8, cy, cx, cy - fr * 0.66);
    ctx.quadraticCurveTo(cx - fr * 0.8, cy, cx - fr * 0.62, cy + fr * 0.8);
    ctx.quadraticCurveTo(cx - fr * 1.0, cy + fr * 1.05, cx - fr * 1.04, cy - fr * 0.16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = Math.max(1.6, size * 0.022);
    ctx.beginPath(); ctx.arc(cx, cy - fr * 0.3, fr * 0.86, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath(); ctx.arc(cx, cy - fr * 0.98, fr * 0.11, 0, Math.PI * 2); ctx.fill();
  } else {
    // hair front by style (also under band / circlet / cap)
    ctx.fillStyle = hairCss;
    if (hairStyle === 'spiky' || hairStyle === 'mohawk') {
      const spikes = hairStyle === 'mohawk' ? 5 : 7;
      const spread = hairStyle === 'mohawk' ? 0.34 : 0.85;
      ctx.beginPath();
      ctx.moveTo(cx - fr * spread, cy - fr * 0.42);
      for (let i = 0; i < spikes; i++) {
        const px = cx - fr * spread + (2 * fr * spread * (i + 0.5)) / spikes;
        const tall = fr * (0.95 + roll('#spike' + i) * 0.55) * (hairStyle === 'mohawk' ? 1.25 : 1);
        ctx.lineTo(px, cy - tall);
        ctx.lineTo(cx - fr * spread + (2 * fr * spread * (i + 1)) / spikes, cy - fr * 0.5);
      }
      ctx.quadraticCurveTo(cx, cy - fr * 0.18, cx - fr * spread, cy - fr * 0.42);
      ctx.closePath(); ctx.fill();
    } else if (hairStyle === 'bun') {
      ctx.beginPath(); ctx.arc(cx, cy - fr * 1.08, fr * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, cy - fr * 0.48, fr * 0.9, fr * 0.62, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = Math.max(1.4, size * 0.018);
      ctx.beginPath(); ctx.moveTo(cx - fr * 0.5, cy - fr * 1.22); ctx.lineTo(cx + fr * 0.52, cy - fr * 0.98); ctx.stroke();
    } else if (hairStyle === 'curly') {
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * (1.02 + i * 0.135);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * fr * 0.8, cy - fr * 0.18 + Math.sin(a) * fr * 0.72, fr * (0.3 + roll('#curl' + i) * 0.12), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (hairStyle === 'crop') {
      ctx.beginPath(); ctx.ellipse(cx, cy - fr * 0.42, fr * 0.86, fr * 0.66, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
    } else { // long / braid / swept: cap + side locks, fringe sweep varies
      const sweep = (roll('#sweep') - 0.5) * fr * 0.7;
      ctx.beginPath();
      ctx.ellipse(cx, cy - fr * 0.4, fr * 0.94, fr * 0.74, 0, Math.PI, Math.PI * 2);
      ctx.quadraticCurveTo(cx + fr * 0.45, cy - fr * 0.22, cx + sweep, cy - fr * 0.5);
      ctx.quadraticCurveTo(cx - fr * 0.5, cy - fr * 0.16, cx - fr * 0.94, cy - fr * 0.4);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - fr * 0.97, cy - fr * 0.44, fr * 0.22, fr * 1.25);
      ctx.fillRect(cx + fr * 0.75, cy - fr * 0.44, fr * 0.22, fr * 1.25);
      if (hairStyle === 'braid') { // segmented braid over one shoulder
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.ellipse(cx + fr * 0.82 + (i % 2 ? fr * 0.07 : -fr * 0.02), cy + fr * (0.55 + i * 0.3), fr * 0.17, fr * 0.2, 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f2c14e';
        ctx.beginPath(); ctx.arc(cx + fr * 0.84, cy + fr * 1.82, fr * 0.09, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (gear === 'band') { // archer headband + knot tails
      ctx.fillStyle = enemy ? '#d9553a' : '#15917b';
      ctx.fillRect(cx - fr * 0.92, cy - fr * 0.62, fr * 1.84, fr * 0.26);
      ctx.beginPath();
      ctx.moveTo(cx + fr * 0.92, cy - fr * 0.5);
      ctx.quadraticCurveTo(cx + fr * 1.3, cy - fr * 0.1, cx + fr * 1.18, cy + fr * 0.42);
      ctx.quadraticCurveTo(cx + fr * 0.98, cy + fr * 0.05, cx + fr * 0.9, cy - fr * 0.3);
      ctx.closePath(); ctx.fill();
    } else if (gear === 'circlet') { // lord circlet + ember gem
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = Math.max(2, size * 0.03);
      ctx.beginPath(); ctx.arc(cx, cy - fr * 0.34, fr * 0.9, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.moveTo(cx, cy - fr * 1.18); ctx.lineTo(cx + fr * 0.13, cy - fr * 0.98);
      ctx.lineTo(cx, cy - fr * 0.78); ctx.lineTo(cx - fr * 0.13, cy - fr * 0.98);
      ctx.closePath(); ctx.fill();
    } else if (gear === 'cap') { // bard feather cap
      ctx.fillStyle = `hsl(${hue},52%,32%)`;
      ctx.beginPath(); ctx.ellipse(cx + fr * 0.12, cy - fr * 0.62, fr * 0.85, fr * 0.5, -0.16, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - fr * 0.78, cy - fr * 0.68, fr * 1.8, fr * 0.16);
      ctx.strokeStyle = '#7ed491'; ctx.lineWidth = Math.max(2, size * 0.028); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + fr * 0.62, cy - fr * 0.78);
      ctx.quadraticCurveTo(cx + fr * 1.15, cy - fr * 1.5, cx + fr * 0.9, cy - fr * 1.58);
      ctx.stroke();
    }
  }

  // ---- face ----
  const ey = cy + fr * 0.08, ex = fr * 0.34;
  ctx.strokeStyle = 'rgba(40,26,18,0.85)';
  ctx.lineWidth = Math.max(1.2, size * (0.016 + roll('#brow') * 0.012));
  ctx.lineCap = 'round';
  const browTilt = enemy ? fr * 0.12 : fr * 0.03;
  ctx.beginPath();
  ctx.moveTo(cx - ex - fr * 0.17, ey - fr * 0.3 + browTilt); ctx.lineTo(cx - ex + fr * 0.17, ey - fr * 0.34 - browTilt * 0.4);
  ctx.moveTo(cx + ex + fr * 0.17, ey - fr * 0.3 + browTilt); ctx.lineTo(cx + ex - fr * 0.17, ey - fr * 0.34 - browTilt * 0.4);
  ctx.stroke();
  const eyeCss = pick(EYE, '#eye');
  for (const s of [-1, 1]) {
    if (hasPatch && s === patchSide) continue;
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath(); ctx.ellipse(cx + s * ex, ey, fr * 0.13, fr * 0.15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = eyeCss;
    ctx.beginPath(); ctx.ellipse(cx + s * ex, ey, fr * 0.085, fr * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(cx + s * ex + fr * 0.03, ey - fr * 0.05, fr * 0.03, 0, Math.PI * 2); ctx.fill();
  }
  if (hasPatch) { // eyepatch + strap
    ctx.strokeStyle = '#2a2118'; ctx.lineWidth = Math.max(1.6, size * 0.024);
    ctx.beginPath();
    ctx.moveTo(cx - fr * 0.85, ey - fr * 0.62);
    ctx.lineTo(cx + patchSide * ex, ey);
    ctx.lineTo(cx + fr * 0.85, ey + fr * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#241c14';
    ctx.beginPath(); ctx.ellipse(cx + patchSide * ex, ey, fr * 0.2, fr * 0.24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = Math.max(1, size * 0.014); ctx.stroke();
  }
  if (classId === 'embermage' || classId === 'pyrearchon') { // spectacles
    ctx.strokeStyle = 'rgba(60,44,24,0.9)'; ctx.lineWidth = Math.max(1.2, size * 0.016);
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.arc(cx + s * ex, ey, fr * 0.21, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cx - ex + fr * 0.21, ey); ctx.lineTo(cx + ex - fr * 0.21, ey); ctx.stroke();
  }
  // nose + mouth (expression by hash; enemies sterner)
  ctx.strokeStyle = 'rgba(120,70,45,0.75)'; ctx.lineWidth = Math.max(1.1, size * 0.016);
  ctx.beginPath();
  ctx.moveTo(cx + fr * 0.04, cy + fr * 0.22); ctx.lineTo(cx - fr * 0.03, cy + fr * 0.4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,60,40,0.85)';
  const mouth = enemy ? 'flat' : pick(['smile', 'smile', 'flat', 'grin', 'smirk'], '#mouth');
  ctx.beginPath();
  if (mouth === 'smile') ctx.arc(cx, cy + fr * 0.44, fr * 0.22, Math.PI * 0.18, Math.PI * 0.82);
  else if (mouth === 'grin') {
    ctx.arc(cx, cy + fr * 0.46, fr * 0.24, Math.PI * 0.1, Math.PI * 0.9);
    ctx.moveTo(cx - fr * 0.23, cy + fr * 0.53); ctx.lineTo(cx + fr * 0.23, cy + fr * 0.53);
  } else if (mouth === 'smirk') {
    ctx.moveTo(cx - fr * 0.18, cy + fr * 0.56);
    ctx.quadraticCurveTo(cx + fr * 0.05, cy + fr * 0.62, cx + fr * 0.22, cy + fr * 0.48);
  } else { ctx.moveTo(cx - fr * 0.2, cy + fr * 0.58); ctx.lineTo(cx + fr * 0.2, cy + fr * 0.58); }
  ctx.stroke();
  if (hasScar) {
    ctx.strokeStyle = 'rgba(200,120,100,0.85)'; ctx.lineWidth = Math.max(1.2, size * 0.018);
    const sx = cx + (roll('#scarside') < 0.5 ? -1 : 1) * fr * 0.52;
    ctx.beginPath(); ctx.moveTo(sx, cy + fr * 0.18); ctx.lineTo(sx + fr * 0.1, cy + fr * 0.52); ctx.stroke();
  }
  if (hasFreckles) {
    ctx.fillStyle = 'rgba(150,90,55,0.55)';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(cx + (roll('#fr' + i) - 0.5) * fr * 1.05, cy + fr * (0.3 + roll('#frb' + i) * 0.16), Math.max(0.8, size * 0.008), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // class glyph badge
  const cls = lookup(CLASS_BY_ID, classId);
  const glyph = (unit && unit.glyph) || (cls && cls.glyph) || '⚑';
  const bx = size * 0.84, by = size * 0.85, br = size * 0.135;
  ctx.fillStyle = enemy ? '#9c3524' : '#0f7a6d';
  ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ecdfc2'; ctx.lineWidth = Math.max(1.2, size * 0.02); ctx.stroke();
  ctx.fillStyle = '#fff7ea';
  ctx.font = `${Math.round(br * 1.25)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(glyph, bx, by + 1);
  if (unit && unit.boss) {
    ctx.font = `${Math.round(size * 0.2)}px Georgia, serif`;
    ctx.fillStyle = '#f2c14e';
    ctx.fillText('♛', size * 0.15, size * 0.15);
  }
  ctx.restore();
}

// Convenience: a canvas element with the portrait already painted.
export function portraitCanvas(unit, size) {
  const c = document.createElement('canvas');
  c.width = size * 2; c.height = size * 2;
  c.style.width = size + 'px'; c.style.height = size + 'px';
  drawPortrait(c.getContext('2d'), unit, 0, 0, size * 2);
  return c;
}
