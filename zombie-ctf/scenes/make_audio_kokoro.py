# Clean voice lines for the game's "recovered" audio logs, using the local Pinokio Kokoro-TTS
# install (offline, no API). Run with Kokoro's own Python:
#   C:\pinokio\api\Kokoro-TTS.git\env\Scripts\python.exe scenes/make_audio_kokoro.py scenes/out/voice
# Then scenes/make_audio.ps1 damages them into public/audio/*.mp3.
#
# The element sets MUST match AUDIO_SETS in backend/game/puzzles/lab.js.
import os, sys

KOKORO = r"C:\pinokio\api\Kokoro-TTS.git"
os.environ.setdefault("HF_HOME", os.path.join(KOKORO, "cache", "HF_HOME"))
os.environ.setdefault("HF_HUB_OFFLINE", "1")

import numpy as np
from scipy.io.wavfile import write
from kokoro import KPipeline

out = sys.argv[1] if len(sys.argv) > 1 else "scenes/out/voice"
os.makedirs(out, exist_ok=True)

VOICE = "bf_emma"  # Dr. Evelyn Marsh: tired, British, precise
pipe = KPipeline(lang_code="b", repo_id="hexgrad/Kokoro-82M")

AUDIO_SETS = [
    ["COBALT", "ARGON", "ZINC"], ["NEON", "IRON", "SODIUM"], ["COPPER", "HELIUM", "CARBON"],
    ["SILVER", "RADIUM", "XENON"], ["ZINC", "NEON", "COPPER"], ["IRON", "SILVER", "ARGON"],
]

def say(parts, name, speed=0.92):
    """parts: list of (text, pause_seconds_after)."""
    chunks = []
    for text, pause in parts:
        for _, _, audio in pipe(text, voice=VOICE, speed=speed):
            chunks.append(audio.numpy() if hasattr(audio, "numpy") else np.asarray(audio))
        chunks.append(np.zeros(int(24000 * pause), dtype=np.float32))
    wav = np.concatenate(chunks)
    wav = wav / max(1e-6, np.abs(wav).max()) * 0.9
    write(os.path.join(out, name + ".wav"), 24000, (wav * 32767).astype(np.int16))
    print("wrote", name)

for i, (a, b, c) in enumerate(AUDIO_SETS):
    A, B, C = a.capitalize(), b.capitalize(), c.capitalize()
    say([
        ("Lab log. Evelyn Marsh.", 0.5),
        ("Most of the batch is ruined. Only three vials are still stable.", 0.6),
        (f"First, {A}.", 0.7),
        (f"Then, {B}.", 0.7),
        (f"And last, {C}.", 0.9),
        (f"{A}. {B}. {C}. In that order, or the synthesis fails.", 0.6),
        ("If I don't make it out, finish it for me.", 0.3),
    ], f"marsh_lab_{i}")

# Extra story logs (used on the station radio / projector between rounds)
say([
    ("Personal log. Marsh.", 0.5),
    ("The Director has the override. Zero one forty seven. I've seen the countdown.", 0.6),
    ("If they trigger it, the whole station vents. Everyone. Infected or not.", 0.7),
    ("The reversal has to be entered before then. Every survivor, on the breaker, at once.", 0.4),
], "marsh_override")
say([
    ("This is Marsh. Someone on the night shift is already turning.", 0.6),
    ("They look normal. They talk normal. They're helping the hive.", 0.6),
    ("Watch who asks too many questions about other teams' codes.", 0.4),
], "marsh_outbreak")
