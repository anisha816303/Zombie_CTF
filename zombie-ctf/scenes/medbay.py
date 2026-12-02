"""Round 4 · MedBay. Run: blender -b -P scenes/medbay.py -- [--preview]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 4.8, 3.6, 3.2
S.begin("medbay", (RX, RY, RZ))
S.shell(RX, RY, RZ, wall=S.mat_wall((0.55, 0.58, 0.56), (0.25, 0.4, 0.38)), floor=S.mat_floor(0.4, (0.13, 0.14, 0.14), 0.58))
rnd = random.Random(41)

for (x, y, p) in [(-2.6, 0, 0.6), (0, 0, 0.0), (2.6, 0, 0.45)]:
    S.light_panel(f"Panel_{x}", x, y, RZ - 0.02, p, w=1.2, d=0.6, color=(0.85, 1.0, 0.95))

M_MATT = S.mat_grimy("Mattress", (0.5, 0.55, 0.55), 0.8, 0.0, 0.35, 6, False)
M_CURT = S.mat_grimy("Curtain", (0.25, 0.42, 0.4), 0.9, 0.0, 0.4, 6, False)


def bed(i, x, y, facing):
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


bed(1, -2.0, 0, "-y")
bed(2, 2.0, 0, "-y")
bed(3, -2.0, 0, "+y")
bed(4, 2.0, 0, "+y")
for i, (x, y) in enumerate(((-3.05, RY - 1.1), (0.95, -RY + 1.1))):
    box(f"Curtain_{i}", (x, y, 1.6), (0.03, 2.0, 1.95), M_CURT, 0.02)

# ── EAST: Chrysalis staging chart + dispensary console (answer) ─────────
box("ChartFrame", (RX - 0.03, -0.9, 1.65), (0.03, 1.5, 1.2), M["steel"])
S.anchor("chart", (RX - 0.05, -0.9, 1.65), "-x", 1.4, 1.1, backing=M["white_paint"])
text("ChartTitle", "CHRYSALIS STAGING", (RX - 0.05, -0.9, 2.4), "-x", 0.11, M["txt_white"])
S.hotspot("chart", (RX - 0.08, -0.9, 1.65))
box("Dispensary", (RX - 0.35, 1.2, 0.6), (0.6, 1.2, 1.2), M["white_paint"], 0.02)
box("DispTop", (RX - 0.4, 1.2, 1.22), (0.55, 1.1, 0.04), M["steel"])
box("DispScreen", (RX - 0.66, 1.2, 0.95), (0.01, 0.5, 0.3), M["screen_cyan"])
text("DispLabel", "ARC-7 DOSE DISPENSARY", (RX - 0.67, 1.2, 0.6), "-x", 0.055, M["cyan_txt"], extrude=0.0)
for k in range(4):
    cyl(f"Dose{k}", (RX - 0.4, 0.85 + k * 0.23, 1.32), 0.035, 0.16, S.mat_liquid(f"DoseLiq{k}", (0.2, 0.9, 1.0), 2.0), verts=12)
S.hotspot("dispensary", (RX - 0.68, 1.2, 0.95))
S.point_light("DispGlow", (RX - 1.0, 1.2, 1.2), 8, (0.3, 0.9, 1.0), 0.2)

# ── WEST: triage board, body bag, surgical lamp, beacon ─────────────────
box("Board", (-RX + 0.03, 0.0, 1.6), (0.03, 1.6, 1.0), S.mat_basic("Whiteboard", (0.7, 0.72, 0.72), 0.3))
S.anchor("rounds", (-RX + 0.05, 0.0, 1.6), "+x", 1.5, 0.92)
text("BoardTitle", "TRIAGE · NIGHT ROUNDS", (-RX + 0.05, 0.0, 2.25), "+x", 0.11, M["txt_white"])
S.hotspot("rounds", (-RX + 0.08, 0.0, 1.6))
S.emergency_beacon("Beacon", (-RX + 0.06, 1.6, 2.6), "+x", 240)
S.sphere("BodyBag", (-3.5, -1.2, 0.18), 0.35, S.mat_basic("BagMat", (0.02, 0.02, 0.025), 0.35), (2.4, 0.9, 0.5))
cyl("SurgLampArm", (0.0, 0.0, RZ - 0.3), 0.02, 0.6, M["steel"])
S.spot_light("ExamLamp", (-2.0, 1.5, 2.7), (-2.0, 2.4, 0.7), 450, (0.95, 1.0, 1.0), angle=40, blend=0.5)
S.spot_light("RedSweep", (-RX + 0.4, 1.6, 2.6), (2.0, -1.0, 0.0), 800, (1.0, 0.05, 0.03), angle=35, blend=0.7)

S.blood_pool("Pool", -0.8, 0.6, 0.7, 0.4, 0.3)
S.blood_pool("Pool2", 2.6, -1.6, 0.5, 0.3, 1.2)
S.blood_pool("Drag", 1.2, 0.2, 0.18, 1.3, 1.8)
S.blood_smear("WallSmear", (2.6, -RY + 0.05, 1.2), "+y", 0.6, 0.08)
S.papers(18, RX, RY, avoid=[(0, 0)], seed=4)
for i in range(4):
    cyl(f"Syringe{i}", (rnd.uniform(-3, 3), rnd.uniform(-1, 1), 0.01), 0.01, 0.14, M["glass"], rot=(PI / 2, 0, rnd.uniform(0, 3)))
S.floor_strips(RX, RY)

S.finish({"main": (0.0, 0.0, 1.6)}, haze=0.03, haze_color=(0.85, 0.95, 0.95))
