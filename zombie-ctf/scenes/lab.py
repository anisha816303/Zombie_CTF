"""Round 1 · Dr. Marsh's Lab (Chrysalis Wing). Run: blender -b -P scenes/lab.py -- [--preview]
Four viewpoints: the lab floor, the vial rack, Marsh's office (west, her recorder) and the cryo vault (north-east)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 4.6, 3.6, 3.3
S.begin("lab", (RX, RY, RZ))
WALL = S.mat_wall((0.42, 0.45, 0.44), (0.2, 0.32, 0.3))
# doorways: west wall → office, east wall (north end) → cryo vault
S.shell(RX, RY, RZ, wall=WALL, gaps={"W": [(RY - 0.15, RY + 1.15)], "E": [(RY + 2.0, RY + 3.2)]})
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

# lab bench left of the rack + clutter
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

SX, SY = 3.3, -2.7
box("SynthBody", (SX, SY, 0.55), (1.3, 0.8, 1.1), M["darkmetal"], 0.02)
box("SynthTop", (SX, SY + 0.05, 1.12), (1.3, 0.75, 0.05), M["steel"], 0.01).rotation_euler = (-0.35, 0, 0)
box("SynthScreen", (SX, SY + 0.12, 1.16), (0.6, 0.02, 0.32), M["screen_green"])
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
    S.zombie(f"TankSubject_{i}", (tx, ty, 0.45), face=(0, 0), pose="shamble" if i == 0 else "reaching", gender="female" if i else "male",
             clothes="scrubs", scale=0.88)
    S.point_light(f"TankLight_{i}", (tx, ty, 0.45), 22, (0.2, 1.0, 0.5), 0.3)
    for k in range(3):
        S.pipe_run(f"TankPipe_{i}_{k}", [(tx - 0.3 + k * 0.3, ty, 2.9), (tx - 0.3 + k * 0.3, ty, RZ)], 0.03, M["steel"], joints=False)
text("TankSign", "SUBJECT 07 · SUBJECT 11", (-0.3, -RY + 0.02, 2.95), "+y", 0.11, M["txt_white"])
S.blood_pool("TankLeak", 0.2, -RY + 1.6, 0.9, 0.5, 0.4, z=0.004, mat=S.mat_liquid("Leak", (0.05, 0.35, 0.15), 0.25))
S.hotspot("tank", (0.6, -RY + 1.2, 1.6))

# ── WEST (main room): fume hood, beacon, crates ─────────────────────────
S.emergency_beacon("Beacon", (-RX + 0.06, -1.6, 2.5), "+x")
text("Breach", "CONTAINMENT BREACH", (-RX + 0.02, -1.6, 2.15), "+x", 0.16, M["red_txt"], extrude=0.0)
box("Hood", (-RX + 0.45, -2.6, 1.6), (0.85, 1.3, 1.4), M["white_paint"], 0.02)
box("HoodGlass", (-RX + 0.88, -2.6, 1.45), (0.01, 1.2, 0.8), M["frosted"])
S.point_light("HoodLamp", (-RX + 0.45, -2.6, 2.1), 8, (0.9, 0.95, 1.0), 0.2)
text("OfficeSign", "DR. E. MARSH · OFFICE", (-RX + 0.02, 0.5, 2.62), "+x", 0.11, M["txt_white"])

# ── outbreak dressing (main) ────────────────────────────────────────────
S.blood_pool("Pool1", -1.9, -0.9, 0.8, 0.35, 0.5)
S.blood_pool("Trail1", -3.2, 0.5, 1.4, 0.25, 0.05)   # drag marks into the office
S.blood_pool("Trail2", 1.0, -1.4, 0.25, 1.2, 0.9)
S.zombie("DeadTech", (-2.9, -2.4), rotz=2.2, pose="dead", clothes="labcoat", lie=True)
S.skull("FloorSkull", (2.1, 0.9, 0.07), (0.4, 0.1, 2.0), 0.95)
S.papers(30, RX, RY, avoid=[(-0.6, -0.5), (1.4, 1.5)], seed=5)
S.floor_strips(RX, RY)
S.cables("CableN", (-RX + 0.2, RY - 0.2, 3.0), (RX - 0.2, RY - 0.3, 3.0), sag=0.3, n=3, seed=2)
S.barrel("Barrel1", (2.2, -3.05), M["barrel_blue"])
S.barrel("Barrel2", (1.6, -3.15), M["barrel"], tipped=True)
S.crate("Crate1", (-3.9, -0.9), 0.7, 0.3)
S.crate("Crate2", (-3.9, -0.9, 0.95), 0.5, 0.9)
S.pipe_run("PipeE", [(RX - 0.15, RY - 0.2, 2.9), (RX - 0.15, -RY + 0.2, 2.9)], 0.06, M["rust"])
S.pipe_run("PipeE2", [(RX - 0.28, RY - 0.2, 2.75), (RX - 0.28, -RY + 0.2, 2.75)], 0.04, M["metal"])
box("Duct", (-0.5, -1.0, RZ - 0.32), (7.5, 0.6, 0.4), M["metal"], 0.01)
for i in range(6):
    box(f"DuctRib_{i}", (-3.8 + i * 1.3, -1.0, RZ - 0.32), (0.05, 0.64, 0.44), M["darkmetal"])
S.spot_light("RedSweep", (-RX + 0.4, -1.6, 2.6), (1.5, 1.2, 0.0), 900, (1.0, 0.06, 0.03), angle=35, blend=0.6)
S.spot_light("WBSpot", (RX - 1.6, 0.2, RZ - 0.2), (RX, 0.2, 1.4), 300, (0.85, 0.95, 1.0), angle=50, blend=0.7)

# ══ MARSH'S OFFICE (west annex) ═══════════════════════════════════════════
OX, OY, ORX, ORY = -RX - 0.1 - 2.0, 0.5, 2.0, 2.0
S.annex("Office", (OX, OY), ORX, ORY, 3.0, "E", wall=S.mat_wall((0.36, 0.33, 0.28), (0.22, 0.2, 0.16)),
        floor=S.mat_floor(0.5, (0.12, 0.09, 0.07), 0.7), beams=False)
S.light_panel("OfficePanel", OX - 0.9, OY + 1.0, 2.98, 0.35, color=(1.0, 0.85, 0.6))
# desk against the north wall with her monitor + recorder (Listener)
S.desk("MarshDesk", (OX + 0.2, OY + ORY - 0.55), 1.8, 0.8)
S.monitor("MarshMon", (OX + 0.0, OY + ORY - 0.25, 1.15), "-y", 0.55, 0.34, screen=M["screen_cyan"])
text("MarshMonTxt", "CHRYSALIS\nBATCH LOG", (OX + 0.0, OY + ORY - 0.22, 1.16), "-y", 0.05, M["cyan_txt"], extrude=0.0)
box("Recorder", (OX + 0.6, OY + ORY - 0.7, 0.8), (0.22, 0.14, 0.05), M["darkmetal"], 0.006)
box("RecorderLED", (OX + 0.68, OY + ORY - 0.77, 0.83), (0.015, 0.006, 0.006), M["led_red"])
S.point_light("RecorderGlow", (OX + 0.6, OY + ORY - 0.9, 0.95), 0.8, (1, 0.05, 0.02))
S.hotspot("recorder", (OX + 0.6, OY + ORY - 0.7, 0.83))
cyl("DeskLampPole", (OX - 0.55, OY + ORY - 0.4, 0.98), 0.012, 0.4, M["steel"])
S.sphere("DeskLampShade", (OX - 0.5, OY + ORY - 0.45, 1.2), 0.09, S.mat_basic("LampShade", (0.05, 0.25, 0.08), 0.4), (1, 1, 0.6))
S.point_light("DeskLamp", (OX - 0.48, OY + ORY - 0.5, 1.05), 18, (1.0, 0.78, 0.45), 0.1)
for i in range(6):
    box(f"DeskPaper_{i}", (OX + random.uniform(-0.6, 0.5), OY + ORY - 0.55 + random.uniform(-0.25, 0.2), 0.79), (0.21, 0.29, 0.002), M["paper"], rot=(0, 0, random.uniform(0, 3)))
S.chair("MarshChair", (OX + 0.9, OY + 0.7), rotz=PI + 0.6, fallen=True)
# corkboard on the west wall: red string, photos, her name
box("Cork", (OX - ORX + 0.03, OY, 1.7), (0.03, 2.0, 1.0), M["cork"])
for i in range(9):
    box(f"CorkNote_{i}", (OX - ORX + 0.05, OY - 0.75 + (i % 5) * 0.37, 1.45 + (i // 5) * 0.45), (0.005, 0.24, 0.18), M["paper"], rot=(random.uniform(-0.1, 0.1), 0, 0))
S.cables("RedString", (OX - ORX + 0.06, OY - 0.7, 1.9), (OX - ORX + 0.06, OY + 0.8, 1.6), sag=0.05, n=2, seed=9)
text("MarshName", "DR. E. MARSH", (OX - ORX + 0.05, OY, 2.35), "+x", 0.12, M["txt_white"])
S.hotspot("corkboard", (OX - ORX + 0.08, OY, 1.7))
# bookshelf on the south wall
S.bookshelf("Shelf", (OX - 0.4, OY - ORY + 0.22), 1.8, "+y", seed=4)
S.skull("ShelfSkull", (OX + 0.3, OY - ORY + 0.24, 1.66), (0, 0, 0.6), 1.0)
# the night guard who came looking for her
S.zombie("OfficeGuard", (OX - ORX + 0.45, OY + ORY - 0.5), face=(OX + 0.5, OY - 0.5), pose="slumped", clothes="guard")
S.blood_pool("OfficePool", OX - ORX + 0.8, OY + ORY - 0.9, 0.7, 0.45, 0.6)
S.blood_smear("OfficeSmear", (OX - ORX + 0.04, OY + 1.3, 0.9), "+x", 0.5, 0.8)
S.papers(16, ORX, ORY, avoid=[(OX + 0.3, OY - 0.3)], seed=21, clear=0.6, center=(OX, OY))
S.point_light("OfficeRed", (OX + 1.2, OY - 1.2, 2.6), 60, (1.0, 0.1, 0.05), 0.2)

# ══ CRYO VAULT (east annex, north end) ════════════════════════════════════
VXc, VYc, VRX, VRY = RX + 0.1 + 2.0, 1.95, 2.0, 1.6
S.annex("Vault", (VXc, VYc), VRX, VRY, 3.0, "W", wall=S.mat_wall((0.5, 0.56, 0.6), (0.3, 0.36, 0.42)),
        floor=S.mat_floor(0.5, (0.14, 0.16, 0.18), 0.4), beams=False)
S.light_panel("VaultPanel", VXc + 0.6, VYc + 0.6, 2.98, 0.4, color=(0.6, 0.85, 1.0))
# cryo freezers along the east wall
for i in range(3):
    fy = VYc - 1.1 + i * 1.05
    box(f"Freezer_{i}", (VXc + VRX - 0.4, fy, 1.0), (0.7, 0.9, 2.0), M["white_paint"], 0.02)
    box(f"FreezerWin_{i}", (VXc + VRX - 0.76, fy, 1.35), (0.01, 0.5, 0.7), M["frosted"])
    box(f"FreezerLED_{i}", (VXc + VRX - 0.76, fy + 0.32, 1.85), (0.01, 0.05, 0.03), M["led_blue"] if i != 1 else M["led_red"])
    S.point_light(f"FreezerGlow_{i}", (VXc + VRX - 1.0, fy, 1.35), 6, (0.4, 0.75, 1.0), 0.25)
# containment cell on the north wall: glass front, a test subject inside, hammering at it
CX0 = VXc - 0.6
box("CellBack", (CX0, VYc + VRY - 0.05, 1.3), (1.6, 0.06, 2.6), M["darkmetal"])
box("CellGlass", (CX0, VYc + VRY - 0.95, 1.3), (1.6, 0.03, 2.4), S.mat_glass((0.85, 1.0, 0.95), 0.12))
for s_ in (-1, 1):
    box(f"CellPost{s_}", (CX0 + s_ * 0.82, VYc + VRY - 0.5, 1.3), (0.08, 0.95, 2.6), M["darkmetal"])
box("CellTop", (CX0, VYc + VRY - 0.5, 2.62), (1.72, 0.95, 0.1), M["darkmetal"])
S.zombie("CellSubject", (CX0 + 0.1, VYc + VRY - 0.6), face=(CX0, VYc - 2.0), pose="reaching", clothes="scrubs")
S.point_light("CellRed", (CX0, VYc + VRY - 0.4, 2.4), 45, (1.0, 0.07, 0.04), 0.2)
S.blood_smear("CellPrint1", (CX0 - 0.3, VYc + VRY - 0.97, 1.5), "-y", 0.12, 0.25)
S.blood_smear("CellPrint2", (CX0 + 0.25, VYc + VRY - 0.97, 1.35), "-y", 0.1, 0.3)
text("CellSign", "CELL 3 · SUBJECT 19 · DO NOT OPEN", (CX0, VYc + VRY - 0.99, 2.48), "-y", 0.07, M["red_txt"], extrude=0.0)
S.hotspot("cell", (CX0, VYc + VRY - 1.0, 1.5))
# a tech who didn't make it out
S.zombie("VaultFeeder", (VXc + 0.9, VYc - 1.1), face=(VXc + 0.2, VYc - 1.2), pose="feeding", gender="female", clothes="labcoat")
S.zombie("VaultVictim", (VXc + 0.15, VYc - 1.15), rotz=0.6, pose="dead", clothes="tech", lie=True)
S.blood_pool("VaultPool", VXc + 0.4, VYc - 1.1, 1.1, 0.7, 0.3)
text("VaultSign", "CRYO VAULT · -80°C", (VXc - VRX + 0.03 + 0.0, VYc - 1.0, 2.5), "+x", 0.12, M["cyan_txt"], extrude=0.0)

S.finish({
    "floor": (-0.6, -0.5, 1.6, "Lab floor"),
    "rack": (1.5, 1.6, 1.6, "Vial rack"),
    "office": (OX + 0.3, OY - 0.3, 1.6, "Marsh's office"),
    "vault": (VXc - 0.9, VYc - 0.4, 1.6, "Cryo vault"),
}, haze=0.03)
