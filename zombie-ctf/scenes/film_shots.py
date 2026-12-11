"""Cinematic camera shots for the opening film, filmed inside the real room scenes.

    blender -b -P scenes/film_shots.py -- <shot> [--still] [--res=720x1280] [--samples=64] [--frames=a-b]

Builds the room exactly as its room script does (the room's finish() is swapped for ours, so no layout
JSON is written and no panorama is rendered), then flies a perspective camera along the shot's keys and
renders PNG frames to scenes/out/film/<shot>/####.png. --still renders only the first, middle and last
frame into scenes/out/film/stills/ at low samples, to check framing.
"""
import sys, os, math, runpy, fnmatch
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import station as S  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SHOT = ARGS[0] if ARGS else "cold_sign"
STILL = "--still" in ARGS
opt = {a.split("=", 1)[0][2:]: a.split("=", 1)[1] for a in ARGS if a.startswith("--") and "=" in a}
RES = [int(v) for v in opt.get("res", "720x1280").split("x")]
SAMPLES = int(opt.get("samples", "24" if STILL else "64"))

# keys: (t in 0..1, camera position, look-at point), Blender coordinates (Z up)
# flicker: light-name patterns whose power stutters like a failing supply
SHOTS = {
    # ARC-7 cold store: the sign "POWER LOST 01:47" between two pods with sleepers
    "cold_sign": dict(room="coldstore", seconds=7, lens=24, keys=[(0, (-0.8, -0.5, 1.25), (-0.9, -3.2, 2.65)), (1, (-0.85, -1.25, 1.45), (-0.9, -3.2, 2.72))], flicker=["Lamp_*"]),
    # push in on a sleeper in pod 4: "the vector incubates"
    "cold_pod": dict(room="coldstore", seconds=8, lens=26, keys=[(0, (-0.55, -0.2, 1.62), (-1.3, -2.45, 1.5)), (1, (-1.12, -1.05, 1.55), (-1.3, -2.45, 1.5))], shake=0.006),
    # the duty office: torch on the desk, the last log ("someone used my clearance")
    "cold_office": dict(room="coldstore", seconds=6, lens=22, keys=[(0, (-5.3, -1.1, 1.55), (-7.3, 1.7, 0.95)), (1, (-5.9, 0.4, 1.35), (-7.4, 1.9, 0.9))]),
    # lab, west wall: CONTAINMENT BREACH under the beacon
    "lab_breach": dict(room="lab", seconds=6, lens=20, keys=[(0, (0.6, -0.8, 1.5), (-4.6, -1.6, 1.9)), (1, (-1.4, -1.1, 1.6), (-4.6, -1.6, 2.05))], flicker=["Beacon*"]),
    # lab, south: the specimen tanks (low angle)
    "lab_tanks": dict(room="lab", seconds=6, lens=22, keys=[(0, (1.8, -0.4, 1.15), (-0.3, -2.85, 1.6)), (1, (0.5, -1.0, 1.25), (-0.3, -2.85, 1.65))]),
    # lab, north: ARC-7 PRECURSOR STOCK rack
    "lab_rack": dict(room="lab", seconds=5, lens=22, keys=[(0, (0.7, 0.0, 1.45), (1.6, 3.6, 1.7)), (1, (1.3, 1.1, 1.55), (1.6, 3.6, 1.8))]),
    # sector B: the sealed decon gate, a crawler feeding beside it
    "sector_gate": dict(room="sectorb", seconds=7, lens=20, keys=[(0, (-0.9, 0.4, 1.65), (5.0, 0.0, 1.35)), (1, (2.0, 0.15, 1.55), (5.0, -0.35, 1.2))], flicker=["*"]),
    # medbay ward: walking toward a staff member who reaches back
    "med_ward": dict(room="medbay", seconds=7, lens=30, keys=[(0, (-1.4, 1.0, 1.65), (5.3, -1.6, 1.45)), (1, (2.6, 0.0, 1.6), (5.3, -1.6, 1.5))], shake=0.008),
    # archives: the stacks, a lurcher at the far end
    "arch_stacks": dict(room="archives", seconds=5, lens=22, keys=[(0, (-2.6, -0.1, 1.6), (3.6, 2.5, 1.35)), (1, (-0.7, 0.4, 1.6), (3.6, 2.5, 1.35))]),
    # central control
    "ctrl_floor": dict(room="control", seconds=5, lens=20, keys=[(0, (-2.8, 0.8, 1.75), (5.0, 0.0, 2.0)), (1, (0.4, 0.1, 1.7), (5.0, 0.0, 2.1))]),
    # core: the override console, 01:47 on the red screen, the core burning behind
    "core_pillar": dict(room="core", seconds=8, lens=22, keys=[(0, (0.9, 1.9, 1.1), (3.0, -1.2, 1.7)), (1, (1.9, 0.65, 1.25), (3.0, -1.2, 2.0))], shake=0.004),
    # vents: the nest
    "vents_nest": dict(room="vents", seconds=6, lens=22, keys=[(0, (4.5, 0.9, 1.45), (7.9, -0.9, 0.9)), (1, (5.8, 0.25, 1.3), (7.9, -0.9, 0.85))], shake=0.006),
}
SH = SHOTS[SHOT]
FPS = 30
N = int(SH["seconds"] * FPS)


