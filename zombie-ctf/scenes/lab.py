"""Round 1 · Dr. Marsh's Lab (Chrysalis Wing). Run: blender -b -P scenes/lab.py -- [--preview]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 4.6, 3.6, 3.3
S.begin("lab", (RX, RY, RZ))
S.shell(RX, RY, RZ, wall=S.mat_wall((0.42, 0.45, 0.44), (0.2, 0.32, 0.3)))
random.seed(11)

# ceiling light panels (some dead, one flickery-dim)
for (x, y, p) in [(-2.6, -1.6, 0.0), (-2.6, 1.6, 0.6), (0, -1.6, 0.85), (0, 1.6, 0.3), (2.6, -1.6, 0.0), (2.6, 1.6, 0.9)]:
    S.light_panel(f"Panel_{x}_{y}", x, y, RZ - 0.02, p, color=(0.75, 0.95, 0.9))

# ── NORTH: wall vial rack A–D × 1–3 ─────────────────────────────────────
VX0, VZ0, DX, DZ = -0.5, 1.0, 0.36, 0.34
box("RackBack", (VX0 + 1.5 * DX, RY - 0.12, VZ0 + DZ), (4 * DX + 0.4, 0.06, 3 * DZ + 0.45), M["darkmetal"], 0.01)
box("RackFrameTop", (VX0 + 1.5 * DX, RY - 0.25, VZ0 + 2.62 * DZ), (4 * DX + 0.4, 0.3, 0.04), M["steel"])
box("RackGlass", (VX0 + 1.5 * DX, RY - 0.4, VZ0 + DZ), (4 * DX + 0.36, 0.01, 3 * DZ + 0.4), S.mat_glass((0.9, 1, 0.95), 0.08))
liquids = [(0.2, 1.0, 0.4), (1.0, 0.25, 0.1), (0.2, 0.6, 1.0), (0.9, 0.85, 0.2), (0.7, 0.2, 1.0), (0.2, 1.0, 0.9)]
for r in range(3):
    z = VZ0 + (2 - r) * DZ
    box(f"RackShelf_{r}", (VX0 + 1.5 * DX, RY - 0.25, z - 0.13), (4 * DX + 0.36, 0.28, 0.02), M["steel"])
    text(f"RowNo_{r}", str(r + 1), (VX0 - 0.32, RY - 0.16, z), "-y", 0.11, M["txt_white"])
    for c in range(4):
        x = VX0 + c * DX
        lc = liquids[(r * 4 + c * 7) % len(liquids)]
        cyl(f"Vial_{r}{c}", (x, RY - 0.25, z + 0.02), 0.035, 0.2, S.mat_liquid(f"Liq{r}{c}", lc, 2.0), verts=16)
        cyl(f"VialCap_{r}{c}", (x, RY - 0.25, z + 0.135), 0.038, 0.03, M["darkmetal"], verts=16)
        S.anchor(f"vial_{'ABCD'[c]}{r + 1}", (x, RY - 0.404, z - 0.075), "-y", 0.14, 0.06,
                 backing=M["plate"], offset=0.004)
for c in range(4):
    text(f"ColL_{c}", "ABCD"[c], (VX0 + c * DX, RY - 0.16, VZ0 + 2 * DZ + 0.3), "-y", 0.11, M["txt_white"])
S.point_light("RackGlow", (VX0 + 1.5 * DX, RY - 0.6, VZ0 + DZ), 12, (0.4, 1.0, 0.7), 0.3)
text("RackSign", "ARC-7 PRECURSOR STOCK", (VX0 + 1.5 * DX, RY - 0.06, 2.55), "-y", 0.12, M["green_txt"], extrude=0.0)
S.hotspot("rack", (VX0 + 1.5 * DX, RY - 0.42, VZ0 + DZ))

# lab bench under the rack's left side + clutter
box("BenchN", (-2.8, RY - 0.4, 0.9), (2.2, 0.75, 0.06), M["white_paint"], 0.01)
box("BenchNBody", (-2.8, RY - 0.4, 0.45), (2.15, 0.7, 0.86), M["teal_paint"], 0.01)
cyl("Centrifuge", (-3.3, RY - 0.4, 1.05), 0.2, 0.25, M["white_paint"])
cyl("CentrifugeLid", (-3.3, RY - 0.4, 1.19), 0.18, 0.03, M["glass"])
box("Microscope", (-2.5, RY - 0.35, 1.08), (0.15, 0.25, 0.3), M["darkmetal"], 0.02)
for i in range(5):
    cyl(f"Beaker_{i}", (-2.1 + i * 0.13, RY - 0.55, 0.99), 0.04, 0.12, M["glass"], verts=16)
box("BrokenFlask", (-1.7, RY - 1.2, 0.01), (0.12, 0.06, 0.01), M["glass"])
S.blood_pool("BenchSpill", -2.4, RY - 0.9, 0.5, 0.3, 0.3)

# ── EAST: whiteboard + synthesizer (answer) ─────────────────────────────
box("WBFrame", (RX - 0.03, 0.2, 1.62), (0.04, 2.36, 1.3), M["steel"], 0.005)
S.anchor("whiteboard", (RX - 0.05, 0.2, 1.62), "-x", 2.24, 1.18, backing=S.mat_basic("WB", (0.75, 0.78, 0.78), 0.25))
box("WBTray", (RX - 0.1, 0.2, 0.95), (0.08, 2.0, 0.03), M["steel"])
text("WBTitle", "BATCH INDEX", (RX - 0.06, 0.2, 2.42), "-x", 0.13, M["txt_black"])
S.hotspot("whiteboard", (RX - 0.08, 0.2, 1.62))
S.blood_smear("WBSmear", (RX - 0.072, -0.7, 1.35), "-x", 0.07, 0.5)

# synthesizer console (south-east corner)
SX, SY = 3.3, -2.7
box("SynthBody", (SX, SY, 0.55), (1.3, 0.8, 1.1), M["darkmetal"], 0.02)
box("SynthTop", (SX, SY + 0.05, 1.12), (1.3, 0.75, 0.05), M["steel"], 0.01).rotation_euler = (-0.35, 0, 0)
box("SynthScreen", (SX, SY + 0.12, 1.16), (0.6, 0.02, 0.32), M["screen_green"]).rotation_euler = (-0.35 - PI / 2 + PI / 2, 0, 0)
cyl("SynthChamber", (SX + 0.35, SY - 0.15, 1.45), 0.16, 0.6, M["glass"])
cyl("SynthCore", (SX + 0.35, SY - 0.15, 1.45), 0.08, 0.5, S.mat_liquid("SynthLiq", (0.1, 1.0, 0.5), 5.0))
text("SynthLabel", "ARC-7 SYNTHESIZER", (SX, SY + 0.41, 0.85), "+y", 0.08, M["green_txt"], extrude=0.0)
S.point_light("SynthGlow", (SX, SY + 0.6, 1.4), 15, (0.2, 1.0, 0.5), 0.2)
S.hotspot("synth", (SX, SY + 0.15, 1.2))

# ── SOUTH: specimen tanks ───────────────────────────────────────────────
for i, tx in enumerate((-1.2, 0.6)):
    ty = -RY + 0.75
    cyl(f"TankBase_{i}", (tx, ty, 0.2), 0.62, 0.4, M["darkmetal"])
    cyl(f"TankTop_{i}", (tx, ty, 2.75), 0.62, 0.3, M["darkmetal"])
    cyl(f"TankGlass_{i}", (tx, ty, 1.47), 0.56, 2.25, M["glass"], verts=48)
    cyl(f"TankLiquid_{i}", (tx, ty, 1.4), 0.53, 2.0, S.mat_liquid(f"TankLiq{i}", (0.08, 0.6, 0.3), 0.3), verts=48)
    # dark curled silhouette inside
    S.sphere(f"Specimen_{i}", (tx, ty, 1.5 + i * 0.1), 0.28, S.mat_basic(f"Spec{i}", (0.02, 0.03, 0.02), 0.6), (0.8, 0.7, 1.4))
    S.sphere(f"SpecimenHead_{i}", (tx + 0.05, ty, 1.95 + i * 0.1), 0.14, S.mat_basic(f"SpecH{i}", (0.02, 0.03, 0.02), 0.6))
    S.point_light(f"TankLight_{i}", (tx, ty, 0.45), 22, (0.2, 1.0, 0.5), 0.3)
    for k in range(3):
        S.pipe_run(f"TankPipe_{i}_{k}", [(tx - 0.3 + k * 0.3, ty, 2.9), (tx - 0.3 + k * 0.3, ty, RZ)], 0.03, M["steel"], joints=False)
text("TankSign", "SUBJECT 07 · SUBJECT 11", (-0.3, -RY + 0.02, 2.95), "+y", 0.11, M["txt_white"])
# cracked tank leak
S.blood_pool("TankLeak", 0.2, -RY + 1.6, 0.9, 0.5, 0.4, z=0.004, mat=S.mat_liquid("Leak", (0.05, 0.35, 0.15), 0.25))
S.hotspot("tank", (0.6, -RY + 1.2, 1.6))

# ── WEST: Marsh's desk, recorder, corkboard, beacon ─────────────────────
DXW = -RX + 0.6
S.desk("MarshDesk", (DXW, 0.9), 0.9, 2.0, rotz=0.0)
S.monitor("MarshMon", (DXW - 0.15, 0.9, 1.15), "+x", 0.55, 0.34, screen=M["screen_cyan"])
text("MarshMonTxt", "CHRYSALIS\nBATCH LOG", (DXW - 0.12, 0.9, 1.16), "+x", 0.05, M["cyan_txt"], extrude=0.0)
box("Recorder", (DXW + 0.15, 0.25, 0.8), (0.14, 0.22, 0.05), M["darkmetal"], 0.006)
box("RecorderLED", (DXW + 0.22, 0.17, 0.83), (0.006, 0.015, 0.006), M["led_red"])
S.point_light("RecorderGlow", (DXW + 0.3, 0.2, 0.9), 0.6, (1, 0.05, 0.02))
S.hotspot("recorder", (DXW + 0.15, 0.25, 0.83))
for i in range(4):
    box(f"DeskPaper_{i}", (DXW + random.uniform(-0.2, 0.25), 1.2 + random.uniform(-0.3, 0.4), 0.79), (0.21, 0.29, 0.002), M["paper"], rot=(0, 0, random.uniform(0, 3)))
S.chair("MarshChair", (DXW + 0.75, 1.3), rotz=PI + 0.6, fallen=True)
box("Cork", (-RX + 0.03, 0.9, 1.75), (0.03, 1.6, 0.9), M["cork"])
for i in range(7):
    box(f"CorkNote_{i}", (-RX + 0.05, 0.3 + (i % 4) * 0.38, 1.55 + (i // 4) * 0.4), (0.005, 0.24, 0.18), M["paper"], rot=(random.uniform(-0.1, 0.1), 0, 0))
text("MarshName", "DR. E. MARSH", (-RX + 0.05, 0.9, 2.35), "+x", 0.12, M["txt_white"])
S.emergency_beacon("Beacon", (-RX + 0.06, -1.6, 2.5), "+x")
text("Breach", "CONTAINMENT BREACH", (-RX + 0.02, -1.6, 2.15), "+x", 0.16, M["red_txt"], extrude=0.0)
# fume hood
box("Hood", (-RX + 0.45, -2.4, 1.6), (0.85, 1.3, 1.4), M["white_paint"], 0.02)
box("HoodGlass", (-RX + 0.88, -2.4, 1.45), (0.01, 1.2, 0.8), M["frosted"])
S.point_light("HoodLamp", (-RX + 0.45, -2.4, 2.1), 8, (0.9, 0.95, 1.0), 0.2)

# ── outbreak dressing ───────────────────────────────────────────────────
S.blood_pool("Pool1", -1.9, -0.5, 0.8, 0.35, 0.5)
S.blood_pool("Pool2", 2.2, 1.0, 0.4, 0.2, 2.0)
S.blood_pool("Trail1", 1.0, -1.4, 0.25, 1.2, 0.9)
S.papers(28, RX, RY, avoid=[(0, 0)], seed=5)
S.floor_strips(RX, RY)
S.cables("CableN", (-RX + 0.2, RY - 0.2, 3.0), (RX - 0.2, RY - 0.3, 3.0), sag=0.3, n=3, seed=2)
S.barrel("Barrel1", (3.9, 2.9), M["barrel_blue"])
S.barrel("Barrel2", (3.3, 3.05), M["barrel"])
S.crate("Crate1", (-3.9, -0.6), 0.7, 0.3)
S.crate("Crate2", (-3.9, -0.6, 0.95), 0.5, 0.9)

# wall pipes + ceiling duct
S.pipe_run("PipeE", [(RX - 0.15, RY - 0.2, 2.9), (RX - 0.15, -RY + 0.2, 2.9)], 0.06, M["rust"])
S.pipe_run("PipeE2", [(RX - 0.28, RY - 0.2, 2.75), (RX - 0.28, -RY + 0.2, 2.75)], 0.04, M["metal"])
box("Duct", (-0.5, -1.0, RZ - 0.32), (7.5, 0.6, 0.4), M["metal"], 0.01)
for i in range(6):
    box(f"DuctRib_{i}", (-3.8 + i * 1.3, -1.0, RZ - 0.32), (0.05, 0.64, 0.44), M["darkmetal"])
S.spot_light("RedSweep", (-RX + 0.4, -1.6, 2.6), (1.5, 1.2, 0.0), 900, (1.0, 0.06, 0.03), angle=35, blend=0.6)
S.spot_light("WBSpot", (RX - 1.6, 0.2, RZ - 0.2), (RX, 0.2, 1.4), 300, (0.85, 0.95, 1.0), angle=50, blend=0.7)

S.finish({"main": (0.0, 0.0, 1.6)}, haze=0.03)
