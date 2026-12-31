"""🕸️ One playspace for several devices: this PC shows Sensorium Smart Surfaces to itself and to the home network, and passes messages between them.

    python gooae/_tools/sensorium-hub.py                    then open the addresses it prints; Ctrl+C ends it
      --http-port 8480  --https-port 8443                   other ports (without a wish the network side takes 8443, or the next free one)
      --no-lan                                              this PC only
      --lan-ip 192.168.1.20                                 when it picks the wrong network (a VPN, two cards)
      --state DIR                                           where the certificate, the secret and the join code are kept (default ~/.sensorium-hub)
      --new-code                                            another join code; everybody who came in with the old one is out
      --test                                                loopback http only, quiet, any /modules/*.html (for the test bench)

Nothing goes to the internet, nothing is recorded. The shared world lives in memory until the hub is closed; movies and moving pictures lie in a temporary folder as long as they hang somewhere, and go with the hub. The hub understands nothing about goo: it gives the messages one order, knows who is here,
has the clock and says who the host is. The loopback side needs no code, for only this PC can reach it; the network side shows nothing but the join page without one."""
import argparse, asyncio, contextlib, datetime, hashlib, hmac, html, ipaddress, json, logging, math, os, pathlib, re, secrets, shutil, socket, ssl, subprocess, sys, tempfile, time, traceback, urllib.parse
from collections import deque

ROOT = pathlib.Path(os.path.realpath(__file__)).parents[2]
PIECE, SCRIPT = 'modules/sensorium-smart-surfaces.html', '<script>window.__HUB={"v":1,"path":"/world"}</script>'
OTHERS = ('modules/parametric-tentacle.html',)                                   # besides the piece and /gooae/**
K, M = 1 << 10, 1 << 20
MOST, BIG, WORLD, BEHIND, FLOOD, HEAPS, PACE = 12, 900 * K, 24 * M, 4 * M, 200, 32 * M, 300 * K
# what is kept, and how large, how many for all, how many of one person's. Each kind has places of its own: nobody can sit on those of another
KEPT = {'room': (256 * K, 1, 1), 'pins': (32 * K, 1, 1), 'mode': (K, 1, 1), 'base': (K, 1, 1), 'vore': (2 * K, 1, 1), 'toys/box': (8 * K, 1, 1), 'win/': (4 * K, 40, 12), 'pic/': (BIG, 24, 12), 'ins/': (4 * K, 30, 10), 'spray/': (24 * K, 12, 6)}
# movies: how large one may be, how much and how many for all, how much and how many of one person's, how many on their way in at once from one person and from all, and what has to stay free on the disk
CLIP = {'each': 400 * M, 'all': 1536 * M, 'files': 16, 'mine_all': 1024 * M, 'mine': 8, 'at_once': 2, 'coming': 6, 'free': 2048 * M}
HUNK, DRIP = 256 * K, 512 * K                                                     # what goes to or from the disk in one go; what has to come in every SPAN['drip'] seconds
# what one person may send: so much at once, and so much in every second after that. all: whatever comes in; more than that ends the line, the others are only refused
PURSE = {'all': (20 * M, 2 * M), 'pic': (16 * M, M), 'ev': (512 * K, 64 * K), 'rest': (4 * M, M), 'claim': (6, 1)}
HUES = tuple((round((-.17 + .38 * math.acos(1 - 2 * i / 11) / math.pi) % 1, 3), n) for i, n in enumerate(('cyan', 'sky', 'azure', 'blue', 'indigo', 'violet', 'purple', 'plum', 'orchid', 'magenta', 'pink', 'rose')))      # places on the piece's own ring of colours, from cyan over violet to rose, in steps that look alike there
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8'}
SPAN = {'hold': 120, 'seat': 60, 'hello': 5, 'pause': 60, 'slow': 3, 'beat': 20, 'idle': 20, 'there': 1.5, 'other': 6, 'shut': 600, 'clip': 60, 'fresh': 10, 'drip': 30}      # seconds; a test may shorten them, see main()

def leave(why): print(f'\n  {why}\n', flush=True); sys.exit(1)
if sys.version_info < (3, 11): leave('This needs Python 3.11 or newer.')
try: from aiohttp import web, WSMsgType, WSCloseCode
except ImportError: leave('This needs aiohttp. Type:  python -m pip install aiohttp cryptography')

quiet, said = False, set()
def say(line, once=None):
    if once is not None:
        if once in said: return
        said.add(once)
    try: print(('' if quiet else '  ') + line, flush=True)
    except (OSError, ValueError): pass                                             # the window it wrote to is gone

# ═══════════════════════════════════════════════════════════════ 🌀 the world ═══
def never(_): raise ValueError('not a number')
read = json.JSONDecoder(parse_constant=never).decode                               # NaN and Infinity are no JSON: one of them would break everybody's JSON.parse
dump = json.JSONEncoder(allow_nan=False, separators=(',', ':')).encode
KEY, WORD, SEAT = re.compile(r'room|pins|mode|base|vore|toys/box|(win|pic|ins|spray)/[a-z0-9-]{1,40}|own/\d{1,2}', re.ASCII), re.compile(r'[a-zA-Z]{1,24}'), re.compile(r'[A-Za-z0-9_-]{8,64}')
NAME, LOCAL = re.compile(r'[0-9a-f]{32}'), re.compile(r'(candidate:[A-Za-z0-9+/]{1,32} \d{1,5} (?:udp|tcp) \d{1,10} )[A-Za-z0-9-]{1,64}\.local(?= \d{1,5} typ host\b)', re.ASCII | re.IGNORECASE)
class Refused(Exception): pass

class Purse:
    def __init__(self, most, rate): self.most, self.rate, self.has, self.t = most, rate, most, time.perf_counter()
    def pay(self, n):
        t = time.perf_counter(); self.has = min(self.most, self.has + (t - self.t) * self.rate); self.t = t
        if n > self.has: return False
        self.has -= n; return True

class Line:
    """What still has to go out to one device. Of a stream only the latest counts, a stop goes first, pictures go last, whenever nothing else waits; everything else keeps its order."""
    def __init__(self, ws, transport): self.ws, self.transport, self.q, self.heavy, self.streams, self.behind, self.fat, self.went, self.wake, self.dead = ws, transport, deque(), deque(), {}, 0, None, 0, asyncio.Event(), False
    def push(self, text, stream=None, front=False, free=False, heavy=False):
        if self.dead: return
        old = stream and self.streams.get(stream)
        if old: self.behind += len(text) - old[1]; old[0], old[1] = text, len(text)
        else:
            item = [text, 0 if free else len(text), stream]; self.behind += item[1]
            if stream: self.streams[stream] = item
            self.q.appendleft(item) if front else (self.heavy if heavy else self.q).append(item)
        self.wake.set(); self.check()
    def check(self):                                                               # a whole wall of pictures may take a while in a slow Wi-Fi. Whoever is far behind and hardly reads any more has to go
        t = time.perf_counter()
        if self.behind <= BEHIND: self.fat = None
        elif self.fat is None: self.fat, self.went = t, 0
        elif t - self.fat > SPAN['slow']:
            if self.went < (t - self.fat) * PACE: self.cut()
            else: self.fat, self.went = t, 0
        if self.behind > HEAPS: self.cut()
    def cut(self):
        if not self.dead: self.dead = True; self.q.clear(); self.heavy.clear(); self.streams.clear(); self.wake.set(); self.transport and self.transport.abort()
    async def run(self):
        try:
            while not self.dead:
                while self.q or self.heavy:
                    item = (self.q or self.heavy).popleft()
                    if item[2]: self.streams.pop(item[2], None)
                    await self.ws.send_str(item[0]); self.behind -= item[1]; self.went += item[1]
                self.wake.clear(); await self.wake.wait()
        except (OSError, RuntimeError): self.cut()

