"""Hive room · Cold Storage. Run: blender -b -P scenes/coldstore.py -- [--preview]
The ARC-7 cold store, dead since 01:47. Three viewpoints: the pod hall (five cryo pods, each with a
temperature readout and a stencilled ID), the duty office (west, the log) and the compressor plant (east)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 4.6, 3.2, 3.4
S.begin("coldstore", (RX, RY, RZ))
ICE = S.mat_wall((0.55, 0.62, 0.68), (0.3, 0.38, 0.45), 1.2)
FLOOR = S.mat_floor(0.6, (0.12, 0.14, 0.16), 0.3)
S.shell(RX, RY, RZ, wall=ICE, floor=FLOOR, gaps={"W": [(RY - 0.65, RY + 0.65)], "E": [(RY - 0.65, RY + 0.65)]})
rnd = random.Random(91)

for (x, p) in [(-2.6, 0.6), (0.0, 0.0), (2.6, 0.45)]:
    S.light_panel(f"Lamp_{x}", x, 0.0, RZ - 0.02, p, color=(0.6, 0.85, 1.0))

# ── five cryo pods: three along the north wall, two along the south ─────
POD_STEEL = S.mat_grimy("PodSteel", (0.6, 0.63, 0.66), 0.3, 0.9, 0.45)
PODS = [(1, -2.6, "N"), (2, 0.0, "N"), (3, 2.6, "N"), (4, -1.3, "S"), (5, 1.3, "S")]
for n, x, side in PODS:
    sgn = 1 if side == "N" else -1
    y = sgn * (RY - 0.75)
    fac = "-y" if side == "N" else "+y"
    cyl(f"PodBase_{n}", (x, y, 0.15), 0.62, 0.3, POD_STEEL, verts=40)
    cyl(f"PodTop_{n}", (x, y, 2.45), 0.62, 0.3, POD_STEEL, verts=40)
    cyl(f"PodGlass_{n}", (x, y, 1.3), 0.52, 2.0, M["frosted"], verts=40)
    cyl(f"PodBack_{n}", (x, y + sgn * 0.25, 1.3), 0.5, 2.0, M["darkmetal"], verts=24)
    S.zombie(f"Sleeper_{n}", (x, y + sgn * 0.05, 0.3), face=(x, 0.0), pose=("reaching" if n in (2, 4) else "shamble"),
             clothes=("scrubs", "hazmat", "labcoat", "tech", "guard")[n - 1], gender=("male", "female")[n % 2], scale=0.86)
    S.point_light(f"PodLight_{n}", (x, y, 2.1), 70 if n != 3 else 8, (0.5, 0.85, 1.0), 0.2)
    S.point_light(f"PodFace_{n}", (x, y - sgn * 1.3, 1.6), 10, (0.6, 0.85, 1.0), 0.6)
    # readout box on the front of the base (Watcher) + stencilled ID plate below (Engineer)
    box(f"PodPanel_{n}", (x, y - sgn * 0.66, 0.85), (0.5, 0.08, 0.6), POD_STEEL, 0.01)
    S.anchor(f"temp_{n}", (x, y - sgn * 0.705, 0.98), fac, 0.4, 0.22, backing=M["blank_screen"], offset=0.003)
    S.anchor(f"podid_{n}", (x, y - sgn * 0.705, 0.68), fac, 0.24, 0.16, backing=M["plate"], offset=0.003)
    S.hotspot(f"pod_{n}", (x, y - sgn * 0.72, 0.9))
    text(f"PodNo_{n}", f"POD {n}", (x, sgn * (RY - 0.02), 2.75), fac, 0.14, M["cyan_txt"], extrude=0.0)
    for k in range(3):
        S.pipe_run(f"PodPipe_{n}_{k}", [(x - 0.3 + k * 0.3, y + sgn * 0.3, 2.6), (x - 0.3 + k * 0.3, y + sgn * 0.3, RZ)], 0.04, M["steel"])

# frost, a broken-open sixth pod lying on its side, a frozen body
S.blood_pool("FrostA", -0.6, 0.4, 1.8, 1.0, 0.3, mat=M["frosted"])
S.blood_pool("FrostB", 2.6, -1.0, 1.2, 0.8, 1.2, mat=M["frosted"])
cyl("BrokenPod", (3.6, -1.9, 0.5), 0.5, 1.8, POD_STEEL, rot=(PI / 2, 0, 0.6), verts=32)
S.zombie("FrozenTech", (-3.4, -0.6), rotz=1.3, pose="dead", clothes="labcoat", gender="female", lie=True)
S.blood_pool("FrozenPool", -3.3, -0.6, 0.9, 0.5, 1.3)
S.floor_strips(RX, RY, S.mat_emit("IceStrip", (0.3, 0.7, 1.0), 2))
S.cables("Ceil", (-RX + 0.3, 0.3, RZ - 0.1), (RX - 0.3, -0.3, RZ - 0.1), sag=0.4, n=3, seed=9)
text("StoreSign", "ARC-7 COLD STORE · POWER LOST 01:47", (0.0, -RY + 0.03, 2.75), "+y", 0.1, M["red_txt"], extrude=0.0)
# the release console stands in the middle of the hall (answer)
box("ReleaseConsole", (0.0, -0.4, 0.55), (0.9, 0.5, 1.1), POD_STEEL, 0.02)
box("ReleaseTop", (0.0, -0.45, 1.12), (0.95, 0.55, 0.05), M["darkmetal"], 0.01, rot=(0.3, 0, 0))
box("ReleaseScreen", (0.0, -0.66, 1.25), (0.5, 0.01, 0.22), M["screen_cyan"])
box("ReleaseLever", (0.35, -0.5, 1.3), (0.05, 0.05, 0.3), M["red_paint"], 0.01)
S.hotspot("release", (0.0, -0.7, 1.15))
S.area_light("HallFill", (0.0, 0.0, RZ - 0.3), (6.0, 3.0), 22, (0.55, 0.75, 0.95))
S.point_light("ReleaseGlow", (0.0, -1.2, 1.3), 18, (0.3, 0.85, 1.0), 0.2)

# ══ DUTY OFFICE (west annex): the last log entries, a barricaded door ═══
OX, OY, ORX, ORY = -RX - 0.1 - 1.8, 0.0, 1.8, 1.9
S.annex("Office", (OX, OY), ORX, ORY, 3.0, "E", wall=S.mat_wall((0.4, 0.42, 0.44), (0.2, 0.22, 0.24)), floor=FLOOR, beams=False)
S.light_panel("OfficeLamp", OX, OY, 2.98, 0.0)
S.desk("DutyDesk", (OX - 0.6, OY + ORY - 0.5), 1.6, 0.7)
S.monitor("DutyMon", (OX - 0.9, OY + ORY - 0.3, 1.12), "-y", 0.5, 0.3, screen=M["screen_green"])
box("DutyLog", (OX - 0.3, OY + ORY - 0.55, 0.79), (0.3, 0.22, 0.02), M["paper"], rot=(0, 0, 0.2))
S.hotspot("log", (OX - 0.3, OY + ORY - 0.55, 0.82))
cyl("Torch", (OX - 1.1, OY + ORY - 0.6, 0.82), 0.03, 0.2, M["darkmetal"], rot=(0, PI / 2, 0.4))
S.spot_light("TorchBeam", (OX - 1.0, OY + ORY - 0.6, 0.85), (OX + 0.6, OY - 1.4, 0.1), 120, (1.0, 0.95, 0.85), angle=25, blend=0.5)
for i in range(3):
    box(f"Barricade_{i}", (OX - ORX + 0.3, OY - 0.9 + i * 0.05, 0.4 + i * 0.45), (0.5, 1.4, 0.06), M["wood"], rot=(0.3 - i * 0.25, 0, 0))
S.chair("DutyChair", (OX - 0.3, OY + 0.4), rotz=1.2, fallen=True)
S.zombie("DutyOfficer", (OX + 0.6, OY - 1.2), face=(OX - 0.5, OY + 0.5), pose="lurch", clothes="guard")
S.blood_smear("OfficeSmear", (OX - ORX + 0.04, OY + 0.6, 1.1), "+x", 0.5, 0.9)
S.point_light("OfficeGlow", (OX - 0.9, OY + ORY - 0.6, 1.3), 6, (0.3, 1.0, 0.5), 0.2)
S.point_light("OfficeFill", (OX + 0.9, OY + 1.0, 2.7), 25, (0.7, 0.85, 1.0), 0.3)

# ══ COMPRESSOR PLANT (east annex): dead compressors, ice, a crawler ═════
PX, PY, PRX, PRY = RX + 0.1 + 2.0, 0.0, 2.0, 2.2
S.annex("Plant", (PX, PY), PRX, PRY, 3.4, "W", wall=S.mat_wall((0.3, 0.33, 0.35), (0.15, 0.17, 0.19)), floor=FLOOR, beams=False)
S.light_panel("PlantLamp", PX + 0.9, PY + 0.9, 3.38, 0.25, color=(0.6, 0.85, 1.0))
for i in range(3):
    cx = PX - 0.9 + i * 0.9
    box(f"Compressor_{i}", (cx, PY + PRY - 0.6, 0.8), (0.75, 1.0, 1.6), POD_STEEL, 0.03)
    cyl(f"CompFan_{i}", (cx, PY + PRY - 1.12, 1.1), 0.28, 0.04, M["darkmetal"], rot=(PI / 2, 0, 0))
    box(f"CompLed_{i}", (cx + 0.25, PY + PRY - 1.11, 1.45), (0.05, 0.01, 0.04), M["led_red"])
S.pipe_run("PlantPipe", [(PX - 1.8, PY + PRY - 0.2, 2.6), (PX + 1.8, PY + PRY - 0.2, 2.6), (PX + 1.8, PY - PRY + 0.2, 2.6)], 0.1, M["metal"])
text("PlantSign", "REFRIGERATION PLANT · OFFLINE", (PX + PRX - 0.04, PY - 0.6, 2.6), "-x", 0.1, M["red_txt"], extrude=0.0)
S.zombie("PlantCrawler", (PX + 0.4, PY - 1.3), face=(PX - 1.6, PY), pose="reaching", clothes="tech", gender="female")
S.blood_pool("PlantFrost", PX, PY - 0.4, 1.6, 1.2, 0.2, mat=M["frosted"])
S.skull("PlantSkull", (PX + 1.3, PY + 0.4, 0.07), (0.3, 0.1, 2.0), 0.95)
S.point_light("PlantBlue", (PX, PY, 2.6), 50, (0.5, 0.8, 1.0), 0.4)

S.finish({
    "hall": (0.0, 0.6, 1.6, "Pod hall"),
    "office": (OX + 0.5, OY - 0.2, 1.6, "Duty office"),
    "plant": (PX - 0.7, PY - 0.2, 1.6, "Compressor plant"),
}, haze=0.06, haze_color=(0.75, 0.88, 1.0))
