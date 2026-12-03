"""Hive room · Bio-waste Incinerator (the co-creator's level). Run: blender -b -P scenes/biowaste.py -- [--preview]
Three viewpoints: the burn hall (six coloured drums with scorched tags), the furnace (east) and the control
booth (west annex, the burn manifest on a clipboard board)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import station as S
from station import box, cyl, text, M, PI

RX, RY, RZ = 5.0, 3.2, 3.8
S.begin("biowaste", (RX, RY, RZ))
SOOT = S.mat_wall((0.2, 0.17, 0.14), (0.09, 0.07, 0.06), 1.4)
FLOOR = S.mat_floor(0.7, (0.07, 0.06, 0.05), 0.5)
S.shell(RX, RY, RZ, wall=SOOT, floor=FLOOR, gaps={"W": [(RY - 0.65, RY + 0.65)]})
rnd = random.Random(81)

for (x, p) in [(-3.0, 0.25), (-0.5, 0.0), (2.0, 0.15)]:
    S.light_panel(f"Lamp_{x}", x, 0.0, RZ - 0.02, p, color=(1.0, 0.8, 0.6))

# ── the furnace (east wall): a glowing mouth behind a grille ───────────
box("FurnaceBody", (RX - 0.7, 0.0, 1.5), (1.3, 2.6, 3.0), S.mat_grimy("FurnaceSteel", (0.18, 0.15, 0.13), 0.5, 0.9, 0.9, 2.0), 0.03)
box("FurnaceMouth", (RX - 1.36, 0.0, 1.1), (0.04, 1.4, 1.0), S.mat_emit("Fire", (1.0, 0.35, 0.06), 14))
for k in range(9):
    box(f"FurnaceBar_{k}", (RX - 1.4, -0.66 + k * 0.165, 1.1), (0.04, 0.04, 1.06), M["darkmetal"])
box("FurnaceHood", (RX - 1.0, 0.0, 2.9), (1.6, 3.0, 0.25), M["darkmetal"], 0.02, rot=(0, -0.25, 0))
cyl("Flue", (RX - 0.7, 0.0, 3.5), 0.4, 0.8, M["rust"])
S.point_light("FireGlow", (RX - 2.0, 0.0, 1.1), 520, (1.0, 0.38, 0.08), 0.6)
S.point_light("FireGlow2", (RX - 1.6, 0.0, 0.4), 200, (1.0, 0.3, 0.05), 0.4)
text("FurnaceSign", "INCINERATOR 1 · 1100°C", (RX - 1.37, 0.0, 2.2), "-x", 0.14, M["txt_yellow"], extrude=0.0)
# control pedestal beside the furnace (answer)
box("BurnConsole", (RX - 1.9, -1.9, 0.55), (0.5, 0.7, 1.1), M["darkmetal"], 0.02)
box("BurnConsoleTop", (RX - 1.95, -1.9, 1.12), (0.55, 0.72, 0.05), M["steel"], 0.01, rot=(0, -0.3, 0))
box("BurnScreen", (RX - 2.16, -1.9, 1.35), (0.01, 0.4, 0.25), M["screen_amber"])
S.hotspot("furnace", (RX - 2.0, -1.9, 1.15))
# conveyor from the hall into the mouth
box("Conveyor", (RX - 2.6, 0.0, 0.55), (2.4, 1.1, 0.12), M["darkmetal"], 0.01)
for k in range(10):
    cyl(f"Roller_{k}", (RX - 3.7 + k * 0.24, 0.0, 0.62), 0.04, 1.05, M["steel"], rot=(PI / 2, 0, 0))
for dx in (-1.1, 0.0, 1.1):
    box(f"ConvLeg_{dx}", (RX - 2.6 + dx, 0.0, 0.25), (0.08, 1.0, 0.5), M["darkmetal"])

# ── six coloured drums along the walls, tags facing the room ────────────
DRUMS = [("RED", (0.75, 0.06, 0.04), -3.4, "N"), ("GREEN", (0.08, 0.45, 0.12), -1.8, "N"), ("BLUE", (0.06, 0.18, 0.7), -0.2, "N"),
         ("YELLOW", (0.85, 0.65, 0.05), -3.4, "S"), ("WHITE", (0.8, 0.8, 0.78), -1.8, "S"), ("BLACK", (0.03, 0.03, 0.03), -0.2, "S")]
for col, rgb, x, side in DRUMS:
    sgn = 1 if side == "N" else -1
    y = sgn * (RY - 0.6)
    fac = "-y" if side == "N" else "+y"
    mat = S.mat_grimy(f"Drum_{col}", rgb, 0.5, 0.3, 0.55, 5.0)
    cyl(f"Drum_{col}", (x, y, 0.45), 0.3, 0.9, mat, verts=32)
    cyl(f"DrumRim_{col}", (x, y, 0.89), 0.31, 0.03, M["darkmetal"])
    cyl(f"DrumRim2_{col}", (x, y, 0.3), 0.305, 0.03, M["darkmetal"])
    box(f"DrumTagPlate_{col}", (x, y - sgn * 0.3, 0.6), (0.22, 0.02, 0.16), M["plate"])
    S.anchor(f"tag_{col}", (x, y - sgn * 0.312, 0.6), fac, 0.18, 0.13, backing=M["plate"], offset=0.003)
    S.hotspot(f"drum_{col}", (x, y - sgn * 0.32, 0.75))
    # stencilled colour name on the wall behind (for anyone who can't tell the colours apart)
    text(f"DrumStencil_{col}", col, (x, sgn * (RY - 0.02), 1.35), fac, 0.16, M["txt_white"])
    # biohazard bags heaped around
    for i in range(2):
        S.sphere(f"Bag_{col}_{i}", (x + rnd.uniform(-0.6, 0.6) + 0.55, y - sgn * rnd.uniform(0.0, 0.3), 0.18), 0.22,
                 S.mat_basic(f"BagM_{col}_{i}", (0.6, 0.08, 0.05) if i else (0.7, 0.5, 0.05), 0.4), (1.3, 1.0, 0.8))
S.point_light("DrumLightN", (-1.8, RY - 1.6, 2.6), 60, (1.0, 0.85, 0.65), 0.3)
S.point_light("DrumLightS", (-1.8, -RY + 1.6, 2.6), 60, (1.0, 0.85, 0.65), 0.3)

# disposal chute (north wall, east end) with the tally scratched beside it
box("Chute", (1.9, RY - 0.4, 1.9), (1.0, 0.7, 1.4), M["darkmetal"], 0.02)
box("ChuteMouth", (1.9, RY - 0.76, 1.8), (0.8, 0.02, 0.9), S.mat_basic("ChuteDark", (0.005, 0.004, 0.004), 0.9))
text("ChuteSign", "CHUTE 3", (1.9, RY - 0.77, 2.45), "-y", 0.12, M["txt_yellow"], extrude=0.0)
for i in range(12):
    box(f"Tally_{i}", (1.1 - i * 0.05, RY - 0.03, 1.6 + (i % 5 == 4) * 0.0), (0.012, 0.005, 0.32), M["txt_white"], rot=(0, (0.9 if i % 5 == 4 else 0.0), 0))
S.hotspot("chute", (1.9, RY - 0.8, 1.8))

# grim dressing: the station's last batch, a zombie feeding at the conveyor
S.zombie("Stoker", (2.7, 1.7), face=(RX - 1.4, 0.0), pose="shamble", clothes="hazmat")
S.zombie("BurnVictim", (-2.4, 0.9), rotz=2.7, pose="dead", clothes="scrubs", lie=True)
S.zombie("BurnFeeder", (-2.9, 1.5), face=(-2.4, 0.9), pose="feeding", clothes="guard")
S.blood_pool("BurnPool", -2.6, 1.1, 1.2, 0.8, 0.4)
S.blood_pool("Soot1", 2.4, 0.9, 1.4, 0.9, 0.6, mat=M["blood_dry"])
for i in range(4):
    S.skull(f"AshSkull_{i}", (RX - 2.0 + rnd.uniform(-0.4, 0.4), rnd.uniform(-0.8, 0.8), 0.07), (0.3, 0.2, rnd.uniform(0, 6)), 0.9)
S.papers(12, RX, RY, avoid=[(-1.2, 0.0), (RX - 2.6, 0.0)], seed=19)
S.cables("Ceil", (-RX + 0.3, -1.0, RZ - 0.1), (RX - 0.3, 1.0, RZ - 0.1), sag=0.5, n=3, seed=6)
S.pipe_run("SteamPipe", [(-RX + 0.15, RY - 0.2, 3.3), (RX - 1.5, RY - 0.2, 3.3)], 0.09, M["rust"])

# ══ CONTROL BOOTH (west annex): burn manifest on the wall, the Director's memo
CX, CY, CRX, CRY = -RX - 0.1 - 1.8, 0.0, 1.8, 2.0
S.annex("Booth", (CX, CY), CRX, CRY, 3.0, "E", wall=S.mat_wall((0.3, 0.27, 0.22), (0.16, 0.14, 0.11)), floor=FLOOR, beams=False)
S.light_panel("BoothLamp", CX - 0.9, CY + 0.9, 2.98, 0.35, color=(1.0, 0.9, 0.7))
box("ManifestBoard", (CX - CRX + 0.03, CY, 1.55), (0.03, 1.4, 1.0), M["cork"])
S.anchor("manifest", (CX - CRX + 0.05, CY, 1.55), "+x", 1.25, 0.88)
text("ManifestTitle", "TONIGHT'S BURN", (CX - CRX + 0.05, CY, 2.2), "+x", 0.11, M["txt_white"])
S.hotspot("manifest", (CX - CRX + 0.08, CY, 1.55))
S.spot_light("ManifestSpot", (CX + 0.6, CY, 2.85), (CX - CRX, CY, 1.5), 220, (1.0, 0.85, 0.6), angle=50, blend=0.6)
S.desk("BoothDesk", (CX + 0.1, CY + CRY - 0.5), 1.8, 0.7)
S.monitor("BoothMon", (CX - 0.2, CY + CRY - 0.3, 1.12), "-y", 0.5, 0.3, screen=M["screen_amber"])
S.chair("BoothChair", (CX + 0.4, CY + 0.7), rotz=PI / 2 + 0.5, fallen=True)
box("BoothWindow", (CX + CRX - 0.05, CY - 1.3, 1.6), (0.04, 0.9, 0.7), S.mat_glass((0.9, 0.7, 0.5), 0.2))
S.zombie("BoothOperator", (CX - 0.9, CY - 1.3), face=(CX + 1.0, CY + 0.2), pose="slumped", clothes="tech")
S.blood_smear("BoothSmear", (CX - 0.5, CY - CRY + 0.04, 1.3), "+y", 0.5, 0.8)
S.point_light("BoothRed", (CX + 0.8, CY - 1.4, 2.5), 40, (1.0, 0.1, 0.05), 0.2)

S.finish({
    "hall": (-1.8, 0.0, 1.6, "Burn hall"),
    "furnace": (RX - 3.6, -1.2, 1.6, "The furnace"),
    "booth": (CX + 0.6, CY - 0.1, 1.6, "Control booth"),
}, haze=0.065, haze_color=(1.0, 0.75, 0.55))