class Person:
    def __init__(self, id, role, hue, seat): self.id, self.role, self.hue, self.seat, self.line, self.real, self.shy, self.kinds, self.heard, self.wish, self.purse = id, role, hue, seat, None, None, 0, set(), 0, None, {k: Purse(*v) for k, v in PURSE.items()}; self.pass_, self.addr = secrets.token_hex(16), None      # pass_: shows that an upload is theirs; addr: where the others reach them; heard: when it last said anything; shy: when it last said it does not want to be the host
    @property
    def name(self): return next(n for h, n in HUES if h == self.hue) + (' wall' if self.role == 'wall' else ' visitor')

class World:
    def __init__(self): self.t0, self.people, self.seats, self.world, self.size, self.rev, self.ids = time.perf_counter(), {}, {}, {}, 0, 0, 0; self.host, self.real, self.wait, self.room_real, self.stopped = None, False, None, False, None; self.clips, self.lan = Clips(self), None      # stopped: when somebody last pressed Stop; lan: this PC in the network
    def now(self): return round(time.perf_counter() - self.t0, 5)
    def all(self, text, but=None, **how):
        for p in list(self.people.values()):
            if p is not but: p.line.push(text, **how)

    def put(self, key, text, by):                                                  # text None takes it away. Everybody hears it, the sender too, in one order
        old = self.world.pop(key, None); self.rev += 1
        if old: self.size -= len(old[0]) + len(key)
        if text is not None: self.world[key] = (text, self.rev, by); self.size += len(text) + len(key)
        if key.startswith('own/'): self.all(f'{{"k":"own","key":"{key}","id":{text or "null"},"rev":{self.rev},"at":{self.now()}}}')
        else: self.all(f'{{"k":"set","key":"{key}","val":{text or "null"},"rev":{self.rev},"by":{by},"f":{by},"at":{self.now()}}}', heavy=key.startswith('pic/'))
        if key == 'room': self.room_real = text is not None and self.real

    def place(self, kind, p):
        """A place for one more window or picture. When all are taken, the oldest of somebody who is gone gives way, or of whoever has the most."""
        _, most, each = KEPT[kind]; all_ = [(k, v[2]) for k, v in self.world.items() if k.startswith(kind)]; of = lambda i: sum(by == i for _, by in all_)
        if of(p.id) >= each: raise Refused('many')
        if len(all_) < most: return
        old = next((k for k, by in all_ if by not in self.people), None) or next((k for k, by in all_ if of(by) == max(of(b) for _, b in all_) > of(p.id) + 1), None)
        if not old: raise Refused('many')
        self.put(old, None, 0)

    # who the host is: a real room beats an unreal one, between equals the one who has it keeps it, and a real room waits a while for its host to come back
    def tell_host(self, only=None):                                                # nothing has changed: only the one who asked hears it
        text = f'{{"k":"host","id":{self.host.id if self.host else "null"},"real":{str(self.real).lower()},"at":{self.now()}}}'
        only.line.push(text) if only else self.all(text)
    def clear(self, *keys):
        for k in keys:
            if k in self.world: self.put(k, None, 0)
    def give(self, p, real): self.host, self.real, self.wait, p.shy = p, real, None, 0; self.tell_host()
    def elect(self):                                                               # an invented room goes on with the next host, who has stood in it all the time. A real one is where its headset is, or nowhere
        if self.room_real: self.clear('room', 'pins')
        c = sorted((p for p in self.people.values() if p.role == 'body'), key=lambda p: (not p.real, p.shy))       # sorted keeps the order of coming
        if c and c[0].real: self.clear('pins')
        if c: self.give(c[0], bool(c[0].real))
        else: self.clear('room', 'pins'); self.host, self.real, self.wait = None, False, None; self.tell_host()
    def vacate(self):
        if self.room_real and 'room' in self.world:                                # with another real room waiting its turn, only a short while
            other = any(p.real and p is not self.host for p in self.people.values()); self.host, self.real, self.wait = None, True, time.perf_counter() + min(SPAN['hold'], SPAN['other'] if other else SPAN['hold']); self.tell_host()
        else: self.elect()
    def wished(self, p):                                                           # claims and yields move the whole room, so they come one a second at most. Of several the last one counts
        if p.wish is None or not p.purse['claim'].pay(1): return
        w, p.wish = p.wish, None
        if w != 'yield': return self.claim(p, w)
        p.real, p.shy = None, self.now(); self.vacate() if self.host is p else self.tell_host(p)
    def claim(self, p, real):
        p.real, p.shy = real, 0
        if self.host is p and self.real and not real: p.shy = self.now(); self.vacate()
        elif self.host is p and self.real == real: self.tell_host(p)
        elif self.host is p: self.give(p, real)
        elif self.host is None and (real or self.wait is None): self.give(p, real)
        elif real and not self.real: self.clear('pins'); self.give(p, True)         # the old room stays to stand in until the new one is there, a moment later; its pins would hang on the wrong walls
        else: self.tell_host(p)

    def colour(self, away):                                                        # the one farthest from everybody who is here, and if possible from those who may come back in a moment
        here = [i for i, (h, _) in enumerate(HUES) for p in self.people.values() if p.hue == h]; soon = [i for i, (h, _) in enumerate(HUES) if h in away]; far = lambda i, l: min((abs(i - j) for j in l), default=99)
        return HUES[max((i for i in range(len(HUES)) if i not in here), key=lambda i: (i not in soon, far(i, here), far(i, soon), -i))][0]
    def sits(self, role, seat): return next((p for p in self.people.values() if seat and p.seat == f'{role} {seat}'), None)
    def come(self, role, seat, line):
        p = self.sits(role, seat); key = seat and f'{role} {seat}'
        if p: old, p.line = p.line, line; return p, old                             # the same one, faster back than we noticed the loss: nobody else hears of it
        if len(self.people) >= MOST: raise Refused('full')
        was = key and self.seats.pop(key, None); used = {p.hue for p in self.people.values()}; kept = {s[1] for s in self.seats.values()}
        if was and was[1] not in used: id, hue = was[0], was[1]
        else: self.ids += 1; id = was[0] if was else self.ids; hue = self.colour(kept)
        p = Person(id, role, hue, key); p.line = line; self.all(dump({'k': 'came', 'id': id, 'role': role, 'hue': hue, 'at': self.now()})); self.people[id] = p
        say(f'A {p.name} came in ({len(self.people)} here).'); return p, None
    def go(self, p):
        self.people.pop(p.id, None); said.discard('full'); self.all(f'{{"k":"left","id":{p.id},"at":{self.now()}}}')
        if p.seat:
            self.seats[p.seat] = (p.id, p.hue, time.perf_counter() + SPAN['seat'])
            while len(self.seats) > 64: self.seats.pop(next(iter(self.seats)))
        for k in [k for k, v in self.world.items() if k.startswith('own/') and v[0] == str(p.id)]: self.put(k, None, 0)
        named = ' '.join(v[0] for k, v in self.world.items() if k.startswith(('win/', 'spray/')))
        for k in [k for k, v in self.world.items() if k.startswith('pic/') and v[2] == p.id and f'"{k[4:]}"' not in named]: self.put(k, None, 0)      # pictures that hang nowhere go with whoever brought them
        if self.host is p: self.vacate()
        say(f'A {p.name} went ({len(self.people)} here).')
    def welcome(self, p):
        kept = ','.join(f'"{k}":{{"val":{t},"rev":{r},"by":{b}}}' for k, (t, r, b) in self.world.items())
        head = dump({'k': 'welcome', 'v': 1, 'id': p.id, 'hue': p.hue, 'seat': p.seat.split(' ', 1)[1] if p.seat else '', 'now': self.now(), 'stop': self.stopped, 'host': {'id': self.host.id if self.host else None, 'real': self.real}, 'peers': [{'id': o.id, 'role': o.role, 'hue': o.hue} for o in self.people.values() if o is not p],
                     **({'clip': {'pass': p.pass_ if p.role == 'body' else None, 'most': CLIP['each'], 'mine': CLIP['mine']}} if self.clips.folder else {})})
        return f'{head[:-1]},"world":{{{kept}}}}}'
    def tick(self):
        t = time.perf_counter()
        for k in [k for k, s in self.seats.items() if s[2] < t]: del self.seats[k]
        if self.wait is not None and t > self.wait: self.elect()
        for p in list(self.people.values()): self.wished(p); p.line.check()
        self.clips.tick()

    def hear(self, p, m):
        k, wall = m.get('k'), p.role == 'wall'
        if k == 'ping': return p.line.push(dump({'k': 'pong', 'c': m.get('c') if isinstance(m.get('c'), (int, float)) else 0, 'now': self.now()}), front=True)
        if k == 'st':
            s = m.get('s')
            if not isinstance(s, str) or not WORD.fullmatch(s): raise Refused('bad')
            if wall and s != 'touch': raise Refused('wall')
            if s not in p.kinds and len(p.kinds) >= 10: raise Refused('many')
            p.kinds.add(s); m['f'], m['at'] = p.id, self.now(); text = dump(m)
            if len(text) > 64 * K: raise Refused('big')
            if not p.purse['rest'].pay(len(text)): raise Refused('rate')
            return self.all(text, p, stream=(p.id, s))
        if k == 'ev':
            e, to = m.get('e'), m.get('to')
            if not isinstance(e, str) or not WORD.fullmatch(e): raise Refused('bad')
            if e == 'stop': return self.stop(p)
            if wall and e not in ('ring', 'knock', 'cast'): raise Refused('wall')
            m['f'], m['at'] = p.id, self.now(); text = dump(m)
            if len(text) > 16 * K: raise Refused('big')
            if not p.purse['ev'].pay(len(text)): raise Refused('rate')
            if e == 'cast':                                                        # two devices finding each other for a shared tab. Browsers write a made-up name in place of their address, which hardly any other device can look up: here goes the address they came from
                if type(to) is not int: raise Refused('bad')
                if p.addr and m.get('raw') is not True: text = LOCAL.sub(lambda c: c[1] + p.addr, text)
            if to is None: return self.all(text, p)
            one = self.host if to == 'host' else self.people.get(to) if type(to) is int else None
            if one: return one.line.push(text)
            if to == 'host': raise Refused('nohost')
            if type(to) is not int: raise Refused('bad')
            return
        if k in ('claim', 'yield', 'set', 'own') and wall: raise Refused('wall')
        if k in ('claim', 'yield'): p.wish = 'yield' if k == 'yield' else m.get('real') is True; return self.wished(p)
        if k == 'own':
            key = m.get('key'); key = f'own/{key}' if type(key) is int else key if isinstance(key, str) and key.startswith('own/') else f'own/{key}'
            if not KEY.fullmatch(key): raise Refused('key')
            if not p.purse['rest'].pay(100): raise Refused('rate')
            return self.put(key, str(p.id), p.id)
        if k == 'set':
            key = m.get('key')
            if not isinstance(key, str) or not KEY.fullmatch(key) or key.split('/')[0] == 'own': raise Refused('key')
            if 'val' not in m: raise Refused('bad')
            if key in ('room', 'pins') and self.host is not p: raise Refused('host')
            if key == 'ins/clock' and m['val'] is not None:                            # the beat that everybody's loops are counted from: a start that lies years away would make them count for ever
                v = m['val']; n = [v.get(x) for x in ('bpm', 't0')] if isinstance(v, dict) else [None]
                if any(type(x) not in (int, float) or abs(x) > 1e6 for x in n): raise Refused('bad')
            if m['val'] is None: return self.put(key, None, p.id)
            kind = key if key in KEPT else key.split('/')[0] + '/'; text = dump(m['val'])
            if len(text) > KEPT[kind][0] or key == 'room' and isinstance(m['val'], list) and len(m['val']) > 80: raise Refused('big')
            if not p.purse['pic' if kind == 'pic/' else 'rest'].pay(len(text)): raise Refused('rate')
            if key not in self.world and KEPT[kind][1] > 1: self.place(kind, p)
            old = self.world.get(key)
            if self.size + len(text) + len(key) - (len(old[0]) + len(key) if old else 0) > WORLD: raise Refused('big')
            return self.put(key, text, p.id)
        raise Refused('bad')
    def stop(self, p):
        self.stopped = self.now(); p.line.push(f'{{"k":"stopped","at":{self.stopped}}}', front=True)               # so that whoever pressed it knows it went out
        self.all(f'{{"k":"ev","e":"stop","f":{p.id},"at":{self.stopped}}}', p, front=True)      # always, to everybody, before anything that waits, whatever else the message said

