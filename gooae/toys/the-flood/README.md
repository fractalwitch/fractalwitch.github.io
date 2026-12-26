# The Flood

A living medium of goo-light, and you stand inside it. It leans when you lean, a half-beat late; it parts, clings, splashes and
settles; your hands shape it. One page (`index.html`) for a Quest browser, for mouse and keyboard, and for touch. three.js 0.187 comes
from jsdelivr; there is no build step. The older flat piece is still at `modules/floodvisual.html`.

## In a headset

Two ways in: **Enter the void** and **Flood my room** (passthrough). The room bead swaps between them without leaving.

| Bare hands | |
|---|---|
| Palms up | the flood pools in them |
| Fingers spread | webs grow between the fingertips |
| Palms facing, pressed, then opened | a flower unfolds between them |
| One palm up, one down | a tide runs from hand to hand |
| Pointing | fingertips write; a quick poke rings |
| Two hands cupped, lifted, tipped | scoop, fountain, pour |
| Pinch with both and pull | a strand; far enough apart it snaps |
| Wrists rolling | a vortex round each hand |
| Hands to the heart | everything comes in and holds its breath; letting go blooms |
| Fingertips of both hands together | a spark crosses |
| Arms up / palms pressing down low | crescendo / diminuendo |
| Clap | the next mode |
| Both fists, half a second | Black Hole Vore for as long as they stay shut, then the flood comes back |
| Palm to your face | the dock of beads: modes, room, sound, hide, leave. Poke them |

Controllers: they become hands. Trigger pinches, grip makes a fist, A or X opens the hole, B or Y the dock (point and pull the trigger),
left stick blows, right stick turns the modes. Pressing Triskelion while it is on lets you ride one of its arms.

## On a screen

Move parts it, drag splashes, tap or hold is the black hole, right-drag turns, the wheel steps back and shows your body. Two fingers are
two hands. Keys: `1`-`6` modes, `Q`-`P` the ten gestures, `W` `S` arms up and down, `A` `D` sway, arrows turn, `Space` splash, `F` fists,
`C` clap, `V` hole, `G` dance, `M` sound. Left alone, a ghost dances.

## How it holds together

Position and speed of every drop live in float textures and move on the graphics card; hands, body, pools, streams and shock waves reach
the shader through one 32×10 texture. Every kind of input ends as the same 25 joints, so a gesture has one definition. Modes only change
where a drop would like to be; a morph hands the drops over a few at a time. A quality ladder of eight rungs (9000 to 138000 drops)
follows the frame rate: a headset starts on rung 1 and stops at 5, a phone starts on 1, a computer on 4.

`?bench=1` puts the inside on `window.__flood`; `?notitle` skips the title; `?preview=1` is the small self-playing picture.
