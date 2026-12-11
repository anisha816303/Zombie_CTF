# Sound effects for the opening film, made offline with the local Pinokio MMAudio install (text-to-audio):
#   cd C:\pinokio\api\MMAudio.git\app && env\Scripts\python.exe <repo>\zombie-ctf\scenes\make_film_sfx.py <out dir>
# Two takes of each; film/assets/sfx/ holds the picked ones.
import sys, os
from pathlib import Path
import torch, torchaudio
sys.path.insert(0, os.getcwd())
from mmaudio.eval_utils import all_model_cfg, generate
from mmaudio.model.flow_matching import FlowMatching
from mmaudio.model.networks import get_my_mmaudio
from mmaudio.model.utils.features_utils import FeaturesUtils

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "sfx")
OUT.mkdir(parents=True, exist_ok=True)
NEG = "music, speech, talking, voice, singing"
SFX = {
    "tape_in": ("A VHS cassette being pushed into an old video recorder, mechanical clunk and whirr, then soft tape hiss", 4),
    "glitch": ("Harsh digital video signal glitch, broken static bursts, electronic interference, data corruption screech", 3),
    "impact": ("A massive deep cinematic sub boom impact with a long dark rumbling tail", 5),
    "blast_door": ("A huge heavy steel blast door slamming shut in a concrete bunker, deep metallic boom and echo", 5),
    "door_close": ("A heavy industrial sliding metal door grinding shut with hydraulic hiss and clang", 5),
    "groan": ("A low, wet, guttural zombie groan echoing in an empty concrete room", 4),
    "snarl": ("A sudden aggressive zombie snarl and rasp close up", 3),
    "heartbeat": ("A slow, heavy, deep human heartbeat, thump thump, close and muffled", 8),
    "room_tone": ("Eerie underground facility ambience, buzzing broken fluorescent lights, distant ventilation hum, metal creaks", 10),
    "cold_room": ("Cold storage room ambience, refrigeration compressors humming, dripping water, faint ice crackling", 10),
    "alarm": ("A distant facility alarm klaxon wailing slowly in a large underground complex, reverberant", 8),
    "recorder": ("A cassette tape recorder play button pressed, mechanical click, followed by soft tape hiss", 3),
    "glass": ("Hands slowly pressing and scraping against thick frosted glass, a dull knock on glass", 5),
    "ticks": ("Fast mechanical clock ticking accelerating, a digital counter clicking rapidly", 4),
    "static": ("Old radio static noise and crackle, shortwave interference", 5),
    "whoosh": ("A fast dark cinematic whoosh swoosh transition", 2),
    "flicker": ("A fluorescent tube light flickering and buzzing, electrical crackle", 4),
}


@torch.inference_mode()
def main():
    model = all_model_cfg["large_44k_v2"]
    seq = model.seq_cfg
    dev, dt = "cuda", torch.bfloat16
    net = get_my_mmaudio(model.model_name).to(dev, dt).eval()
    net.load_weights(torch.load(model.model_path, map_location=dev, weights_only=True))
    fu = FeaturesUtils(tod_vae_ckpt=model.vae_path, synchformer_ckpt=model.synchformer_ckpt, enable_conditions=True,
                       mode=model.mode, bigvgan_vocoder_ckpt=model.bigvgan_16k_path, need_vae_encoder=False).to(dev, dt).eval()
    fm = FlowMatching(min_sigma=0, inference_mode="euler", num_steps=25)
    want = sys.argv[2:]
    for name, (prompt, dur) in SFX.items():
        if want and name not in want:
            continue
        seq.duration = dur
        net.update_seq_lengths(seq.latent_seq_len, seq.clip_seq_len, seq.sync_seq_len)
        for take in range(2):
            rng = torch.Generator(device=dev)
            rng.manual_seed(7 + take * 101)
            a = generate(None, None, [prompt], negative_text=[NEG], feature_utils=fu, net=net, fm=fm, rng=rng, cfg_strength=4.5)
            p = OUT / f"{name}_{take}.wav"
            torchaudio.save(str(p), a.float().cpu()[0], seq.sampling_rate)
            print("wrote", p, flush=True)


main()
