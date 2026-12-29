# Sensorium Smart Surfaces

Your own room as the instrument. Goo lives on the real walls, floor, table and ceiling, answers bare hands, and breathes with a sub pulse
from a speaker in the room. The page is `modules/sensorium-smart-surfaces.html`: one file, three.js 0.187 from jsdelivr, no build step. This folder
is its doorway. Branched from The Flood (`gooae/toys/the-flood/`), which is unchanged.

**It was played before it went live, but there are no measurements from a real Quest yet**, only from a desktop computer and an emulated headset. See *Build report* at the end.

## How to run it

**On a Quest 2** (or a newer Quest):

1. In the headset's settings, draw the room first: *Physical Space*, *Space Setup* (some versions call it *Room Setup*). Walls, table, sofa, door. On a Quest 2 this is done by hand with the controllers.
2. Open the page in the headset's browser and press **Open my room**. Allow hands and spatial data when asked; both are optional.
3. Planes wake one after the other. Without a drawn room there is still a floor, and for half a minute after the dock says so, a flat hand resting quite still on a table for about two seconds makes a surface there, one each time the dock says so. The **Scan** bead opens Room Setup from inside.

**Enter the void** is the same piece in plum darkness; the **My room** bead swaps between the two without leaving. If the headset knows no room, the void gets an invented one.
What hangs in the invented room comes back with it, and moves to your own walls when they arrive, as far as one fits; the dock says when something found no place. If the browser refuses passthrough, the page says so and offers the void in one press.

