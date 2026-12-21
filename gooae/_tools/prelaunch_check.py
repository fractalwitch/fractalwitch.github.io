#!/usr/bin/env python3
"""Check Blossom pieces against the pre-launch checklist (gooae/PRELAUNCH.md).

Run from the repo root:
    python3 gooae/_tools/prelaunch_check.py            # every game
    python3 gooae/_tools/prelaunch_check.py --all      # every toy (tutorial only checked for games)
    python3 gooae/_tools/prelaunch_check.py border-patrol starfall-garden

It reads each toy's page (following a redirect into /modules/ when the toy
page is only a stub) and prints one line per toy:
    sound      iPhone sound fix
    select     page text can't be highlighted (unless the toy is a text page)
    bar        DEV / ▲ / HOME toolbar in the header (the gooae shell)
    tutorial   how-to-play tutorial animation (games only)
    webgl      a WebGL piece loads the gooae shell, whose guard shows the
               can't-start glitch screen or "tap to restart" instead of a blank page
    phone      a WebGL piece starts light on phones (pointer:coarse branch, or a
               pixel-ratio cap of 1.5 or less) so its first frames can't reset the GPU

This is a static read of the source. It can't hear a phone or watch the
tutorial play, so finish with the by-hand checks in PRELAUNCH.md.
Exit code 1 when anything fails, so it can gate a push.
"""
import json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GOOAE = os.path.join(ROOT, 'gooae')


def read(path):
    try:
        with open(path, encoding='utf-8', errors='ignore') as fh:
            return fh.read()
    except OSError:
        return None


def resolve(toy):
    """Return (label, source) of the page that really runs the toy."""
    page = os.path.join(GOOAE, toy.get('path', 'toys/%s/' % toy['slug']), 'index.html')
    src = read(page)
    if src is None:
        return None, None
    m = re.search(r"location\.replace\(\s*['\"]([^'\"]+)['\"]", src) or \
        re.search(r'http-equiv=["\']refresh["\'][^>]*url=([^"\'>\s]+)', src, re.I)
    if m and len(src) < 4000:                     # a stub page that hands over to another file
        target = m.group(1).split('?')[0].split('#')[0]
        if target.startswith('/'):
            real = os.path.join(ROOT, target.lstrip('/'))
        else:
            real = os.path.normpath(os.path.join(os.path.dirname(page), target))
        rsrc = read(real)
        if rsrc is not None:
            return os.path.relpath(real, ROOT), rsrc
    return os.path.relpath(page, ROOT), src


def css_rules(src):
    """CSS rules inside <style> blocks only (scanning the scripts is slow and misleading)."""
    for block in re.findall(r'<style[^>]*>(.*?)</style>', src, re.S | re.I):
        block = re.sub(r'/\*.*?\*/', '', block, flags=re.S)
        for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', block):
            yield m.group(1).strip(), m.group(2)


def check_sound(src):
    if not re.search(r'AudioContext|new Audio\(|<audio', src):
        return 'n/a', 'no sound'
    if 'gooae-sound.js' in src:
        return 'pass', 'shared GooSound'
    session = re.search(r"audioSession[^;]{0,60}playback", src) is not None
    silent = re.search(r"createElement\(\s*['\"]audio['\"]\s*\)|new Audio\(", src) is not None
    resume = '.resume(' in src
    if session and silent:
        return 'pass', 'audioSession + silent loop'
    have = [n for n, ok in (('audioSession', session), ('silent loop', silent), ('resume', resume)) if ok]
    return 'fail', ('only ' + ' + '.join(have)) if have else 'no unlock at all'


def check_select(src, toy):
    if toy.get('textPage'):
        return 'n/a', 'marked as a text page'
    ok = False
    for sel, body in css_rules(src):
        if not re.search(r'(?<![-\w])user-select\s*:\s*none', body):
            continue
        parts = [p.strip() for p in sel.split(',')]
        if any(re.fullmatch(r'(html|body|:root|\*)', p) for p in parts):
            ok = True
            break
    if not ok and re.search(r"(documentElement|body)\.style\.(webkitU|u)serSelect\s*=\s*['\"]none", src):
        ok = True
    if not ok:
        return 'fail', 'user-select:none only on parts of the page, or not at all'
    callout = 'touch-callout' in src
    return 'pass', '' if callout else 'add -webkit-touch-callout:none too'


