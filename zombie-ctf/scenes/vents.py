"""Hive room · The Vents. Run: blender -b -P scenes/vents.py -- [--preview]
The zombies' crawlspace over the station. Three viewpoints: the duct junction (six numbered shafts, each
with a damper dial and a spot where the Tracker smells the humans), the fan hall (west) and the nest
(east, with the maintenance hatch in the floor)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 4.2, 3.0, 3.0
S.begin("vents", (RX, RY, RZ))
GALV = S.mat_grimy("Galv", (0.33, 0.34, 0.33), 0.45, 0.85, 0.75, 3.0)
GRATE = S.mat_floor(0.35, (0.06, 0.06, 0.055), 0.35)
S.shell(RX, RY, RZ, wall=GALV, floor=GRATE, gaps={"W": [(RY - 0.7, RY + 0.7)], "E": [(RY - 0.7, RY + 0.7)]}, lintel=2.2)
rnd = random.Random(71)

# sickly green work lamps, one dead
for (x, y, p) in [(-2.4, 0.0, 0.55), (0.0, 0.0, 0.0), (2.4, 0.0, 0.45)]:
    S.light_panel(f"Lamp_{x}", x, y, RZ - 0.02, p, w=0.8, d=0.3, color=(0.7, 1.0, 0.6))

# ── six shafts: three on the north wall, three on the south wall ────────
DARK = S.mat_basic("ShaftDark", (0.004, 0.004, 0.004), 0.9)
SHAFTS = [(1, -2.4, "N"), (2, 0.0, "N"), (3, 2.4, "N"), (4, 2.4, "S"), (5, 0.0, "S"), (6, -2.4, "S")]
for n, x, side in SHAFTS:
    sgn = 1 if side == "N" else -1
    wy = sgn * RY
    fac = "-y" if side == "N" else "+y"
    # the duct mouth: a dark square tunnel going into the wall with a heavy frame
    box(f"ShaftHole_{n}", (x, wy - sgn * 0.02, 1.45), (1.0, 0.04, 0.8), DARK)
    for dz, h in ((0.43, 0.08), (-0.43, 0.08)):
        box(f"ShaftFrameH_{n}_{dz}", (x, wy - sgn * 0.08, 1.45 + dz), (1.16, 0.12, h), M["darkmetal"])
    for dx in (-0.54, 0.54):
        box(f"ShaftFrameV_{n}_{dx}", (x + dx, wy - sgn * 0.08, 1.45), (0.08, 0.12, 0.94), M["darkmetal"])
    for k in range(5):
        box(f"ShaftLouvre_{n}_{k}", (x, wy - sgn * 0.12, 1.15 + k * 0.15), (0.96, 0.02, 0.05), GALV, rot=(sgn * 0.6, 0, 0)) if (n + k) % 3 else None
    text(f"ShaftNo_{n}", f"SHAFT {n}", (x, wy - sgn * 0.03, 2.1), fac, 0.14, M["txt_white"])
    # damper dial below the mouth (Crawler reads the digit)
    box(f"Damper_{n}", (x, wy - sgn * 0.05, 0.72), (0.4, 0.08, 0.26), M["darkmetal"], 0.01)
    cyl(f"DamperKnob_{n}", (x + 0.25, wy - sgn * 0.1, 0.72), 0.05, 0.06, M["red_paint"], rot=(PI / 2, 0, 0))
    S.anchor(f"damper_{n}", (x - 0.02, wy - sgn * 0.095, 0.72), fac, 0.3, 0.17, backing=M["plate"], offset=0.004)
    # where the Tracker smells the humans: scratched metal beside the mouth
    S.anchor(f"scent_{n}", (x + (0.95 if n % 2 else -0.95), wy - sgn * 0.02, 1.45), fac, 0.6, 0.6)
    S.hotspot(f"shaft_{n}", (x, wy - sgn * 0.15, 1.45))
    S.point_light(f"ShaftDrip_{n}", (x, wy - sgn * 0.6, 2.4), 3, (0.6, 1.0, 0.5), 0.1)
# scratch marks and handprints around the mouths (the Hive has been here before)
for i in range(10):
    n, x, side = SHAFTS[i % 6]
    sgn = 1 if side == "N" else -1
    S.blood_smear(f"Claw_{i}", (x + rnd.uniform(-0.5, 0.5), sgn * RY - sgn * 0.03, rnd.uniform(0.3, 1.0)), "-y" if side == "N" else "+y", 0.12, rnd.uniform(0.3, 0.6))

# overhead duct runs, cables, condensation
for k, y in enumerate((-1.2, 1.2)):
    box(f"OverDuct_{k}", (0.0, y, RZ - 0.35), (2 * RX, 0.7, 0.5), GALV, 0.01)
    for i in range(8):
        box(f"OverRib_{k}_{i}", (-RX + 0.5 + i * 1.05, y, RZ - 0.35), (0.05, 0.74, 0.54), M["darkmetal"])
S.cables("Cables", (-RX + 0.2, 0.2, RZ - 0.1), (RX - 0.2, -0.2, RZ - 0.1), sag=0.35, n=3, seed=5)
S.floor_strips(RX, RY, S.mat_emit("GreenStrip", (0.3, 1.0, 0.2), 2))
S.zombie("JunctionDead", (-1.0, 1.9), rotz=0.3, pose="dead", clothes="labcoat", lie=True)
S.blood_pool("JunctionPool", -0.8, 1.7, 1.0, 0.6, 0.3)
S.blood_pool("Drag", 1.0, 0.2, 0.2, 1.6, 1.4)
S.skull("JSkull", (2.9, -1.4, 0.07), (0.2, 0.1, 1.2), 0.95)
S.papers(10, RX, RY, avoid=[(0, 0)], seed=7)
text("VentSign", "HVAC JUNCTION 4 · LEVELS 2-6", (0.0, RY - 0.03, 2.65), "-y", 0.09, M["green_txt"], extrude=0.0)

# ══ FAN HALL (west annex): a giant extractor fan, still turning slowly ═══
FX, FY, FRX, FRY = -RX - 0.1 - 2.2, 0.0, 2.2, 2.2
S.annex("Fan", (FX, FY), FRX, FRY, 3.4, "E", wall=GALV, floor=GRATE, beams=False)
FAN_C = (FX - FRX + 0.25, FY, 1.7)
cyl("FanRing", FAN_C, 1.45, 0.3, M["darkmetal"], rot=(0, PI / 2, 0), verts=48)
cyl("FanHole", (FAN_C[0] + 0.02, FY, 1.7), 1.32, 0.32, S.mat_emit("ShaftGlow", (0.35, 0.9, 0.3), 2.5), rot=(0, PI / 2, 0), verts=48)
for k in range(6):
    a = k * PI / 3 + 0.3
    box(f"FanBlade_{k}", (FAN_C[0] + 0.2, FY + 0.6 * math.cos(a), 1.7 + 0.6 * math.sin(a)), (0.04, 1.15, 0.36), GALV, rot=(a + PI / 2, 0.35, 0))
cyl("FanHub", (FAN_C[0] + 0.24, FY, 1.7), 0.22, 0.2, M["rust"], rot=(0, PI / 2, 0))
for k in range(7):
    box(f"FanGuard_{k}", (FAN_C[0] + 0.45, FY - 1.3 + k * 0.43, 1.7), (0.03, 0.03, 2.8), M["darkmetal"])
S.point_light("FanBacklight", (FAN_C[0] + 0.7, FY, 1.7), 120, (0.5, 1.0, 0.4), 0.6)
S.point_light("FanFill", (FX + 1.2, FY + 1.2, 2.9), 45, (0.8, 0.95, 0.7), 0.3)
text("FanSign", "EXTRACTOR 2 · KEEP CLEAR", (FX + 0.6, FY + FRY - 0.03, 2.9), "-y", 0.1, M["txt_yellow"], extrude=0.0)
S.zombie("FanZombie", (FX + 0.8, FY - 1.5), face=(FX - 1.0, FY), pose="slumped", clothes="hazmat")
S.zombie("FanVictim", (FX - 0.4, FY + 1.3), rotz=1.8, pose="dead", clothes="guard", lie=True)
S.blood_pool("FanPool", FX - 0.3, FY + 1.2, 1.0, 0.5, 1.7)
S.barrel("FanBarrel", (FX + 1.5, FY + 1.6), M["barrel"], tipped=True)
S.crate("FanCrate", (FX + 1.4, FY - 1.6), 0.7, 0.4)

# ══ THE NEST (east annex): bedding, bones, and the hatch down to the humans
NX, NY, NRX, NRY = RX + 0.1 + 2.2, 0.0, 2.2, 2.2
S.annex("Nest", (NX, NY), NRX, NRY, 2.8, "W", wall=S.mat_grimy("NestWall", (0.22, 0.2, 0.16), 0.6, 0.6, 0.85, 2.5), floor=GRATE, beams=False)
S.light_panel("NestLamp", NX + 0.4, NY + 0.8, 2.78, 0.0)
S.point_light("NestAmber", (NX + 1.2, NY + 1.4, 2.4), 45, (1.0, 0.6, 0.25), 0.3)
S.point_light("NestFill", (NX - 1.2, NY + 1.2, 2.6), 20, (0.6, 0.9, 0.5), 0.3)
M_RAG = S.mat_basic("NestRags", (0.18, 0.15, 0.11), 0.95)
for i in range(9):
    S.sphere(f"NestRag_{i}", (NX + 0.8 + rnd.uniform(-0.6, 0.6), NY + 1.2 + rnd.uniform(-0.5, 0.5), 0.08), 0.3, M_RAG, (rnd.uniform(1, 2), rnd.uniform(0.6, 1.2), 0.25))
for i in range(4):
    S.skull(f"NestSkull_{i}", (NX + 0.3 + i * 0.4, NY + 1.75, 0.07), (0.2 * i, 0.1, i), 0.9)
S.hotspot("nest", (NX + 0.8, NY + 1.2, 0.3))
# maintenance hatch in the floor, a red work light hanging over it
HAT = (NX - 0.3, NY - 1.0)
box("HatchFrame", (HAT[0], HAT[1], 0.02), (1.0, 1.0, 0.04), M["darkmetal"])
box("HatchLid", (HAT[0], HAT[1], 0.05), (0.85, 0.85, 0.03), M["haz"], 0.01)
box("HatchKeypad", (HAT[0] + 0.62, HAT[1], 0.25), (0.14, 0.24, 0.5), M["darkmetal"], 0.01)
box("HatchKeypadScr", (HAT[0] + 0.545, HAT[1], 0.42), (0.005, 0.16, 0.08), M["screen_red"])
cyl("HatchLampCord", (HAT[0], HAT[1], 2.2), 0.01, 1.2, M["darkmetal"])
S.sphere("HatchLampBulb", (HAT[0], HAT[1], 1.58), 0.07, S.mat_emit("RedBulb", (1.0, 0.15, 0.05), 8))
S.point_light("HatchLamp", (HAT[0], HAT[1], 1.5), 40, (1.0, 0.12, 0.05), 0.08)
S.hotspot("hatch", (HAT[0] + 0.1, HAT[1], 0.3))
text("HatchTxt", "MAINT. ACCESS ↓ CORRIDOR B", (HAT[0], HAT[1] - 0.6, 0.004), (0, 0, 0), 0.08, M["txt_yellow"], extrude=0.0)
S.zombie("NestFeeder", (NX + 1.3, NY - 0.5), face=(NX + 1.8, NY - 1.4), pose="feeding", clothes="scrubs", gender="female")
S.zombie("NestMeal", (NX + 1.8, NY - 1.3), rotz=-0.8, pose="dead", clothes="tech", lie=True)
S.blood_pool("NestPool", NX + 1.6, NY - 1.0, 1.1, 0.8, 0.5)
S.blood_smear("NestSmear", (NX + NRX - 0.04, NY + 0.4, 1.2), "-x", 0.8, 1.0)

S.finish({
    "junction": (0.0, -0.2, 1.6, "Duct junction"),
    "fan": (FX + 0.9, FY + 0.2, 1.6, "Fan hall"),
    "nest": (NX - 0.6, NY + 0.3, 1.6, "The nest"),
}, haze=0.06, haze_color=(0.7, 0.9, 0.6))
