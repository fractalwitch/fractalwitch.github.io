#!/usr/bin/env python3
"""Which version of Sensorium Smart Surfaces wrote this report?

A headset report and a trace begin with "page 1a2b3c4d": a number made of the page's own script. This prints the same number.

    python3 gooae/_tools/sensorium-page-id.py                     # the page as it lies here
    python3 gooae/_tools/sensorium-page-id.py 5f503ab             # the page in a commit
    python3 gooae/_tools/sensorium-page-id.py --find 1a2b3c4d     # the newest commit that has it
"""
import pathlib, re, subprocess, sys

PAGE, ROOT = 'modules/sensorium-smart-surfaces.html', pathlib.Path(__file__).resolve().parents[2]


def git(*a): return subprocess.run(['git', '-C', str(ROOT), *a], capture_output=True, check=True).stdout


def number(raw):
    """FNV-1a over the units of the script as the browser holds it: line ends are one character there, and letters beyond 65535 are two."""
    text = raw.decode('utf-8').replace('\r\n', '\n')
    script = max(re.findall(r'<script type="module">(.*?)</script>', text, re.S), key=len, default='')
    units, h = memoryview(script.encode('utf-16-le')).cast('H'), 2166136261
    for u in units: h = (h ^ u) * 16777619 & 0xffffffff
    return f'{h:08x}'


def main():
    a = sys.argv[1:]
    if a[:1] == ['--find'] and len(a) == 2:
        for c in git('log', '--format=%h', '--', PAGE).decode().split():
            if number(git('show', f'{c}:{PAGE}')) == a[1].lower(): print(git('log', '-1', '--format=%h %ad %s', '--date=short', c).decode().strip()); return
        sys.exit('No commit here has it. It may have been a page that was never committed.')
    print(number(git('show', f'{a[0]}:{PAGE}') if a else (ROOT / PAGE).read_bytes()))


if __name__ == '__main__': main()
