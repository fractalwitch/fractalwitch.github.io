# Spectral Shimmer · Space

The light painting toy, with you standing inside the exposure. Thirteen pens draw in the air, the light fades on its own clock,
mirrors copy it all round you, and a floating dock holds every knob. It is one page that runs in a Quest browser (VR and
passthrough), with mouse and keyboard, and by touch. three.js comes from jsdelivr; there is no build step.

## Controls

| Quest | |
|---|---|
| Trigger | paints, pressure is width; on the dock it presses |
| Grip | grabs a dock bar, a hologram or the hand mirror; in empty air the painting itself, with two hands also its size |
| Left stick / right stick | walk / snap turn, forward to teleport, back for half a step |
| A, X | undo (one stroke of one hand), next pen |
| B, Y | shows or hides the dock; held, it brings you home. So does the headset's own "reset view" |
| Stick clicks | right: next world, left: the light stays |
| Off-hand palm to your eyes | the little wrist palette |
| Bare hands | pinch to paint, palm to face and pinch for the dock, two pinches in empty air to grab the painting |

| Mouse and keys | |
|---|---|
| Left drag, wheel | paints, sets how far away |
| Right drag, W A S D, Q E | looks, walks, goes up and down |
| Middle drag or Alt drag | moves the painting |
| 1 to 0, - = \ | the pens |
| Z X M | undo, clear, mutate |
| N B, H, [ ] | next and last world, hold, shorter and longer trails |
| V, Enter, Home | dock, cast, home. Tab walks the page's own buttons |

Touch: one finger paints, two fingers go round the painting, pinch and twist it. Leave it alone and a ghost paints.
A viewer with a single button (`gaze`) paints 90 cm ahead of the eyes while it is pressed.

While a hand paints or aims a jump the dock goes nearly out, and comes back when the stroke is over or a hand points at it. In the first half
minute of a session it says what the controllers do, leaving out what has been found already. Seats are lifted to standing height until
somebody gets up.

The air keeps 12000 pieces of light. How many of the newest are drawn follows the frame rate: 3400 to 11000 of the painting itself, and
fewer in each of its mirror images. The fuller it is, the more sparingly the pens write. Held light that never pauses fills the smallest
view after 22 seconds (flowers) to a few minutes (streaks, spirograph); from there the oldest is no longer drawn, but it comes back
when the picture gets faster. Only past 12000 is it gone.

The kaleidoscope is a rose window standing before you, the Black Lake shows the painting upside down far out on the water as well as at
your feet, and the endless corridor stands still inside the Mirror Vault, whose own walls it uses.

## Modules

| `js/` | |
|---|---|
| `main.js` | joins it all: the loop, sessions, actions, the page's own buttons. The only file that imports three |
| `state.js` | every parameter, its range, the 28 worlds, recipes |
| `film.js`, `film.glsl.js` | the exposure: a ring of light pieces, drawn once per mirror image |
| `pens.js`, `pens/` | what a stroke becomes |
| `mirrors.js` | mirror images as real copies in space, and the hand mirror |
| `places.js`, `places/` | the environments and their light rigs |
| `docks.js`, `docks.plan.js`, `icons.js` | the floating dock, its panels, the wrist palette |
| `hands.js`, `flat.js`, `rig.plan.js` | headset hands, screen hands, and the geometry of moving |
| `ghost.js`, `ladder.js` | the autopilot, and the quality that follows the frame rate |

Files named `*.plan.js`, `ladder.js` and `state.js` are pure and run under node.

## Trying it

Serve the repository root (`python -m http.server`) and open `/gooae/toys/spectral-shimmer/space/`. WebXR needs https or
localhost: for a Quest on a cable, `adb reverse tcp:8000 tcp:8000` makes the headset's own localhost work.

`?preview=1` is the quiet card view, `?nogl=1` and `?gllost=1` play the two graphics failures, and `?bench=1` puts all the parts on
`window.__space`. The DEV button shows frame rate, pieces and draws, and takes a recipe as text. A recipe
of the flat toy is understood too: its pixels become metres, its symmetry a kaleidoscope, its fade a trail life.
