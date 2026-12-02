"""
Station 7-B · Induction Bay (tutorial room)
Builds the room procedurally and renders one 360° equirectangular panorama per
viewpoint ("node"), plus a JSON file with hotspot + node positions for the web viewer.

Run (from zombie-ctf/):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P scenes/tutorial_room.py -- [--preview]

Outputs:
  scenes/out/tutorial_<node>.png        (raw renders)
  src/rooms/tutorial.layout.json        (node + hotspot positions in three.js coords)

Coordinate notes: Blender is Z-up, three.js is Y-up. three = (x, z, -y).
Each panorama camera faces Blender +X, which is the centre of the equirect image and
matches three.js' equirect convention (image centre = +X).
"""
import bpy, math, json, os, sys

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = "--preview" in ARGS
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
LAYOUT = os.path.join(HERE, "..", "src", "rooms", "tutorial.layout.json")
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.dirname(LAYOUT), exist_ok=True)

# ── reset ────────────────────────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection

RX, RY, RZ = 5.0, 3.5, 3.2   # half-length x, half-width y, height


# ── material helpers ─────────────────────────────────────────────────────
def mat_basic(name, color, rough=0.5, metal=0.0, emit=None, emit_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    return m


def mat_emit(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def mat_floor():
    m = bpy.data.materials.new("Floor")
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord")
    brick = N.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = 0.5
    brick.inputs["Mortar Size"].default_value = 0.012
    brick.inputs["Brick Width"].default_value = 1.2
    brick.inputs["Row Height"].default_value = 1.2
    brick.inputs["Color1"].default_value = (0.11, 0.115, 0.12, 1)
    brick.inputs["Color2"].default_value = (0.095, 0.1, 0.105, 1)
    brick.inputs["Mortar"].default_value = (0.03, 0.03, 0.032, 1)
    noise = N.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.5
    noise.inputs["Detail"].default_value = 10.0
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 0.2
    ramp = N.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[0].color = (0.08, 0.08, 0.08, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (0.45, 0.45, 0.45, 1)
    L.new(tc.outputs["Object"], brick.inputs["Vector"])
    L.new(tc.outputs["Object"], noise.inputs["Vector"])
    L.new(brick.outputs["Color"], mix.inputs["A"])
    L.new(noise.outputs["Fac"], mix.inputs["B"])
    L.new(mix.outputs["Result"], b.inputs["Base Color"])
    L.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    L.new(ramp.outputs["Color"], b.inputs["Roughness"])
    b.inputs["Metallic"].default_value = 0.0
    return m


def mat_hazard(name="Hazard", scale=6.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord")
    wave = N.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"; wave.bands_direction = "DIAGONAL"
    wave.inputs["Scale"].default_value = scale
    wave.inputs["Distortion"].default_value = 0.0
    ramp = N.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = (0.02, 0.02, 0.02, 1)
    ramp.color_ramp.elements[1].position = 0.5
    ramp.color_ramp.elements[1].color = (0.85, 0.55, 0.02, 1)
    L.new(tc.outputs["Object"], wave.inputs["Vector"])
    L.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    L.new(ramp.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.55
    return m


def mat_wall():
    m = bpy.data.materials.new("Wall")
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord")
    brick = N.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = 0.42
    brick.inputs["Mortar Size"].default_value = 0.006
    brick.inputs["Brick Width"].default_value = 1.0
    brick.inputs["Row Height"].default_value = 1.6
    brick.inputs["Color1"].default_value = (0.36, 0.38, 0.39, 1)
    brick.inputs["Color2"].default_value = (0.32, 0.34, 0.35, 1)
    brick.inputs["Mortar"].default_value = (0.12, 0.13, 0.14, 1)
    sep = N.new("ShaderNodeSeparateXYZ")
    gt = N.new("ShaderNodeMath"); gt.operation = "GREATER_THAN"; gt.inputs[1].default_value = 1.05
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs["B"].default_value = (1, 1, 1, 1)
    lower = N.new("ShaderNodeMix"); lower.data_type = "RGBA"; lower.blend_type = "MULTIPLY"
    lower.inputs["Factor"].default_value = 1.0
    lower.inputs["B"].default_value = (0.32, 0.4, 0.42, 1)
    noise = N.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 3.0
    grime = N.new("ShaderNodeMix"); grime.data_type = "RGBA"; grime.blend_type = "MULTIPLY"
    grime.inputs["Factor"].default_value = 0.55
    L.new(tc.outputs["Object"], brick.inputs["Vector"])
    L.new(tc.outputs["Object"], sep.inputs[0])
    L.new(sep.outputs["Z"], gt.inputs[0])
    L.new(brick.outputs["Color"], lower.inputs["A"])
    L.new(lower.outputs["Result"], mix.inputs["A"])
    L.new(brick.outputs["Color"], mix.inputs["B"])
    L.new(gt.outputs[0], mix.inputs["Factor"])
    L.new(mix.outputs["Result"], grime.inputs["A"])
    L.new(tc.outputs["Object"], noise.inputs["Vector"])
    L.new(noise.outputs["Color"], grime.inputs["B"])
    L.new(grime.outputs["Result"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.45
    b.inputs["Metallic"].default_value = 0.15
    return m


def mat_screen(name, color, strength=3.0, lines=40.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    for n in list(N):
        N.remove(n)
    out = N.new("ShaderNodeOutputMaterial")
    em = N.new("ShaderNodeEmission")
    tc = N.new("ShaderNodeTexCoord")
    wave = N.new("ShaderNodeTexWave"); wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = lines
    noise = N.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 18
    mul = N.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
    ramp = N.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (color[0] * 0.15, color[1] * 0.15, color[2] * 0.15, 1)
    ramp.color_ramp.elements[1].color = (*color, 1)
    L.new(tc.outputs["Object"], wave.inputs["Vector"])
    L.new(tc.outputs["Object"], noise.inputs["Vector"])
    L.new(wave.outputs["Fac"], mul.inputs[0])
    L.new(noise.outputs["Fac"], mul.inputs[1])
    L.new(mul.outputs[0], ramp.inputs["Fac"])
    L.new(ramp.outputs["Color"], em.inputs["Color"])
    em.inputs["Strength"].default_value = strength
    L.new(em.outputs[0], out.inputs[0])
    return m


def mat_glass():
    m = bpy.data.materials.new("Glass")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.8, 0.95, 1.0, 1)
    b.inputs["Roughness"].default_value = 0.04
    b.inputs["Transmission Weight"].default_value = 1.0
    b.inputs["IOR"].default_value = 1.45
    return m


# ── geometry helpers ─────────────────────────────────────────────────────
def box(name, loc, size, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel; mod.segments = 2
    o.data.materials.append(mat)
    return o


def cyl(name, loc, r, h, mat, rot=(0, 0, 0), verts=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return o


def text(name, body, loc, rot, size, mat, extrude=0.004, align="CENTER"):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.size = size
    cu.extrude = extrude
    cu.align_x = align
    cu.align_y = "CENTER"
    o = bpy.data.objects.new(name, cu)
    o.location = loc
    o.rotation_euler = rot
    o.data.materials.append(mat)
    col.objects.link(o)
    return o


def area_light(name, loc, size, energy, color=(0.85, 0.93, 1.0)):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = "RECTANGLE"; ld.size = size[0]; ld.size_y = size[1]
    ld.energy = energy; ld.color = color
    o = bpy.data.objects.new(name, ld)
    o.location = loc
    col.objects.link(o)
    return o


def point_light(name, loc, energy, color, radius=0.05):
    ld = bpy.data.lights.new(name, "POINT")
    ld.energy = energy; ld.color = color; ld.shadow_soft_size = radius
    o = bpy.data.objects.new(name, ld)
    o.location = loc
    col.objects.link(o)
    return o


HOTSPOTS = {}
def hotspot(hid, loc):
    HOTSPOTS[hid] = loc


# ── materials ────────────────────────────────────────────────────────────
M_FLOOR = mat_floor()
M_WALL = mat_wall()
M_CEIL = mat_basic("Ceiling", (0.06, 0.065, 0.07), 0.8, 0.2)
M_HAZ = mat_hazard()
M_HAZ_SMALL = mat_hazard("HazardSmall", 14.0)
M_METAL = mat_basic("Metal", (0.42, 0.45, 0.48), 0.32, 0.9)
M_DARKMETAL = mat_basic("DarkMetal", (0.08, 0.085, 0.09), 0.4, 0.85)
M_LOCKER = mat_basic("Locker", (0.16, 0.24, 0.3), 0.38, 0.7)
M_DESK = mat_basic("Desk", (0.16, 0.16, 0.17), 0.5, 0.3)
M_DEADPANEL = mat_basic("DeadPanel", (0.25, 0.27, 0.28), 0.3, 0.0)
M_BLOOD = mat_basic("Blood", (0.12, 0.004, 0.004), 0.25, 0.0)
M_PAPER = mat_basic("Paper", (0.7, 0.68, 0.6), 0.8)
M_RED = mat_emit("RedBeacon", (1.0, 0.04, 0.02), 40.0)
M_REDTXT = mat_emit("RedText", (1.0, 0.08, 0.05), 6.0)
M_SCREEN = mat_screen("ScreenCyan", (0.1, 0.85, 1.0), 2.5)
M_SCREEN2 = mat_screen("ScreenGreen", (0.2, 1.0, 0.35), 2.0, 60)
M_SCREENRED = mat_screen("ScreenRed", (1.0, 0.1, 0.06), 2.5, 30)
M_TXT_CYAN = mat_emit("CyanText", (0.3, 0.95, 1.0), 4.0)
M_TXT_WHITE = mat_basic("PaintWhite", (0.85, 0.85, 0.82), 0.6)
M_TXT_BLACK = mat_basic("PaintBlack", (0.02, 0.02, 0.02), 0.6)
M_TXT_YELLOW = mat_basic("PaintYellow", (0.9, 0.6, 0.02), 0.5)
M_GLASS = mat_glass()
M_COLD = mat_emit("ColdGlow", (0.12, 0.35, 0.9), 0.9)
M_VIAL = mat_emit("Vial", (0.3, 1.0, 0.6), 6.0)
M_BARREL = mat_basic("Barrel", (0.75, 0.48, 0.03), 0.45, 0.4)
M_CRATE = mat_basic("Crate", (0.22, 0.24, 0.2), 0.7, 0.1)
M_LED_RED = mat_emit("LedRed", (1, 0.05, 0.02), 25)
M_LED_GREEN = mat_emit("LedGreen", (0.1, 1, 0.2), 15)

# ── shell ────────────────────────────────────────────────────────────────
box("Floor", (0, 0, -0.05), (2 * RX, 2 * RY, 0.1), M_FLOOR)
box("Ceiling", (0, 0, RZ + 0.05), (2 * RX, 2 * RY, 0.1), M_CEIL)
box("Wall_N", (0, RY + 0.05, RZ / 2), (2 * RX, 0.1, RZ), M_WALL)
box("Wall_S", (0, -RY - 0.05, RZ / 2), (2 * RX, 0.1, RZ), M_WALL)
box("Wall_E", (RX + 0.05, 0, RZ / 2), (0.1, 2 * RY, RZ), M_WALL)
box("Wall_W", (-RX - 0.05, 0, RZ / 2), (0.1, 2 * RY, RZ), M_WALL)
# skirting + hazard floor border
for nm, loc, sz in [
    ("Skirt_N", (0, RY - 0.02, 0.06), (2 * RX, 0.04, 0.12)),
    ("Skirt_S", (0, -RY + 0.02, 0.06), (2 * RX, 0.04, 0.12)),
    ("Skirt_W", (-RX + 0.02, 0, 0.06), (0.04, 2 * RY, 0.12)),
]:
    box(nm, loc, sz, M_DARKMETAL)
box("Haz_Door", (RX - 0.7, 0, 0.003), (0.35, 2.4, 0.006), M_HAZ)
# ceiling beams + light panels
for x in (-3.4, -1.1, 1.2, 3.5):
    box(f"Beam_{x}", (x, 0, RZ - 0.08), (0.18, 2 * RY, 0.16), M_DARKMETAL)
PANEL_POWER = {(-2.25, -1.7): 0.0, (-2.25, 1.7): 0.55, (0.05, -1.7): 1.0, (0.05, 1.7): 0.25, (2.35, -1.7): 0.0, (2.35, 1.7): 1.0}
for x in (-2.25, 0.05, 2.35):
    for y in (-1.7, 1.7):
        pw = PANEL_POWER[(x, y)]
        box(f"Panel_{x}_{y}", (x, y, RZ - 0.02), (1.3, 0.55, 0.03),
            mat_emit(f"Panel_{x}_{y}", (0.8, 0.9, 1.0), 7.0 * pw) if pw > 0 else M_DEADPANEL)
        if pw > 0:
            area_light(f"Area_{x}_{y}", (x, y, RZ - 0.06), (1.3, 0.55), 70 * pw)
# pipes along the north wall top
for i, z in enumerate((2.85, 2.7)):
    cyl(f"Pipe_N{i}", (0, RY - 0.18 - i * 0.12, z), 0.05, 2 * RX, M_METAL, rot=(0, math.pi / 2, 0), verts=16)

# ── EAST: sealed door with keypad (the exit) ─────────────────────────────
box("DoorFrame", (RX - 0.03, 0, 1.15), (0.08, 1.9, 2.3), M_DARKMETAL, 0.01)
box("Door_L", (RX - 0.08, -0.42, 1.08), (0.06, 0.82, 2.12), M_METAL, 0.01)
box("Door_R", (RX - 0.08, 0.42, 1.08), (0.06, 0.82, 2.12), M_METAL, 0.01)
box("DoorStripe", (RX - 0.115, 0, 1.0), (0.01, 1.66, 0.28), M_HAZ_SMALL)
box("DoorWindowL", (RX - 0.115, -0.42, 1.65), (0.012, 0.36, 0.32), M_GLASS)
box("DoorWindowR", (RX - 0.115, 0.42, 1.65), (0.012, 0.36, 0.32), M_GLASS)
text("DoorSign", "SEALED", (RX - 0.13, 0, 2.48), (math.pi / 2, 0, -math.pi / 2), 0.26, M_REDTXT)
box("Keypad", (RX - 0.06, 1.25, 1.35), (0.06, 0.26, 0.38), M_DARKMETAL, 0.01)
box("KeypadScreen", (RX - 0.095, 1.25, 1.45), (0.01, 0.2, 0.09), M_SCREENRED)
for r in range(3):
    for c in range(3):
        box(f"Key_{r}{c}", (RX - 0.095, 1.18 + c * 0.07, 1.34 - r * 0.06), (0.012, 0.05, 0.04), M_METAL)
hotspot("keypad", (RX - 0.1, 1.25, 1.4))
text("ExitText", "EXIT  ->  WING C", (RX - 0.13, 0, 2.75), (math.pi / 2, 0, -math.pi / 2), 0.14, M_TXT_WHITE)

# ── WEST: red emergency beacon (behind start view) ───────────────────────
cyl("BeaconBase", (-RX + 0.06, 0.0, 2.35), 0.12, 0.08, M_DARKMETAL, rot=(0, math.pi / 2, 0))
cyl("Beacon", (-RX + 0.14, 0.0, 2.35), 0.09, 0.14, M_RED, rot=(0, math.pi / 2, 0))
point_light("BeaconLight", (-RX + 0.35, 0.0, 2.35), 260, (1.0, 0.05, 0.02), 0.08)
text("EmergencySign", "CONTAINMENT BREACH", (-RX + 0.02, 0, 1.95), (math.pi / 2, 0, math.pi / 2), 0.2, M_REDTXT)
text("StationSign", "STATION 7-B", (-RX + 0.02, 0, 1.45), (math.pi / 2, 0, math.pi / 2), 0.34, M_TXT_WHITE)
text("StationSub", "INDUCTION BAY", (-RX + 0.02, 0, 1.15), (math.pi / 2, 0, math.pi / 2), 0.16, M_TXT_YELLOW)
hotspot("beacon", (-RX + 0.15, 0.0, 2.35))

# ── NORTH: terminal desk with monitors + recorder ────────────────────────
DX = 1.4
box("DeskTop", (DX, RY - 0.45, 0.76), (2.4, 0.8, 0.05), M_DESK, 0.008)
for lx in (DX - 1.1, DX + 1.1):
    box(f"DeskLeg_{lx}", (lx, RY - 0.45, 0.37), (0.05, 0.7, 0.74), M_DARKMETAL)
for i, mx in enumerate((DX - 0.7, DX, DX + 0.7)):
    ang = (0.25, 0.0, -0.25)[i]
    box(f"MonBody_{i}", (mx, RY - 0.25, 1.15), (0.62, 0.04, 0.4), M_DARKMETAL, 0.006).rotation_euler = (0, 0, ang)
    scr = box(f"MonScreen_{i}", (mx, RY - 0.275, 1.15), (0.56, 0.01, 0.34), M_SCREEN if i != 1 else M_SCREEN2)
    scr.rotation_euler = (0, 0, ang)
    box(f"MonStand_{i}", (mx, RY - 0.22, 0.88), (0.05, 0.05, 0.22), M_DARKMETAL)
text("ScreenText", "ARC-7 STORAGE\nOFFLINE", (DX, RY - 0.29, 1.17), (math.pi / 2, 0, 0), 0.055, M_TXT_CYAN, extrude=0.0)
hotspot("terminal", (DX, RY - 0.3, 1.15))
# recorder (audio log)
box("Recorder", (DX + 0.85, RY - 0.65, 0.81), (0.2, 0.12, 0.05), M_DARKMETAL, 0.006)
box("RecorderLED", (DX + 0.93, RY - 0.71, 0.84), (0.015, 0.006, 0.006), M_LED_RED)
point_light("RecorderGlow", (DX + 0.93, RY - 0.75, 0.86), 0.4, (1, 0.05, 0.02))
hotspot("recorder", (DX + 0.85, RY - 0.65, 0.83))
box("Chair", (DX - 0.5, RY - 1.6, 0.04), (0.45, 0.45, 0.07), M_DARKMETAL, 0.02).rotation_euler = (0, 0, 0.7)
box("ChairBack", (DX - 0.85, RY - 1.95, 0.04), (0.45, 0.55, 0.05), M_DARKMETAL, 0.02).rotation_euler = (0, 0, 0.7)
# ARC-7 cold storage unit
CX = -2.6
box("ColdUnit", (CX, RY - 0.4, 1.0), (1.1, 0.7, 2.0), M_METAL, 0.01)
box("ColdInterior", (CX, RY - 0.36, 1.05), (0.92, 0.55, 1.65), M_COLD)
box("ColdGlass", (CX, RY - 0.76, 1.05), (0.96, 0.02, 1.7), M_GLASS)
for r, z in enumerate((0.55, 1.0, 1.45)):
    box(f"Shelf_{r}", (CX, RY - 0.4, z - 0.12), (0.9, 0.5, 0.02), M_METAL)
    for k in range(6):
        if (r, k) in ((1, 2), (1, 3), (2, 5)):
            continue   # missing vials
        cyl(f"Vial_{r}_{k}", (CX - 0.35 + k * 0.14, RY - 0.45, z), 0.025, 0.2, M_VIAL, verts=12)
text("ColdLabel", "ARC-7", (CX, RY - 0.78, 2.15), (math.pi / 2, 0, 0), 0.16, M_TXT_BLACK)
area_light("ColdSpill", (CX, RY - 0.9, 1.05), (0.9, 1.6), 25, (0.3, 0.6, 1.0)).rotation_euler = (math.pi / 2, 0, 0)
hotspot("coldunit", (CX, RY - 0.78, 1.1))

# ── SOUTH: lockers + crates + barrels ────────────────────────────────────
for i in range(6):
    lx = -2.0 + i * 0.62
    if i == 3:
        box(f"Locker_{i}", (lx, -RY + 0.03, 0.95), (0.58, 0.04, 1.9), M_LOCKER, 0.01)
        continue
    box(f"Locker_{i}", (lx, -RY + 0.3, 0.95), (0.58, 0.55, 1.9), M_LOCKER, 0.01)
    for v in range(4):
        box(f"Vent_{i}_{v}", (lx, -RY + 0.575, 1.62 - v * 0.05), (0.32, 0.005, 0.015), M_DARKMETAL)
    box(f"Handle_{i}", (lx + 0.2, -RY + 0.585, 1.0), (0.02, 0.02, 0.16), M_METAL)
    text(f"LockerNo_{i}", f"0{i + 1}", (lx, -RY + 0.58, 1.78), (math.pi / 2, 0, math.pi), 0.09, M_TXT_WHITE, extrude=0.001)
# locker 04 door slightly ajar with a glow
_lx = -2.0 + 3 * 0.62
bpy.data.objects["Locker_3"].scale = (1, 1, 1)
box("LockerInside", (_lx, -RY + 0.3, 0.95), (0.54, 0.52, 1.86), M_DARKMETAL)
box("LockerNote", (_lx, -RY + 0.3, 1.25), (0.18, 0.005, 0.24), M_PAPER).location.y = -RY + 0.06
point_light("LockerLamp", (-2.0 + 3 * 0.62, -RY + 0.75, 1.3), 6, (1.0, 0.65, 0.2), 0.03)
hotspot("locker", (-2.0 + 3 * 0.62, -RY + 0.6, 1.25))
text("LockerSign", "PERSONNEL LOCKERS", (-0.45, -RY + 0.02, 2.35), (math.pi / 2, 0, math.pi), 0.16, M_TXT_WHITE)
for i, (bx, by) in enumerate(((3.6, -2.7), (4.15, -2.95), (3.9, -2.25))):
    cyl(f"Barrel_{i}", (bx, by, 0.45), 0.29, 0.9, M_BARREL)
    cyl(f"BarrelRim_{i}", (bx, by, 0.88), 0.3, 0.03, M_DARKMETAL)
    cyl(f"BarrelBand_{i}", (bx, by, 0.5), 0.295, 0.12, M_HAZ_SMALL)
box("Crate1", (-4.2, -2.8, 0.35), (0.9, 0.9, 0.7), M_CRATE, 0.02)
box("Crate2", (-4.25, -2.75, 1.0), (0.6, 0.6, 0.6), M_CRATE, 0.02)
text("CrateLabel", "BIOHAZARD", (-4.2, -2.34, 0.35), (math.pi / 2, 0, 0), 0.1, M_TXT_YELLOW)
box("Gurney", (-3.3, -1.6, 0.75), (0.7, 1.9, 0.06), M_METAL, 0.01)
for gx in (-3.6, -3.0):
    for gy in (-2.45, -0.75):
        box(f"GurneyLeg_{gx}_{gy}", (gx, gy, 0.37), (0.04, 0.04, 0.74), M_DARKMETAL)
box("Sheet", (-3.3, -1.75, 0.8), (0.66, 1.5, 0.04), M_PAPER, 0.02)
# ── outbreak dressing: blood, papers, knocked chair, red floor strips ──
import random
random.seed(7)
for i, (x, y, sx, sy, rz) in enumerate([(-3.1, -0.55, 0.9, 0.35, 0.4), (-2.6, 0.2, 0.25, 0.18, 1.0),
                                       (3.9, 0.9, 0.6, 0.22, -0.3), (0.6, -1.2, 0.35, 0.2, 2.1), (4.3, -0.3, 0.3, 0.6, 0.2)]):
    b = box(f"BloodPool_{i}", (x, y, 0.002), (sx, sy, 0.002), M_BLOOD)
    b.rotation_euler = (0, 0, rz)
    mod = b.modifiers.new("smooth", "SUBSURF"); mod.levels = 3
for i, (sy, sz, h) in enumerate(((-0.62, 1.25, 0.5), (-0.5, 1.15, 0.35), (-0.72, 1.1, 0.28))):
    box(f"BloodSmear_{i}", (RX - 0.112, sy, sz), (0.002, 0.045, h), M_BLOOD)
for i in range(22):
    px, py = random.uniform(-4, 4), random.uniform(-3, 3)
    if min((px + 2.3) ** 2 + (py + 0.3) ** 2, (px - 2.6) ** 2 + (py - 0.5) ** 2) < 1.4:
        continue
    p = box(f"Paper_{i}", (px, py, 0.004), (0.21, 0.29, 0.002), M_PAPER)
    p.rotation_euler = (random.uniform(-0.05, 0.05), random.uniform(-0.05, 0.05), random.uniform(0, 6.28))
for ex in (-4.4, -1.4, 1.6):
    box(f"FloorStripN_{ex}", (ex, RY - 0.06, 0.13), (1.6, 0.02, 0.02), mat_emit("RedStrip", (1, 0.05, 0.03), 4))
    box(f"FloorStripS_{ex}", (ex, -RY + 0.06, 0.13), (1.6, 0.02, 0.02), mat_emit("RedStrip2", (1, 0.05, 0.03), 4))

# ── world + render settings ──────────────────────────────────────────────
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.005, 0.007, 1)
_vol = world.node_tree.nodes.new("ShaderNodeVolumePrincipled")
_vol.inputs["Density"].default_value = 0.035
_vol.inputs["Color"].default_value = (0.8, 0.85, 0.9, 1)
world.node_tree.links.new(_vol.outputs[0], world.node_tree.nodes["World Output"].inputs["Volume"])

scene.render.engine = "CYCLES"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for dev_type in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = dev_type
            prefs.get_devices()
            if any(d.type == dev_type for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == dev_type
                scene.cycles.device = "GPU"
                print("[render] using", dev_type)
                break
        except Exception:
            continue
except Exception as e:
    print("[render] GPU setup failed, CPU fallback", e)

scene.cycles.samples = 48 if PREVIEW else 384
scene.cycles.use_adaptive_sampling = True
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.render.resolution_x = 2048 if PREVIEW else 4096
scene.render.resolution_y = 1024 if PREVIEW else 2048
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
try:
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass
scene.view_settings.exposure = 0.6
scene.cycles.volume_bounces = 1

# ── nodes (viewpoints) ───────────────────────────────────────────────────
NODES = {
    "entry": (-2.3, -0.3, 1.6),
    "door": (2.6, 0.5, 1.6),
}
cam_data = bpy.data.cameras.new("Pano")
cam_data.type = "PANO"
try:
    cam_data.panorama_type = "EQUIRECTANGULAR"
except Exception:
    cam_data.cycles.panorama_type = "EQUIRECTANGULAR"
cam = bpy.data.objects.new("PanoCam", cam_data)
col.objects.link(cam)
cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)   # faces +X
scene.camera = cam


def to_three(p):
    return [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]


layout = {
    "room": "tutorial",
    "nodes": {k: {"position": to_three(v), "image": f"/rooms/tutorial/{k}.jpg"} for k, v in NODES.items()},
    "hotspots": {k: {"position": to_three(v)} for k, v in HOTSPOTS.items()},
}
with open(LAYOUT, "w") as f:
    json.dump(layout, f, indent=2)
print("[layout] wrote", LAYOUT)

only = [a.split("=", 1)[1] for a in ARGS if a.startswith("--node=")]
for name, pos in NODES.items():
    if only and name not in only:
        continue
    cam.location = pos
    scene.render.filepath = os.path.join(OUT, f"tutorial_{name}{'_preview' if PREVIEW else ''}.png")
    bpy.ops.render.render(write_still=True)
    print("[render] done", name)