def address(who, lan):
    """Where the others reach somebody who came in from there. This PC itself comes in by its inner line, which leads nowhere from outside."""
    try: a = ipaddress.ip_address((who or '').partition('%')[0])
    except ValueError: return None
    a = getattr(a, 'ipv4_mapped', None) or a; return lan if a.is_loopback else str(a)

async def there(p):
    """Is somebody still sitting there? Every page answers this at once; a line that died without a word does not."""
    t = time.perf_counter(); p.line.push('{"k":"there"}', front=True)
    while time.perf_counter() - t < SPAN['there']:
        await asyncio.sleep(.03)
        if p.line.dead or p.line.ws.closed: return False
        if p.heard > t: return True
    return False

def kind(m):
    """What a broken message wanted to be, in the words of the page and nothing else: ' (set ins)'"""
    if not isinstance(m, dict): return ''
    l = [str(m.get(k)).split('/')[0] for k in ('k', 'e', 's', 'key') if isinstance(m.get(k), str)]; l = [w for w in l if re.fullmatch('[a-z]{1,12}', w)]; return f' ({" ".join(l)})' if l else ''

async def talk(world, req):
    """One device, from its first message to its last."""
    ws = web.WebSocketResponse(max_msg_size=BIG, heartbeat=SPAN['beat'], compress=False, timeout=2); await ws.prepare(req); line = Line(ws, req.transport); p = None; out = None
    try:
        try:
            async with asyncio.timeout(SPAN['hello']): first = await ws.receive()
            m = read(first.data) if first.type == WSMsgType.TEXT else None
        except (TimeoutError, ValueError, RecursionError): m = None
        why = None if isinstance(m, dict) and m.get('k') == 'hello' and m.get('role') in ('body', 'wall') else 'hello'
        if not why and m.get('v') != 1: why = 'version'
        if not why:
            seat = m.get('seat'); seat = seat if isinstance(seat, str) and SEAT.fullmatch(seat) else None; sits = world.sits(m['role'], seat)
            if sits and await there(sits): seat = secrets.token_hex(12)                # a doubled tab brings a copy of the seat: two tabs are two people, and the welcome tells the newcomer which seat is its own
            try: p, old = world.come(m['role'], seat, line)
            except Refused as e: why = str(e); say('Somebody else wanted to come in, but the room is full.', once='full')
        if why:
            if not ws.closed: await ws.send_str(dump({'k': 'no', 'why': why})); await ws.close(code=WSCloseCode.TRY_AGAIN_LATER if why == 'full' else WSCloseCode.POLICY_VIOLATION, message=why.encode())
            return ws
        p.addr = address(req.remote, world.lan)
        if old: old.dead = True; old.q.clear(); old.heavy.clear(); old.wake.set(); keep(part(old))
        first = not old and world.host is None and world.wait is None and p.role == 'body'
        if first: world.host, world.real = p, False                                # so that its welcome says so already
        line.push(world.welcome(p), free=True); out = asyncio.create_task(line.run())
        if first: world.tell_host()
        times, told = deque(maxlen=FLOOD * 3 + 1), False
        async for msg in ws:
            if line.dead or p.line is not line: break
            if msg.type == WSMsgType.ERROR:                                            # no message at all: this is how the library says that the line is broken, or that nobody has answered for a while (a headset laid down, a locked phone)
                if getattr(msg.data, 'code', 0) == WSCloseCode.MESSAGE_TOO_BIG: say(f'The {p.name} sent more at once than the hub takes. That broke the line.')
                elif isinstance(msg.data, TimeoutError): say(f'The {p.name} no longer answers. Asleep, or out of the Wi-Fi.')
                break
            t = time.perf_counter(); times.append(t); p.heard = t; n = len(msg.data) if msg.type in (WSMsgType.TEXT, WSMsgType.BINARY) else 0
            if (len(times) == times.maxlen and t - times[0] < 3) or not p.purse['all'].pay(n):
                say(f'The {p.name} sent far too much and was let go.'); await ws.send_str(dump({'k': 'no', 'why': 'rate'})); await ws.close(code=WSCloseCode.POLICY_VIOLATION, message=b'rate'); break
            m = None
            try:
                if msg.type != WSMsgType.TEXT: raise Refused('bad')
                if n > 300 * K and '"pic/' not in msg.data[:200]: raise Refused('big')                             # only a picture is that large, and nobody has to read the rest
                m = read(msg.data)
                if not isinstance(m, dict): raise Refused('bad')
                world.hear(p, m)
            except (Refused, ValueError, TypeError, RecursionError) as e:
                why = str(e) if isinstance(e, Refused) else 'bad'
                if why in ('bad', 'big') and isinstance(msg.data, str) and '"stop"' in msg.data[:4000]: world.stop(p)       # a stop with something broken around it is still a stop
                if not told and why == 'bad': told = True; say(f'The {p.name} sent something that is no message{kind(m)}. It was dropped.')
                line.push(dump({'k': 'no', 'why': why, **({'about': str(m.get('key') or m.get('e') or m.get('s') or m.get('k'))[:48]} if isinstance(m, dict) else {})}))
        return ws
    finally:
        if p and p.line is line:
            if line.behind > BEHIND: say(f'The {p.name} was too slow and was let go.')
            world.go(p)
        line.dead = True
        if out: out.cancel()
