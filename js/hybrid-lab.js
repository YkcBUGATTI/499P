/* ==========================================================================
   Ferrari 499P · Pit-Wall Hybrid Power Split Simulator (#hybridLab)
   Enforces FIA LMH 190 km/h AWD Threshold & 500 kW Cap vs Modificata 870 cv
   ========================================================================== */
(function () {
  'use strict';

  var lab = document.getElementById('hybridLab');
  if (!lab) return;

  var isEn = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
  function txt(zh, en) { return isEn ? en : zh; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  var MAX_SPEED = 340;

  var elSpeed = document.getElementById('hlabSpeed');
  var elTotal = document.getElementById('hlabTotal');
  var elDrive = document.getElementById('hlabDrive');
  var elRegime = document.getElementById('hlabRegime');

  var elIceVal = document.getElementById('hlabIceVal');
  var elIceBar = document.getElementById('hlabIceBar');
  var elMgukVal = document.getElementById('hlabMgukVal');
  var elMgukBar = document.getElementById('hlabMgukBar');
  var elTotCap = document.getElementById('hlabTotCap');
  var elTotBar = document.getElementById('hlabTotBar');

  var elSlider = document.getElementById('hlabSlider');
  var elThresh = document.getElementById('hlabThreshMark');
  var elP2pBtn = document.getElementById('hlabP2pBtn');

  var modeBtns = Array.prototype.slice.call(lab.querySelectorAll('[data-hlab-mode]'));
  var sectorBtns = Array.prototype.slice.call(lab.querySelectorAll('[data-hlab-speed], [data-hlab-regen]'));

  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var prefersReduced = !!(motionQuery && motionQuery.matches);

  var state = {
    mode: 'lmh',       // 'lmh' | 'modificata'
    speed: 248,        // 0 .. 340 km/h
    braking: false,
    p2p: 0,            // seconds remaining (0 .. 7.0)
    inView: false,
    rafId: null,
    lastTs: 0
  };

  function compute() {
    var spd = Math.round(clamp(state.speed, 0, MAX_SPEED));
    if (spd === 0) state.braking = false;

    var iceKw = 0;
    var mgukKw = 0;
    var totalKw = 0;
    var drive = txt('待命', 'IDLE');
    var driveCls = '';
    var regime = state.mode === 'lmh'
      ? txt('LMH · 500 kW 上限', 'LMH · 500 kW CAP')
      : txt('MODIFICATA · 无限制', 'MODIFICATA · UNRESTRICTED');

    if (spd === 0) {
      iceKw = 0;
      mgukKw = 0;
      totalKw = 0;
      drive = txt('待命', 'IDLE');
    } else if (state.braking) {
      iceKw = 0;
      mgukKw = -200;
      totalKw = 0;
      drive = txt('ERS 回收', 'ERS REGEN');
      driveCls = 'is-cyan';
      regime = txt('重刹前轴回充 800 V', 'HEAVY BRAKE · 800V HARVEST');
    } else if (state.mode === 'lmh') {
      if (spd < 190) {
        mgukKw = 0;
        iceKw = Math.round(clamp(140 + (spd / 190) * 360, 140, 500));
        totalKw = iceKw;
        drive = 'RWD (<190)';
      } else {
        mgukKw = 200;
        iceKw = 300;
        totalKw = 500;
        drive = txt('AWD 介入', 'AWD ACTIVE');
        driveCls = 'is-gold';
      }
    } else {
      var p2pOn = state.p2p > 0;
      mgukKw = 200;
      iceKw = p2pOn ? 440 : 320;
      totalKw = iceKw + mgukKw; // 520 kW nominal, 640 kW (870 cv) P2P
      drive = p2pOn ? 'P2P +120 kW' : txt('全域 AWD', 'FULL AWD');
      driveCls = p2pOn ? 'is-red' : 'is-gold';
      if (p2pOn) {
        regime = txt('P2P 释放 · 剩余 ', 'P2P ACTIVE · ') + state.p2p.toFixed(1) + 's';
      }
    }

    return {
      speed: spd,
      iceKw: iceKw,
      mgukKw: mgukKw,
      totalKw: totalKw,
      cv: Math.round(totalKw * 1.35962),
      capKw: state.mode === 'lmh' ? 500 : 640,
      drive: drive,
      driveCls: driveCls,
      regime: regime
    };
  }

  function render() {
    var d = compute();

    if (elSpeed) elSpeed.innerHTML = d.speed + '<em>km/h</em>';
    if (elTotal) {
      elTotal.innerHTML = d.totalKw + '<em>kW</em> <small>(' + d.cv + ' cv)</small>';
      elTotal.classList.toggle('is-red', state.p2p > 0 && d.speed > 0 && !state.braking);
    }
    if (elDrive) {
      elDrive.textContent = d.drive;
      elDrive.className = 'hlab-val mono' + (d.driveCls ? ' ' + d.driveCls : '');
    }
    if (elRegime) elRegime.textContent = d.regime;

    if (elIceVal) elIceVal.textContent = d.iceKw + ' kW';
    if (elIceBar) elIceBar.style.width = Math.round((d.iceKw / 500) * 100) + '%';

    if (elMgukVal) elMgukVal.textContent = (d.mgukKw > 0 ? '+' : '') + d.mgukKw + ' kW';
    if (elMgukBar) {
      elMgukBar.style.width = Math.round((Math.abs(d.mgukKw) / 200) * 100) + '%';
      elMgukBar.classList.toggle('is-regen', d.mgukKw < 0);
    }

    if (elTotCap) elTotCap.textContent = d.totalKw + ' / ' + d.capKw + ' kW';
    if (elTotBar) elTotBar.style.width = Math.min(100, Math.round((d.totalKw / d.capKw) * 100)) + '%';

    if (elSlider) {
      var pct = ((d.speed / MAX_SPEED) * 100).toFixed(2) + '%';
      elSlider.value = String(d.speed);
      elSlider.style.setProperty('--pct', pct);
    }
    if (elThresh) {
      elThresh.classList.toggle('is-off', state.mode === 'modificata');
    }

    if (elP2pBtn) {
      var allowP2p = state.mode === 'modificata';
      elP2pBtn.disabled = !allowP2p;
      elP2pBtn.classList.toggle('is-active', state.p2p > 0);
      elP2pBtn.textContent = state.p2p > 0
        ? ('▲ P2P · ' + state.p2p.toFixed(1) + 's')
        : '▲ PUSH TO PASS (+120 kW · 7s)';
    }
  }

  function tick(ts) {
    if (!state.inView || state.p2p <= 0) {
      state.rafId = null;
      state.lastTs = 0;
      return;
    }
    if (!state.lastTs) state.lastTs = ts;
    var dt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;
    state.p2p = Math.max(0, state.p2p - dt);
    render();
    if (state.p2p > 0) state.rafId = requestAnimationFrame(tick);
    else {
      state.rafId = null;
      state.lastTs = 0;
    }
  }

  function startP2pLoop() {
    if (prefersReduced) {
      render();
      return;
    }
    if (!state.rafId && state.inView && state.p2p > 0) {
      state.lastTs = 0;
      state.rafId = requestAnimationFrame(tick);
    }
  }

  modeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var m = btn.getAttribute('data-hlab-mode');
      if (m !== 'lmh' && m !== 'modificata') return;
      state.mode = m;
      if (m === 'lmh') state.p2p = 0;
      modeBtns.forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      render();
    });
  });

  sectorBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var isRegen = btn.hasAttribute('data-hlab-regen');
      if (isRegen) {
        state.braking = true;
        state.p2p = 0;
        if (state.speed === 0) state.speed = 260;
      } else {
        var spd = parseInt(btn.getAttribute('data-hlab-speed'), 10);
        if (!isNaN(spd)) state.speed = clamp(spd, 0, MAX_SPEED);
        state.braking = false;
      }
      sectorBtns.forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });
      render();
    });
  });

  if (elP2pBtn) {
    elP2pBtn.addEventListener('click', function () {
      if (state.mode !== 'modificata') return;
      state.braking = false;
      if (state.speed === 0) state.speed = 248;
      state.p2p = 7.0;
      sectorBtns.forEach(function (b) {
        if (b.hasAttribute('data-hlab-regen')) b.classList.remove('is-active');
      });
      render();
      startP2pLoop();
    });
  }

  if (elSlider) {
    elSlider.addEventListener('input', function () {
      state.speed = clamp(parseInt(elSlider.value, 10) || 0, 0, MAX_SPEED);
      state.braking = false;
      sectorBtns.forEach(function (b) { b.classList.remove('is-active'); });
      render();
    });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        state.inView = en.isIntersecting;
        if (en.isIntersecting && state.p2p > 0) startP2pLoop();
        else if (!en.isIntersecting && state.rafId) {
          cancelAnimationFrame(state.rafId);
          state.rafId = null;
          state.lastTs = 0;
        }
      });
    }, { threshold: 0.1 }).observe(lab);
  } else {
    state.inView = true;
  }

  render();
})();
