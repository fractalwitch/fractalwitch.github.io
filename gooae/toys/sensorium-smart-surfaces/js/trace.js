/* 📈 THE TRACE of Sensorium Smart Surfaces: what a visit in the headset did, and what it cost, twice a second. For whoever wants to look closer than the report does.
 *
 *    makeTrace(kit, page) -> { begin(date, t), rest(away), start(gap, began), lap(i, now), frame(), say(name, what, n), text(), end(), rows, cost, from, broken, brokeAt, left }
 *
 * This file is fetched only when the switch in the Dev panel is on. In a visit the page calls start() at the head of a picture, lap(i) after each part of its work, and frame() when it is done.
 * Everything lies in buffers of a fixed size: ten minutes of half seconds and 600 events. When they are full the oldest go first. Words are made of them only when nobody looks.
 *
 * 🧯 What breaks in here costs itself and nothing else. A value that throws is a gap in its line, and at the third time it is left out for the visit; it is named once. The graphics timer goes alone. Should the whole thing break after all, `broken` says why and `brokeAt` when, also before the first line.
 *
 * 🕷️ What may never get in here: a place or a measure of the room, a picture, a name, a file, an address, the number of a shared room. An event says WHAT KIND of thing it was, in the words of this page, and no more.
 */
export function makeTrace(kit, page) {
  const { renderer, room, wins, toys, oracles, air, builder, sub, hands, mods } = kit, gl = renderer.getContext(), info = renderer.info;
  const HALF = 0.5, ROWS = 1200, EVENTS = 600, PARTS = ['room', 'things', 'gestures', 'walls', 'windows', 'drops', 'ready', 'drawing'];
  const count = (l, f) => { let n = 0; if (l) for (let i = 0; i < l.length; i++) if (f(l[i])) n++; return n; }, here = (I) => !I.bye, plays = (I) => !I.bye && !I.K.mute, hangs = (I) => !I.bye && !!I.K.mute, web = (p) => !p.bye && !p.pic, pic = (p) => !p.bye && !!p.pic, moves = (p) => !p.bye && !!p.mover && !!p.mover.playing, out = (T) => T.state > 0 && T.state < 5, awake = (o) => o.state === 7;
  const list = () => mods.instruments && mods.instruments.list, tents = () => mods.tentacles && mods.tentacles.bench && mods.tentacles.bench.toys, kind = (h) => (!h.live ? 0 : h.kind === 'skin' ? 1 : h.kind === 'wand' ? 2 : 0), KIND = ['-', 'bare', 'controller'];

  // ---- what is added up between two lines ----
  const A = new Float64Array(PARTS.length); let on = false, broken = '', brokeAt = 0, t = 0, from = 0, span = 0, n = 0, top = 0, was = 0, seen = 0, own = 0, date = 0, chip = 0, chipN = 0, late = 0, lateN = 0, resting = false, skip = false;
  const sick = new Map(), wordsOf = (e) => { try { return page.plain(e && e.message || e || 'no reason given'); } catch { return 'no reason given'; } };
  /** Something in here threw. It is named the first time. -> whether that was the third time: then nobody asks it again in this visit */
  function slip(name, e) { const k = (sick.get(name) || 0) + 1; sick.set(name, k); if (k === 1) { console.warn('[sensorium] trace, left out:', name, e); say('could not be read', name); } return k > 2; }

  // ---- 🔥 the graphics chip ---- one picture in thirty is timed, where the browser offers a timer at all. One question at a time, nobody ever waits for the answer, and a timer that is disturbed or silent is given up for the visit.
  const X = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let query = null, open = false, asked = 0, bad = 0, sync = null, noFlag = false;
  function answers(now) {
    if (sync) { const s = sync; sync = null; lateN++; if (gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED) late++; gl.deleteSync(s); }      // a flag put behind the last command of the picture before: does it stand yet when the next one begins?
    if (!asked) return; if (gl.getParameter(X.GPU_DISJOINT_EXT)) { asked = 0; bad++; return; } if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { chip += gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; chipN++; asked = 0; } else if (now - asked > 3000) bad = 9;
  }
  const timed = () => !!X && bad < 4 && !!query;
  /** No question and no flag is left open behind us: an open one would stand in the way of whoever asks the chip next */
  function shut() { if (sync) try { gl.deleteSync(sync); } catch { /* gone */ } sync = null; if (open) try { gl.endQuery(X.TIME_ELAPSED_EXT); } catch { /* gone */ } open = false; asked = 0; }
  const chipless = (e) => { shut(); bad = 9; noFlag = true; slip('timer of the graphics chip', e); };

  // ---- the lines ---- [head, digits, value]. What is the same in every line is said once, above
  const mean = (i) => A[i] / Math.max(1, n), COLS = [
    ['second', 1, () => t], ['walls', 0, () => page.wallKey() + (page.changing() ? 100 : 0)], ['rung', 0, () => page.headset.level], ['pictures', 0, () => n], ['lost', 1, () => Math.max(0, span * page.rate() - n)], ['worst_ms', 1, () => top],
    ['script_ms', 2, () => { let s = 0; for (let i = 0; i < PARTS.length; i++) s += A[i]; return s / Math.max(1, n); }], ...PARTS.map((w, i) => ['ms_' + w, 2, () => mean(i)]),
    ['chip_ms', 2, () => (chipN ? chip / chipN : NaN)], ['chip_late', 2, () => (lateN ? late / lateN : NaN)], ['draws', 0, () => info.render.calls], ['triangles_k', 1, () => info.render.triangles / 1000], ['programs', 0, () => (info.programs ? info.programs.length : 0)], ['textures', 0, () => info.memory.textures], ['shapes', 0, () => info.memory.geometries],
    ['eye_px', 0, () => page.eyeW()], ['sharp', 2, page.sharp], ['left', 0, () => kind(hands[0])], ['right', 0, () => kind(hands[1])], ['surfaces', 0, () => room.surfaces.length], ['pins', 0, () => room.pins.length], ['glasses', 0, () => (page.inGlass.n ? page.inGlass.near : 0)], ['with_body', 0, () => (page.inGlass.n ? page.inGlass.seen : 0)],
    ['toys', 0, () => (toys.active ? count(toys.list, out) : 0)], ['oracles', 0, () => count(oracles.list, awake)], ['instruments', 0, () => count(list(), plays)], ['tentacles', 0, () => count(tents(), here)], ['bubbles', 0, () => (mods.bubbles ? mods.bubbles.count : 0)], ['scopes_hung', 0, () => count(list(), hangs)], ['spray', 0, () => (mods.spray ? mods.spray.count : 0)], ['windows', 0, () => count(wins.panes, web)], ['pictures_hung', 0, () => count(wins.panes, pic)], ['moving', 0, () => count(wins.panes, moves)],
    ['instruments_sound', 0, () => (mods.voice.on && !mods.voice.hushed ? 1 : 0)], ['films_sound', 0, () => { const w = mods.cinema && mods.cinema.where; return !w ? 0 : w === 'heard' ? 1 : 2; }], ['pulse', 0, () => (sub.running ? sub.level : 0)],
    ['glass_px', 0, () => (mods.scopes && mods.scopes.filled ? mods.scopes.across : 0)], ['glass_fineness', 0, () => (mods.scopes && mods.scopes.filled ? mods.scopes.tier : 0)], ['follows', 2, () => (mods.beat ? mods.beat.follow : 0)], ['beats_min', 0, () => (mods.beat ? mods.beat.bpm : 0)], ['beat_sure', 2, () => (mods.beat && mods.beat.on ? mods.beat.sure : 0)], ['people', 0, () => { const c = kit.crowd(); return c ? c.size + 1 : 1; }]];
  const N = COLS.length, R = new Float32Array(ROWS * N), dumb = new Uint8Array(N); let rows = 0;
  const read = (i) => { if (dumb[i]) return NaN; try { return COLS[i][2](); } catch (e) { if (slip(COLS[i][0], e)) dumb[i] = 1; return NaN; } };
  function line() { const o = (rows++ % ROWS) * N; for (let i = 0; i < N; i++) R[o + i] = read(i); A.fill(0); span = top = chip = late = 0; n = chipN = lateN = 0; }

  // ---- the events ----
  const eT = new Float32Array(EVENTS), eN = new Float32Array(EVENTS), eA = new Array(EVENTS).fill(''), eW = new Array(EVENTS).fill(''); let events = 0;
  function say(name, what = '', num = NaN) { if (!on) return; try { const i = events++ % EVENTS; eT[i] = t; eA[i] = name; eW[i] = what || ''; eN[i] = num; } catch (e) { sick.set('events', 3); } }
  /** [name, value now]. When the value is another than before, that is an event. `up`: only when it grows, and what it was that came */
  const last = (l, key, f = here) => { if (l) for (let i = l.length - 1; i >= 0; i--) if (f(l[i])) return l[i][key]; return ''; }, id = (m) => { const o = mods[m]; return o && o.active && o.chosen || 'none'; };
  const LOOK = [
    ['menu', () => (mods.palm && mods.palm.open ? mods.palm.page || 'open' : page.OUTS[0][1]() ? 'floating' : 'closed')], ['walls', () => page.wallKey(), 1], ['rung', () => page.headset.level, 1], ['toybox', () => (toys.active ? 'open' : 'away')], ['spell', () => id('spells')], ['blows with', () => id('blowers')], ['tentacle', () => id('tentacles')], ['kaleidoscope', () => id('scopes')],
    ['air paint', () => (air.active ? 'open' : 'away')], ['build', () => (builder.active ? 'open' : 'away')], ['spray', () => (mods.spray && mods.spray.active ? 'open' : 'away')], ['mouth', () => page.OUTS[13][1]() ? 'open' : 'closed'], ['Move', () => (mods.carry && mods.carry.on ? 'on' : 'off')], ['pulse', () => (sub.running ? sub.level : 0), 1], ['picture looked at', () => (mods.shelf && mods.shelf.looking ? 'open' : 'away')], ['own picture as glass', () => mods.scopes && mods.scopes.glass || 'none'], ['spray paints with', () => (mods.spray && mods.spray.active ? page.sprayed() : 'away')], ['sound of films', () => mods.cinema && mods.cinema.where || 'none'], ['music from', () => mods.beat && mods.beat.on && mods.beat.from || 'none'], ['sound of instruments', () => (mods.voice.on && !mods.voice.hushed ? 'on' : 'off')], ['left hand', () => KIND[kind(hands[0])]], ['right hand', () => KIND[kind(hands[1])]],
    ['sharpness', page.sharp, 1], ['people', () => { const c = kit.crowd(); return c ? c.size + 1 : 1; }, 1], ['surface found', () => room.surfaces.length, 2, () => last(room.surfaces, 'kind')], ['instrument set out', () => count(list(), plays), 2, () => last(list(), 'kind', plays)], ['glass hung', () => count(list(), hangs), 2, () => last(list(), 'kind', hangs)], ['tentacle came', () => count(tents(), here), 2, () => last(tents(), 'kind')], ['window hung', () => count(wins.panes, web), 2], ['picture hung', () => count(wins.panes, pic), 2], ['pin set', () => room.pins.length, 2], ['programs made', () => (info.programs ? info.programs.length : 0), 2]];
  const had = new Array(LOOK.length).fill(null), deaf = new Uint8Array(LOOK.length + 2), held = [new Uint8Array(64), new Uint8Array(64)];
  function look(quiet = false) {
    for (let i = 0; i < LOOK.length; i++) if (!deaf[i]) try { const [name, f, how, what] = LOOK[i], v = f(), old = had[i]; if (v === old) continue; had[i] = v; if (quiet && how) continue; if (how === 2) { if (v > old) say(name, what ? what() : '', v); } else if (how) say(name, '', v); else if (!quiet || v !== 'none' && v !== 'away' && v !== 'closed' && v !== 'off' && v !== '-') say(name, v); } catch (e) { if (slip(LOOK[i][0], e)) deaf[i] = 1; }
    for (let i = 0; i < 2; i++) { const k = LOOK.length + i; if (!deaf[k]) try { if (i) grabbed(oracles.list, held[1], 'oracle', 'id'); else grabbed(toys.active ? toys.list : null, held[0], 'toy', 'kind'); } catch (e) { if (slip(i ? 'oracles in the hand' : 'toys in the hand', e)) deaf[k] = 1; } }
  }
  const TOOK = { toy: 'toy taken', oracle: 'oracle taken' }, LET = { toy: 'toy let go', oracle: 'oracle let go' };
  function grabbed(l, h, name, key) { const m = l ? Math.min(64, l.length) : 0; for (let i = 0; i < m; i++) { const v = l[i].held > 0 ? 1 : 0; if (v !== h[i]) { h[i] = v; say(v ? TOOK[name] : LET[name], l[i][key]); } } }

  // what else the page did for longer than a twentieth of a second. Our own pictures are never that long, or it is worth knowing
  let watcher = null; function tasks(v) { try { if (v && !watcher && typeof PerformanceObserver === 'function' && PerformanceObserver.supportedEntryTypes.includes('longtask')) { watcher = new PerformanceObserver((l) => { for (const e of l.getEntries()) say('long task, ms', '', Math.round(e.duration)); }); watcher.observe({ entryTypes: ['longtask'] }); } else if (!v && watcher) { watcher.disconnect(); watcher = null; } } catch { watcher = null; } }

  // ---- what writing it costs ---- a clock is not free either: it is asked three times a picture (the page looks at it for its own report anyway, and hands it over)
  let tick = 0; { const a = performance.now(); let x = 0; for (let i = 0; i < 4000; i++) x += performance.now(); tick = x ? (performance.now() - a) / 4000 : 0; }

  const fell = (e) => { if (!on) return; on = false; broken = wordsOf(e); brokeAt = t; shut(); tasks(false); console.warn('[sensorium] trace', e); };
  const api = {
    begin(when, at = 0) { shut(); on = true; broken = ''; brokeAt = 0; sick.clear(); dumb.fill(0); deaf.fill(0); noFlag = false; date = when; t = from = at; rows = events = seen = own = 0; bad = 0; resting = false; A.fill(0); span = top = chip = late = 0; n = chipN = lateN = 0; held[0].fill(0); held[1].fill(0); try { if (X && !query) query = gl.createQuery(); } catch (e) { chipless(e); } try { look(true); for (const k in mods) if (mods[k] && k !== 'voice') say('part ready', k); } catch (e) { fell(e); } if (on) tasks(true); return api; },
    /** The headset's own menu came or went. Nothing is counted meanwhile */
    rest(v) { try { resting = !!v; say(v ? 'headset menu' : 'back'); } catch (e) { fell(e); } },
    start(gap, began) { if (!on) return; try { was = began; skip = resting || !(gap > 0); if (!skip) { t += gap; span += gap; n++; seen++; if (gap * 1000 > top) top = gap * 1000; } } catch (e) { fell(e); return; }
      try { answers(began); if (timed() && !asked && seen % 30 === 7) { if (open) { open = false; gl.endQuery(X.TIME_ELAPSED_EXT); } open = true; gl.beginQuery(X.TIME_ELAPSED_EXT, query); } } catch (e) { chipless(e); } },
    /** `now`: the clock, where the page has just looked at it */
    lap(i, now) { if (!on || skip) return; try { if (now === undefined) now = performance.now(); A[i] += now - was; was = now; } catch (e) { fell(e); } },
    frame() {
      if (!on) return; const a = performance.now(); try { if (open) { open = false; gl.endQuery(X.TIME_ELAPSED_EXT); asked = a; } if (!noFlag && seen % 8 === 3 && !sync) sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); } catch (e) { chipless(e); }
      try {
        if (!skip && seen % 3 === 0) look(); if (span >= HALF) line();
      } catch (e) { fell(e); } own += performance.now() - a;
    },
    bench: { COLS, R }, say, get rows() { return Math.min(rows, ROWS); }, /** ms of our script a picture */ get cost() { return own / Math.max(1, seen) + 3 * tick; }, /** the second it began, why it broke and when, what was left out */ get from() { return from; }, get broken() { return broken; }, get brokeAt() { return brokeAt; }, get left() { return [...sick.keys()]; },
    text() {
      if (!rows) return ''; const m = Math.min(rows, ROWS), first = rows - m, at = (r, c) => R[((first + r) % ROWS) * N + c], wall = (v) => { try { return page.wallName(v); } catch { return 'walls ' + v; } }, word = (c, v) => { if (Number.isNaN(v)) return ''; const [w, d] = COLS[c]; if (w === 'walls') return wall(v % 100) + (v >= 100 ? ' (changing)' : ''); if (w === 'left' || w === 'right') return KIND[v]; return String(+v.toFixed(d)); };
      const same = [], none = [], cols = []; for (let c = 0; c < N; c++) { const v = word(c, at(0, c)); let one = true; for (let r = 1; r < m && one; r++) one = word(c, at(r, c)) === v; if (!one) cols.push(c); else if (v === '0' || v === '') none.push(COLS[c][0]); else same.push(`${COLS[c][0]} ${v}`); }
      const plain = (w) => String(w).replace(/[^\w -]/g, '').slice(0, 48), l = [];
      const k = Math.min(events, EVENTS), e0 = events - k; for (let i = 0; i < k; i++) { const j = (e0 + i) % EVENTS, v = eN[j]; l.push(`${eT[j].toFixed(1)} ${eA[j]}${eA[j] === 'walls' ? ' ' + wall(v) : `${eW[j] ? ' ' + plain(eW[j]) : ''}${Number.isNaN(v) ? '' : ' ' + +v.toFixed(2)}`}`); }
      return ['Sensorium Smart Surfaces, detailed trace 1', page.about(), `One line for each half second, ${m} of them${first ? `; the first ${first} made room for newer ones` : ''}. Seconds are counted from the start of the visit, the headset's own menu left out.`,
        'pictures, lost, worst_ms: shown, missing against the display, longest gap. script_ms: our script a picture, and its parts, ms_...: finding hands and planes (room), what is held or open (things), gestures, light and lines (gestures), what covers the walls (walls), windows and movies (windows), the drops (drops), the last orders (ready), the picture (drawing). That is the sending of the picture, not the work of the graphics chip.',
        `chip_ms: ${X ? bad < 4 ? 'time of the graphics chip, one picture in thirty' : 'the timer of this browser gave no good answers and was given up' : 'this browser offers no timer for the graphics chip'}. chip_late: how often it had not reported back when the next picture began, 0 to 1. Near 0 it has time to spare; high says it is busy, not that a picture was missed.`,
        'draws and triangles_k: the picture itself for both eyes, without the passes before it. glasses, with_body: reflections drawn, and those with the visitor in them. glass_px, glass_fineness: a kaleidoscope before the eyes, how wide its picture is and how fine, 0 to 3; the rung waits meanwhile. instruments_sound: the page may sound by itself, 0 or 1. films_sound: movies and shared tabs, 0 none is switched on, 1 heard, 2 switched on and not heard.', `Writing this cost ${api.cost.toFixed(3)} ms of our script a picture, besides what is counted here${broken ? `. It broke at ${brokeAt.toFixed(1)} s: ${broken}` : ''}.${sick.size ? ` Could not be read, and was left out where it could not: ${[...sick.keys()].join(', ')}.` : ''}`,
        `The same in every line: ${same.join(', ') || 'nothing'}`, `Always 0, or never there: ${none.join(', ') || 'nothing'}`, '', cols.map((c) => COLS[c][0]).join(','), ...Array.from({ length: m }, (_, r) => cols.map((c) => word(c, at(r, c))).join(',')), '', `events${e0 ? ` (the first ${e0} made room)` : ''}`, ...l].join('\n');
    },
    /** The visit is over, or the switch was turned off */
    end() { on = false; tasks(false); shut(); }
  };
  return api;
}