async def part(line):                                                              # an old line of somebody who is here again. 4001 tells a doubled tab to take a seat of its own
    try: await asyncio.wait_for(line.ws.close(code=4001, message=b'seat'), 3)
    except Exception: pass
    if line.transport: line.transport.abort()
tasks = set()
def keep(co): t = asyncio.ensure_future(co); tasks.add(t); t.add_done_callback(tasks.discard)

# ═══════════════════════════════════════════════════════════════ 🎬 movies ═══
class No(Exception):
    """An upload that is not taken: the status, and one word for the page."""
def movie(b, size):
    """What the first bytes say it is, or None. The name and the type that came with it count for nothing."""
    if b[:6] in (b'GIF87a', b'GIF89a'): return 'image/gif'
    if b[:4] == b'RIFF' and b[8:12] == b'WEBP': return 'image/webp'
    if b[:8] == b'\x89PNG\r\n\x1a\n': return 'image/png'
    if b[:4] == b'\x1a\x45\xdf\xa3': return 'video/webm' if re.search(rb'\x42\x82.{1,8}webm', b[:100], re.DOTALL) else None
    n, box = int.from_bytes(b[:4], 'big'), b[4:8]
    if box == b'ftyp' and 12 <= n <= size:
        kinds = {b[i:i + 4] for i in range(8, min(n, len(b) - 3), 4)}
        return 'image/avif' if kinds & {b'avif', b'avis'} else None if kinds & {b'heic', b'heix', b'hevc', b'heim', b'heis', b'mif1', b'msf1'} else 'video/mp4'
    return 'video/mp4' if box in (b'moov', b'mdat', b'wide', b'free', b'skip') and (n in (0, 1) or 8 <= n <= size) else None      # QuickTime from before there was a name for it. The browsers want to hear mp4 for .mov too
def lock(path):
    """Holds a file as long as this program lives, however it ends. None: another hub holds it."""
    fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o600)
    try:
        if os.name == 'nt': import msvcrt; msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
        else: import fcntl; fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return fd
    except OSError: os.close(fd); return None
async def aside(do, *a):
    """The disk may take its time, but never the time of the others. Whoever is called off meanwhile still waits until the disk has let go."""
    t = asyncio.ensure_future(asyncio.to_thread(do, *a))
    try: return await asyncio.shield(t)
    except asyncio.CancelledError: await asyncio.wait({t}); raise
class Clip:
    def __init__(self, by, size, path): self.by, self.size, self.path, self.got, self.name, self.kind, self.t, self.lines = by, size, path, 0, '', '', time.perf_counter(), set()      # t: when something in the room last named it; lines: who is being sent some of it right now

