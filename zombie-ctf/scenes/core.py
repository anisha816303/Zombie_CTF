"""Round 6 · Server Core (the 01:47 override). Run: blender -b -P scenes/core.py -- [--preview]
Four viewpoints: the core chamber (the bearing plates only make sense from here), the server aisle,
the breaker hall (west) and the coolant tunnel (north)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI
from mathutils import Vector

RX, RY, RZ = 5.0, 4.0, 3.8
S.begin("core", (RX, RY, RZ))
KWALL = S.mat_wall((0.16, 0.17, 0.18), (0.09, 0.1, 0.11), 1.2)
KFLOOR = S.mat_floor(0.6, (0.05, 0.055, 0.06), 0.52)
# doorways: west (middle) → breaker hall, north (east end) → coolant tunnel
S.shell(RX, RY, RZ, wall=KWALL, floor=KFLOOR, beams=True, gaps={"W": [(RY - 0.65, RY + 0.65)], "N": [(RX + 1.6, RX + 2.8)]})
rnd = random.Random(61)

# grated raised floor feel: dark tiles with blue under-glow strips
S.floor_strips(RX, RY, S.mat_emit("BlueStrip", (0.1, 0.4, 1.0), 3))

# ── server racks along north + south walls ──────────────────────────────
LEDS = (M["led_green"], M["led_blue"], M["led_amber"], M["led_red"])
for side, sgn in (("N", 1), ("S", -1)):
    for i in range(7):
        x = -3.9 + i * 0.75
        if side == "S" and i in (5, 6):
            continue
        y = sgn * (RY - 0.5)
        box(f"Rack{side}_{i}", (x, y, 1.0), (0.66, 0.9, 2.0), M["darkmetal"], 0.01)
        box(f"RackDoor{side}_{i}", (x, y - sgn * 0.46, 1.0), (0.6, 0.02, 1.9), S.mat_glass((0.3, 0.35, 0.4), 0.2))
        for j in range(18):
            box(f"Led{side}_{i}_{j}", (x + rnd.uniform(-0.22, 0.22), y - sgn * 0.44, 0.2 + j * 0.095), (0.04, 0.005, 0.012), LEDS[rnd.randrange(4)])
    S.cables(f"RackCab{side}", (-4.2, sgn * (RY - 0.5), 2.05), (1.0, sgn * (RY - 0.5), 2.05), sag=-0.05, n=5, seed=7 + sgn)

# ── the core: glass pillar of red plasma (south-east) ───────────────────
CX, CY = 3.0, -1.2
cyl("CoreBase", (CX, CY, 0.25), 0.9, 0.5, M["darkmetal"], verts=48)
cyl("CoreCap", (CX, CY, RZ - 0.3), 0.9, 0.6, M["darkmetal"], verts=48)
cyl("CoreGlass", (CX, CY, RZ / 2), 0.62, RZ - 1.0, M["glass"], verts=48)
cyl("CorePlasma", (CX, CY, RZ / 2), 0.38, RZ - 1.1, S.mat_liquid("Plasma", (1.0, 0.12, 0.04), 12.0), verts=32)
for k in range(4):
    a = k * PI / 2 + 0.4
    cyl(f"CoreRib_{k}", (CX + 0.66 * math.cos(a), CY + 0.66 * math.sin(a), RZ / 2), 0.05, RZ - 1.0, M["steel"])
S.point_light("CoreLight", (CX - 0.9, CY + 0.4, 1.8), 700, (1.0, 0.12, 0.04), 0.5)
S.point_light("CoreLight2", (CX, CY, 3.0), 300, (1.0, 0.15, 0.05), 0.5)
text("CoreLabel", "CORE 7 · THERMAL CRITICAL", (RX - 0.02, -1.2, 3.2), "-x", 0.14, M["red_txt"], extrude=0.0)
for k in range(3):
    S.pipe_run(f"Coolant_{k}", [(CX - 0.8, CY + 0.3 * (k - 1), 0.6), (CX - 1.6, CY + 0.3 * (k - 1), 0.6), (CX - 1.6, CY + 0.3 * (k - 1), RZ)], 0.07, M["rust"] if k == 1 else M["metal"])

# ── override console in front of the core (answer) ──────────────────────
box("OvConsole", (1.6, -0.3, 0.55), (0.7, 1.4, 1.1), M["darkmetal"], 0.02)
box("OvTop", (1.6, -0.3, 1.12), (0.75, 1.4, 0.05), M["steel"], 0.01, rot=(0, -0.3, 0))
S.monitor("OvMon", (1.85, -0.3, 1.5), "-x", 0.8, 0.45, screen=M["screen_red"], stand=False)
text("OvTxt", "DIRECTOR OVERRIDE\n01:47", (1.81, -0.3, 1.5), "-x", 0.07, M["red_txt"], extrude=0.0)
S.hotspot("override", (1.55, -0.3, 1.15))

# ══ BREAKER HALL (west annex): the master breakers, all hands ═══════════
BX, BY, BRX, BRY = -RX - 0.1 - 2.2, 0.0, 2.2, 2.2
S.annex("Breaker", (BX, BY), BRX, BRY, 3.4, "E", wall=S.mat_wall((0.2, 0.19, 0.15), (0.12, 0.11, 0.08)), floor=KFLOOR, beams=False)
S.light_panel("BreakerLight", BX - 1.0, BY, 3.38, 0.35, color=(1.0, 0.9, 0.7))
box("BreakerPanel", (BX - BRX + 0.08, 0.0, 1.5), (0.12, 2.2, 1.6), M["yellow_paint"], 0.01)
for k in range(4):
    y = -0.75 + k * 0.5
    box(f"BreakerSlot_{k}", (BX - BRX + 0.15, y, 1.5), (0.02, 0.12, 0.7), M["darkmetal"])
    box(f"Lever_{k}", (BX - BRX + 0.3, y, 1.75), (0.3, 0.06, 0.06), M["red_paint"], 0.01, rot=(0, -0.5, 0))
    box(f"BreakerLed_{k}", (BX - BRX + 0.15, y, 2.0), (0.02, 0.06, 0.04), M["led_red"])
text("BreakerTitle", "MASTER BREAKERS · ALL HANDS", (BX - BRX + 0.15, 0.0, 2.5), "+x", 0.13, M["txt_black"])
box("BreakerHaz", (BX - BRX + 0.6, 0.0, 0.003), (0.4, 2.4, 0.006), M["haz"])
S.hotspot("breaker", (BX - BRX + 0.3, 0.0, 1.6))
S.emergency_beacon("Beacon", (BX - BRX + 0.06, 1.7, 3.0), "+x", 240)
S.emergency_beacon("Beacon2", (BX - BRX + 0.06, -1.7, 3.0), "+x", 240)
# transformer cabinets down both sides, thick cable trunks overhead
for side in (-1, 1):
    for i in range(3):
        bx_ = BX - 1.2 + i * 1.1
        box(f"Xfmr_{side}_{i}", (bx_, BY + side * (BRY - 0.4), 1.0), (0.9, 0.7, 2.0), M["darkmetal"], 0.01)
        box(f"XfmrHaz_{side}_{i}", (bx_, BY + side * (BRY - 0.76), 1.7), (0.4, 0.01, 0.3), M["haz_small"])
        box(f"XfmrLed_{side}_{i}", (bx_ + 0.3, BY + side * (BRY - 0.76), 1.2), (0.05, 0.01, 0.05), M["led_amber"])
S.cables("TrunkN", (BX - BRX + 0.2, BY + 1.2, 3.3), (BX + BRX, BY + 1.0, 3.3), sag=0.25, n=4, seed=31)
S.cables("TrunkS", (BX - BRX + 0.2, BY - 1.2, 3.3), (BX + BRX, BY - 1.0, 3.3), sag=0.25, n=4, seed=32)
S.zombie("BreakerTech", (BX + 0.8, BY - 1.25), face=(BX - 1.0, BY + 0.2), pose="reaching", clothes="hazmat")
S.zombie("BreakerDead", (BX - 0.9, BY + 1.15), rotz=0.2, pose="dead", clothes="guard", lie=True)
S.blood_pool("BreakerPool", BX - 0.6, BY + 1.0, 0.9, 0.5, 0.2)
S.blood_smear("BreakerSmear", (BX - BRX + 0.04, BY - 1.4, 1.0), "+x", 0.5, 0.9)

# ══ COOLANT TUNNEL (north annex, east end): pipes, steam, the dark ══════
TX, TY, TRX, TRY = 2.2, RY + 0.1 + 2.6, 1.4, 2.6
S.annex("Tunnel", (TX, TY), TRX, TRY, 3.0, "S", wall=S.mat_wall((0.14, 0.15, 0.15), (0.08, 0.09, 0.09), 1.0), floor=KFLOOR, beams=True)
for k in range(4):
    side = -1 if k < 2 else 1
    zz = 0.5 + (k % 2) * 0.55
    S.pipe_run(f"TunnelPipe_{k}", [(TX + side * (TRX - 0.2), TY - TRY, zz), (TX + side * (TRX - 0.2), TY + TRY, zz)], 0.11 if k % 2 else 0.08, M["rust"] if k in (1, 2) else M["metal"])
S.pipe_run("TunnelPipeTop", [(TX, TY - TRY, 2.75), (TX, TY + TRY, 2.75)], 0.16, M["metal"])
for i in range(4):
    S.light_panel(f"TunnelLamp_{i}", TX + 0.8, TY - TRY + 0.7 + i * 1.3, 2.98, 0.35 if i in (0, 2) else 0.0, w=0.5, d=0.25, color=(0.5, 0.8, 1.0))
box("TunnelValve", (TX + TRX - 0.25, TY + 0.6, 1.2), (0.12, 0.4, 0.4), M["red_paint"], 0.02)
S.hotspot("valve", (TX + TRX - 0.32, TY + 0.6, 1.2))
text("TunnelSign", "COOLANT LOOP B · DO NOT ENTER WHEN VENTING", (TX - TRX + 0.04, TY - 0.8, 2.4), "+x", 0.07, M["txt_white"], extrude=0.0)
box("TunnelGrateEnd", (TX, TY + TRY - 0.05, 1.5), (2.6, 0.04, 3.0), M["darkmetal"])
S.zombie("TunnelCrawler", (TX - 0.3, TY + 1.4), face=(TX, TY - 2.0), pose="lurch", clothes="hazmat")
S.zombie("TunnelSlumped", (TX + TRX - 0.45, TY - 1.2), face=(TX - 1.0, TY - 1.0), pose="slumped", clothes="tech", gender="female")
S.point_light("TunnelGlow", (TX, TY + 2.0, 0.4), 30, (0.2, 0.6, 1.0), 0.3)
S.blood_pool("TunnelPool", TX - 0.2, TY + 0.6, 0.4, 1.4, 0.05)

# ── 8 bearing plates (Scanner sees digits) ──────────────────────────────
NODE = Vector((0.0, 0.0, 1.6))
for b in range(0, 360, 45):
    th = math.radians(b)
    d = Vector((math.sin(th), math.cos(th), 0))
    tx = (RX - 0.01) / abs(d.x) if abs(d.x) > 1e-6 else 1e9
    ty = (RY - 0.01) / abs(d.y) if abs(d.y) > 1e-6 else 1e9
    t = min(tx, ty)
    p = NODE + d * t
    if tx < ty:
        facing = "-x" if d.x > 0 else "+x"
    else:
        facing = "-y" if d.y > 0 else "+y"
    z = 2.55 if facing in ("-y", "+y") else 2.6
    if b == 270:
        z = 2.95   # above the breaker title
    if b == 90:
        z = 2.75
    S.anchor(f"bearing_{b}", (p.x, p.y, z), facing, 0.42, 0.34, backing=M["plate"], offset=0.004, only=["chamber"])
    S.point_light(f"PlateLamp_{b}", tuple(Vector((p.x, p.y, z + 0.4)) - d * 0.3), 6, (0.7, 0.85, 1.0), 0.1)

# dressing
S.blood_pool("Pool", -1.2, 1.0, 0.7, 0.35, 0.9)
S.blood_pool("Drag", -0.5, -1.4, 0.2, 1.4, 1.3)
S.papers(14, RX, RY, avoid=[(0, 0), (CX, CY), (-2.6, -1.6)], seed=2)
S.zombie("AisleWalker", (-3.6, 2.6), face=(0.0, 0.0), pose="shamble", clothes="labcoat")
S.zombie("CoreBurned", (CX - 1.4, CY - 1.3), rotz=2.4, pose="dead", clothes="hazmat", lie=True)
S.cables("Ceil", (-RX + 0.3, -0.5, RZ - 0.1), (RX - 0.3, 0.6, RZ - 0.1), sag=0.6, n=5, seed=12)
S.spot_light("RedSweep", (-RX + 0.5, 2.0, 3.2), (2.0, -1.0, 0.0), 700, (1.0, 0.05, 0.03), angle=35, blend=0.7)
S.light_panel("PanelW", -2.5, 0.0, RZ - 0.02, 0.3, w=1.4, d=0.5, color=(0.6, 0.75, 1.0))

S.finish({
    "chamber": (0.0, 0.0, 1.6, "Core chamber"),
    "aisle": (-2.6, -1.6, 1.6, "Server aisle"),
    "breaker": (BX + 0.8, BY + 0.1, 1.6, "Breaker hall"),
    "tunnel": (TX - 0.2, TY - 1.4, 1.6, "Coolant tunnel"),
}, haze=0.045, haze_color=(0.9, 0.8, 0.8))
