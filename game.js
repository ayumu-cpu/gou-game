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

// 縦に持ったら、画面を縦長（540×960）にする。横なら 960×540
let PORTRAIT = false, LW = W, LH = H;
function fitCanvas() {
  PORTRAIT = window.innerHeight > window.innerWidth;
  stage.classList.toggle('portrait', PORTRAIT);
  LW = PORTRAIT ? 540 : W; LH = PORTRAIT ? 960 : H;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(LW * dpr);
  canvas.height = Math.round(LH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const r = stage.getBoundingClientRect();
  stage.style.fontSize = Math.max(9, r.width / LW * 16) + 'px';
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
  jump() { this.tone(420, 0.16, 'square', 0.06, 900); this.snare(0.05); },
  jump2() { this.tone(600, 0.14, 'square', 0.07, 1300); },
  hit() { this.tone(300, 0.3, 'sawtooth', 0.12, 90); this.noise(0.15, 0.08, 800); },
  meow() { this.tone(900, 0.12, 'triangle', 0.08, 1300); this.tone(1300, 0.18, 'triangle', 0.07, 700, 0.1); },
  yum() { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.1, 'square', 0.06, null, i * 0.07)); },
  bell() { this.tone(2100, 0.25, 'sine', 0.08); this.tone(2100, 0.3, 'sine', 0.06, null, 0.15); },
  siren(hi) { this.tone(hi ? 880 : 660, 0.38, 'triangle', 0.03); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'square', 0.07, null, i * 0.11)); },
  lose() { [392, 370, 349, 262].forEach((f, i) => this.tone(f, i === 3 ? 0.7 : 0.28, 'sawtooth', 0.08, i === 3 ? 180 : null, i * 0.3)); },
  sorry() { this.tone(500, 0.2, 'triangle', 0.08, 380); this.tone(380, 0.35, 'triangle', 0.08, 300, 0.22); },
  // ドラムまわり（ゴウは元ドラマー）
  tick(accent) { this.tone(accent ? 1760 : 1320, 0.05, 'square', accent ? 0.05 : 0.03); },
  stick() { this.tone(2600, 0.04, 'square', 0.06); this.noise(0.04, 0.05, 5000); },
  kick() { this.tone(150, 0.14, 'sine', 0.22, 45); },
  snare(v = 0.08) { this.noise(0.12, v, 1900); this.tone(220, 0.07, 'triangle', v * 0.6); },
  hat() { this.noise(0.03, 0.02, 8000); },
  crash() { this.noise(0.5, 0.07, 6000); },
  rustle() { this.noise(0.3, 0.06, 1100); },
  hmm() { this.tone(260, 0.18, 'triangle', 0.09, 330); this.tone(330, 0.3, 'triangle', 0.08, 240, 0.2); },
  whoosh() { this.tone(1400, 0.22, 'sine', 0.06, 300); this.noise(0.18, 0.04, 2500); },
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
let mode = 'overlay';   // overlay | select | paint | run
let backdrop = 'title';

function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * LW, y: (e.clientY - r.top) / r.height * LH };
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
  if (e.repeat) return;
  if (mode === 'run' && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW')) jump();
  if (mode === 'run' && (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'ShiftLeft' || e.code === 'ShiftRight')) squeeze();
  if (mode === 'paint' && e.code === 'Space') paintHit();
  if (mode === 'select') selectKey(e.code);
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; pointer.down = false; });

