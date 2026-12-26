// 🕷️ The quality ladder: watches the gaps between frames and says how much the picture may cost. Pure, node-tested.
// Going down is quick, going up is slow, and a rung that broke under us is not tried again soon: a picture that keeps
// changing its mind is worse than a plain one.

/** Each rung: images, all pieces drawn for one eye, pieces of the painting itself, the fewest of an image, how rich the place is, how sharp the picture is. */
export const RUNGS = Object.freeze([
  { copies: 5, quads: 8000, pieces: 3400, least: 500, places: 0, sharp: 0.6 },
  { copies: 6, quads: 10500, pieces: 3800, least: 650, places: 0, sharp: 0.75 },
  { copies: 8, quads: 16000, pieces: 4500, least: 900, places: 1, sharp: 0.88 },
  { copies: 12, quads: 26000, pieces: 5200, least: 1300, places: 1, sharp: 1 },
  { copies: 16, quads: 46000, pieces: 7000, least: 1800, places: 2, sharp: 1 },
  { copies: 26, quads: 130000, pieces: 11000, least: 1800, places: 2, sharp: 1 }
]);

/** How many images a set of mirrors wants before it looks whole. */
export const wants = (mirror, folds) => ({ none: 1, floor: 3, twin: 2, hand: 2, quad: 4, kaleido: 2 * folds, corridor: 13, hall: 15 })[mirror] ?? 1;

/**
 * What a rung allows for these mirrors: images, pieces of the painting, pieces of each image. The painting comes first and its images show
 * what is left, the newest light of it. A mandala with missing petals is broken, and so is one with a fuller petal: it keeps all of them, all alike.
 */
export function share(rung, mirror, folds, out = {}) {
  const want = wants(mirror, folds), whole = mirror === 'kaleido', n = out.copies = whole ? want : Math.min(want, rung.copies);
  const each = Math.floor(whole ? rung.quads / n : n > 1 ? (rung.quads - rung.pieces) / (n - 1) : rung.pieces);
  out.images = Math.min(rung.pieces, Math.max(rung.least, each)); out.pieces = whole ? out.images : rung.pieces; return out;
}

const WINDOW = 0.5, HITCH = 0.25;        // seconds that are judged together; a gap longer than this is a pause, not a slow frame

/** `bad` and `good` are mean gaps in units of the display's own frame. */
export function makeLadder({ start = 2, top = RUNGS.length - 1, bad = 1.12, good = 1.05, learns = false } = {}) {
  let at = Math.min(start, top), sum = 0, n = 0, slow = 0, smooth = 0, stuck = 0, own = 0, climb = 4, climbed = Infinity, quiet = 1.5;
  const go = (to) => { at = to; sum = n = slow = smooth = 0; quiet = 0.6; };
  return {
    get level() { return at; }, get rung() { return RUNGS[at]; },
    /** Something is being loaded or has just changed: the next `seconds` say nothing about this machine. */
    grace(seconds = 1.5) { quiet = Math.max(quiet, seconds); sum = n = 0; },
    /** `gap`: seconds since the last frame. `frame`: seconds a frame of this display should take. True when the rung changed.
     *  A display that is slower than it says (battery saver, a phone's camera at 30) is found out: when the cheapest picture is still
     *  late, being late is simply how fast it goes, and from there on that is the measure. Only for screens that `learns`: a headset
     *  tells its true rate, and must never settle for half of it. */
    step(gap, frame) {
      if (!(gap > 0) || gap > HITCH) return false;
      climbed += gap; if (quiet > 0) { quiet -= gap; return false; }
      sum += gap; n++; if (sum < WINDOW) return false;
      const took = sum / n; sum = n = 0; if (own && took < own * 0.9) own = 0;
      const mean = took / Math.max(frame, own);
      stuck = learns && mean > bad && at === 0 ? stuck + 1 : 0; if (stuck > 5) { stuck = 0; own = took; return false; }
      if (mean > bad) { smooth = 0; if (++slow >= 2 && at > 0) { if (climbed < 12) climb = Math.min(240, climb * 4); go(at - 1); return true; } }
      else { slow = 0; smooth = mean < good ? smooth + WINDOW : 0; if (smooth >= climb && at < top) { climbed = 0; go(at + 1); return true; } }
      return false;
    }
  };
}
