"""Round 3 · The Archives. Run: blender -b -P scenes/archives.py -- [--preview]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 4.8, 3.8, 3.2
S.begin("archives", (RX, RY, RZ))
S.shell(RX, RY, RZ, wall=S.mat_wall((0.3, 0.28, 0.24), (0.22, 0.2, 0.16)), floor=S.mat_floor(0.45, (0.08, 0.075, 0.07), 0.62))
rnd = random.Random(31)

S.light_panel("PanelA", -2.5, 0.0, RZ - 0.02, 0.4, color=(1.0, 0.9, 0.7))
S.light_panel("PanelB", 0.0, 1.8, RZ - 0.02, 0.35, color=(1.0, 0.9, 0.7))
S.light_panel("PanelC", 2.5, -1.8, RZ - 0.02, 0.3, color=(1.0, 0.9, 0.7))

M_CAB = S.mat_grimy("Cabinet", (0.25, 0.27, 0.22), 0.5, 0.6, 0.5)
M_BOX = S.mat_grimy("ArchiveBox", (0.4, 0.33, 0.22), 0.85, 0.0, 0.4)


def cabinet(name, x, y, facing, drawers=4, open_k=-1):
    sgn = -1 if facing == "-y" else 1
    box(name, (x, y, 0.7), (0.5, 0.65, 1.4), M_CAB, 0.01)
    for k in range(drawers):
        z = 0.2 + k * 0.33
        dy = 0.25 if k == open_k else 0.0
        box(f"{name}_d{k}", (x, y + sgn * (0.33 + dy), z), (0.44, 0.02, 0.28), M_CAB, 0.004)
        box(f"{name}_h{k}", (x, y + sgn * (0.35 + dy), z + 0.08), (0.12, 0.02, 0.02), M["steel"])
        box(f"{name}_l{k}", (x, y + sgn * (0.345 + dy), z + 0.02), (0.1, 0.004, 0.04), M["paper"])
        if k == open_k:
            for f in range(6):
                box(f"{name}_f{f}", (x - 0.15 + f * 0.06, y + sgn * (0.2 + dy), z + 0.12), (0.01, 0.4, 0.22), M["paper"])


# north + south walls: rows of cabinets and tall shelving with boxes
for i, x in enumerate((-3.9, -3.35, -2.8, 1.2, 1.75, 2.3)):
    cabinet(f"CabN_{i}", x, RY - 0.35, "-y", open_k=(1 if i == 2 else -1))
for i, x in enumerate((-1.0, -0.45, 2.4, 2.95, 3.5)):
    cabinet(f"CabS_{i}", x, -RY + 0.35, "+y", open_k=(3 if i == 3 else -1))
for sx, sy, fac in ((-1.3, RY - 0.3, "-y"), (-3.6, -RY + 0.3, "+y")):
    box(f"Shelf_{sx}", (sx, sy, 1.25), (1.5, 0.5, 0.04), M["darkmetal"])
    for lvl in range(5):
        box(f"ShelfBoard_{sx}_{lvl}", (sx, sy, 0.15 + lvl * 0.55), (1.5, 0.5, 0.03), M["darkmetal"])
        for b in range(4):
            if rnd.random() < 0.8:
                box(f"Box_{sx}_{lvl}_{b}", (sx - 0.55 + b * 0.37, sy, 0.32 + lvl * 0.55), (0.33, 0.42, 0.3), M_BOX, 0.01)
    for px in (sx - 0.74, sx + 0.74):
        box(f"ShelfPost_{px}", (px, sy, 1.4), (0.04, 0.5, 2.8), M["darkmetal"])
text("ArchSign", "RECORDS · RESTRICTED", (0.0, RY - 0.02, 2.75), "-y", 0.16, M["txt_white"])

# ── EAST: access-log terminal (CRT) ─────────────────────────────────────
S.desk("TermDesk", (RX - 0.55, 0.0), 0.9, 2.0)
box("CRT", (RX - 0.35, 0.0, 1.22), (0.55, 0.75, 0.62), S.mat_grimy("CRTBody", (0.55, 0.52, 0.45), 0.6, 0.0, 0.4), 0.04)
S.anchor("accesslog", (RX - 0.63, 0.0, 1.24), "-x", 0.62, 0.46, backing=M["blank_screen"], offset=0.003)
box("Keyboard", (RX - 0.85, 0.0, 0.8), (0.22, 0.6, 0.03), M["darkmetal"], 0.005)
S.point_light("CRTGlow", (RX - 1.1, 0.0, 1.3), 6, (0.3, 1.0, 0.5), 0.2)
S.hotspot("accesslog", (RX - 0.66, 0.0, 1.24))
S.hotspot("terminal", (RX - 0.86, 0.0, 0.84))
text("TermLabel", "ACCESS CONTROL ARCHIVE", (RX - 0.02, 0.0, 2.1), "-x", 0.13, M["green_txt"], extrude=0.0)
S.monitor("SideMon", (RX - 0.3, 1.25, 1.2), "-x", 0.45, 0.3, screen=M["screen_green"])
S.monitor("SideMon2", (RX - 0.3, -1.25, 1.2), "-x", 0.45, 0.3, screen=M["screen_amber"])
S.chair("TermChair", (RX - 1.45, 0.35), rotz=0.3)

# ── WEST: staff roster corkboard ────────────────────────────────────────
box("Cork", (-RX + 0.03, 0.0, 1.6), (0.03, 2.5, 1.35), M["cork"])
S.anchor("roster", (-RX + 0.05, 0.0, 1.6), "+x", 2.3, 1.2)
for i in range(10):
    yy = rnd.uniform(-1.15, 1.15); zz = rnd.choice((0.98, 2.22))
    box(f"Pin_{i}", (-RX + 0.06, yy, zz), (0.004, 0.2, 0.14), M["paper"], rot=(rnd.uniform(-0.2, 0.2), 0, 0))
text("RosterTitle", "STATION 7-B · SENIOR STAFF", (-RX + 0.05, 0.0, 2.45), "+x", 0.12, M["txt_white"])
S.hotspot("roster", (-RX + 0.08, 0.0, 1.6))
S.spot_light("RosterSpot", (-RX + 1.6, 0.0, RZ - 0.15), (-RX, 0.0, 1.5), 260, (1.0, 0.85, 0.6), angle=55, blend=0.6)
S.emergency_beacon("Beacon", (-RX + 0.06, 2.6, 2.6), "+x", 200)

# ── SOUTH-WEST: Marsh's note on a reading desk with banker's lamp ───────
S.desk("ReadDesk", (-2.2, -2.6), 1.4, 0.75)
box("Note", (-2.2, -2.55, 0.79), (0.24, 0.32, 0.003), M["paper"], rot=(0, 0, 0.3))
cyl("LampBase", (-2.75, -2.75, 0.8), 0.08, 0.03, M["steel"])
cyl("LampArm", (-2.75, -2.75, 0.95), 0.012, 0.3, M["steel"])
cyl("LampShade", (-2.65, -2.7, 1.1), 0.09, 0.28, S.mat_basic("LampShade", (0.05, 0.3, 0.12), 0.3, 0.2, (0.2, 1.0, 0.4), 0.4), rot=(0, PI / 2, 0.3))
S.point_light("LampLight", (-2.55, -2.65, 1.0), 25, (1.0, 0.85, 0.55), 0.05)
S.hotspot("note", (-2.2, -2.55, 0.82))
S.chair("ReadChair", (-2.2, -1.8), rotz=-PI / 2 + 0.4, fallen=False)

# paper storm + dressing
S.papers(70, RX, RY, avoid=[(0, 0)], seed=12, clear=1.0)
for i in range(6):
    box(f"FloorFolder_{i}", (rnd.uniform(-3.5, 3.5), rnd.uniform(-3, 3), 0.01), (0.3, 0.24, 0.02), M_BOX, rot=(0, 0, rnd.uniform(0, 3)))
S.blood_pool("Pool", 1.4, -1.0, 0.6, 0.3, 0.6)
S.blood_pool("Drag", -1.0, 1.2, 0.2, 1.1, 1.2)
S.cables("Cab", (-RX + 0.3, -1.0, 3.1), (RX - 0.3, -1.2, 3.1), sag=0.4, n=3, seed=3)
S.spot_light("RedSweep", (0.5, RY - 0.3, 2.9), (-1.5, -2.0, 0.0), 700, (1.0, 0.06, 0.03), angle=40, blend=0.7)

S.finish({"main": (0.0, 0.0, 1.6)}, haze=0.04, haze_color=(0.9, 0.85, 0.75))