class Clips:
    """Movies and moving pictures are too large for messages and for memory: they lie in a folder of their own among the temporary files, under their fingerprint, as long as a window or a spray names them, and never longer than the hub runs."""
    def __init__(self, world): self.world, self.have, self.coming, self.old, self.folder, self.held, self.rev, self.said = world, {}, [], [], None, None, -1, set()      # old: taken out, but the disk has not let go of it yet
    def open(self):
        """Each hub has its own folder, and first sweeps up what hubs left behind that were shut down hard: a lock that dies with its hub tells the living from the dead."""
        base = pathlib.Path(os.path.realpath(tempfile.gettempdir())) / ('sensorium-hub-clips' + (f'-{os.getuid()}' if hasattr(os, 'getuid') else ''))
        base.mkdir(mode=0o700, exist_ok=True)
        if ROOT in base.parents or os.path.realpath(base) != str(base) or hasattr(os, 'getuid') and base.stat().st_uid != os.getuid(): raise OSError('not a place for them')
        for f in base.glob('*.lock'):
            with contextlib.suppress(OSError):
                fd = lock(f)
                if fd is None: continue
                shutil.rmtree(f.with_suffix(''), ignore_errors=True); os.close(fd)
                if not f.with_suffix('').exists(): f.unlink()                       # else the next hub tries again
        while self.held is None: f = base / f'{secrets.token_hex(8)}.lock'; self.held = lock(f)
        self.folder = f.with_suffix(''); self.folder.mkdir(mode=0o700)
    def close(self):
        if self.held is None: return
        shutil.rmtree(self.folder, ignore_errors=True); os.close(self.held); self.held = None
        if not self.folder.exists():
            with contextlib.suppress(OSError): self.folder.with_suffix('.lock').unlink()

    def named(self):
        if self.rev != self.world.rev: self.rev = self.world.rev; self.said = {n for k, v in self.world.world.items() if k.startswith(('win/', 'spray/')) for n in re.findall(r'"([0-9a-f]{32})"', v[0])}
        return self.said
    def drop(self, c):
        self.have.pop(c.name, None); self.old.append(c)
        for line in list(c.lines): line.abort()                                    # whoever still reads would hold the file, and its place, for as long as they like
        self.tidy()
    def tidy(self):
        for c in list(self.old):
            try: os.unlink(c.path)
            except FileNotFoundError: pass
            except OSError: continue                                               # somebody has it open: a reader who is just leaving, a virus scanner
            self.old.remove(c)
    def tick(self):
        if self.old: self.tidy()
        if not self.have: return
        t, names = time.perf_counter(), self.named()
        for c in list(self.have.values()):
            if c.name in names: c.t = t
            elif t - c.t > SPAN['clip']: self.drop(c)

    def place(self, p, size):
        """A place for one more. What nobody shows any more gives way before anybody is turned away, then what hangs there from people who are gone. Nobody can take all places."""
        t, w, names = time.perf_counter(), self.world, self.named(); mine = lambda x: x.by == p.id; back = {s[0] for s in w.seats.values()}
        def full(files, most, who=lambda x: True): l = [x for x in (*self.have.values(), *self.coming) if who(x)]; return len(l) >= CLIP[files] or sum(x.size for x in l) + size > CLIP[most]
        if sum(map(mine, self.coming)) >= CLIP['at_once'] or len(self.coming) >= CLIP['coming']: raise No(429, 'busy')
        idle = sorted((c for c in self.have.values() if c.name not in names and t - c.t > (min(2, SPAN['fresh']) if mine(c) else SPAN['fresh'])), key=lambda c: c.t); left = [c for c in self.have.values() if c.name in names and c.by not in w.people and c.by not in back]
        for c in filter(mine, list(idle)):
            if full('mine', 'mine_all', mine): idle.remove(c); self.drop(c)
        if full('mine', 'mine_all', mine): raise No(507, 'many')
        for c in idle + left:
            if not full('files', 'all'): break
            for k in [k for k, v in w.world.items() if k.startswith(('win/', 'spray/')) and f'"{c.name}"' in v[0]]: w.put(k, None, 0)
            self.drop(c)
        if full('files', 'all'): raise No(507, 'full')
        if shutil.disk_usage(self.folder).free - sum(x.size - x.got for x in self.coming) - size < CLIP['free']:
            say(f"This PC has less than {CLIP['free'] // M / 1024:.0f} GB of free disk, so movies and GIFs of one device are still pictures for the others. Free some space, and it goes by itself.", 'disk'); raise No(507, 'disk')
        c = Clip(p.id, size, self.folder / secrets.token_hex(12)); self.coming.append(c); return c

    async def take(self, req):
        """One file on its way in, straight to the disk, in pieces that nobody else has to wait for."""
        pass_ = req.headers.get('X-Pass', '').encode('utf-8', 'replace'); p = next((p for p in self.world.people.values() if p.role == 'body' and hmac.compare_digest(p.pass_.encode(), pass_)), None); want, size = req.headers.get('X-Name', ''), req.content_length
        if not p: raise No(403, 'pass')
        if req.headers.get('Content-Encoding', 'identity').lower() != 'identity': raise No(415, 'kind')      # it would be unpacked on the way in, to who knows what size
        if want and not NAME.fullmatch(want): raise No(400, 'name')
        if size is None: raise No(411, 'length')
        if size > CLIP['each']: raise No(413, 'big')
        if size < 24: raise No(415, 'kind')
        c, f, sha, loop = self.place(p, size), None, hashlib.sha256(), asyncio.get_running_loop()
        def write(data):
            if shutil.disk_usage(self.folder).free < CLIP['free']: raise No(507, 'disk')     # others fill the disk too
            f.write(data); sha.update(data)
        try:
            async with asyncio.timeout(SPAN['drip']) as end:                       # so much has to come in every while: a line that is dead or only drips would hold a place for hours
                bits, n, mark = [], 0, DRIP
                while c.got < size:
                    try: bit = await req.content.readany()
                    except Exception: bit = b''                                    # the line broke: aiohttp has several names for that
                    if not bit: raise ConnectionResetError('cut off')
                    bits.append(bit); n += len(bit); c.got += len(bit)
                    if c.got >= mark: mark = c.got + DRIP; end.reschedule(loop.time() + SPAN['drip'])
                    if n < (HUNK if f else 512) and c.got < size: continue
                    data = b''.join(bits); bits, n = [], 0
                    if not f:
                        c.kind = movie(data, size)
                        if not c.kind: raise No(415, 'kind')
                        f = await aside(open, c.path, 'xb')
                    await aside(write, data)
                await aside(f.close)
            c.name = sha.hexdigest()[:32]
            if want and want != c.name: raise No(422, 'name')
            had = self.have.get(c.name)
            if had: had.t = time.perf_counter(); return had, False                 # somebody brought the same one already
            c.t = time.perf_counter(); self.have[c.name] = c; return c, True
        except TimeoutError: raise No(408, 'slow') from None
        except ConnectionError: raise
        except OSError: raise No(507, 'disk') from None
        finally:
            self.coming.remove(c)
            if self.have.get(c.name) is not c:
                self.old.append(c)
                with contextlib.suppress(OSError): f and f.close()                 # on a full disk even that may fail
                self.tidy()

    async def give(self, req, c):
        """A file, or the piece of it that was asked for: a movie is jumped about in, and some browsers play nothing without that."""
        a, b, tag, asked = 0, c.size, f'"{c.name}"', req.headers.getall('Range', ()); m = re.fullmatch(r'bytes=(\d{0,15})-(\d{0,15})', asked[0].strip(), re.ASCII) if len(asked) == 1 and req.headers.get('If-Range', tag) == tag else None
        more = {'Content-Type': c.kind, 'Accept-Ranges': 'bytes', 'ETag': tag, 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'none'; sandbox"}
        if m and any(m.groups()) and not (m[1] and m[2] and int(m[2]) < int(m[1])):      # several pieces at once, or nonsense: whoever asks for that gets the whole, as the rules allow
            a, b = (int(m[1]), min(int(m[2]) + 1, c.size) if m[2] else c.size) if m[1] else (max(0, c.size - int(m[2])), c.size)
            if a >= c.size: return plain(req, 416, 'Not that far.', {**more, 'Content-Type': 'text/plain; charset=utf-8', 'Content-Range': f'bytes */{c.size}'})
            more['Content-Range'] = f'bytes {a}-{b - 1}/{c.size}'
        out = web.StreamResponse(status=206 if 'Content-Range' in more else 200, headers=headers(req, more)); out.content_length = b - a
        if req.method == 'HEAD': c.t = time.perf_counter(); await out.prepare(req); return out        # whoever asks whether it is here is about to hang it
        line, f = req.transport, None
        if line is None: raise ConnectionResetError('gone')
        c.lines.add(line)
        try:
            try: f = await aside(open, c.path, 'rb')
            except FileNotFoundError: return plain(req, 404, 'Nothing here.')
            await out.prepare(req); f.seek(a)
            while a < b:
                data = await aside(f.read, min(HUNK, b - a))
                if not data or c.name not in self.have: line.abort(); break
                await out.write(data); a += len(data)
            await out.write_eof(); return out
        except OSError as e: line.abort(); raise ConnectionResetError('broke off') from e      # there is no way back to a proper answer once some of it is out
        finally:
            c.lines.discard(line)
            if f: f.close()

    async def answer(self, req, path, inside, home):
        if not inside: return plain(req, 403, 'Join first.')
        if req.method == 'POST' and path == '/clip':
            try:
                if not home: raise No(403, 'origin')
                if not self.folder: raise No(503, 'off')
                c, new = await self.take(req); status, what = 201 if new else 200, {'name': c.name, 'type': c.kind, 'size': c.size}
            except No as e: status, what = e.args[0], {'why': e.args[1]}
            out = web.Response(status=status, text=dump(what), headers=headers(req, {'Content-Type': 'application/json', **({'Retry-After': '2'} if status == 429 else {})}))
            if status > 299: out.force_close()                                     # the rest of the file is still on this line
            return out
        if req.method not in ('GET', 'HEAD') or path == '/clip': return plain(req, 405, 'Not like that.', {'Allow': 'POST' if path == '/clip' else 'GET, HEAD'})
        c = self.have.get(path[6:]); return await self.give(req, c) if c else plain(req, 404, 'Nothing here.')

# ═══════════════════════════════════════════════════════════════ 🕯️ the door ═══
class Door:
    """The join code, the cookie, and patience with wrong codes. Only the network side asks for it."""
    LIFE = 90 * 86400
    def __init__(self, secret, code): self.secret, self.code, self.tries, self.wrong, self.shut, self.rest, self.late = secret.encode(), code, {}, 0, 0, SPAN['shut'], 0
    def sign(self, head): return hmac.new(self.secret, f'sensorium {head} {self.code}'.encode(), hashlib.sha256).hexdigest()
    def cookie(self): head = f'{int(time.time())}.{secrets.token_hex(8)}'; return f'__Host-sensorium={head}.{self.sign(head)}; Path=/; Max-Age={self.LIFE}; Secure; HttpOnly; SameSite=Strict'
    def knows(self, req):
        for c in ';'.join(req.headers.getall('Cookie', ())).split(';'):
            name, _, v = c.strip().partition('=')
            if name != '__Host-sensorium' or not re.fullmatch(r'\d{1,12}\.[0-9a-f]{16}\.[0-9a-f]{64}', v, re.ASCII): continue
            head, _, sig = v.rpartition('.')
            if hmac.compare_digest(self.sign(head).encode(), sig.encode()) and -60 <= time.time() - int(head.split('.')[0]) <= self.LIFE: return True
        return False
    def ask(self, who, code):                                                      # None: come in. Else the sentence for the page
        t = time.perf_counter(); mine = self.tries.setdefault(who, [0, 0, SPAN['pause'], 0])
        if t < self.shut and (mine[3] > 2 or self.late > 300): s = int(self.shut - t) + 1; return f'Too many wrong codes. Wait {s // 60 + 1} minutes, or close the hub on the PC and start it again.', s
        if t < mine[1]: s = int(mine[1] - t) + 1; return f'Too many wrong codes. Wait {s} seconds, then try again.', s
        if hmac.compare_digest(code.encode(), self.code.encode()): del self.tries[who]; return None, 0
        mine[0] += 1; mine[3] += 1
        if t < self.shut: self.late += 1                                            # somebody guesses, and whoever has hardly tried yet may still come in
        else: self.wrong += 1; say('A wrong join code.')
        if self.wrong >= 100: self.wrong, self.shut = 0, t + self.rest; say(f'A hundred wrong join codes: somebody is guessing. For {math.ceil(self.rest / 60)} minutes only a device that has hardly tried gets in. Whoever is in stays in.'); self.rest = min(self.rest * 2, max(SPAN['shut'], 3600))
        if mine[0] < 5: return 'That was not the code. Look at the window of the hub on the PC.', 0
        s = mine[2]; mine[0], mine[1], mine[2] = 0, t + s, s * 2; return f'Too many wrong codes. Wait {int(s)} seconds, then try again.', int(s)

JOIN = """<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Join the room</title><style>
html{height:100%;background:#14031f;color:#f3d9ff;font:20px/1.5 system-ui,sans-serif}body{margin:0;min-height:100%;display:grid;place-items:center;background:radial-gradient(60em 40em at 50% 110%,#5a0a7a,#14031f 70%)}
form{width:min(20em,86vw);display:grid;gap:1em;text-align:center}h1{font-size:1.5em;margin:0;font-weight:600}p{margin:0}input,button{font:inherit;border-radius:.8em;padding:.5em;border:2px solid #b026ff;min-height:2.6em}
input{font-size:1.8em;letter-spacing:.25em;text-align:center;background:#22063a;color:#fff;width:100%;box-sizing:border-box}button{background:#d400a8;border-color:#d400a8;color:#fff;font-weight:700;font-size:1.2em;cursor:pointer}
input:focus-visible,button:focus-visible{outline:4px solid #00c8ff;outline-offset:3px}.no{color:#ff9ae6}</style></head><body><form method="post" action="@to"><h1>Join the room</h1><p><label for="code">Six digits, shown in the window of the hub on the PC</label></p>
<input id="code" name="code" inputmode="numeric" pattern="[0-9 ]*" maxlength="7" autocomplete="off" required autofocus><button>Come in</button><p class="no" role="alert">@why</p></form></body></html>"""

# ═══════════════════════════════════════════════════════════════ 📜 pages and files ═══
SAFE = re.compile(r'(?:/[A-Za-z0-9_-][A-Za-z0-9_.-]*)+/?')
def find(path, test):
    """What a path stands for: a file (absolute, relative), the place to go instead, or None. The name must be letter for letter the real name of the file, which rules out short names, other
    capitals, dots at the end and links that lead elsewhere, however Windows would read them."""
    if len(path) > 400 or not SAFE.fullmatch(path): return None
    rel = path[1:].rstrip('/'); parts = rel.split('/')
    if parts[0] == 'gooae':
        if len(parts) > 1 and parts[1].lower().startswith('_tools'): return None
    elif path != '/' + rel or not (rel == PIECE or rel in OTHERS or test and re.fullmatch(r'modules/[A-Za-z0-9_-]+\.html', rel)): return None
    at = ROOT / rel
    if at.is_dir():
        if path[-1] != '/': return f'/{rel}/'
        rel += '/index.html'; at = ROOT / rel
    elif path[-1] == '/': return None
    real = os.path.realpath(at)
    if not os.path.isfile(real) or os.path.normcase(os.path.commonpath((real, ROOT))) != os.path.normcase(ROOT) or pathlib.Path(real).relative_to(ROOT).as_posix() != rel: return None
    return real, rel

def headers(req, more=None): return {'Server': 'hub', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin', **(more or {})}
def plain(req, status, text, more=None): return web.Response(status=status, text=text + '\n', headers=headers(req, more))
def off(req, to, more=None): return web.Response(status=303, headers=headers(req, {'Location': to, **(more or {})}))
def make_side(world, hosts, scheme, door, test):
    """One side of the hub: this PC (door None) or the network. Which one it is hangs on the socket somebody came through, never on what the request says."""
    def page(req, status=200, why='', wait=0):
        return web.Response(status=status, text=JOIN.replace('@to', '/wall' if req.raw_path.partition('?')[0] == '/wall' else '/').replace('@why', html.escape(why)), content_type='text/html', headers=headers(req, {
            'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'", **({'Retry-After': str(wait)} if wait else {})}))
    async def answer(req):
        host = req.headers.getall('Host', ())
        if len(host) != 1 or host[0].lower() not in hosts: return plain(req, 421, 'Not here.')
        path, _, query = req.raw_path.partition('?'); origin = req.headers.getall('Origin', ()); own = [f'{scheme}://{host[0].lower()}']; inside = door is None or door.knows(req)
        if path == '/clip' or path.startswith('/clip/'): return await world.clips.answer(req, path, inside, list(origin) == own)
        if req.method == 'POST':
            if door is None or path not in ('/', '/wall'): return plain(req, 405, 'Only looking.', {'Allow': 'GET, HEAD'})
            if origin and origin != own: return plain(req, 403, 'Not from there.')
            body = b''
            try:
                async with asyncio.timeout(5):
                    async for bit in req.content.iter_any():
                        body += bit
                        if len(body) > 200: return page(req, 413)
            except TimeoutError: return page(req, 408)
            code = re.sub(r'\D', '', urllib.parse.parse_qs(body.decode('ascii', 'replace'), max_num_fields=4).get('code', [''])[0], flags=re.ASCII)[:12]
            if not code: return page(req, 400, 'Six digits, please.')
            why, wait = door.ask(req.remote or '', code)
            return page(req, 429 if wait else 403, why, wait) if why else off(req, '/' + PIECE + ('?view=wall' if path == '/wall' else ''), {'Set-Cookie': door.cookie()})
        if req.method not in ('GET', 'HEAD'): return plain(req, 405, 'Only looking.', {'Allow': 'GET, HEAD'})
        if path == '/world':
            if not inside: return plain(req, 403, 'Join first.')
            if list(origin) != own: return plain(req, 403, 'Not from there.')
            if req.method != 'GET' or req.headers.get('Upgrade', '').lower() != 'websocket': return plain(req, 426, 'This is for the page.', {'Upgrade': 'websocket'})
            return await talk(world, req)
        if not inside: return page(req, 200 if path in ('/', '/wall') else 403)
        if path in ('/', '/wall'):
            q = '&'.join(x for x in (['view=wall'] if path == '/wall' else []) + ([query] if re.fullmatch(r'[A-Za-z0-9_=&.,-]{1,200}', query) else [])); return off(req, '/' + PIECE + ('?' + q if q else ''))
        got = await asyncio.to_thread(find, path, test)
        if got is None: return plain(req, 404, 'Nothing here.')
        if isinstance(got, str): return off(req, got)
        real, rel = got; kind = TYPES.get(os.path.splitext(rel)[1].lower(), 'application/octet-stream')
        # the piece gets one script, and in the test bench private copies of it do too; never a page that hangs in a window, not even the piece itself: a window is nobody
        if (rel == PIECE or test and rel.startswith('modules/')) and req.headers.get('Sec-Fetch-Dest') != 'iframe':
            text = await asyncio.to_thread(pathlib.Path(real).read_bytes)
            if rel == PIECE or b'<title>Sensorium Smart Surfaces</title>' in text[:20000]: return web.Response(body=text.replace(b'<head>', b'<head>' + SCRIPT.encode(), 1), headers=headers(req, {'Content-Type': kind}))
        return web.FileResponse(real, headers=headers(req, {'Content-Type': kind}))
    async def careful(req):
        asked.setdefault(id(req.protocol), {})['loud'] = True
        try: return await answer(req)
        except (web.HTTPException, asyncio.CancelledError, ConnectionError): raise
        except Exception as e: test and traceback.print_exc(); say(f'Something broke in the hub ({type(e).__name__}). It goes on.', once=type(e).__name__); return plain(req, 500, 'That went wrong.')

    asked, side, lines = {}, web.Server(careful, access_log=None, keepalive_timeout=30), []      # lines: everybody who holds one, the oldest first; asked: by its protocol. loud: it has asked for something
    async def one_line(sock, me, ctx):
        loop = asyncio.get_running_loop()
        try:
            _, one = await loop.connect_accepted_socket(side, sock, ssl=ctx, **({'ssl_handshake_timeout': 10} if ctx else {})); me['loud'] = id(one) in asked; asked[id(one)] = me; t = time.perf_counter()
            while one.transport is not None:
                if not me['loud'] and (me['go'] or time.perf_counter() - t > SPAN['idle']): one.transport.abort()       # whoever only holds the line and says nothing
                await asyncio.sleep(.05 if time.perf_counter() - t < 2 else .5)     # a short visit must not count for longer than it lasts
            asked.pop(id(one), None)
        except (OSError, TimeoutError): sock.close()                                # no handshake came of it: a scan, or a headset that has not accepted the certificate yet
        finally: me['go'] or lines.remove(me)
    def full():                                                                     # a newcomer does not have to wait for those who only hold a line: of whoever has the most silent ones, the oldest goes
        still = [x for x in lines if not x['loud']]
        if not still: return True
        many = max({x['who'] for x in still}, key=lambda w: sum(x['who'] == w for x in still)); x = next(x for x in still if x['who'] == many); x['go'] = True; lines.remove(x)
        with contextlib.suppress(OSError): x['sock'].shutdown(socket.SHUT_RDWR)      # the loop notices, and the rest follows
        return False
    async def listener(s, ctx):                                                    # its own, because a limit has to hold before the handshake: more than about 500 lines at once would end the loop
        while True:
            try: sock, who = await asyncio.get_running_loop().sock_accept(s)
            except OSError: await asyncio.sleep(.05); continue
            if door and sum(x['who'] == who[0] for x in lines) >= 40 or len(lines) >= 120 and full(): sock.close(); continue
            me = {'who': who[0], 'sock': sock, 'loud': False, 'go': False}; lines.append(me); keep(one_line(sock, me, ctx))
    return side, listener

# ═══════════════════════════════════════════════════════════════ 🔥 this PC ═══
def lan():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try: s.connect(('192.0.2.1', 9)); return s.getsockname()[0]                    # sends nothing: only asks which address would be used
    except OSError: return None
    finally: s.close()
def at_home(ip):
    try: a = ipaddress.IPv4Address(ip)
    except ValueError: return False
    return any(a in ipaddress.ip_network(n) for n in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16', '127.0.0.0/8'))

def write(path, data):
    new = path.with_suffix('.new'); fd = os.open(new, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | getattr(os, 'O_BINARY', 0), 0o600)
    with os.fdopen(fd, 'wb') as f: f.write(data)
    os.replace(new, path)
def state_folder(path):
    path = pathlib.Path(path).expanduser(); real = pathlib.Path(os.path.realpath(path))
    if real == ROOT or ROOT in real.parents: leave('--state must not lie inside the website: the secret would end up on the internet.')
    if not path.exists():
        path.mkdir(parents=True, mode=0o700)
        if os.name == 'nt' and os.environ.get('USERNAME'):                         # nobody but this user and Windows itself
            me = '\\'.join(x for x in (os.environ.get('USERDOMAIN'), os.environ['USERNAME']) if x)
            try: subprocess.run(['icacls', str(path), '/inheritance:r', '/grant:r', f'{me}:(OI)(CI)F', '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F'], capture_output=True, timeout=10, check=False)
            except (OSError, subprocess.SubprocessError): pass
    return path
def remembered(folder, new):
    f = folder / 'hub.json'
    if not new:
        try:
            d = json.loads(f.read_text('utf-8'))
            if re.fullmatch(r'[0-9a-f]{64}', d['secret']) and re.fullmatch(r'[0-9]{6}', d['code']): return d
        except (OSError, ValueError, KeyError, TypeError): pass
    d = {'secret': secrets.token_hex(32), 'code': f'{secrets.randbelow(10 ** 6):06d}'}; write(f, json.dumps(d).encode()); return d
def certificate(folder, ip):
    """Home-made, for this address, kept so that the headset has to accept it only once."""
    try:
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec
    except ImportError: leave('This needs cryptography for the headset. Type:  python -m pip install aiohttp cryptography      (or start it with --no-lan)')
    f = folder / 'cert.pem'; now = datetime.datetime.now(datetime.timezone.utc); day = datetime.timedelta(days=1); address = ipaddress.ip_address(ip)
    def until(c): return getattr(c, 'not_valid_after_utc', None) or c.not_valid_after.replace(tzinfo=datetime.timezone.utc)
    def load(): c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.minimum_version = ssl.TLSVersion.TLSv1_2; c.load_cert_chain(f); return c
    try:
        c = x509.load_pem_x509_certificate(f.read_bytes())
        if address in c.extensions.get_extension_for_class(x509.SubjectAlternativeName).value.get_values_for_type(x509.IPAddress) and until(c) - 7 * day > now: return load()
    except (OSError, ValueError, x509.ExtensionNotFound): pass
    key = ec.generate_private_key(ec.SECP256R1()); name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, 'sensorium at home')])
    c = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now - day).not_valid_after(now + 390 * day)
         .add_extension(x509.SubjectAlternativeName([x509.IPAddress(address), x509.DNSName('localhost')]), False).add_extension(x509.BasicConstraints(ca=False, path_length=None), True)
         .add_extension(x509.ExtendedKeyUsage([x509.ExtendedKeyUsageOID.SERVER_AUTH]), False).sign(key, hashes.SHA256()))
    write(f, key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()) + c.public_bytes(serialization.Encoding.PEM)); return load()