**On a computer or phone** the page opens in an invented room and nearly everything below works by mouse, touch or keys (blowing with a controller's stick does not). To look around: drag with the right mouse button, or use the arrow keys; `A` and `D` lean to the side, the wheel goes nearer or further; on a phone, hold a finger at the left or right edge. **My room** lays the goo over plain grey walls, the way it looks in passthrough.

## The speaker

The sound is only sub: 42 to 50 Hz with a faint shadow an octave up. The headset's own speakers cannot play it, small Bluetooth ones hardly.

- Best: a cable from the headset's 3.5 mm socket to a powered speaker or subwoofer, seated, the cable out of the way. Bluetooth works but comes late; that is what tapping in is for.
- Start with the speaker turned **low**.
- Press **Pulse** (key `M`). Nothing sounds before that. It begins under notice: feeling nothing at first is right, so leave the speaker alone. It starts at 6 pulses a minute, and climbs through eight thresholds over about seven minutes at the quickest, up to 66 a minute.
- **Tap in** (key `K`, while the pulse runs), once for each speaker: slow thumps swell up to the strongest level the piece ever uses. Turn the speaker until that is as strong as you want it, and leave it there. Then tap (finger and thumb together, a fingertip on a table, a click, or `Space`) with each thump you feel, eight times or so, and press **Tap in** again. The delay is remembered on this device.

A threshold is held until the goo breathes at the same pace as the pulse. Stillness lets it rise, quick movement makes it wait, and the dock says when it waits. Lowered all the way to silence it stays there until **Raise**. (The pulse still counts as on then, so the Pulse bead reads Stop: it takes two presses to start over.) **Raise** goes up one step at a time, four seconds apart at least. It has a ceiling that nothing can pass.
Leaving the headset ends it. The headset's own menu mutes it, because no gesture reaches the page there; after more than twenty seconds away it does not come back by itself.

| To make it less | Hands | Dock | Keys |
|---|---|---|---|
| One threshold lower, at once | both palms pushed down in the air, one stroke for each step | Lower | `Z` |
| **Silence, at once** | **both fists**, or forearms crossed; also with toys in the hands | Stop | `X`, `Esc`, or hold `F` for half a second |

## Hands on surfaces

| | Hands | Screen |
|---|---|---|
| Goo pools and spreads under the palm | flat palm on a wall or table | press and hold |
| A wake follows, tendrils reach for the fingers | sweep along it, touching or hovering | drag |
| A ring runs across the plane, with a thump if the pulse is on | tap with a fingertip | click or tap |
| A current through your body | one hand on each of two surfaces | two fingers, or hold `B` |
| Pin a bloom, or let one go | pinch and rest it on the surface for a second | double-click, or `N` |

The floor and low tables also answer a palm from up to a metre and a half away.
Up to eight pins; a ninth is refused until one is let go. They are there next time if the headset keeps them; if it cannot, the dock says so.

In the air, the ten gestures of The Flood: palms up, fingers spread, palms pressed and opened, one hand up and one down, a pointing fingertip,
two cupped hands, pinch and pull, rolling wrists, hands to the heart, fingertips together. Keys `Q` to `P` hold them.

**Dock:** hold one palm before your face, fingers up. **Next mode:** clap, or keys `1` to `6`.

Controllers become hands: trigger pinches, grip closes the fist (both grips: silence, unless each holds a toy), A opens the hole where you point, B calls the dock, right stick turns the modes, left stick blows on the goo.

**Cones** in the dock (key `H`) shows how the headset sees your hands; they go by themselves after the first minute. **Dance** (key `G`, screen only) lets the page show its own gestures.

## Windows

Press **Window** in the dock (key `L`) and touch a wall, the floor or the table: a live page of this site opens there in a lip of goo. Fingers on it are
that page's pointer: press, drag, tap. **Window** again and a touch on it closes it. Up to three at once; in the headset the one looked at moves and the others hold still. Pages are fetched before you go in, never at the touch. If none is ready, the dock says so or the oldest window moves over.

They are real iframes, silent, and only pages **of this site**. A browser does not let a page draw somebody else's site into its own 3D picture, so YouTube
and the like cannot be put on a wall this way. What is shown is the page's canvas, not its buttons or text.
Which pages come, in turn, is the `HOUSE` list in the page. In a headset the four heavy ones (The Flood, Venus Bloom Globe, Print Gallery Droste, Starfall Garden) are passed over while a lighter one is ready. All eight were measured, also with a pressing hand, and their overall brightness never jumped. In a window the moth's letters become round scales, and The Flood leaves out its title. `?windows=/modules/one.html,/gooae/toys/two/` brings
others of the house; those are not checked for flashing or lettering.

Under each window hangs a short row of beads while a hand is near: the next page, the size, close.

## Spectral Shimmer

**Shimmer** in the dock, then touch a surface: the light painting toy opens there, and both hands paint at once. Its beads: next pen, next world, wipe, size, close.
The next-world bead turns the world; a double tap only paints here. Left alone it doodles. To paint without a surface, see *Air paint*.

## Air paint

**Air paint** in the dock (key `/`): Spectral Shimmer without a wall. Light hangs in the room where you put it, and you can walk round it, through it, or paint behind your own table. It uses the pens and the light of
the real 3D instrument (`/gooae/toys/spectral-shimmer/space/`, unchanged, and still the place for its worlds and lamps). They are loaded the first time you press the button.

| | Hands | Controllers | Screen |
|---|---|---|---|
| Paint | pinch and move, both hands at once | pull the trigger; a light pull is a light line | drag |
| See it from elsewhere | walk | walk | right-drag or arrows; on a phone hold a finger at the edge |
| Paint deeper or nearer | reach | reach | come closer first (wheel, or spread two fingers); with a mouse, also the wheel while you draw |

A small tray hangs beside you: **Pens** (all of the instrument's, in three widths), **Medium**, **Colour**, **Trail** (gone in a blink up to forever), **Mirrors** (from two images to a mandala, across the walls, or round yourself), Undo, Wipe (press twice) and Close.
A line stops just before a wall and hides behind furniture. A stroke made close to a wall or table lies along it. A pinch at a toy or an oracle takes that one and paints nothing. Building closes it.

## Photos

**Photo** (key `J`) opens the pictures. Take them from the device, drop one straight on a wall, copy one anywhere (a picture search too) and paste it, or search Wikimedia Commons there. Then touch a
surface to hang it. A hand or the mouse drags it along; its beads bring the next picture, the size (small, large, **the whole wall** with goo creeping in from its edges) and close.

- Your own pictures stay in this browser, made smaller and without their hidden notes about place and camera. Up to 24 are kept until *Forget*; found ones never push them out. What hangs where lasts for the visit: windows and photos are gone after leaving the headset and going in again, while pins and built surfaces come back.
- Only a search leaves the device: its words, and which pictures you look at, go to Wikimedia Commons, which delivers them. It has no filter for what it finds. Makers and licences are shown under each one, with a link.
- It is not Google: that needs a paid key, and most sites do not let their pictures be drawn into 3D.
- In a headset, choose the pictures on the page before going in. Searching from inside needs the headset's own keyboard; whether Quest offers it here was not tried.

## Toybox

**Toybox** (key `,`) opens a small chest in front of you, on a table if one is near. Eight kinds of toys come out, small cousins of the pieces of this site: a jelly bell, a globe with
a world in it, a lump of slime, a sun puff, a gem, a bell, a serpent and a tentacle, with a handful of loose pearls. They fall, roll, bounce and stick on your real surfaces, and the goo rings where they land.

- Take one with a pinch or the whole hand, throw it, pass it from hand to hand, pull the slime out long. On a screen: drag and let go.
- Pinch at one that lies far off and it comes. Tap the chest and all come home. **Toybox** again puts them away.
- The mouth of *Vore* swallows them and gives them back. They make no sound: nothing is heard but the pulse.

They are made for this page, with physics of their own. The whole pieces play in a window instead.

### The five oracles

Five goo eggs float beside the chest, somebody curled up in each. Take one and let go, or tap it on a screen: it hatches. They are new bodies made for this room, after the oracles of this site.

- **Flood Oracle**, the egg with the eye. It breathes sparks in and out, looks at you, and sucks away the ones you hold at your fingertip. Then it is smug.
- **Slurpy Moth** flies, sits on an open palm, and goes to painted light.
- **Jelly Sea Oracle** swims through the air; its threads give way to your fingers.
- **Rainbow Serpent** winds round an arm and bites its own tail.
- **Sunpuff Hydra** lives in a soap bubble. Wave, and its seeds blow away; pluck, and a petal comes off. It does not listen: there is no microphone here.

| | Hands | Screen |
|---|---|---|
| Stroke | touch it | move over it |
| Carry, throw | pinch or grip | drag |
| Larger, smaller | both hands, apart or together | wheel, or two fingers |
| Feed | bring it a pearl from the chest | drag a pearl to it |
| Call | hold out an open palm to one far away | |
| Send home | carry it to the chest, or tap the chest for all | the same |

After a pearl they say something, as the quiet line of the dock. Two can be out at once on a Quest 2, three or four where there is more strength; the oldest goes home to make room. They make no sound and keep nothing.
With a keyboard, `Tab` reaches buttons for each of them and for the tray.

## Build

**Build** (key `.`) lets you draw the room by hand, for a headset without a drawn room, or for things it missed. Choose a bead: floor, wall, table, box, ceiling.

- Pinch and pull from one corner to the other; on a screen, drag. A flat hand resting on a real wall or table shows where it is, and the shape lands there.
- Orange beads at the corners change the size, others move it, turn it and set its height. The arrow takes back the last step, the bin removes one thing, the rubber all of them (asked twice), the tick is done.
- Goo, windows, photos, pins and toys use what you build like any other surface. Up to twelve surfaces; a box takes up to five.
- It stands there next time if the headset can keep a place, and the dock says so when it cannot. *Forget* removes it.
- What you draw is not checked against anything real. A drawn table does not hold a cup, and the headset's boundary knows nothing of it.

## Several people in one room

A small program on a PC (the *hub*) lets several devices stand in the same room: headsets, computers, phones, and a wall for a projector. It needs Python 3.11
and, once, `python -m pip install aiohttp cryptography`. From the folder of this site:

    python gooae/_tools/sensorium-hub.py

It prints the addresses. `Ctrl+C` ends it. Nothing of this is on the public page: without the hub every visitor is alone, as before.

- **On that PC:** `http://localhost:8480/`, no code.
- **Every other device** in the same Wi-Fi: the `https://` address it prints. The browser warns once about the home-made certificate (*Advanced*, *Proceed*), then asks for the six digits that the hub shows. If Windows asks whether Python may use the network, allow it for the kind of network you are in.
- **Up to twelve at once**, in any mix; a thirteenth goes on alone. A second tab is a second person. It works without a headset too.

**Whose room it is.** A headset with a drawn room brings it along, and everybody else stands in that room, on the same walls, with the same goo in the same places. Without one, all share an invented room.
If the device it came from leaves, another carries on. Two headsets in two real rooms are not lined up: the second keeps its own room and is told so.

**How others look.** Somebody at a screen is a pair of floating goo eyes that look where that person looks. Somebody in a headset is a body of soft light with moving hands. Everybody has a colour of their own.

**What is shared:** touches and rings, pins, the mode, the open mouth, toys (whoever took one last has it), windows, hung pictures and what is built. A window hangs in the same place for all, but its page runs on each device by itself: what you paint in it stays with you.
**Not shared:** the oracles and what you paint in the air. Everybody has their own, and the others do not see them. In a shared room `Esc` closes Air paint but leaves the toybox open, because the toybox belongs to everybody. A projected wall shows no oracles.

**Sound is never shared.** Nobody can start or raise a pulse on somebody else's device; others see only its light. **Stop, from anybody, silences everybody.** If the line is down at that moment, the page says so and the Stop arrives as soon as the line is back.

**At a screen:** `Shift` and the arrows walk. **Look from** (key `Y`) goes round: your own place, the four corners, from above, through the eyes of whoever wears the headset.

**The wall:** `http://localhost:8480/wall` shows one wall of the room as a flat picture for a projector. *Full screen* first (`F`), then drag the four corners onto the corners of the real wall; `1` to `4` choose a corner, the arrows move it finely (with `Shift` faster).
`T` shows a grid with a circle that should look round, `W` takes the next wall, `M` mirrors it for a projector behind the wall, `P` lets the mouse paint, `Esc` hides the tools. The corners are remembered for each wall. It also works without a hub, at `?view=wall`.

**What the hub knows.** Head, hands, the room's surfaces, touches, toys, windows, whether a pulse runs, and pictures you hang (without their file names) go to the hub and from there to the others in the room. Not to the internet, not to a file: it forgets all of it when it is closed. It keeps only its certificate, a secret and the join code, in `.sensorium-hub` in your user folder; `--new-code` makes a new code. Whoever has the code can come in, and a device inside could pretend to be the headset whose room counts, so give it only to people you trust. `--no-lan` keeps it to this PC, `--lan-ip` helps when it picks the wrong network.

## Six modes

**Bloom**, the home. **Veil**, the grey room painted over in violet and rose, goo sparse. **Flood**, the swarm fills the room. **Mirror**, planes reflect goo and a
body of soft light made from your head and hands (walls only; furniture mirrors just the goo), and each other. **Threshold**, one breathing skin over everything, for the pulse; in your own room it is thin enough to see through. **Vore**: touch the surface it
shall open in, or look at it; the goo of the whole room runs across the corners and pours in, and comes back.

## Comfort

- Works sitting and standing. Nothing has to be reached for above the head or on the floor.
- The headset's boundary stays on. Goo does not beckon beyond an arm's length outside it.
- No flashes: light changes take about a third of a second, pulses never come faster than 1.2 a second. Drumming fingers give one strong ring in 0.8 seconds, the rest are faint. For less movement, open Dev, press the scrolling title, then *Comfort*, *Motion: Calm*, or use the device's own reduced-motion setting: it halves the pulse in the light, stops the drifting, slows the re-flood, takes the fastest moments out of the swarm and leaves out the bursts.
- After twenty minutes the dock suggests a pause, once, in the headset and on a screen.
- If strong low sound is not for you (heart device, pregnancy, epilepsy, migraine), leave the pulse off. Everything else works without it.
- Nothing is recorded, and nothing about you, your hands or your room leaves the device, unless you join a hub (see *Several people in one room*; the page says so there). Only a picture search does, if you make one: its words and which pictures are looked at. The headset does not give the page camera pictures. Pins, your pictures, what you built, the speaker's delay and a short report of the last headset visit (browser, length, kinds of surfaces, frame times, counts of gestures) stay on the device; *Forget* in the Dev panel removes all of them. The page does load its 3D library from jsdelivr and its lettering from Google Fonts.

## For whoever works on it

`?bench=1` puts the inside on `window.__sens`. The Dev panel shows costs, and after a headset session a report to copy: frame times for each mode, granted WebXR modules, planes seen, browser errors.

## Build report

As of 29 December 2026.

**On a real headset: no measurements yet.** Everything here comes from a desktop computer (Chrome, RTX 4060 Ti) and from a headset emulated in that browser, with a made-up room. The emulator played a Quest 3; there was no Quest 2 profile run.
So 72 Hz, heat, real hand tracking, the look over real passthrough, the headset's boundary, kept places and the feel of the speaker are all unmeasured on a Quest 2.

| | Real Quest | Emulated headset | Computer, phone-sized window |
|---|---|---|---|
| Six modes and the changes between them | no report yet | ran | ran |
| Hands on surfaces, ten air gestures, pins | no report yet | ran | ran, with mouse, touch and keys |
| Pulse: thresholds, tapping in, every way to stop it | no report yet | ran; both fists silence it in about 0.4 s, crossed forearms in about 0.9 s | ran; nobody listened to it through a speaker |
| Windows, Shimmer, photos | no report yet | ran; picture search with invented answers only | ran |
| Toybox, Build | no report yet | ran | ran |
| The five oracles, Air paint | no report yet | ran, with hands and controllers | ran, with mouse and touch |
| Switching between room and void, refused passthrough | no report yet | ran | |

**Frame time.** The emulated headset delivered 60 pictures a second, which is the pace of the browser it ran in, not the headset's 72: 16.7 ms on average, 99 % of them under 20 ms. The page's own script took about 1 ms
of that. A Quest 2 has 13.8 ms for everything and is many times slower than this computer, so these numbers only say that nothing stumbles here. The page lowers its own detail when frames come late: six levels in a headset, five on a phone, eight on a computer.

**WebXR modules.** Asked for: `local-floor` (needed), hand tracking, layers, planes, meshes, anchors, hit test, bounded floor (all optional). The emulator granted them, but it grants whatever it is told to. What a Quest 2 grants is
open: after a visit, the Dev panel shows it, with the frame times for each mode. *Copy the report* there is what this section still needs. Hit test is asked for but not used; the page does its own.

**Brightness.** Largest change of any part of the picture (a fortieth of it) within 110 ms, as a share of full brightness: 0.11 to 0.19 between modes, up to 0.24 when the goo wells up after Vore, 0.22 when a whole-wall photo changes (that one from an earlier build). The picture as a whole never changed by more than 0.05.

**Flicker.** Counted for one second at a time, in squares of 20 pixels, every pixel averaged: how much of any patch of 420 by 260 pixels goes up and down by a tenth of full brightness more than three times. The rule of thumb is a quarter at most.
The worst moment, droplets tossed from two cupped hands, had 23 to 34 % and has 6 to 10 % since fast droplets are drawn as long soft streaks. Measured on a screen only, and not with a certified flash test.

**Several devices.** Tested with a real hub on one PC: three screens; two screens and an emulated headset, in both orders; two headsets; twelve devices, most of them scripted, with a thirteenth turned away; lost lines, a hub that is restarted, and hostile messages.
Not tested: a real Quest on the hub, a second PC over real Wi-Fi, the Windows firewall, a real projector, hours of running.

**Oracles and Air paint.** On this computer, two oracles, the open chest and painting with both hands took the page's own script about 1.6 ms a picture in the emulated headset, and about 236,000 triangles for both eyes.
On a Quest 2 that is the heaviest mix besides a live window. When pictures come late, the oracles get lighter bodies, a third one goes home, and light close to the eyes is drawn smaller.

**Known limits**

- Oracles keep away from the eyes by themselves, but a hand can bring one closer: a serpent held 14 cm before the face came to about 17 cm, and the clear skins of jelly, egg and bubble to between 13 and 19 cm.
- The small toys of the chest drift about and now and then touch an oracle or pass through its bubble.
- The jelly, floating low over the chest, can hang into its bell.
- In low or narrow windows (about 880 x 740 and less) the dock covers part of the chest.
- The first opening of the chest or of Air paint can miss a picture or two.
- A live window or Shimmer is by far the most expensive thing in the headset. If frames drop, close windows first.
- Threshold, Mirror and Bloom cost the graphics chip roughly 9 to 14 % more than before the last two rounds of repairs (measured on the computer). If the Quest 2 struggles, start there.
- With a strand of light held open between two pinches, curling the other fingers loosely does not count as fists. Let go of the strand and close both hands, or cross the forearms.
- A window shows a page's canvas, not its buttons or text, and only pages of this site.
- A hand held perfectly flat and still in open air, just after the dock asks for one, can still make a table there.
- Hands laid far over each other on the heart (12 cm or more) count as crossed forearms and stop the pulse.
- If the pages for the windows are not all fetched within seven seconds of going in, the rest are fetched the next time the headset's menu is open.
- The Toybox leaves a little garbage in memory with every frame, which may show as a rare hiccup.
