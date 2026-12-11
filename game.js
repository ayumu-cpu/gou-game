'use strict';
/*
 * ゴウの黒チャリ大作戦 〜フィクションのコメディゲーム〜
 * 外部素材なし。絵は Canvas の図形、音は WebAudio で作っている。
 */

// ============================================================
// 基本
// ============================================================
const W = 960, H = 540;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const stage = document.getElementById('stage');
const overlay = document.getElementById('overlay');
const muteBtn = document.getElementById('mute');
const FONT = '"Hiragino Maru Gothic ProN","Hiragino Sans","Yu Gothic","Meiryo",sans-serif';

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const r = stage.getBoundingClientRect();
  stage.style.fontSize = Math.max(9, r.width / 960 * 16) + 'px';
}
window.addEventListener('resize', fitCanvas);
window.addEventListener('orientationchange', () => setTimeout(fitCanvas, 200));

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ============================================================
// 音（WebAudio で合成）
// ============================================================
const Sound = {
  ac: null, muted: false, nb: null,
  init() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ac = new AC();
    }
    if (this.ac && this.ac.state === 'suspended') this.ac.resume();
  },
  tone(freq, dur, type = 'square', vol = 0.12, slideTo = null, delay = 0) {
    if (this.muted || !this.ac) return;
    const t = this.ac.currentTime + delay;
    const o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ac.destination);
    o.start(t); o.stop(t + dur + 0.03);
  },
  noise(dur, vol = 0.06, freq = 3500) {
    if (this.muted || !this.ac) return;
    const c = this.ac;
    if (!this.nb) {
      const len = Math.floor(c.sampleRate * 0.5);
      this.nb = c.createBuffer(1, len, c.sampleRate);
      const d = this.nb.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(); s.buffer = this.nb;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.7;
    const g = c.createGain(); const t = c.currentTime;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(c.destination);
    s.start(t); s.stop(t + dur);
  },
  click() { this.tone(880, 0.06, 'square', 0.06); },
  spray() { this.noise(0.1, 0.05, 4200); },
  jump() { this.tone(420, 0.16, 'square', 0.08, 900); },
  jump2() { this.tone(600, 0.14, 'square', 0.07, 1300); },
  hit() { this.tone(300, 0.3, 'sawtooth', 0.12, 90); this.noise(0.15, 0.08, 800); },
  meow() { this.tone(900, 0.12, 'triangle', 0.08, 1300); this.tone(1300, 0.18, 'triangle', 0.07, 700, 0.1); },
  yum() { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.1, 'square', 0.06, null, i * 0.07)); },
  bell() { this.tone(2100, 0.25, 'sine', 0.08); this.tone(2100, 0.3, 'sine', 0.06, null, 0.15); },
  siren(hi) { this.tone(hi ? 880 : 660, 0.38, 'triangle', 0.03); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'square', 0.07, null, i * 0.11)); },
  lose() { [392, 370, 349, 262].forEach((f, i) => this.tone(f, i === 3 ? 0.7 : 0.28, 'sawtooth', 0.08, i === 3 ? 180 : null, i * 0.3)); },
  sorry() { this.tone(500, 0.2, 'triangle', 0.08, 380); this.tone(380, 0.35, 'triangle', 0.08, 300, 0.22); },
};

function toggleMute() {
  Sound.muted = !Sound.muted;
  muteBtn.textContent = Sound.muted ? '♪ OFF' : '♪ ON';
}
muteBtn.addEventListener('click', e => { e.stopPropagation(); Sound.init(); toggleMute(); muteBtn.blur(); });

// ============================================================
// 入力（キーボード・マウス・タッチ）
// ============================================================
const keys = {};
const pointer = { down: false, x: W / 2, y: H / 2 };
let mode = 'overlay';   // overlay | paint | run
let backdrop = 'title';

function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}

window.addEventListener('keydown', e => {
  Sound.init();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyM' && !e.repeat) { toggleMute(); return; }
  if (overlay.classList.contains('show')) {
    if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
      e.preventDefault();
      const p = overlay.querySelector('button.primary');
      if (p) p.click();
    }
    return;
  }
  keys[e.code] = true;
  if (mode === 'run' && !e.repeat && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW')) jump();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; pointer.down = false; });

canvas.addEventListener('pointerdown', e => {
  Sound.init();
  e.preventDefault();
  const p = toLogical(e);
  pointer.down = true; pointer.x = p.x; pointer.y = p.y;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 無視 */ }
  if (mode === 'paint') { paint.cx = p.x; paint.cy = p.y; paint.lastX = null; }
  if (mode === 'run') jump();
});
canvas.addEventListener('pointermove', e => {
  const p = toLogical(e);
  pointer.x = p.x; pointer.y = p.y;
  if (mode === 'paint' && (pointer.down || e.pointerType === 'mouse')) { paint.cx = p.x; paint.cy = p.y; }
});
const pUp = () => { pointer.down = false; };
canvas.addEventListener('pointerup', pUp);
canvas.addEventListener('pointercancel', pUp);
canvas.addEventListener('contextmenu', e => e.preventDefault());
// iPhone は「指を離したとき」でないと音が鳴り始めないことがあるので、ここでも準備する
window.addEventListener('touchend', () => Sound.init(), { passive: true });
window.addEventListener('click', () => Sound.init());

// ============================================================
// オーバーレイ（タイトル・説明・結果）
// ============================================================
function showOverlay(html, buttons, pos = 'center') {
  overlay.innerHTML = '';
  overlay.className = 'show' + (pos === 'center' ? '' : ' ' + pos);
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.innerHTML = html;
  const row = document.createElement('div');
  row.className = 'buttons';
  buttons.forEach(b => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = b.label;
    if (b.primary) el.classList.add('primary');
    let used = false;
    el.addEventListener('click', () => {
      if (used) return; used = true;
      Sound.init(); Sound.click();
      b.action();
    });
    row.appendChild(el);
  });
  panel.appendChild(row);
  overlay.appendChild(panel);
  mode = 'overlay';
  for (const k in keys) keys[k] = false;
  pointer.down = false;
}
function hideOverlay() { overlay.className = ''; overlay.innerHTML = ''; }

let reachedStage2 = false;

function goTitle() {
  backdrop = 'title';
  showOverlay(
    `<h1>ゴウの<span>黒チャリ</span>大作戦</h1>
     <p class="sub">〜 フィクションのコメディゲーム 〜</p>
     <p class="note">この物語はフィクションです。ゴウは架空のキャラクターです。<br>
     現実では、人の自転車は持ち主のもの。ぜったいに真似しないでね。</p>`,
    [{ label: 'はじめる', primary: true, action: goStory }, { label: '遊び方', action: goHowto }]
  );
}

function goHowto() {
  backdrop = 'howto';
  showOverlay(
    `<h2>遊び方</h2>
     <ul>
       <li><b>ステージ1　黒く塗れ！</b>　自転車の上をなぞって黒く塗る。
         マウスやタッチはドラッグ。キーボードは <kbd>←↑↓→</kbd> か <kbd>WASD</kbd> で動かし、<kbd>Space</kbd> を押している間だけ塗る。
         制限時間内に <b>80%</b> 塗ればクリア。</li>
       <li><b>ステージ2　にげろ！（でも…）</b>　自転車は自動で走る。
         <kbd>Space</kbd> / <kbd>↑</kbd> / <kbd>W</kbd> / タップでジャンプ。空中でもう一回ジャンプできる。
         3回ぶつかると、つかまる。おにぎりを取ると、パトカーが少し離れる。</li>
       <li><kbd>M</kbd> か右上のボタンで、音のオン・オフ。</li>
     </ul>
     <p class="note">※フィクションのコメディゲームです。登場するものはすべて架空です。</p>`,
    [{ label: 'もどる', primary: true, action: goTitle }]
  );
}

