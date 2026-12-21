# GOOAE · pre-launch Blossom checklist

Every piece goes through this before it gets a bubble on the Blossom
(osstessela.com/gooae). Games get items 1 to 4; every other toy gets
items 1 to 3. Every WebGL piece also gets item 5, and every piece gets the
real-phone run in item 6.

Run the static check from the repo root:

```
python3 gooae/_tools/prelaunch_check.py            # every game
python3 gooae/_tools/prelaunch_check.py --all      # every toy
python3 gooae/_tools/prelaunch_check.py <slug>     # one piece
```

It reads the source (following a toy page's redirect into `/modules/`)
and prints ✓ / ✗ / – per item. It can't hear a phone or watch a tutorial,
so finish with the by-hand checks under each item.

---

## 1 · iPhone sound fix · check / enable

**Why:** iPhones route Web Audio through the ringer, so with the silent
switch on a game is mute, and an AudioContext made outside a tap stays
suspended.

**Pass:** inside the first tap or key press the page
1. sets `navigator.audioSession.type = 'playback'`,
2. starts a looping silent `<audio>` element (older iOS ignores 1),
3. resumes the AudioContext and plays a 1-sample buffer.

Pages with no sound at all show `–`.

**Enable:** load the shared helper and point it at the game's context.

```html
<script src="/gooae/shell/gooae-sound.js"></script>
<script>
  GooSound.watch(() => AC);   // AC = the game's AudioContext (may still be null)
</script>
```

**By hand:** iPhone, silent switch ON, volume up. Open the piece, tap once,
and you should hear it. Lock the phone, come back, tap, and sound returns.

---

## 2 · Text highlighting · check / disable

**Why:** a long press or a drag on a toy shouldn't select page text or pop
the iOS magnifier.

**Pass:** `user-select: none` on `html`, `body`, `:root` or `*`, unless
the page is more than 85% text. A text page is marked in `toys.json` with
`"textPage": true` and skipped. Dev mode may switch selection back on for
its panels.

**Disable:**

```css
html, body { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
html[data-mode=dev] [data-shell-panel] { -webkit-user-select: text; user-select: text; }
```

**By hand:** long-press the title text and the playfield on a phone. Nothing
should turn blue and no copy menu should open.

---

## 3 · DEV / HOME toolbar in the header · check / enable

**Why:** every piece shares one way out and one way into dev mode.

**Pass:** the page loads the gooae shell with its own slug, which puts the
translucent **Dev**, **▲** (collapse / expand the panel) and **Home ✕**
pills across the top. The toy's old bottom DEV MODE bar is handed to the
shell through `data-bar`, so it doesn't show twice.

**Enable:** in `<head>`, before the toy's own scripts:

```html
<link rel="stylesheet" href="/gooae/shell/gooae-shell.css">
<script src="/gooae/shell/gooae-shell.js"
        data-toy="<slug>" data-dev="#devBtn" data-bar="#bar"
        data-panel="#bench" data-frame="full"></script>
```

**By hand:** the pills sit at the top and clear the notch; Dev opens the
panel; ▲ collapses it; Home ✕ lands back on the Blossom with this bubble
in front.

---

## 4 · How-to-play tutorial animation · games

**Why:** a game teaches itself before the first round, with no reading.

**Pass:** before the first round the page plays a scripted demo: a ghost
goo fingertip plays the real game while a **✧ HOW TO PLAY ✧** header shows
one caption at a time and **TAP TO START** breathes in the footer. Any tap,
Space or Enter starts the game. A **?** pill replays it.

**Enable:** `gooae/shell/gooae-tutorial.js`. The full usage notes sit at
the top of that file. In short:

```html
<script src="/gooae/shell/gooae-tutorial.js"></script>
<script>
const tut = GooTutorial.create({
  input:  { down: inputDown, move: inputMove, up: inputUp },  // the game's own input path
  scenes: { first: () => demoScene('first') },                // set the board for a beat
  takes:  { swipe: () => GooTutorial.lineTake(x0, y0, x1, y1, 0.6) },
  script: [
    { scene: 'first' },
    { cap: 'Swipe to fling the orb.' },
    { move: () => tut.takeStart('swipe'), d: 0.7 },
    { down: true }, { take: 'swipe' }, { up: true },
    { until: () => G.state === 'win', max: 1.5 },
    { cap: 'Every bounce rings a note ✧' },
    { wait: 2 }
  ],
  onStart: () => { G.demo = true; },    // no score, lives, saves or best
  onStop:  () => { G.demo = false; },
  start:   () => startGame(),
  autoStep: true                        // or call tut.step(dt) in the game loop
});
if (!savedRun) tut.play();
</script>
```

**Writing the script** (from Border Patrol From Beyond):
- 15 to 25 seconds, looping. Show one win and one fail.
- One caption per beat, one line, in the game's voice. Name the input
  first ("Draw ONE closed loop around the glowing gate.").
- The game runs in demo mode while the finger plays: no score, no lives
  lost, nothing saved, no round advance.
- Store takes relative to the thing they act on (a gate, a ball, a peg) so
  they fit any screen. `frame.to` / `frame.from` do the mapping.
- Record a real gesture with `tut.recorder` (arm, play the move, copy the
  JSON) when a drawn one looks robotic.
- A saved run in progress skips the tutorial and resumes.
- Keep the caption off the game's own top HUD with `capTop` (px, a CSS
  length, or a function that returns px) and `plate: true` (dark plates
  behind the caption and TAP TO START so they read over busy art).
  `tapBottom` lifts TAP TO START above bottom controls.
