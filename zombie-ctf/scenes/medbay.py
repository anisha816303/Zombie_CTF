"""Round 4 · MedBay. Run: blender -b -P scenes/medbay.py -- [--preview]
Four viewpoints: the ward, the far end of the ward, the pharmacy (east: staging chart + dispensary)
and the morgue (west: the night-rounds board)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 6.4, 3.6, 3.2
S.begin("medbay", (RX, RY, RZ))
MWALL = S.mat_wall((0.55, 0.58, 0.56), (0.25, 0.4, 0.38))
MFLOOR = S.mat_floor(0.4, (0.13, 0.14, 0.14), 0.58)
S.shell(RX, RY, RZ, wall=MWALL, floor=MFLOOR, gaps={"W": [(RY - 0.65, RY + 0.65)], "E": [(RY - 0.65, RY + 0.65)]})
rnd = random.Random(41)

for (x, y, p) in [(-4.4, 0, 0.6), (-2.0, 0, 0.0), (0.6, 0, 0.45), (3.2, 0, 0.0), (5.2, 0, 0.3)]:
    S.light_panel(f"Panel_{x}", x, y, RZ - 0.02, p, w=1.2, d=0.6, color=(0.85, 1.0, 0.95))

M_MATT = S.mat_grimy("Mattress", (0.5, 0.55, 0.55), 0.8, 0.0, 0.35, 6, False)
M_CURT = S.mat_grimy("Curtain", (0.25, 0.42, 0.4), 0.9, 0.0, 0.4, 6, False)


def bed(i, x, y, facing, clue=True):
    sgn = 1 if facing == "-y" else -1   # head against the wall
    wy = sgn * RY
    by = wy - sgn * 1.05
    box(f"Bed{i}_frame", (x, by, 0.55), (0.95, 2.0, 0.08), M["steel"], 0.01)
    box(f"Bed{i}_matt", (x, by, 0.65), (0.88, 1.92, 0.14), M_MATT, 0.04)
    box(f"Bed{i}_head", (x, wy - sgn * 0.08, 0.85), (0.95, 0.05, 0.7), M["steel"], 0.01)
    for dx in (-0.42, 0.42):
        for dy in (-0.9, 0.9):
            box(f"Bed{i}_leg", (x + dx, by + dy, 0.27), (0.04, 0.04, 0.54), M["steel"])
    box(f"Bed{i}_sheet", (x, by - sgn * 0.3, 0.74), (0.9, 1.1, 0.05), M["sheet"], 0.03)
    if i in (2, 3):
        S.sphere(f"Bed{i}_body", (x, by - sgn * 0.1, 0.82), 0.3, M["sheet"], (1.0, 2.6, 0.45))
    if not clue:
        # a dark monitor, a torn-off sheet, restraints hanging loose
        S.monitor(f"Mon{i}", (x + 0.0, wy - sgn * 0.05, 1.75), facing, 0.62, 0.42, screen=M["blank_screen"], stand=False)
        for dx in (-0.46, 0.46):
            box(f"Bed{i}_strap{dx}", (x + dx, by, 0.45), (0.03, 0.06, 0.3), S.mat_basic("Strap", (0.08, 0.06, 0.05), 0.7))
        S.curve_tube(f"Rail{i}", [(x - 1.05, wy, 2.6), (x - 1.05, wy - sgn * 2.1, 2.6)], 0.012, M["steel"])
        return
    # patient monitor on the wall above the head
    S.monitor(f"Mon{i}", (x + 0.0, wy - sgn * 0.05, 1.75), facing, 0.62, 0.42, anchor_id=f"ecg_{i}", stand=False)
    box(f"BedPlate{i}", (x - 0.65, wy - sgn * 0.02, 1.75), (0.3, 0.02, 0.3) if facing in ("-y", "+y") else (0.02, 0.3, 0.3), M["white_paint"])
    text(f"BedNo{i}", str(i), (x - 0.65, wy - sgn * 0.035, 1.75), facing, 0.22, M["txt_black"])
    # IV stand
    cyl(f"IV{i}", (x + 0.7, by + sgn * 0.6, 1.0), 0.015, 2.0, M["steel"])
    box(f"IVbag{i}", (x + 0.7, by + sgn * 0.6, 1.85), (0.12, 0.04, 0.2), S.mat_liquid(f"IVLiq{i}", (0.8, 0.85, 0.3) if i != 3 else (0.6, 0.02, 0.02), 0.3), 0.02)
    S.hotspot(f"bed_{i}", (x, wy - sgn * 0.08, 1.75))
    # privacy curtain between beds
    S.curve_tube(f"Rail{i}", [(x - 1.05, wy, 2.6), (x - 1.05, wy - sgn * 2.1, 2.6)], 0.012, M["steel"])


bed(1, -3.6, 0, "-y")
bed(2, -0.4, 0, "-y")
bed(3, -3.6, 0, "+y")
bed(4, -0.4, 0, "+y")
bed(5, 3.2, 0, "-y", clue=False)
bed(6, 3.2, 0, "+y", clue=False)
for i, (x, y) in enumerate(((-4.65, RY - 1.1), (-0.65 + 1.4, -RY + 1.1), (2.15, RY - 1.1))):
    box(f"Curtain_{i}", (x, y, 1.6), (0.03, 2.0, 1.95), M_CURT, 0.02)
# the far end: an overturned crash cart, a patient who got up, one who never will
box("CrashCart", (4.6, 1.4, 0.18), (0.55, 0.9, 0.36), S.mat_grimy("Cart", (0.6, 0.12, 0.1), 0.5, 0.2, 0.5), 0.02, rot=(PI / 2, 0, 0.4))
S.zombie("WardWalker", (5.3, -1.6), face=(0.0, 0.3), pose="reaching", clothes="scrubs", gender="female")
S.zombie("Bed6Body", (3.2, -RY + 1.3), rotz=PI / 2, pose="dead", clothes="scrubs", lie=True)
S.blood_pool("FarPool", 3.6, -1.6, 0.9, 0.5, 0.8)
S.blood_smear("FarSmear", (5.2, RY - 0.05, 1.1), "-y", 0.7, 0.4)

# ══ PHARMACY (east annex): staging chart + ARC-7 dispensary ═══════════════
PX, PY, PRX, PRY = RX + 0.1 + 2.0, 0.0, 2.0, 2.2
S.annex("Pharmacy", (PX, PY), PRX, PRY, 3.0, "W", wall=S.mat_wall((0.6, 0.62, 0.6), (0.2, 0.35, 0.4)), floor=MFLOOR, beams=False)
S.light_panel("PharmPanel", PX + 0.8, PY + 0.7, 2.98, 0.5, color=(0.75, 1.0, 1.0))
box("ChartFrame", (PX + 0.3, PY + PRY - 0.03, 1.65), (1.5, 0.03, 1.2), M["steel"])
S.anchor("chart", (PX + 0.3, PY + PRY - 0.05, 1.65), "-y", 1.4, 1.1, backing=M["white_paint"])
text("ChartTitle", "CHRYSALIS STAGING", (PX + 0.3, PY + PRY - 0.05, 2.4), "-y", 0.11, M["txt_white"])
S.hotspot("chart", (PX + 0.3, PY + PRY - 0.08, 1.65))
box("Dispensary", (PX + PRX - 0.35, PY - 0.3, 0.6), (0.6, 1.2, 1.2), M["white_paint"], 0.02)
box("DispTop", (PX + PRX - 0.4, PY - 0.3, 1.22), (0.55, 1.1, 0.04), M["steel"])
box("DispScreen", (PX + PRX - 0.66, PY - 0.3, 0.95), (0.01, 0.5, 0.3), M["screen_cyan"])
text("DispLabel", "ARC-7 DOSE DISPENSARY", (PX + PRX - 0.67, PY - 0.3, 0.6), "-x", 0.055, M["cyan_txt"], extrude=0.0)
for k in range(4):
    cyl(f"Dose{k}", (PX + PRX - 0.4, PY - 0.65 + k * 0.23, 1.32), 0.035, 0.16, S.mat_liquid(f"DoseLiq{k}", (0.2, 0.9, 1.0), 2.0), verts=12)
S.hotspot("dispensary", (PX + PRX - 0.68, PY - 0.3, 0.95))
S.point_light("DispGlow", (PX + PRX - 1.0, PY - 0.3, 1.2), 8, (0.3, 0.9, 1.0), 0.2)
# drug shelves on the south wall, ransacked
M_PILL = [S.mat_basic(f"Pill{i}", c, 0.4) for i, c in enumerate(((0.9, 0.9, 0.85), (0.8, 0.3, 0.2), (0.25, 0.5, 0.9), (0.9, 0.75, 0.2)))]
for lvl in range(4):
    box(f"PharmShelf_{lvl}", (PX - 0.1, PY - PRY + 0.25, 0.4 + lvl * 0.5), (2.6, 0.4, 0.03), M["steel"])
    for k in range(12):
        if rnd.random() < 0.6:
            box(f"PillBox_{lvl}_{k}", (PX - 1.25 + k * 0.21, PY - PRY + 0.25, 0.49 + lvl * 0.5), (0.14, 0.2, 0.16), M_PILL[(k + lvl) % 4], 0.004)
for k in range(14):
    box(f"FloorPills_{k}", (PX + rnd.uniform(-1.4, 1.2), PY + rnd.uniform(-1.6, 0.6), 0.01), (0.14, 0.2, 0.06), M_PILL[k % 4], rot=(0, 0, rnd.uniform(0, 3)))
box("PharmGrille", (PX - PRX + 0.15, PY + 1.3, 1.6), (0.04, 1.2, 1.4), M["darkmetal"])
S.zombie("Pharmacist", (PX - 0.6, PY + 1.2), face=(PX - 1.8, PY - 0.2), pose="feeding", clothes="labcoat")
S.zombie("PharmVictim", (PX - 1.2, PY + 1.35), rotz=0.3, pose="dead", clothes="guard", lie=True)
S.blood_pool("PharmPool", PX - 0.9, PY + 1.2, 0.9, 0.5, 0.2)
text("PharmSign", "PHARMACY · CONTROLLED", (PX - PRX + 0.15, PY - 1.0, 2.55), "+x", 0.1, M["cyan_txt"], extrude=0.0)

# ══ MORGUE (west annex): the night-rounds board, body drawers ═══════════
GX, GY, GRX, GRY = -RX - 0.1 - 2.0, 0.0, 2.0, 2.4
S.annex("Morgue", (GX, GY), GRX, GRY, 3.0, "E", wall=S.mat_wall((0.4, 0.44, 0.46), (0.18, 0.22, 0.24)),
        floor=S.mat_floor(0.5, (0.09, 0.1, 0.11), 0.7), beams=False)
S.light_panel("MorguePanel", GX - 1.0, GY - 0.9, 2.98, 0.25, color=(0.7, 0.85, 1.0))
box("Board", (GX - GRX + 0.03, 0.0, 1.6), (0.03, 1.6, 1.0), S.mat_basic("Whiteboard", (0.7, 0.72, 0.72), 0.3))
S.anchor("rounds", (GX - GRX + 0.05, 0.0, 1.6), "+x", 1.5, 0.92)
text("BoardTitle", "TRIAGE · NIGHT ROUNDS", (GX - GRX + 0.05, 0.0, 2.25), "+x", 0.11, M["txt_white"])
S.hotspot("rounds", (GX - GRX + 0.08, 0.0, 1.6))
S.emergency_beacon("Beacon", (GX - GRX + 0.06, 1.6, 2.6), "+x", 240)
# a wall of body drawers (north), one hanging open with something crawling out
M_DRAW = S.mat_grimy("Drawer", (0.55, 0.57, 0.58), 0.3, 0.9, 0.5)
for r in range(3):
    for c in range(4):
        dz = 0.5 + r * 0.75
        dx = GX - 1.2 + c * 0.8
        out = 0.7 if (r, c) == (0, 2) else 0.0
        box(f"Drawer_{r}{c}", (dx, GY + GRY - 0.06 - out / 2, dz), (0.72, 0.06 + out, 0.66), M_DRAW, 0.01)
        box(f"DrawerH_{r}{c}", (dx, GY + GRY - 0.12 - out, dz + 0.2), (0.25, 0.03, 0.04), M["steel"])
        box(f"DrawerTag_{r}{c}", (dx, GY + GRY - 0.1 - out, dz - 0.1), (0.14, 0.005, 0.08), M["paper"])
S.zombie("DrawerCrawler", (GX + 0.4, GY + GRY - 1.1), rotz=PI + 0.2, pose="dead", clothes="scrubs", lie=True)
S.zombie("MorgueWalker", (GX + 1.2, GY - 1.6), face=(GX - 0.5, GY + 0.4), pose="shamble", clothes="tech")
S.sphere("BodyBag", (GX - 0.3, GY - 1.5, 0.82), 0.35, S.mat_basic("BagMat", (0.02, 0.02, 0.025), 0.35), (2.4, 0.9, 0.5))
box("Gurney", (GX - 0.3, GY - 1.5, 0.6), (2.0, 0.7, 0.06), M["steel"], 0.01)
for dx in (-0.9, 0.9):
    for dy in (-0.3, 0.3):
        box(f"GurneyLeg_{dx}_{dy}", (GX - 0.3 + dx, GY - 1.5 + dy, 0.3), (0.04, 0.04, 0.6), M["steel"])
S.blood_pool("MorguePool", GX + 0.3, GY + 0.9, 0.8, 0.5, 0.9)
S.point_light("MorgueBlue", (GX + 0.2, GY, 2.5), 40, (0.5, 0.75, 1.0), 0.3)
text("MorgueSign", "MORGUE · COLD ROOM", (GX + GRX - 0.15, GY - 1.7, 2.55), "-x", 0.1, M["txt_white"], extrude=0.0)

# ── ward dressing ────────────────────────────────────────────────────────
cyl("SurgLampArm", (-2.0, 0.0, RZ - 0.3), 0.02, 0.6, M["steel"])
S.spot_light("ExamLamp", (-3.6, 1.5, 2.7), (-3.6, 2.4, 0.7), 450, (0.95, 1.0, 1.0), angle=40, blend=0.5)
S.spot_light("RedSweep", (-RX + 0.4, 1.6, 2.6), (2.0, -1.0, 0.0), 800, (1.0, 0.05, 0.03), angle=35, blend=0.7)
S.emergency_beacon("WardBeacon", (RX - 0.06, -2.4, 2.6), "-x", 200)

S.blood_pool("Pool", -2.4, 0.6, 0.7, 0.4, 0.3)
S.blood_pool("Pool2", 0.8, -1.6, 0.5, 0.3, 1.2)
S.blood_pool("Drag", 1.6, 0.2, 0.18, 1.3, 1.8)
S.blood_smear("WallSmear", (0.8, -RY + 0.05, 1.2), "+y", 0.6, 0.08)
S.papers(24, RX, RY, avoid=[(-2.0, 0.0), (2.4, 0.0)], seed=4)
for i in range(6):
    cyl(f"Syringe{i}", (rnd.uniform(-5, 5), rnd.uniform(-1, 1), 0.01), 0.01, 0.14, M["glass"], rot=(PI / 2, 0, rnd.uniform(0, 3)))
S.floor_strips(RX, RY)

S.finish({
    "ward": (-2.0, 0.0, 1.6, "The ward"),
    "far": (2.4, 0.2, 1.6, "Far end"),
    "pharmacy": (PX - 0.6, PY - 0.5, 1.6, "Pharmacy"),
    "morgue": (GX + 0.7, GY + 0.1, 1.6, "Morgue"),
}, haze=0.03, haze_color=(0.85, 0.95, 0.95))
