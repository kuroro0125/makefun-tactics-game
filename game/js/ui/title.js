// Animated title scene: two banner lines skirmishing on an ash-grey coast.
// Live simulation (not a static image): units advance, clash, fall back, loop.

// Deterministic per-index pseudo-random in [0,1).
function rnd(i, salt) {
  let h = Math.imul(i + 1, 2654435761) ^ Math.imul(salt + 7, 40503);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

// One banner-token figure at (x,y); dir=+1 faces right, -1 faces left.
function figure(ctx, x, y, s, color, dark, dir, bob, clash, glyph) {
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.52, s * 0.42, s * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  // cloak body
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-s * 0.34, s * 0.5);
  ctx.quadraticCurveTo(-s * 0.3, -s * 0.28, 0, -s * 0.34);
  ctx.quadraticCurveTo(s * 0.3, -s * 0.28, s * 0.34, s * 0.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, s * 0.5);
  ctx.quadraticCurveTo(-s * 0.16, -s * 0.2, 0, -s * 0.26);
  ctx.quadraticCurveTo(s * 0.16, -s * 0.2, s * 0.2, s * 0.5);
  ctx.closePath(); ctx.fill();
  // head + helm
  ctx.fillStyle = '#e3b98d';
  ctx.beginPath(); ctx.arc(0, -s * 0.44, s * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.arc(0, -s * 0.5, s * 0.19, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
  // spear, lunging when clashing
  const lunge = clash * s * 0.34;
  ctx.strokeStyle = '#c9b896'; ctx.lineWidth = Math.max(1.4, s * 0.045); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(dir * s * 0.1, s * 0.34);
  ctx.lineTo(dir * (s * 0.62 + lunge), -s * 0.52 - clash * s * 0.1);
  ctx.stroke();
  ctx.fillStyle = '#e8eef4';
  ctx.beginPath();
  const tx = dir * (s * 0.62 + lunge), ty = -s * 0.52 - clash * s * 0.1;
  ctx.moveTo(tx + dir * s * 0.16, ty - s * 0.1); ctx.lineTo(tx, ty + s * 0.05); ctx.lineTo(tx - dir * s * 0.05, ty - s * 0.16);
  ctx.closePath(); ctx.fill();
  // pennant
  const wave = Math.sin(bob * 9 + x * 0.02) * s * 0.07;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(dir * s * 0.34, -s * 0.38);
  ctx.quadraticCurveTo(dir * s * 0.05, -s * 0.44 + wave, -dir * s * 0.3, -s * 0.3 + wave);
  ctx.quadraticCurveTo(dir * s * 0.02, -s * 0.2 + wave, dir * s * 0.3, -s * 0.16);
  ctx.closePath(); ctx.fill();
  if (glyph) {
    ctx.fillStyle = 'rgba(255,247,234,0.92)';
    ctx.font = `${Math.round(s * 0.34)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(glyph, 0, s * 0.12);
  }
  ctx.restore();
}

// Text glyphs only (colour-emoji render inconsistently across platforms).
const GLYPHS = ['⚔', '♞', '➶', '✦', '✚', '♟', '♪', '⚑', '♜', '✧'];

// Draw the looping title battle. t is seconds.
export function drawTitleScene(ctx, w, h, t) {
  // sky: ash dusk
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#232c3d'); sky.addColorStop(0.42, '#4a4238');
  sky.addColorStop(0.62, '#8a5c3a'); sky.addColorStop(0.72, '#5c4a3a'); sky.addColorStop(1, '#20262f');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  // ember sun low over the sea
  const sx = w * 0.72, sy = h * 0.6;
  const sun = ctx.createRadialGradient(sx, sy, 4, sx, sy, h * 0.42);
  sun.addColorStop(0, 'rgba(255,190,110,0.95)'); sun.addColorStop(0.18, 'rgba(255,122,47,0.55)');
  sun.addColorStop(1, 'rgba(255,122,47,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath(); ctx.arc(sx, sy, h * 0.055, 0, Math.PI * 2); ctx.fill();
  // drowned coast: sea band with moving wave glints
  ctx.fillStyle = '#2c3e4e'; ctx.fillRect(0, h * 0.63, w, h * 0.1);
  ctx.strokeStyle = 'rgba(255,180,110,0.5)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 46; i++) {
    const wx = ((rnd(i, 3) * w + t * (14 + rnd(i, 4) * 26)) % (w + 60)) - 30;
    const wy = h * (0.645 + rnd(i, 5) * 0.075);
    const wl = 12 + rnd(i, 6) * 34;
    ctx.globalAlpha = 0.25 + rnd(i, 7) * 0.55;
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + wl, wy); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // ruined towers on the headland
  ctx.fillStyle = '#1a212c';
  const tower = (tx, th, tw) => {
    ctx.fillRect(tx, h * 0.63 - th, tw, th);
    for (let i = 0; i < 4; i++) ctx.fillRect(tx + i * (tw / 4), h * 0.63 - th - h * 0.018, tw / 6, h * 0.02);
    ctx.fillStyle = 'rgba(255,170,80,0.85)';
    ctx.fillRect(tx + tw * 0.38, h * 0.63 - th * 0.62, tw * 0.22, th * 0.16);
    ctx.fillStyle = '#1a212c';
  };
  tower(w * 0.86, h * 0.3, w * 0.045);
  tower(w * 0.925, h * 0.2, w * 0.034);
  tower(w * 0.045, h * 0.16, w * 0.03);
  // ash shore
  const shore = ctx.createLinearGradient(0, h * 0.72, 0, h);
  shore.addColorStop(0, '#4d463c'); shore.addColorStop(0.35, '#38332c'); shore.addColorStop(1, '#1c2027');
  ctx.fillStyle = shore; ctx.fillRect(0, h * 0.72, w, h * 0.28);
  // scattered stones / broken stakes
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 60; i++) {
    const gx = rnd(i, 11) * w, gy = h * (0.74 + rnd(i, 12) * 0.24);
    ctx.beginPath(); ctx.ellipse(gx, gy, 3 + rnd(i, 13) * 9, 1.6 + rnd(i, 14) * 3, 0, 0, Math.PI * 2); ctx.fill();
  }
  // the great ember-standard, centre-right, waving
  const bx = w * 0.665, by = h * 0.97, bh = h * 0.52;
  ctx.strokeStyle = '#2b2118'; ctx.lineWidth = Math.max(3, h * 0.008); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - bh); ctx.stroke();
  const fw = w * 0.085, fh = h * 0.17;
  ctx.fillStyle = '#0f7a6d';
  ctx.beginPath();
  ctx.moveTo(bx, by - bh);
  for (let sIdx = 0; sIdx <= 8; sIdx++) {
    const fx = bx + (fw * sIdx) / 8;
    const fy = by - bh + Math.sin(t * 3.1 + sIdx * 0.85) * h * 0.012 * (sIdx / 8);
    ctx.lineTo(fx, fy);
  }
  for (let sIdx = 8; sIdx >= 0; sIdx--) {
    const fx = bx + (fw * sIdx) / 8;
    const fy = by - bh + fh + Math.sin(t * 3.1 + sIdx * 0.85 + 0.7) * h * 0.014 * (sIdx / 8);
    ctx.lineTo(fx, fy);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.stroke();
  // ember sigil on the standard
  const exx = bx + fw * 0.42, eyy = by - bh + fh * 0.5 + Math.sin(t * 3.1 + 3.4) * h * 0.006;
  const eg = ctx.createRadialGradient(exx, eyy, 1, exx, eyy, fh * 0.42);
  eg.addColorStop(0, 'rgba(255,220,150,0.95)'); eg.addColorStop(0.5, 'rgba(255,122,47,0.75)'); eg.addColorStop(1, 'rgba(255,122,47,0)');
  ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(exx, eyy, fh * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3d6'; ctx.font = `${Math.round(fh * 0.52)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('✦', exx, eyy + 1);

  // ember aura pooled on the ground beneath the standard (the rally ring)
  const auraPulse = 0.16 + 0.05 * Math.sin(t * 2.4);
  const aura = ctx.createRadialGradient(bx, by, 4, bx, by, w * 0.17);
  aura.addColorStop(0, `rgba(255,150,60,${auraPulse})`);
  aura.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.save();
  ctx.translate(bx, by); ctx.scale(1, 0.3); ctx.translate(-bx, -by);
  ctx.fillStyle = aura;
  ctx.beginPath(); ctx.arc(bx, by, w * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255,170,90,${auraPulse + 0.22})`;
  ctx.lineWidth = 2.4; ctx.setLineDash([10, 7]); ctx.lineDashOffset = -t * 22;
  ctx.beginPath(); ctx.arc(bx, by, w * 0.17, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  // two lines skirmishing: advance -> clash -> fall back, offset per rank
  const rows = 3, perRow = 5;
  for (let side = 0; side < 2; side++) {
    const isPlayer = side === 0;
    const color = isPlayer ? '#25b8a4' : '#d9553a';
    const dark = isPlayer ? '#0b4f46' : '#6e2417';
    const dir = isPlayer ? 1 : -1;
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < perRow; i++) {
        const idx = side * 40 + r * 9 + i;
        const phase = (t * 0.16 + rnd(idx, 21) * 0.35 + r * 0.05) % 1;
        // triangle wave: 0 at home, 1 at clash line
        const adv = phase < 0.5 ? phase * 2 : 2 - phase * 2;
        const ease = adv * adv * (3 - 2 * adv);
        const homeX = isPlayer ? w * (0.47 + r * 0.028) : w * (0.9 - r * 0.028);
        const clashX = isPlayer ? w * 0.655 : w * 0.715;
        const x = homeX + (clashX - homeX) * ease + (rnd(idx, 22) - 0.5) * w * 0.012;
        const y = h * (0.8 + i * 0.045 + r * 0.012) + (rnd(idx, 23) - 0.5) * h * 0.012;
        const s = h * (0.052 + i * 0.006);
        const bob = Math.abs(Math.sin(t * 5.2 + idx * 1.7)) * -h * 0.008 * (0.4 + ease);
        const clash = ease > 0.92 ? Math.max(0, Math.sin(t * 7 + idx * 2.3)) : 0;
        figure(ctx, x, y, s, color, dark, dir, bob, clash, GLYPHS[(idx + r) % GLYPHS.length]);
        if (clash > 0.72) { // spark where spears meet
          ctx.fillStyle = 'rgba(255,230,160,0.9)';
          const spx = x + dir * s * 0.95, spy = y - s * 0.55;
          ctx.beginPath(); ctx.arc(spx, spy, 2 + clash * 2.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
  // drifting embers + ash
  for (let i = 0; i < 90; i++) {
    const speed = 12 + rnd(i, 31) * 30;
    const ex2 = ((rnd(i, 32) * w + t * speed) % (w + 40)) - 20;
    const ey2 = h - ((rnd(i, 33) * h + t * (8 + rnd(i, 34) * 22)) % (h * 1.05));
    const ember = rnd(i, 35) > 0.45;
    ctx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * 2 + i));
    ctx.fillStyle = ember ? '#ff9a3d' : '#cfd6de';
    ctx.beginPath(); ctx.arc(ex2, ey2, ember ? 1.7 : 1.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