function goStory() {
  backdrop = 'story';
  Sound.bell();
  showOverlay(
    `<p>ある日。ゴウは、ピンクの自転車を手に入れた。<br>
     <span class="note">（どうやって？　…それは画面の外のお話。ここでは描きません）</span></p>
     <p><b>ゴウ「このままじゃバレる…。黒く塗れば、バレないはず！」</b></p>
     <p class="note">ナレーション「…バレます」</p>`,
    [{ label: 'ステージ1へ', primary: true, action: startPaint }],
    'top'
  );
}

// ============================================================
// 描画の小道具
// ============================================================
function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }
function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
function ellipse(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); }
function rrect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
function text(t, x, y, size, color = '#2b2233', align = 'center', strokeCol = '#fff', sw = 0) {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (sw) { ctx.lineJoin = 'round'; ctx.strokeStyle = strokeCol; ctx.lineWidth = sw; ctx.strokeText(t, x, y); }
  ctx.fillStyle = color; ctx.fillText(t, x, y);
}
function bubble(x, y, msg, size = 18, tail = 'down') {
  ctx.font = `bold ${size}px ${FONT}`;
  const w = ctx.measureText(msg).width + size * 1.2, h = size * 2;
  const bx = clamp(x - w / 2, 6, W - w - 6), by = y - h;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, bx, by, w, h, h / 2); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  if (tail === 'down') { ctx.moveTo(x - 8, by + h - 1); ctx.lineTo(x, by + h + 12); ctx.lineTo(x + 8, by + h - 1); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.fillRect(x - 6, by + h - 4, 12, 4);
  text(msg, bx + w / 2, by + h / 2 + 1, size);
}

