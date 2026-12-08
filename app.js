(() => {
  'use strict';
  const ALL = window.ANIMALS;
  let ANIMALS = ALL, N = ALL.length;
  const KEY = 'animalRoulette.v1';
  const isTouch = 'ontouchstart' in window;

  // ---------- 設定 ----------
  const settings = Object.assign({ force: false, target: 'bear-single', threshold: 900, bear: 'bear-single' },
    (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  settings.force = false; // 起動のたびにフォースはOFFから始める
  if (!ALL.some(a => a.id === settings.target)) settings.target = ALL[0].id;
  if (settings.bear !== 'bear-three') settings.bear = 'bear-single';
  const isBear = a => a.id === 'bear-single' || a.id === 'bear-three';
  // くまは設定で選んだ方だけをホイールに載せる
  const activeList = () => ALL.filter(a => !isBear(a) || a.id === settings.bear);
  const resolveTarget = () => (settings.target === 'bear-single' || settings.target === 'bear-three') ? settings.bear : settings.target;
  const save = () => { try { const { force, ...rest } = settings; localStorage.setItem(KEY, JSON.stringify(rest)); } catch (e) {} }; // forceは保存しない

  // ---------- ホイール構築 ----------
  const wheel = document.getElementById('wheel');
  let items = [];
  function buildWheel() {
    ANIMALS = activeList(); N = ANIMALS.length;
    wheel.innerHTML = '';
    items = ANIMALS.map(makeItem);
    pos = 0; anim = null; lastResult = 0;
    if (typeof boxW !== 'undefined') layout();
  }
  function makeItem(a) {
    const el = document.createElement('div');
    el.className = 'item';
    const img = new Image();
    img.src = 'images/' + a.file;
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.onerror = () => { // 読み込み失敗時：1回だけ再試行、だめなら仮表示
      if (!img._r) { img._r = 1; setTimeout(() => { img.src = 'images/' + a.file + '?r=1'; }, 500); return; }
      const ph = document.createElement('div'); ph.className = 'ph'; ph.textContent = a.emoji;
      img.replaceWith(ph);
    };
    el.appendChild(img);
    wheel.appendChild(el);
    return el;
  }

  let pos = 0, anim = null, raf = 0, lastResult = 0; // lastResult: 直前に止まった動物のindex
  let H = 250, boxW = 300, boxH = 300;
  function layout() {
    const w = wheel.clientWidth, h = wheel.clientHeight;
    H = h * 0.30;
    boxW = Math.min(w * 0.82, 420);
    boxH = Math.min(H * 1.15, 340);
    items.forEach(el => {
      el.style.width = boxW + 'px'; el.style.height = boxH + 'px';
      el.style.marginLeft = -boxW / 2 + 'px'; el.style.marginTop = -boxH / 2 + 'px';
    });
    render();
  }

  // pos: 現在中央にある位置（小数）。整数 i のとき ANIMALS[i mod N] が中央。
  const mod = (a, n) => ((a % n) + n) % n;
  function render() {
    for (let i = 0; i < N; i++) {
      let d = mod(i - pos + N / 2, N) - N / 2; // -N/2 .. N/2
      const ad = Math.abs(d);
      const el = items[i];
      if (ad > 2.2) { if (el._v !== 0) { el.style.visibility = 'hidden'; el._v = 0; } continue; }
      if (el._v !== 1) { el.style.visibility = 'visible'; el._v = 1; }
      const s = Math.max(0.45, 1 - 0.42 * Math.min(ad, 1.2));
      const o = Math.max(0, Math.min(1, 1 - 0.62 * ad)) * (ad > 1 ? Math.max(0, 1 - (ad - 1) * 0.9) : 1);
      const y = d * H;
      el.style.transform = `translate3d(0,${y.toFixed(2)}px,0) scale(${s.toFixed(4)})`;
      el.style.opacity = (ad < 0.001 ? 1 : Math.max(o, 0.0)).toFixed(3);
      el.style.zIndex = String(100 - Math.round(ad * 10));
    }
  }

  // ---------- アニメーション（ease-out cubic。初速を指の速度に合わせる） ----------
  function startAnim(from, to, T, n = 3) {
    anim = { from, to, n, T: T * 1000, t0: performance.now() };
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    raf = 0;
    if (!anim) return;
    let t = (now - anim.t0) / anim.T;
    if (t >= 1) { pos = anim.to; anim = null; pos = mod(pos, N); lastResult = Math.round(pos) % N; render(); return; }
    const u = 1 - t;
    pos = anim.from + (anim.to - anim.from) * (1 - Math.pow(u, anim.n));
    render();
    raf = requestAnimationFrame(tick);
  }
  function stopAnim() { anim = null; pos = pos; }

  const targetIndex = () => Math.max(0, ANIMALS.findIndex(a => a.id === resolveTarget()));

  // 指を離した時の処理。vPx: 画面上のpx/秒（上向きが正 = posが増える方向）
  const FRICTION_S = 1.0; const TAIL_N = 5; // 大きいほど最後の減速が長くゆっくり   // 「自然な」滑走距離 = 初速(items/s) × この値
  function release(vPx) {
    const speed = Math.abs(vPx);
    lastSpeed = speed; updateLastSpeed();
    const dir = vPx >= 0 ? 1 : -1;
    const p0 = pos;
    if (speed < 120) { // ゆっくり → 最寄りに吸着
      const q = Math.round(p0);
      if (Math.abs(q - p0) > 0.001) startAnim(p0, q, 0.35); else { pos = mod(q, N); lastResult = Math.round(pos) % N; render(); }
      return;
    }
    let v0 = Math.min(speed / H, 22);           // items/s
    const d0 = v0 * FRICTION_S;                  // 自然な滑走距離(items)
    let q;
    if (settings.force && speed >= settings.threshold) {
      // フォース：対象位置のうち自然距離に最も近いものを選ぶ（最低でも少し回す）
      const T = targetIndex();
      const minD = Math.max(2.2, d0 * 0.65);
      let best = null;
      for (let m = -3; m <= 6; m++) {
        const cand = Math.floor(p0 / N) * N + T + m * N;
        const dist = (cand - p0) * dir;
        if (dist < minD) continue;
        if (best === null || Math.abs(dist - d0) < Math.abs(best - d0)) best = dist;
      }
      q = p0 + dir * best;
    } else {
      q = Math.round(p0 + dir * d0);
      // 強めのフリックでは、直前の結果と同じ動物には止まらないようにずらす（リストからは外さない）
      if (mod(q, N) === lastResult) q += dir * (Math.random() < 0.5 || N < 3 ? 1 : 2);
      if ((q - p0) * dir < 0.5) q = Math.round(p0) === p0 ? p0 + dir : Math.round(p0 + dir * 0.5);
    }
    const D = Math.abs(q - p0);
    const Tsec = Math.min(Math.max(TAIL_N * D / v0, 0.4), 9);
    startAnim(p0, q, Tsec, TAIL_N);
  }

  // ---------- 入力 ----------
  let dragging = false, lastY = 0, samples = [], lastSpeed = 0;
  const now = () => performance.now();
  function down(y) { stopAnim(); dragging = true; lastY = y; samples = [[now(), y]]; }
  function move(y) {
    if (!dragging) return;
    pos -= (y - lastY) / H; lastY = y;
    const t = now(); samples.push([t, y]);
    while (samples.length > 2 && t - samples[0][0] > 120) samples.shift();
    render();
  }
  function up() {
    if (!dragging) return; dragging = false;
    const t = now();
    const recent = samples.filter(s => t - s[0] <= 100);
    let v = 0;
    if (recent.length >= 2) {
      const a = recent[0], b = recent[recent.length - 1];
      const dt = (b[0] - a[0]) / 1000;
      if (dt > 0.005) v = -(b[1] - a[1]) / dt; // 上へ動かす = 正
    }
    release(v);
  }

  wheel.addEventListener('pointerdown', e => { wheel.setPointerCapture(e.pointerId); down(e.clientY); e.preventDefault(); });
  wheel.addEventListener('pointermove', e => { move(e.clientY); e.preventDefault(); });
  wheel.addEventListener('pointerup', up);
  wheel.addEventListener('pointercancel', up);
  document.addEventListener('touchmove', e => { if (!e.target.closest('#settings')) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());

  // Macのトラックパッド/マウスホイール
  let wheelTimer = 0, wheelY = 0;
  wheel.addEventListener('wheel', e => {
    e.preventDefault();
    if (!dragging) { down(0); wheelY = 0; }
    wheelY -= e.deltaY; move(wheelY);
    clearTimeout(wheelTimer); wheelTimer = setTimeout(up, 90);
  }, { passive: false });

  // ---------- フォース切替（見た目は「リセット」） ----------
  const forceBtn = document.getElementById('forceBtn'), dot = document.getElementById('forceDot');
  const showDot = () => forceBtn.classList.toggle('on', settings.force);
  forceBtn.addEventListener('click', () => { settings.force = !settings.force; save(); showDot(); });

  // ---------- 設定画面 ----------
  const panel = document.getElementById('settings'), grid = document.getElementById('grid');
  const thr = document.getElementById('thr'), thrOut = document.getElementById('thrOut');
  function buildGrid() {
    grid.innerHTML = '';
    activeList().forEach(a => {
      const b = document.createElement('button');
      b.className = a.id === resolveTarget() ? 'sel' : '';
      const img = new Image(); img.src = 'images/' + a.file; img.alt = '';
      img.onerror = () => { const e = document.createElement('span'); e.className = 'e'; e.textContent = a.emoji; img.replaceWith(e); };
      const l = document.createElement('span'); l.textContent = a.label;
      b.append(img, l);
      b.onclick = () => { settings.target = a.id; save(); buildGrid(); };
      grid.appendChild(b);
    });
  }
  const bearBtns = document.querySelectorAll('#bearSel button');
  function syncBear() { bearBtns.forEach(b => b.classList.toggle('sel', b.dataset.bear === settings.bear)); }
  bearBtns.forEach(b => b.onclick = () => {
    const wasTarget = resolveTarget() === settings.bear;
    settings.bear = b.dataset.bear; if (wasTarget) settings.target = settings.bear;
    save(); syncBear(); buildWheel(); buildGrid();
  });
  function updateLastSpeed() { document.getElementById('lastSpeed').textContent = lastSpeed ? Math.round(lastSpeed) : '―'; }
  document.getElementById('gearBtn').addEventListener('click', () => {
    syncBear(); buildGrid(); thr.value = settings.threshold; thrOut.textContent = settings.threshold + ' px/秒'; panel.hidden = false;
  });
  thr.addEventListener('input', () => { settings.threshold = +thr.value; thrOut.textContent = thr.value + ' px/秒'; save(); });
  document.getElementById('closeBtn').addEventListener('click', () => { panel.hidden = true; });

  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', layout);
  showDot(); buildWheel(); layout();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