def listen(ip, port, option, else_none=False):
    s = socket.socket(socket.AF_INET6 if ':' in ip else socket.AF_INET)
    try:
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'): s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)        # else another program could sit down on the same port
        s.bind((ip, port)); s.setblocking(False); return s
    except OSError as e:
        s.close()
        if ip == '::1': return None                                                 # localhost has two addresses; the other one is enough
        if e.errno in (98, 48, 10048, 10013, 13) and else_none: return None
        if e.errno in (98, 48, 10048, 10013, 13): leave(f'Port {port} is taken: another program uses it, perhaps this hub in another window. Close that one, or start with {option} {port + 1}')
        leave(f'This PC has no address {ip} (any more). Is it in the network?')

async def run(o):
    world, shut = World(), []; asyncio.get_running_loop().set_exception_handler(lambda l, c: None)
    async def open_side(socks, hosts, scheme, door, ctx=None):
        side, listener = make_side(world, {h if port == {'http': 80, 'https': 443}[scheme] else f'{h}:{port}' for h, port in hosts}, scheme, door, o.test)
        for s in socks: s.listen(64); shut.append((s, asyncio.create_task(listener(s, ctx)), side))
    here = [s for s in (listen('127.0.0.1', o.http_port, '--http-port'), listen('::1', o.http_port, '--http-port')) if s]
    ip = None if o.no_lan or o.test and not o.lan_ip else o.lan_ip or lan(); why = ''
    if ip and not at_home(ip): why, ip = f'The address of this PC in the network ({ip}) is not one of a home network, so nothing is shown there.', None
    elif not ip and not o.no_lan: why = 'This PC is in no network right now, so only this PC can come in. Connect it and start the hub again for the headset.'
    if ip:
        folder = state_folder(o.state); known = remembered(folder, o.new_code); net = None
        for n in range(8443, 8449) if not o.https_port else ():                      # nobody asked for a port: the first free one will do
            if net := listen(ip, n, '--https-port', True): o.https_port = n; break
        net = [net or listen(ip, o.https_port or 8449, '--https-port')]; o.https_port = o.https_port or 8449
        await open_side(net, [(h, o.https_port) for h in ('localhost', '127.0.0.1', ip)], 'https', Door(known['secret'], known['code']), certificate(folder, ip))
    elif o.new_code: remembered(state_folder(o.state), True)
    home = ip if ip and ip != '127.0.0.1' else lan(); world.lan = home if home and at_home(home) and not home.startswith('127.') else None
    try: world.clips.open()
    except OSError: world.clips.close(); world.clips.folder = None; say('There is no place for movies among the temporary files, so nobody can share one.')
    await open_side(here, [(h, o.http_port) for h in ('localhost', '127.0.0.1')], 'http', None)
    if not quiet:
        print(f'\n  The room is open.\n\n  On this PC:           http://localhost:{o.http_port}/\n  As a projected wall:  http://localhost:{o.http_port}/wall')
        if ip: print(f'  On the headset,\n  another PC or phone:  https://{ip}:{o.https_port}/\n  Join code:            {known["code"][:3]} {known["code"][3:]}\n\n  It warns about the certificate: Advanced, then Proceed. They must be in the same Wi-Fi. Up to twelve at once.\n  If nothing loads there: let Python through when the Windows firewall asks.')
        elif why: print('\n  ' + why)
        print('  Ctrl+C ends it.\n', flush=True)
    try:
        while True: await asyncio.sleep(min(.5, SPAN['hold'] / 8, SPAN['seat'] / 8)); world.tick()
    finally:
        for _, t, _ in shut: t.cancel()
        await asyncio.gather(*(x[1] for x in shut), return_exceptions=True)
        for s, _, _ in shut: s.close()
        await asyncio.gather(*(asyncio.wait_for(p.line.ws.close(code=WSCloseCode.GOING_AWAY, message=b'closed'), 2) for p in list(world.people.values())), return_exceptions=True)
        for side in {x[2] for x in shut}: await side.shutdown(1)
        world.clips.close()

