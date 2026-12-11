# Voice for the opening film (film/), with the local Pinokio Qwen3-TTS install (offline, no API):
#   C:\pinokio\api\Qwen3-TTS-Pinokio.git\app\venv\Scripts\python.exe scenes/make_film_voice.py [ids...]
# Writes scenes/out/film/voice/<id>_<take>.wav (24 kHz). Pick the takes in film/voice/ (see film/SPEC.md).
#
# Dr. Marsh: one reference line made with VoiceDesign (a described voice), then every line is cloned
# from it with the Base model so she sounds like one person all film.
# The induction-tape announcer: VoiceDesign per line (he only has three).
import os, sys
QWEN = r"C:\pinokio\api\Qwen3-TTS-Pinokio.git"
os.environ.setdefault("HF_HOME", os.path.join(QWEN, "cache", "HF_HOME"))
os.environ.setdefault("HF_HUB_OFFLINE", "1")
sys.path.insert(0, os.path.join(QWEN, "app"))
import numpy as np, torch, random
from scipy.io.wavfile import write
from huggingface_hub import snapshot_download
from qwen_tts import Qwen3TTSModel

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out", "film", "voice")
os.makedirs(OUT, exist_ok=True)
ONLY = sys.argv[1:]

MARSH = ("A British woman in her late forties, a senior research scientist. Exhausted and frightened but holding "
         "herself together. She speaks quietly and urgently into a recorder in the dark, slightly breathless, "
         "low and intimate, with careful, precise diction and real warmth.")
ANNOUNCER = ("An overly cheerful American man narrating a 1990s corporate training video. Big smile in the voice, "
             "bright, bouncy salesman energy, warm baritone, slightly cheesy, very upbeat.")
MARSH_REF = "If you're hearing this, then I'm sorry. I'm so sorry. Nobody was meant to be down here tonight, and I couldn't stop it."

LINES = {
    "c1": (ANNOUNCER, "Welcome to Station Seven-B, and congratulations on joining the Chrysalis family!"),
    "c2": (ANNOUNCER, "Tonight is your induction night. Here at Chrysalis, we're building a healthier tomorrow, one cell at a"),
    "c3": (ANNOUNCER, "Enjoy your induction!"),
    "m1": (None, "If you're seeing this, you're the new night shift."),
    "m2": (None, "I'm so sorry. Nobody was meant to be down here tonight."),
    "m3": (None, "Last night, at one forty-seven, someone used my clearance to shut down ARC-7 cold storage."),
    "m4": (None, "ARC-7 was the only thing holding the Chrysalis vector back."),
    "m5": (None, "The station sealed itself."),
    "m6": (None, "Most of the staff are... changed."),
    "m7": (None, "I hid what's left of ARC-7 across the station. Room by room, you can rebuild it."),
    "m8": (None, "But no door down there opens for one team. Every code is split between you."),
    "m9": (None, "So talk to each other. Strangers too. Especially the strangers."),
    "m10": (None, "At one forty-seven tonight, the Director's override fires again."),
    "m11": (None, "When it does, Station Seven-B is sealed. Forever."),
    "m12": (None, "One more thing."),
    "m13": (None, "The vector incubates. Some of you may already carry it."),
    "m14": (None, "And not know."),
}
TAKES = 3


def seed(s):
    random.seed(s); np.random.seed(s); torch.manual_seed(s); torch.cuda.manual_seed_all(s)


def save(name, wav, sr):
    wav = np.asarray(wav, dtype=np.float32)
    wav = wav / max(1e-6, np.abs(wav).max()) * 0.89
    write(os.path.join(OUT, name + ".wav"), sr, (wav * 32767).astype(np.int16))
    print("wrote", name, f"{len(wav) / sr:.2f}s", flush=True)


def load(kind):
    return Qwen3TTSModel.from_pretrained(snapshot_download(f"Qwen/Qwen3-TTS-12Hz-1.7B-{kind}"), device_map="cuda", dtype=torch.bfloat16)


want = [k for k in LINES if not ONLY or k in ONLY]
design = load("VoiceDesign")
ref_path = os.path.join(OUT, "marsh_ref.wav")
if not os.path.exists(ref_path):
    seed(4711)
    wavs, sr = design.generate_voice_design(text=MARSH_REF, language="English", instruct=MARSH, non_streaming_mode=True, max_new_tokens=2048)
    save("marsh_ref", wavs[0], sr)
for k in want:
    desc, text = LINES[k]
    if desc is None:
        continue
    for t in range(TAKES):
        seed(100 + t)
        wavs, sr = design.generate_voice_design(text=text, language="English", instruct=desc, non_streaming_mode=True, max_new_tokens=2048)
        save(f"{k}_{t}", wavs[0], sr)
del design
torch.cuda.empty_cache()

from scipy.io.wavfile import read
sr0, ref = read(ref_path)
ref = ref.astype(np.float32) / 32767
base = load("Base")
for k in want:
    desc, text = LINES[k]
    if desc is not None:
        continue
    for t in range(TAKES):
        seed(200 + t)
        wavs, sr = base.generate_voice_clone(text=text, language="English", ref_audio=(ref, sr0), ref_text=MARSH_REF, x_vector_only_mode=False, max_new_tokens=2048)
        save(f"{k}_{t}", wavs[0], sr)
