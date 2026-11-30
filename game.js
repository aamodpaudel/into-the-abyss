'use strict';
/* The Nihilist Who Never Left the Temple — an autoethnographic game by Aamod Paudel.
   Plain canvas + WebAudio, no build step. URL flags: ?demo (autoplay), ?record (autoplay + capture), ?ch=N (start chapter). */

const W = 1280, H = 720, TAU = Math.PI * 2;
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const P = new URLSearchParams(location.search);
const RECORD = P.has('record'), DEMO = RECORD || P.has('demo'), DEBUG = P.has('debug');

const C = {
  green: '#3dff8a', green2: '#1f8f4e', dim: '#0f3a22', amber: '#f0a040', saffron: '#ff7a3d',
  violet: '#8f95ff', cream: '#f3ecd8', text: '#e6f5ea', shadow: '#ff6b6b', ink: '#06110a',
};
const F = {
  title: 'Orbitron, sans-serif', serif: '"EB Garamond", Georgia, serif',
  mono: '"Share Tech Mono", Consolas, monospace', deva: '"Tiro Devanagari Sanskrit", "Nirmala UI", serif',
};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let R = rng(7);
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mixC = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], clamp(t, 0, 1))).toString(16).padStart(2, '0')).join(''); };
const rgba = (h, a) => `rgba(${hx(h).join(',')},${a})`;
// each world's colours, used by the falling tunnels that join the worlds together
const PAL = {
  belbas: { top: '#07121d', bot: '#1f3a3c', acc: '#5fc8d8' },
  hindu: { top: '#1e050b', bot: '#6a2a0c', acc: '#f0a040' },
  buddh: { top: '#151c2c', bot: '#b0663a', acc: '#ff7a3d' },
  sci: { top: '#01020a', bot: '#050b1c', acc: '#6fe3ff' },
  nihil: { top: '#05040c', bot: '#000000', acc: '#8f95ff' },
  sisy: { top: '#03050f', bot: '#0b1024', acc: '#c8d0ff' },
  temple: { top: '#010402', bot: '#04120a', acc: '#3dff8a' },
};

/* ================= INPUT ================= */
const keys = {};
const ptr = { down: false, x: 0, y: 0, zone: null };
const auto = { left: 0, right: 0, up: 0, down: 0, act: 0, tx: null, ty: null };
addEventListener('keydown', e => {
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (!keys[e.code]) {
    if (e.code === 'KeyM') Snd.toggleMute();
    if (e.code === 'KeyN' && !trans && idx < SCENES.length - 1) go(idx + 1);
    if (e.code === 'KeyR') go(0);
  }
  keys[e.code] = true; Snd.unlock();
});
addEventListener('keyup', e => { keys[e.code] = false; });
function ptrPos(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }
cv.addEventListener('pointerdown', e => {
  Snd.unlock(); ptr.down = true; [ptr.x, ptr.y] = ptrPos(e);
  ptr.zone = ptr.x < W * .28 ? 'left' : ptr.x > W * .72 ? 'right' : 'act';
  try { cv.setPointerCapture(e.pointerId); } catch (_) { }
});
cv.addEventListener('pointermove', e => { [ptr.x, ptr.y] = ptrPos(e); });
const ptrUp = () => { ptr.down = false; ptr.zone = null; };
cv.addEventListener('pointerup', ptrUp); cv.addEventListener('pointercancel', ptrUp);
const In = {
  left: () => keys.ArrowLeft || keys.KeyA || (ptr.down && ptr.zone === 'left') || auto.left,
  right: () => keys.ArrowRight || keys.KeyD || (ptr.down && ptr.zone === 'right') || auto.right,
  up: () => keys.ArrowUp || keys.KeyW || auto.up,
  down: () => keys.ArrowDown || keys.KeyS || auto.down,
  act: () => keys.Space || keys.Enter || (ptr.down && ptr.zone === 'act') || auto.act,
};
let actPrev = false, actPressed = false;

/* ================= SOUND (procedural) ================= */
const Snd = {
  A: null, muted: false,
  unlock() {
    if (this.A) { if (this.A.state === 'suspended') this.A.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const A = this.A = new AC();
    this.master = A.createGain(); this.master.gain.value = .75; this.master.connect(A.destination);
    if (A.createMediaStreamDestination) { this.rec = A.createMediaStreamDestination(); this.master.connect(this.rec); }
    // simple echo "space"
    this.fx = A.createGain(); this.fx.connect(this.master);
    const dl = A.createDelay(1); dl.delayTime.value = .41; const fb = A.createGain(); fb.gain.value = .38; const wet = A.createGain(); wet.gain.value = .35;
    this.fx.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(this.master);
    // drone pad
    this.pad = A.createGain(); this.pad.gain.value = 0; this.pad.gain.linearRampToValueAtTime(.11, A.currentTime + 5);
    const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650; lp.Q.value = 1.5; lp.connect(this.pad); this.pad.connect(this.fx);
    const lfo = A.createOscillator(); lfo.frequency.value = .06; const lg = A.createGain(); lg.gain.value = 280; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    this.ratios = [1, 1.5, 2, 3];
    this.oscs = [['sawtooth', .22, 0], ['sawtooth', .18, 6], ['triangle', .5, -5], ['sine', .35, 3]].map(([type, g, det], i) => {
      const o = A.createOscillator(); o.type = type; o.frequency.value = 55 * this.ratios[i]; o.detune.value = det;
      const gg = A.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(lp); o.start(); return o;
    });
    // noise bed (river / wind)
    const buf = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = A.createBufferSource(); ns.buffer = buf; ns.loop = true;
    this.nf = A.createBiquadFilter(); this.nf.type = 'bandpass'; this.nf.frequency.value = 800; this.nf.Q.value = .5;
    this.ng = A.createGain(); this.ng.gain.value = 0; ns.connect(this.nf); this.nf.connect(this.ng); this.ng.connect(this.master); ns.start();
  },
  mood(root) { if (!this.A) return; const t = this.A.currentTime; this.oscs.forEach((o, i) => o.frequency.setTargetAtTime(root * this.ratios[i], t, 1.2)); },
  noise(v, f = 800) { if (!this.A) return; const t = this.A.currentTime; this.ng.gain.setTargetAtTime(v, t, .6); this.nf.frequency.setTargetAtTime(f, t, .6); },
  bell(f = 220, vol = .22, dur = 4) {
    if (!this.A) return; const A = this.A, t = A.currentTime;
    [[1, 1], [2.76, .45], [5.4, .22], [8.93, .1]].forEach(([m, a]) => {
      const o = A.createOscillator(); o.type = 'sine'; o.frequency.value = f * m;
      const g = A.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + .01);
      g.gain.exponentialRampToValueAtTime(.0001, t + dur / Math.pow(m, .35)); o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + dur + .2);
    });
  },
  tone(f, vol = .06, dur = .25, type = 'sine', slide = 0) {
    if (!this.A) return; const A = this.A, t = A.currentTime;
    const o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
    const g = A.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + dur + .05);
  },
  toggleMute() { if (!this.A) return; this.muted = !this.muted; this.master.gain.setTargetAtTime(this.muted ? 0 : .75, this.A.currentTime, .1); },
};

