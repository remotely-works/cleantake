import numpy as np

from listen import RATE, write


def track(seconds):
    return np.zeros((round(RATE * seconds), 2))


def clock(seconds):
    return np.arange(round(RATE * seconds)) / RATE


def place(stem, at, sound, gain=1, pan=0):
    """Mix mono sound into a stereo stem in place. Times are seconds, pan is −1 to 1."""
    start = round(RATE * at)
    if not -1 <= pan <= 1 or at < 0 or start + len(sound) > len(stem):
        raise ValueError('Check pan or extend the track to include the full cue and tail.')
    stem[start:start+len(sound)] += sound[:, None] * gain * np.sqrt([1 - pan, 1 + pan])


def phase(hz):
    """Integrate a per-sample frequency curve in Hz so pitch bends keep a continuous phase."""
    return np.cumsum(hz) * (2 * np.pi / RATE)


def envelope(t, attack, release):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / release)


def noise(t, low, high, rng):
    """Return unit-RMS noise between two frequencies in Hz, with soft edges."""
    if not 0 <= low < high <= RATE / 2:
        raise ValueError('Choose a band between 0 and 24 kHz.')
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    edge = (high - low) * .15
    mask = np.clip(np.minimum(f - low, high - f) / edge, 0, 1)
    y = np.fft.irfft(np.fft.rfft(rng.normal(size=len(t))) * mask, n=len(t))
    if not np.any(y):
        raise ValueError('Lengthen the cue or widen its noise band.')
    return y / np.sqrt(np.mean(y**2))


def pluck(hz, seconds, bend=.035, pick=.23, decay=4):
    """Plucked string with a fractional pitch bend and a pick position along the string."""
    t = clock(seconds)
    angle = phase(hz * (1 + bend * np.exp(-42*t) + .002 * np.sin(33*t)))
    sound = np.zeros_like(t)
    for h in range(1, 21):
        if h * hz * (1.01 + abs(bend)) >= RATE / 2:
            break
        ring = np.sin(angle * h * (1 + h*h*.000013))
        sound += np.sin(np.pi * pick * h) * ring * np.exp(-t * (decay + .85*h)) / h
    return sound * envelope(t, .0015, .035)


def whistle(notes, rng, vibrato=.009):
    """Interpolate (seconds, Hz) points from zero through the end of one breath."""
    times, hz = np.array(notes).T
    t = clock(times[-1])
    wobble = vibrato * np.sin(2*np.pi*5.45*t) * np.minimum(1, 8*t)
    angle = phase(np.interp(t, times, hz) * (1 + wobble))
    breath = noise(t, 1300, 5300, rng)
    voice = np.sin(angle) + .085*np.sin(2*angle) + .027*breath
    return voice * envelope(t, .043, .115) * (.93 + .07*np.cos(18*t))


def whip(rng):
    """Return a rope swing, crack and short echo. The crack lands 180 ms after the start."""
    t = clock(.49)
    air = noise(t, 300, 2400, rng) * np.exp(-((t-.124)/.066)**2)
    flick = np.sin(phase(220 + 1160*(t/.19)**2)) * np.exp(-((t-.165)/.024)**2)
    snap = noise(t, 1200, 10400, rng) * np.exp(-np.abs(t-.180)*125)
    dry = .17*air + .19*flick + snap
    echo = round(.086 * RATE)
    dry[echo:] += .19 * dry[:-echo].copy()
    return dry * envelope(t, .004, .028)


if __name__ == '__main__':
    import sys

    rng = np.random.default_rng(42)
    music, effects = track(4), track(4)
    for i, hz in enumerate([82.41, 123.47, 164.81, 196, 146.83, 123.47, 82.41]):
        place(music, .05 + i * 4/9, pluck(hz, 1.2), .25, (-1)**i * .24)
    place(music, .4, whistle([(0, 880), (.15, 988), (.64, 984), (.72, 784), (1.35, 660)], rng), .1)
    place(effects, 2 - .18, whip(rng), .16, .32)
    write(sys.argv[1], music + effects)
