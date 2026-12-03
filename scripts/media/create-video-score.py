"""Original 136 BPM instrumental score for the 30-second CWS product film.

No samples, third-party recordings, voices or model-generated imitations.
Run with Python, NumPy and SciPy; FFmpeg handles the final measured loudness pass.
The fixed seed and explicit synthesis make the source reproducible.
"""
from __future__ import annotations

import argparse
import json
import math
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
BPM = 136
DURATION = 30
BEAT = 60 / BPM


def hz(midi: int) -> float:
    return 440 * 2 ** ((midi - 69) / 12)


def make_score(destination: Path) -> dict:
    rng = np.random.default_rng(2026120330)
    count = SR * DURATION
    drums = np.zeros((count, 2), dtype=np.float64)
    music = np.zeros_like(drums)
    accents = np.zeros_like(drums)

    def add(bus, signal, when, gain=1.0, pan=0.0):
        start = round(when * SR)
        if start >= count:
            return
        if start < 0:
            signal = signal[-start:]
            start = 0
        signal = signal[:count - start]
        if signal.ndim == 1:
            signal = np.column_stack((signal * math.sqrt((1 - pan) / 2),
                                      signal * math.sqrt((1 + pan) / 2)))
        bus[start:start + len(signal)] += gain * signal

    def noise(duration, low=0, high=0):
        signal = rng.normal(0, 1, round(duration * SR))
        if low and high:
            band = butter(2, [low, high], btype='bandpass', fs=SR, output='sos')
        elif low:
            band = butter(2, low, btype='highpass', fs=SR, output='sos')
        else:
            band = butter(2, high, btype='lowpass', fs=SR, output='sos')
        return sosfilt(band, signal)

    def oscillator(midi, duration, decay, brightness=1.0):
        t = np.arange(round(duration * SR)) / SR
        f = hz(midi)
        signal = np.zeros_like(t)
        for harmonic in range(1, 10):
            strength = brightness ** (harmonic - 1) / harmonic ** 1.7
            signal += strength * np.sin(2 * np.pi * f * harmonic * t)
        env = (1 - np.exp(-t * 650)) * np.exp(-t * decay)
        return signal * env

    # A full rhythm from the first beat: firm kick, handclap/snare and eighth hats.
    for beat_number in range(68):
        when = beat_number * BEAT
        if when > 29.2:
            break
        t = np.arange(round(.34 * SR)) / SR
        phase = 2 * np.pi * (49 * t + 95 * .018 * (1 - np.exp(-t / .018)))
        kick = (np.sin(phase) + .09 * np.sin(phase * 2))
        kick *= np.exp(-t * 15) * (1 - np.exp(-t * 1100))
        click = noise(.018, 1500, 8500) * np.exp(-np.arange(round(.018 * SR)) / SR * 240)
        add(drums, kick, when, .58)
        add(drums, click, when, .055)
        if beat_number % 4 in (1, 3):
            t = np.arange(round(.19 * SR)) / SR
            snare = noise(.19, 850, 10500) * np.exp(-t * 28)
            body = np.sin(2 * np.pi * 184 * t) * np.exp(-t * 39)
            add(drums, snare * .8 + body * .3, when, .30, -.03)
            for delay, gain, pan in ((0, .13, -.27), (.013, .12, .22), (.026, .09, -.12)):
                t = np.arange(round(.10 * SR)) / SR
                clap = noise(.10, 1100, 7200) * np.exp(-t * 47)
                add(drums, clap, when + delay, gain, pan)
        for subdivision in range(2):
            t = np.arange(round(.075 * SR)) / SR
            hat = noise(.075, 6200, 15000) * np.exp(-t * (80 if subdivision == 0 else 60))
            add(drums, hat, when + subdivision * BEAT / 2,
                .056 if subdivision == 0 else .09, -.25 if beat_number % 2 else .25)
        if beat_number % 4 == 2:
            t = np.arange(round(.23 * SR)) / SR
            hat = noise(.23, 5200, 14000) * np.exp(-t * 20)
            add(drums, hat, when + BEAT / 2, .06, .16)
        if beat_number % 8 == 7:
            for offset in (.5, .75):
                t = np.arange(round(.07 * SR)) / SR
                tick = noise(.07, 3600, 12000) * np.exp(-t * 70)
                add(drums, tick, when + offset * BEAT, .055, -.16)

    # E minor / C / G / D. Syncopated bass and bright, short melodic notes keep
    # the pulse legible on a phone speaker without a long ambient introduction.
    progression = [
        (40, [64, 67, 71, 74]), (36, [64, 67, 71, 72]),
        (43, [62, 67, 69, 71]), (38, [62, 66, 69, 74]),
    ]
    for bar in range(17):
        root, chord = progression[(bar // 2) % 4] if bar < 16 else progression[0]
        start = bar * 4 * BEAT
        for offset, midi in ((0, root), (.75, root), (1.5, root + 12),
                             (2, root), (2.75, root + 7), (3.5, root + 12)):
            add(music, oscillator(midi, .35, 10, .7), start + offset * BEAT, .25)
        motif = [0, 2, 1, 2, 3, 2, 1, 2]
        for step, index in enumerate(motif):
            when = start + step * BEAT / 2
            if when >= 28.5:
                continue
            note = oscillator(chord[index], .72, 10.2, .78)
            add(music, note, when, .115 if step % 2 else .13, -.24 if step % 2 else .24)
            add(music, note, when + BEAT * .75, .025, .32 if step % 2 else -.32)
        for offset in (.5, 1.5, 2.5, 3.5):
            notes = [oscillator(midi - 12, .31, 14, .75) for midi in chord[:3]]
            stab = sum(notes) / 3
            add(music, stab, start + offset * BEAT, .19, -.10)
            add(music, stab, start + offset * BEAT + .014, .12, .21)

    # Brief accents at actual editorial cut points, not another slow build-up.
    for cut in (0, 3, 7, 13, 18, 25):
        t = np.arange(round(.48 * SR)) / SR
        crash = noise(.48, 3800, 14000) * np.exp(-t * 10)
        add(accents, crash, cut, .065, -.18)
        if cut:
            t = np.arange(round(.20 * SR)) / SR
            sweep = noise(.20, 1400, 8500) * (t / .20) ** 2
            add(accents, sweep, cut - .20, .09, .18)

    # Small, controlled ambience on the music only, and a short kick duck.
    for delay, gain in ((.043, .035), (.079, .026), (.121, .017)):
        n = round(delay * SR)
        music[n:] += music[:-n, ::-1] * gain
    t = np.arange(count) / SR
    pulse = np.mod(t, BEAT)
    music *= (1 - .27 * np.exp(-pulse / .065))[:, None]
    mix = drums + music + accents
    mix = sosfilt(butter(2, 28, btype='highpass', fs=SR, output='sos'), mix, axis=0)
    mix = np.tanh(mix * 1.1)
    # Final tonic resolves the phrase under the call to action.
    for midi, pan in ((52, -.24), (55, .24), (59, 0), (64, -.1)):
        tone = oscillator(midi, 1.7, 2.5, .6)
        add(mix, tone, 28.30, .055, pan)
    gain = np.minimum(t / .025, 1) * np.clip((DURATION - t) / .32, 0, 1)
    mix *= gain[:, None]
    peak = float(np.max(np.abs(mix)))
    mix *= .89 / max(peak, 1e-8)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(destination), 'wb') as audio:
        audio.setnchannels(2)
        audio.setsampwidth(2)
        audio.setframerate(SR)
        audio.writeframes((mix * 32767).astype('<i2').tobytes())
    report = {'durationSeconds': DURATION, 'bpm': BPM, 'sampleRate': SR,
              'channels': 2, 'seed': 2026120330, 'provenance': 'Original deterministic synthesis; no samples or voices.',
              'composition': 'Driving kick/clap rhythm, eighth-note hats, syncopated bass, short melodic synth and six edit accents.'}
    destination.with_suffix('.json').write_text(json.dumps(report, indent=2) + '\n')
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(make_score(args.output), indent=2))
