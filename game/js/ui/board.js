// Canvas battle board: painted terrain, move/attack/threat overlays, banner tokens.
import { terrainById } from '../data/terrain.js';

export const TILE = 56;

// Tile size that fits `map` inside w x h (floored for legibility; the
// canvas is rendered at 2x and CSS-scaled, so large tiles stay crisp).
export function tileSizeFor(w, h, map) {
  if (!map) return TILE;
  return Math.max(30, Math.min(160, Math.floor(Math.min(w / map.w, h / map.h))));
}

function rnd(x, y, salt) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 3, 974634);
  h ^= h >>> 13; h = Math.imul(h, 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const FALLBACK = {
  plain: ['#8a8f6a', '#7c815e'], forest: ['#4d6b45', '#3e5a38'], hill: ['#9a8a62', '#87754f'],
  water: ['#3d6a8a', '#33597a'], wall: ['#6b6f78', '#595d66'], fort: ['#a08b62', '#8a764f'],
  village: ['#a8916a', '#94805c'], bridge: ['#8a6f4d', '#755c3e'], mountain: ['#7d7a72', '#68655d'],
};

function neighbourId(map, x, y) {
  if (!map || x < 0 || y < 0 || x >= map.w || y >= map.h) return null;
  return map.tiles[y * map.w + x];
}

function paintTerrain(ctx, terr, px, py, ts, x, y, t, map) {
  const id = (terr && terr.id) || 'plain';
  const pal = FALLBACK[id] || FALLBACK.plain;
  const base = (terr && terr.color) || pal[0];
  const edge = (terr && terr.edge) || pal[1];
  ctx.fillStyle = (x + y) % 2 === 0 ? base : edge;
  ctx.fillRect(px, py, ts, ts);
  // soft top light
  const g = ctx.createLinearGradient(px, py, px, py + ts);
  g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = g; ctx.fillRect(px, py, ts, ts);
  const u = ts / 56; // unit scale
  ctx.save(); ctx.translate(px, py); ctx.scale(u, u);
  if (id === 'plain') {
    // Sparse, hash-varied detail: many tiles stay near-bare so the field
    // reads as ground, not a repeating grass pattern.
    const mood = rnd(x, y, 41);
    if (mood < 0.62) { // 1-3 grass tufts, shape varies per tile
      const tufts = 1 + Math.floor(rnd(x, y, 42) * 3);
      ctx.lineCap = 'round';
      for (let i = 0; i < tufts; i++) {
        const gx = 8 + rnd(x, y, i * 3 + 1) * 40, gy = 14 + rnd(x, y, i * 3 + 2) * 34;
        const lean = (rnd(x, y, i * 3 + 3) - 0.5) * 5, tall = 4.5 + rnd(x, y, i + 20) * 4;
        ctx.strokeStyle = `rgba(${58 + Math.floor(rnd(x, y, i + 30) * 30)},${78 + Math.floor(rnd(x, y, i + 31) * 26)},40,0.55)`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + lean * 0.4, gy - tall * 0.6, gx + lean, gy - tall);
        ctx.moveTo(gx + 3, gy); ctx.quadraticCurveTo(gx + 3 + lean * 0.3, gy - tall * 0.5, gx + 4 + lean * 0.7, gy - tall * 0.8);
        if (rnd(x, y, i + 50) > 0.5) { ctx.moveTo(gx - 3, gy); ctx.lineTo(gx - 4.5 + lean * 0.5, gy - tall * 0.65); }
        ctx.stroke();
      }
    } else if (mood < 0.8) { // dry / ash patch
      ctx.fillStyle = 'rgba(214,206,188,0.32)';
      ctx.beginPath(); ctx.ellipse(13 + rnd(x, y, 32) * 30, 15 + rnd(x, y, 33) * 28, 8 + rnd(x, y, 34) * 6, 3.5 + rnd(x, y, 35) * 2.5, rnd(x, y, 36) * 1.2, 0, Math.PI * 2); ctx.fill();
    } else if (mood < 0.92) { // scattered pebbles
      ctx.fillStyle = 'rgba(90,88,80,0.5)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(9 + rnd(x, y, 60 + i) * 38, 12 + rnd(x, y, 65 + i) * 34, 1.8 + rnd(x, y, 70 + i) * 2, 1.2 + rnd(x, y, 75 + i) * 1.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } // else: bare tile, checker tint alone carries it
  } else if (id === 'forest') {
    const tree = (tx, ty, s) => {
      ctx.fillStyle = '#4a3520'; ctx.fillRect(tx - 1.6, ty + s * 0.5, 3.2, s * 0.42);
      ctx.fillStyle = '#2e4d2c';
      ctx.beginPath(); ctx.moveTo(tx, ty - s); ctx.lineTo(tx + s * 0.52, ty + s * 0.62); ctx.lineTo(tx - s * 0.52, ty + s * 0.62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3c6338';
      ctx.beginPath(); ctx.moveTo(tx, ty - s * 0.72); ctx.lineTo(tx + s * 0.4, ty + s * 0.34); ctx.lineTo(tx - s * 0.4, ty + s * 0.34); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,110,0.5)';
      ctx.beginPath(); ctx.arc(tx - s * 0.14, ty - s * 0.34, 1.7, 0, Math.PI * 2); ctx.fill();
    };
    tree(15 + rnd(x, y, 1) * 6, 26, 17); tree(38 + rnd(x, y, 2) * 6, 22, 15); tree(27, 42, 14);
  } else if (id === 'hill') {
    // Shaded mound: lit upper-left slope, shadowed lower-right, then
    // contour chevrons following the dome.
    const mx = 28 + (rnd(x, y, 7) - 0.5) * 6;
    const mound = ctx.createRadialGradient(mx - 9, 20, 4, mx, 34, 30);
    mound.addColorStop(0, 'rgba(255,236,190,0.55)');
    mound.addColorStop(0.55, 'rgba(190,160,105,0.28)');
    mound.addColorStop(1, 'rgba(70,55,30,0.42)');
    ctx.fillStyle = mound;
    ctx.beginPath(); ctx.ellipse(mx, 34, 25, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(60,45,25,0.30)'; // cast shadow at the foot
    ctx.beginPath(); ctx.ellipse(mx + 4, 51, 22, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(96,78,44,0.8)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const cy = 17 + i * 12, cx = mx + (rnd(x, y, i) - 0.5) * 5;
      ctx.beginPath(); ctx.moveTo(cx - 15 + i * 2.5, cy + 6); ctx.lineTo(cx, cy - 5); ctx.lineTo(cx + 15 - i * 2.5, cy + 6); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,200,0.35)'; ctx.lineWidth = 1.2; // sunlit lip
      ctx.beginPath(); ctx.moveTo(cx - 15 + i * 2.5, cy + 4.4); ctx.lineTo(cx, cy - 6.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(96,78,44,0.8)'; ctx.lineWidth = 2.6;
    }
  } else if (id === 'water') {
    ctx.strokeStyle = 'rgba(205,235,250,0.75)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const wy = 13 + i * 15, off = Math.sin(t * 1.6 + x * 1.3 + y + i * 2) * 3;
      ctx.beginPath();
      ctx.moveTo(6 + off, wy);
      ctx.quadraticCurveTo(16 + off, wy - 5, 27 + off, wy);
      ctx.quadraticCurveTo(38 + off, wy + 5, 50 + off, wy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,170,90,0.28)';
    ctx.fillRect(8 + rnd(x, y, 4) * 30, 8 + rnd(x, y, 5) * 36, 12, 2.4);
    // shoreline foam wherever water meets land (not bridge decks)
    const sides = [
      { n: neighbourId(map, x, y - 1), horiz: true, at: 0 },
      { n: neighbourId(map, x, y + 1), horiz: true, at: 56 },
      { n: neighbourId(map, x - 1, y), horiz: false, at: 0 },
      { n: neighbourId(map, x + 1, y), horiz: false, at: 56 },
    ];
    for (const s of sides) {
      if (!s.n || s.n === 'water' || s.n === 'bridge') continue;
      const dir = s.at === 0 ? 1 : -1;
      // pale shallows band hugging the shore
      ctx.fillStyle = 'rgba(190,225,235,0.30)';
      if (s.horiz) ctx.fillRect(0, s.at === 0 ? 0 : 49, 56, 7); else ctx.fillRect(s.at === 0 ? 0 : 49, 0, 7, 56);
      // broken foam line, breathing with t
      ctx.strokeStyle = 'rgba(245,252,255,0.85)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let seg = 0; seg < 4; seg++) {
        const a0 = seg * 14 + rnd(x + seg, y, s.horiz ? 81 : 82) * 4;
        const wob = Math.sin(t * 2.2 + x * 1.7 + y * 2.3 + seg * 1.9) * 1.6;
        const off = s.at + dir * (2.6 + wob);
        ctx.beginPath();
        if (s.horiz) { ctx.moveTo(a0, off); ctx.quadraticCurveTo(a0 + 5, off + dir * 2, a0 + 10, off); }
        else { ctx.moveTo(off, a0); ctx.quadraticCurveTo(off + dir * 2, a0 + 5, off, a0 + 10); }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; // foam flecks
      for (let i = 0; i < 5; i++) {
        const along = 4 + rnd(x, y, 90 + i + (s.horiz ? 0 : 7)) * 48;
        const off = s.at + dir * (5 + rnd(x, y, 97 + i) * 5);
        ctx.beginPath();
        ctx.arc(s.horiz ? along : off, s.horiz ? off : along, 1 + rnd(x, y, 103 + i) * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (id === 'wall') {
    ctx.fillStyle = '#7a7e88'; ctx.fillRect(2, 8, 52, 42);
    ctx.fillStyle = '#8d919b';
    for (let i = 0; i < 4; i++) ctx.fillRect(3 + i * 13.5, 1, 9, 10);
    ctx.strokeStyle = 'rgba(40,42,50,0.55)'; ctx.lineWidth = 1.6;
    for (let r = 0; r < 4; r++) { ctx.beginPath(); ctx.moveTo(2, 18 + r * 10); ctx.lineTo(54, 18 + r * 10); ctx.stroke(); }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const bx = 8 + c * 13 + (r % 2) * 6;
      ctx.beginPath(); ctx.moveTo(bx, 9 + r * 10); ctx.lineTo(bx, 18 + r * 10); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(2, 8, 52, 4);
  } else if (id === 'fort') {
    ctx.fillStyle = '#b39b6e'; ctx.fillRect(5, 14, 46, 38);
    ctx.fillStyle = '#c6ae7e';
    for (let i = 0; i < 4; i++) ctx.fillRect(6 + i * 12, 5, 8, 11);
    ctx.fillStyle = '#8a764f'; ctx.fillRect(5, 14, 46, 5);
    ctx.fillStyle = '#4a3a24';
    ctx.beginPath(); ctx.moveTo(21, 52); ctx.lineTo(21, 34); ctx.quadraticCurveTo(28, 26, 35, 34); ctx.lineTo(35, 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff7a2f';
    ctx.beginPath(); ctx.moveTo(28, 5); ctx.lineTo(28, -2 + 4); ctx.lineTo(39, 6); ctx.lineTo(28, 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(28, 14); ctx.lineTo(28, 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,200,110,0.9)'; ctx.fillRect(11, 24, 5, 7); ctx.fillRect(40, 24, 5, 7);
  } else if (id === 'village') {
    const house = (hx, hy, s, roof) => {
      ctx.fillStyle = '#e6d7b4'; ctx.fillRect(hx, hy, s, s * 0.72);
      ctx.fillStyle = roof;
      ctx.beginPath(); ctx.moveTo(hx - 2, hy + 1); ctx.lineTo(hx + s / 2, hy - s * 0.52); ctx.lineTo(hx + s + 2, hy + 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a4028'; ctx.fillRect(hx + s * 0.38, hy + s * 0.3, s * 0.24, s * 0.42);
      ctx.fillStyle = 'rgba(255,200,110,0.95)'; ctx.fillRect(hx + s * 0.12, hy + s * 0.22, s * 0.18, s * 0.18);
    };
    house(6, 24, 22, '#a24a32'); house(31, 17, 19, '#7a5a34');
    ctx.strokeStyle = 'rgba(120,100,70,0.6)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 52); ctx.quadraticCurveTo(28, 44, 56, 52); ctx.stroke();
  } else if (id === 'bridge') {
    ctx.fillStyle = '#3d6a8a'; ctx.fillRect(0, 0, 56, 7); ctx.fillRect(0, 49, 56, 7);
    ctx.fillStyle = '#9a7a52'; ctx.fillRect(0, 8, 56, 40);
    ctx.strokeStyle = 'rgba(70,50,28,0.7)'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(4 + i * 10, 8); ctx.lineTo(4 + i * 10, 48); ctx.stroke(); }
    ctx.fillStyle = '#755c3e'; ctx.fillRect(0, 8, 56, 5); ctx.fillRect(0, 43, 56, 5);
    ctx.fillStyle = '#5a4630';
    [5, 25, 45].forEach((pxx) => { ctx.fillRect(pxx, 5, 5, 9); ctx.fillRect(pxx, 42, 5, 9); });
  } else if (id === 'mountain') {
    const peak = (cx, base, hgt, col) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(cx - hgt * 0.62, base); ctx.lineTo(cx, base - hgt); ctx.lineTo(cx + hgt * 0.62, base); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#eef2f4';
      ctx.beginPath();
      ctx.moveTo(cx - hgt * 0.2, base - hgt * 0.68); ctx.lineTo(cx, base - hgt); ctx.lineTo(cx + hgt * 0.2, base - hgt * 0.68);
      ctx.lineTo(cx + hgt * 0.07, base - hgt * 0.58); ctx.lineTo(cx - hgt * 0.05, base - hgt * 0.66);
      ctx.closePath(); ctx.fill();
    };
    peak(19, 50, 36, '#6e6b63'); peak(39, 52, 44, '#7d7a72');
  }
  ctx.restore();
}

function overlayTile(ctx, px, py, ts, fill, stroke) {
  ctx.fillStyle = fill; ctx.fillRect(px + 1, py + 1, ts - 2, ts - 2);
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.strokeRect(px + 1.5, py + 1.5, ts - 3, ts - 3); }
}

// Class silhouette drawn in unit space (disc radius = 1) so every class
// reads by shape alone at tile size and when the board is shrunk.
// Promoted classes reuse their base shape, bolder.
const SILHOUETTE = {
  bannerlord: 'banner', emberlord: 'banner',
  knight: 'shield', cinderpaladin: 'shield',
  archer: 'bow', ashranger: 'bow',
  embermage: 'mage', pyrearchon: 'mage',
  cleric: 'cleric', dawnkeeper: 'cleric',
  cavalier: 'horse', bannerknight: 'horse',
  skyrider: 'wings', stormrider: 'wings',
  thief: 'hood', shadowblade: 'hood',
  bulwark: 'bulwark', ironwall: 'bulwark',
  bard: 'lute', warsinger: 'lute',
};

function drawSilhouette(ctx, unit, cx, cy, r, accent) {
  const kind = SILHOUETTE[unit.classId];
  if (!kind) { // unknown class: keep the glyph, never a blank coin
    ctx.fillStyle = '#fff7ea';
    ctx.font = `${Math.round(r * 1.15)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1.5;
    ctx.fillText(unit.glyph || '⚑', cx, cy - r * 0.06);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    return;
  }
  ctx.save();
  ctx.translate(cx, cy - r * 0.04);
  ctx.scale(r, r);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const cream = '#fff3dc', ink = 'rgba(38,26,18,0.9)', gold = '#f2c14e';
  ctx.strokeStyle = ink; ctx.lineWidth = 0.085;
  const poly = (pts, fill) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.closePath();
    ctx.fillStyle = fill || cream; ctx.fill(); ctx.stroke();
  };
  const line = (pts, color, w) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
    ctx.strokeStyle = ink; ctx.lineWidth = 0.085;
  };
  if (kind === 'shield') { // knight: heater shield + cross
    ctx.beginPath();
    ctx.moveTo(-0.46, -0.58); ctx.lineTo(0.46, -0.58); ctx.lineTo(0.46, 0.02);
    ctx.quadraticCurveTo(0.46, 0.46, 0, 0.68);
    ctx.quadraticCurveTo(-0.46, 0.46, -0.46, 0.02);
    ctx.closePath(); ctx.fillStyle = cream; ctx.fill(); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(-0.1, -0.46, 0.2, 0.82); ctx.fillRect(-0.34, -0.24, 0.68, 0.2);
  } else if (kind === 'bulwark') { // bulwark: wide tower shield + boss
    ctx.beginPath();
    ctx.moveTo(-0.58, -0.62); ctx.lineTo(0.58, -0.62); ctx.lineTo(0.58, 0.58);
    ctx.quadraticCurveTo(0, 0.72, -0.58, 0.58);
    ctx.closePath(); ctx.fillStyle = cream; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = accent; ctx.lineWidth = 0.09;
    ctx.strokeRect(-0.44, -0.48, 0.88, 0.96);
    ctx.fillStyle = gold; ctx.strokeStyle = ink; ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.arc(0, 0, 0.19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = accent;
    [[-0.44, -0.48], [0.44, -0.48], [-0.44, 0.48], [0.44, 0.48]].forEach((p) => {
      ctx.beginPath(); ctx.arc(p[0], p[1], 0.055, 0, Math.PI * 2); ctx.fill();
    });
  } else if (kind === 'horse') { // cavalier: horse head in profile
    poly([[-0.52, 0.66], [-0.4, 0.05], [-0.5, -0.34], [-0.28, -0.62], [-0.06, -0.5],
      [0.3, -0.34], [0.62, 0.08], [0.58, 0.3], [0.3, 0.34], [0.02, 0.2], [-0.02, 0.66]]);
    // mane sweep
    ctx.beginPath();
    ctx.moveTo(-0.28, -0.62);
    ctx.quadraticCurveTo(-0.62, -0.3, -0.54, 0.3);
    ctx.quadraticCurveTo(-0.4, 0.05, -0.34, -0.28);
    ctx.quadraticCurveTo(-0.24, -0.48, -0.1, -0.52);
    ctx.closePath(); ctx.fillStyle = accent; ctx.fill();
    poly([[-0.3, -0.58], [-0.22, -0.82], [-0.02, -0.6]], cream); // ear
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(0.08, -0.24, 0.065, 0, Math.PI * 2); ctx.fill(); // eye
    ctx.beginPath(); ctx.arc(0.46, 0.18, 0.05, 0, Math.PI * 2); ctx.fill(); // nostril
  } else if (kind === 'wings') { // skyrider: spread feathered wings
    for (const s of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        ctx.beginPath();
        ctx.moveTo(s * 0.08, -0.05 + f * 0.16);
        ctx.quadraticCurveTo(s * (0.52 + f * 0.05), -0.7 + f * 0.32, s * 0.86, -0.44 + f * 0.36);
        ctx.quadraticCurveTo(s * 0.45, -0.12 + f * 0.2, s * 0.1, 0.14 + f * 0.13);
        ctx.closePath(); ctx.fillStyle = f === 1 ? gold : cream; ctx.fill(); ctx.stroke();
      }
    }
    ctx.beginPath(); ctx.ellipse(0, 0.12, 0.17, 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -0.42, 0.16, 0, Math.PI * 2);
    ctx.fillStyle = cream; ctx.fill(); ctx.stroke();
  } else if (kind === 'bow') { // archer: bow, string, nocked arrow
    ctx.beginPath();
    ctx.arc(-0.08, 0, 0.62, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.strokeStyle = cream; ctx.lineWidth = 0.15; ctx.stroke();
    ctx.beginPath();
    ctx.arc(-0.08, 0, 0.62, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.strokeStyle = ink; ctx.lineWidth = 0.045; ctx.stroke();
    const tipX = -0.08 + 0.62 * Math.cos(Math.PI * 0.42), tipY = 0.62 * Math.sin(Math.PI * 0.42);
    line([[tipX, -tipY], [-0.34, 0], [tipX, tipY]], 'rgba(255,247,234,0.9)', 0.04);
    line([[-0.34, 0], [0.62, 0]], gold, 0.09); // arrow shaft
    poly([[0.62, -0.14], [0.86, 0], [0.62, 0.14]], cream); // arrowhead
    poly([[-0.34, 0], [-0.52, -0.16], [-0.46, 0], [-0.52, 0.16]], accent); // fletching
  } else if (kind === 'mage') { // embermage: bent pointed hat + flame
    poly([[-0.56, -0.08], [0.56, -0.08], [0.44, 0.08], [-0.44, 0.08]], accent); // brim
    ctx.beginPath();
    ctx.moveTo(-0.36, -0.08);
    ctx.quadraticCurveTo(-0.2, -0.55, 0.34, -0.78); // bent tip
    ctx.quadraticCurveTo(0.12, -0.42, 0.36, -0.08);
    ctx.closePath(); ctx.fillStyle = cream; ctx.fill(); ctx.stroke();
    ctx.fillStyle = gold; // hat band star
    ctx.beginPath(); ctx.arc(0, -0.2, 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); // flame under the brim
    ctx.moveTo(0, 0.68);
    ctx.quadraticCurveTo(-0.34, 0.42, -0.12, 0.2);
    ctx.quadraticCurveTo(-0.02, 0.34, 0.06, 0.16);
    ctx.quadraticCurveTo(0.3, 0.4, 0, 0.68);
    ctx.closePath(); ctx.fillStyle = '#ff8a3d'; ctx.fill(); ctx.stroke();
  } else if (kind === 'cleric') { // cleric: staff with cross + orb
    line([[0, -0.72], [0, 0.72]], cream, 0.13);
    line([[0, -0.72], [0, 0.72]], ink, 0.04);
    ctx.fillStyle = gold;
    ctx.fillRect(-0.09, -0.78, 0.18, 0.52); ctx.fillRect(-0.3, -0.66, 0.6, 0.18);
    ctx.strokeStyle = ink; ctx.lineWidth = 0.05;
    ctx.strokeRect(-0.09, -0.78, 0.18, 0.52); ctx.strokeRect(-0.3, -0.66, 0.6, 0.18);
    ctx.beginPath(); ctx.arc(0, 0.02, 0.17, 0, Math.PI * 2);
    ctx.fillStyle = accent; ctx.fill(); ctx.lineWidth = 0.07; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(-0.05, -0.04, 0.05, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'hood') { // thief: hood + dagger
    ctx.beginPath();
    ctx.moveTo(0, -0.7);
    ctx.quadraticCurveTo(0.58, -0.62, 0.52, 0.05);
    ctx.quadraticCurveTo(0.5, 0.55, 0.3, 0.66);
    ctx.lineTo(-0.3, 0.66);
    ctx.quadraticCurveTo(-0.5, 0.55, -0.52, 0.05);
    ctx.quadraticCurveTo(-0.58, -0.62, 0, -0.7);
    ctx.closePath(); ctx.fillStyle = cream; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -0.14, 0.26, 0.32, 0, 0, Math.PI * 2);
    ctx.fillStyle = accent; ctx.fill(); // shadowed face
    ctx.fillStyle = gold; // eyes in the dark
    ctx.beginPath(); ctx.arc(-0.11, -0.18, 0.05, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0.11, -0.18, 0.05, 0, Math.PI * 2); ctx.fill();
    poly([[0.1, 0.7], [0.58, 0.1], [0.74, 0.2], [0.3, 0.78]], '#e8eef4'); // dagger
    line([[0.16, 0.62], [0.34, 0.8]], gold, 0.1); // dagger grip
  } else if (kind === 'lute') { // bard: lute with sound hole + neck
    ctx.save(); ctx.rotate(-0.42);
    ctx.beginPath(); ctx.ellipse(-0.08, 0.22, 0.42, 0.48, 0, 0, Math.PI * 2);
    ctx.fillStyle = cream; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-0.08, 0.22, 0.12, 0, Math.PI * 2);
    ctx.fillStyle = accent; ctx.fill();
    ctx.fillStyle = gold; ctx.fillRect(-0.17, -0.86, 0.17, 0.72); // neck
    ctx.strokeStyle = ink; ctx.lineWidth = 0.05; ctx.strokeRect(-0.17, -0.86, 0.17, 0.72);
    line([[-0.08, -0.72], [-0.08, 0.6]], 'rgba(38,26,18,0.65)', 0.035); // string
    ctx.restore();
    ctx.fillStyle = gold; // note sparkle
    ctx.beginPath(); ctx.ellipse(0.52, -0.42, 0.13, 0.1, -0.4, 0, Math.PI * 2); ctx.fill();
    line([[0.63, -0.46], [0.63, -0.82]], gold, 0.07);
  } else if (kind === 'banner') { // bannerlord: waving standard + ember
    line([[-0.42, -0.74], [-0.42, 0.74]], cream, 0.11);
    ctx.beginPath();
    ctx.moveTo(-0.42, -0.72);
    ctx.quadraticCurveTo(0.05, -0.86, 0.62, -0.62);
    ctx.quadraticCurveTo(0.3, -0.4, 0.62, -0.2);
    ctx.quadraticCurveTo(0.05, -0.32, -0.42, -0.14);
    ctx.closePath(); ctx.fillStyle = cream; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0.08, -0.47, 0.15, 0, Math.PI * 2);
    ctx.fillStyle = '#ff8a3d'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = gold;
    ctx.beginPath(); ctx.arc(-0.42, -0.8, 0.09, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawUnit(ctx, unit, cx, cy, ts, view) {
  const player = unit.side === 'player';
  const acted = unit.acted && player;
  const r = ts * 0.37;
  const hp = (view.hpOverride && view.hpOverride[unit.id] != null) ? view.hpOverride[unit.id] : unit.hp;
  ctx.save();
  if (acted) ctx.globalAlpha = 0.55;
  // shadow + base disc
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.92, r * 0.95, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  const disc = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.2, cx, cy, r * 1.15);
  if (acted) { disc.addColorStop(0, '#8b929e'); disc.addColorStop(1, '#565d68'); }
  else if (player) { disc.addColorStop(0, '#3fd8c2'); disc.addColorStop(0.65, '#15917b'); disc.addColorStop(1, '#0b5a4c'); }
  else { disc.addColorStop(0, '#f07a5c'); disc.addColorStop(0.65, '#c94f38'); disc.addColorStop(1, '#7e2a1b'); }
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = acted ? '#c8ccd2' : '#f4ead2'; ctx.lineWidth = Math.max(1.6, ts * 0.038); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2); ctx.stroke();
  // hue sash
  if (typeof unit.hue === 'number') {
    ctx.strokeStyle = `hsl(${unit.hue},75%,62%)`; ctx.lineWidth = Math.max(2, ts * 0.055);
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  }
  // class silhouette (shape-coded, readable when shrunk)
  const accent = acted ? '#454d59' : player ? '#0b5a4c' : '#7e2a1b';
  drawSilhouette(ctx, unit, cx, cy, r * 0.92, accent);
  // level pip
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,13,18,0.82)';
  ctx.beginPath(); ctx.arc(cx - r * 0.78, cy - r * 0.78, ts * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#f2c14e'; ctx.font = `700 ${Math.round(ts * 0.17)}px sans-serif`;
  ctx.fillText(String(unit.level || 1), cx - r * 0.78, cy - r * 0.77);
  // boss crown / lord star
  if (unit.boss) {
    ctx.font = `${Math.round(ts * 0.34)}px Georgia, serif`; ctx.fillStyle = '#f2c14e';
    ctx.fillText('♛', cx + r * 0.72, cy - r * 0.92);
  } else if (unit.classId === 'bannerlord' || unit.isLord) {
    ctx.font = `${Math.round(ts * 0.3)}px Georgia, serif`; ctx.fillStyle = '#ffb347';
    ctx.fillText('★', cx + r * 0.72, cy - r * 0.9);
  }
  ctx.restore();
  // HP bar + number (never greyed: readability first)
  const bw = ts * 0.86, bh = Math.max(5, ts * 0.11);
  const bx = cx - bw / 2, by = cy + r * 0.98;
  const frac = Math.max(0, Math.min(1, hp / Math.max(1, unit.maxHp)));
  ctx.fillStyle = 'rgba(8,10,14,0.85)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = frac > 0.5 ? '#35d99a' : frac > 0.25 ? '#f2c14e' : '#ff6b57';
  ctx.fillRect(bx, by, bw * frac, bh);
  ctx.fillStyle = '#fff7ea';
  ctx.font = `800 ${Math.round(ts * 0.19)}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 3;
  ctx.fillText(`${Math.max(0, Math.ceil(hp))}`, cx, by + bh / 2 + 0.5);
  ctx.shadowBlur = 0;
}

// Ember Standard aura: soft ring of radius 3 tiles around each living
// lord, so the signature rally mechanic is visible at a glance. Drawn in
// two passes (wash under overlays, ring over them) but always under units.
function lordUnits(view) {
  return (view.units || []).filter((u) => u.hp > 0 &&
    (u.classId === 'bannerlord' || u.classId === 'emberlord' || u.isLord));
}
function drawLordAura(ctx, view, ox, oy, ts, t, ringOnly) {
  for (const u of lordUnits(view)) {
    let ux = u.x, uy = u.y;
    if (view.anim && view.anim.unitId === u.id) { ux = view.anim.x; uy = view.anim.y; }
    const cx = ox + (ux + 0.5) * ts, cy = oy + (uy + 0.5) * ts;
    const R = ts * 3;
    const enemy = u.side !== 'player';
    const rgb = enemy ? '255,96,64' : '255,150,60';
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, ts * view.map.w, ts * view.map.h);
    ctx.clip();
    if (!ringOnly) {
      const wash = ctx.createRadialGradient(cx, cy, ts * 0.4, cx, cy, R);
      wash.addColorStop(0, `rgba(${rgb},0.16)`);
      wash.addColorStop(0.75, `rgba(${rgb},0.09)`);
      wash.addColorStop(1, `rgba(${rgb},0.015)`);
      ctx.fillStyle = wash;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    } else {
      const pulse = 0.5 + 0.18 * Math.sin(t * 2.4);
      ctx.strokeStyle = `rgba(${rgb},${pulse})`;
      ctx.lineWidth = Math.max(2, ts * 0.045);
      ctx.setLineDash([ts * 0.34, ts * 0.2]);
      ctx.lineDashOffset = -t * ts * 0.35;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255,214,150,${pulse * 0.55})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx, cy, R - ts * 0.09, 0, Math.PI * 2); ctx.stroke();
      // ember motes riding the ring
      ctx.fillStyle = `rgba(255,190,110,${0.55 + 0.3 * Math.sin(t * 3.1)})`;
      for (let i = 0; i < 10; i++) {
        const a = t * 0.22 + (i * Math.PI * 2) / 10;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, Math.max(1.8, ts * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

// view: {map, units, selectedId, moveTiles, attackTiles, threatTiles, cursor,
//        path, anim, phase, t, shake, forecastTargetId, hpOverride, floaters,
//        seizeTile, escapeTile}
export function drawBoard(ctx, view, w, h) {
  const map = view.map; if (!map) return;
  const ts = tileSizeFor(w, h, map);
  const ox = Math.floor((w - ts * map.w) / 2), oy = Math.floor((h - ts * map.h) / 2);
  const t = view.t || 0;
  ctx.save();
  ctx.fillStyle = '#141a23'; ctx.fillRect(0, 0, w, h);
  if (view.shake) {
    const s = view.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  // terrain
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const terr = terrainById(map.tiles[y * map.w + x]);
    paintTerrain(ctx, terr, ox + x * ts, oy + y * ts, ts, x, y, t, map);
  }
  // objective markers
  const marker = (tile, label, color) => {
    if (!tile) return;
    const px = ox + tile[0] * ts, py = oy + tile[1] * ts;
    const pulse = 0.55 + 0.35 * Math.sin(t * 4);
    ctx.strokeStyle = color; ctx.globalAlpha = pulse; ctx.lineWidth = 3;
    ctx.strokeRect(px + 3, py + 3, ts - 6, ts - 6);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color; ctx.font = `800 ${Math.round(ts * 0.2)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 3;
    ctx.fillText(label, px + ts / 2, py + 2);
    ctx.shadowBlur = 0;
  };
  marker(view.seizeTile, 'SEIZE', '#f2c14e');
  marker(view.escapeTile, 'ESCAPE', '#7ed491');
  drawLordAura(ctx, view, ox, oy, ts, t, false);
  // threat (purple hatch) under move/attack
  if (view.threatTiles) {
    view.threatTiles.forEach((k) => {
      const [x, y] = String(k).split(',').map(Number);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const px = ox + x * ts, py = oy + y * ts;
      ctx.fillStyle = 'rgba(150,90,255,0.20)'; ctx.fillRect(px + 1, py + 1, ts - 2, ts - 2);
      ctx.strokeStyle = 'rgba(190,150,255,0.42)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px + 3, py + ts - 3); ctx.lineTo(px + ts - 3, py + 3);
      ctx.stroke();
    });
  }
  // attack overlay (red), then move overlay (blue) on top
  if (view.attackTiles) view.attackTiles.forEach((k) => {
    const [x, y] = String(k).split(',').map(Number);
    if (!Number.isFinite(x)) return;
    overlayTile(ctx, ox + x * ts, oy + y * ts, ts, 'rgba(255,64,48,0.48)', 'rgba(255,140,115,0.9)');
  });
  if (view.moveTiles) view.moveTiles.forEach((k) => {
    const [x, y] = String(k).split(',').map(Number);
    if (!Number.isFinite(x)) return;
    overlayTile(ctx, ox + x * ts, oy + y * ts, ts, 'rgba(50,145,255,0.52)', 'rgba(190,225,255,0.95)');
  });
  // grid lines
  ctx.strokeStyle = 'rgba(18,22,30,0.4)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= map.w; x++) { ctx.moveTo(ox + x * ts + 0.5, oy); ctx.lineTo(ox + x * ts + 0.5, oy + map.h * ts); }
  for (let y = 0; y <= map.h; y++) { ctx.moveTo(ox, oy + y * ts + 0.5); ctx.lineTo(ox + map.w * ts, oy + y * ts + 0.5); }
  ctx.stroke();
  drawLordAura(ctx, view, ox, oy, ts, t, true);
  // path arrows
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = Math.max(3, ts * 0.08);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 4;
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const cx = ox + (p.x + 0.5) * ts, cy = oy + (p.y + 0.5) * ts;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke(); ctx.shadowBlur = 0;
    const a = view.path[view.path.length - 2], b = view.path[view.path.length - 1];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const hx = ox + (b.x + 0.5) * ts, hy = oy + (b.y + 0.5) * ts;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(ang) * ts * 0.3, hy + Math.sin(ang) * ts * 0.3);
    ctx.lineTo(hx + Math.cos(ang + 2.5) * ts * 0.22, hy + Math.sin(ang + 2.5) * ts * 0.22);
    ctx.lineTo(hx + Math.cos(ang - 2.5) * ts * 0.22, hy + Math.sin(ang - 2.5) * ts * 0.22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    view.path.forEach((p) => {
      ctx.beginPath(); ctx.arc(ox + (p.x + 0.5) * ts, oy + (p.y + 0.5) * ts, ts * 0.07, 0, Math.PI * 2); ctx.fill();
    });
  }
  // units (enemies first so players read on top)
  const units = (view.units || []).filter((u) => u.hp > 0)
    .slice().sort((a, b) => (a.side === b.side ? a.y - b.y : a.side === 'enemy' ? -1 : 1));
  for (const u of units) {
    let ux = u.x, uy = u.y;
    if (view.anim && view.anim.unitId === u.id) { ux = view.anim.x; uy = view.anim.y; }
    const cx = ox + (ux + 0.5) * ts, cy = oy + (uy + 0.5) * ts - ts * 0.04;
    if (u.id === view.selectedId) {
      const pulse = 0.75 + 0.25 * Math.sin(t * 6);
      ctx.strokeStyle = `rgba(255,179,71,${pulse})`; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(cx, cy, ts * 0.47, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,247,234,0.9)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx, cy, ts * 0.53, t * 2.4, t * 2.4 + Math.PI * 1.25); ctx.stroke();
    }
    if (u.id === view.forecastTargetId) {
      ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 3;
      const rr = ts * 0.5, rot = t * 1.8;
      for (let i = 0; i < 4; i++) {
        const a0 = rot + (i * Math.PI) / 2;
        ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a0 + Math.PI * 0.32); ctx.stroke();
      }
    }
    drawUnit(ctx, u, cx, cy, ts, view);
  }
  // cursor brackets
  if (view.cursor) {
    const px = ox + view.cursor.x * ts, py = oy + view.cursor.y * ts;
    const L = ts * 0.3, m = 2.5;
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 3;
    const corner = (cx0, cy0, dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(cx0 + dx * L, cy0); ctx.lineTo(cx0, cy0); ctx.lineTo(cx0, cy0 + dy * L);
      ctx.stroke();
    };
    corner(px + m, py + m, 1, 1); corner(px + ts - m, py + m, -1, 1);
    corner(px + m, py + ts - m, 1, -1); corner(px + ts - m, py + ts - m, -1, -1);
    ctx.shadowBlur = 0;
  }
  // floating combat text
  if (view.floaters) for (const f of view.floaters) {
    const px = ox + (f.x + 0.5) * ts, py = oy + f.y * ts - (f.age || 0) * ts * 0.9;
    ctx.globalAlpha = Math.max(0, 1 - (f.age || 0));
    ctx.font = `900 ${Math.round(ts * (f.big ? 0.52 : 0.4))}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(10,10,14,0.9)'; ctx.lineWidth = 4;
    ctx.strokeText(f.text, px, py);
    ctx.fillStyle = f.color || '#fff7ea';
    ctx.fillText(f.text, px, py);
    ctx.globalAlpha = 1;
  }
  // phase tint at edges
  if (view.phase === 'enemy') {
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, 'rgba(160,40,25,0)'); vg.addColorStop(1, 'rgba(160,40,25,0.30)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  return { ts, ox, oy };
}