- Each named take is computed once per loop. A take that aims at
  something live (the nearest alien, the moth's heading) needs its own
  name for each use.
- Keep the demo on screen: aim gestures from where things are now, and
  make the demo player safe (no deaths) when a stray move would end it.
- Call `tut.step(dt)` only when the game is not paused, so the finger
  freezes with it.

**By hand:** fresh load on a phone: the demo plays, the captions are
readable over the art, one tap starts round 1 with full lives, and **?**
brings the demo back.

## 5 · WebGL guard · WebGL pieces

**Why:** phones refuse or drop WebGL more often than you'd think. Chrome
switches WebGL off for a whole site after one of its pages makes the
graphics chip reset (heavy shaders plus many open tabs), and a phone can
reset the graphics mid-play. Without a guard the page turns blank or
freezes and looks broken. (Dec 21: Dichroic Cast, Harmonic Bells and
Mycelial Storm all went blank on a Galaxy until Chrome was restarted.)

**Pass:** the piece loads the gooae shell (item 3) without `data-gl="off"`.
The shell watches every `getContext()` call:
- **can't start:** a WebGL request failed and nothing else drew (no WebGL
  or WebGPU context, no 2D canvas over a quarter of the screen) → the
  GOOAE glitch screen with **Reload ✧** and a tip to restart the browser.
- **reset mid-play:** a big WebGL canvas loses its context and the piece
  has no `webglcontextlost` handler of its own → "tap to restart".

Only **Home ✕** stays on the bar while either screen shows. A piece that
handles context loss itself keeps doing so. A piece can raise the screen
from its own failure path with `GooShell.glFail()`.

**Light start (checker column `phone`):** a WebGL piece starts soft on
phones and sharpens only once frames run smoothly: a `pointer:coarse`
branch that starts the render scale low (about 0.3 to 0.45) with a ceiling
below 1, or a pixel-ratio cap of 1.5 or less. One slow first frame at full
sharpness can reset a phone's graphics, and Chrome then blocks WebGL for
the whole site until it restarts. (Dec 21: Dichroic Cast started at full
sharpness; Harmonic Bells passed this check but its shader is heavy, which
only a phone run shows.)

**By hand:** open the live page with `?nogl=1` (the shell refuses WebGL):
the glitch screen shows, Reload works, Home ✕ goes back to the Blossom.
On a device with WebGL, `?gllost=1` drops the context after 3 s: "tap to
restart" shows and a tap reloads.

---

## 6 · Real phone run · every piece

**Why:** the checker reads source. It can't see a shader fail on a phone
GPU, and a bubble with a drawn stand-in poster means nobody has watched
the piece run yet.

**By hand:** before the bubble goes live, open the piece at its live
address (`osstessela.com/gooae/toys/<slug>/`) on a real phone and watch it
draw, play and open Dev for a minute. Then open one other WebGL piece. If
that one shows the glitch screen, the new piece reset the phone's graphics
and Chrome blocked the site: lighten its start or its shader, restart
Chrome, and test again. If nobody can do this run, launch it and say
plainly that it hasn't been seen running.

---

## Adding a piece

1. Run the items above. Fix every ✗ before the bubble goes up.
2. Give it an `experience` id in `toys.json` (games → `games`).
3. Rerun `prelaunch_check.py <slug>` and note anything checked only by hand.