/* ================= DRAW HELPERS ================= */
function sky(top, bot) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bot); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
function ridge(base, amp, seed, color, off = 0) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W + 8; x += 8) { const X = x + off; ctx.lineTo(x, base - amp * (.5 * Math.sin(X * .004 + seed) + .3 * Math.sin(X * .011 + seed * 2.1) + .2 * Math.sin(X * .027 + seed * 3.7))); }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}
const STARS = Array.from({ length: 170 }, () => [R() * W, R() * H * .72, R() * 1.6 + .4, R() * TAU]);
function stars(a = 1, t = 0) { ctx.fillStyle = '#dfffe9'; for (const [x, y, s, p] of STARS) { ctx.globalAlpha = a * (.45 + .55 * Math.sin(t * 1.3 + p)); ctx.fillRect(x, y, s, s); } ctx.globalAlpha = 1; }
function binaryRain(t, a = .2, x0 = 0, x1 = W, step = 22, size = 16) {
  ctx.font = `${size}px ${F.mono}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let x = x0 + step / 2; x < x1; x += step) {
    const col = Math.floor(x * 7.31) % 997, sp = 35 + col % 55, head = ((t * sp + col * 13) % (H + 320)) - 160;
    for (let k = 0; k < 16; k++) {
      const y = head - k * (size + 4); if (y < -20 || y > H + 20) continue;
      const ch = (((Math.floor(t * 5) + col + k) * 2654435761) >>> 0) % 2 ? '1' : '0';
      ctx.globalAlpha = a * (1 - k / 16); ctx.fillStyle = k === 0 ? '#d8ffe4' : C.green; ctx.fillText(ch, x, y);
    }
  }
  ctx.globalAlpha = 1;
}
function txt(s, x, y, o = {}) {
  ctx.save(); ctx.font = `${o.italic ? 'italic ' : ''}${o.weight || ''} ${o.size || 28}px ${o.font || F.serif}`;
  ctx.textAlign = o.align || 'center'; ctx.textBaseline = o.base || 'middle'; ctx.globalAlpha = o.alpha ?? 1;
  if (o.spacing) ctx.letterSpacing = o.spacing + 'px';
  if (o.glow) { ctx.shadowColor = o.glowColor || o.color || C.green; ctx.shadowBlur = o.glow; }
  ctx.fillStyle = o.color || C.text; ctx.fillText(s, x, y); ctx.restore();
}
function wrapLines(s, maxW, font) {
  ctx.font = font; const out = []; let cur = '';
  for (const w of s.split(' ')) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out;
}
function para(s, x, y, maxW, o = {}) {
  const size = o.size || 26, font = `${o.italic ? 'italic ' : ''}${size}px ${o.font || F.serif}`, lh = o.lh || size * 1.3;
  const lines = wrapLines(s, maxW, font);
  lines.forEach((l, i) => txt(l, x, y + i * lh, { ...o, size }));
  return lines.length * lh;
}
function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function glowCircle(x, y, r, color, a = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
}

/* ---- human figure (silhouette with rim light) ---- */
function drawFigure(x, y, s, J, o = {}) {
  ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot); ctx.scale(o.flip ? -s : s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const col = o.color || C.ink; ctx.strokeStyle = col; ctx.fillStyle = col;
  ctx.shadowColor = o.rim || C.green; ctx.shadowBlur = o.glow ?? 10;
  const limb = (a, m, b, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(m[0], m[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); };
  if (J.lotus) { ctx.beginPath(); ctx.ellipse(0, -9, 32, 10, 0, 0, TAU); ctx.fill(); }
  else { limb(J.hip, J.lk, J.lf, 9); limb(J.hip, J.rk, J.rf, 9); }
  ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(J.hip[0], J.hip[1]); ctx.lineTo(J.neck[0], J.neck[1]); ctx.stroke();
  limb(J.neck, J.le, J.lh, 7); limb(J.neck, J.re, J.rh, 7);
  if (J.extra) for (const [e, h] of J.extra) limb([J.neck[0], J.neck[1] + 6], e, h, 6);
  ctx.beginPath(); ctx.arc(J.head[0], J.head[1], 11, 0, TAU); ctx.fill();
  if (o.ushnisha) { ctx.beginPath(); ctx.arc(J.head[0], J.head[1] - 12, 5, 0, TAU); ctx.fill(); }
  if (o.smile) { ctx.shadowColor = C.amber; ctx.shadowBlur = 10; ctx.strokeStyle = C.amber; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(J.head[0] + 4, J.head[1] + 1, 5, .25, Math.PI - .5); ctx.stroke(); }
  ctx.restore();
}
function walkPose(ph, amp = 1, lean = 0) {
  const a = Math.sin(ph) * amp, b = -a;
  return { hip: [0, -46], neck: [lean, -84], head: [lean * 1.25, -100], lk: [5 + a * 9, -24], lf: [a * 17, 0], rk: [5 + b * 9, -24], rf: [b * 17, 0], le: [lean + b * 8, -62], lh: [lean + b * 13, -44], re: [lean + a * 8, -62], rh: [lean + a * 13, -44] };
}
function carryPose(ph, amp) { const J = walkPose(ph, amp, 3); J.re = [17, -80]; J.rh = [9, -99]; return J; }
function pushPose(ph, amp = 1) {
  const a = Math.sin(ph) * amp;
  return { hip: [0, -42], neck: [24, -74], head: [34, -86], lk: [12 + a * 6, -24], lf: [-6 + a * 18, 0], rk: [4 - a * 6, -22], rf: [-22 - a * 10, 0], le: [36, -66], lh: [50, -60], re: [34, -60], rh: [48, -52] };
}
const SIT = { lotus: true, hip: [0, -16], neck: [0, -58], head: [0, -74], le: [-19, -36], lh: [-6, -18], re: [19, -36], rh: [6, -18], lk: [0, 0], lf: [0, 0], rk: [0, 0], rf: [0, 0] };
function sitPose(breath = 0) { const J = JSON.parse(JSON.stringify(SIT)); J.neck[1] -= breath * 3; J.head[1] -= breath * 3; return J; }

function bike(x, y, s, rot, spin, color = '#0d2416', glow = C.green) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.shadowColor = glow; ctx.shadowBlur = 8;
  for (const wx of [-24, 24]) {
    ctx.beginPath(); ctx.arc(wx, 0, 15, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1; for (let k = 0; k < 4; k++) { const a = spin + k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(wx - Math.cos(a) * 14, -Math.sin(a) * 14); ctx.lineTo(wx + Math.cos(a) * 14, Math.sin(a) * 14); ctx.stroke(); }
    ctx.lineWidth = 3;
  }
  const L = (pts) => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.stroke(); };
  L([-24, 0, 0, 0, -6, -24, -24, 0]); L([-6, -24, 18, -22, 24, 0]); L([0, 0, 18, -22]); L([18, -22, 17, -30, 23, -31]); L([-12, -26, 0, -26]);
  ctx.restore();
}
function temple(x, y, s, color, glow, ga = 20) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = color; ctx.shadowColor = glow; ctx.shadowBlur = ga;
  const spire = (cx, w, h) => { ctx.beginPath(); ctx.moveTo(cx - w, 0); ctx.lineTo(cx - w, -h * .16); ctx.lineTo(cx - w * .8, -h * .16); ctx.quadraticCurveTo(cx - w * .72, -h * .65, cx, -h); ctx.quadraticCurveTo(cx + w * .72, -h * .65, cx + w * .8, -h * .16); ctx.lineTo(cx + w, -h * .16); ctx.lineTo(cx + w, 0); ctx.closePath(); ctx.fill(); ctx.fillRect(cx - 1.5, -h - 22, 3, 24); ctx.beginPath(); ctx.arc(cx, -h - 18, 4, 0, TAU); ctx.fill(); };
  spire(-130, 34, 110); spire(130, 34, 110); spire(-72, 46, 150); spire(72, 46, 150); spire(0, 72, 230);
  ctx.fillRect(-160, -8, 320, 8);
  ctx.shadowBlur = 0; ctx.strokeStyle = glow; ctx.globalAlpha = .25; ctx.lineWidth = 1;
  for (let k = 1; k < 7; k++) { const yy = -k * 30, hw = 60 * (1 - k / 8.5); ctx.beginPath(); ctx.moveTo(-hw, yy); ctx.lineTo(hw, yy); ctx.stroke(); }
  ctx.restore();
}
function lab(x, y, s, color, glow, ga = 20, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.shadowColor = glow; ctx.shadowBlur = ga;
  ctx.fillRect(-150, -70, 300, 10); ctx.fillRect(-140, -60, 8, 60); ctx.fillRect(132, -60, 8, 60);
  // flask
  ctx.beginPath(); ctx.moveTo(-100, -70); ctx.lineTo(-70, -70); ctx.lineTo(-78, -120); ctx.lineTo(-78, -150); ctx.lineTo(-92, -150); ctx.lineTo(-92, -120); ctx.closePath(); ctx.fill();
  // tube rack
  for (let i = 0; i < 4; i++) ctx.fillRect(-40 + i * 14, -112, 7, 42);
  // laser + beam + screen
  ctx.fillRect(20, -96, 40, 18);
  ctx.fillRect(120, -190, 10, 120);
  ctx.shadowBlur = 12; ctx.strokeStyle = glow; ctx.lineWidth = 2; ctx.globalAlpha = .9; ctx.beginPath(); ctx.moveTo(60, -87); ctx.lineTo(120, -87); ctx.stroke();
  for (let k = -5; k <= 5; k++) { ctx.globalAlpha = .9 * Math.pow(Math.cos(k * .55), 2) * (1 - Math.abs(k) / 7); ctx.fillStyle = glow; ctx.fillRect(117, -87 + k * 9 - 2, 4, 4); }
  ctx.globalAlpha = 1; ctx.fillStyle = color; ctx.shadowColor = glow; ctx.shadowBlur = ga;
  // monitor
  ctx.fillRect(-150, -200, 90, 60); ctx.fillRect(-110, -140, 10, 20);
  ctx.restore();
}
function halfMoon(cx, cy, r, t, a = 1) {
  ctx.save(); ctx.globalAlpha = a;
  ctx.strokeStyle = C.green; ctx.lineWidth = 1;
  for (let i = 1; i <= 5; i++) { ctx.globalAlpha = a * .35 / i; ctx.beginPath(); ctx.arc(cx, cy, r + 26 * i + 6 * Math.sin(t * .6 + i), 0, TAU); ctx.stroke(); }
  ctx.globalAlpha = a * .18; for (let k = 0; k < 24; k++) { const an = k / 24 * TAU + t * .03; ctx.beginPath(); ctx.moveTo(cx + Math.cos(an) * (r + 18), cy + Math.sin(an) * (r + 18)); ctx.lineTo(cx + Math.cos(an) * (r + 120), cy + Math.sin(an) * (r + 120)); ctx.stroke(); }
  ctx.globalAlpha = a; ctx.shadowColor = C.green; ctx.shadowBlur = 70;
  const g = ctx.createRadialGradient(cx - r * .35, cy - r * .25, r * .1, cx, cy, r); g.addColorStop(0, '#c4ff86'); g.addColorStop(.55, '#4fd94f'); g.addColorStop(1, '#1b6b22');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(20,90,25,.35)';
  for (const [dx, dy, cr] of [[-.5, -.3, .14], [-.25, .25, .1], [-.7, .2, .08], [-.35, -.6, .07], [-.15, -.1, .06], [-.6, .55, .09]]) { ctx.beginPath(); ctx.arc(cx + dx * r, cy + dy * r, cr * r, 0, TAU); ctx.fill(); }
  ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fillStyle = '#010402'; ctx.fill();
  ctx.save(); ctx.clip(); binaryRain(t, .55 * a, cx, cx + r, 13, 12); ctx.restore();
  ctx.globalAlpha = a; ctx.strokeStyle = C.green; ctx.lineWidth = 2; ctx.shadowColor = C.green; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx, cy - r - 60); ctx.lineTo(cx, cy + r + 80); ctx.stroke();
  ctx.restore();
}

/* ================= CAPTIONS ================= */
const Cap = {
  q: [], cur: null, t: 0, dur: 0,
  say(...lines) { this.q.push(...lines); },
  clear() { this.q = []; this.cur = null; },
  idle() { return !this.cur && !this.q.length; },
  update(dt) {
    if (!this.cur && this.q.length) { this.cur = this.q.shift(); this.t = 0; this.dur = 1.5 + this.cur.length * .048; }
    if (this.cur) { this.t += dt; if (this.t >= this.dur) this.cur = null; }
  },
  draw() {
    const s = this.cur; if (!s) return;
    const a = Math.min(1, this.t / .25, (this.dur - this.t) / .35), quote = s.startsWith('“');
    const font = `${quote ? 'italic ' : ''}30px ${F.serif}`, lines = wrapLines(s, 920, font), lh = 38, h = lines.length * lh + 26, y0 = H - 26 - h;
    ctx.save(); ctx.globalAlpha = a * .8; ctx.fillStyle = '#010302'; rrect(160, y0, 960, h, 10); ctx.fill();
    ctx.globalAlpha = a * .6; ctx.strokeStyle = quote ? C.amber : C.green2; ctx.lineWidth = 1; ctx.stroke();
    ctx.globalAlpha = a; ctx.font = font; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = quote ? C.amber : C.text;
    let shown = Math.floor(this.t * 50);
    lines.forEach((l, i) => { const part = l.slice(0, Math.max(0, shown)); shown -= l.length + 1; ctx.fillText(part, 640 - ctx.measureText(l).width / 2, y0 + 13 + lh / 2 + i * lh); });
    ctx.restore();
  },
};

/* ================= SCENES ================= */
let st = {};
let depthP = -1; // global descent progress for the depth meter (0 = surface … 5 = bottom of the abyss)
const next = () => { if (!st.leaving) { st.leaving = true; go(idx + 1); } };
const QS = { exist: 'Why do we exist?', who: 'Who am I?', suffer: 'Why do we suffer?', meaning: 'Is there any meaning?', nothing: 'Why is there something rather than nothing?' };

const Title = {
  init() { Snd.mood(55); Snd.noise(0); depthP = -1; },
  update(dt, t) { if (t > 1.2 && actPressed) next(); },
  auto(t) { if (t > 6.5) auto.act = 1; },
  draw(t) {
    sky('#010402', '#03110a'); stars(.6, t); binaryRain(t, .07);
    halfMoon(640, 205, 125, t);
    ridge(455, 70, 2.2, '#04140b'); ridge(485, 40, 5.1, '#020b06');
    temple(420, 478, .6, '#020b06', C.green, 14);
    ctx.fillStyle = '#010603'; ctx.beginPath(); ctx.ellipse(640, 492, 120, 28, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(520, 492, 240, 16);
    drawFigure(640, 476, 1.0, sitPose(Math.sin(t * 1.2)), { glow: 16 });
    // the abyss opening below
    const g = ctx.createLinearGradient(0, 505, 0, H); g.addColorStop(0, '#020b06'); g.addColorStop(1, '#000'); ctx.fillStyle = g; ctx.fillRect(0, 505, W, H);
    txt('INTO THE ABYSS', 640, 570, { font: F.title, size: 62, color: C.green, spacing: 12, glow: 24, weight: '600' });
    txt('the nihilist who never left the temple', 640, 625, { italic: true, size: 27, color: C.cream, alpha: .9 });
    txt('AN AUTOETHNOGRAPHIC GAME BY AAMOD PAUDEL', 640, 660, { font: F.mono, size: 15, color: C.green2, spacing: 3 });
    if (t > 1.2) txt('PRESS SPACE  ·  OR TAP', 640, 698, { font: F.mono, size: 15, color: C.text, alpha: .4 + .4 * Math.sin(t * 3), spacing: 3 });
  },
};

/* ---------- The Surface: Belbas ---------- */
const RIV0 = 330, RIV1 = 950, GROUND = 480;
const depth = x => x > RIV0 && x < RIV1 ? 60 * Math.sin(Math.PI * (x - RIV0) / (RIV1 - RIV0)) : 0;
const SKYQ = [[QS.exist, 260, 120], [QS.nothing, 700, 80], [QS.who, 1000, 170], [QS.suffer, 420, 230], [QS.meaning, 860, 270]];
const Belbas = {
  card: { n: 'THE SURFACE', title: 'Belbas, Nepal', sub: 'where the questions began' }, pal: PAL.belbas, w: 0,
  get hint() { return st.ready ? 'PRESS  SPACE  TO DIVE INTO THE QUESTION' : 'HOLD  →  TO WADE ACROSS'; },
  init() {
    st = { px: 90, ph: 0, f: {}, qa: [0, 0, 0, 0, 0], dive: 0, ready: false };
    depthP = 0; Snd.mood(55); Snd.noise(.08, 700);
    Cap.say('Belbas, Nepal. Every morning I carried my cycle across the icy Rohini river to get to school.', 'A Hindu priest for a grandfather, a Sanskrit scholar for a father, and the Buddha on the road to Butwal.');
  },
  auto() { if (!st.ready) auto.right = 1; else if (Cap.idle()) auto.act = 1; },
  update(dt, t) {
    if (st.dive > 0) { st.dive += dt; if (st.dive > 1.8) next(); return; }
    let v = 0; if (In.right()) v += st.px > RIV0 ? 70 : 140; if (In.left()) v -= 100;
    st.px = clamp(st.px + v * dt, 60, 640); st.ph += Math.abs(v) * dt * .07;
    const n = Math.floor(clamp((st.px - 200) / 90, 0, 5));
    for (let i = 0; i < n; i++) st.qa[i] = Math.min(1, st.qa[i] + dt * .8);
    if (!st.f.a && st.px > 380) { st.f.a = 1; Cap.say('And questions that never left me.'); }
    if (st.px >= 630) st.ready = true;
    if (st.ready && actPressed) { st.dive = .001; Snd.tone(300, .12, 1.5, 'sine', .25); Snd.bell(98, .3, 6); Cap.clear(); }
  },
  draw(t) {
    const d = st.dive, shift = d > 0 ? -Math.pow(d, 2.2) * 260 : 0;
    ctx.save(); ctx.translate(0, shift);
    sky('#07121d', '#1f3a3c'); stars(.4, t);
    ridge(330, 80, 1.3, '#0b2122'); ridge(395, 50, 4.2, '#08191a');
    temple(150, GROUND, .55, '#04100a', C.amber, 10);
    ctx.fillStyle = '#06130c'; ctx.fillRect(0, GROUND, RIV0, H); ctx.fillRect(RIV1, GROUND, W - RIV1, H);
    ctx.fillStyle = '#030a07'; ctx.beginPath(); ctx.moveTo(RIV0, GROUND); for (let x = RIV0; x <= RIV1; x += 10) ctx.lineTo(x, GROUND + depth(x) + 6); ctx.lineTo(RIV1, H); ctx.lineTo(RIV0, H); ctx.fill();
    ctx.fillStyle = '#04100a'; ctx.fillRect(1180, GROUND - 70, 5, 70); ctx.fillStyle = '#0a2a18'; ctx.fillRect(1130, GROUND - 82, 110, 26);
    txt('BUTWAL →', 1185, GROUND - 69, { font: F.mono, size: 15, color: C.green });
    SKYQ.forEach(([q, x, y], i) => { if (st.qa[i] > 0) txt(q, x, y + Math.sin(t + i) * 5, { italic: true, size: 30, color: C.cream, alpha: st.qa[i] * .9, glow: 14, glowColor: C.green }); });
    const fy = GROUND + depth(st.px) + (d > 0 ? Math.pow(d, 2) * 400 : 0);
    if (d === 0) bike(st.px + 6, fy - 101, .72, -.22, 0);
    drawFigure(st.px, fy, 1, d > 0 ? fallPose(t) : carryPose(st.ph, .9));
    ctx.fillStyle = 'rgba(60,150,170,.42)'; ctx.beginPath(); ctx.moveTo(RIV0, GROUND - 2); for (let x = RIV0; x <= RIV1; x += 10) ctx.lineTo(x, GROUND - 2 + Math.sin(x * .05 + t * 3) * 2); for (let x = RIV1; x >= RIV0; x -= 10) ctx.lineTo(x, GROUND + depth(x) + 6); ctx.fill();
    ctx.strokeStyle = 'rgba(200,250,255,.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 22; i++) { const x = RIV0 + (((i * 61 - t * 70) % 600) + 600) % 600, y = GROUND + 4 + (i % 5) * 9 * Math.sin(Math.PI * (x - RIV0) / 620); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 20, y); ctx.stroke(); }
    // the abyss under the river
    const ag = ctx.createLinearGradient(0, H, 0, H + 600); ag.addColorStop(0, '#030a07'); ag.addColorStop(1, '#000'); ctx.fillStyle = ag; ctx.fillRect(0, H, W, 700);
    ctx.restore();
    if (st.ready && d === 0) { glowCircle(st.px, GROUND + 40, 120, 'rgba(61,255,138,.25)', .6 + .4 * Math.sin(t * 4)); }
  },
};

/* ---------- generic descent world ---------- */
function fallPose(t) { const w = Math.sin(t * 8) * 4; return { hip: [0, -46], neck: [0, -84], head: [0, -100], lk: [-8, -24], lf: [-14, -2], rk: [10, -26], rf: [16, -6], le: [-20, -96 + w], lh: [-27, -116 + w], re: [20, -96 - w], rh: [27, -116 - w] }; }
function drawQ(x, y, t, col, q) {
  glowCircle(x, y, 46, col, .55 + .2 * Math.sin(t * 3 + x));
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(x, y, 22, 0, TAU); ctx.stroke(); ctx.restore();
  txt('?', x, y + 2, { font: F.title, size: 24, color: '#fff' });
  txt(q, x, y - 44, { italic: true, size: 22, color: C.cream, alpha: .85 });
}
function rift(x, y, o, t, acc) {
  if (o <= 0) return;
  glowCircle(x, y, 220 * o, rgba(acc, .55), 1);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, y - 260 * o, 0, y); g.addColorStop(0, rgba(acc, 0)); g.addColorStop(1, rgba(acc, .35 * o));
  ctx.fillStyle = g; ctx.fillRect(x - 70 * o, y - 260 * o, 140 * o, 260 * o); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, 80 * o, 22 * o, 0, 0, TAU);
  const h = ctx.createRadialGradient(x, y, 2, x, y, 80 * o); h.addColorStop(0, '#000'); h.addColorStop(.6, mixC('#000000', acc, .35)); h.addColorStop(1, acc);
  ctx.fillStyle = h; ctx.shadowColor = acc; ctx.shadowBlur = 30; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.globalAlpha = .4 + .3 * Math.sin(t * 9); ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
}
function Descent(cfg) {
  return {
    card: cfg.card, pal: cfg.pal, w: cfg.world, tunnel: 'fall',
    get hint() { return st.land ? '' : (cfg.hint || 'STEER  ←  →    ·    CATCH THE QUESTIONS'); },
    init() {
      st = { x: 640, y: -100, vx: 0, vy: 200, cam: -400, land: false, landT: 0, f: {}, qs: [], pop: null, flash: 0, light: 1 };
      cfg.q.forEach((q, k) => st.qs.push({ x: 320 + R() * 640, y: cfg.len * (.2 + .25 * k), q, got: false }));
      if (cfg.setup) cfg.setup(st);
      Snd.mood(cfg.root); Snd.noise(cfg.wind ?? .04, cfg.windF ?? 500);
      Cap.say(...cfg.intro);
    },
    auto(t) {
      if (st.land) return;
      let tx = 640; const nq = st.qs.find(q => !q.got && q.y > st.y - 60); if (nq && nq.y - st.y < 1500) tx = nq.x;
      if (cfg.autoAdj) tx = cfg.autoAdj(tx);
      if (tx > st.x + 25) auto.right = 1; else if (tx < st.x - 25) auto.left = 1;
      if (cfg.auto) cfg.auto(t);
    },
    update(dt, t) {
      if (!st.land) {
        const steer = (In.right() ? 1 : 0) - (In.left() ? 1 : 0);
        st.vx += steer * 1600 * (cfg.steerMul ? cfg.steerMul() : 1) * dt; st.vx *= Math.pow(.03, dt); st.vx = clamp(st.vx, -440, 440);
        st.vy = lerp(st.vy, cfg.fall * (cfg.fallMul ? cfg.fallMul() : 1), Math.min(1, dt * 2));
        if (cfg.step) cfg.step(dt, t);
        st.x = clamp(st.x + st.vx * dt, 50, W - 50); st.y += st.vy * dt;
        for (const q of st.qs) if (!q.got && Math.hypot(q.x - st.x, q.y - (st.y - 55)) < 72) { q.got = true; st.pop = { q: q.q, t: 0 }; Snd.bell(cfg.qbell || 330, .16, 3); }
        const fr = st.y / cfg.len;
        (cfg.lines || []).forEach((l, i) => { if (!st.f['l' + i] && fr > l[0]) { st.f['l' + i] = 1; Cap.say(l[1]); } });
        if (st.y >= cfg.len) { st.y = cfg.len; st.land = true; st.vy = 0; Snd.tone(90, .15, .8, 'triangle', .6); Snd.bell(cfg.root * 4, .25, 6); Cap.say(...cfg.answer); }
      } else {
        st.landT += dt; if (cfg.landX !== undefined && !st.exit) { const dx = cfg.landX - st.x; st.x += clamp(dx, -120 * dt, 120 * dt); st.walk = Math.abs(dx) > 2; }
        // the floor opens and you fall through to the next world
        if (!st.exit && st.landT > 2.5 && Cap.idle()) { st.exit = .001; st.walk = false; Snd.tone(220, .1, 1.2, 'sine', .2); Snd.noise(.12, 380); }
        if (st.exit) { st.exit += dt; if (st.exit > 1.3) next(); }
      }
      if (st.pop) { st.pop.t += dt; if (st.pop.t > 3) st.pop = null; }
      st.flash = Math.max(0, st.flash - dt * 2);
      const camT = st.land ? cfg.len - (cfg.float ? 380 : 560) : st.y - 300;
      st.cam = lerp(st.cam, camT, Math.min(1, dt * 3));
      depthP = cfg.world + clamp(st.y / cfg.len, 0, .97);
    },
    draw(t) {
      const cam = st.cam;
      cfg.bg(t, cam);
      if (cfg.world_draw) cfg.world_draw(t, cam);
      for (const q of st.qs) { if (q.got) continue; const sy = q.y - cam; if (sy > -80 && sy < H + 80) drawQ(q.x, sy, t, cfg.col, q.q); }
      const gy = cfg.len - cam;
      if (cfg.platform) cfg.platform(gy, t, st.land ? smooth(st.landT / 1.5) : 0);
      const ex = st.exit || 0, drop = ex > .6 ? 1100 * Math.pow(ex - .6, 2) : 0, nxt = (SCENES[idx + 1] && SCENES[idx + 1].pal) || PAL.temple;
      if (ex && !cfg.float) rift(st.x, gy + 4, smooth(ex / .6), t, nxt.acc);
      const py = st.y - cam + drop;
      if (cfg.light) cfg.light(st.x, py - 55, t);
      else glowCircle(st.x, py - 55, 90, 'rgba(61,255,138,.22)');
      ctx.save();
      if (ex && !cfg.float) { // only the part of you above the floor, or inside the rift, is visible
        const o = smooth(ex / .6); ctx.beginPath(); ctx.rect(0, -H, W, gy + H + 4); ctx.moveTo(st.x + 80 * o + 1, gy + 4); ctx.ellipse(st.x, gy + 4, 80 * o + 1, 22 * o + 1, 0, 0, Math.PI); ctx.clip();
      }
      if (!st.land || cfg.float || drop > 0) drawFigure(st.x, py + (cfg.float && st.land ? Math.sin(t * 1.5) * 6 : 0), 1, fallPose(t), { rim: cfg.rim || C.green, glow: 14 });
      else drawFigure(st.x, py, 1, walkPose(st.walk ? t * 9 : 0, st.walk ? 1 : 0), { rim: cfg.rim || C.green, glow: 12 });
      ctx.restore();
      if (cfg.front) cfg.front(t, cam);
      if (st.pop) {
        const a = Math.min(1, st.pop.t / .3, (3 - st.pop.t) / .6);
        if (cfg.crumble) {
          const m = clamp((st.pop.t - .9) / 1.6, 0, 1); let s = '';
          for (let i = 0; i < st.pop.q.length; i++) s += st.pop.q[i] === ' ' ? ' ' : (i / st.pop.q.length < m ? ((i + Math.floor(t * 20)) % 2 ? '1' : '0') : st.pop.q[i]);
          txt(s, 640, 120, { font: m > 0 ? F.mono : F.serif, italic: m === 0, size: 42, color: cfg.col, alpha: a * (1 - m * .7), glow: 18 });
        } else txt(st.pop.q, 640, 120, { italic: true, size: 44, color: C.cream, alpha: a, glow: 20, glowColor: cfg.col });
      }
      if (st.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${st.flash * .7})`; ctx.fillRect(0, 0, W, H); }
      if (!st.land) txt(`questions caught: ${st.qs.filter(q => q.got).length} / ${st.qs.length}`, W - 30, 74, { font: F.mono, size: 14, color: cfg.col, align: 'right', alpha: .8 });
    },
  };
}
const inView = (sy, m = 200) => sy > -m && sy < H + m;

