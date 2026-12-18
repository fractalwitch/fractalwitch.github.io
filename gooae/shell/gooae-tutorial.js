/* ═══════════════════════════════════════════════════════════════
   GOOAE HOW-TO-PLAY TUTORIAL · v1
   In-engine input playback, the pattern first built for
   "03 · Border Patrol From Beyond".

   A ghost goo fingertip plays the REAL game. Every gesture goes
   through the same down / move / up functions a real finger uses,
   so the tutorial can never drift out of sync with the rules.
   While it plays the page shows a "✧ HOW TO PLAY ✧" header with one
   caption at a time, and "TAP TO START" breathing in the footer.
   Any tap, Space or Enter ends the tutorial and starts the game.

   Load after the shell:
     <script src="/gooae/shell/gooae-shell.js" data-toy="..." ...></script>
     <script src="/gooae/shell/gooae-tutorial.js"></script>

   Then, once the game's functions exist:

     const tut = GooTutorial.create({
       input: {                         // the game's own input path
         down: (x, y) => inputDown(x, y),
         move: (x, y) => inputMove(x, y),
         up:   ()     => inputUp()
       },
       scenes: {                        // set the board up for a beat
         cage:   () => demoScene('cage'),
         patrol: () => demoScene('patrol')
       },
       takes: {                         // recorded or drawn gestures
         loop: () => circleTake(...)    // {dur, pts:[[t, x, y], ...]}
       },
       frame: {                         // optional: store takes relative to
         to:   (x, y) => [u, v],        // something on the board (a gate, a
         from: (u, v) => ({ x, y })     // ball) so they fit any screen
       },
       capTop: () => 200,               // optional: where the caption sits (px,
                                        // a CSS length, or a function giving px)
       plate: true,                     // optional: dark plates behind the caption
                                        // and TAP TO START
       tapBottom: 70,                   // optional: lift TAP TO START over a bottom HUD
       script: [                        // plain data, one beat per line
         { scene: 'cage' },
         { cap: 'Draw ONE closed loop around the glowing gate.' },
         { move: () => takeStart('loop'), d: 0.7 },
         { down: true }, { wait: 0.12 },
         { take: 'loop' },
         { up: true },
         { until: () => G.state === 'win', max: 0.8 },
         { cap: 'The loop becomes a portal ✧' },
         { wait: 2 }
       ],
       onStart: () => { G.demo = true; },     // no score, lives or saves
       onStop:  () => { G.demo = false; },
       start:   () => startGame(1)            // what "TAP TO START" does
     });
     tut.play();          // on load, when there is no saved run
     // in the game loop, BEFORE the board updates:
     tut.step(dt);        // or pass  autoStep: true  and skip this

   Beat keys (one or more per beat):
     scene:'name'       run scenes[name]() and forget cached takes
     cap:'text'         swap the caption (also read to screen readers)
     move:fn|{x,y}, d   glide the finger to a point over d seconds
     down:true / up:true  press / lift through the game's own input
     take:'name'        play a recorded gesture; ends early if the
                        game leaves its playing state (see busy)
     wait:s             hold for s seconds
     until:fn, max      hold until fn() is true or max seconds pass
     call:fn            run any function (spawn a ball, open a door)
   The script loops until the player taps.

   Recording a take: tut.recorder.arm(), then play the move for real;
   the next press-to-lift becomes a take. tut.recorder.json() gives
   the JSON to paste into  takes: { name: {...} }.

   ?preview=1 (Blossom bubbles): the finger plays silently, no text.
   Reduced motion: the footer stops breathing, the finger keeps moving.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.GooTutorial) return;

  var TAU = Math.PI * 2;
  // the finger has its own small canvas that moves with it, so a frame repaints
  // a fingertip, not the whole screen (cheap on phones, and under glass pills)
  var FW = 140, FH = 170, FX = 40, FY = 38;
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var ease = function (u) { return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; };
  var qs = new URLSearchParams(location.search);
  var isPreview = qs.has('preview');
  var html = document.documentElement;

  function reducedMotion() {
    if (window.GooShell) return window.GooShell.prefs.reducedMotion;
    return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ── styles, once ───────────────────────────────────────────── */
  function injectCss() {
    if (document.getElementById('gt-css')) return;
    var st = document.createElement('style');
    st.id = 'gt-css';
    st.textContent = [
      '.gt-layer{position:fixed;inset:0;z-index:2147482000;pointer-events:none}',
      '.gt-cv{position:absolute;left:0;top:0;width:'+FW+'px;height:'+FH+'px;display:none;will-change:transform}',
      'html.gt-on .gt-cv{display:block}',
      '.gt-head,.gt-tap{position:absolute;left:0;right:0;text-align:center;padding:0 20px;display:none}',
      'html.gt-on .gt-head,html.gt-on .gt-tap{display:block}',
      'html[data-gs-preview] .gt-head,html[data-gs-preview] .gt-tap{display:none!important}',
      '.gt-head{top:calc(80px + env(safe-area-inset-top,0px))}',
      '.gt-h{font:400 calc(13px*var(--gs-text,1))/1 Silkscreen,ui-monospace,monospace;letter-spacing:.22em;color:#FFCB37;text-shadow:0 0 12px rgba(255,203,55,.6)}',
      '.gt-cap{margin:12px auto 0;max-width:20em;min-height:2.7em;font:700 calc(clamp(17px,4.8vw,24px)*var(--gs-text,1))/1.3 Syne,system-ui,sans-serif;color:#F4E9FF;',
      '  text-shadow:0 0 18px rgba(176,0,255,.9),0 2px 0 #100817;transition:opacity .16s}',
      '.gt-tap{bottom:calc(30px + env(safe-area-inset-bottom,0px));font:400 calc(17px*var(--gs-text,1))/1 Silkscreen,ui-monospace,monospace;letter-spacing:.14em;color:#F4E9FF;',
      '  text-shadow:0 0 14px #FF4BBF,0 0 28px rgba(176,0,255,.7);animation:gt-flash 1.8s ease-in-out infinite}',
      '@keyframes gt-flash{0%,100%{opacity:.95}50%{opacity:.35}}',
      'html[data-gs-motion=reduce] .gt-tap{animation:none}',
      '@media (prefers-reduced-motion:reduce){.gt-tap{animation:none}}',
      'html[data-gs-contrast=high] .gt-cap{text-shadow:0 0 0 #000,0 2px 0 #000;background:rgba(16,8,23,.8);border-radius:14px;padding:6px 10px}',
      '.gt-help{all:unset;box-sizing:border-box;pointer-events:auto;cursor:pointer;min-width:40px;height:40px;display:inline-grid;place-items:center;border-radius:999px;',
      '  font:400 16px/1 Silkscreen,ui-monospace,monospace;color:#F4E9FF;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);',
      '  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}',
      '.gt-help:focus-visible{outline:3px solid #E8FF65;outline-offset:3px}',
      '.gt-help.gt-float{position:fixed;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147482001}',
      '.gt-plate .gt-cap{background:rgba(16,8,23,.66);border-radius:16px;padding:6px 12px;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}',
      '.gt-plate .gt-h{display:inline-block;background:rgba(16,8,23,.66);border-radius:999px;padding:6px 12px}',
      '.gt-tap.gt-plate span{display:inline-block;background:rgba(16,8,23,.66);border-radius:999px;padding:8px 16px}',
      '.gt-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}'
    ].join('\n');
    (document.head || html).appendChild(st);
  }

  /* ── the glossy goo fingertip ───────────────────────────────── */
  function drawFinger(c, g, rm, now) {
    if (g.vis < 0.02) return;
    var p = g.press, lift = 1 - p, w = 24, L = 96;
    c.save(); c.globalAlpha = g.vis;
    if (p > 0.05) {               // press ring
      c.strokeStyle = 'rgba(232,255,101,' + (0.7 * p) + ')'; c.lineWidth = 2;
      c.beginPath(); c.arc(g.x, g.y, 13 + (rm ? 0 : 4 * Math.sin(now * 9)), 0, TAU); c.stroke();
    }
    c.translate(g.x + lift * 7, g.y + lift * 9); c.rotate(-0.55);
    c.fillStyle = 'rgba(16,8,23,' + (0.35 * lift) + ')';           // hover shadow
    c.beginPath(); c.ellipse(10, 20, 13, 40, 0, 0, TAU); c.fill();
    c.translate(-lift * 3, -lift * 8);
    var sq = 1 + 0.08 * p; c.scale(sq, 1 / sq);
    c.beginPath(); c.moveTo(-w / 2, w / 2); c.arc(0, w / 2, w / 2, Math.PI, 0); c.lineTo(w / 2, L); c.lineTo(-w / 2, L); c.closePath();
    var gr = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    gr.addColorStop(0, '#FF4BBF'); gr.addColorStop(0.55, '#F4C8FF'); gr.addColorStop(1, '#B000FF');
    c.fillStyle = gr; c.fill(); c.lineWidth = 2.2; c.strokeStyle = '#100817'; c.stroke();
    c.beginPath(); c.ellipse(0, w * 0.62, w * 0.3, w * 0.42, 0, 0, TAU); c.fillStyle = 'rgba(37,217,255,.85)'; c.fill();   // nail
    c.beginPath(); c.ellipse(-w * 0.1, w * 0.5, w * 0.09, w * 0.2, 0, 0, TAU); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill(); // gloss
    c.strokeStyle = 'rgba(37,7,47,.45)'; c.lineWidth = 1.4;                                                                     // knuckle
    c.beginPath(); c.moveTo(-w * 0.28, L * 0.42); c.quadraticCurveTo(0, L * 0.46, w * 0.28, L * 0.42); c.stroke();
    c.restore();
  }

  /* ── one tutorial ───────────────────────────────────────────── */
  function create(o) {
    o = o || {};
    injectCss();
    var input = o.input || {};
    var scenes = o.scenes || {};
    var takes = o.takes || {};
    var script = o.script || [];
    var frame = o.frame || { to: function (x, y) { return [x, y]; }, from: function (u, v) { return { x: u, y: v }; } };
    var busy = o.busy || function () { return true; };   // false = the game has left its playing state
    var surface = o.surface || document;                 // where a tap means "start"

    var T = { on: false, i: 0, opT: 0, begun: false, from: { x: 0, y: 0 }, take: null, cache: {}, raf: 0, last: 0, now: 0 };
    var ghost = { x: -200, y: -200, down: false, vis: 0, press: 0 };

    /* DOM */
    var layer = document.createElement('div'); layer.className = 'gt-layer'; layer.setAttribute('aria-hidden', 'true');
    var cv = document.createElement('canvas'); cv.className = 'gt-cv';
    var head = document.createElement('div'); head.className = 'gt-head';
    head.innerHTML = '<div class="gt-h"></div><div class="gt-cap"></div>';
    head.firstChild.textContent = o.title || '✧ HOW TO PLAY ✧';
    var cap = head.lastChild;
    function placeHead() {
      var ct = o.capTop; if (ct == null) return;
      var v = typeof ct === 'function' ? ct() : ct;
      if (typeof v === 'number') v = isFinite(v) ? Math.round(v) + 'px' : '';
      if (head.style.top !== v) head.style.top = v;
    }
    var tap = document.createElement('div'); tap.className = 'gt-tap'; tap.appendChild(document.createElement('span')).textContent = o.tapText || 'TAP TO START';
    if (o.plate) { head.classList.add('gt-plate'); tap.classList.add('gt-plate'); }
    if (o.tapBottom != null) tap.style.bottom = typeof o.tapBottom === 'number' ? o.tapBottom + 'px' : o.tapBottom;
    layer.appendChild(cv); layer.appendChild(head); layer.appendChild(tap);
    var say = document.createElement('div'); say.className = 'gt-sr'; say.setAttribute('aria-live', 'polite');
    var ctx = cv.getContext('2d'), W = 0, H = 0, DPR = 1;
    function mount() { if (!layer.parentNode) { document.body.appendChild(layer); document.body.appendChild(say); resize(); } }
    function resize() {
      DPR = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
      cv.width = Math.round(FW * DPR); cv.height = Math.round(FH * DPR); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    addEventListener('resize', function () { if (layer.parentNode) resize(); if (T.on) { placeHead(); if (o.onResize) o.onResize(); } });

    function caption(t) {
      cap.style.opacity = 0;
      setTimeout(function () { cap.textContent = t; cap.style.opacity = 1; }, 140);
      if (!isPreview) say.textContent = t;
    }

    /* takes */
    function getTake(name) {
      if (T.cache[name]) return T.cache[name];
      var k = takes[name]; if (typeof k === 'function') k = k();
      return (T.cache[name] = k);
    }
    function takeAt(k, t) {
      var p = k.pts, i = 1;
      while (i < p.length - 1 && p[i][0] < t) i++;
      var a = p[i - 1], b = p[i], f = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 1;
      return frame.from(lerp(a[1], b[1], f), lerp(a[2], b[2], f));
    }
    function takeStart(name) { var k = getTake(name); return frame.from(k.pts[0][1], k.pts[0][2]); }

    /* the finger drives the game */
    function setGhost(x, y) {
      ghost.x = x; ghost.y = y;
      if (ghost.down && input.move) input.move(x, y);
    }
    function point(m) { return typeof m === 'function' ? m() : m; }
    function opStart(op) {
      T.from = { x: ghost.x, y: ghost.y }; T.opT = 0;
      if (op.scene) { T.cache = {}; if (scenes[op.scene]) scenes[op.scene](); }
      if (op.cap != null) caption(op.cap);
      if (op.call) op.call();
      if (op.down) { ghost.down = true; if (input.down) input.down(ghost.x, ghost.y); }
      if (op.up) { ghost.down = false; if (input.up) input.up(ghost.x, ghost.y); }
      if (op.take) T.take = getTake(op.take);
    }
    function step(dt) {
      if (!T.on) return;
      T.now += dt;
      if (typeof o.capTop === 'function') placeHead();   // follows the board as it lays out
      ghost.vis += (1 - ghost.vis) * Math.min(1, dt * 6);
      ghost.press += ((ghost.down ? 1 : 0) - ghost.press) * Math.min(1, dt * 14);
      var left = dt;
      for (var guard = 0; guard < 32; guard++) {
        var op = script[T.i]; if (!op) break;
        if (!T.begun) { opStart(op); T.begun = true; if (!T.on) return; }
        T.opT += left; left = 0;
        var d = op.d || op.wait || 0;
        if (op.move) {
          var p = point(op.move), u = d ? clamp(T.opT / d, 0, 1) : 1, e = ease(u);
          setGhost(lerp(T.from.x, p.x, e), lerp(T.from.y, p.y, e));
        }
        if (op.take) {
          var k = T.take, q = takeAt(k, Math.min(T.opT, k.dur));
          setGhost(q.x, q.y);
          if (T.opT < k.dur && busy()) break;
        } else if (op.until) {
          if (!op.until() && T.opT < (op.max || 5)) break;
        } else if (T.opT < d) break;
        T.i = (T.i + 1) % script.length; T.begun = false;
        if (!T.on) return;
      }
      draw();
    }
    var local = { x: FX, y: FY, vis: 0, press: 0 };
    function draw() {
      ctx.clearRect(0, 0, FW, FH);
      local.vis = ghost.vis; local.press = ghost.press;
      drawFinger(ctx, local, reducedMotion(), T.now);
      cv.style.transform = 'translate3d(' + (ghost.x - FX).toFixed(1) + 'px,' + (ghost.y - FY).toFixed(1) + 'px,0)';
    }
    function loop(ts) {
      if (!T.on) return;
      var dt = T.last ? Math.min(0.05, (ts - T.last) / 1000) : 0.016; T.last = ts;
      step(dt);
      T.raf = requestAnimationFrame(loop);
    }

    /* start / stop */
    function play() {
      mount();
      if (T.on) stop(true);
      T.on = true; T.i = 0; T.opT = 0; T.begun = false; T.cache = {}; T.last = 0;
      ghost.down = false; ghost.press = 0; ghost.vis = 0; ghost.x = W * 0.62; ghost.y = H + 70;
      html.classList.add('gt-on'); placeHead();
      if (o.onStart) o.onStart();
      if (!isPreview) say.textContent = (o.title || 'How to play') + '. Tap anywhere to start.';
      if (o.autoStep) T.raf = requestAnimationFrame(loop);
    }
    function stop(silent) {
      if (!T.on) return;
      T.on = false; cancelAnimationFrame(T.raf);
      if (ghost.down && input.up) input.up(ghost.x, ghost.y);
      ghost.down = false; ctx.clearRect(0, 0, FW, FH);
      html.classList.remove('gt-on');
      if (o.onStop) o.onStop();
      if (!silent) { /* nothing else; start() decides what happens next */ }
    }
    function startGame() { stop(); if (o.start) o.start(); }

    /* any tap, Space or Enter starts the game (shell bar and dev panels excluded) */
    function chrome(t) {
      return !!(t && t.closest && t.closest('.gs-bar,.gs-nub,.gs-drawer,.gs-source,[data-shell-panel],[data-shell-bar],.gt-help,button,a,input,select,textarea,label'));
    }
    surface.addEventListener('pointerdown', function (e) {
      if (!T.on || isPreview || chrome(e.target)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (o.unlock) o.unlock();
      startGame();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (!T.on || isPreview) return;
      if (e.code === 'Space' || e.key === 'Enter') {
        if (e.target && e.target.closest && e.target.closest('button,a,input,select,textarea')) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (o.unlock) o.unlock();
        startGame();
      }
    }, true);

    /* "?" replays the tutorial; it joins the shell bar when there is one */
    function helpButton() {
      if (isPreview || o.helpButton === false) return null;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'gt-help'; b.textContent = '?';
      b.setAttribute('aria-label', 'How to play: replay the tutorial'); b.title = 'How to play';
      b.addEventListener('click', function (e) { e.stopPropagation(); if (o.beforeReplay) o.beforeReplay(); play(); });
      var place = function () {
        var ex = document.querySelector('.gs-bar .gs-extras');
        if (ex) ex.insertBefore(b, ex.firstChild); else { b.classList.add('gt-float'); document.body.appendChild(b); }
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(place, 0); });
      else setTimeout(place, 0);
      return b;
    }
    var help = helpButton();

    /* record a take by playing it */
    var REC = { armed: false, on: false, t0: 0, pts: [], last: null };
    var recorder = {
      arm: function () { REC.armed = true; REC.on = false; },
      get armed() { return REC.armed; },
      get recording() { return REC.on; },
      press: function (x, y) { if (!REC.armed) return; REC.armed = false; REC.on = true; REC.t0 = performance.now(); REC.pts = [[0].concat(frame.to(x, y))]; },
      move: function (x, y) { if (REC.on) REC.pts.push([(performance.now() - REC.t0) / 1000].concat(frame.to(x, y))); },
      lift: function () {
        if (!REC.on) return null; REC.on = false;
        var dur = REC.pts[REC.pts.length - 1][0];
        REC.last = { dur: Math.max(0.05, dur), pts: REC.pts.map(function (p) { return [+p[0].toFixed(3), +p[1].toFixed(4), +p[2].toFixed(4)]; }) };
        if (o.onRecord) o.onRecord(REC.last);
        return REC.last;
      },
      json: function () { return REC.last ? JSON.stringify(REC.last) : ''; }
    };

    return {
      play: play, stop: stop, step: step, start: startGame,
      get on() { return T.on; },
      ghost: ghost, takeStart: takeStart, getTake: getTake,
      setTake: function (name, k) { takes[name] = k; T.cache = {}; },
      recorder: recorder, help: help
    };
  }

  /* a ring gesture, handy as a default take: radius r, dir ±1, turns, seconds */
  function circleTake(r, dir, turns, dur, cx, cy) {
    cx = cx || 0; cy = cy || 0;
    var pts = [];
    for (var i = 0; i <= 48; i++) { var f = i / 48, a = Math.PI + dir * f * turns * TAU; pts.push([f * dur, cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return { dur: dur, pts: pts };
  }
  /* a straight swipe or drag: from (x0,y0) to (x1,y1) over dur seconds */
  function lineTake(x0, y0, x1, y1, dur) {
    var pts = [];
    for (var i = 0; i <= 24; i++) { var f = i / 24, e = ease(f); pts.push([f * dur, lerp(x0, x1, e), lerp(y0, y1, e)]); }
    return { dur: dur, pts: pts };
  }

  window.GooTutorial = { version: 1, create: create, circleTake: circleTake, lineTake: lineTake };
})();
