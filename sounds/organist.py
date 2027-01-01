"""Plays chords on setBfree, a free recreation of a Hammond B-3 with its amplifier and turning speaker, and records them.

It is played live, key by key, the way an organist would: fingers land a few thousandths apart and a smear is a palm
dragged over the keys. Needs setBfree, jackd and the JACK-Client Python package. Used by score.py.
"""
import os, queue, random, subprocess, tempfile, time
import numpy as np

CONFIG = '''midi.controller.upper.20=percussion.enable
midi.controller.upper.21=percussion.decay
midi.controller.upper.22=percussion.harmonic
midi.controller.upper.23=overdrive.enable
midi.controller.upper.24=rotary.speed-preset
midi.controller.upper.25=swellpedal1
overdrive.inputgain=0.3
reverb.mix=0
'''

def record(takes, rate):
    """takes: (notes, seconds, smear or None). Gives back one mono recording for each."""
    import jack
    rng = random.Random(60)
    cfg = tempfile.NamedTemporaryFile('w', suffix='.cfg', delete=False); cfg.write(CONFIG); cfg.close()
    quiet = dict(stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    desk = subprocess.Popen(['jackd', '-r', '-d', 'dummy', '-r', str(rate), '-p', '256', '-C', '0', '-P', '2'], **quiet)
    time.sleep(1.5)
    organ = subprocess.Popen(['setBfree', '-c', cfg.name, '-U', '888600004'], **quiet)
    time.sleep(2.5)
    try:
        me = jack.Client('recorder', no_start_server=True)
        ears = [me.inports.register('l'), me.inports.register('r')]; hands = me.midi_outports.register('keys')
        events, starts, t = [], [], 1.0
        for cc, v in ((20, 127), (21, 127), (22, 127), (23, 127), (24, 2), (25, 110)): events.append((0.3, bytes((0xB0, cc, v))))
        for notes, seconds, smear in takes:
            starts.append(t); at = t
            if smear:
                start, took = smear
                keys = [int(round(k)) for k in np.linspace(start, np.mean(notes), 14)]
                for k, n in enumerate(keys):
                    w = at + took * k / 14
                    events += [(w, bytes((0x90, n, 100))), (w + took / 5, bytes((0x80, n, 0)))]
                at += took
            for n in notes:
                w = at + rng.uniform(0, 0.007)
                events += [(w, bytes((0x90, int(n), 100))), (w + seconds + rng.uniform(-0.004, 0.006), bytes((0x80, int(n), 0)))]
            t = at + seconds + 0.9
        events.sort(key=lambda e: e[0])
        heard, clock, todo = queue.Queue(), [0], list(events)
        @me.set_process_callback
        def _(frames):
            heard.put(sum(p.get_array().copy() for p in ears)); hands.clear_buffer()
            while todo and todo[0][0] * rate < clock[0] + frames:
                hands.write_midi_event(max(0, int(todo[0][0] * rate) - clock[0]), todo[0][1]); todo.pop(0)
            clock[0] += frames
        with me:
            outs = [p for p in me.get_ports(is_output=True, is_audio=True) if 'recorder' not in p.name]
            for a, b in zip(outs, ears): me.connect(a, b)
            keys = [p for p in me.get_ports(is_input=True, is_midi=True) if 'recorder' not in p.name]
            for k in keys: me.connect(hands, k)
            time.sleep(t + 0.3)
        x = np.concatenate([heard.get() for _ in range(heard.qsize())]).astype(float)
        out = []
        for a, b in zip(starts, starts[1:] + [t]): out.append(x[int((a - 0.002) * rate) + 256:int((b - 0.05) * rate)])
        top = max(np.abs(y).max() for y in out)
        assert top > 0.001, 'the organ was silent'
        return [y / top for y in out]
    finally:
        organ.terminate(); desk.terminate(); os.unlink(cfg.name)