/* ---------- decor: Hindu ---------- */
function lotus(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#1d5a34'; ctx.beginPath(); ctx.ellipse(0, 6, 48, 10, 0, 0, TAU); ctx.fill();
  ctx.shadowColor = '#ff8fb0'; ctx.shadowBlur = 18;
  for (let i = -3; i <= 3; i++) { ctx.save(); ctx.rotate(i * .33); ctx.fillStyle = i % 2 ? '#f7a1bd' : '#ffd0de'; ctx.beginPath(); ctx.ellipse(0, -22, 10, 24, 0, 0, TAU); ctx.fill(); ctx.restore(); }
  ctx.restore();
}
function diya(x, y, t, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  glowCircle(0, -14, 44, 'rgba(255,170,60,.55)');
  ctx.fillStyle = '#7a3a12'; ctx.beginPath(); ctx.ellipse(0, 0, 17, 8, 0, 0, Math.PI); ctx.fill(); ctx.fillRect(-17, -2, 34, 3);
  const fl = 1 + .15 * Math.sin(t * 13 + x); ctx.fillStyle = '#ffd36b'; ctx.shadowColor = '#ffb030'; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.moveTo(0, -26 * fl); ctx.quadraticCurveTo(8, -9, 0, -3); ctx.quadraticCurveTo(-8, -9, 0, -26 * fl); ctx.fill();
  ctx.restore();
}
function trishul(x, y, t, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * .6 + x) * .12); ctx.scale(s, s);
  ctx.strokeStyle = '#ffcf7a'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.shadowColor = C.amber; ctx.shadowBlur = 18;
  ctx.beginPath(); ctx.moveTo(0, 80); ctx.lineTo(0, -85); ctx.moveTo(-28, -78); ctx.quadraticCurveTo(-30, -40, 0, -40); ctx.quadraticCurveTo(30, -40, 28, -78); ctx.stroke();
  ctx.fillStyle = '#ffcf7a'; for (const px of [-28, 0, 28]) { ctx.beginPath(); ctx.moveTo(px - 6, px ? -76 : -82); ctx.lineTo(px, px ? -96 : -104); ctx.lineTo(px + 6, px ? -76 : -82); ctx.fill(); }
  ctx.beginPath(); ctx.moveTo(-10, -8); ctx.lineTo(10, -8); ctx.lineTo(-10, 12); ctx.lineTo(10, 12); ctx.closePath(); ctx.fill(); // damaru
  ctx.restore();
}
function flute(x, y, t, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-.45 + Math.sin(t * .5 + y) * .08); ctx.scale(s, s);
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.shadowColor = C.amber; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.moveTo(-70, 0); ctx.lineTo(70, 0); ctx.stroke();
  ctx.fillStyle = '#3a1f05'; ctx.shadowBlur = 0; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-30 + i * 12, 0, 2, 0, TAU); ctx.fill(); }
  // peacock feather
  ctx.strokeStyle = '#2f8f5a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(60, -2); ctx.quadraticCurveTo(80, -40, 72, -80); ctx.stroke();
  ctx.shadowColor = '#3fd0c0'; ctx.shadowBlur = 16;
  for (const [r, c] of [[22, '#1f8a5a'], [15, '#2bb5a8'], [10, '#1d4fb0'], [5, '#0b1440']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(72, -88, r * .75, r, -.15, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function conch(x, y, t, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * .7 + x) * .2); ctx.scale(s, s);
  ctx.fillStyle = '#f6eedc'; ctx.shadowColor = '#fff3d0'; ctx.shadowBlur = 18;
  ctx.beginPath(); ctx.moveTo(-40, 0); ctx.quadraticCurveTo(-10, -32, 30, -18); ctx.quadraticCurveTo(48, -6, 30, 14); ctx.quadraticCurveTo(-10, 26, -40, 0); ctx.fill();
  ctx.strokeStyle = '#c9a77a'; ctx.lineWidth = 2; ctx.shadowBlur = 0; ctx.beginPath(); for (let a = 0; a < 10; a += .3) { const r = 2 + a * 1.6; ctx.lineTo(24 + Math.cos(a) * r * .6, -2 + Math.sin(a) * r * .5); } ctx.stroke();
  ctx.restore();
}
function nataraja(x, y, t, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  glowCircle(0, -60, 150, 'rgba(255,140,40,.25)');
  ctx.strokeStyle = C.amber; ctx.lineWidth = 4; ctx.shadowColor = '#ff8a20'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(0, -60, 100, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffb347';
  for (let k = 0; k < 28; k++) { const a = k / 28 * TAU, f = 14 + 7 * Math.sin(t * 9 + k * 1.7); ctx.beginPath(); ctx.moveTo(Math.cos(a - .07) * 100, -60 + Math.sin(a - .07) * 100); ctx.lineTo(Math.cos(a) * (100 + f), -60 + Math.sin(a) * (100 + f)); ctx.lineTo(Math.cos(a + .07) * 100, -60 + Math.sin(a + .07) * 100); ctx.fill(); }
  ctx.restore();
  const J = { hip: [0, -46], neck: [0, -84], head: [0, -100], lk: [-12, -24], lf: [-6, 0], rk: [22, -52], rf: [-4, -40], le: [-26, -82], lh: [-44, -96], re: [26, -82], rh: [42, -98], extra: [[[-22, -72], [-42, -62]], [[22, -72], [30, -52]]] };
  drawFigure(x, y + 10 * s, 1.3 * s, J, { rim: C.amber, color: '#1a0703', glow: 18 });
}

const Hindu = Descent({
  world: 1, pal: PAL.hindu, card: { n: 'WORLD I', title: 'Hinduism', sub: 'the world of my grandfather' },
  len: 4300, fall: 300, root: 55, col: C.amber, rim: C.amber, qbell: 392, landX: 470,
  q: [QS.exist, QS.who, QS.nothing],
  intro: ['World one: Hinduism. My grandfather was a Dharmic priest; my father, a scholar of Sanskrit.'],
  lines: [[.33, 'I grew up on the Vedas, the Upanishads and the Gita: gods, temples, and stories all around me.'], [.66, 'Yet some rituals, animal sacrifice and superstition, I could never understand.']],
  answer: [QS.exist, '“Ayam Ātmā Brahma. The Self in you is Brahman, the Supreme Reality. It was never born, and it will never die.”', 'For the Upanishads, the ultimate reality is the eternal Self (Dasgupta, 1922).'],
  setup(s) {
    s.deco = []; const types = ['lotus', 'diya', 'trishul', 'flute', 'conch', 'diya', 'lotus'];
    for (let y = 350, k = 0; y < 3900; y += 230, k++) s.deco.push({ type: types[k % types.length], x: k % 2 ? 120 + R() * 220 : 940 + R() * 220, y });
    s.deco.push({ type: 'nataraja', x: 640, y: 2150 });
  },
  bg(t, cam) {
    sky('#1e050b', '#6a2a0c'); glowCircle(640, 380, 520, 'rgba(255,150,60,.16)');
    txt('ॐ', 640, 330 - (cam * .04) % 60, { font: F.deva, size: 420, color: C.amber, alpha: .06 });
    const off = (cam * .45) % 640;
    for (let k = -1; k < 3; k++) { temple(70, k * 640 - off + 560, .85, '#2c0b08', C.amber, 8); temple(1210, k * 640 - off + 880, .85, '#2c0b08', C.amber, 8); }
  },
  world_draw(t, cam) {
    for (const d of st.deco) {
      const sy = d.y - cam; if (!inView(sy, 260)) continue;
      if (d.type === 'lotus') lotus(d.x, sy, .9); else if (d.type === 'diya') diya(d.x, sy, t, 1.2); else if (d.type === 'trishul') trishul(d.x, sy, t, .9);
      else if (d.type === 'flute') flute(d.x, sy, t, .9); else if (d.type === 'conch') conch(d.x, sy, t); else if (d.type === 'nataraja') nataraja(d.x, sy, t, 1);
    }
  },
  platform(sy, t, a) {
    ctx.fillStyle = '#2a0c06'; ctx.fillRect(0, sy, W, H); ctx.fillStyle = '#4a1a0a'; ctx.fillRect(0, sy, W, 10);
    for (let x = 20; x < W; x += 90) diya(x, sy - 2, t, .8);
    glowCircle(820, sy - 110, 160, 'rgba(255,170,60,.5)', .4 + .6 * a);
    txt('ॐ', 820, sy - 200, { font: F.deva, size: 70, color: C.amber, glow: 24, alpha: .3 + .7 * a });
    // havan fire
    for (let k = 0; k < 5; k++) { const fx = 750 + k * 8, f = 18 + 10 * Math.sin(t * 11 + k * 2); ctx.fillStyle = k % 2 ? '#ffb030' : '#ff7020'; ctx.beginPath(); ctx.moveTo(fx - 8, sy - 6); ctx.quadraticCurveTo(fx, sy - 6 - f * 2, fx + 8, sy - 6); ctx.fill(); }
    drawFigure(860, sy - 2, 1.3, sitPose(Math.sin(t) * .5), { rim: C.amber, color: '#1a0703', glow: 14 });
    txt('my grandfather’s answer', 860, sy + 40, { font: F.mono, size: 14, color: C.amber, alpha: .5 + .5 * a, spacing: 2 });
  },
});

/* ---------- decor: Buddhism ---------- */
const KF = [
  { hip: [0, -40], neck: [0, -78], head: [0, -94], lk: [-16, -20], lf: [-28, 0], rk: [16, -20], rf: [28, 0], le: [-20, -70], lh: [-34, -82], re: [20, -66], rh: [38, -66] },
  { hip: [0, -46], neck: [-10, -82], head: [-14, -98], lk: [-4, -24], lf: [-6, 0], rk: [26, -54], rf: [54, -64], le: [-26, -76], lh: [-42, -70], re: [10, -70], rh: [22, -82] },
  { hip: [0, -42], neck: [6, -80], head: [8, -96], lk: [-14, -22], lf: [-26, 0], rk: [14, -22], rf: [26, 0], le: [26, -80], lh: [50, -82], re: [-14, -66], rh: [-8, -56] },
];
function lerpPose(A, B, f) { const o = {}; for (const k in A) o[k] = [lerp(A[k][0], B[k][0], f), lerp(A[k][1], B[k][1], f)]; return o; }
function kungfu(x, y, t, seed, flip) { const c = t * .9 + seed, i = Math.floor(c) % 3, f = smooth((c % 1) * 2.2); drawFigure(x, y, 1.05, lerpPose(KF[i], KF[(i + 1) % 3], f), { rim: C.saffron, color: '#2a0d04', glow: 12, flip }); }
function rockLedge(x, y, w) { ctx.fillStyle = '#2a1c18'; rrect(x - w / 2, y, w, 26, 10); ctx.fill(); ctx.fillStyle = '#3a2620'; ctx.fillRect(x - w / 2 + 8, y, w - 16, 4); }
function prayerFlags(y, t) {
  const cols = ['#2b6cff', '#f4f4f4', '#e53b3b', '#2fb35a', '#f5d142'];
  ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, y + 60 * Math.sin(Math.PI * x / W)); ctx.stroke();
  for (let x = 20, k = 0; x < W; x += 34, k++) { const yy = y + 60 * Math.sin(Math.PI * x / W); ctx.save(); ctx.translate(x, yy); ctx.rotate(Math.sin(t * 2.5 + k) * .15); ctx.fillStyle = cols[k % 5]; ctx.globalAlpha = .85; ctx.fillRect(-10, 0, 20, 24); ctx.restore(); }
  ctx.globalAlpha = 1;
}
function stupa(x, y, s, a = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = a;
  ctx.fillStyle = '#e9e2d0'; ctx.shadowColor = '#ffd08a'; ctx.shadowBlur = 20;
  ctx.beginPath(); ctx.arc(0, 0, 110, Math.PI, 0); ctx.fill(); ctx.fillRect(-130, 0, 260, 14);
  ctx.fillStyle = '#d4a63a'; ctx.fillRect(-32, -150, 64, 44);
  for (let k = 0; k < 9; k++) ctx.fillRect(-26 + k * 2.6, -160 - k * 11, 52 - k * 5.2, 8);
  ctx.beginPath(); ctx.moveTo(-8, -258); ctx.lineTo(0, -285); ctx.lineTo(8, -258); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = '#1a2a6a';
  for (const ex of [-14, 14]) { ctx.beginPath(); ctx.ellipse(ex, -128, 9, 4, 0, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = '#1a2a6a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -122); ctx.quadraticCurveTo(-3, -114, 2, -110); ctx.stroke();
  ctx.restore();
}
function bodhi(x, y, t, a) {
  ctx.save(); ctx.fillStyle = '#2a1810'; ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.quadraticCurveTo(x - 6, y - 120, x - 30, y - 220); ctx.lineTo(x + 20, y - 220); ctx.quadraticCurveTo(x + 10, y - 120, x + 30, y); ctx.fill();
  for (let k = 0; k < 26; k++) { const an = k / 26 * TAU, r = 90 + (k * 37 % 70); ctx.fillStyle = k % 3 ? '#1d4a22' : '#2b6a2c'; ctx.shadowColor = '#ffd36b'; ctx.shadowBlur = 8 * a; ctx.beginPath(); ctx.arc(x + Math.cos(an) * r * 1.4, y - 260 + Math.sin(an) * r * .6, 52, 0, TAU); ctx.fill(); }
  ctx.restore();
}
const WORRY_W = ['EXAM', 'POVERTY', 'FAMILY', 'FUTURE', 'GRADES', 'MONEY', 'RESULTS', 'SUCCESS', 'DESIRE'];
const Buddh = Descent({
  world: 2, pal: PAL.buddh, card: { n: 'WORLD II', title: 'Buddhism', sub: 'the road to Butwal, not far from Lumbini' },
  len: 4300, fall: 290, root: 49, col: C.saffron, rim: C.saffron, qbell: 440, landX: 470,
  hint: 'STEER  ←  →    ·    SPACE  TO LET GO OF WORRIES',
  q: [QS.exist, QS.suffer, QS.who],
  intro: ['World two: Buddhism. I found it on the road to Butwal, not far from where the Buddha was born.'],
  lines: [[.3, 'Kids my age slept beside street dogs in torn clothes, and still laughed more freely than me.'], [.6, 'I carried worries: exams, poverty, my family’s future. So I started meditating.']],
  answer: [QS.exist, '“Ask a humbler question first: why do we suffer? Because of the false view that there is an ‘I’ and a ‘mine’.”', 'Anātman: no permanent self. Everything that changes is dukkha (Siderits, 2023).'],
  setup(s) {
    s.monks = []; for (let y = 520, k = 0; y < 3900; y += 380, k++) s.monks.push({ x: k % 2 ? 150 + R() * 80 : 1050 + R() * 80, y, kind: k % 3 === 2 ? 'sit' : 'kf', seed: R() * 3 });
    s.flags = [900, 2000, 3150];
    s.worries = []; for (let y = 700; y < 3800; y += 300) s.worries.push({ w: WORRY_W[Math.floor(R() * WORRY_W.length)], x: 250 + R() * 780, y, ph: R() * TAU, got: false });
    s.att = []; s.rel = []; s.ring = 0;
    s.leaves = Array.from({ length: 18 }, () => ({ x: R() * W, y: R() * H, s: .6 + R() * .6, p: R() * TAU }));
  },
  fallMul: () => 1 + .22 * st.att.length, steerMul: () => 1 / (1 + .45 * st.att.length),
  auto() { if (st.att.length >= 2) auto.act = 1; },
  step(dt, t) {
    for (const w of st.worries) { if (w.got) continue; const wx = w.x + Math.sin(t * 1.3 + w.ph) * 90; if (Math.hypot(wx - st.x, w.y - (st.y - 55)) < 62) { w.got = true; st.att.push({ w: w.w, a: R() * TAU }); Snd.tone(140, .07, .35, 'square', .7); } }
    if (actPressed && st.att.length) { st.ring = 1; Snd.bell(392, .18, 3); for (const a of st.att) st.rel.push({ w: a.w, x: st.x + Math.cos(a.a) * 60, y: st.y - 60, t: 0 }); st.att = []; }
    st.ring = Math.max(0, st.ring - dt * 1.2); for (const r of st.rel) { r.t += dt; r.y -= 80 * dt; } st.rel = st.rel.filter(r => r.t < 2);
  },
  bg(t, cam) {
    sky('#151c2c', '#b0663a'); glowCircle(640, 620, 520, 'rgba(255,180,100,.22)');
    ridge(520 - (cam * .03) % 80, 120, 1.1, '#3a2c36'); ridge(600 - (cam * .06) % 80, 80, 4.4, '#2a1e28');
    stupa(1000, 760 - (cam * .05) % 200, .8, .35);
    for (const l of st.leaves) { const y = (l.y + t * 30 * l.s - cam * .3) % (H + 40), yy = y < 0 ? y + H + 40 : y; ctx.save(); ctx.translate(l.x + Math.sin(t + l.p) * 20, yy); ctx.rotate(t + l.p); ctx.fillStyle = '#5e9a3a'; ctx.globalAlpha = .7; ctx.beginPath(); ctx.moveTo(0, -8 * l.s); ctx.quadraticCurveTo(9 * l.s, -10 * l.s, 0, 9 * l.s); ctx.quadraticCurveTo(-9 * l.s, -10 * l.s, 0, -8 * l.s); ctx.fill(); ctx.restore(); }
  },
  world_draw(t, cam) {
    for (const fy of st.flags) { const sy = fy - cam; if (inView(sy, 120)) prayerFlags(sy, t); }
    for (const m of st.monks) {
      const sy = m.y - cam; if (!inView(sy, 160)) continue;
      rockLedge(m.x, sy, 150);
      if (m.kind === 'kf') kungfu(m.x, sy, t, m.seed, m.x > 640); else { glowCircle(m.x, sy - 40, 70, 'rgba(255,200,120,.35)'); drawFigure(m.x, sy, 1, sitPose(Math.sin(t)), { rim: C.saffron, color: '#2a0d04' }); }
    }
    for (const w of st.worries) { if (w.got) continue; const sy = w.y - cam; if (inView(sy)) txt(w.w, w.x + Math.sin(t * 1.3 + w.ph) * 90, sy, { font: F.mono, size: 20, color: C.shadow, glow: 10 }); }
  },
  front(t, cam) {
    const py = st.y - cam - 55;
    for (const a of st.att) { const an = a.a + t * 1.6; txt(a.w, st.x + Math.cos(an) * 66, py + Math.sin(an) * 38, { font: F.mono, size: 16, color: C.shadow, glow: 6 }); }
    for (const r of st.rel) txt(r.w, r.x, r.y - st.cam, { font: F.mono, size: 16, color: C.cream, alpha: 1 - r.t / 2 });
    if (st.ring > 0) { ctx.strokeStyle = C.cream; ctx.globalAlpha = st.ring; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(st.x, py, (1 - st.ring) * 240 + 20, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    if (st.att.length && !st.land) txt(`desire is heavy: carrying ${st.att.length}`, st.x, py + 110, { font: F.mono, size: 14, color: C.shadow, alpha: .85 });
  },
  platform(sy, t, a) {
    ctx.fillStyle = '#1f2a16'; ctx.fillRect(0, sy, W, H); ctx.fillStyle = '#35502a'; ctx.fillRect(0, sy, W, 8);
    bodhi(900, sy, t, a);
    glowCircle(900, sy - 80, 150, 'rgba(255,210,130,.6)', .3 + .7 * a);
    ctx.save(); ctx.strokeStyle = C.amber; ctx.lineWidth = 2; ctx.globalAlpha = .4 + .6 * a; ctx.beginPath(); ctx.arc(900, sy - 140, 40, 0, TAU); ctx.stroke(); ctx.restore();
    drawFigure(900, sy - 2, 1.6, sitPose(0), { rim: C.amber, color: '#1a0d06', glow: 18, ushnisha: true });
    kungfu(220, sy, t, 1.3, false);
    txt('दुःख  ·  dukkha', 900, sy + 40, { font: F.deva, size: 22, color: C.amber, alpha: .5 + .5 * a });
  },
});

/* ---------- decor: Science ---------- */
function blackhole(x, y, t) {
  ctx.save(); ctx.translate(x, y);
  glowCircle(0, 0, 190, 'rgba(255,150,60,.25)');
  ctx.rotate(-.25);
  for (let k = 0; k < 6; k++) { ctx.strokeStyle = k % 2 ? 'rgba(255,200,120,.7)' : 'rgba(255,120,40,.6)'; ctx.lineWidth = 7 - k; ctx.beginPath(); ctx.ellipse(0, 0, 70 + k * 16, 16 + k * 4, 0, 0, TAU); ctx.stroke(); }
  for (let k = 0; k < 12; k++) { const a = t * 2 + k * .52; ctx.fillStyle = '#ffe2b0'; ctx.fillRect(Math.cos(a) * 100 - 2, Math.sin(a) * 24 - 2, 4, 4); }
  ctx.rotate(.25); ctx.strokeStyle = 'rgba(255,230,180,.8)'; ctx.lineWidth = 2; ctx.shadowColor = '#ffcc80'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#000'; ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(0, 0, 38, 0, TAU); ctx.fill();
  ctx.restore();
  txt('BLACK HOLE', x, y + 70, { font: F.mono, size: 12, color: '#ffcc80', alpha: .6, spacing: 3 });
}
function atom(x, y, t, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.strokeStyle = 'rgba(111,227,255,.7)'; ctx.lineWidth = 1.5; ctx.shadowColor = '#6fe3ff'; ctx.shadowBlur = 10;
  for (let k = 0; k < 3; k++) { ctx.save(); ctx.rotate(k * Math.PI / 3); ctx.beginPath(); ctx.ellipse(0, 0, 50, 16, 0, 0, TAU); ctx.stroke(); const a = t * 3 + k * 2; ctx.fillStyle = '#e0faff'; ctx.beginPath(); ctx.arc(Math.cos(a) * 50, Math.sin(a) * 16, 4, 0, TAU); ctx.fill(); ctx.restore(); }
  ctx.fillStyle = '#ff8a6a'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill(); ctx.restore();
}
function planet(x, y, r, c1, c2, ring) {
  const g = ctx.createRadialGradient(x - r * .4, y - r * .4, r * .1, x, y, r); g.addColorStop(0, c1); g.addColorStop(1, c2);
  if (ring) { ctx.strokeStyle = 'rgba(230,210,170,.5)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y, r * 1.9, r * .45, -.3, Math.PI, TAU); ctx.stroke(); }
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  if (ring) { ctx.beginPath(); ctx.ellipse(x, y, r * 1.9, r * .45, -.3, 0, Math.PI); ctx.stroke(); }
}
function galaxy(x, y, t, s) { ctx.save(); ctx.translate(x, y); ctx.rotate(t * .05); for (let i = 0; i < 260; i++) { const arm = i % 2, k = i / 260 * 4, a = k * 2.2 + arm * Math.PI, r = 6 + k * 40 * s; ctx.globalAlpha = .7 * (1 - k / 4); ctx.fillStyle = i % 5 ? '#b8d8ff' : '#ffd0f0'; ctx.fillRect(Math.cos(a) * r + Math.sin(i) * 6, Math.sin(a) * r * .55 + Math.cos(i) * 4, 2, 2); } ctx.restore(); ctx.globalAlpha = 1; }
const EQS = ['E = mc²', 'iħ ∂ψ/∂t = Ĥψ', 'Δx · Δp ≥ ħ/2', 'λ = h / p', 'd·sinθ = mλ', 'S = k ln W', 'F = Gm₁m₂/r²', '∇·E = ρ/ε₀'];
const Sci = Descent({
  world: 3, pal: PAL.sci, card: { n: 'WORLD III', title: 'Science', sub: 'lockdown, 2020: my house becomes a lab' },
  len: 4500, fall: 320, root: 41.2, col: '#6fe3ff', rim: '#6fe3ff', qbell: 523, landX: 420, wind: .02, windF: 300,
  hint: 'STEER  ←  →    ·    MIND THE BLACK HOLES',
  q: [QS.exist, QS.nothing, QS.meaning],
  intro: ['World three: Science. Here, nothing is believed without proof and evidence.'],
  lines: [[.3, 'In lockdown I turned my house into a lab, and read quantum physics papers on a broken computer.'], [.62, 'For the first time in my life, no authority could tell me what to believe.']],
  answer: [QS.exist, '“Show me the evidence. A laser through a strand of hair: one photon at a time, and still it draws a wave.”', 'Science told me how the universe works, but not why there is something rather than nothing. The light’s dual nature terrified me.'],
  setup(s) {
    s.holes = [{ x: 420, y: 1350 }, { x: 880, y: 2550 }, { x: 470, y: 3600 }];
    s.deco = []; const kinds = ['atom', 'eq', 'planet', 'eq', 'atom', 'galaxy', 'eq', 'planet'];
    for (let y = 300, k = 0; y < 3900; y += 240, k++) s.deco.push({ kind: kinds[k % kinds.length], x: k % 2 ? 110 + R() * 200 : 970 + R() * 200, y, e: EQS[k % EQS.length], c: k });
    s.fr = 0;
  },
  autoAdj(tx) { for (const h of st.holes) { const dy = h.y - st.y; if (dy > -80 && dy < 650 && Math.abs(h.x - tx) < 260) tx = h.x > 640 ? h.x - 330 : h.x + 330; } return tx; },
  step(dt, t) {
    for (const h of st.holes) {
      const dx = h.x - st.x, dy = h.y - (st.y - 55), d = Math.hypot(dx, dy);
      if (d < 430) { const f = 2.4e6 / (d * d + 4000); st.vx += dx / d * f * dt; st.vy += dy / d * f * dt * .4; }
      if (d < 44) { st.flash = 1; st.x = clamp(h.x + (dx > 0 ? -300 : 300), 60, W - 60); st.y = h.y + 140; st.vx = 0; Snd.tone(55, .2, 1.2, 'sawtooth', .5); st.pop = { q: 'event horizon. spat back out.', t: 0 }; }
    }
  },
  bg(t, cam) {
    sky('#01020a', '#050b1c'); stars(.8, t);
    galaxy(300, 200 - (cam * .04) % 300 + 100, t, 1.2); galaxy(1000, 520 - (cam * .03) % 300, t, .8);
    glowCircle(900, 300, 380, 'rgba(120,60,200,.12)'); glowCircle(300, 560, 300, 'rgba(40,140,200,.12)');
  },
  world_draw(t, cam) {
    for (const d of st.deco) {
      const sy = d.y - cam; if (!inView(sy, 160)) continue;
      if (d.kind === 'atom') atom(d.x, sy, t, 1); else if (d.kind === 'eq') txt(d.e, d.x, sy, { font: F.mono, size: 26, color: '#9fefff', alpha: .75, glow: 10, glowColor: '#6fe3ff' });
      else if (d.kind === 'planet') planet(d.x, sy, 30 + d.c % 3 * 12, d.c % 2 ? '#ffd6a0' : '#a0e0ff', d.c % 2 ? '#8a4a20' : '#204a8a', d.c % 3 === 0);
      else galaxy(d.x, sy, t, .5);
    }
    for (const h of st.holes) { const sy = h.y - cam; if (inView(sy, 260)) blackhole(h.x, sy, t); }
  },
  platform(sy, t, a) {
    ctx.fillStyle = '#061018'; ctx.fillRect(0, sy, W, H); ctx.fillStyle = '#0f2a3a'; ctx.fillRect(0, sy, W, 6);
    // the lab: laser → hair → wall with fringes
    ctx.fillStyle = '#123040'; ctx.fillRect(560, sy - 40, 70, 24); ctx.fillStyle = C.shadow; ctx.fillRect(628, sy - 32, 6, 8);
    ctx.strokeStyle = 'rgba(255,90,90,.7)'; ctx.lineWidth = 2; ctx.shadowColor = C.shadow; ctx.shadowBlur = 10; ctx.beginPath(); ctx.moveTo(634, sy - 28); ctx.lineTo(820, sy - 28); ctx.stroke(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#b9a58a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(820, sy - 80); ctx.lineTo(820, sy - 10); ctx.stroke();
    ctx.fillStyle = '#0a1a22'; ctx.fillRect(1120, sy - 330, 24, 320);
    for (let k = -14; k <= 14; k++) { const u = k * 10, env = k === 0 ? 1 : Math.pow(Math.sin(u * .0125) / (u * .0125), 2), I = Math.pow(Math.cos(u * .072 * 1.4), 2) * env; ctx.fillStyle = C.shadow; ctx.globalAlpha = I * a; ctx.fillRect(1116, sy - 170 + u - 3, 32, 6); }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,90,90,.15)'; ctx.beginPath(); ctx.moveTo(820, sy - 28); ctx.lineTo(1120, sy - 320); ctx.moveTo(820, sy - 28); ctx.lineTo(1120, sy - 20); ctx.stroke();
    txt('A STRAND OF MY HAIR', 820, sy + 26, { font: F.mono, size: 13, color: '#9fefff', alpha: .7, spacing: 2 });
    txt('BEDROOM WALL', 1132, sy - 350, { font: F.mono, size: 13, color: '#9fefff', alpha: .7, spacing: 2 });
    atom(240, sy - 160, t, 1.4);
  },
});

/* ---------- World IV: Nihilism (no floor, no guardian) ---------- */
const Nihil = Descent({
  world: 4, pal: PAL.nihil, card: { n: 'WORLD IV', title: 'Nihilism', sub: 'the abyss' },
  len: 4000, fall: 250, root: 36.7, col: C.violet, rim: C.violet, qbell: 147, wind: .1, windF: 160, float: true, crumble: true,
  hint: 'STEER  ←  →    ·    CATCH THE QUESTIONS (IF YOU CAN)',
  q: [QS.exist, QS.meaning, QS.who],
  intro: ['World four: Nihilism. The abyss.'],
  lines: [[.28, '“If you gaze long into an abyss, the abyss also gazes into you.” (Nietzsche)'], [.58, 'Every solution had a price. Uranium for clean energy, and I recalled Chernobyl and Hiroshima.']],
  answer: ['My question changed from “What is the ultimate truth?” to “What if there is none?”', 'Yet Elman showed me Nietzsche’s denial of the ego is close to the Buddha’s non-self. The abyss was not so far from the temple.', 'And Aho showed me that nihilism is not a place to end. It is a crisis to live through.'],
  setup(s) {
    s.relics = []; const kinds = ['om', 'wheel', 'atom', 'trishul', 'eq', 'lotus'];
    for (let y = 500, k = 0; y < 3700; y += 330, k++) s.relics.push({ k: kinds[k % kinds.length], x: k % 2 ? 180 + R() * 200 : 900 + R() * 200, y, vy: 40 + R() * 30 });
    s.dust = Array.from({ length: 60 }, () => [R() * W, R() * H, R() * 1.5 + .5]);
  },
  step(dt) { for (const r of st.relics) r.y -= r.vy * dt; },
  light(x, y, t) {
    const p = clamp(st.y / 4000, 0, 1); st.light = 1 - .75 * p;
    const g = ctx.createRadialGradient(x, y, 10, x, y, 700); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(clamp(.12 + .4 * st.light, 0, 1), 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,.97)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    glowCircle(x, y, 60 + 60 * st.light, 'rgba(143,149,255,.25)');
  },
  bg(t, cam) {
    sky('#05040c', '#000'); ctx.fillStyle = '#8f95ff';
    for (const [x, y, s] of st.dust) { const yy = ((y - cam * .2 - t * 20) % H + H) % H; ctx.globalAlpha = .25; ctx.fillRect(x, yy, s, s); }
    ctx.globalAlpha = 1;
  },
  front() { if (st.land) { const a = smooth((st.landT - .5) / 2); txt('What if there is none?', 640, 150, { italic: true, size: 56, color: C.cream, alpha: a, glow: 24, glowColor: C.violet }); } },
  world_draw(t, cam) {
    for (const r of st.relics) {
      const sy = r.y - cam; if (!inView(sy, 120)) continue;
      ctx.save(); ctx.globalAlpha = .35;
      if (r.k === 'om') txt('ॐ', r.x, sy, { font: F.deva, size: 60, color: '#9a9ab0' });
      else if (r.k === 'wheel') { ctx.strokeStyle = '#9a9ab0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(r.x, sy, 28, 0, TAU); ctx.stroke(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + t * .2; ctx.beginPath(); ctx.moveTo(r.x, sy); ctx.lineTo(r.x + Math.cos(a) * 28, sy + Math.sin(a) * 28); ctx.stroke(); } }
      else if (r.k === 'atom') atom(r.x, sy, t * .3, .9);
      else if (r.k === 'trishul') trishul(r.x, sy, t, .7);
      else if (r.k === 'lotus') lotus(r.x, sy, .8);
      else txt('E = mc²', r.x, sy, { font: F.mono, size: 26, color: '#9a9ab0' });
      ctx.restore();
    }
  },
});

/* ---------- VI. Sisyphus ---------- */
const SA = [110, 650], SB = [1010, 250], SLEN = Math.hypot(SB[0] - SA[0], SB[1] - SA[1]);
const SD = [(SB[0] - SA[0]) / SLEN, (SB[1] - SA[1]) / SLEN], SN = [SD[1], -SD[0]];
const spos = p => [SA[0] + (SB[0] - SA[0]) * p, SA[1] + (SB[1] - SA[1]) * p];
const Sisy = {
  card: { n: 'WORLD V', title: 'Absurdism', sub: 'Sisyphus · climbing out of the abyss' }, pal: PAL.sisy, w: 5, tunnel: 'fall', noDepth: true,
  get hint() { return st.mode === 'push' ? 'HOLD  →  OR  SPACE  TO PUSH' : ''; },
  init() {
    st = { p: 0, fp: -.085, mode: 'push', n: 1, rv: 0, ph: 0, smile: false, glow: 0, f: {}, wait: 0, drop: 1 };
    depthP = 5; Snd.mood(43.65);
    Cap.say('World five: Absurdism. At the bottom of the abyss, a mountain and a boulder: Camus’s Sisyphus.');
  },
  auto() { auto.right = st.mode === 'push' && !st.drop ? 1 : 0; },
  update(dt, t) {
    const f = st.f;
    if (st.drop > 0) { st.drop = Math.max(0, st.drop - dt / 1.1); if (!st.drop) Snd.tone(70, .2, .8, 'triangle', .6); return; }
    if (st.mode === 'push') {
      if (In.right() || In.act()) { st.p += dt * .19 * (1 - .35 * st.p); st.ph += dt * 6; }
      st.fp = st.p - .085;
      if (st.p >= .9) { st.mode = 'roll'; st.rv = 0; st.wait = 0; Snd.tone(70, .2, 1.6, 'triangle', .5); Snd.noise(.1, 200); }
    } else if (st.mode === 'roll') {
      st.wait += dt; if (st.wait > .5) { st.rv += dt * .55; st.p = Math.max(0, st.p - st.rv * dt); }
      if (st.p <= 0) { st.mode = 'walk'; Snd.noise(0); if (st.n === 2) { st.smile = true; Snd.bell(261.6, .22, 6); } }
    } else if (st.mode === 'walk') {
      st.fp -= dt * .27; st.ph += dt * 6;
      if (st.fp <= -.085) { st.fp = -.085; st.mode = 'push'; st.n++; }
    }
    if (st.smile) st.glow = Math.min(1, st.glow + dt * .3);
    if (!f.a && st.n === 2 && st.mode === 'push') { f.a = 1; Cap.say('So I pushed. Every solution has a price, and every time, the boulder rolls back.'); }
    if (!f.b && st.smile) { f.b = 1; Cap.say('“The struggle itself towards the heights is enough to fill a man’s heart. One must imagine Sisyphus happy.” (Camus)'); }
    if (!f.c && st.n === 3 && st.mode === 'push' && st.p > .15) { f.c = 1; Cap.say('Why do we exist? Absurdism’s answer: maybe for no reason at all. Neither escape nor hope, but full commitment to the struggle itself.'); }
    if (f.c && Cap.idle()) next();
  },
  draw(t) {
    sky('#03050f', '#0b1024'); stars(.35 + .65 * st.glow, t);
    glowCircle(640, 760, 600 * st.glow + 1, 'rgba(240,160,64,.22)', st.glow);
    ridge(470, 60, 6.1, '#060a18');
    ctx.fillStyle = '#060d0a'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, SA[1] + SA[0] * -SD[1] / SD[0]); ctx.lineTo(SB[0], SB[1]); ctx.lineTo(W, SB[1]); ctx.lineTo(W, H); ctx.fill();
    ctx.strokeStyle = C.green2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, SA[1] + SA[0] * -SD[1] / SD[0]); ctx.lineTo(SB[0], SB[1]); ctx.lineTo(W, SB[1]); ctx.stroke();
    txt('out of the abyss ↑', SB[0] + 130, SB[1] - 30, { italic: true, size: 22, color: C.cream, alpha: .55 });
    // boulder
    const [bx0, by0] = spos(st.p), br = 50, bx = bx0 + SN[0] * br, by = by0 + SN[1] * br, rot = st.p * SLEN / br;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
    const g = ctx.createRadialGradient(-15, -15, 5, 0, 0, br); g.addColorStop(0, '#5d6b63'); g.addColorStop(1, '#1b231f');
    ctx.fillStyle = g; ctx.shadowColor = C.green; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(0, 0, br, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#0c120f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-20, -30); ctx.lineTo(0, -5); ctx.lineTo(25, -10); ctx.moveTo(0, -5); ctx.lineTo(-8, 30); ctx.stroke();
    ctx.restore();
    // figure
    const [fx, fy] = spos(st.fp);
    const walking = st.mode === 'walk';
    const J = st.drop ? fallPose(t) : st.mode === 'push' ? pushPose(st.ph, .9) : walkPose(st.ph, walking ? 1 : 0);
    drawFigure(fx + st.drop * 300, fy - Math.pow(st.drop, 2) * 760, 1.15, J, { flip: walking, smile: st.smile, rim: st.smile ? C.amber : C.green, glow: 10 + 16 * st.glow });
    txt(`attempt ${st.n}`, 40, 60, { font: F.mono, size: 18, color: C.green, align: 'left' });
  },
};

/* ---------- VII. The Temple and the Laboratory ---------- */
const Temple = {
  card: { n: 'WORLD VI', title: 'The Temple and the Laboratory', sub: 'rising back to the surface' }, pal: PAL.temple, w: 0, tunnel: 'rise', noDepth: true,
  hint: 'HOLD  SPACE  TO SIT WITH BOTH',
  init() {
    st = { m: 0, f: {}, rise: 1 };
    Snd.mood(55);
    depthP = 0; Cap.say('Five worlds gave five different answers. But they all began from the same truth: people suffer, everything changes, the ego is limited.');
  },
  auto(t) { auto.act = t > 2 ? 1 : 0; },
  update(dt) {
    st.rise = Math.max(0, st.rise - dt / 1.4);
    if (In.act()) st.m = Math.min(1, st.m + dt * .075); else st.m = Math.max(0, st.m - dt * .03);
    const f = st.f;
    if (!f.a && st.m > .25) { f.a = 1; Cap.say('The scientist and the meditator in me share one motivation: refusing to believe an answer merely because it came from an authority.'); }
    if (!f.b && st.m > .55) { f.b = 1; Cap.say('I am no longer seeking the temple and the laboratory to give me the same answer.'); }
    if (!f.c && st.m >= 1 && Cap.idle()) { f.c = 1; Snd.bell(130.8, .3, 7); Snd.bell(196, .2, 7); Cap.say('I can be in both.'); }
    if (f.c && Cap.idle()) next();
  },
  draw(t) {
    const m = st.m;
    sky('#010402', '#04120a'); stars(.5, t); binaryRain(t, .05 + .08 * m);
    halfMoon(640, 210, 120, t, .45 + .55 * m);
    ridge(500, 60, 2.9, '#03100a');
    glowCircle(330, 420, 260, 'rgba(240,160,64,.5)', m);
    glowCircle(950, 420, 260, 'rgba(61,255,138,.45)', m);
    temple(330, 520, 1, '#0a0703', C.amber, 6 + 30 * m);
    lab(950, 520, 1.05, '#03100a', C.green, 6 + 30 * m, t);
    txt('THE TEMPLE', 330, 560, { font: F.title, size: 15, color: C.amber, spacing: 4, alpha: .4 + .6 * m });
    txt('THE LABORATORY', 950, 560, { font: F.title, size: 15, color: C.green, spacing: 4, alpha: .4 + .6 * m });
    ctx.fillStyle = '#010603'; ctx.beginPath(); ctx.ellipse(640, 535, 110, 26, 0, Math.PI, 0); ctx.fill();
    glowCircle(640, 470, 90 + 120 * m, `rgba(243,236,216,${.08 + .25 * m})`);
    drawFigure(640, 518 + Math.pow(st.rise, 2) * 420, 1.2, sitPose(Math.sin(t * 1.1) * m), { glow: 12 + 20 * m, rim: m > .5 ? C.cream : C.green });
    if (st.f.c) txt('10101110110101', 640, 600, { font: F.title, size: 18, color: C.green, spacing: 4, glow: 10, alpha: .8 });
  },
};

/* ---------- End ---------- */
const WORKS = [
  'Aho, K. (2023). Existentialism. Stanford Encyclopedia of Philosophy.',
  'Camus, A. (1991). The Myth of Sisyphus (J. O’Brien, Trans.). Vintage. (Orig. 1942)',
  'Dasgupta, S. (1922). A History of Indian Philosophy (Vol. 1). Cambridge Univ. Press.',
  'Elman, B. A. (1983). Nietzsche and Buddhism. Journal of the History of Ideas, 44(4).',
  'Siderits, M. (2023). Buddha. Stanford Encyclopedia of Philosophy.',
];
const End = {
  init() { st = {}; Snd.mood(55); },
  auto() { },
  update(dt, t) {
    if (t > 9 && actPressed) go(0);
    if (RECORD && t > 15 && !st.stopped) { st.stopped = 1; stopRecording(); }
  },
  draw(t) {
    sky('#010302', '#020a06'); stars(.4, t); binaryRain(t, .05);
    const a = k => smooth((t - k) / 1.2);
    para('“Whatever I may discover, I think the wonder of the question will last longer than any answer.”', 640, 110, 900, { italic: true, size: 34, color: C.cream, alpha: a(.3), lh: 44 });
    txt('INTO THE ABYSS', 640, 240, { font: F.title, size: 40, color: C.green, spacing: 10, glow: 18, alpha: a(2.5) });
    txt('the nihilist who never left the temple', 640, 278, { italic: true, size: 22, color: C.cream, alpha: a(2.8) * .85 });
    txt('a game by Aamod Paudel', 640, 312, { font: F.mono, size: 15, color: C.green2, alpha: a(3), spacing: 1 });
    txt('For my mother and my father, for a home where no question was considered rude.', 640, 358, { italic: true, size: 24, color: C.amber, alpha: a(4.5) });
    txt('WORKS CITED', 640, 415, { font: F.title, size: 14, color: C.green, spacing: 4, alpha: a(6) });
    WORKS.forEach((w, i) => txt(w, 640, 448 + i * 28, { font: F.mono, size: 15, color: C.text, alpha: a(6.3 + i * .3) * .8 }));
    if (t > 9) txt('PRESS SPACE TO BEGIN AGAIN', 640, 670, { font: F.mono, size: 15, color: C.text, alpha: .3 + .3 * Math.sin(t * 3), spacing: 3 });
  },
};

const SCENES = [Title, Belbas, Hindu, Buddh, Sci, Nihil, Sisy, Temple, End];

/* ================= SCENE MANAGER ================= */
let idx = 0, cur = null, curT = 0, trans = null, fadeA = 1;
function go(i) {
  if (trans) return;
  const a = cur, b = SCENES[i];
  // moving forward from one world into the next: fall (or rise) through a tunnel instead of cutting to black
  if (a && a.pal && b.pal && b.tunnel && i === idx + 1) {
    trans = { stage: 'xout', t: 0, T: 0, to: i, from: a.pal, dest: b.pal, dir: b.tunnel === 'rise' ? -1 : 1, w0: a.w, w1: b.w };
    fadeA = 0; Snd.noise(.14, b.tunnel === 'rise' ? 900 : 300); Snd.bell(146.8, .2, 5);
    return;
  }
  trans = { stage: 'out', t: 0, to: i };
}
function enter(i) { idx = i; cur = SCENES[i]; curT = 0; Cap.clear(); R = rng(100 + i); st = {}; cur.init(); }
const XF = .8, TUN = 3.2; // crossfade and tunnel durations (s)
function updateTrans(dt) {
  if (!trans) { fadeA = Math.max(0, fadeA - dt / .9); return; }
  trans.t += dt; trans.T = (trans.T || 0) + dt;
  if (trans.stage === 'xout' && trans.t >= XF) { trans.stage = 'tunnel'; trans.t = 0; }
  else if (trans.stage === 'tunnel' && trans.t >= TUN) { const tr = trans; enter(tr.to); trans = tr; trans.stage = 'xin'; trans.t = 0; fadeA = 0; }
  else if (trans.stage === 'xin' && trans.t >= XF) { trans = null; return; }
  if (trans.dir) {
    const b = smooth((trans.T - XF * .5) / (TUN + XF));
    depthP = lerp(trans.w0, trans.w1, b);
    return;
  }
  if (trans.stage === 'out') {
    fadeA = Math.min(1, trans.t / .8);
    if (trans.t >= .9) { const s = SCENES[trans.to]; if (s.card) { trans.stage = 'card'; trans.t = 0; Snd.bell(146.8, .22, 5); } else { enter(trans.to); trans = null; } }
  } else if (trans.stage === 'card' && trans.t >= 3.4) { enter(trans.to); trans = null; }
}
function drawCard(t) {
  const s = SCENES[trans.to].card, a = Math.min(smooth(t / .8), smooth((3.4 - t) / .6));
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); binaryRain(t + 50, .06);
  txt(s.n, 640, 290, { font: F.title, size: 18, color: C.green, spacing: 8, alpha: a });
  txt(s.title, 640, 350, { size: 58, color: C.cream, alpha: a, glow: 10, glowColor: C.green });
  txt(s.sub, 640, 410, { font: F.mono, size: 18, color: C.green2, alpha: a, spacing: 2 });
}
// the tunnel between worlds: one world's colours bleed into the next while the same questions drift past
const TQ = Object.values(QS);
function drawTunnel(alpha) {
  const tr = trans, T = tr.T, dir = tr.dir, b = smooth((T - XF * .5) / (TUN + XF));
  const top = mixC(tr.from.top, tr.dest.top, b), bot = mixC(tr.from.bot, tr.dest.bot, b), acc = mixC(tr.from.acc, tr.dest.acc, b);
  ctx.save(); ctx.globalAlpha = alpha;
  sky(top, bot);
  // shaft rings rushing past
  const vy = dir > 0 ? 460 : 260;
  ctx.lineWidth = 2;
  for (let k = 0; k < 12; k++) {
    const s = ((k / 12 + T * .55) % 1), r = s * s * 1100;
    ctx.strokeStyle = rgba(k % 2 ? tr.from.acc : tr.dest.acc, .5 * s * (1 - s) * (k % 2 ? 1 - b : b) * 2 + .05);
    ctx.beginPath(); ctx.ellipse(640, vy, r, r * .45, 0, 0, TAU); ctx.stroke();
  }
  // speed streaks
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const sx = (i * 197.3) % W, sp = 700 + (i * 53) % 600, len = 40 + (i * 37) % 140;
    const yy = ((((i * 131) % (H + 300)) - T * sp * dir) % (H + 300) + H + 300) % (H + 300) - 150;
    const c = i % 3 === 0 ? tr.from.acc : i % 3 === 1 ? tr.dest.acc : '#ffffff';
    ctx.strokeStyle = rgba(c, .1 + .25 * ((i * 7) % 10) / 10); ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath(); ctx.moveTo(sx, yy); ctx.lineTo(sx, yy + len); ctx.stroke();
  }
  ctx.restore();
  // the same questions, following you down
  TQ.forEach((q, i) => {
    const x = 180 + ((i * 263) % 920), yy = (((i * 170 + 80) - T * (150 + i * 25) * dir) % (H + 200) + H + 200) % (H + 200) - 100;
    txt(q, x, yy, { italic: true, size: 24, color: C.cream, alpha: .28, glow: 10, glowColor: acc });
  });
  glowCircle(640, vy, 260, rgba(acc, .35));
  // you
  const wob = 1 - smooth((T - TUN) / (XF * 2));
  const fx = 640 + Math.sin(T * 1.4) * 40 * wob, fy = (dir > 0 ? 300 : 430) + Math.sin(T * 2.1) * 10 * wob;
  if (tr.stage !== 'xin') { // on arrival the world's own figure takes over
    glowCircle(fx, fy - 55, 90, rgba(acc, .3));
    drawFigure(fx, fy, 1, fallPose(T), { rim: acc, glow: 16 });
  }
  // world title
  if (tr.stage === 'tunnel' || tr.stage === 'xout') {
    const t = tr.stage === 'tunnel' ? tr.t : 0, s = SCENES[tr.to].card, a = Math.min(smooth(t / .7), smooth((TUN - t) / .6));
    const y0 = dir > 0 ? 470 : 130;
    txt(s.n, 640, y0, { font: F.title, size: 18, color: tr.dest.acc, spacing: 8, alpha: a, glow: 10 });
    txt(s.title, 640, y0 + 58, { size: 58, color: C.cream, alpha: a, glow: 14, glowColor: tr.dest.acc });
    txt(s.sub, 640, y0 + 112, { font: F.mono, size: 18, color: C.text, alpha: a * .85, spacing: 2 });
  }
  ctx.restore();
  ctx.save(); ctx.globalAlpha = alpha; drawDepth(); ctx.restore();
}
const DEPTH_L =['SURFACE', 'HINDUISM', 'BUDDHISM', 'SCIENCE', 'NIHILISM', 'THE ABYSS'];
function drawDepth() {
  if (depthP < 0) return; const y0 = 150, y1 = 570, yy = i => lerp(y0, y1, i / 5);
  ctx.strokeStyle = 'rgba(230,245,234,.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(34, y0); ctx.lineTo(34, y1); ctx.stroke();
  DEPTH_L.forEach((l, i) => { const on = Math.floor(depthP) === i; ctx.fillStyle = on ? C.green : 'rgba(230,245,234,.35)'; ctx.fillRect(30, yy(i) - 1, 9, 2); txt(l, 46, yy(i), { font: F.mono, size: 11, align: 'left', color: on ? C.green : C.text, alpha: on ? .95 : .35, spacing: 1 }); });
  const my = yy(clamp(depthP, 0, 5)); glowCircle(34, my, 16, 'rgba(61,255,138,.9)'); ctx.fillStyle = '#eafff1'; ctx.beginPath(); ctx.arc(34, my, 4, 0, TAU); ctx.fill();
  txt('DEPTH', 34, y0 - 20, { font: F.mono, size: 11, color: C.text, alpha: .5, spacing: 2 });
}
function drawHUD() {
  if (!cur || !cur.card) return;
  if (!cur.noDepth) drawDepth();
  txt(`${cur.card.n} · ${cur.card.title.toUpperCase()}`, W - 30, 28, { font: F.mono, size: 13, color: C.green2, align: 'right', spacing: 2, alpha: .8 });
  const h = cur.hint; if (h) txt(h, W - 30, 50, { font: F.mono, size: 14, color: C.text, align: 'right', spacing: 2, alpha: .55 });
}

let last = performance.now(), fpsS = 60;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; fpsS = lerp(fpsS, 1 / Math.max(dt, .001), .05);
  for (const k in auto) auto[k] = 0; auto.tx = auto.ty = null;
  const live = !trans || trans.stage === 'xout' || trans.stage === 'xin'; // scenes keep moving while they blend into the tunnel
  if (DEMO && cur && live && cur.auto) cur.auto(curT);
  const a = !!In.act(); actPressed = a && !actPrev; actPrev = a;
  if (cur && live) { curT += dt; cur.update(dt, curT); Cap.update(dt); }
  updateTrans(dt);
  if (trans && trans.stage === 'card') drawCard(trans.t);
  else if (trans && trans.stage === 'tunnel') drawTunnel(1);
  else if (cur) {
    ctx.save(); cur.draw(curT); ctx.restore();
    drawHUD(); Cap.draw();
    if (trans && trans.stage === 'xout') drawTunnel(smooth(trans.t / XF));
    if (trans && trans.stage === 'xin') drawTunnel(1 - smooth(trans.t / XF));
    if (fadeA > 0) { ctx.fillStyle = `rgba(0,0,0,${fadeA})`; ctx.fillRect(0, 0, W, H); }
  }
  if (DEBUG) txt(`${fpsS.toFixed(0)} fps · scene ${idx} · t ${curT.toFixed(1)}`, 10, 14, { font: F.mono, size: 12, color: '#fff', align: 'left' });
  requestAnimationFrame(frame);
}

/* ================= RECORDING (used to make the presentation video) ================= */
let rec = null, vtrack = null;
function startRecording() {
  const stream = cv.captureStream(30);
  if (Snd.rec) Snd.rec.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
  const mime = ['video/webm;codecs=vp8,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 });
  let chain = Promise.resolve();
  rec.ondataavailable = e => {
    if (!e.data.size) return;
    chain = chain.then(() => new Promise(res => { const fr = new FileReader(); fr.onload = async () => { const r = fr.result, b64 = r.slice(r.indexOf('base64,') + 7); if (window.saveChunk) for (let i = 0; i < b64.length; i += 200000) await window.saveChunk(b64.slice(i, i + 200000)); res(); }; fr.readAsDataURL(e.data); }));
  };
  rec.onstop = () => { chain.then(() => { window.recDone = true; if (window.onRecDone) window.onRecDone(); }); };
  rec.start(1000);
}
function stopRecording() { if (rec && rec.state !== 'inactive') rec.stop(); }

/* ================= BOOT ================= */
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
  const start = clamp(parseInt(P.get('ch') || '0', 10) || 0, 0, SCENES.length - 1);
  if (RECORD) { Snd.unlock(); startRecording(); }
  enter(start);
  requestAnimationFrame(t => { last = t; frame(t); });
});