def check_bar(src, slug):
    m = re.search(r'<script[^>]+gooae-shell\.js[^>]*>', src)
    if not m:
        return 'fail', 'no gooae shell'
    tag = m.group(0)
    t = re.search(r'data-toy=["\']([^"\']*)', tag)
    if not t or t.group(1) != slug:
        return 'fail', 'shell loaded but data-toy is %r' % (t.group(1) if t else None)
    return 'pass', ''


def check_tutorial(src, toy):
    if toy.get('experience') != 'games':
        return 'n/a', 'not a game'
    if 'gooae-tutorial.js' in src:
        return 'pass', 'shared GooTutorial'
    if re.search(r'id=["\']howto["\']', src) and re.search(r'TAP TO START', src, re.I):
        return 'pass', 'own in-engine tutorial'
    hint = []
    if re.search(r'how to play', src, re.I):
        hint.append('has How to play text')
    if re.search(r"['\"]attract['\"]", src):
        hint.append('has an attract screen')
    return 'fail', ', '.join(hint) or 'none'


def check_gl(src):
    uses = re.search(r"getContext\(\s*['\"](webgl2|webgl|experimental-webgl)['\"]", src) or \
        re.search(r"THREE\.WebGL|WebGLRenderer|from\s+['\"][^'\"]*three", src)
    if not uses:
        return 'n/a', 'no WebGL'
    m = re.search(r'<script[^>]+gooae-shell\.js[^>]*>', src)
    if not m:
        return 'fail', 'WebGL without the gooae shell: a lost or refused context leaves a blank page'
    if re.search(r'data-gl=["\']off', m.group(0)):
        return 'fail', 'shell loaded with data-gl="off"'
    return 'pass', 'shell WebGL guard'


def check_phone(src):
    if check_gl(src)[0] == 'n/a':
        return 'n/a', 'no WebGL'
    if re.search(r'pointer\s*:\s*coarse', src):
        return 'pass', 'phone start'
    caps = [float(x) for x in re.findall(r'devicePixelRatio\s*\|\|\s*1\s*\)?\s*,\s*([0-9.]+)\s*\)', src)]
    if 'devicePixelRatio' not in src:
        return 'pass', 'no pixel-ratio scaling'
    if caps and max(caps) <= 1.5:
        return 'pass', 'pixel ratio capped at %g' % max(caps)
    return 'fail', 'starts at full sharpness on phones: add a pointer:coarse start or cap the pixel ratio at 1.5'


def main(argv):
    reg = json.load(open(os.path.join(GOOAE, 'toys.json'), encoding='utf-8'))
    toys = reg['toys']
    names = [a for a in argv if not a.startswith('-')]
    if names:
        toys = [t for t in toys if t['slug'] in names]
    elif '--all' not in argv:
        toys = [t for t in toys if t.get('experience') == 'games']
    bad = 0
    mark = {'pass': '✓', 'fail': '✗', 'n/a': '–'}
    for t in toys:
        where, src = resolve(t)
        if src is None:
            print('%-24s page not found' % t['slug']); bad += 1; continue
        res = [('sound', check_sound(src)), ('select', check_select(src, t)),
               ('bar', check_bar(src, t['slug'])), ('tutorial', check_tutorial(src, t)),
               ('webgl', check_gl(src)), ('phone', check_phone(src))]
        bad += any(r[0] == 'fail' for _, r in res)
        cells = '  '.join('%s %s' % (mark[r[0]], k) for k, r in res)
        notes = '; '.join('%s: %s' % (k, r[1]) for k, r in res if r[1] and r[0] != 'n/a')
        print('%-24s %s   %s%s' % (t['slug'], cells, where, ('   [' + notes + ']') if notes else ''))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