def main():
    global quiet
    a = argparse.ArgumentParser(description='One playspace for several devices: shows Sensorium Smart Surfaces on this PC and in the home network.')
    def port(s): return int(s) if 0 < int(s) < 65536 else never(s)
    a.add_argument('--http-port', type=port, default=8480); a.add_argument('--https-port', type=port, default=0); a.add_argument('--no-lan', action='store_true'); a.add_argument('--lan-ip', default='')
    a.add_argument('--state', default='~/.sensorium-hub'); a.add_argument('--new-code', action='store_true'); a.add_argument('--test', action='store_true'); o = a.parse_args(); quiet = o.test
    if o.test:                                                                     # only here: shorter times, and the network side on this PC itself
        if o.lan_ip not in ('', '127.0.0.1'): leave('With --test nothing goes into the network.')
        try: SPAN.update({k: float(v) for k, v in json.loads(os.environ.get('SENSORIUM_HUB_TEST') or '{}').items() if k in SPAN})
        except (ValueError, TypeError, AttributeError): leave('SENSORIUM_HUB_TEST is not a list of times.')
    if not (ROOT / PIECE).is_file(): leave(f'The page is not where it should be: {PIECE}. Start the hub from inside the repository.')
    for n in ('aiohttp', 'asyncio'): logging.getLogger(n).setLevel(logging.CRITICAL + 1)
    try: sys.stdout.reconfigure(errors='replace')
    except (AttributeError, OSError): pass
    # on Windows the other loop stops listening for good when somebody hangs up in the wrong moment
    try:
        with asyncio.Runner(loop_factory=asyncio.SelectorEventLoop) as r: r.run(run(o))
    except KeyboardInterrupt: print('' if quiet else '\n  The room is closed.', flush=True)

if __name__ == '__main__': main()
