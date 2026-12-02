"""Round 5 · Control Room. Run: blender -b -P scenes/control.py -- [--preview]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 5.0, 3.8, 3.6
S.begin("control", (RX, RY, RZ))
S.shell(RX, RY, RZ, wall=S.mat_wall((0.18, 0.2, 0.22), (0.1, 0.12, 0.14)), floor=S.mat_floor(0.6, (0.06, 0.065, 0.07), 0.6))
rnd = random.Random(51)

S.light_panel("PanelW", -3.0, 0, RZ - 0.02, 0.45, w=1.4, d=0.5)
S.light_panel("PanelC", 0.0, 2.0, RZ - 0.02, 0.4, color=(0.7, 0.85, 1.0))
S.light_panel("PanelS", 0.5, -2.2, RZ - 0.02, 0.25, color=(0.7, 0.85, 1.0))

# ── EAST: giant main display (Observer sees the target wave) ───────────
box("MainFrame", (RX - 0.04, 0.0, 1.95), (0.06, 3.5, 1.75), M["darkmetal"], 0.01)
S.anchor("mainscreen", (RX - 0.08, 0.0, 1.95), "-x", 3.3, 1.58, backing=M["blank_screen"], offset=0.004)
S.hotspot("mainscreen", (RX - 0.1, 0.0, 1.95))
text("MainLabel", "CONTAINMENT FIELD · CARRIER SYNC", (RX - 0.07, 0.0, 3.0), "-x", 0.13, M["cyan_txt"], extrude=0.0)
S.area_light("ScreenSpill", (RX - 0.3, 0.0, 1.95), (1.6, 3.2), 60, (0.3, 0.7, 1.0), rot=(0, -PI / 2, 0))

# curved console desk in front of the display
for k in range(5):
    a = -0.6 + k * 0.3
    cx = RX - 1.6 - 0.25 * abs(k - 2)
    cy = (k - 2) * 0.82
    box(f"Console_{k}", (cx, cy, 0.5), (0.7, 0.8, 1.0), M["darkmetal"], 0.02, rot=(0, 0, a * 0.5))
    box(f"ConsoleTop_{k}", (cx + 0.05, cy, 1.02), (0.75, 0.82, 0.05), M["steel"], 0.01, rot=(0, -0.3, a * 0.5))
    S.monitor(f"CMon_{k}", (cx + 0.25, cy, 1.35), "-x", 0.5, 0.3, screen=(M["screen_cyan"] if k % 2 else M["screen_green"]), stand=False)
    for j in range(8):
        box(f"Btn_{k}_{j}", (cx - 0.12, cy - 0.3 + j * 0.085, 1.06), (0.04, 0.05, 0.015), (M["led_red"], M["led_green"], M["led_amber"])[(j + k) % 3])
S.hotspot("console", (RX - 1.65, 0.0, 1.1))
S.chair("OpChair", (RX - 2.5, 0.3), rotz=0.0)
S.chair("OpChair2", (RX - 2.6, -1.4), rotz=0.5, fallen=True)

# ── NORTH: calibration side screen (Calibrator) + rack wall ─────────────
S.monitor("CalibMon", (1.0, RY - 0.06, 1.75), "-y", 1.2, 0.75, anchor_id="calib", stand=False)
text("CalibLabel", "CALIBRATION", (1.0, RY - 0.03, 2.3), "-y", 0.12, M["txt_white"])
S.hotspot("calib", (1.0, RY - 0.1, 1.75))
for i, x in enumerate((-3.8, -3.1, -2.4, -1.7)):
    box(f"RackN_{i}", (x, RY - 0.45, 1.1), (0.62, 0.8, 2.2), M["darkmetal"], 0.01)
    for j in range(14):
        box(f"RackLed_{i}_{j}", (x + rnd.uniform(-0.2, 0.2), RY - 0.86, 0.3 + j * 0.13), (0.03, 0.005, 0.015), (M["led_green"], M["led_blue"], M["led_amber"], M["led_red"])[rnd.randrange(4)])

# ── SOUTH: window into the dark shaft + map table ───────────────────────
box("WindowFrame", (0.5, -RY + 0.05, 1.7), (3.4, 0.12, 1.4), M["darkmetal"])
box("WindowGlass", (0.5, -RY + 0.05, 1.7), (3.2, 0.03, 1.2), S.mat_glass((0.6, 0.7, 0.75), 0.15))
box("ShaftBack", (0.5, -RY - 1.6, 1.7), (4.0, 0.1, 3.0), M["darkmetal"])
S.point_light("ShaftLamp", (1.5, -RY - 1.0, 0.8), 30, (1.0, 0.1, 0.05), 0.2)
cyl("ShaftPipe", (-0.3, -RY - 1.0, 1.7), 0.25, 3.5, M["rust"])
box("MapTable", (-2.2, -2.3, 0.85), (1.6, 1.0, 0.08), S.mat_screen("MapScr", (0.1, 0.6, 1.0), 1.2, 25), 0.01)
box("MapTableBase", (-2.2, -2.3, 0.42), (1.3, 0.7, 0.8), M["darkmetal"], 0.02)
text("MapTxt", "STATION 7-B · LEVELS 1-9", (-2.2, -2.3, 0.9), (0, 0, 0), 0.07, M["cyan_txt"], extrude=0.0)

# ── WEST: radio wall + beacon ───────────────────────────────────────────
for i in range(3):
    box(f"Radio_{i}", (-RX + 0.3, -1.0 + i * 1.0, 1.25), (0.5, 0.8, 0.5), M["teal_paint"], 0.02)
    cyl(f"Dial_{i}", (-RX + 0.56, -1.0 + i * 1.0, 1.28), 0.08, 0.04, M["steel"], rot=(0, PI / 2, 0))
    box(f"RadioScr_{i}", (-RX + 0.555, -0.75 + i * 1.0, 1.35), (0.01, 0.18, 0.08), M["screen_amber"])
S.emergency_beacon("Beacon", (-RX + 0.06, 2.4, 2.9), "+x", 260)
S.spot_light("RedSweep", (-RX + 0.4, 2.4, 2.9), (2.0, -1.5, 0.0), 900, (1.0, 0.05, 0.03), angle=35, blend=0.7)
text("CRSign", "CENTRAL CONTROL", (-RX + 0.02, 0.0, 2.6), "+x", 0.2, M["txt_white"])

S.blood_pool("Pool", -0.8, -0.9, 0.6, 0.3, 0.3)
S.blood_pool("Pool2", 2.0, 1.6, 0.3, 0.2, 1.0)
S.papers(20, RX, RY, avoid=[(0, 0)], seed=9)
S.cables("CabFloor", (RX - 1.7, -1.8, 0.02), (-RX + 0.6, -0.6, 0.02), sag=-0.01, n=4, seed=8)
S.cables("CabCeil", (-RX + 0.3, 1.0, 3.5), (RX - 0.3, 1.2, 3.5), sag=0.5, n=4, seed=10)
S.floor_strips(RX, RY, S.mat_emit("CyanStrip", (0.1, 0.6, 1.0), 3))

S.finish({"main": (0.0, 0.0, 1.6)}, haze=0.035, haze_color=(0.75, 0.85, 1.0))
