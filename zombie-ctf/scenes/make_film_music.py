# Opening film: the dread score (no beat, no melody). Writes film/assets/music/{dark,build,title}.wav
# Run with any Python that has numpy + scipy, from zombie-ctf/:  python scenes/make_film_music.py
# The corporate jingle (corporate.wav) under the induction tape stays cheerful on purpose: it is the lie.
import os
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
OUT = os.path.join(os.path.dirname(__file__), "..", "film", "assets", "music")
rng = np.random.default_rng(147)  # 01:47


def t_axis(sec):
    return np.arange(int(sec * SR)) / SR


def lp(x, hz, order=4):
    return sosfilt(butter(order, hz, "low", fs=SR, output="sos"), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x)


def env(t, pts):
    """piecewise-linear envelope from [(time, level), ...]"""
    xs, ys = zip(*pts)
    return np.interp(t, xs, ys)


def saw(freq_t, t):
    """band-limited-ish saw from a frequency curve (array), via summed harmonics"""
    ph = 2 * np.pi * np.cumsum(freq_t) / SR
    out = np.zeros_like(t)
    for k in range(1, 14):
        out += np.sin(k * ph) / k * (freq_t * k < 9000)
    return out


def strings(t, notes, cutoff=900, detune=0.25):
    """a dark string section: each note three slightly detuned saws, slow vibrato, low-passed"""
    out = np.zeros_like(t)
    for n in notes:
        for d in (-detune, 0, detune):
            vib = 1 + 0.002 * np.sin(2 * np.pi * (4.6 + rng.random()) * t + rng.random() * 6)
            out += saw(n * (1 + d / 100) * vib * np.ones_like(t), t)
    return lp(out, cutoff) / (len(notes) * 3)


def noise_wind(t, lo, hi):
    n = bp(rng.standard_normal(len(t)), lo, hi)
    swell = 0.6 + 0.4 * np.sin(2 * np.pi * 0.07 * t + 1.3) * np.sin(2 * np.pi * 0.031 * t)
    return n * swell


def boom(t, at, f0=62, f1=32, decay=2.2, noise=0.25):
    out = np.zeros_like(t)
    m = t >= at
    tt = t[m] - at
    f = f1 + (f0 - f1) * np.exp(-tt * 3)
    ph = 2 * np.pi * np.cumsum(f) / SR
    out[m] = np.sin(ph) * np.exp(-tt / decay)
    out[m] += lp(rng.standard_normal(m.sum()), 300) * np.exp(-tt * 6) * noise
    return out


def reverb(x, sec=3.2, mix=0.35):
    n = int(sec * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * (6.9 / sec))
    ir = lp(ir, 3500)
    wet = fftconvolve(x, ir)[: len(x)]
    wet /= np.max(np.abs(wet)) + 1e-9
    dry = x / (np.max(np.abs(x)) + 1e-9)
    return (1 - mix) * dry + mix * wet


def eerie(t, f=1318.5, f2=1396.9):
    """two high sines a semitone apart: a slow, sick beating, like a wet finger on glass"""
    v = 1 + 0.004 * np.sin(2 * np.pi * 5.1 * t)
    return np.sin(2 * np.pi * f * v * t) + np.sin(2 * np.pi * f2 * t + 0.4)


def save(name, x, fade_in=0.05, fade_out=1.5):
    t = np.arange(len(x)) / SR
    x = x * np.clip(t / fade_in, 0, 1) * np.clip((t[-1] - t) / fade_out, 0, 1)
    x = x / (np.max(np.abs(x)) + 1e-9) * 0.89
    st = np.stack([x, np.roll(x, int(0.011 * SR)) * 0.97], 1)  # cheap width
    wavfile.write(os.path.join(OUT, name), SR, (st * 32767).astype(np.int16))
    print("wrote", name, f"{len(x) / SR:.1f}s")


# DARK: Marsh's recording over the dead station. Drone on E, a tritone and a minor second on top.
def dark():
    t = t_axis(31)
    sub = np.sin(2 * np.pi * 41.2 * t) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.11 * t))
    pad = strings(t, [82.41, 87.31, 116.54], cutoff=650) * env(t, [(0, 0), (4, 0.8), (14, 1), (22, 0.85), (31, 1)])
    wind = noise_wind(t, 180, 520) * 0.5
    high = eerie(t) * env(t, [(0, 0), (9, 0), (14, 0.05), (20, 0.02), (26, 0.06), (31, 0.04)])
    booms = sum(boom(t, a) for a in (6.4, 14.9, 22.7)) * 0.9
    mix = 0.55 * sub + 1.0 * pad + 0.35 * wind + 0.35 * high + booms
    save("dark.wav", reverb(mix, 3.5, 0.4), fade_in=1.0)


# BUILD: the rules and the 01:47 deadline. A slow low pulse that tightens, strings creeping up a semitone.
def build():
    t = t_axis(31)
    rise = 2 ** (env(t, [(0, 0), (31, 1)]) / 12)  # one semitone over the whole cue: unease, not a melody
    pad = np.zeros_like(t)
    for n in (73.42, 77.78, 103.83):  # D, Eb, G#: more tritone
        pad += saw(n * rise, t)
    pad = lp(pad / 3, 800) * env(t, [(0, 0.3), (10, 0.55), (22, 0.8), (28, 1), (31, 1)])
    sub = np.sin(2 * np.pi * 36.7 * t) * 0.6
    # pulse: like a slow heart under the floor, 52 -> 88 bpm
    bpm = env(t, [(0, 52), (20, 66), (28, 88), (31, 92)])
    beat_ph = np.cumsum(bpm / 60) / SR
    beats = np.nonzero(np.diff(np.floor(beat_ph)) > 0)[0] / SR
    pulse = sum(boom(t, b, f0=70, f1=40, decay=0.35, noise=0.05) for b in beats)
    tick = np.zeros_like(t)
    for b in beats:  # a faint metallic tick on the off-beat from the code section on
        a = b + 30 / max(np.interp(b, t, bpm), 1)
        if a > 13 and a < 30.5:
            m = (t >= a) & (t < a + 0.05)
            tick[m] += bp(rng.standard_normal(m.sum()), 3000, 6000, 1) * np.exp(-(t[m] - a) * 90)
    wind = noise_wind(t, 300, 900) * env(t, [(0, 0.2), (31, 0.6)])
    high = eerie(t, 1567.98, 1661.22) * env(t, [(0, 0), (16, 0.02), (28, 0.07), (31, 0.08)])
    mix = 0.9 * pad + 0.5 * sub + 0.9 * pulse + 0.35 * tick + 0.25 * wind + 0.3 * high
    save("build.wav", reverb(mix, 2.6, 0.3), fade_in=2.0)


# TITLE: one huge low hit, then a cluster that hangs and decays. STAY HUMAN.
def title():
    t = t_axis(12)
    hit = boom(t, 0.05, f0=80, f1=28, decay=3.5, noise=0.6) * 1.4
    pad = strings(t, [55.0, 58.27, 77.78, 82.41, 110.0], cutoff=1100, detune=0.35)
    pad *= env(t, [(0, 0), (0.4, 1), (6, 0.8), (12, 0.35)])
    high = eerie(t, 1760.0, 1864.66) * env(t, [(0, 0), (1, 0.06), (8, 0.04), (12, 0)])
    sub = np.sin(2 * np.pi * 27.5 * t) * env(t, [(0, 0.8), (12, 0.2)])
    mix = hit + 0.9 * pad + 0.3 * high + 0.5 * sub
    save("title.wav", reverb(mix, 4.0, 0.45), fade_out=2.5)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    dark()
    build()
    title()