def film_finish(nodes, haze=0.022, haze_color=(0.8, 0.85, 0.9), ambient=(0.002, 0.0025, 0.003), exposure=0.0, samples=384, start_yaw=None):
    scene = S.scene
    S._world(haze, haze_color, ambient)
    S._render_settings(exposure, samples)
    scene.cycles.samples = SAMPLES
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.max_bounces = 4
    try:
        scene.cycles.denoiser = "OPTIX"
    except Exception:
        pass
    scene.render.resolution_x, scene.render.resolution_y = RES
    scene.render.fps = FPS
    scene.render.use_motion_blur = not STILL
    scene.render.motion_blur_shutter = 0.5
    scene.frame_start, scene.frame_end = 1, N

    cd = bpy.data.cameras.new("FilmCam")
    cd.lens = SH["lens"]
    cd.sensor_fit = "VERTICAL"
    cd.sensor_height = 36.0
    cd.clip_start = 0.05
    cam = bpy.data.objects.new("FilmCam", cd)
    S.col.objects.link(cam)
    tgt = bpy.data.objects.new("FilmTarget", None)
    S.col.objects.link(tgt)
    c = cam.constraints.new("TRACK_TO")
    c.target = tgt
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    scene.camera = cam

    for t, cp, tp in SH["keys"]:
        f = 1 + round(t * (N - 1))
        cam.location = cp
        cam.keyframe_insert("location", frame=f)
        tgt.location = tp
        tgt.keyframe_insert("location", frame=f)
    for ob in (cam, tgt):
        for fc in _fcurves(ob):
            for kp in fc.keyframe_points:
                kp.interpolation = "SINE"
                kp.easing = "EASE_IN_OUT"
    # a hand-held drift on the look-at point
    shake = SH.get("shake", 0.003)
    for i, fc in enumerate(_fcurves(tgt)):
        m = fc.modifiers.new("NOISE")
        m.scale = 55
        m.strength = shake * 9
        m.phase = 11 + i * 37
    # failing lights
    for pat in SH.get("flicker", []):
        for ob in scene.objects:
            if ob.type == "LIGHT" and fnmatch.fnmatch(ob.name, pat):
                e = ob.data.energy
                ob.data.keyframe_insert("energy", frame=1)
                fcs = _fcurves(ob.data)
                for fc in fcs:
                    m = fc.modifiers.new("NOISE")
                    m.scale = 2.5
                    m.strength = e * 0.55
                    m.phase = (hash(ob.name) % 97)
                    m.blend_type = "REPLACE"
                    m.offset = 0
    out = os.path.join(S.OUT, "film", SHOT)
    if STILL:
        sd = os.path.join(S.OUT, "film", "stills")
        os.makedirs(sd, exist_ok=True)
        for f in (1, N // 2, N):
            scene.frame_set(f)
            scene.render.filepath = os.path.join(sd, f"{SHOT}_{f:04d}.png")
            bpy.ops.render.render(write_still=True)
            print("[still]", scene.render.filepath)
        return
    os.makedirs(out, exist_ok=True)
    a, b = (opt["frames"].split("-") if "frames" in opt else (1, N))
    scene.frame_start, scene.frame_end = int(a), int(b)
    scene.render.filepath = os.path.join(out, "")
    scene.render.image_settings.file_format = "PNG"
    scene.render.use_overwrite = False  # resume where a stopped render left off
    scene.render.use_placeholder = True
    bpy.ops.render.render(animation=True)
    print("[film] done", SHOT)


def _fcurves(idblock):
    """F-curves of an ID's action, for both the old and the layered (Blender 4.4+) action API."""
    act = idblock.animation_data.action
    try:
        return list(act.fcurves)
    except Exception:
        pass
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                out += list(bag.fcurves)
    return out


S.finish = film_finish
runpy.run_path(os.path.join(HERE, SH["room"] + ".py"), run_name="__main__")
