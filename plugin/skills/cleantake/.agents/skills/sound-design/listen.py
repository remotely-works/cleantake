import subprocess
import wave
from pathlib import Path

import numpy as np


RATE = 48000


def audio(file, start=0, end=None):
    """Decode the first audio stream to stereo floats. Times are seconds relative to the file start."""
    if not np.isfinite(start) or start < 0 or end is not None and not start < end < np.inf:
        raise ValueError('Choose a finite, positive interval.')
    duration = [] if end is None else ['-t', str(end - start)]
    data = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-nostdin', '-i', str(Path(file).resolve()), '-map', '0:a:0',
        '-ss', str(start), *duration, '-ar', str(RATE), '-ac', '2', '-f', 'f32le', '-',
    ])
    if not data:
        raise ValueError('No samples in this interval.')
    return np.frombuffer(data, '<f4').reshape(-1, 2)


def write(file, samples):
    """Create a 48 kHz stereo WAV. Reject clipping rather than normalize individual layers."""
    if samples.ndim != 2 or samples.shape[1] != 2 or not len(samples):
        raise ValueError('Expected stereo samples with shape (frames, 2).')
    if not np.isfinite(samples).all() or np.max(np.abs(samples)) > 1:
        raise ValueError('Invalid samples or clipping. Check levels before export.')
    with Path(file).open('xb') as stream, wave.open(stream, 'wb') as out:
        out.setparams((2, 2, RATE, 0, 'NONE', ''))
        out.writeframes(np.rint(samples * 32767).astype('<i2').tobytes())


def db(power):
    return 10 * np.log10(np.maximum(power, 1e-12))


def scan(samples, edges=(0, 100, 300, 1200, 4000, 12000, 24000), window=.1, hop=.025):
    """Yield window start, stereo RMS dBFS, band dBFS and up to four spectral peaks in Hz.

    Bands are half-open in Hz. Power uses a Hann window; silence floors at −120 dBFS.
    End windows are zero padded. Peaks are local maxima, not necessarily fundamental notes.
    """
    n, step = round(window * RATE), round(hop * RATE)
    if not 8 <= n <= RATE * 2 or step < 1:
        raise ValueError('Use a window of 8 samples to 2 s and a positive hop.')
    if len(edges) < 2 or not np.all(np.diff(edges) > 0) or edges[0] < 0 or edges[-1] > RATE / 2:
        raise ValueError('Use increasing frequency edges between 0 and 24 kHz.')
    taper = np.hanning(n)
    bins = np.searchsorted(np.fft.rfftfreq(n, 1 / RATE), edges)
    for i in range(0, len(samples), step):
        chunk = samples[i:i+n]
        fft = np.fft.rfft(chunk * taper[:len(chunk), None], n=n, axis=0)
        power = np.sum(abs(fft)**2, axis=1) / (n * np.dot(taper, taper))
        power[0] /= 2
        if n % 2 == 0:
            power[-1] /= 2
        bands = [power[a:b].sum() for a, b in zip(bins, bins[1:])]
        peaks = np.flatnonzero((power[1:-1] > power[:-2]) & (power[1:-1] >= power[2:])) + 1
        peaks = peaks[power[peaks] > max(1e-10, power.max() * .001)]
        top = peaks[np.argsort(-power[peaks])[:4]]
        yield i / RATE, db(power.sum()), db(bands), top * RATE / n


def _median(values, axis):
    padding = [(0, 0), (0, 0)]
    padding[axis] = (6, 6)
    padded = np.pad(values, padding, mode='edge')
    return np.median(np.lib.stride_tricks.sliding_window_view(padded, 13, axis=axis), axis=-1)


def separate(samples):
    """Return sustained, transient and ambiguous stereo listening guides, not isolated instruments.

    Use at most 15 s. Both channels use the same masks and retain their own phase.
    """
    if not 0 < len(samples) <= 15 * RATE:
        raise ValueError('Choose a nonempty excerpt of at most 15 seconds.')
    n, hop = 2048, 512
    taper = np.hanning(n)
    padded = np.pad(samples, ((n, n), (0, 0)))
    parts = np.zeros((3, *padded.shape))
    weight = np.zeros(len(padded))
    starts = np.arange(0, len(padded) - n + 1, hop)
    spectra = [np.fft.rfft(padded[i:i+n] * taper[:, None], axis=0) for i in starts]
    energy = np.array([np.sum(abs(s)**2, axis=1) for s in spectra])
    tone, hit = _median(energy, 0), _median(energy, 1)
    total = tone + hit + 1e-15
    for j, i in enumerate(starts):
        balance = (tone[j] - hit[j]) / total[j]
        masks = np.array([balance.clip(0), (-balance).clip(0), 1 - abs(balance)])
        signal = np.fft.irfft(masks[:, :, None] * spectra[j], axis=1)
        parts[:, i:i+n] += signal * taper[:, None]
        weight[i:i+n] += taper**2
    return parts[:, n:-n] / weight[n:-n, None]
