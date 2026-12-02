"""Round 2 · Sector B Decontamination Checkpoint. Run: blender -b -P scenes/sectorb.py -- [--preview]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 5.0, 3.2, 3.4
S.begin("sectorb", (RX, RY, RZ))
S.shell(RX, RY, RZ, wall=S.mat_wall((0.4, 0.4, 0.37), (0.35, 0.3, 0.12)), floor=S.mat_floor(0.5, (0.09, 0.09, 0.085), 0.5))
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

# ── WEST: bare concrete for UV writing, hazmat suits, beacon ────────────
S.anchor("uvwall", (-RX + 0.0, 0.0, 1.55), "+x", 2.6, 1.3)
S.hotspot("uvwall", (-RX + 0.05, 0.0, 1.55))
for i, y in enumerate((-2.3, -1.75, 1.75, 2.3)):
    S.hazmat_suit(f"Suit_{i}", (-RX + 0.25, y, 1.55), "+x")
    box(f"Hook_{i}", (-RX + 0.08, y, 2.2), (0.15, 0.03, 0.03), M["steel"])
S.emergency_beacon("Beacon", (-RX + 0.06, 0.0, 2.75), "+x", 260)
text("SectorSign", "SECTOR B · DECONTAMINATION", (-RX + 0.02, 0, 3.05), "+x", 0.14, M["txt_white"])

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

S.finish({"main": (0.0, 0.0, 1.6)}, haze=0.035, haze_color=(0.9, 0.85, 0.75))
