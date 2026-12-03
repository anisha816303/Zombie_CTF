"""Round 2 · Sector B Decontamination Checkpoint. Run: blender -b -P scenes/sectorb.py -- [--preview]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 5.0, 3.2, 3.4
S.begin("sectorb", (RX, RY, RZ))
WALL = S.mat_wall((0.4, 0.4, 0.37), (0.35, 0.3, 0.12))
FLOOR = S.mat_floor(0.5, (0.09, 0.09, 0.085), 0.5)
# doorways: west → decon showers, north (between BIO and RAD) → hazmat lockers
S.shell(RX, RY, RZ, wall=WALL, floor=FLOOR, gaps={"W": [(RY - 0.7, RY + 0.7)], "N": [(RX - 1.85, RX - 0.75)]})
random.seed(21)

for (x, y, p) in [(-3.2, 0, 0.5), (-1.0, 0, 0.0), (1.2, 0, 0.75), (3.4, 0, 0.0)]:
    S.light_panel(f"Panel_{x}", x, y, RZ - 0.02, p, w=1.4, d=0.45, color=(1.0, 0.92, 0.75))

# six valves: north wall BIO RAD CHEM, south wall GAS ACID FIRE
HAZ = [("BIO", -2.6, "n"), ("RAD", 0.0, "n"), ("CHEM", 2.6, "n"), ("GAS", -2.6, "s"), ("ACID", 0.0, "s"), ("FIRE", 2.6, "s")]
pipe_mats = {"BIO": (0.1, 0.5, 0.1), "RAD": (0.7, 0.6, 0.05), "CHEM": (0.1, 0.3, 0.7), "GAS": (0.5, 0.5, 0.5), "ACID": (0.5, 0.1, 0.6), "FIRE": (0.7, 0.12, 0.05)}
for i, (name, x, side) in enumerate(HAZ):
    sgn = 1 if side == "n" else -1
    wall_y = sgn * RY
    facing = "-y" if side == "n" else "+y"
    pm = S.mat_grimy(f"Pipe{name}", pipe_mats[name], 0.45, 0.5, 0.5)
    # vertical pipe floor to ceiling, standing off the wall
    py = wall_y - sgn * 0.22
    cyl(f"Pipe_{name}", (x, py, RZ / 2), 0.09, RZ, pm, verts=24)
    for z in (0.3, 2.9):
        cyl(f"Flange_{name}_{z}", (x, py, z), 0.13, 0.06, M["darkmetal"], verts=24)
    box(f"Bracket_{name}", (x, wall_y - sgn * 0.11, 2.4), (0.08, 0.2, 0.08), M["darkmetal"])
    # valve body + wheel facing the room
    cyl(f"ValveBody_{name}", (x, py - sgn * 0.12, 1.3), 0.12, 0.2, M["darkmetal"], rot=(PI / 2, 0, 0))
    cyl(f"ValveStem_{name}", (x, py - sgn * 0.25, 1.3), 0.025, 0.2, M["steel"], rot=(PI / 2, 0, 0))
    S.torus(f"Wheel_{name}", (x, py - sgn * 0.34, 1.3), 0.2, 0.025, M["red_paint"], rot=(PI / 2, 0, 0))
    for k in range(4):
        a = k * PI / 4
        box(f"Spoke_{name}_{k}", (x, py - sgn * 0.34, 1.3), (0.4, 0.02, 0.02), M["red_paint"], rot=(0, a, 0))
    # hazard sign above
    box(f"Sign_{name}", (x, wall_y - sgn * 0.02, 2.25), (0.7, 0.02, 0.3), M["yellow_paint"], 0.004)
    text(f"SignTxt_{name}", name, (x, wall_y - sgn * 0.035, 2.25), facing, 0.17, M["txt_black"])
    # tag plate (number) and gauge, beside the pipe
    S.anchor(f"tag_{name}", (x + 0.42, wall_y - sgn * 0.02, 1.2), facing, 0.26, 0.2, backing=M["plate"], offset=0.004)
    cyl(f"GaugeRim_{name}", (x - 0.42, wall_y - sgn * 0.04, 1.6), 0.16, 0.05, M["steel"], rot=(PI / 2, 0, 0))
    S.anchor(f"gauge_{name}", (x - 0.42, wall_y - sgn * 0.066, 1.6), facing, 0.26, 0.26,
             backing=S.mat_basic(f"GaugeFace{name}", (0.8, 0.8, 0.75), 0.4), offset=0.003)
    S.hotspot(f"valve_{name}", (x, py - sgn * 0.34, 1.3))
    S.point_light(f"ValveLamp_{name}", (x, wall_y - sgn * 0.7, 2.6), 14, (1.0, 0.85, 0.6), 0.2)

# ── WEST wall: beacon over the shower doorway, two workers who never got their suits off ──
for i, y in enumerate((-2.35, 2.35)):
    S.hazmat_suit(f"Suit_{i}", (-RX + 0.3, y, 1.55), "+x")
S.emergency_beacon("Beacon", (-RX + 0.06, 0.0, 2.75), "+x", 260)
text("SectorSign", "SECTOR B · DECONTAMINATION", (-RX + 0.02, 0, 3.05), "+x", 0.14, M["txt_white"])
text("ShowerSign", "DECON SHOWERS", (-RX + 0.02, -1.2, 2.5), "+x", 0.12, M["txt_yellow"])

# ── EAST: decon gate + keypad ───────────────────────────────────────────
S.sealed_door("Gate", RX - 0.03, 0.0, "-x", label="DECON GATE", w=2.1, h=2.5)
box("Keypad", (RX - 0.06, 1.45, 1.35), (0.06, 0.26, 0.38), M["darkmetal"], 0.01)
box("KeypadScreen", (RX - 0.095, 1.45, 1.45), (0.01, 0.2, 0.09), M["screen_red"])
for r in range(3):
    for c in range(3):
        box(f"Key_{r}{c}", (RX - 0.095, 1.38 + c * 0.07, 1.34 - r * 0.06), (0.012, 0.05, 0.04), M["metal"])
S.hotspot("gate", (RX - 0.1, 1.45, 1.4))
box("GateHaz", (RX - 0.7, 0, 0.003), (0.35, 2.6, 0.006), M["haz"])
S.spot_light("GateSpot", (RX - 1.2, 0, RZ - 0.1), (RX, 0, 1.0), 500, (1.0, 0.2, 0.08), angle=55, blend=0.6)
for s in (-1, 1):
    box(f"GateBlood_{s}", (RX - 0.07, s * 0.35, 0.9 + s * 0.1), (0.002, 0.05, 0.45), M["blood_dry"])

# ── decon shower heads + drain grates ───────────────────────────────────
for x in (-2.2, 0.0, 2.2):
    cyl(f"Shower_{x}", (x, 0, RZ - 0.25), 0.18, 0.06, M["steel"])
    cyl(f"ShowerPipe_{x}", (x, 0, RZ - 0.12), 0.03, 0.22, M["steel"])
    box(f"Drain_{x}", (x, 0.0, 0.004), (0.5, 0.5, 0.008), M["darkmetal"])
    for k in range(6):
        box(f"DrainSlot_{x}_{k}", (x - 0.2 + k * 0.08, 0.0, 0.009), (0.02, 0.44, 0.004), M["rubber"])
box("FloorLineN", (0, 1.2, 0.002), (2 * RX - 1, 0.08, 0.004), M["yellow_paint"])
box("FloorLineS", (0, -1.2, 0.002), (2 * RX - 1, 0.08, 0.004), M["yellow_paint"])

# outbreak dressing
S.blood_pool("Trail", 2.5, 0.3, 1.2, 0.18, 0.1)
S.blood_pool("Pool", 3.6, -0.2, 0.5, 0.35, 0.8)
S.blood_pool("Pool2", -1.4, 0.8, 0.3, 0.2, 1.4)
S.papers(16, RX, RY, avoid=[(0, 0)], seed=8)
S.barrel("B1", (-4.3, 2.7), M["barrel"])
S.barrel("B2", (4.4, -2.7), M["barrel_blue"])
S.crate("C1", (-4.3, -2.6), 0.7, 0.4)
S.floor_strips(RX, RY)
S.cables("CabN", (-RX + 0.3, RY - 0.1, 3.1), (RX - 0.3, RY - 0.1, 3.1), sag=0.25, n=3, seed=4)
S.cables("CabS", (-RX + 0.3, -RY + 0.1, 3.1), (RX - 0.3, -RY + 0.1, 3.1), sag=0.3, n=3, seed=6)

S.zombie("GateCrawler", (3.9, -1.9), face=(RX, 0), pose="feeding", clothes="tech")
S.zombie("ValveDead", (-1.2, -2.2), rotz=-0.4, pose="dead", clothes="hazmat", lie=True)

# ══ DECON SHOWERS (west annex): the UV message is on the far wall ══════════
SXc, SRX, SRY = -RX - 0.1 - 2.2, 2.2, 2.4
TILE = S.mat_floor(0.2, (0.5, 0.55, 0.52), 0.35)
S.annex("Showers", (SXc, 0.0), SRX, SRY, 3.0, "E", wall=S.mat_wall((0.55, 0.6, 0.58), (0.3, 0.42, 0.4), 0.6), floor=TILE, beams=False)
S.light_panel("ShowerPanel", SXc - 0.9, 0.9, 2.98, 0.25, color=(0.7, 0.95, 0.85))
S.anchor("uvwall", (SXc - SRX + 0.0, 0.0, 1.55), "+x", 2.6, 1.3)
S.hotspot("uvwall", (SXc - SRX + 0.05, 0.0, 1.55))
S.point_light("UVLamp", (SXc - SRX + 1.2, 0.0, 2.6), 30, (0.45, 0.2, 1.0), 0.3)
# stalls along north + south walls: frosted glass dividers, shower heads, drains
for sgn in (1, -1):
    for k in range(3):
        sx = SXc - 1.3 + k * 1.2
        box(f"Stall_{sgn}_{k}", (sx - 0.6, sgn * (SRY - 0.6), 1.1), (0.04, 1.2, 2.2), M["frosted"])
        cyl(f"Head_{sgn}_{k}", (sx, sgn * (SRY - 0.25), 2.3), 0.09, 0.05, M["steel"], rot=(PI / 2, 0, 0))
        box(f"SDrain_{sgn}_{k}", (sx, sgn * (SRY - 0.6), 0.004), (0.25, 0.25, 0.008), M["darkmetal"])
S.zombie("ShowerZ", (SXc - 0.1, SRY - 0.6), face=(SXc + 1.5, 0), pose="shamble", clothes="scrubs", gender="female")
S.zombie("ShowerDead", (SXc + 0.5, -SRY + 0.7), rotz=1.2, pose="dead", clothes="hazmat", lie=True)
S.blood_pool("ShowerPool", SXc + 0.4, -SRY + 0.9, 0.9, 0.6, 0.2, mat=S.mat_liquid("BloodWater", (0.12, 0.01, 0.01), 0.0))
S.blood_smear("ShowerSmear", (SXc - SRX + 0.02, -1.6, 1.1), "+x", 0.4, 0.9)
text("ShowerWarn", "STRIP · SCRUB · 90 SECONDS", (SXc + SRX - 0.02 - 0.0, 0, 2.6), "-x", 0.1, M["txt_black"])

# ══ HAZMAT LOCKERS (north annex) ═══════════════════════════════════════════
LXc, LYc, LRX, LRY = -1.3, RY + 0.1 + 1.8, 2.2, 1.8
S.annex("Lockers", (LXc, LYc), LRX, LRY, 3.0, "S", wall=WALL, floor=FLOOR, beams=False)
S.light_panel("LockerPanel", LXc + 1.1, LYc + 0.7, 2.98, 0.45, color=(1.0, 0.9, 0.7))
for k in range(7):
    lx = LXc - LRX + 0.35 + k * 0.62
    open_ = k in (2, 5)
    box(f"Locker_{k}", (lx, LYc + LRY - 0.3, 1.0), (0.58, 0.5, 2.0), M["teal_paint"] if k % 2 else M["metal"], 0.01)
    if open_:
        box(f"LockerDoor_{k}", (lx + 0.45, LYc + LRY - 0.75, 1.0), (0.02, 0.55, 1.9), M["metal"], rot=(0, 0, 0.9))
    text(f"LockerNo_{k}", f"B-{k + 11}", (lx, LYc + LRY - 0.56, 1.8), "-y", 0.07, M["txt_white"])
box("Bench", (LXc, LYc + 0.2, 0.45), (3.0, 0.4, 0.06), M["wood"], 0.01)
for x_ in (-1.2, 1.2):
    box(f"BenchLeg_{x_}", (LXc + x_, LYc + 0.2, 0.22), (0.06, 0.35, 0.44), M["darkmetal"])
S.hotspot("locker", (LXc - LRX + 0.35 + 5 * 0.62, LYc + LRY - 0.6, 1.3))
S.zombie("LockerZ", (LXc + 1.4, LYc - 0.5), face=(LXc - 0.5, LYc - LRY - 1.0), pose="lurch", clothes="hazmat")
S.zombie("LockerSlump", (LXc - LRX + 0.4, LYc - 0.6), face=(LXc + 1, LYc), pose="slumped", clothes="tech", gender="female")
S.skull("LockerSkull", (LXc - 0.3, LYc + 0.2, 0.52), (0, 0.3, 1.2), 1.0)
S.blood_pool("LockerPool", LXc + 0.6, LYc - 0.7, 0.8, 0.4, 1.0)

S.finish({
    "valves": (-2.4, 0.0, 1.6, "Valve bank"),
    "gate": (2.6, 0.0, 1.6, "Decon gate"),
    "showers": (SXc + 0.6, 0.0, 1.6, "Decon showers"),
    "lockers": (LXc, LYc - 0.6, 1.6, "Hazmat lockers"),
}, haze=0.035, haze_color=(0.9, 0.85, 0.75))
