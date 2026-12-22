// Marigold Bay Kart Cup — all artwork is drawn with canvas paths at run time.
// No image files, no fonts, no network: karts, lanterns, grandstands, item
// crates and the sunset harbour scenery are vector shapes painted per frame.

export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

// A kart seen from behind: fat rear tyres, spoiler, seat, driver with a
// striped helmet, exhausts and a number plate. (x, y) is the ground point
// under the kart's centre; w is the kart's width in pixels.
export function drawKart(ctx, x, y, w, racer, opts = {}) {
  const h = w * 0.78;
  const lean = opts.lean || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  // ground shadow
  ctx.fillStyle = 'rgba(20,8,30,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = racer.color, dark = shade(body, 0.62), light = shade(body, 1.28);
  // rear tyres
  for (const s of [-1, 1]) {
    const tx = s * w * 0.40 - w * 0.11;
    ctx.fillStyle = '#1d1a24';
    rr(ctx, tx, -h * 0.34, w * 0.22, h * 0.34, w * 0.07); ctx.fill();
    ctx.fillStyle = '#3a3547';
    rr(ctx, tx + w * 0.035, -h * 0.30, w * 0.15, h * 0.26, w * 0.05); ctx.fill();
    ctx.fillStyle = '#cfd4e6';
    ctx.beginPath();
    ctx.arc(s * w * 0.40, -h * 0.17, w * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(s * w * 0.40, -h * 0.17, w * 0.028, 0, Math.PI * 2); ctx.fill();
  }
  // boost flames behind the exhausts
  if (opts.flames) {
    for (const s of [-1, 1]) {
      const fx = s * w * 0.36, fl = h * (0.40 + 0.14 * Math.sin(opts.t * 40 + s));
      const grad = ctx.createLinearGradient(0, -h * 0.22, 0, -h * 0.22 + fl);
      grad.addColorStop(0, 'rgba(255,240,170,0.95)');
      grad.addColorStop(0.45, 'rgba(255,150,40,0.9)');
      grad.addColorStop(1, 'rgba(255,60,30,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.10, -h * 0.22);
      ctx.lineTo(fx + w * 0.10, -h * 0.22);
      ctx.lineTo(fx, -h * 0.22 + fl);
      ctx.closePath(); ctx.fill();
    }
  }
  // chassis / rear bodywork
  ctx.fillStyle = dark;
  rr(ctx, -w * 0.38, -h * 0.40, w * 0.76, h * 0.34, w * 0.09); ctx.fill();
  ctx.fillStyle = body;
  rr(ctx, -w * 0.36, -h * 0.46, w * 0.72, h * 0.34, w * 0.10); ctx.fill();
  ctx.fillStyle = light;
  rr(ctx, -w * 0.36, -h * 0.46, w * 0.72, h * 0.10, w * 0.05); ctx.fill();
  // side pods
  for (const s of [-1, 1]) {
    ctx.fillStyle = dark;
    rr(ctx, s * w * 0.30 - (s > 0 ? 0 : w * 0.14), -h * 0.36, w * 0.14, h * 0.20, w * 0.05);
    ctx.fill();
  }
  // exhaust pipes
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#8f96ad';
    rr(ctx, s * w * 0.16 - w * 0.045, -h * 0.20, w * 0.09, h * 0.10, w * 0.03); ctx.fill();
    ctx.fillStyle = '#23202e';
    ctx.beginPath();
    ctx.ellipse(s * w * 0.16, -h * 0.115, w * 0.032, h * 0.028, 0, 0, Math.PI * 2); ctx.fill();
  }
  // number plate
  ctx.fillStyle = '#fff7e6';
  rr(ctx, -w * 0.11, -h * 0.42, w * 0.22, h * 0.20, w * 0.03); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1, w * 0.012); ctx.stroke();
  ctx.fillStyle = '#2b2135';
  ctx.font = `900 ${Math.round(h * 0.16)}px "Trebuchet MS",sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(racer.number), 0, -h * 0.315);
  // spoiler on two struts
  ctx.fillStyle = dark;
  for (const s of [-1, 1]) ctx.fillRect(s * w * 0.20 - w * 0.02, -h * 0.66, w * 0.04, h * 0.22);
  ctx.fillStyle = body;
  rr(ctx, -w * 0.44, -h * 0.74, w * 0.88, h * 0.11, w * 0.04); ctx.fill();
  ctx.fillStyle = light;
  rr(ctx, -w * 0.44, -h * 0.74, w * 0.88, h * 0.045, w * 0.02); ctx.fill();
  for (const s of [-1, 1]) {
    ctx.fillStyle = dark;
    rr(ctx, s * w * 0.44 - (s > 0 ? w * 0.035 : 0), -h * 0.80, w * 0.035, h * 0.20, w * 0.015);
    ctx.fill();
  }
  // seat + driver torso
  ctx.fillStyle = '#2e2a3a';
  rr(ctx, -w * 0.20, -h * 0.68, w * 0.40, h * 0.30, w * 0.08); ctx.fill();
  ctx.fillStyle = racer.suit;
  rr(ctx, -w * 0.155, -h * 0.72, w * 0.31, h * 0.30, w * 0.09); ctx.fill();
  ctx.fillStyle = shade(racer.suit, 1.3);
  rr(ctx, -w * 0.155, -h * 0.72, w * 0.31, h * 0.09, w * 0.04); ctx.fill();
  // arms reaching forward to the wheel
  ctx.strokeStyle = racer.suit;
  ctx.lineWidth = w * 0.085; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * w * 0.14, -h * 0.62);
    ctx.quadraticCurveTo(s * w * 0.27, -h * 0.58, s * w * 0.24, -h * 0.47);
    ctx.stroke();
    ctx.fillStyle = '#f2c49b';
    ctx.beginPath(); ctx.arc(s * w * 0.24, -h * 0.47, w * 0.045, 0, Math.PI * 2); ctx.fill();
  }
  // helmet with a racing stripe and a little scarf flutter
  const hr = w * 0.165, hy = -h * 0.86;
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#fff7e6';
  ctx.fillRect(-hr * 0.30, hy - hr, hr * 0.60, hr * 2);
  ctx.fillStyle = body;
  ctx.fillRect(-hr * 0.13, hy - hr, hr * 0.26, hr * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(-hr * 0.45, hy - hr * 0.45, hr * 0.34, hr * 0.20, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = shade(racer.helmet, 0.6);
  ctx.lineWidth = Math.max(1, w * 0.014);
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, Math.PI * 2); ctx.stroke();
  const flutter = Math.sin((opts.t || 0) * 9 + racer.number) * w * 0.02;
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.moveTo(hr * 0.55, hy + hr * 0.75);
  ctx.quadraticCurveTo(hr * 1.5, hy + hr * 0.9 + flutter, hr * 1.35, hy + hr * 1.45 + flutter);
  ctx.quadraticCurveTo(hr * 0.8, hy + hr * 1.25, hr * 0.35, hy + hr * 1.05);
  ctx.closePath(); ctx.fill();
  // bubble shield
  if (opts.shield) {
    const pulse = 1 + 0.03 * Math.sin((opts.t || 0) * 6);
    ctx.strokeStyle = 'rgba(140,230,255,0.9)';
    ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.fillStyle = 'rgba(140,230,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.45, w * 0.58 * pulse, h * 0.58 * pulse, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(-w * 0.22, -h * 0.78, w * 0.16, h * 0.07, -0.7, 0, Math.PI * 2);
    ctx.stroke();
  }
  // comet-star sparkles
  if (opts.star) {
    ctx.fillStyle = 'rgba(255,225,120,0.95)';
    for (let i = 0; i < 7; i++) {
      const a = (opts.t || 0) * 5 + i * 0.9;
      const sx = Math.cos(a) * w * 0.55, sy = -h * 0.45 + Math.sin(a) * h * 0.5;
      const s2 = w * 0.035;
      ctx.beginPath();
      ctx.moveTo(sx, sy - s2 * 1.8); ctx.lineTo(sx + s2 * 0.5, sy - s2 * 0.5);
      ctx.lineTo(sx + s2 * 1.8, sy); ctx.lineTo(sx + s2 * 0.5, sy + s2 * 0.5);
      ctx.lineTo(sx, sy + s2 * 1.8); ctx.lineTo(sx - s2 * 0.5, sy + s2 * 0.5);
      ctx.lineTo(sx - s2 * 1.8, sy); ctx.lineTo(sx - s2 * 0.5, sy - s2 * 0.5);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  // name tag for rivals
  if (opts.label && w > 46) {
    ctx.save();
    ctx.font = `700 ${Math.max(11, Math.round(w * 0.11))}px "Trebuchet MS",sans-serif`;
    const tw = ctx.measureText(racer.name).width + 16;
    ctx.fillStyle = 'rgba(30,16,48,0.72)';
    rr(ctx, x - tw / 2, y - h - Math.max(16, w * 0.16), tw, Math.max(17, w * 0.15), 8); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(racer.name, x, y - h - Math.max(16, w * 0.16) + Math.max(17, w * 0.15) / 2 + 1);
    ctx.restore();
  }
}

// Floating item crate: a glowing marigold-glass box with a spinning star.
export function drawItemBox(ctx, x, y, w, t) {
  const bob = Math.sin(t * 3.2 + x * 0.01) * w * 0.06;
  const cy = y - w * 0.55 + bob;
  ctx.save();
  ctx.translate(x, cy);
  ctx.fillStyle = 'rgba(20,8,30,0.30)';
  ctx.beginPath(); ctx.ellipse(0, w * 0.58 - bob, w * 0.42, w * 0.10, 0, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, w * 0.1, 0, 0, w * 0.95);
  glow.addColorStop(0, 'rgba(255,190,60,0.55)');
  glow.addColorStop(1, 'rgba(255,190,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, w * 0.95, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(t * 2.1 + x * 0.01) * 0.16);
  const grad = ctx.createLinearGradient(-w / 2, -w / 2, w / 2, w / 2);
  grad.addColorStop(0, 'rgba(255,224,130,0.92)');
  grad.addColorStop(0.5, 'rgba(255,166,0,0.85)');
  grad.addColorStop(1, 'rgba(255,112,67,0.9)');
  ctx.fillStyle = grad;
  rr(ctx, -w / 2, -w / 2, w, w, w * 0.16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,220,0.95)';
  ctx.lineWidth = Math.max(1.5, w * 0.045); ctx.stroke();
  ctx.strokeStyle = 'rgba(146,64,14,0.55)';
  ctx.lineWidth = Math.max(1, w * 0.03);
  rr(ctx, -w * 0.36, -w * 0.36, w * 0.72, w * 0.72, w * 0.10); ctx.stroke();
  // spinning star core
  ctx.rotate(t * 2.6);
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? w * 0.30 : w * 0.13;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// A dropped marigold peel: three curled petals waiting to spin someone out.
export function drawPeel(ctx, x, y, w) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(20,8,30,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.5, w * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  for (const a of [-0.9, 0, 0.9]) {
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w * 0.16, -w * 0.55, w * 0.34, -w * 0.72);
    ctx.quadraticCurveTo(w * 0.10, -w * 0.34, -w * 0.10, -w * 0.06);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fb8500';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w * 0.07, -w * 0.4, w * 0.2, -w * 0.6);
    ctx.quadraticCurveTo(w * 0.03, -w * 0.26, -w * 0.05, -w * 0.04);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#e36414';
  ctx.beginPath(); ctx.arc(0, -w * 0.08, w * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

const BILLBOARDS = [
  ['MARIGOLD BAY', '#7b2d8b', '#ffe8a3'],
  ['KART CUP', '#0e7490', '#e0fbff'],
  ['SUNBURST SODA', '#c2410c', '#fff1d6'],
  ['LANTERN FERRY', '#1d4ed8', '#dbeafe'],
  ['GO GO GO!', '#be123c', '#ffe4e6'],
];

// Roadside scenery. kind: tree | lantern | flowers | stand | board | house |
// lighthouse | arch. (x, y) ground point, w = width px, seed picks variants.
export function drawScenery(ctx, kind, x, y, w, seed, t) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'tree') {
    ctx.fillStyle = 'rgba(20,8,30,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 0, w * 0.42, w * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6d4c2f';
    ctx.fillRect(-w * 0.045, -w * 0.52, w * 0.09, w * 0.52);
    const greens = ['#2f7d4f', '#35945c', '#27804e', '#3aa655'];
    const blobs = [[0, -0.86, 0.46], [-0.3, -0.66, 0.34], [0.3, -0.68, 0.36], [0.05, -1.08, 0.34]];
    blobs.forEach(([bx, by, br], i) => {
      ctx.fillStyle = greens[(seed + i) % greens.length];
      ctx.beginPath(); ctx.arc(bx * w, by * w, br * w, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,183,3,0.9)';
    for (let i = 0; i < 6; i++) {
      const a = seed * 1.7 + i * 1.13;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * w * 0.34, -w * 0.82 + Math.sin(a) * w * 0.3, Math.max(1.2, w * 0.035), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'lantern') {
    ctx.strokeStyle = '#3b2d4d';
    ctx.lineWidth = Math.max(2, w * 0.07);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -w * 1.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -w * 1.7); ctx.quadraticCurveTo(w * 0.3, -w * 1.78, w * 0.42, -w * 1.55); ctx.stroke();
    const glow = ctx.createRadialGradient(w * 0.42, -w * 1.38, 1, w * 0.42, -w * 1.38, w * 0.55);
    glow.addColorStop(0, 'rgba(255,205,90,0.75)');
    glow.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(w * 0.42, -w * 1.38, w * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(w * 0.42, -w * 1.38, w * 0.17, w * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c2410c'; ctx.lineWidth = Math.max(1, w * 0.03);
    for (const f of [-0.6, 0, 0.6]) {
      ctx.beginPath();
      ctx.ellipse(w * 0.42, -w * 1.38, Math.abs(f) * w * 0.17 + 0.5, w * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(w * 0.42 - w * 0.1, -w * 1.63, w * 0.2, w * 0.06);
    ctx.fillRect(w * 0.42 - w * 0.1, -w * 1.19, w * 0.2, w * 0.06);
  } else if (kind === 'flowers') {
    const cols = ['#ffb703', '#fb8500', '#ff5d8f', '#fff3d6', '#c77dff'];
    for (let i = 0; i < 14; i++) {
      const fx = (((seed * 37 + i * 53) % 100) / 100 - 0.5) * w;
      const fy = -(((seed * 17 + i * 29) % 100) / 100) * w * 0.22;
      ctx.strokeStyle = '#2f7d4f'; ctx.lineWidth = Math.max(1, w * 0.012);
      ctx.beginPath(); ctx.moveTo(fx, 0); ctx.lineTo(fx, fy - w * 0.08); ctx.stroke();
      ctx.fillStyle = cols[(seed + i) % cols.length];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * w * 0.035, fy - w * 0.1 + Math.sin(a) * w * 0.035, w * 0.032, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath(); ctx.arc(fx, fy - w * 0.1, w * 0.022, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'stand') {
    // grandstand with a striped canopy and a crowd of bobbing heads
    const H = w * 0.62;
    ctx.fillStyle = '#57406e';
    ctx.fillRect(-w / 2, -H, w, H);
    for (let row = 0; row < 4; row++) {
      ctx.fillStyle = row % 2 ? '#654a80' : '#5d4476';
      ctx.fillRect(-w / 2, -H + row * H * 0.2, w, H * 0.2);
      for (let i = 0; i < 16; i++) {
        const hx = -w / 2 + (i + 0.5) * (w / 16);
        const bob = Math.sin(t * 5 + i * 1.3 + row * 2 + seed) * H * 0.02;
        const cols = ['#ffd166', '#ff5d8f', '#8ecae6', '#fff3d6', '#90e0a8', '#ffb4a2'];
        ctx.fillStyle = cols[(seed + i + row * 3) % cols.length];
        ctx.beginPath();
        ctx.arc(hx, -H + row * H * 0.2 + H * 0.11 + bob, w * 0.021, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#fff3d6' : '#e63946';
      const cx = -w / 2 - w * 0.04 + i * (w * 1.08 / 8);
      ctx.beginPath();
      ctx.moveTo(cx, -H - w * 0.16);
      ctx.lineTo(cx + w * 1.08 / 8, -H - w * 0.16);
      ctx.lineTo(cx + w * 1.08 / 8 - w * 0.03, -H);
      ctx.lineTo(cx + w * 0.03, -H);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3b2d4d';
    ctx.fillRect(-w / 2 - w * 0.05, -H - w * 0.19, w * 1.1, w * 0.035);
  } else if (kind === 'board') {
    const [text, bg, fg] = BILLBOARDS[seed % BILLBOARDS.length];
    ctx.fillStyle = '#4a3a5e';
    ctx.fillRect(-w * 0.34, -w * 0.34, w * 0.07, w * 0.34);
    ctx.fillRect(w * 0.27, -w * 0.34, w * 0.07, w * 0.34);
    ctx.fillStyle = bg;
    rr(ctx, -w / 2, -w * 0.78, w, w * 0.46, w * 0.05); ctx.fill();
    ctx.strokeStyle = fg; ctx.lineWidth = Math.max(1.5, w * 0.025); ctx.stroke();
    ctx.fillStyle = fg;
    ctx.font = `900 ${Math.round(w * 0.155)}px "Trebuchet MS",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, -w * 0.545);
    ctx.fillStyle = '#ffb703';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.arc(s * w * 0.42, -w * 0.70, w * 0.035, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'house') {
    const cols = ['#f4a261', '#e9c46a', '#f28482', '#84a98c', '#f6bd60'];
    const wall = cols[seed % cols.length];
    ctx.fillStyle = wall;
    ctx.fillRect(-w * 0.38, -w * 0.52, w * 0.76, w * 0.52);
    ctx.fillStyle = '#9d4edd';
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, -w * 0.52); ctx.lineTo(0, -w * 0.92); ctx.lineTo(w * 0.48, -w * 0.52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.fillRect(-w * 0.26, -w * 0.42, w * 0.17, w * 0.2);
    ctx.fillRect(w * 0.1, -w * 0.42, w * 0.17, w * 0.2);
    ctx.fillStyle = '#5e503f';
    ctx.fillRect(-w * 0.07, -w * 0.34, w * 0.14, w * 0.34);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(w * 0.04, -w * 0.17, w * 0.018, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e63946' : '#fff8ec';
      const bw = w * (0.34 - i * 0.028);
      ctx.fillRect(-bw / 2, -w * (0.34 + i * 0.3), bw, w * 0.3);
    }
    ctx.fillStyle = '#3b2d4d';
    ctx.fillRect(-w * 0.14, -w * 1.98, w * 0.28, w * 0.16);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, -w * 1.9, w * 0.085, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3b2d4d';
    ctx.beginPath();
    ctx.moveTo(-w * 0.18, -w * 1.98); ctx.lineTo(0, -w * 2.24); ctx.lineTo(w * 0.18, -w * 1.98);
    ctx.closePath(); ctx.fill();
    const beam = ctx.createLinearGradient(0, -w * 1.9, w * 1.6, -w * 1.55);
    beam.addColorStop(0, 'rgba(255,220,130,0.35)');
    beam.addColorStop(1, 'rgba(255,220,130,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, -w * 1.98); ctx.lineTo(w * 1.7, -w * 1.78); ctx.lineTo(w * 1.7, -w * 1.32);
    ctx.lineTo(0, -w * 1.82); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