canvas.addEventListener('pointerdown', e => {
  Sound.init();
  e.preventDefault();
  const q = toLogical(e), p = toWorld(q); // q＝画面の座標、p＝ゲームの中の座標
  pointer.down = true; pointer.x = p.x; pointer.y = p.y;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 無視 */ }
  if (mode === 'paint') { paint.cx = p.x; paint.cy = p.y; paint.lastX = null; paintHit(); }
  if (mode === 'run') { // 左側＝すり抜け、右側＝ジャンプ（縦画面では左半分／右半分）
    if (PORTRAIT ? q.x < LW / 2 : p.x < W * 0.4) squeeze(); else jump();
  }
  if (mode === 'select') { if (PORTRAIT) selectTapPortrait(q.x, q.y); else selectTap(p.x, p.y); }
});
canvas.addEventListener('pointermove', e => {
  const p = toWorld(toLogical(e));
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

let reachedRun = false;

function goTitle() {
  backdrop = 'title';
  showOverlay(
    `<h1>ゴウの<span>黒チャリ</span>大作戦</h1>
     <p class="sub">〜 フィクションのコメディゲーム 〜</p>
     <p class="profile">主人公ゴウ：元・吹奏楽部のドラマー。人のすき間をすり抜けるのが得意。</p>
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
       <li><b>ステージ1　自転車をえらぶ</b>　3台から1台。<kbd>←→</kbd> かタップでえらび、<kbd>Enter</kbd> かもう一度タップで決定。
         自転車で、次のステージの難しさが変わる。</li>
       <li><b>ステージ2　黒く塗れ！</b>　ドラッグでなぞって塗る（キーボードは <kbd>←↑↓→</kbd> で動かし <kbd>Space</kbd> で塗る）。目標は <b>80%</b>。
         ゴウは元ドラマーなので、メトロノームの「カッ」に合わせて塗り始めると、ドカンと大きく塗れる。<br>ミッションが3つ：<b>見つかるな</b>（窓が「ガサッ」としたら手を止める）、<b>ネコを塗るな</b>、<b>4コンボ</b>。成功すると、ステージ3が楽になる。</li>
       <li><b>ステージ3　にげろ！（でも…）</b>　ジャンプは <kbd>Space</kbd> / <kbd>↑</kbd> / 画面の右側をタップ（2段まで）。
         すり抜けは <kbd>↓</kbd> / 画面の左側をタップ。人の列は跳んでも越えられない。すり抜けて通ると、パトカーが人の列で足止めされる。
         3回ぶつかると、つかまる。</li>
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
    `<p>ある日。ゴウの前に、なぜか自転車が3台あった。<br>
     <span class="note">（どうして？　…それは画面の外のお話。ここでは描きません）</span></p>
     <p><b>ゴウ「黒く塗れば、バレないはず！」</b>　<span class="note">ナレーション「…バレます」</span></p>`,
    [{ label: 'ステージ1へ', primary: true, action: startSelect }],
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
  if (o.sticks) { /* 下で描く */ }
  else if (o.bow) { line(c, -18, -84, -24, -50); line(c, 18, -84, 24, -50); }
  else if (o.can) { line(c, 18, -82, 38, -96); line(c, -18, -82, -30, -56); }
  else { line(c, -18, -82, -30, -56); line(c, 18, -82, 30, -56); }
  if (o.sticks) { // ドラムスティック。1 と 2 で交互に振り上げる
    const up = o.sticks === 1;
    c.strokeStyle = '#ff9a3c'; c.lineWidth = 10;
    const lh = up ? -102 : -62, rh = up ? -62 : -102;
    line(c, -18, -82, -34, lh); line(c, 18, -82, 34, rh);
    c.strokeStyle = '#a0622d'; c.lineWidth = 4;
    line(c, -34, lh, -58, lh - (up ? 20 : 10)); line(c, 34, rh, 58, rh - (up ? 10 : 20));
    c.fillStyle = '#ffd8ae'; circle(c, -34, lh, 5); c.fill(); circle(c, 34, rh, 5); c.fill();
  }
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
function drawBike(c, x, y, o = {}) { // x,y = 地面の接地点の中央（前輪とサドルの位置はどの自転車も同じ）
  const kind = o.kind || 'mama', S = kind === 'kids' ? 0.75 : 1;
  const col = o.color || '#ff7eb6', r = 30 * S, wy = y - r, ang = o.ang || 0;
  const fx = x + 48 * S, rx = kind === 'tandem' ? x - 120 : x - 48 * S;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  if (kind === 'kids') { // 補助輪と旗
    c.strokeStyle = '#777'; c.lineWidth = 3; line(c, rx, wy, rx - 14, y - 9);
    c.strokeStyle = '#222'; circle(c, rx - 16, y - 9, 9); c.stroke();
    c.strokeStyle = '#777'; c.lineWidth = 2.5; line(c, rx + 2, wy - 2, rx - 18, wy - 78);
    c.fillStyle = '#ff8a2a'; c.strokeStyle = '#2b2233'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(rx - 18, wy - 78); c.lineTo(rx + 12, wy - 70); c.lineTo(rx - 16, wy - 62); c.closePath(); c.fill(); c.stroke();
  }
  [rx, fx].forEach(wx => {
    c.strokeStyle = o.tire || '#222'; c.lineWidth = 6 * S; circle(c, wx, wy, r); c.stroke();
    c.strokeStyle = '#999'; c.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = ang + i * Math.PI / 4;
      line(c, wx + Math.cos(a) * r, wy + Math.sin(a) * r, wx - Math.cos(a) * r, wy - Math.sin(a) * r);
    }
    c.fillStyle = '#555'; circle(c, wx, wy, 4); c.fill();
  });
  const bb = { x: x - 6 * S, y: wy + 4 * S }, seat = { x: x - 22 * S, y: wy - 40 * S }, head = { x: x + 32 * S, y: wy - 42 * S };
  c.strokeStyle = col; c.lineWidth = 7 * S;
  c.beginPath();
  if (kind === 'tandem') {
    const bb0 = { x: x - 78, y: wy + 4 }, seat0 = { x: x - 92, y: wy - 40 };
    c.moveTo(rx, wy); c.lineTo(bb0.x, bb0.y); c.lineTo(seat0.x, seat0.y); c.lineTo(rx, wy);
    c.moveTo(bb0.x, bb0.y); c.lineTo(bb.x, bb.y);
    c.moveTo(seat0.x, seat0.y); c.lineTo(seat.x, seat.y);
    c.moveTo(bb.x, bb.y); c.lineTo(seat.x, seat.y);
  } else {
    c.moveTo(rx, wy); c.lineTo(bb.x, bb.y); c.lineTo(seat.x, seat.y); c.lineTo(rx, wy);
  }
  c.moveTo(bb.x, bb.y); c.lineTo(head.x, head.y); c.lineTo(seat.x, seat.y);
  c.moveTo(head.x, head.y); c.lineTo(fx, wy);
  c.stroke();
  if (o.blobs) { // まだら塗り
    c.fillStyle = '#16161c';
    [[rx + 20 * S, wy - 8, 7], [bb.x - 10, bb.y - 20 * S, 8], [head.x - 14 * S, head.y + 6, 6], [fx - 8, wy - 16 * S, 6]].forEach(b => { circle(c, b[0], b[1], b[2] * S); c.fill(); });
  }
  c.fillStyle = '#222'; ellipse(c, seat.x, seat.y - 4, 13 * S, 4.5);
  c.strokeStyle = '#333'; c.lineWidth = 4;
  if (kind === 'tandem') { ellipse(c, x - 92, wy - 44, 13, 4.5); line(c, x - 82, wy - 48, x - 58, wy - 54); }
  line(c, head.x, head.y, head.x + 4 * S, head.y - 14 * S); line(c, head.x + 4 * S, head.y - 14 * S, head.x + 18 * S, head.y - 16 * S);
  if (kind === 'mama' && o.basket !== false) {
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
  const S = o.kind === 'kids' ? 0.75 : 1, r = 30 * S, wy = y - r, ang = o.ang || 0;
  const bb = { x: x - 6 * S, y: wy + 4 * S }, seat = { x: x - 22 * S, y: wy - 40 * S }, bar = { x: x + 46 * S, y: wy - 58 * S };
  const pa = ang * 0.5, pr = 12 * S;
  const p1 = { x: bb.x + Math.cos(pa) * pr, y: bb.y + Math.sin(pa) * pr };
  const p2 = { x: bb.x - Math.cos(pa) * pr, y: bb.y - Math.sin(pa) * pr };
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
function addPopup(t, x, y, color = '#e8414b', size = 28, life = 1.1) { popups.push({ t, x, y, color, size, life }); }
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
// 自転車の種類（ステージ1で選ぶ）
// ============================================================
const BIKES = {
  mama: {
    kind: 'mama', name: 'ピンクのママチャリ', color: '#ff7eb6', paint: 3, speed: 3, squeeze: 3,
    desc: ['いちばん、ふつう。', 'カゴに名札がついてる。'], say: 'ゴウ「王道…かな」',
    time: 30, jump: 1, speedMul: 1, sqTime: 0.75, scale: 1.55, off: 0,
  },
  kids: {
    kind: 'kids', name: '子ども用（補助輪つき）', color: '#58c4f5', paint: 5, speed: 2, squeeze: 5,
    desc: ['小さいから、塗るのは楽。', 'ジャンプは低い。すり抜けは得意。'], say: 'ゴウ「ひざが、顔に当たる…」',
    time: 27, jump: 0.86, speedMul: 0.92, sqTime: 1.1, scale: 1.9, off: 0,
  },
  tandem: {
    kind: 'tandem', name: '二人乗りタンデム', color: '#f5b82e', paint: 1, speed: 5, squeeze: 1,
    desc: ['大きくて、塗るのが大変。', '速くて、高く跳べる。'], say: 'ゴウ「うしろの席、だれも乗ってない…」',
    time: 35, jump: 1.12, speedMul: 1.12, sqTime: 0.5, scale: 1.12, off: 36,
  },
};
const BIKE_KEYS = ['mama', 'kids', 'tandem'];
let bike = BIKES.mama;
const BEAT = 0.5; // 120 BPM。ゴウは元・吹奏楽部のドラマー

function hudBox(x, w) {
  ctx.fillStyle = 'rgba(255,252,240,0.92)'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, x, 12, w, 60, 14); ctx.fill(); ctx.stroke();
}

// ============================================================
// ステージ1：自転車をえらぶ
// ============================================================
const sel = { i: 0 };
const CARD_X = [170, 480, 790], CARD_Y = 96, CARD_W = 280, CARD_H = 350;
const OK_BTN = { x: 706, y: 466, w: 230, h: 56 };

function startSelect() {
  hideOverlay();
  mode = 'select';
  particles.length = 0; popups.length = 0;
}
function confirmBike() {
  bike = BIKES[BIKE_KEYS[sel.i]];
  Sound.snare(0.1); Sound.crash();
  buildMask();
  startPaint();
}
function selectKey(code) {
  if (code === 'ArrowLeft' || code === 'KeyA') { sel.i = (sel.i + 2) % 3; Sound.click(); }
  else if (code === 'ArrowRight' || code === 'KeyD') { sel.i = (sel.i + 1) % 3; Sound.click(); }
  else if (code === 'Enter' || code === 'Space') confirmBike();
}
function selectTap(x, y) {
  if (x > OK_BTN.x && x < OK_BTN.x + OK_BTN.w && y > OK_BTN.y && y < OK_BTN.y + OK_BTN.h) { confirmBike(); return; }
  for (let i = 0; i < 3; i++) {
    const cx = CARD_X[i];
    if (x > cx - CARD_W / 2 && x < cx + CARD_W / 2 && y > CARD_Y - 10 && y < CARD_Y + CARD_H) {
      if (sel.i === i) confirmBike(); else { sel.i = i; Sound.click(); }
      return;
    }
  }
}
function stars(n) { return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }

function drawSelect() {
  if (!bgGarage) buildGarage();
  ctx.drawImage(bgGarage, 0, 0, W, H);
  ctx.fillStyle = 'rgba(30,20,30,0.25)'; ctx.fillRect(0, 0, W, H);
  BIKE_KEYS.forEach((k, i) => {
    const b = BIKES[k], cx = CARD_X[i], on = sel.i === i;
    const y0 = CARD_Y + (on ? -6 + Math.sin(globalT * 5) * 3 : 0);
    ctx.fillStyle = on ? '#fffbe6' : 'rgba(255,252,240,0.85)';
    ctx.strokeStyle = on ? '#ffcc00' : '#2b2233'; ctx.lineWidth = on ? 7 : 3;
    rrect(ctx, cx - CARD_W / 2, y0, CARD_W, CARD_H, 18); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.translate(cx + b.off * b.scale, y0 + 190); ctx.scale(b.scale, b.scale);
    drawBike(ctx, 0, 0, { kind: k, color: b.color, ang: on ? globalT * 3 : 0 });
    ctx.restore();
    text(b.name, cx, y0 + 218, 19);
    text('ぬりやすさ ' + stars(b.paint), cx, y0 + 250, 15);
    text('はやさ　　 ' + stars(b.speed), cx, y0 + 272, 15);
    text('すり抜け　 ' + stars(b.squeeze), cx, y0 + 294, 15);
    text(b.desc[0], cx, y0 + 320, 13, '#5b4f63');
    text(b.desc[1], cx, y0 + 338, 13, '#5b4f63');
  });
  hudBox(14, 640);
  text('ステージ1　自転車をえらぶ', 30, 30, 20, '#2b2233', 'left');
  text('←→ かタップでえらぶ。もう一度タップか Enter で決定', 30, 56, 15, '#5b4f63', 'left');
  // ゴウのひとこと
  ctx.fillStyle = 'rgba(255,252,240,0.95)'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, 16, 470, 660, 52, 14); ctx.fill(); ctx.stroke();
  drawGouHead(ctx, 52, 500, { expr: 'grin' });
  text(BIKES[BIKE_KEYS[sel.i]].say, 92, 496, 18, '#2b2233', 'left');
  // 決定ボタン
  const pulse = 1 + Math.sin(globalT * 6) * 0.03;
  ctx.save(); ctx.translate(OK_BTN.x + OK_BTN.w / 2, OK_BTN.y + OK_BTN.h / 2); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffe14d'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, -OK_BTN.w / 2, -OK_BTN.h / 2, OK_BTN.w, OK_BTN.h, 14); ctx.fill(); ctx.stroke();
  text('これにする！', 0, 1, 22);
  ctx.restore();
}

// ============================================================
// ステージ2：黒く塗れ！
// ============================================================
const PX = 270, PY = 110, PW = 560, PH = 340;
const PAINT_GOAL = 0.8, BRUSH = 24, PAINT_COL = '#16161c';
const maskCv = mkCanvas(PW, PH), paintCv = mkCanvas(PW, PH), tmpCv = mkCanvas(PW, PH);
const maskCtx = maskCv.getContext('2d');
const paintCtx = paintCv.getContext('2d', { willReadFrequently: true });
const tmpCtx = tmpCv.getContext('2d');
let maskIdx = [];

function buildMask() {
  const m = maskCtx;
  m.clearRect(0, 0, PW, PH);
  m.strokeStyle = m.fillStyle = bike.color;
  m.lineCap = 'round'; m.lineJoin = 'round';
  const wheel = (wx, wy, r, lw) => {
    m.lineWidth = lw; circle(m, wx, wy, r); m.stroke();
    m.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4 + 0.2, s = r - 6;
      line(m, wx + Math.cos(a) * s, wy + Math.sin(a) * s, wx - Math.cos(a) * s, wy - Math.sin(a) * s);
    }
    circle(m, wx, wy, 11); m.fill();
  };
  if (bike.kind === 'kids') {
    wheel(180, 265, 55, 18); wheel(380, 265, 55, 18);
    m.lineWidth = 8; line(m, 180, 265, 128, 305); circle(m, 128, 305, 18); m.stroke();
    m.lineWidth = 16; m.beginPath();
    m.moveTo(180, 265); m.lineTo(275, 270); m.lineTo(255, 185); m.closePath();
    m.moveTo(275, 270); m.lineTo(350, 180); m.lineTo(255, 185);
    m.moveTo(350, 180); m.lineTo(380, 265);
    m.stroke();
    m.lineWidth = 10; line(m, 255, 185, 252, 175);
    m.beginPath(); m.ellipse(250, 170, 32, 11, 0, 0, Math.PI * 2); m.fill();
    m.lineWidth = 12; m.beginPath(); m.moveTo(350, 180); m.lineTo(345, 128); m.lineTo(392, 122); m.stroke();
    circle(m, 275, 270, 16); m.fill();
  } else if (bike.kind === 'tandem') {
    wheel(85, 250, 70, 19); wheel(475, 250, 70, 19);
    m.lineWidth = 16; m.beginPath();
    m.moveTo(85, 250); m.lineTo(200, 258); m.lineTo(185, 135); m.closePath();
    m.moveTo(200, 258); m.lineTo(330, 258); m.lineTo(320, 135); m.lineTo(185, 135);
    m.moveTo(320, 135); m.lineTo(425, 138); m.lineTo(330, 258);
    m.moveTo(425, 138); m.lineTo(475, 250);
    m.stroke();
    m.lineWidth = 10; line(m, 185, 135, 182, 122); line(m, 320, 135, 317, 122);
    m.beginPath(); m.ellipse(180, 116, 38, 12, 0, 0, Math.PI * 2); m.fill();
    m.beginPath(); m.ellipse(315, 116, 38, 12, 0, 0, Math.PI * 2); m.fill();
    m.lineWidth = 12; m.beginPath(); m.moveTo(423, 135); m.lineTo(432, 90); m.lineTo(476, 84); m.stroke();
    m.lineWidth = 10; line(m, 300, 124, 262, 104);
    circle(m, 200, 258, 18); m.fill(); circle(m, 330, 258, 18); m.fill();
  } else {
    wheel(130, 240, 78, 20); wheel(430, 240, 78, 20);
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
  }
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
    time: bike.time, cov: 0, covT: 0, cx: PX + PW / 2, cy: PY + PH / 2, lastX: null, lastY: null,
    sprayT: 0, done: false, doneT: 0, success: false, bellT: 3, beat: 0, beatN: 0, combo: 0, best: 0,
    peek: { st: 'idle', t: rand(3, 4.5) }, spotted: 0, firstPeek: true, walker: null, walkT: rand(4.5, 6.5), catPainted: false,
  });
  paintCtx.clearRect(0, 0, PW, PH);
  bonus = { far: false, cat: false, heart: false };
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
function bigDab(x, y, mul) { // 拍ぴったりの一撃
  const lx = x - PX, ly = y - PY;
  paintCtx.fillStyle = PAINT_COL;
  circle(paintCtx, lx, ly, BRUSH * 1.8 * mul); paintCtx.fill();
  for (let i = 0; i < 10; i++) {
    const a = rand(0, Math.PI * 2), d = BRUSH * rand(1.8, 3) * mul;
    circle(paintCtx, lx + Math.cos(a) * d, ly + Math.sin(a) * d, rand(4, 10)); paintCtx.fill();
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
function beatNear(t) { const ph = t % BEAT; return Math.min(ph, BEAT - ph); }

// タップ／Space を押した瞬間。拍に合っていれば、ドカンと塗れる
function paintHit() {
  if (mode !== 'paint' || paint.done) return;
  if (beatNear(paint.beat) < 0.11) {
    paint.combo++; paint.best = Math.max(paint.best, paint.combo);
    bigDab(paint.cx, paint.cy, 1 + Math.min(paint.combo - 1, 3) * 0.2);
    checkCat(paint.cx, paint.cy, BRUSH * 2.5);
    Sound.snare(0.1);
    if (paint.combo % 4 === 0) Sound.crash();
    addPopup(paint.combo >= 4 ? 'ドラマーの血がさわぐ！' : 'ジャスト！', paint.cx, paint.cy - 60, '#c2337a', paint.combo >= 4 ? 28 : 26);
    for (let i = 0; i < 12; i++) particles.push({ x: paint.cx, y: paint.cy, vx: rand(-260, 260), vy: rand(-260, 120), g: 600, r: rand(2, 5), life: 0.5, max: 0.5, color: '#16161c' });
  } else {
    paint.combo = 0;
  }
}

function catComment(cov) {
  if (cov < 0.2) return bike.kind === 'mama' ? 'ピンクだにゃ' : 'まだ色つきだにゃ';
  if (cov < 0.45) return 'スポークも塗るにゃ';
  if (cov < 0.65) return 'まだらだにゃ';
  if (cov < PAINT_GOAL) return 'あとちょっとにゃ';
  return 'まっくろにゃ';
}

function drawDrum(x, y, s = 1, hot = false) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#2b2233';
  ctx.fillStyle = hot ? '#ff5577' : '#e8414b'; rrect(ctx, -24, -8, 48, 22, 4); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2;
  for (let i = -18; i <= 12; i += 12) line(ctx, i, -6, i + 6, 12);
  ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 2.5; ctx.fillStyle = '#f4f1e8';
  ctx.beginPath(); ctx.ellipse(0, -8, 24, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#a0622d'; ctx.lineWidth = 4;
  line(ctx, -30, -30, -6, -12); line(ctx, 30, -30, 6, -12);
  ctx.restore();
}

function drawPaintDecor() {
  ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 2;
  if (bike.kind === 'mama') { // 塗れない名札
    ctx.fillStyle = '#fff'; rrect(ctx, PX + 426, PY + 106, 54, 26, 4); ctx.fill(); ctx.stroke();
    text('なふだ', PX + 453, PY + 120, 14);
    ctx.fillStyle = '#ffcc33'; circle(ctx, PX + 452, PY + 70, 9); ctx.fill(); ctx.stroke();
  } else if (bike.kind === 'kids') { // 塗れない旗
    ctx.strokeStyle = '#777'; ctx.lineWidth = 4; line(ctx, PX + 176, PY + 262, PX + 150, PY + 60);
    ctx.fillStyle = '#ff8a2a'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(PX + 150, PY + 60); ctx.lineTo(PX + 222, PY + 80); ctx.lineTo(PX + 152, PY + 100); ctx.closePath(); ctx.fill(); ctx.stroke();
    text('ちびっこ', PX + 178, PY + 80, 12, '#fff');
    ctx.fillStyle = '#ffcc33'; circle(ctx, PX + 394, PY + 112, 8); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = '#ffcc33'; circle(ctx, PX + 472, PY + 74, 9); ctx.fill(); ctx.stroke();
  }
}

// ---------- ミッション ----------
// 成功したミッションは、ステージ3のごほうびになる
let bonus = { far: false, cat: false, heart: false };

function missionStates() {
  const end = paint.done;
  const hideNg = paint.spotted >= 3, catNg = paint.catPainted, comboOk = paint.best >= 4;
  return [
    { icon: '👀', label: '見つかるな', sub: `あやしい ${paint.spotted}/3`, st: hideNg ? 'ng' : end ? 'ok' : 'run', reward: '通報が遅れて、パトカーが遠くから出発' },
    { icon: '🐱', label: 'ネコを塗るな', sub: catNg ? '黒ネコに…' : 'いまは無事', st: catNg ? 'ng' : end ? 'ok' : 'run', reward: 'ネコが恩返し。1回だけ守ってくれる' },
    { icon: '🥁', label: '4コンボ', sub: `最高 ${Math.min(paint.best, 4)}/4`, st: comboOk ? 'ok' : end ? 'ng' : 'run', reward: 'ドラマー魂で、ハート＋1' },
  ];
}

// 横切るネコにペンキがかかったか
function checkCat(x, y, r) {
  const w = paint.walker;
  if (!w || w.black || paint.catPainted) return;
  if (Math.hypot(x - w.x, y - (w.y - 22)) < r + 30) {
    paint.catPainted = true; w.black = true;
    Sound.meow(); Sound.hit();
    addPopup('黒ネコになっちゃった…', w.x, w.y - 80, '#2b2233', 24, 1.6);
  }
}

function updatePaint(dt) {
  paint.beat += dt;
  if (paint.beat >= (paint.beatN + 1) * BEAT) { paint.beatN++; if (!paint.done) Sound.tick(paint.beatN % 4 === 0); }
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
  }
  const painting = pointer.down || keys.Space;
  if (painting) {
    if (paint.lastX == null) dab(paint.cx, paint.cy);
    else strokePaint(paint.lastX, paint.lastY, paint.cx, paint.cy);
    paint.lastX = paint.cx; paint.lastY = paint.cy;
    checkCat(paint.cx, paint.cy, BRUSH);
    paint.sprayT -= dt;
    if (paint.sprayT <= 0) { Sound.spray(); paint.sprayT = 0.09; }
    for (let i = 0; i < 2; i++) {
      particles.push({ x: paint.cx + rand(-20, 20), y: paint.cy + rand(-20, 20), vx: rand(-30, 30), vy: rand(-30, 30), r: rand(1.5, 3.5), life: 0.35, max: 0.35, color: 'rgba(20,20,28,0.7)' });
    }
  } else { paint.lastX = null; }

  // ミッション1：窓から持ち主がのぞく（ガサッ → じーっ）
  const pk = paint.peek;
  pk.t -= dt;
  if (pk.st === 'idle' && pk.t <= 0) {
    pk.st = 'warn'; pk.t = 0.9;
    Sound.rustle(); addPopup('ガサッ…', 125, 84, '#5b4f63', 22);
  } else if (pk.st === 'warn' && pk.t <= 0) {
    pk.st = 'look'; pk.t = 1.7;
    if (paint.firstPeek) { paint.firstPeek = false; addPopup('のぞいてる！ 手を止めて！', W / 2, 150, '#c2337a', 30, 1.7); }
  } else if (pk.st === 'look') {
    if (painting) {
      paint.spotted++;
      Sound.hmm();
      addPopup(paint.spotted >= 3 ? 'ぜったい、あやしい…' : 'ん？ あやしい…', 125, 228, '#8c6cd8', 22, 1.4);
      pk.st = 'idle'; pk.t = rand(3.5, 5.5);
    } else if (pk.t <= 0) {
      addPopup('…気のせいか', 125, 228, '#8c6cd8', 18);
      pk.st = 'idle'; pk.t = rand(3.5, 5.5);
    }
  }

  // ミッション2：ネコが自転車の前を横切る
  paint.walkT -= dt;
  if (!paint.walker && paint.walkT <= 0) {
    paint.walker = { x: PX + PW + 50, y: PY + 300, black: false };
    Sound.meow(); addPopup('ニャ〜', PX + PW - 10, PY + 220, '#d97a00', 20);
  }
  if (paint.walker) {
    const w = paint.walker;
    w.x -= (w.black ? 420 : 150) * dt;
    if (w.x < PX - 80) { paint.walker = null; paint.walkT = rand(5, 8); }
  }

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

function drawPeekWindow() {
  const x = 40, y = 90, w = 170, h = 110, pk = paint.peek || { st: 'idle', t: 0 };
  ctx.lineWidth = 4; ctx.strokeStyle = '#2b2233';
  ctx.fillStyle = '#5a3d2b'; rrect(ctx, x - 8, y - 8, w + 16, h + 16, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#cfe9ff'; ctx.fillRect(x, y, w, h);
  if (pk.st === 'look') { // のぞく持ち主
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    drawOwner(ctx, x + w / 2, y + h + 84, 0.95, { expr: 'hmm' });
    ctx.restore();
  }
  // カーテン（ガサッのときは揺れる）
  const wig = pk.st === 'warn' ? Math.sin(globalT * 40) * 6 : 0;
  const open = pk.st === 'look' ? 46 : 80;
  ctx.fillStyle = '#ff9fc6';
  ctx.fillRect(x, y, open + wig, h); ctx.fillRect(x + w - open + wig, y, open - wig, h);
  ctx.strokeStyle = 'rgba(160,60,110,0.5)'; ctx.lineWidth = 2;
  for (let i = 12; i < open; i += 16) { line(ctx, x + i + wig, y, x + i + wig, y + h); line(ctx, x + w - i + wig, y, x + w - i + wig, y + h); }
  ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 4; ctx.strokeRect(x, y, w, h);
  line(ctx, x, y + h / 2, x + 6, y + h / 2);
  if (pk.st === 'look') text('じーっ', x + w + 30, y + 30, 20, '#8c6cd8', 'center', '#fff', 5);
}

function drawMissions() {
  const ms = missionStates();
  ctx.fillStyle = 'rgba(255,252,240,0.93)'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, 838, 84, 114, 236, 12); ctx.fill(); ctx.stroke();
  text('ミッション', 895, 103, 15);
  ms.forEach((m, i) => {
    const y = 134 + i * 64;
    if (m.st === 'ok') { ctx.fillStyle = 'rgba(53,179,122,0.18)'; rrect(ctx, 842, y - 18, 106, 60, 8); ctx.fill(); }
    if (m.st === 'ng') { ctx.fillStyle = 'rgba(232,65,75,0.12)'; rrect(ctx, 842, y - 18, 106, 60, 8); ctx.fill(); }
    text(m.icon, 856, y + 2, 20);
    text(m.label, 906, y, 13);
    text(m.sub, 906, y + 18, 11, '#5b4f63');
    const st = m.st === 'ok' ? ['✔ 達成', '#1f8a4c'] : m.st === 'ng' ? ['✖ 失敗', '#e8414b'] : ['…挑戦中', '#9a8fa3'];
    text(st[0], 895, y + 35, 12, st[1]);
  });
}

function drawPaint(P = PAINT_ALL) { // P で描く部品をえらぶ（縦画面では部品ごとに配置する）
  if (!bgGarage) buildGarage();
  if (P.bg) ctx.drawImage(bgGarage, 0, 0, W, H);
  if (P.window) drawPeekWindow();
  if (P.bike) {
  // はみ出したペンキの汚れ（うすく）
  ctx.globalAlpha = 0.3; ctx.drawImage(paintCv, PX, PY); ctx.globalAlpha = 1;
  // 自転車＋塗った部分
  ctx.drawImage(maskCv, PX, PY);
  tmpCtx.globalCompositeOperation = 'source-over';
  tmpCtx.clearRect(0, 0, PW, PH);
  tmpCtx.drawImage(paintCv, 0, 0);
  tmpCtx.globalCompositeOperation = 'destination-in';
  tmpCtx.drawImage(maskCv, 0, 0);
  tmpCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(tmpCv, PX, PY);
  drawPaintDecor();
  // 横切るネコ
  if (paint.walker) {
    const w = paint.walker;
    drawCat(ctx, w.x, w.y - Math.abs(Math.sin(globalT * 10)) * 4, 1.3, { color: w.black ? '#16161c' : '#f2a65a', surprised: w.black });
  }

  }
  const cov = paint.cov || 0;
  const t = paint.beat || 0, ph = t % BEAT, near = beatNear(t);
  const looking = paint.peek && paint.peek.st === 'look';
  if (P.gou) {
  // ゴウ（拍に合わせて、ちょっと跳ねる）
  const bob = looking ? 0 : Math.max(0, 1 - ph / 0.15) * 6;
  drawGou(ctx, 140, 470 - bob, 1.25, { expr: paint.done && !paint.success ? 'panic' : looking ? 'normal' : 'grin', can: true, spots: Math.floor(cov * 10), sweat: looking || paint.time < 8 });
  if (!paint.done) {
    const say = looking ? '♪〜（なにもしてない）' : paint.combo >= 2 ? 'この感じ…部活ぶり！' : cov < 0.5 ? 'バレないはず…' : 'カンペキ…！';
    bubble(150, 270, say, 17);
  }
  }
  if (P.judge) { // 判定ネコ
  drawCat(ctx, 900, 500, 1.4, { color: '#bdbdbd', surprised: cov >= PAINT_GOAL });
  bubble(860, 420, catComment(cov), 16);
  }

  if (P.hud) {
  hudBox(14, 640);
  text('ステージ2　黒く塗れ！', 30, 30, 20, '#2b2233', 'left');
  text(`のこり ${Math.max(0, paint.time).toFixed(1)} 秒`, 30, 56, 18, paint.time < 6 ? '#e8414b' : '#2b2233', 'left');
  const bx = 250, by = 38, bw = 380, bh = 20;
  ctx.fillStyle = bike.color; rrect(ctx, bx, by, bw, bh, 8); ctx.fill();
  ctx.fillStyle = '#16161c'; rrect(ctx, bx, by, Math.max(10, bw * Math.min(1, cov)), bh, 8); ctx.fill();
  ctx.strokeStyle = '#2b2233'; rrect(ctx, bx, by, bw, bh, 8); ctx.stroke();
  ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 4; line(ctx, bx + bw * PAINT_GOAL, by - 6, bx + bw * PAINT_GOAL, by + bh + 6);
  text(`黒さ ${Math.floor(cov * 100)}%（目標 ${PAINT_GOAL * 100}%）`, bx + bw / 2, 24, 14, '#2b2233');
  }
  if (P.rhythm) { // リズムメーター（元ドラマー）
  hudBox(668, 212);
  drawDrum(712, 50, 1 + Math.max(0, 1 - ph / 0.18) * 0.25, near < 0.11);
  text('リズム塗り', 800, 30, 16);
  text(paint.combo > 0 ? `${paint.combo} コンボ` : '拍に合わせてタップ', 800, 55, paint.combo > 0 ? 17 : 12, paint.combo > 0 ? '#c2337a' : '#5b4f63');
  }
  if (P.missions && paint.spotted !== undefined) drawMissions();

  if (mode === 'paint' && !paint.done) {
    if (P.hints && paint.time > bike.time - 4) {
      text('ドラッグ／矢印キー＋Spaceで塗る。右のミッションにも挑戦！', W / 2, 496, 18, '#fff', 'center', '#2b2233', 5);
      text('「カッ」の拍に合わせてタップすると、ドカンと塗れる', W / 2, 522, 16, '#ffe14d', 'center', '#2b2233', 5);
    }
    if (P.cursor) { // カーソル（ブラシの大きさ＋スプレー缶）
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    circle(ctx, paint.cx, paint.cy, BRUSH); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(paint.cx + 22, paint.cy - 30); ctx.rotate(0.5);
    ctx.fillStyle = '#e8414b'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 2;
    rrect(ctx, -8, -4, 16, 30, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ccc'; ctx.fillRect(-4, -10, 8, 6); ctx.strokeRect(-4, -10, 8, 6);
    ctx.restore();
    }
  }
}

function paintResult() {
  backdrop = 'paint';
  if (paint.success) {
    const joke = {
      mama: '…カゴの名札だけ、なぜか塗れなかった。',
      kids: '…旗の「ちびっこ」の文字が、とても目立つ。',
      tandem: '…うしろの席が空いているのが、とても目立つ。',
    }[bike.kind];
    const ms = missionStates();
    bonus = { far: ms[0].st === 'ok', cat: ms[1].st === 'ok', heart: ms[2].st === 'ok' };
    const okN = ms.filter(m => m.st === 'ok').length;
    const rows = ms.map(m => `<li>${m.icon} ${m.label}：${m.st === 'ok' ? `<b class="ok">達成</b> → ${m.reward}` : '<span class="ng">失敗</span>'}</li>`).join('');
    showOverlay(
      `<h2>まっくろ！（${Math.floor(paint.cov * 100)}%）　ミッション ${okN}/3</h2>
       <p>${joke}</p>
       <ul class="missions">${rows}</ul>
       <p class="note">そのとき。遠くから「ピーポー…」という音。</p>`,
      [{ label: 'にげる（ステージ3へ）', primary: true, action: startRun }],
      'top'
    );
  } else {
    endingPaintFail();
  }
}

// ============================================================
// ステージ3：にげろ！（でも結局…）
// ============================================================
const GOAL_M = 500, PX_PER_M = 40, GOAL_PX = GOAL_M * PX_PER_M;
const GRAV = 2600, JUMP1 = 920, JUMP2 = 800, MAX_HITS = 3;
const POLICE_LINES = ['とまりなさ〜い', 'その自転車、さっきまで色がちがったよね？', 'ペンキ、まだ乾いてないよ〜', 'ヘルメットもかぶろうね〜', '人ごみ、すり抜けないで〜', 'リズムに乗らないで〜'];
const COUNT_WORDS = ['ワン', 'ツー', 'スリー', 'フォー！'];
const run = {};
const pl = {};

function startRun() {
  hideOverlay();
  mode = 'run';
  reachedRun = true;
  Object.assign(run, {
    t: 0, dist: 0, speed: 360, obs: [], nextSpawn: 700, hits: 0, inv: 0, slow: 0, shake: 0,
    police: 0.15, calm: 0, sirenT: 0.2, sirenHi: false, lineI: 0, lineT: 0,
    count: 2.0, countN: 0, beatT: BEAT / 2, step: -1, ang: 0, end: null, endT: 0, finalSpeed: 0,
    passes: 0, blockT: 0, crowdHint: false, saidKoban: false,
    maxHits: MAX_HITS + (bonus.heart ? 1 : 0), policeBase: bonus.far ? 0.08 : 0.3, catShield: bonus.cat ? 1 : 0,
  });
  if (bonus.far) run.police = -0.2;
  Object.assign(pl, { x: 330, y: GROUND, vy: 0, onGround: true, jumps: 2, sq: 0, sqCool: 0 });
  particles.length = 0; popups.length = 0;
}

function jump() {
  if (mode !== 'run' || run.count > 0 || run.end) return;
  if (pl.jumps <= 0) return;
  pl.sq = 0;
  if (pl.jumps === 2) { pl.vy = -JUMP1 * bike.jump; Sound.jump(); }
  else {
    pl.vy = -JUMP2 * bike.jump; Sound.jump2();
    for (let i = 0; i < 6; i++) particles.push({ x: pl.x - 20, y: pl.y - 10, vx: rand(-120, -40), vy: rand(-40, 60), r: rand(2, 4), life: 0.4, max: 0.4, color: '#ffffff' });
  }
  pl.jumps--; pl.onGround = false;
}

// ゴウの特技：体を細くして、人のすき間をすり抜ける
function squeeze() {
  if (mode !== 'run' || run.count > 0 || run.end) return;
  if (!pl.onGround || pl.sq > 0 || pl.sqCool > 0) return;
  pl.sq = bike.sqTime;
  Sound.whoosh();
  addPopup('スッ…', pl.x, pl.y - 190, '#5b4f63', 24);
}

function spawnObstacle() {
  const r = Math.random();
  let o;
  if (run.dist > 1800 && r < 0.2) o = { type: 'crowd', w: 130, h: 160, crowd: true };
  else if (r < 0.38) o = { type: 'cone', w: 34, h: 46 };
  else if (r < 0.52) o = { type: 'bin', w: 40, h: 58 };
  else if (r < 0.64) o = { type: 'puddle', w: 90, h: 12 };
  else if (r < 0.76) o = { type: 'cat', w: 46, h: 36, vx: -50 };
  else if (r < 0.88 && run.dist > 3000) o = { type: 'cones2', w: 100, h: 46 };
  else o = { type: 'onigiri', w: 30, h: 28, yOff: 200, pickup: true };
  o.x = W + 80;
  o.y = GROUND - (o.yOff || 0);
  run.obs.push(o);
  if (o.crowd && !run.crowdHint) {
    run.crowdHint = true;
    addPopup('人の列！ ↓ か左側タップで、すり抜け', W / 2, 150, '#c2337a', 26, 2.2);
  }
}

function hitPlayer(o) {
  if (run.inv > 0 || run.end) return;
  if (run.catShield > 0) { // ネコの恩返し
    run.catShield--; run.inv = 1.0; run.shake = 0.15;
    Sound.meow();
    if (o.type === 'cat') o.flee = true;
    addPopup('ネコが守ってくれた！', pl.x, pl.y - 200, '#d97a00', 26, 1.4);
    return;
  }
  run.hits++;
  run.inv = 1.3; run.slow = 0.6; run.shake = 0.3;
  Sound.hit();
  if (o.type === 'cat') { Sound.meow(); addPopup('ニャッ！？', o.x, o.y - 60, '#d97a00', 24); o.flee = true; }
  else if (o.type === 'puddle') addPopup('つるっ', pl.x, pl.y - 190, '#2b6a9a');
  else if (o.type === 'crowd') addPopup('すみません！', pl.x, pl.y - 190, '#c2337a');
  else addPopup(pick(['あいたっ', 'うわぁ', 'ペンキが〜']), pl.x, pl.y - 190);
  if (run.hits >= run.maxHits) {
    run.end = 'caught'; run.endT = 1.8;
    Sound.lose();
    addPopup('かくほ〜！', W / 2, 150, '#26408b', 52);
  }
}

function aabb(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

// ゴウが口で刻むドラム（8分音符ごと）
function onStep(s) {
  if (s < 8) { // カウント（スティックを4回）
    if (s % 2 === 0) { Sound.stick(); run.countN = s / 2 + 1; }
    return;
  }
  if (run.end === 'caught') return;
  if (run.end === 'escaped') { if (!run.crashed) { run.crashed = true; Sound.crash(); } return; }
  const k = s % 8;
  Sound.hat();
  if (k === 0 || k === 4 || k === 5) Sound.kick();
  if (k === 2 || k === 6) Sound.snare(0.05);
  if (s % 32 >= 28 && k !== 6) Sound.snare(0.035); // 4小節ごとのフィル
}

function updateRun(dt) {
  run.t += dt;
  run.beatT += dt;
  while (run.beatT >= BEAT / 2) { run.beatT -= BEAT / 2; run.step++; onStep(run.step); }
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
    run.speed = Math.min(620, 360 + run.t * 7) * bike.speedMul;
    sp = run.speed * (run.slow > 0 ? 0.6 : 1);
    run.finalSpeed = sp;
  }
  run.slow -= dt; run.inv -= dt; run.blockT -= dt; run.shake = Math.max(0, run.shake - dt);
  run.dist += sp * dt;
  run.ang += sp * dt / 30;

  // 自分
  pl.vy += GRAV * dt; pl.y += pl.vy * dt;
  if (pl.y >= GROUND) { pl.y = GROUND; pl.vy = 0; pl.onGround = true; pl.jumps = 2; }
  if (pl.sq > 0) { pl.sq -= dt; if (pl.sq <= 0) pl.sqCool = 0.25; }
  else pl.sqCool = Math.max(0, pl.sqCool - dt);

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
    if (o.x < -160 || o.y < -100) { run.obs.splice(i, 1); continue; }
    if (o.used || o.flee) continue;
    const ob = o.crowd
      ? { x: o.x - o.w / 2 + 8, y: -1000, w: o.w - 16, h: o.y + 1000 } // 人の列は、跳んでも越えられない
      : { x: o.x - o.w / 2 + 4, y: o.y - o.h + 4, w: o.w - 8, h: o.h - 4 };
    if (!aabb(pb, ob)) continue;
    o.used = true;
    if (o.pickup) {
      run.calm = Math.min(0.3, run.calm + 0.15); Sound.yum();
      addPopup('おにぎり！ちょっと離れた', o.x, o.y - 40, '#1f8a4c', 22);
      run.obs.splice(i, 1);
    } else if (o.crowd && pl.sq > 0) {
      o.passed = true; run.passes++;
      run.calm = Math.min(0.4, run.calm + 0.12); run.blockT = 2.2;
      Sound.whoosh(); Sound.crash();
      addPopup('すり抜け成功！', pl.x, pl.y - 200, '#1f8a4c', 30);
    } else {
      hitPlayer(o);
    }
  }

  // パトカーの近さ
  run.calm = Math.max(0, run.calm - 0.008 * dt);
  let target = run.policeBase + run.hits * 0.24 - run.calm;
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

function drawPedestrian(c, x, y, col, lean = 0) {
  c.save(); c.translate(x, y); c.rotate(lean); c.lineCap = 'round';
  c.strokeStyle = '#3b3b48'; c.lineWidth = 10; line(c, -7, -50, -8, -4); line(c, 7, -50, 8, -4);
  c.fillStyle = col; c.strokeStyle = '#2b2233'; c.lineWidth = 3;
  rrect(c, -18, -110, 36, 64, 12); c.fill(); c.stroke();
  c.fillStyle = '#ffdcb8'; circle(c, 0, -132, 20); c.fill(); c.stroke();
  c.fillStyle = '#3a2a20'; c.beginPath(); c.arc(0, -136, 21, Math.PI, 0); c.closePath(); c.fill();
  c.fillStyle = '#2b2233'; circle(c, -6, -130, 2.5); c.fill(); circle(c, 6, -130, 2.5); c.fill();
  c.fillStyle = '#5b4a3a'; rrect(c, 12, -80, 16, 22, 3); c.fill(); c.stroke();
  c.restore();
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
      drawCat(ctx, x, y, 1.1, { color: '#f2a65a', surprised: o.flee });
      break;
    case 'crowd': {
      const open = o.passed ? 14 : 0;
      drawPedestrian(ctx, x - 42 - open, y, '#6aa5e8', o.passed ? -0.12 : 0);
      drawPedestrian(ctx, x, y, '#e88a6a', 0);
      drawPedestrian(ctx, x + 42 + open, y, '#8bc96a', o.passed ? 0.12 : 0);
      if (o.passed) text('わっ', x, y - 186, 22, '#c2337a', 'center', '#fff', 5);
      else if (!o.used) text('ぎゅうぎゅう', x, y - 186, 18, '#2b2233', 'center', '#fff', 5);
      break;
    }
    case 'onigiri': {
      const by = y + Math.sin(run.t * 5) * 4;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(x, by - 30); ctx.quadraticCurveTo(x + 22, by - 2, x + 14, by); ctx.lineTo(x - 14, by); ctx.quadraticCurveTo(x - 22, by - 2, x, by - 30); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1f3b2a'; ctx.fillRect(x - 9, by - 12, 18, 12);
      break;
    }
  }
}

function drawRun(P = RUN_ALL) {
  if (P.world) {
  const shx = run.shake > 0 ? rand(-6, 6) : 0, shy = run.shake > 0 ? rand(-4, 4) : 0;
  ctx.save(); ctx.translate(shx, shy);
  drawStreet(run.dist || 0, run.t || 0);
  // ゴールの先にある、こうばん
  const kx = pl.x + (GOAL_PX + 380 - run.dist);
  if (kx < W + 50) { drawKoban(ctx, kx, GROUND); drawOfficer(ctx, kx + 230, GROUND, 0.9); }
  for (const o of run.obs) drawObstacle(o);
  // 自分（無敵中は点滅。すり抜け中は細くなる）
  const blink = run.inv > 0 && Math.floor(run.inv * 12) % 2 === 0;
  if (!blink) {
    const thin = pl.sq > 0;
    const expr = run.end === 'caught' ? 'sad' : thin ? 'grin' : run.inv > 0.6 ? 'ouch' : 'panic';
    if (thin) { ctx.save(); ctx.translate(pl.x, pl.y); ctx.scale(0.4, 1.03); ctx.translate(-pl.x, -pl.y); }
    drawRider(ctx, pl.x, pl.y, { kind: bike.kind, color: '#16161c', ang: run.ang || 0, expr, sweat: !thin });
    if (run.catShield > 0) drawCat(ctx, pl.x - (bike.kind === 'tandem' ? 92 : 50), pl.y - (bike.kind === 'kids' ? 50 : 66), 0.75, { color: '#f2a65a' });
    if (thin) {
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { const yy = pl.y - 30 - i * 35; line(ctx, pl.x - 80 - i * 8, yy, pl.x - 36, yy); }
    }
  }
  // パトカー
  const cx = lerp(-260, 120, clamp(run.police, -0.3, 1.1));
  drawPoliceCar(ctx, cx, GROUND + 4, run.t || 0);
  if (cx + 200 > 40 && run.end !== 'escaped') {
    const say = run.end === 'caught' ? 'はい、そこまで〜' : run.blockT > 0 ? 'すみませ〜ん、通してくださ〜い' : POLICE_LINES[run.lineI];
    bubble(clamp(cx + 120, PORTRAIT ? 330 : 120, W - 120), GROUND - 130, say, 16);
  }
  ctx.restore();
  }

  if (P.hud) {
  hudBox(14, 640);
  text('ステージ3　にげろ！（でも…）', 30, 30, 20, '#2b2233', 'left');
  let hearts = '';
  for (let i = 0; i < run.maxHits; i++) hearts += i < run.maxHits - run.hits ? '♥' : '♡';
  text(hearts, 30, 56, 18, '#e8414b', 'left');
  text('すり抜け ' + (run.passes || 0), 118, 56, 15, '#1f8a4c', 'left');
  const m = Math.min(GOAL_M, Math.floor((run.dist || 0) / PX_PER_M));
  const bx = 250, by = 38, bw = 380, bh = 20;
  ctx.fillStyle = '#ddd'; rrect(ctx, bx, by, bw, bh, 8); ctx.fill();
  ctx.fillStyle = '#35b37a'; rrect(ctx, bx, by, Math.max(10, bw * m / GOAL_M), bh, 8); ctx.fill();
  ctx.strokeStyle = '#2b2233'; rrect(ctx, bx, by, bw, bh, 8); ctx.stroke();
  text(`${m} / ${GOAL_M} m`, bx + bw / 2, 24, 14);
  }

  if (P.buttons && mode === 'run' && !run.end) { // 画面ボタン（スマホ用。PCではキーの目印）
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
    rrect(ctx, 16, 474, 210, 52, 14); ctx.fill(); ctx.stroke();
    rrect(ctx, W - 226, 474, 210, 52, 14); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1;
    text('↓ すり抜け', 121, 500, 20, pl.sq > 0 ? '#1f8a4c' : '#2b2233');
    text('↑ ジャンプ', W - 121, 500, 20);
  }
  if (P.count && mode === 'run' && run.count > 0) {
    text(COUNT_WORDS[clamp(run.countN - 1, 0, 3)], W / 2, H / 2 - 80, 64, '#fff', 'center', '#2b2233', 10);
    text('（元ドラマーのカウント）', W / 2, H / 2 - 30, 18, '#fff', 'center', '#2b2233', 5);
    text('ジャンプ：Space／↑／右側タップ　すり抜け：↓／左側タップ', W / 2, H / 2 + 12, 20, '#fff', 'center', '#2b2233', 6);
  }
}

// ============================================================
// エンディング（どれも、自転車は持ち主のもとへ）
// ============================================================
function endButtons(fromRun) {
  const b = [{ label: 'もう一回（自転車えらびから）', primary: true, action: startSelect }];
  if (fromRun) b.push({ label: '同じ自転車でステージ3だけ', action: startRun });
  else b.push({ label: '同じ自転車で塗りなおす', action: startPaint });
  b.push({ label: 'タイトルへ', action: goTitle });
  return b;
}
function endingPaintFail() {
  backdrop = 'endPaint';
  showOverlay(
    `<p class="end">END：まだらのごめんなさい</p>
     <p>時間切れ。まだらの自転車を見て、持ち主がひとこと。<b>「…それ、わたしのだよね？」</b><br>
     ゴウは得意のすり抜けで逃げようとした。でも持ち主は、すき間を作らなかった。<br>
     ゴウは素直に自転車を返して、ペンキを全部落として、深く謝った。</p>
     <p class="score">黒さ ${Math.floor(paint.cov * 100)}%（目標 ${PAINT_GOAL * 100}%）／ リズム塗り 最高 ${paint.best} コンボ</p>`,
    endButtons(false), 'top'
  );
}
function endingCaught() {
  backdrop = 'endCaught';
  showOverlay(
    `<p class="end">END：お説教3時間コース（＋1時間）</p>
     <p>ゴウは、おまわりさんに、やさしく、なが〜く説教された。<br>
     説教のあいだ、ひざでずっとリズムを刻んでいたので、さらに1時間のびた。<br>
     自転車は持ち主のもとへ。ゴウは菓子折りを持って謝りに行った。</p>
     <p class="score">走ったきょり ${Math.min(GOAL_M, Math.floor(run.dist / PX_PER_M))} m ／ すり抜け ${run.passes} 回</p>`,
    endButtons(true), 'top'
  );
}
function endingEscaped() {
  backdrop = 'endEscaped';
  Sound.sorry();
  showOverlay(
    `<p class="end">END：にげた先は、こうばんでした</p>
     <p>逃げ切った…と思ったら、目の前は交番だった。<br>
     ゴウは自転車を持ち主に返して、全力で謝った。ペンキは水性だったので、すぐ落ちた。<br>
     お詫びに、エアドラムを一曲ささげた。…それは、いらなかった。</p>
     <p class="score">ぶつかった回数 ${run.hits} 回 ／ すり抜け ${run.passes} 回 ／ タイム ${run.t.toFixed(1)} 秒</p>`,
    endButtons(true), 'top'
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
    drawBike(ctx, 440, 470, { kind: 'tandem', color: BIKES.tandem.color });
    drawBike(ctx, 640, 470, { kind: 'mama', color: BIKES.mama.color });
    drawBike(ctx, 820, 470, { kind: 'kids', color: BIKES.kids.color });
    // スティックで、ついリズムをとってしまう
    const hit = Math.floor(globalT * 4) % 2 === 0;
    drawGou(ctx, 160, 470, 1.3, { expr: 'panic', sweat: true, sticks: hit ? 1 : 2 });
    text('？', 520, 270 + Math.sin(globalT * 3) * 6, 56, '#2b2233', 'center', '#fff', 8);
    text('？', 740, 280 + Math.cos(globalT * 3) * 6, 44, '#2b2233', 'center', '#fff', 8);
    text('〜 画面の外で、なぜか3台あつまった 〜', W / 2, 515, 26, '#fff', 'center', '#2b2233', 7);
  },
  select: drawSelect,
  paint: drawPaint,
  run: drawRun,
  endPaint() {
    if (!bgGarage) buildGarage();
    ctx.drawImage(bgGarage, 0, 0, W, H);
    drawBike(ctx, 500, 470, { kind: bike.kind, color: bike.color, blobs: true });
    drawGou(ctx, 320, 470, 1.25, { bow: true, expr: 'bow', spots: 4, sweat: true });
    drawOwner(ctx, 680, 470, 1.25, { expr: 'hmm', cross: true });
    bubble(680, 250, '…それ、わたしのだよね？', 18);
    bubble(300, 330, 'ごめんなさい！', 20);
  },
  endCaught() {
    drawStreet(0, globalT);
    drawOfficer(ctx, 560, GROUND, 1.25, { finger: true });
    drawGou(ctx, 400, GROUND, 1.2, { bow: true, expr: 'bow', sweat: true });
    drawBike(ctx, 790, GROUND, { kind: bike.kind, color: '#16161c' });
    drawOwner(ctx, 890, GROUND, 1.1, {});
    bubble(560, 250, 'ひざでリズムをとらない！', 18);
    const tap = Math.floor(globalT * 4) % 2 === 0;
    if (tap) text('♪', 352, GROUND - 60, 26, '#c2337a', 'center', '#fff', 5);
    text('〜 3時間後 〜', 160, 500, 30, '#fff', 'center', '#2b2233', 7);
  },
  endEscaped() {
    drawStreet(0, globalT);
    drawKoban(ctx, 690, GROUND);
    drawOfficer(ctx, 640, GROUND, 1.1, {});
    drawOwner(ctx, 520, GROUND, 1.15, { expr: 'hmm' });
    const hit = Math.floor(globalT * 4) % 2 === 0;
    drawGou(ctx, 340, GROUND, 1.2, { expr: 'grin', sweat: true, sticks: hit ? 1 : 2 });
    drawBike(ctx, 170, GROUND, { kind: bike.kind, color: '#7a7a86' });
    bubble(520, 250, 'エアドラムは、いらない…', 18);
    bubble(330, 260, 'おわびの一曲です！', 18);
  },
};

// ============================================================
// 縦画面（スマホを縦に持ったとき）
// ゲームのルールと座標はそのまま。描く場所と大きさだけを変える
// ============================================================
const PAINT_ALL = { bg: 1, window: 1, bike: 1, gou: 1, judge: 1, hud: 1, rhythm: 1, missions: 1, cursor: 1, hints: 1 };
const RUN_ALL = { world: 1, hud: 1, buttons: 1, count: 1 };
const PV = { s: 0.915, tx: -250 * 0.915, ty: 176 - 70 * 0.915 }; // 塗るステージの自転車
const RV = { s: 0.75, tx: -160 * 0.75, ty: 110 };                 // 逃げるステージの道
const HUD_V = { s: 0.8, tx: 8 - 14 * 0.8, ty: 44 - 12 * 0.8 };   // 上の情報欄
const BAND_S = 0.72, BAND_Y = 531;                                // 前置き・結末の絵
const BAND_CENTER = { title: 460, howto: 460, story: 490, endPaint: 500, endCaught: 640, endEscaped: 470 };
const GARAGE_SCENES = { story: 1, endPaint: 1 };

function withView(v, fn) { ctx.save(); ctx.translate(v.tx, v.ty); ctx.scale(v.s, v.s); fn(); ctx.restore(); }
function viewFor(m) { return m === 'paint' ? PV : m === 'run' ? RV : null; }
function toWorld(q) {
  if (!PORTRAIT) return q;
  const v = viewFor(mode);
  return v ? { x: (q.x - v.tx) / v.s, y: (q.y - v.ty) / v.s } : q;
}

// 粒は絵と同じ場所に。文字は画面の外にはみ出さないように寄せる
function drawFxIn(v) {
  withView(v, () => {
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color; circle(ctx, p.x, p.y, p.r); ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
  for (const p of popups) {
    const size = Math.round(p.size * Math.max(v.s, 0.85));
    ctx.font = `bold ${size}px ${FONT}`;
    const half = Math.min(ctx.measureText(p.t).width / 2 + 8, LW / 2 - 4);
    const x = clamp(v.tx + p.x * v.s, half, LW - half), y = clamp(v.ty + p.y * v.s, 50, LH - 30);
    ctx.globalAlpha = clamp(p.life * 2, 0, 1);
    text(p.t, x, y, size, p.color, 'center', '#fff', 6);
  }
  ctx.globalAlpha = 1;
}

function portraitGarageBg() {
  if (!bgGarage) buildGarage();
  const s = LH / H;
  ctx.drawImage(bgGarage, (LW - W * s) / 2, 0, W * s, LH);
}

// ---------- ステージ1：縦に3枚 ----------
const PCARD = { x: 14, w: 512, h: 226, ys: [118, 354, 590] };
const POK = { x: 150, y: 890, w: 240, h: 56 };

function selectTapPortrait(x, y) {
  if (x > POK.x && x < POK.x + POK.w && y > POK.y && y < POK.y + POK.h) { confirmBike(); return; }
  for (let i = 0; i < 3; i++) {
    if (x > PCARD.x && x < PCARD.x + PCARD.w && y > PCARD.ys[i] && y < PCARD.ys[i] + PCARD.h) {
      if (sel.i === i) confirmBike(); else { sel.i = i; Sound.click(); }
      return;
    }
  }
}

function drawSelectPortrait() {
  portraitGarageBg();
  ctx.fillStyle = 'rgba(30,20,30,0.25)'; ctx.fillRect(0, 0, LW, LH);
  ctx.fillStyle = 'rgba(255,252,240,0.92)'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, 8, 44, 524, 64, 14); ctx.fill(); ctx.stroke();
  text('ステージ1　自転車をえらぶ', 22, 64, 20, '#2b2233', 'left');
  text('タップでえらぶ。もう一度タップで決定', 22, 90, 14, '#5b4f63', 'left');
  BIKE_KEYS.forEach((k, i) => {
    const b = BIKES[k], on = sel.i === i;
    const y0 = PCARD.ys[i] + (on ? Math.sin(globalT * 5) * 2 : 0);
    ctx.fillStyle = on ? '#fffbe6' : 'rgba(255,252,240,0.85)';
    ctx.strokeStyle = on ? '#ffcc00' : '#2b2233'; ctx.lineWidth = on ? 7 : 3;
    rrect(ctx, PCARD.x, y0, PCARD.w, PCARD.h, 18); ctx.fill(); ctx.stroke();
    const sc = b.scale * 0.72;
    ctx.save(); ctx.translate(150 + b.off * sc, y0 + 165); ctx.scale(sc, sc);
    drawBike(ctx, 0, 0, { kind: k, color: b.color, ang: on ? globalT * 3 : 0 });
    ctx.restore();
    text(b.name, 290, y0 + 38, 19, '#2b2233', 'left');
    text('ぬりやすさ ' + stars(b.paint), 290, y0 + 76, 16, '#2b2233', 'left');
    text('はやさ　　 ' + stars(b.speed), 290, y0 + 102, 16, '#2b2233', 'left');
    text('すり抜け　 ' + stars(b.squeeze), 290, y0 + 128, 16, '#2b2233', 'left');
    text(b.desc[0], 290, y0 + 166, 14, '#5b4f63', 'left');
    text(b.desc[1], 290, y0 + 190, 14, '#5b4f63', 'left');
  });
  ctx.fillStyle = 'rgba(255,252,240,0.95)'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, 8, 826, 524, 54, 14); ctx.fill(); ctx.stroke();
  drawGouHead(ctx, 42, 856, { expr: 'grin' });
  text(BIKES[BIKE_KEYS[sel.i]].say, 78, 853, 16, '#2b2233', 'left');
  const pulse = 1 + Math.sin(globalT * 6) * 0.03;
  ctx.save(); ctx.translate(POK.x + POK.w / 2, POK.y + POK.h / 2); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffe14d'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, -POK.w / 2, -POK.h / 2, POK.w, POK.h, 14); ctx.fill(); ctx.stroke();
  text('これにする！', 0, 1, 22);
  ctx.restore();
}

// ---------- ステージ2：上に情報、真ん中に自転車、下にゴウ ----------
function drawMissionsRow(x, y, w, h) {
  const ms = missionStates(), cw = w / 3;
  ctx.fillStyle = 'rgba(255,252,240,0.93)'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 3;
  rrect(ctx, x, y, w, h, 12); ctx.fill(); ctx.stroke();
  ms.forEach((m, i) => {
    const cx = x + cw * i + cw / 2;
    if (m.st !== 'run') {
      ctx.fillStyle = m.st === 'ok' ? 'rgba(53,179,122,0.2)' : 'rgba(232,65,75,0.14)';
      rrect(ctx, x + cw * i + 4, y + 4, cw - 8, h - 8, 8); ctx.fill();
    }
    text(m.icon + m.label, cx, y + 19, 13);
    text(m.sub, cx, y + 39, 12, '#5b4f63');
    const st = m.st === 'ok' ? ['✔ 達成', '#1f8a4c'] : m.st === 'ng' ? ['✖ 失敗', '#e8414b'] : ['挑戦中', '#9a8fa3'];
    text(st[0], cx, y + 57, 12, st[1]);
  });
}

function drawPaintPortrait() {
  portraitGarageBg();
  withView(PV, () => drawPaint({ bike: 1, cursor: 1 }));
  withView(HUD_V, () => drawPaint({ hud: 1 }));
  withView({ s: 0.8, tx: 8 - 668 * 0.8, ty: 108 - 12 * 0.8 }, () => drawPaint({ rhythm: 1 }));
  if (paint.spotted !== undefined) drawMissionsRow(186, 98, 346, 70);
  withView({ s: 1.15, tx: 14 - 32 * 1.15, ty: 580 - 82 * 1.15 }, () => drawPaint({ window: 1 }));
  withView({ s: 1.1, tx: 330 - 140 * 1.1, ty: 945 - 470 * 1.1 }, () => drawPaint({ gou: 1 }));
  withView({ s: 1, tx: 470 - 900, ty: 950 - 500 }, () => drawPaint({ judge: 1 }));
  if (mode === 'paint' && !paint.done && paint.time > bike.time - 4) {
    text('なぞって塗る。ミッションにも挑戦', LW / 2, 520, 18, '#fff', 'center', '#2b2233', 5);
    text('「カッ」に合わせてタップすると、ドカン', LW / 2, 546, 16, '#ffe14d', 'center', '#2b2233', 5);
  }
  drawFxIn(PV);
}

// ---------- ステージ3：上に道、下に大きなボタン ----------
function drawRunPortrait() {
  const viewH = H * RV.s, by = RV.ty + viewH;
  ctx.fillStyle = '#7cc7ff'; ctx.fillRect(0, 0, LW, RV.ty + 2);
  ctx.save(); ctx.beginPath(); ctx.rect(0, RV.ty, LW, viewH); ctx.clip();
  withView(RV, () => drawRun({ world: 1, count: 1 }));
  ctx.restore();
  ctx.fillStyle = '#6d6a75'; ctx.fillRect(0, by - 1, LW, LH - by + 1);
  withView(HUD_V, () => drawRun({ hud: 1 }));
  // パトカーが画面の外（左）にいるとき
  const cx = lerp(-260, 120, clamp(run.police || 0, -0.3, 1.1));
  if (mode === 'run' && run.count <= 0 && run.end !== 'escaped' && cx + 200 < 175) {
    text('◀ おまわりさん', 12, RV.ty + 368, 16, '#fff', 'left', '#26408b', 5);
  }
  if (mode === 'run' && !run.end) {
    const bt = by + 36, bh = LH - bt - 36, bw = LW / 2 - 18;
    [['↓', 'すり抜け', 12, pl.sq > 0], ['↑', 'ジャンプ', LW / 2 + 6, false]].forEach(([ar, lb, x, on]) => {
      ctx.fillStyle = on ? '#bff0d4' : 'rgba(255,255,255,0.88)'; ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 4;
      rrect(ctx, x, bt, bw, bh, 24); ctx.fill(); ctx.stroke();
      text(ar, x + bw / 2, bt + bh / 2 - 34, 72);
      text(lb, x + bw / 2, bt + bh / 2 + 44, 28);
    });
  }
  drawFxIn(RV);
}

// ---------- 前置き・結末：上に文章、下に絵 ----------
// 上寄せの文章パネルがあれば、そのすぐ下に絵を置く
function bandY() {
  const pnl = overlay.classList.contains('top') && overlay.querySelector('.panel');
  if (!pnl) return BAND_Y;
  const r = pnl.getBoundingClientRect(), c = canvas.getBoundingClientRect();
  const top = (r.bottom - c.top) / c.height * LH, bandH = H * BAND_S;
  return clamp(top + Math.max(30, (LH - top - bandH) / 2 - 30), 160, LH - bandH - 20);
}
function drawBandScene(name) {
  const y = bandY(), bottom = y + H * BAND_S;
  const v = { s: BAND_S, tx: clamp(LW / 2 - (BAND_CENTER[name] || 480) * BAND_S, LW - W * BAND_S, 0), ty: y }; // 絵が画面の端まで届くように
  if (GARAGE_SCENES[name]) {
    portraitGarageBg();
    ctx.fillStyle = '#8f8a80'; ctx.fillRect(0, bottom - 2, LW, LH);
  } else {
    ctx.fillStyle = '#7cc7ff'; ctx.fillRect(0, 0, LW, y + 2);
    ctx.fillStyle = '#6d6a75'; ctx.fillRect(0, bottom - 2, LW, LH);
  }
  withView(v, scenes[name]);
  drawFxIn(v);
}

function drawPortrait(name) {
  if (name === 'paint') drawPaintPortrait();
  else if (name === 'run') drawRunPortrait();
  else if (name === 'select') drawSelectPortrait();
  else drawBandScene(scenes[name] ? name : 'title');
}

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

  ctx.clearRect(0, 0, LW, LH);
  const scene = mode === 'overlay' ? backdrop : mode;
  if (PORTRAIT) drawPortrait(scene);
  else { (scenes[scene] || scenes.title)(); drawFx(); }
  requestAnimationFrame(loop);
}

fitCanvas();
buildMask();
buildGarage();
goTitle();
requestAnimationFrame(loop);
