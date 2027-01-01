"""Plays Lotusweft's little cues with a recorded band and writes them to app/src/sounds.

The music here is our own: slices of one quick groove in E, played dry and close and put on mono tape,
the way television music was around 1970. No chimes. Every note rings out as it was recorded, neighbouring notes use
different takes, and nobody plays exactly on the grid. The players are public-domain (CC0) recordings:
VSCO 2 Community Edition and VCSL by Versilian Studios, Virtuosity Drums by Versilian and Karoryfer, and the
FreePats electric bass. The organ is played live on setBfree by organist.py.

    python3 sounds/score.py FOLDER_WITH_ALL_FOUR_LIBRARIES [folder for one long listening file]
"""
import glob, os, re, subprocess, sys, zlib
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import organist

LIB, SR = sys.argv[1], 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../app/src/sounds')
G = 0.108  # one sixteenth of the groove
V, C = LIB + '/VSCO-2-CE/', LIB + '/VCSL/'
PLAYERS = {
    'violins': (V + 'Strings/Violin Section/susVib', 0.32), 'violas': (V + 'Strings/Viola Section/susvib', 0.15),
    'cellos': (V + 'Strings/Cello Section/susvib', -0.3), 'pluck': (V + 'Strings/Violin Section/Pizz', 0.3),
    'lowpluck': (V + 'Strings/Cello Section/pizzT', -0.25), 'harp': (V + 'Strings/Harp', -0.4),
    'flute': (V + 'Woodwinds/Flute/expvib', -0.15), 'flick': (V + 'Woodwinds/Flute/stac', -0.15),
    'trumpet': (V + 'Brass/Trumpet/stac', 0.2), 'trumpets': (V + 'Brass/Trumpet/sus', 0.2),
    'trombone': (V + 'Brass/Tenor Trombone/stac', 0.35), 'trombones': (V + 'Brass/Tenor Trombone/sus', 0.35),
    'horn': (V + 'Brass/F Horn/stac', -0.35), 'horns': (V + 'Brass/F Horn/sus', -0.35),
    'fall': (V + 'Brass/OldTrombone/Fall', 0), 'muted': (V + 'Brass/Trumpet/harmonM-sus', 0),
    'vibes': (C + 'Idiophones/Struck Idiophones/Vibraphone/Soft Mallets', -0.1),
}
NAMES = {n: k for k, n in enumerate('C C# D D# E F F# G G# A A# B'.split())}
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
kept = {}
rng = np.random.default_rng(1970)


def load(path):
    if path not in kept:
        raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).astype(float)
        level = np.abs(x)
        first = np.argmax(level > level.max() * 0.03)
        kept[path] = x[max(0, first - 200):] / level.max()
    return kept[path]


def tuned(x, guess):
    """How far a recording really is from the note its name claims, in semitones (the octave comes from here too)."""
    a = int(0.12 * SR)
    w = x[a:a + 16384] if len(x) > a + 16384 else x[:16384]
    f = np.abs(np.fft.rfft(w * np.hanning(len(w)), 1 << 17))
    at = lambda q: f[max(1, int(q * 0.985 * (1 << 17) / SR)):int(q * 1.015 * (1 << 17) / SR) + 2].max(initial=0)
    best = max((guess - 12, guess, guess + 12, guess + 24), key=lambda n: sum(at(hz(n) * k) / k ** 0.3 for k in (1, 2, 3)) - 0.9 * sum(at(hz(n) * k) for k in (0.5, 1.5)))
    fine = np.linspace(-0.6, 0.6, 121)
    return best + fine[int(np.argmax([sum(f[min(len(f) - 1, int(round(hz(best + d) * k * (1 << 17) / SR)))] for k in (1, 2, 3)) for d in fine]))]


notes, take = {}, {}
def find(player, n, hard):
    if player not in notes:
        got = {}
        for p in glob.glob(glob.escape(PLAYERS[player][0]) + '/**/*.wav', recursive=True):
            m = re.search(r'_([A-G]#?)(-?\d)(?:_|\.)', os.path.basename(p))
            layer = re.search(r'_v(\d)', p)
            if m: got.setdefault(NAMES[m[1]] + 12 * int(m[2]) + 12, {}).setdefault(int(layer[1]) if layer else 1, []).append(p)
        # Every library counts octaves its own way, so the recordings themselves decide, all together.
        real = {k: tuned(load(next(iter(v.values()))[0]), k) for k, v in got.items()}
        shift = 12 * round(float(np.median([(r - k) / 12 for k, r in real.items()])))
        if player == 'fall': shift = 12  # a note that slides away cannot be measured; its sister recordings can
        notes[player] = {k + shift: v for k, v in got.items()}
        print(f'{player}: {min(notes[player])} to {max(notes[player])}, octave shift {shift // 12}')
    near = min(notes[player], key=lambda k: abs(k - n))
    layers = notes[player][near]
    some = sorted(layers[sorted(layers)[round(hard * (len(layers) - 1))]])
    path = some[take.setdefault(player, 0) % len(some)]; take[player] += 1
    x = load(path)
    r = tuned(x, near)
    if player == 'fall' or abs(r - near) > 1: r = near
    return x, 2 ** ((n - r) / 12)