// ---------- ゴウ（オリジナルの架空キャラクター） ----------
const SPOTS = [[-12, -8], [10, 10], [-4, 14], [14, -4], [-16, 6], [4, -14], [18, 8], [-8, 20], [0, 4], [-18, -2]];
function drawGouHead(c, x, y, o = {}) {
  c.save(); c.translate(x, y);
  c.lineWidth = 3; c.strokeStyle = '#3a2a20';
  // 顔
  c.fillStyle = '#ffd8ae'; circle(c, 0, 0, 26); c.fill(); c.stroke();
  // 耳
  circle(c, -26, 4, 6); c.fill(); c.stroke();
  // ニット帽
  c.fillStyle = '#35b37a';
  c.beginPath(); c.arc(0, -4, 27, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#25875a'; rrect(c, -29, -10, 58, 10, 4); c.fill(); c.stroke();
  c.fillStyle = '#fff'; circle(c, 0, -34, 7); c.fill(); c.stroke();
  // 目
  const e = o.expr || 'normal';
  c.fillStyle = '#2b2233';
  if (e === 'bow' || e === 'sad') {
    c.lineWidth = 2.5;
    c.beginPath(); c.arc(-9, 6, 4, Math.PI * 0.1, Math.PI * 0.9); c.stroke();
    c.beginPath(); c.arc(9, 6, 4, Math.PI * 0.1, Math.PI * 0.9); c.stroke();
  } else if (e === 'ouch') {
    c.lineWidth = 2.5;
    line(c, -13, 0, -5, 6); line(c, -13, 6, -5, 0); line(c, 5, 0, 13, 6); line(c, 5, 6, 13, 0);
  } else {
    circle(c, -9, 4, 3.5); c.fill(); circle(c, 9, 4, 3.5); c.fill();
    c.fillStyle = '#fff'; circle(c, -8, 3, 1.2); c.fill(); circle(c, 10, 3, 1.2); c.fill();
  }
  // ほっぺ
  c.fillStyle = 'rgba(255,110,130,0.5)'; ellipse(c, -15, 12, 5, 3); ellipse(c, 15, 12, 5, 3);
  // 口
  c.lineWidth = 2.5; c.strokeStyle = '#3a2a20';
  if (e === 'grin') { c.fillStyle = '#c0394b'; c.beginPath(); c.arc(0, 11, 8, 0, Math.PI); c.closePath(); c.fill(); c.stroke(); }
  else if (e === 'panic' || e === 'ouch') { c.fillStyle = '#c0394b'; ellipse(c, 0, 15, 5, 6); c.stroke(); }
  else if (e === 'sad' || e === 'bow') { c.beginPath(); c.arc(0, 19, 6, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
  else { c.beginPath(); c.arc(0, 11, 6, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); }
  // 汗
  if (o.sweat) {
    c.fillStyle = '#7fd0ff'; c.strokeStyle = '#2b6a9a'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(27, -12); c.quadraticCurveTo(35, 0, 27, 4); c.quadraticCurveTo(19, 0, 27, -12); c.fill(); c.stroke();
  }
  // ペンキが顔に（なぜか）
  const n = o.spots || 0;
  c.fillStyle = '#16161c';
  for (let i = 0; i < n && i < SPOTS.length; i++) { circle(c, SPOTS[i][0], SPOTS[i][1], 3 + (i % 3)); c.fill(); }
  c.restore();
}

function drawGou(c, x, y, s = 1, o = {}) { // y = 足元
  c.save(); c.translate(x, y); c.scale(s, s);
  c.lineCap = 'round';
  // 足
  c.strokeStyle = '#2d3a6b'; c.lineWidth = 11;
  line(c, -10, -42, -12, -4); line(c, 10, -42, 12, -4);
  c.fillStyle = '#3a3a44'; ellipse(c, -15, -2, 11, 5); ellipse(c, 15, -2, 11, 5);
  c.save();
  if (o.bow) { c.translate(0, -44); c.rotate(0.95); c.translate(0, 44); }
  // 体
  c.fillStyle = '#ff9a3c'; c.strokeStyle = '#3a2a20'; c.lineWidth = 3;
  rrect(c, -22, -92, 44, 54, 14); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.font = `bold 18px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('ゴ', 0, -66);
  // 腕
  c.strokeStyle = '#ff9a3c'; c.lineWidth = 10;
  if (o.bow) { line(c, -18, -84, -24, -50); line(c, 18, -84, 24, -50); }
  else if (o.can) { line(c, 18, -82, 38, -96); line(c, -18, -82, -30, -56); }
  else { line(c, -18, -82, -30, -56); line(c, 18, -82, 30, -56); }
  c.fillStyle = '#ffd8ae';
  if (o.can) {
    circle(c, 40, -98, 6); c.fill();
    // スプレー缶
    c.fillStyle = '#e8414b'; rrect(c, 34, -126, 14, 26, 3); c.fill(); c.stroke();
    c.fillStyle = '#ccc'; c.fillRect(37, -132, 8, 6);
  }
  drawGouHead(c, 0, -120, o);
  c.restore();
  c.restore();
}

// ---------- 自転車（走る用の小さい自転車） ----------
function drawBike(c, x, y, o = {}) { // x,y = 地面の接地点の中央
  const col = o.color || '#ff7eb6', r = 30, wy = y - r, rx = x - 48, fx = x + 48, ang = o.ang || 0;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  // 車輪
  [rx, fx].forEach(wx => {
    c.strokeStyle = o.tire || '#222'; c.lineWidth = 6; circle(c, wx, wy, r); c.stroke();
    c.strokeStyle = '#999'; c.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = ang + i * Math.PI / 4;
      line(c, wx + Math.cos(a) * r, wy + Math.sin(a) * r, wx - Math.cos(a) * r, wy - Math.sin(a) * r);
    }
    c.fillStyle = '#555'; circle(c, wx, wy, 4); c.fill();
  });
  const bb = { x: x - 6, y: wy + 4 }, seat = { x: x - 22, y: wy - 40 }, head = { x: x + 32, y: wy - 42 };
  c.strokeStyle = col; c.lineWidth = 7;
  c.beginPath();
  c.moveTo(rx, wy); c.lineTo(bb.x, bb.y); c.lineTo(seat.x, seat.y); c.lineTo(rx, wy);
  c.moveTo(bb.x, bb.y); c.lineTo(head.x, head.y); c.lineTo(seat.x, seat.y);
  c.moveTo(head.x, head.y); c.lineTo(fx, wy);
  c.stroke();
  if (o.blobs) { // まだら塗り
    c.fillStyle = '#16161c';
    [[rx + 20, wy - 8, 7], [bb.x - 10, bb.y - 20, 8], [head.x - 14, head.y + 6, 6], [fx - 8, wy - 16, 6]].forEach(b => { circle(c, b[0], b[1], b[2]); c.fill(); });
  }
  c.fillStyle = '#222'; ellipse(c, seat.x, seat.y - 4, 13, 4.5);
  c.strokeStyle = '#333'; c.lineWidth = 4;
  line(c, head.x, head.y, head.x + 4, head.y - 14); line(c, head.x + 4, head.y - 14, head.x + 18, head.y - 16);
  if (o.basket !== false) {
    c.fillStyle = col; c.strokeStyle = '#2b2233'; c.lineWidth = 2;
    rrect(c, head.x + 6, head.y - 6, 30, 20, 3); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.fillRect(head.x + 14, head.y + 1, 14, 7);
  }
  c.restore();
}

function drawLeg(c, hx, hy, p, col) {
  const kx = (hx + p.x) / 2 + 12, ky = (hy + p.y) / 2 - 8;
  c.strokeStyle = col; c.lineWidth = 9; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(hx, hy); c.lineTo(kx, ky); c.lineTo(p.x, p.y); c.stroke();
  c.fillStyle = '#3a3a44'; ellipse(c, p.x + 3, p.y, 8, 4);
}

function drawRider(c, x, y, o = {}) {
  const r = 30, wy = y - r, ang = o.ang || 0;
  const bb = { x: x - 6, y: wy + 4 }, seat = { x: x - 22, y: wy - 40 }, bar = { x: x + 46, y: wy - 58 };
  const pa = ang * 0.5;
  const p1 = { x: bb.x + Math.cos(pa) * 12, y: bb.y + Math.sin(pa) * 12 };
  const p2 = { x: bb.x - Math.cos(pa) * 12, y: bb.y - Math.sin(pa) * 12 };
  drawLeg(c, seat.x + 4, seat.y - 6, p2, '#232c55');
  drawBike(c, x, y, o);
  drawLeg(c, seat.x + 4, seat.y - 6, p1, '#2d3a6b');
  // 体（前のめり）
  const sh = { x: seat.x + 20, y: seat.y - 46 };
  c.strokeStyle = '#3a2a20'; c.lineWidth = 30; c.lineCap = 'round';
  line(c, seat.x + 2, seat.y - 10, sh.x, sh.y);
  c.strokeStyle = '#ff9a3c'; c.lineWidth = 24;
  line(c, seat.x + 2, seat.y - 10, sh.x, sh.y);
  c.strokeStyle = '#ff9a3c'; c.lineWidth = 9;
  line(c, sh.x, sh.y, bar.x - 2, bar.y + 2);
  c.fillStyle = '#ffd8ae'; circle(c, bar.x, bar.y + 1, 5); c.fill();
  drawGouHead(c, sh.x + 8, sh.y - 26, o);
}

// ---------- ほかの登場人物 ----------
function drawOwner(c, x, y, s = 1, o = {}) { // 自転車の持ち主（架空）
  c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = 'round';
  c.strokeStyle = '#4b3b2b'; c.lineWidth = 11; line(c, -9, -42, -10, -4); line(c, 9, -42, 10, -4);
  c.fillStyle = '#3a3a44'; ellipse(c, -13, -2, 10, 5); ellipse(c, 13, -2, 10, 5);
  c.fillStyle = '#8c6cd8'; c.strokeStyle = '#2b2233'; c.lineWidth = 3;
  rrect(c, -22, -94, 44, 56, 14); c.fill(); c.stroke();
  c.strokeStyle = '#8c6cd8'; c.lineWidth = 10;
  if (o.cross) { line(c, -18, -80, 12, -70); line(c, 18, -80, -12, -66); }
  else { line(c, -18, -84, -28, -56); line(c, 18, -84, 28, -56); }
  c.save(); c.translate(0, -122);
  c.lineWidth = 3; c.strokeStyle = '#2b2233';
  c.fillStyle = '#ffe0c2'; circle(c, 0, 0, 25); c.fill(); c.stroke();
  c.fillStyle = '#6b3f2a';
  c.beginPath(); c.arc(0, -3, 26, Math.PI * 1.05, Math.PI * 1.95); c.closePath(); c.fill(); c.stroke();
  circle(c, 0, -32, 10); c.fill(); c.stroke();
  c.fillStyle = '#2b2233';
  if (o.expr === 'hmm') { c.lineWidth = 3; line(c, -13, 2, -5, 4); line(c, 5, 4, 13, 2); line(c, -5, 14, 5, 14); }
  else { c.lineWidth = 2.5; c.beginPath(); c.arc(-8, 4, 4, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); c.beginPath(); c.arc(8, 4, 4, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); c.beginPath(); c.arc(0, 11, 6, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); }
  c.fillStyle = 'rgba(255,110,130,0.45)'; ellipse(c, -14, 11, 5, 3); ellipse(c, 14, 11, 5, 3);
  c.restore(); c.restore();
}

function drawOfficerHead(c, x, y, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.lineWidth = 3; c.strokeStyle = '#2b2233';
  c.fillStyle = '#ffdcb8'; circle(c, 0, 0, 22); c.fill(); c.stroke();
  c.fillStyle = '#26408b'; c.beginPath(); c.moveTo(-24, -8); c.lineTo(-20, -26); c.lineTo(20, -26); c.lineTo(24, -8); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#1a2b5e'; rrect(c, -26, -10, 52, 7, 3); c.fill(); c.stroke();
  c.fillStyle = '#ffd34d'; circle(c, 0, -18, 4); c.fill();
  c.fillStyle = '#2b2233'; circle(c, -8, 2, 3); c.fill(); circle(c, 8, 2, 3); c.fill();
  c.fillStyle = '#4a3326'; c.beginPath(); c.ellipse(-6, 11, 7, 3.5, 0.2, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(6, 11, 7, 3.5, -0.2, 0, Math.PI * 2); c.fill();
  c.restore();
}

function drawOfficer(c, x, y, s = 1, o = {}) {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = 'round';
  c.strokeStyle = '#1a2b5e'; c.lineWidth = 11; line(c, -9, -42, -10, -4); line(c, 9, -42, 10, -4);
  c.fillStyle = '#222'; ellipse(c, -13, -2, 10, 5); ellipse(c, 13, -2, 10, 5);
  c.fillStyle = '#26408b'; c.strokeStyle = '#2b2233'; c.lineWidth = 3;
  rrect(c, -23, -94, 46, 56, 12); c.fill(); c.stroke();
  c.strokeStyle = '#26408b'; c.lineWidth = 10;
  if (o.finger) { line(c, 18, -84, 34, -112); c.fillStyle = '#ffdcb8'; circle(c, 35, -115, 5); c.fill(); line(c, -18, -84, -26, -56); }
  else { line(c, -18, -84, -28, -56); line(c, 18, -84, 28, -56); }
  drawOfficerHead(c, 0, -118);
  c.restore();
}

function drawCat(c, x, y, s = 1, o = {}) { // y = 足元
  c.save(); c.translate(x, y); c.scale(o.flip ? -s : s, s);
  const col = o.color || '#f2a65a';
  c.lineWidth = 2.5; c.strokeStyle = '#2b2233'; c.fillStyle = col;
  c.beginPath(); c.moveTo(18, -12); c.quadraticCurveTo(36, -18, 30, -38); c.stroke();
  c.beginPath(); c.ellipse(4, -12, 20, 12, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  circle(c, -16, -24, 13); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-26, -30); c.lineTo(-24, -44); c.lineTo(-16, -35); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-12, -36); c.lineTo(-5, -44); c.lineTo(-5, -30); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#2b2233';
  if (o.surprised) { c.lineWidth = 2; circle(c, -20, -25, 3); c.stroke(); circle(c, -11, -25, 3); c.stroke(); }
  else { circle(c, -20, -25, 2); c.fill(); circle(c, -11, -25, 2); c.fill(); }
  c.lineWidth = 1.5; line(c, -15, -20, -18, -18); line(c, -15, -20, -12, -18);
  c.restore();
}

function drawPoliceCar(c, x, y, t) { // x=左端, y=地面
  c.save(); c.translate(x, y + Math.sin(t * 18) * 1.2);
  c.lineWidth = 3; c.strokeStyle = '#2b2233';
  // 車体
  c.fillStyle = '#f4f4f4'; rrect(c, 0, -62, 200, 38, 12); c.fill(); c.stroke();
  c.fillStyle = '#2b2b33'; rrect(c, 2, -40, 196, 18, 8); c.fill();
  c.fillStyle = '#f4f4f4';
  c.beginPath(); c.moveTo(40, -62); c.lineTo(62, -98); c.lineTo(150, -98); c.lineTo(176, -62); c.closePath(); c.fill(); c.stroke();
  // 窓
  c.fillStyle = '#bfe6ff'; c.beginPath(); c.moveTo(108, -66); c.lineTo(108, -92); c.lineTo(146, -92); c.lineTo(166, -66); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#bfe6ff'; c.beginPath(); c.moveTo(52, -66); c.lineTo(68, -92); c.lineTo(100, -92); c.lineTo(100, -66); c.closePath(); c.fill(); c.stroke();
  drawOfficerHead(c, 132, -76, 0.6);
  // ランプ
  const on = Math.floor(t * 6) % 2 === 0;
  c.fillStyle = on ? '#ff3344' : '#7a1820'; rrect(c, 88, -110, 18, 12, 3); c.fill(); c.stroke();
  c.fillStyle = on ? '#7a1820' : '#ff3344'; rrect(c, 108, -110, 18, 12, 3); c.fill(); c.stroke();
  if (on) { c.fillStyle = 'rgba(255,60,70,0.25)'; circle(c, 97, -104, 26); c.fill(); }
  c.fillStyle = '#2b2233'; c.font = `bold 13px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('おまわりさん', 100, -50);
  // タイヤ
  [44, 156].forEach(wx => { c.fillStyle = '#222'; circle(c, wx, -20, 20); c.fill(); c.fillStyle = '#aaa'; circle(c, wx, -20, 8); c.fill(); });
  c.restore();
}

function drawKoban(c, x, y) {
  c.save(); c.translate(x, y); c.lineWidth = 3; c.strokeStyle = '#2b2233';
  c.fillStyle = '#e9e1cf'; rrect(c, 0, -170, 190, 170, 6); c.fill(); c.stroke();
  c.fillStyle = '#8a6d4b'; c.beginPath(); c.moveTo(-14, -168); c.lineTo(95, -226); c.lineTo(204, -168); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#fff'; rrect(c, 40, -158, 110, 34, 6); c.fill(); c.stroke();
  c.fillStyle = '#2b2233'; c.font = `bold 24px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('こうばん', 95, -140);
  c.fillStyle = '#ff3344'; circle(c, 95, -196, 10); c.fill(); c.stroke();
  c.fillStyle = '#bfe6ff'; rrect(c, 60, -110, 70, 110, 4); c.fill(); c.stroke();
  c.restore();
}

// ---------- 背景 ----------
const BLD = [];
(function () {
  let x = 0;
  const cols = ['#b9c7e6', '#c9b9e6', '#aecfe0', '#d5c4b0', '#bcd6c0'];
  while (x < 1800) {
    const w = rand(80, 150), h = rand(120, 260);
    BLD.push({ x, w, h, col: pick(cols) });
    x += w + rand(10, 40);
  }
  BLD.total = x;
})();
const GROUND = 440;

function drawStreet(off, t = 0) {
  const g = ctx.createLinearGradient(0, 0, 0, GROUND);
  g.addColorStop(0, '#7cc7ff'); g.addColorStop(1, '#e6f6ff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, GROUND);
  ctx.fillStyle = '#fff3a8'; circle(ctx, 820, 80, 40); ctx.fill();
  // 雲
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 300 - off * 0.05 - t * 10) % 1200 + 1200) % 1200 - 120, cy = 60 + (i % 2) * 50;
    ellipse(ctx, cx, cy, 50, 18); ellipse(ctx, cx + 30, cy - 10, 34, 18); ellipse(ctx, cx - 30, cy - 4, 28, 14);
  }
  // ビル（遠景）
  const bo = (off * 0.25) % BLD.total;
  for (let k = 0; k < 2; k++) {
    for (const b of BLD) {
      const x = b.x - bo + k * BLD.total;
      if (x > W || x + b.w < 0) continue;
      ctx.fillStyle = b.col; ctx.fillRect(x, GROUND - 30 - b.h, b.w, b.h + 30);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let wy = GROUND - b.h; wy < GROUND - 50; wy += 30)
        for (let wx = x + 12; wx < x + b.w - 18; wx += 26) ctx.fillRect(wx, wy, 12, 16);
    }
  }
  // 植え込みと電柱（中景）
  const mo = off * 0.6;
  for (let i = -1; i < 7; i++) {
    const x = i * 180 - (mo % 180);
    ctx.fillStyle = '#5fbf6a'; ellipse(ctx, x + 60, GROUND - 14, 46, 22);
    ctx.fillStyle = '#7b6a5a'; ctx.fillRect(x + 140, GROUND - 190, 8, 190);
    ctx.fillRect(x + 124, GROUND - 176, 40, 5);
  }
  // 歩道と道路
  ctx.fillStyle = '#d9cdb8'; ctx.fillRect(0, GROUND - 6, W, 14);
  ctx.fillStyle = '#6d6a75'; ctx.fillRect(0, GROUND + 8, W, H - GROUND);
  ctx.fillStyle = '#f5f0e0';
  const lo = off % 80;
  for (let x = -lo; x < W; x += 80) ctx.fillRect(x, GROUND + 52, 44, 6);
}

let bgGarage = null;
function buildGarage() {
  bgGarage = mkCanvas(W, H);
  const c = bgGarage.getContext('2d');
  c.fillStyle = '#c86b4e'; c.fillRect(0, 0, W, 460);
  c.strokeStyle = 'rgba(80,30,20,0.35)'; c.lineWidth = 2;
  for (let y = 0; y < 460; y += 30) {
    line(c, 0, y, W, y);
    for (let x = (y / 30) % 2 ? 0 : 35; x < W; x += 70) line(c, x, y, x, y + 30);
  }
  c.fillStyle = '#8f8a80'; c.fillRect(0, 460, W, 80);
  c.fillStyle = '#e8e2d0'; // 新聞紙
  c.save(); c.translate(530, 470); c.rotate(-0.02);
  c.fillRect(-300, -10, 600, 40);
  c.fillStyle = '#b8b0a0';
  for (let i = 0; i < 12; i++) c.fillRect(-280 + i * 48, -2, 36, 4);
  c.restore();
  c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, 456, W, 6);
}

// ============================================================
// パーティクルとポップアップ文字
// ============================================================
const particles = [];
const popups = [];
function addPopup(t, x, y, color = '#e8414b', size = 28) { popups.push({ t, x, y, color, size, life: 1.1 }); }
function updateFx(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i]; p.life -= dt; p.y -= 40 * dt;
    if (p.life <= 0) popups.splice(i, 1);
  }
}
function drawFx() {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color; circle(ctx, p.x, p.y, p.r); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const p of popups) {
    ctx.globalAlpha = clamp(p.life * 2, 0, 1);
    text(p.t, p.x, p.y, p.size, p.color, 'center', '#fff', 6);
  }
  ctx.globalAlpha = 1;
}

// ============================================================
// ステージ1：黒く塗れ！
// ============================================================
const PX = 270, PY = 110, PW = 560, PH = 340;
const PAINT_TIME = 25, PAINT_GOAL = 0.8, BRUSH = 24, PAINT_COL = '#16161c';
const maskCv = mkCanvas(PW, PH), paintCv = mkCanvas(PW, PH), tmpCv = mkCanvas(PW, PH);
const maskCtx = maskCv.getContext('2d');
const paintCtx = paintCv.getContext('2d', { willReadFrequently: true });
const tmpCtx = tmpCv.getContext('2d');
let maskIdx = [];

function buildMask() {
  const m = maskCtx;
  m.clearRect(0, 0, PW, PH);
  m.strokeStyle = m.fillStyle = '#ff7eb6';
  m.lineCap = 'round'; m.lineJoin = 'round';
  [130, 430].forEach(wx => {
    m.lineWidth = 20; circle(m, wx, 240, 78); m.stroke();
    m.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4 + 0.2;
      line(m, wx + Math.cos(a) * 72, 240 + Math.sin(a) * 72, wx - Math.cos(a) * 72, 240 - Math.sin(a) * 72);
    }
    circle(m, wx, 240, 11); m.fill();
  });
  m.lineWidth = 18;
  m.beginPath();
  m.moveTo(130, 240); m.lineTo(265, 250); m.lineTo(235, 125); m.closePath();
  m.moveTo(265, 250); m.lineTo(390, 135); m.lineTo(235, 125);
  m.moveTo(390, 135); m.lineTo(430, 240);
  m.stroke();
  m.lineWidth = 12; line(m, 235, 125, 230, 110);
  m.beginPath(); m.ellipse(226, 104, 44, 14, 0, 0, Math.PI * 2); m.fill();
  m.beginPath(); m.moveTo(388, 132); m.lineTo(398, 82); m.lineTo(448, 76); m.stroke();
  rrect(m, 404, 90, 96, 62, 8); m.fill();
  circle(m, 265, 250, 22); m.fill();
  m.lineWidth = 10; line(m, 250, 274, 282, 228);

  const d = m.getImageData(0, 0, PW, PH).data;
  maskIdx = [];
  for (let y = 0; y < PH; y += 2)
    for (let x = 0; x < PW; x += 2) {
      const i = (y * PW + x) * 4 + 3;
      if (d[i] > 128) maskIdx.push(i);
    }
}

const paint = {};
function startPaint() {
  hideOverlay();
  mode = 'paint';
  Object.assign(paint, {
    time: PAINT_TIME, cov: 0, covT: 0, cx: PX + PW / 2, cy: PY + PH / 2, lastX: null, lastY: null,
    sprayT: 0, done: false, doneT: 0, success: false, keysUsed: false, bellT: 3,
  });
  paintCtx.clearRect(0, 0, PW, PH);
  particles.length = 0; popups.length = 0;
}

function dab(x, y) {
  const lx = x - PX, ly = y - PY;
  paintCtx.fillStyle = PAINT_COL;
  circle(paintCtx, lx, ly, BRUSH * rand(0.9, 1.15)); paintCtx.fill();
  if (Math.random() < 0.05) { // たれる
    const dx = lx + rand(-10, 10), len = rand(12, 34);
    paintCtx.fillRect(dx - 2, ly, 4, len);
    circle(paintCtx, dx, ly + len, 4); paintCtx.fill();
  }
}
function strokePaint(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / 8));
  for (let i = 1; i <= n; i++) dab(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
}
function computeCoverage() {
  const d = paintCtx.getImageData(0, 0, PW, PH).data;
  let n = 0;
  for (let k = 0; k < maskIdx.length; k++) if (d[maskIdx[k]] > 100) n++;
  return maskIdx.length ? n / maskIdx.length : 0;
}

function updatePaint(dt) {
  if (paint.done) {
    paint.doneT -= dt;
    if (paint.doneT <= 0) paintResult();
    return;
  }
  paint.time -= dt;
  let dx = 0, dy = 0;
  if (keys.ArrowLeft || keys.KeyA) dx--;
  if (keys.ArrowRight || keys.KeyD) dx++;
  if (keys.ArrowUp || keys.KeyW) dy--;
  if (keys.ArrowDown || keys.KeyS) dy++;
  if (dx || dy) {
    const l = Math.hypot(dx, dy);
    paint.cx = clamp(paint.cx + dx / l * 430 * dt, 0, W);
    paint.cy = clamp(paint.cy + dy / l * 430 * dt, 0, H);
    paint.keysUsed = true;
  }
  const painting = pointer.down || keys.Space;
  if (painting) {
    if (paint.lastX == null) dab(paint.cx, paint.cy);
    else strokePaint(paint.lastX, paint.lastY, paint.cx, paint.cy);
    paint.lastX = paint.cx; paint.lastY = paint.cy;
    paint.sprayT -= dt;
    if (paint.sprayT <= 0) { Sound.spray(); paint.sprayT = 0.09; }
    for (let i = 0; i < 2; i++) {
      particles.push({ x: paint.cx + rand(-20, 20), y: paint.cy + rand(-20, 20), vx: rand(-30, 30), vy: rand(-30, 30), r: rand(1.5, 3.5), life: 0.35, max: 0.35, color: 'rgba(20,20,28,0.7)' });
    }
  } else { paint.lastX = null; }

  paint.bellT -= dt;
  if (paint.bellT <= 0) { // 持ち主のベルが鳴る（気がする）
    paint.bellT = rand(5, 8);
    Sound.bell();
    addPopup('チリン♪', PX + 470, PY + 60, '#d99a00', 22);
  }

  paint.covT -= dt;
  if (paint.covT <= 0) { paint.cov = computeCoverage(); paint.covT = 0.15; }
  if (paint.cov >= PAINT_GOAL) {
    paint.done = true; paint.success = true; paint.doneT = 1.1;
    Sound.win(); addPopup('まっくろ！', W / 2, 90, '#16161c', 48);
  } else if (paint.time <= 0) {
    paint.time = 0; paint.cov = computeCoverage();
    paint.done = true; paint.success = paint.cov >= PAINT_GOAL; paint.doneT = 1.1;
    if (paint.success) Sound.win(); else { Sound.lose(); addPopup('じかんぎれ〜', W / 2, 90, '#e8414b', 44); }
  }
}

function catComment(cov) {
  if (cov < 0.2) return 'ピンクだにゃ';
  if (cov < 0.45) return 'スポークも塗るにゃ';
  if (cov < 0.65) return 'まだらだにゃ';
  if (cov < PAINT_GOAL) return 'あとちょっとにゃ';
  return 'まっくろにゃ';
}

function drawPaint() {
  if (!bgGarage) buildGarage();
  ctx.drawImage(bgGarage, 0, 0, W, H);
  // はみ出したペンキの汚れ（うすく）
  ctx.globalAlpha = 0.3; ctx.drawImage(paintCv, PX, PY); ctx.globalAlpha = 1;
  // ピンクの自転車＋塗った部分
  ctx.drawImage(maskCv, PX, PY);
  tmpCtx.globalCompositeOperation = 'source-over';
  tmpCtx.clearRect(0, 0, PW, PH);
  tmpCtx.drawImage(paintCv, 0, 0);
  tmpCtx.globalCompositeOperation = 'destination-in';
  tmpCtx.drawImage(maskCv, 0, 0);
  tmpCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(tmpCv, PX, PY);
  // 塗れない名札とベル
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 2;
  rrect(ctx, PX + 426, PY + 106, 54, 26, 4); ctx.fill(); ctx.stroke();
  text('なふだ', PX + 453, PY + 120, 14);
  ctx.fillStyle = '#ffcc33'; circle(ctx, PX + 452, PY + 70, 9); ctx.fill(); ctx.stroke();

  const cov = paint.cov || 0;
  // ゴウ
  drawGou(ctx, 140, 470, 1.25, { expr: paint.done && !paint.success ? 'panic' : 'grin', can: true, spots: Math.floor(cov * 10), sweat: paint.time < 8 });
  if (!paint.done) bubble(150, 270, cov < 0.5 ? 'バレないはず…' : 'カンペキ…！', 17);
  // 判定ネコ
  drawCat(ctx, 900, 500, 1.4, { color: '#bdbdbd', surprised: cov >= PAINT_GOAL });
  bubble(860, 420, catComment(cov), 16);

  // HUD
  ctx.fillStyle = 'rgba(255,252,240,0.92)'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, 14, 12, 640, 60, 14); ctx.fill(); ctx.stroke();
  text('ステージ1　黒く塗れ！', 30, 30, 20, '#2b2233', 'left');
  text(`のこり ${Math.max(0, paint.time).toFixed(1)} 秒`, 30, 56, 18, paint.time < 6 ? '#e8414b' : '#2b2233', 'left');
  const bx = 250, by = 38, bw = 380, bh = 20;
  ctx.fillStyle = '#ff7eb6'; rrect(ctx, bx, by, bw, bh, 8); ctx.fill();
  ctx.fillStyle = '#16161c'; rrect(ctx, bx, by, Math.max(10, bw * Math.min(1, cov)), bh, 8); ctx.fill();
  ctx.strokeStyle = '#2b2233'; rrect(ctx, bx, by, bw, bh, 8); ctx.stroke();
  ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 4; line(ctx, bx + bw * PAINT_GOAL, by - 6, bx + bw * PAINT_GOAL, by + bh + 6);
  text(`黒さ ${Math.floor(cov * 100)}%（目標 ${PAINT_GOAL * 100}%）`, bx + bw / 2, 24, 14, '#2b2233');

  if (mode === 'paint' && !paint.done) {
    if (paint.time > PAINT_TIME - 3) text('ドラッグ／矢印キー＋Spaceで塗る', W / 2, 520, 18, '#fff', 'center', '#2b2233', 5);
    // カーソル（ブラシの大きさ＋スプレー缶）
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    circle(ctx, paint.cx, paint.cy, BRUSH); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(paint.cx + 22, paint.cy - 30); ctx.rotate(0.5);
    ctx.fillStyle = '#e8414b'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 2;
    rrect(ctx, -8, -4, 16, 30, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ccc'; ctx.fillRect(-4, -10, 8, 6); ctx.strokeRect(-4, -10, 8, 6);
    ctx.restore();
  }
}

function paintResult() {
  backdrop = 'paint';
  if (paint.success) {
    showOverlay(
      `<h2>まっくろ！（${Math.floor(paint.cov * 100)}%）</h2>
       <p>…カゴの名札だけ、なぜか塗れなかった。</p>
       <p class="note">そのとき。遠くから「ピーポー…」という音。</p>`,
      [{ label: 'にげる（ステージ2へ）', primary: true, action: startRun }],
      'top'
    );
  } else {
    endingPaintFail();
  }
}

// ============================================================
// ステージ2：にげろ！（でも結局…）
// ============================================================
const GOAL_M = 500, PX_PER_M = 40, GOAL_PX = GOAL_M * PX_PER_M;
const GRAV = 2600, JUMP1 = 920, JUMP2 = 800, MAX_HITS = 3;
const POLICE_LINES = ['とまりなさ〜い', 'その自転車、さっきまでピンクだったよね？', '名札、見えてますよ〜', 'ペンキ、まだ乾いてないよ〜', 'ヘルメットもかぶろうね〜'];
const run = {};
const pl = {};

function startRun() {
  hideOverlay();
  mode = 'run';
  reachedStage2 = true;
  Object.assign(run, {
    t: 0, dist: 0, speed: 360, obs: [], nextSpawn: 700, hits: 0, inv: 0, slow: 0, shake: 0,
    police: 0.15, calm: 0, sirenT: 0, sirenHi: false, lineI: 0, lineT: 0,
    count: 1.8, ang: 0, end: null, endT: 0, finalSpeed: 0,
  });
  Object.assign(pl, { x: 330, y: GROUND, vy: 0, onGround: true, jumps: 2 });
  particles.length = 0; popups.length = 0;
}

function jump() {
  if (mode !== 'run' || run.count > 0 || run.end) return;
  if (pl.jumps <= 0) return;
  if (pl.jumps === 2) { pl.vy = -JUMP1; Sound.jump(); }
  else { pl.vy = -JUMP2; Sound.jump2(); for (let i = 0; i < 6; i++) particles.push({ x: pl.x - 20, y: pl.y - 10, vx: rand(-120, -40), vy: rand(-40, 60), r: rand(2, 4), life: 0.4, max: 0.4, color: '#ffffff' }); }
  pl.jumps--; pl.onGround = false;
}

function spawnObstacle() {
  const r = Math.random();
  let o;
  if (r < 0.26) o = { type: 'cone', w: 34, h: 46 };
  else if (r < 0.44) o = { type: 'bin', w: 40, h: 58 };
  else if (r < 0.58) o = { type: 'puddle', w: 90, h: 12 };
  else if (r < 0.72) o = { type: 'cat', w: 46, h: 36, vx: -50 };
  else if (r < 0.86 && run.dist > 3000) o = { type: 'cones2', w: 100, h: 46 };
  else o = { type: 'onigiri', w: 30, h: 28, yOff: 200, pickup: true };
  o.x = W + 80;
  o.y = GROUND - (o.yOff || 0);
  run.obs.push(o);
}

function hitPlayer(o) {
  if (run.inv > 0 || run.end) return;
  run.hits++;
  run.inv = 1.3; run.slow = 0.6; run.shake = 0.3;
  Sound.hit();
  if (o.type === 'cat') { Sound.meow(); addPopup('ニャッ！？', o.x, o.y - 60, '#d97a00', 24); o.flee = true; }
  else if (o.type === 'puddle') addPopup('つるっ', pl.x, pl.y - 190, '#2b6a9a');
  else addPopup(pick(['あいたっ', 'うわぁ', 'ペンキが〜']), pl.x, pl.y - 190);
  if (run.hits >= MAX_HITS) {
    run.end = 'caught'; run.endT = 1.8;
    Sound.lose();
    addPopup('かくほ〜！', W / 2, 150, '#26408b', 52);
  }
}

function aabb(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

function updateRun(dt) {
  run.t += dt;
  // サイレン
  run.sirenT -= dt;
  if (run.sirenT <= 0 && run.end !== 'escaped') { Sound.siren(run.sirenHi); run.sirenHi = !run.sirenHi; run.sirenT = 0.4; }
  run.lineT -= dt;
  if (run.lineT <= 0) { run.lineI = (run.lineI + 1) % POLICE_LINES.length; run.lineT = 3; }

  if (run.count > 0) { run.count -= dt; return; }

  // 速さ
  let sp;
  if (run.end) {
    run.finalSpeed = Math.max(0, run.finalSpeed - 420 * dt);
    sp = run.finalSpeed;
  } else {
    run.speed = Math.min(620, 360 + run.t * 7);
    sp = run.speed * (run.slow > 0 ? 0.6 : 1);
    run.finalSpeed = sp;
  }
  run.slow -= dt; run.inv -= dt; run.shake = Math.max(0, run.shake - dt);
  run.dist += sp * dt;
  run.ang += sp * dt / 30;

  // 自分
  pl.vy += GRAV * dt; pl.y += pl.vy * dt;
  if (pl.y >= GROUND) { pl.y = GROUND; pl.vy = 0; pl.onGround = true; pl.jumps = 2; }

  // 障害物
  if (!run.end && run.dist < GOAL_PX - 900) {
    run.nextSpawn -= sp * dt;
    if (run.nextSpawn <= 0) { spawnObstacle(); run.nextSpawn = rand(380, 700) + sp * 0.35; }
  }
  const pb = { x: pl.x - 42, y: pl.y - 150, w: 92, h: 150 };
  for (let i = run.obs.length - 1; i >= 0; i--) {
    const o = run.obs[i];
    o.x -= sp * dt;
    if (o.flee) { o.y -= 260 * dt; o.x += 120 * dt; }
    if (o.type === 'cat' && !o.flee) o.x += o.vx * dt;
    if (o.x < -140 || o.y < -100) { run.obs.splice(i, 1); continue; }
    if (o.used || o.flee) continue;
    const ob = { x: o.x - o.w / 2 + 4, y: o.y - o.h + 4, w: o.w - 8, h: o.h - 4 };
    if (aabb(pb, ob)) {
      if (o.pickup) {
        o.used = true; run.calm = Math.min(0.3, run.calm + 0.15); Sound.yum();
        addPopup('おにぎり！ちょっと離れた', o.x, o.y - 40, '#1f8a4c', 22);
        run.obs.splice(i, 1);
      } else { o.used = true; hitPlayer(o); }
    }
  }

  // パトカーの近さ
  run.calm = Math.max(0, run.calm - 0.008 * dt);
  let target = 0.3 + run.hits * 0.24 - run.calm;
  if (run.end === 'caught') target = 1.0;
  if (run.end === 'escaped') target = -0.2;
  run.police = lerp(run.police, target, Math.min(1, dt * 1.4));

  // ゴール
  if (!run.end && run.dist >= GOAL_PX) {
    run.end = 'escaped'; run.endT = 2.4;
    addPopup('にげきっ…た？', W / 2, 150, '#c2337a', 44);
  }
  if (run.end) {
    run.endT -= dt;
    if (run.end === 'escaped' && run.endT < 1.2 && !run.saidKoban) { run.saidKoban = true; addPopup('…こうばんだ', 640, 200, '#26408b', 40); Sound.sorry(); }
    if (run.endT <= 0) {
      if (run.end === 'caught') endingCaught(); else endingEscaped();
    }
  }
}

function drawObstacle(o) {
  const x = o.x, y = o.y;
  ctx.lineWidth = 3; ctx.strokeStyle = '#2b2233';
  switch (o.type) {
    case 'cone':
    case 'cones2': {
      const xs = o.type === 'cone' ? [x] : [x - 30, x + 30];
      xs.forEach(cx => {
        ctx.fillStyle = '#ff7a1a';
        ctx.beginPath(); ctx.moveTo(cx - 17, y); ctx.lineTo(cx - 6, y - 46); ctx.lineTo(cx + 6, y - 46); ctx.lineTo(cx + 17, y); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(cx - 11, y - 28, 22, 7);
        ctx.fillStyle = '#ff7a1a'; ctx.fillRect(cx - 21, y - 5, 42, 5); ctx.strokeRect(cx - 21, y - 5, 42, 5);
      });
      break;
    }
    case 'bin':
      ctx.fillStyle = '#7d8a99'; rrect(ctx, x - 20, y - 52, 40, 52, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5d6a79'; rrect(ctx, x - 23, y - 60, 46, 10, 3); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; line(ctx, x - 8, y - 46, x - 8, y - 6); line(ctx, x + 8, y - 46, x + 8, y - 6);
      break;
    case 'puddle':
      ctx.fillStyle = '#5fb3ff'; ctx.beginPath(); ctx.ellipse(x, y - 2, 45, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ellipse(ctx, x - 14, y - 4, 12, 2.5);
      break;
    case 'cat':
      drawCat(ctx, x, y, 1.1, { color: '#f2a65a', surprised: o.flee, flip: false });
      break;
    case 'onigiri': {
      const by = y + Math.sin(run.t * 5) * 4;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(x, by - 30); ctx.quadraticCurveTo(x + 22, by - 2, x + 14, by); ctx.lineTo(x - 14, by); ctx.quadraticCurveTo(x - 22, by - 2, x, by - 30); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1f3b2a'; ctx.fillRect(x - 9, by - 12, 18, 12);
      break;
    }
  }
}

function drawRun() {
  const shx = run.shake > 0 ? rand(-6, 6) : 0, shy = run.shake > 0 ? rand(-4, 4) : 0;
  ctx.save(); ctx.translate(shx, shy);
  drawStreet(run.dist || 0, run.t || 0);
  // ゴールの先にある、こうばん
  const kx = pl.x + (GOAL_PX + 380 - run.dist);
  if (kx < W + 50) { drawKoban(ctx, kx, GROUND); drawOfficer(ctx, kx + 230, GROUND, 0.9); }
  for (const o of run.obs) drawObstacle(o);
  // 自分（無敵中は点滅）
  const blink = run.inv > 0 && Math.floor(run.inv * 12) % 2 === 0;
  if (!blink) {
    const expr = run.end === 'caught' ? 'sad' : run.inv > 0.6 ? 'ouch' : 'panic';
    drawRider(ctx, pl.x, pl.y, { color: '#16161c', ang: run.ang || 0, expr, sweat: true });
  }
  // パトカー
  const cx = lerp(-260, 120, clamp(run.police, -0.3, 1.1));
  drawPoliceCar(ctx, cx, GROUND + 4, run.t || 0);
  if (cx + 200 > 40 && run.end !== 'escaped') bubble(clamp(cx + 120, 120, W - 120), GROUND - 130, run.end === 'caught' ? 'はい、そこまで〜' : POLICE_LINES[run.lineI], 16);
  ctx.restore();

  // HUD
  ctx.fillStyle = 'rgba(255,252,240,0.92)'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, 14, 12, 640, 60, 14); ctx.fill(); ctx.stroke();
  text('ステージ2　にげろ！（でも…）', 30, 30, 20, '#2b2233', 'left');
  let hearts = '';
  for (let i = 0; i < MAX_HITS; i++) hearts += i < MAX_HITS - run.hits ? '♥' : '♡';
  text('のこり ' + hearts, 30, 56, 18, '#e8414b', 'left');
  const m = Math.min(GOAL_M, Math.floor((run.dist || 0) / PX_PER_M));
  const bx = 250, by = 38, bw = 380, bh = 20;
  ctx.fillStyle = '#ddd'; rrect(ctx, bx, by, bw, bh, 8); ctx.fill();
  ctx.fillStyle = '#35b37a'; rrect(ctx, bx, by, Math.max(10, bw * m / GOAL_M), bh, 8); ctx.fill();
  ctx.strokeStyle = '#2b2233'; rrect(ctx, bx, by, bw, bh, 8); ctx.stroke();
  text(`${m} / ${GOAL_M} m`, bx + bw / 2, 24, 14);

  if (mode === 'run' && run.count > 0) {
    text(run.count > 0.6 ? 'よーい…' : 'ドン！', W / 2, H / 2 - 60, 64, '#fff', 'center', '#2b2233', 10);
    text('Space／↑／タップでジャンプ（2段まで）', W / 2, H / 2 + 10, 22, '#fff', 'center', '#2b2233', 6);
  }
}

// ============================================================
// エンディング（どれも、自転車は持ち主のもとへ）
// ============================================================
function endButtons() {
  const b = [{ label: 'もう一回（ステージ1から）', primary: true, action: startPaint }];
  if (reachedStage2) b.push({ label: 'ステージ2だけ', action: startRun });
  b.push({ label: 'タイトルへ', action: goTitle });
  return b;
}
function endingPaintFail() {
  backdrop = 'endPaint';
  showOverlay(
    `<p class="end">END：まだらのごめんなさい</p>
     <p>時間切れ。まだらの自転車を見て、持ち主がひとこと。<br><b>「…それ、わたしのだよね？」</b></p>
     <p>ゴウは素直に自転車を返して、ペンキを全部落として、深く謝った。</p>
     <p class="score">黒さ ${Math.floor(paint.cov * 100)}%（目標 ${PAINT_GOAL * 100}%）</p>`,
    endButtons(), 'top'
  );
}
function endingCaught() {
  backdrop = 'endCaught';
  showOverlay(
    `<p class="end">END：お説教3時間コース</p>
     <p>ゴウは、おまわりさんに、やさしく、なが〜く説教された。<br>
     自転車は持ち主のもとへ。ゴウは菓子折りを持って謝りに行った。</p>
     <p class="score">走ったきょり ${Math.min(GOAL_M, Math.floor(run.dist / PX_PER_M))} m</p>`,
    endButtons(), 'top'
  );
}
function endingEscaped() {
  backdrop = 'endEscaped';
  Sound.sorry();
  showOverlay(
    `<p class="end">END：にげた先は、こうばんでした</p>
     <p>逃げ切った…と思ったら、目の前は交番だった。<br>
     ゴウは自転車を持ち主に返して、全力で謝った。ペンキは水性だったので、すぐ落ちた。</p>
     <p class="score">ぶつかった回数 ${run.hits} 回　／　タイム ${run.t.toFixed(1)} 秒</p>`,
    endButtons(), 'top'
  );
}

// ============================================================
// 背景シーン（オーバーレイの後ろに描く絵）
// ============================================================
let globalT = 0;
const scenes = {
  title() {
    const off = globalT * 260;
    drawStreet(off, globalT);
    drawRider(ctx, 520, GROUND + Math.abs(Math.sin(globalT * 6)) * -4, { color: '#16161c', ang: globalT * 9, expr: 'panic', sweat: true });
    drawPoliceCar(ctx, 160 + Math.sin(globalT * 1.3) * 20, GROUND + 4, globalT);
    bubble(300, GROUND - 130, 'とまりなさ〜い', 16);
  },
  howto() { scenes.title(); },
  story() {
    if (!bgGarage) buildGarage();
    ctx.drawImage(bgGarage, 0, 0, W, H);
    drawBike(ctx, 560, 470, { color: '#ff7eb6' });
    drawGou(ctx, 380, 470, 1.3, { expr: 'panic', sweat: true });
    text('？', 300, 250 + Math.sin(globalT * 3) * 6, 60, '#2b2233', 'center', '#fff', 8);
    text('？', 470, 235 + Math.cos(globalT * 3) * 6, 44, '#2b2233', 'center', '#fff', 8);
    text('〜 画面の外で、いろいろあった 〜', W / 2, 515, 26, '#fff', 'center', '#2b2233', 7);
  },
  paint: drawPaint,
  run: drawRun,
  endPaint() {
    if (!bgGarage) buildGarage();
    ctx.drawImage(bgGarage, 0, 0, W, H);
    drawBike(ctx, 500, 470, { color: '#ff7eb6', blobs: true });
    drawGou(ctx, 320, 470, 1.25, { bow: true, expr: 'bow', spots: 4, sweat: true });
    drawOwner(ctx, 680, 470, 1.25, { expr: 'hmm', cross: true });
    bubble(680, 250, '…それ、わたしのだよね？', 18);
    bubble(300, 330, 'ごめんなさい！', 20);
  },
  endCaught() {
    drawStreet(0, globalT);
    drawOfficer(ctx, 560, GROUND, 1.25, { finger: true });
    drawGou(ctx, 400, GROUND, 1.2, { bow: true, expr: 'bow', sweat: true });
    drawBike(ctx, 790, GROUND, { color: '#16161c' });
    drawOwner(ctx, 880, GROUND, 1.1, {});
    bubble(560, 250, 'いいかい、そもそもね…', 18);
    text('〜 3時間後 〜', 160, 500, 30, '#fff', 'center', '#2b2233', 7);
  },
  endEscaped() {
    drawStreet(0, globalT);
    drawKoban(ctx, 690, GROUND);
    drawOfficer(ctx, 640, GROUND, 1.1, {});
    drawOwner(ctx, 520, GROUND, 1.15, {});
    drawGou(ctx, 340, GROUND, 1.2, { bow: true, expr: 'bow', sweat: true });
    drawBike(ctx, 170, GROUND, { color: '#7a7a86' });
    bubble(520, 250, '水性ペンキでよかった…', 18);
    bubble(330, 300, 'ほんとうに、ごめんなさい！', 18);
  },
};

// ============================================================
// メインループ
// ============================================================
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  globalT += dt;
  if (mode === 'paint') updatePaint(dt);
  else if (mode === 'run') updateRun(dt);
  updateFx(dt);

  ctx.clearRect(0, 0, W, H);
  const scene = mode === 'overlay' ? backdrop : mode;
  (scenes[scene] || scenes.title)();
  drawFx();
  requestAnimationFrame(loop);
}

fitCanvas();
buildMask();
buildGarage();
goTitle();
requestAnimationFrame(loop);
