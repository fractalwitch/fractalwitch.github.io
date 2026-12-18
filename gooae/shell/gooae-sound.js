/* ═══════════════════════════════════════════════════════════════
   GOOAE iPHONE SOUND FIX · v1

   iPhones send Web Audio to the ringer channel, so with the silent
   switch on a game plays nothing, and a context made outside a tap
   stays suspended. The fix, inside the first tap or key press:
     1. navigator.audioSession.type = 'playback'  (Safari 16.4+)
     2. a looping silent <audio> element is playing (older iOS)
     3. the AudioContext is resumed and a 1-sample buffer is played

   Load it anywhere:
     <script src="/gooae/shell/gooae-sound.js"></script>

   Then hand it the game's context, either right away or lazily:
     GooSound.watch(() => AC);         // getter: called on every tap
     GooSound.unlock(AC);              // or call it in your own tap handler

   It listens for pointerdown, touchend and keydown (capture phase)
   and repeats the unlock on every one, so sound also comes back on
   the first tap after the page returns from the background.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.GooSound) return;

  var tag = null, getters = [];

  function silentWavURL() {
    var sr = 8000, n = sr / 2, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    var w = function (o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }

  function mediaSession() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
    try {
      if (!tag) {
        tag = document.createElement('audio');
        tag.src = silentWavURL(); tag.loop = true;
        tag.setAttribute('playsinline', ''); tag.setAttribute('aria-hidden', 'true');
      }
      if (tag.paused) { var p = tag.play(); if (p && p.catch) p.catch(function () {}); }
    } catch (e) {}
  }

  function unlock(ctx) {
    if (new URLSearchParams(location.search).has('preview')) return;   // Blossom bubbles stay quiet
    mediaSession();
    if (!ctx) return;
    try {
      if (ctx.state !== 'running') { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); }
      var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
    } catch (e) {}
  }

  function onGesture() {
    if (!getters.length) { mediaSession(); return; }
    getters.forEach(function (g) { var c = null; try { c = g(); } catch (e) {} unlock(c); });
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(function (t) { document.addEventListener(t, onGesture, true); });

  window.GooSound = {
    version: 1,
    unlock: unlock,
    watch: function (getter) { if (typeof getter === 'function') getters.push(getter); }
  };
})();