class Tape:
    def __init__(self, seconds):
        self.dry = np.zeros((int(seconds * SR), 2)); self.wet = np.zeros_like(self.dry)

    def put(self, x, t, v, pan=0.0, room=0.25):
        i = int(t * SR); x = x[:len(self.dry) - i]
        both = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * v
        self.dry[i:i + len(x)] += both; self.wet[i:i + len(x)] += both * room

    def play(self, player, ns, t, long=None, v=0.3, hard=0.5, rise=0.0, fall=0.16, room=0.25, start=0.0, seats=1):
        """Without a length the note simply ends when the player ended it. seats is how many people share the part."""
        for n in np.atleast_1d(ns):
            for seat in range(seats):
                x, rate = find(player, n, float(np.clip(hard + rng.normal(0, 0.06), 0, 1)))
                rate *= 2 ** (rng.normal(0, 4) / 1200)
                x = x[int(start * SR):]
                y = np.interp(np.arange(int(len(x) / rate)) * rate, np.arange(len(x)), x)
                if long is not None:
                    y = y[:int((long + fall) * SR)].copy(); k = min(len(y), int(fall * SR))
                    y[-k:] *= np.exp(-np.linspace(0, 5, k)) * np.linspace(1, 0.9, k)  # lips and bows let go quickly, rooms slowly
                if start or rise: k = int(max(rise, 0.012) * SR); y[:k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 2
                self.put(y, max(0, t + abs(rng.normal(0, 0.006)) + seat * 0.007), v * rng.uniform(0.88, 1.08) / seats ** 0.6, 0, room)

    def bongo(self, which, t, v=0.3, hard=3, muted=False):
        side = {'high': 'H', 'low': 'L'}[which]
        x = load(f"{C}Membranophones/Struck Membranophones/Bongos/Bongo{side}_Hit{'Muted' + ('1' if side == 'H' else '2') if muted else '1'}_v{hard}_rr{1 + int(t * 97) % 2}_Mid.wav")
        x = x[:int(0.35 * SR)]
        self.put(x * np.exp(-np.arange(len(x)) / SR / 0.09), t, v, 0, 0.1)

    def kit(self, what, t, v=0.4, hard=0.7, long=None):
        """what is drum_way, such as snare_center: the same hit through the overheads, a close microphone and the room."""
        drum = what.split('_')[0]
        folder = lambda mic: f'{LIB}/virtuosity_drums/Samples/{mic}/{drum}/{mic}_'
        every = sorted((os.path.basename(p)[3:] for p in glob.glob(f"{folder('oh')}{what}_*.flac")), key=lambda p: [int(n) for n in re.findall(r'\d+', p)])
        self.hits = getattr(self, 'hits', 0) + 1
        one = every[int(np.clip(round(hard * (len(every) - 1)) + (self.hits % 3) - 1, 0, len(every) - 1))]
        mix = 0
        for mic, level in (('oh', 1.0), ('room', 0.45), ('kickmic', 0.9), ('snaremic', 0.5)):
            if os.path.exists(folder(mic) + one):
                y = raw(folder(mic) + one) * level; n = min(len(y), int(2.5 * SR)); z = np.zeros(int(2.5 * SR)); z[:n] = y[:n]; mix = mix + z
        level = np.abs(mix); x = mix[max(0, int(np.argmax(level > level.max() * 0.05)) - 100):] / level.max()
        if long: k = int(long * SR); x = x[:k] * np.minimum(1, np.linspace(3, 0, k))
        self.put(x, max(0, t + rng.normal(0, 0.003)), v * rng.uniform(0.9, 1.08), 0, 0.05)

    def bass(self, n, t, long, v=0.5):
        name = 'E2' if n >= 40 else 'E F F# G G# A A# B C C# D D#'.split()[n - 28]
        x = load(f'{LIB}/electric-bass-YR/samples/pick/{name}.flac')
        rate = 2 ** ((n - (40 if n >= 40 else n)) / 12)
        m = int((long + 0.07) * SR)
        y = np.interp(np.arange(m) * rate, np.arange(len(x)), x, right=0)
        k = int(0.07 * SR); y[-k:] *= np.exp(-np.linspace(0, 5, k))
        self.put(np.tanh(y * 1.1), max(0, t + rng.normal(0, 0.003)), v * 1.1, 0, 0.05)

    def organ(self, ns, t, long, v=0.2, fall=0, smear=None):
        want = (tuple(int(n) for n in ns), round(long, 3), smear)
        if want in recorded: self.put(recorded[want], t, v * 2.2, 0, 0.12)
        else: wanted.append(want)

    def stab(self, t, up=0, long=None, v=0.34, hard=0.85):
        """The whole brass section, two to a part."""
        for who, ns, level in (('trumpet', (71, 74, 79), 1), ('trombone', (50, 56, 62), 1.15), ('horn', (64, 68), 0.7)):
            self.play(who if long is None else who + 's', [n + up for n in ns], t, long, v * level, hard, room=0.25, seats=2, start=0 if long is None else 0.02)


def raw(path):
    if path not in kept: kept[path] = np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
    return kept[path]
wanted, recorded = [], {}


def room():
    """A small wooden studio with the microphones close."""
    rng, n = np.random.default_rng(7), int(0.35 * SR); s = np.arange(n) / SR
    y = np.stack([rng.normal(size=n)] * 2, 1) * (np.exp(-s / 0.09) * np.minimum(1, s / 0.015))[:, None]
    return y / np.sqrt((y ** 2).sum(0))


PLATE = room()
def finish(tape, peak):
    n = len(tape.dry) + len(PLATE); size = 1 << int(np.ceil(np.log2(n)))
    x = np.fft.irfft(np.fft.rfft(tape.wet, size, 0) * np.fft.rfft(PLATE, size, 0), size, 0)[:n]
    x[:len(tape.dry)] += tape.dry
    x = x.mean(1) * 2
    # A television of 1970: one speaker, all middle, hardly anything above 6 kHz; and the tape is driven hard.
    q = np.fft.rfftfreq(size, 1 / SR)
    tone = lambda y, gain: np.fft.irfft(np.fft.rfft(y, size) * gain, size)[:n]
    x = tone(x, (q / 75) ** 2 / (1 + (q / 75) ** 2) * (1 + 0.35 * np.exp(-(np.log2(np.maximum(q, 1) / 1600) / 0.8) ** 2)))
    x = np.tanh(x / np.abs(x).max() * 1.15 + 0.04) - np.tanh(0.04)
    x = tone(x, 1 / np.sqrt(1 + (q / 6800) ** 4))
    x = x / np.abs(x).max() * peak
    loud = np.nonzero(np.abs(x) > peak * 0.02)[0]
    x = x[:loud[-1] + 1]; k = min(len(x), int(0.03 * SR)); x[-k:] *= np.linspace(1, 0, k)
    return np.stack([x, x], 1)


cues = {}
def cue(name, seconds, peak):
    def keep(f): cues[name] = (f, seconds, peak); return f
    return keep


CHOP = [68, 74, 79]  # the sharp, bluesy top of an E chord
def groove(t, at, steps, low=True):
    """The rhythm section: as many sixteenths as asked for."""
    for k in range(steps):
        w = at + G * k
        if k % 2 == 0: t.kit('hh_closed', w, 0.2 if k % 4 else 0.28, 0.7, 0.12)
        if k % 16 in (0, 3, 10): t.kit('kick_snon', w, 0.6, 0.8)
        if k % 8 == 4: t.kit('snare_center', w, 0.5, 0.75)
        if k % 16 in (7, 9, 15): t.kit('snare_offcenter', w, 0.14, 0.15)
        if k % 16 in (2, 5, 6, 11, 13, 14): t.bongo('high' if k % 3 else 'low', w, 0.16)
        n = {0: 28, 3: 28, 4: 31, 6: 33, 7: 34, 8: 35, 11: 33, 12: 31, 14: 26 + 12}.get(k % 16)
        if low and n: t.bass(n, w, G * 1.3, 0.55)

# ---- touches: one hit from somebody in the band ----
@cue('tap1', 0.2, 0.15)
def _(t): t.kit('hh_closed', 0, 1, 0.6, 0.09)
@cue('tap2', 0.25, 0.15)
def _(t): t.kit('snare_crossstick', 0, 1, 0.5, 0.12)
@cue('tap3', 0.25, 0.14)
def _(t): t.bongo('high', 0, 1, 2, True)
for k, (a, b) in enumerate(((28, 31), (33, 34), (38, 40)), 1):
    @cue(f'tab{k}', 0.4, 0.2)
    def _(t, a=a, b=b): t.bass(a, 0, G * 0.8); t.kit('hh_closed', 0, 0.3, 0.6); t.bass(b, G, G * 1.5); t.kit('snare_crossstick', G, 0.3, 0.5)
@cue('on1', 0.3, 0.16)
def _(t): t.organ([n - 1 for n in CHOP], 0, 0.03); t.organ(CHOP, G * 0.7, 0.07); t.kit('hh_closed', G * 0.7, 0.25, 0.6)
@cue('off1', 0.3, 0.15)
def _(t): t.organ(CHOP, 0, 0.03); t.organ([n - 2 for n in CHOP], G * 0.7, 0.07); t.kit('hh_pedal', G * 0.7, 0.3, 0.6)
for k, n in enumerate((83, 79, 86), 1):
    @cue(f'pick{k}', 0.3, 0.13)
    def _(t, n=n): t.play('flick', n - 1, 0, None, 0.3, 0.7, room=0.2); t.play('flick', n, 0.045, None, 0.5, 0.8, room=0.2)
for k, n in enumerate((28, 33, 31), 1):
    @cue(f'drop{k}', 0.4, 0.24)
    def _(t, n=n): t.kit('kick_snon', 0, 0.7, 0.8); t.bass(n, 0, G * 1.4, 0.5)
# ---- answers: the sections take turns ----
@cue('add1', 0.6, 0.25)
def _(t): t.stab(0.06); t.kit('snare_center', 0.06, 0.4, 0.8); t.bass(28, 0.06, G * 1.5); t.bongo('high', 0.06 + G, 0.25)
@cue('add2', 0.7, 0.22)
def _(t):
    for k, n in enumerate((76, 79, 81)): t.play('flick', n, G * k * 0.8, None, 0.4, 0.9, room=0.2)
    t.play('flute', 83, G * 2.4, 0.13, 0.5, 0.9, fall=0.06, room=0.15, start=0.05)
    t.kit('hh_closed', 0, 0.2, 0.6); t.bass(28, 0, G); t.kit('snare_crossstick', G * 2.4, 0.3, 0.6); t.bass(31, G * 2.4, G * 1.3)
@cue('add3', 0.6, 0.24)
def _(t): t.organ(CHOP, 0, 0.04, 0.22); t.organ([n + 3 for n in CHOP], G * 1.5, 0.11, 0.26); t.kit('kick_snon', 0, 0.5, 0.7); t.kit('snare_center', G * 1.5, 0.4, 0.7); t.bass(28, 0, G); t.bass(31, G * 1.5, G * 1.3)
@cue('cut1', 0.8, 0.22)
def _(t): t.play('fall', [50, 57], 0, 0.42, 0.45, 0.9, fall=0.12, room=0.15); t.kit('kick_snon', 0, 0.5, 0.7); t.bass(28, 0, G * 1.2)
@cue('cut2', 0.6, 0.2)
def _(t): t.play('muted', 75, 0, 0.06, 0.4, 1, fall=0.03, start=0.05); t.play('muted', 70, G, 0.14, 0.45, 1, fall=0.08, start=0.05); t.kit('snare_halfopen', G, 0.3, 0.6); t.bass(34, 0, G * 0.9); t.bass(28, G, G * 1.4)
@cue('open1', 0.7, 0.19)
def _(t): t.organ(CHOP, 0, 0.13, 0.22, smear=(52, 0.13)); t.kit('hh_half', 0.13, 0.25, 0.5); t.bass(28, 0.13, G * 1.4, 0.4)
@cue('close1', 0.5, 0.17)
def _(t): t.organ([56, 62], 0, 0.05, 0.2, smear=(82, 0.13)); t.kit('kick_snon', 0.13, 0.5, 0.6)
@cue('oops1', 0.9, 0.2)
def _(t): t.play('muted', [64, 65], 0, 0.12, 0.35, 1, fall=0.04, start=0.05); t.play('muted', [63, 64], G * 2, 0.3, 0.4, 1, fall=0.15, start=0.05); t.kit('ltom_center', 0, 0.4, 0.6); t.kit('ltom_center', G * 2, 0.5, 0.8); t.bass(29, G * 2, 0.3)
# ---- moments: everybody ----
@cue('ready1', 2.2, 0.26)
def _(t):
    groove(t, 0, 9)
    for a in (2, 5): t.organ(CHOP, G * a, 0.05, 0.17)
    for a, n in ((4, 76), (5, 79), (6, 78), (7, 76)): t.play('flick', n, G * a, None, 0.34, 0.8, room=0.2)
    t.stab(G * 8); t.kit('snare_center', G * 8, 0.4, 0.8); t.organ(CHOP, G * 8, 0.16, 0.16)
@cue('combo1', 2.6, 0.36)
def _(t):
    for k, d in enumerate(('snare_center', 'snare_center', 'htom_center', 'ltom_center')): t.kit(d, G * k * 0.75, 0.5, 0.6 + k * 0.1)
    at = G * 3
    t.stab(at); t.kit('crash_crash', at, 0.28, 0.7, 1.0); t.stab(at + G * 3, 3); t.stab(at + G * 5, 5); t.stab(at + G * 8, 7, 0.3, 0.36)
    groove(t, at, 9)
    t.organ([75, 81, 86], at + G * 8, 0.42, 0.2, smear=(60, 0.01)); t.kit('crash_crash', at + G * 8, 0.35, 0.9, 1.0); t.play('fall', [52, 59], at + G * 9.5, 0.4, 0.4, 1, fall=0.15)
    for a, n in ((1, 79), (2, 81), (4, 83), (6, 86), (7, 88)): t.play('flick', n, at + G * a, None, 0.34, 0.9, room=0.2)
@cue('start1', 6, 0.44)
def _(t):
    # The drums kick the door in, bass and bongos run, flute and organ talk, and the brass has the last word.
    for k, d in enumerate(('snare_flam', 'htom_center', 'htom_center', 'ltom_center')): t.kit(d, G * k, 0.5, 0.75)
    at = G * 4
    groove(t, at, 32); t.kit('crash_crash', at, 0.35, 0.8, 1.2); t.stab(at); t.stab(at + G * 3, -2)
    for bar in (0, 16):
        for a in (6, 9, 13): t.organ(CHOP, at + G * (bar + a), 0.05, 0.18)
    for a, n in ((8, 76), (10, 79), (11, 81), (12, 82), (13, 81), (14, 79)): t.play('flick', n, at + G * a, None, 0.42, 0.9, room=0.2)
    t.play('flute', 83, at + G * 16, G * 3, 0.45, 0.9, fall=0.08, room=0.15, start=0.05)
    t.play('violins', [71, 74, 79], at + G * 16, G * 7.5, 0.16, 0.9, rise=0.25, fall=0.06, room=0.15)
    for a, up in ((20, 0), (22, 2), (23, 3), (26, 5), (28, 3)): t.stab(at + G * a, up)
    for k, d in enumerate(('snare_center', 'snare_center', 'htom_center', 'ltom_center')): t.kit(d, at + G * (28 + k), 0.5, 0.8)
    last = at + G * 32
    t.stab(last, 9, 0.5, 0.4); t.kit('crash_crash', last, 0.5, 1, 1.6); t.kit('kick_snon', last, 0.7, 1); t.bass(28, last, 0.9, 0.6)
    t.organ([68, 74, 79, 83], last, 0.85, 0.24, smear=(50, 0.02)); t.play('fall', [52, 59, 62], last + 0.55, 0.5, 0.42, 1, fall=0.2)


os.makedirs(OUT, exist_ok=True)
for f in glob.glob(OUT + '/*.mp3'): os.remove(f)
reel = []
# First a run-through, to learn what the organist has to play; then the organist; then everybody.
for f, seconds, _ in cues.values(): f(Tape(seconds + 1))
wanted = list(dict.fromkeys(wanted))
recorded.update(zip(wanted, organist.record(wanted, SR)))
for name, (f, seconds, peak) in cues.items():
    take.clear(); rng = np.random.default_rng(len(name) * 7 + ord(name[-1])); tape = Tape(seconds + 1); f(tape); x = finish(tape, peak)
    long = len(x) / SR
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ac', '2' if long > 1 else '1', '-b:a', '112k' if long > 1 else '72k', f'{OUT}/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
    print(f'{name:8}{long:5.2f} s  first sound at {1000 * np.argmax(np.abs(x).max(1) > peak * 0.1) / SR:4.0f} ms')
    reel.append((long, np.concatenate([x * 2, np.zeros((int(0.45 * SR), 2))])))
if len(sys.argv) > 2:
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '192k', sys.argv[2] + '/lotusweft-sounds.mp3'], input=np.concatenate([x for _, x in sorted(reel, key=lambda r: -r[0])]).astype(np.float32).tobytes(), check=True)
