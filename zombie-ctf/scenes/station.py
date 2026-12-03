"""
Shared building kit for Station 7-B 360° rooms.

A room script does:
    import station as S
    S.begin("lab", size=(9, 7, 3.4))
    ... build with S.box / S.cyl / S.monitor / S.anchor / S.hotspot ...
    S.finish(nodes={"main": (0, 0, 1.6)})

finish() writes src/rooms/<room>.layout.json (three.js coords) and renders one
equirectangular panorama per node into scenes/out/<room>_<node>.png.

Anchors are flat rectangles on walls/screens where the game draws per-team,
per-role content at runtime (numbers, UV writing, live ECG, waveforms...).
Spots are floor positions with a clear line of sight from every node, used to
stand teammates' avatars in the room.
"""
import bpy, math, json, os, sys, random
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = "--preview" in ARGS
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)

PI = math.pi
ROOM = None
SIZE = (5.0, 3.5, 3.2)
HOTSPOTS, ANCHORS, ONLY = {}, {}, {}
col = None
scene = None
M = {}

FACING_ROT = {
    "-y": (PI / 2, 0, 0),
    "+y": (PI / 2, 0, PI),
    "-x": (PI / 2, 0, -PI / 2),
    "+x": (PI / 2, 0, PI / 2),
    "+z": (0, 0, 0),
}
FACING_VEC = {"-y": (0, -1, 0), "+y": (0, 1, 0), "-x": (-1, 0, 0), "+x": (1, 0, 0), "+z": (0, 0, 1)}


def to_three(p):
    return [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]


# ── materials ────────────────────────────────────────────────────────────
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


def mat_grimy(name, color, rough=0.5, metal=0.6, grime=0.6, scale=4.0, streak=True):
    """Metal/paint with dirt, rust streaks and roughness variation."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord")
    mp = N.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale * (0.15 if streak else 1))
    L.new(tc.outputs["Object"], mp.inputs["Vector"])
    noise = N.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 3.0
    noise.inputs["Detail"].default_value = 12.0
    L.new(mp.outputs["Vector"], noise.inputs["Vector"])
    ramp = N.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (0.18, 0.11, 0.06, 1)
    ramp.color_ramp.elements[1].position = 0.7
    ramp.color_ramp.elements[1].color = (*color, 1)
    L.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs["Factor"].default_value = grime
    mix.inputs["A"].default_value = (*color, 1)
    L.new(ramp.outputs["Color"], mix.inputs["B"])
    L.new(mix.outputs["Result"], b.inputs["Base Color"])
    rr = N.new("ShaderNodeMapRange")
    rr.inputs["To Min"].default_value = rough * 0.6
    rr.inputs["To Max"].default_value = min(1.0, rough * 1.5)
    L.new(noise.outputs["Fac"], rr.inputs["Value"])
    L.new(rr.outputs["Result"], b.inputs["Roughness"])
    b.inputs["Metallic"].default_value = metal
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.15
    L.new(noise.outputs["Fac"], bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def mat_floor(tile=0.6, base=(0.1, 0.105, 0.11), wet=0.55):
    """Concrete tiles with wet puddles that mirror the lights."""
    m = bpy.data.materials.new("Floor")
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord")
    brick = N.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = 1.0 / tile
    brick.inputs["Mortar Size"].default_value = 0.01
    brick.inputs["Brick Width"].default_value = 1.0
    brick.inputs["Row Height"].default_value = 1.0
    brick.inputs["Color1"].default_value = (*base, 1)
    brick.inputs["Color2"].default_value = (base[0] * 0.85, base[1] * 0.85, base[2] * 0.85, 1)
    brick.inputs["Mortar"].default_value = (0.025, 0.025, 0.027, 1)
    noise = N.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.0
    noise.inputs["Detail"].default_value = 12.0
    dirt = N.new("ShaderNodeMix"); dirt.data_type = "RGBA"; dirt.blend_type = "MULTIPLY"
    dirt.inputs["Factor"].default_value = 0.6
    L.new(tc.outputs["Object"], brick.inputs["Vector"])
    L.new(tc.outputs["Object"], noise.inputs["Vector"])
    L.new(brick.outputs["Color"], dirt.inputs["A"])
    L.new(noise.outputs["Color"], dirt.inputs["B"])
    # puddles
    pn = N.new("ShaderNodeTexNoise"); pn.inputs["Scale"].default_value = 0.55
    pn.inputs["Detail"].default_value = 4.0
    L.new(tc.outputs["Object"], pn.inputs["Vector"])
    pr = N.new("ShaderNodeValToRGB")
    pr.color_ramp.elements[0].position = wet
    pr.color_ramp.elements[0].color = (0.55, 0.55, 0.55, 1)
    pr.color_ramp.elements[1].position = wet + 0.04
    pr.color_ramp.elements[1].color = (0.03, 0.03, 0.03, 1)
    L.new(pn.outputs["Fac"], pr.inputs["Fac"])
    L.new(pr.outputs["Color"], b.inputs["Roughness"])
    darken = N.new("ShaderNodeMix"); darken.data_type = "RGBA"; darken.blend_type = "MULTIPLY"
    darken.inputs["Factor"].default_value = 1.0
    inv = N.new("ShaderNodeMapRange")
    inv.inputs["From Min"].default_value = 0.03
    inv.inputs["From Max"].default_value = 0.55
    inv.inputs["To Min"].default_value = 0.55
    inv.inputs["To Max"].default_value = 1.0
    sep = N.new("ShaderNodeSeparateColor")
    L.new(pr.outputs["Color"], sep.inputs[0])
    L.new(sep.outputs[0], inv.inputs["Value"])
    L.new(dirt.outputs["Result"], darken.inputs["A"])
    comb = N.new("ShaderNodeCombineColor")
    for i in range(3):
        L.new(inv.outputs["Result"], comb.inputs[i])
    L.new(comb.outputs[0], darken.inputs["B"])
    L.new(darken.outputs["Result"], b.inputs["Base Color"])
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.2
    L.new(noise.outputs["Fac"], bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def mat_wall(color=(0.36, 0.38, 0.39), lower=(0.3, 0.38, 0.4), panel=1.6):
    """Painted panel wall with a darker dado, seams and grime streaks."""
    m = bpy.data.materials.new("Wall")
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord")
    brick = N.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = 1.0 / panel
    brick.inputs["Mortar Size"].default_value = 0.004
    brick.inputs["Brick Width"].default_value = 1.0
    brick.inputs["Row Height"].default_value = 1.7
    brick.inputs["Color1"].default_value = (*color, 1)
    brick.inputs["Color2"].default_value = (color[0] * 0.9, color[1] * 0.9, color[2] * 0.9, 1)
    brick.inputs["Mortar"].default_value = (0.08, 0.085, 0.09, 1)
    sep = N.new("ShaderNodeSeparateXYZ")
    gt = N.new("ShaderNodeMath"); gt.operation = "GREATER_THAN"; gt.inputs[1].default_value = 1.05
    lowm = N.new("ShaderNodeMix"); lowm.data_type = "RGBA"; lowm.blend_type = "MULTIPLY"
    lowm.inputs["Factor"].default_value = 1.0
    lowm.inputs["B"].default_value = (*lower, 1)
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"
    L.new(tc.outputs["Object"], brick.inputs["Vector"])
    L.new(tc.outputs["Object"], sep.inputs[0])
    L.new(sep.outputs["Z"], gt.inputs[0])
    L.new(brick.outputs["Color"], lowm.inputs["A"])
    L.new(lowm.outputs["Result"], mix.inputs["A"])
    L.new(brick.outputs["Color"], mix.inputs["B"])
    L.new(gt.outputs[0], mix.inputs["Factor"])
    # vertical grime streaks
    mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (2.0, 2.0, 0.45)
    L.new(tc.outputs["Object"], mp.inputs["Vector"])
    noise = N.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 4.0
    noise.inputs["Detail"].default_value = 10.0
    L.new(mp.outputs["Vector"], noise.inputs["Vector"])
    gr = N.new("ShaderNodeValToRGB")
    gr.color_ramp.elements[0].position = 0.3
    gr.color_ramp.elements[0].color = (0.55, 0.5, 0.44, 1)
    gr.color_ramp.elements[1].position = 0.65
    gr.color_ramp.elements[1].color = (1, 1, 1, 1)
    L.new(noise.outputs["Fac"], gr.inputs["Fac"])
    grime = N.new("ShaderNodeMix"); grime.data_type = "RGBA"; grime.blend_type = "MULTIPLY"
    grime.inputs["Factor"].default_value = 1.0
    L.new(mix.outputs["Result"], grime.inputs["A"])
    L.new(gr.outputs["Color"], grime.inputs["B"])
    L.new(grime.outputs["Result"], b.inputs["Base Color"])
    rr = N.new("ShaderNodeMapRange")
    rr.inputs["To Min"].default_value = 0.3
    rr.inputs["To Max"].default_value = 0.75
    L.new(noise.outputs["Fac"], rr.inputs["Value"])
    L.new(rr.outputs["Result"], b.inputs["Roughness"])
    b.inputs["Metallic"].default_value = 0.2
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.25
    L.new(brick.outputs["Fac"], bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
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


def mat_glass(tint=(0.8, 0.95, 1.0), rough=0.04):
    m = bpy.data.materials.new("Glass")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*tint, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Transmission Weight"].default_value = 1.0
    b.inputs["IOR"].default_value = 1.45
    return m


def mat_liquid(name, color, strength=1.5):
    """Glowing murky liquid (volume + emission) for tanks and vials."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Transmission Weight"].default_value = 0.9
    b.inputs["Roughness"].default_value = 0.1
    b.inputs["Emission Color"].default_value = (*color, 1)
    b.inputs["Emission Strength"].default_value = strength
    return m


def standard_materials():
    M.update(
        floor=mat_floor(),
        wall=mat_wall(),
        ceil=mat_grimy("Ceiling", (0.05, 0.055, 0.06), 0.8, 0.3, 0.4),
        haz=mat_hazard(),
        haz_small=mat_hazard("HazardSmall", 14.0),
        metal=mat_grimy("Metal", (0.42, 0.45, 0.48), 0.35, 0.9, 0.35),
        darkmetal=mat_grimy("DarkMetal", (0.07, 0.075, 0.08), 0.42, 0.85, 0.3),
        rust=mat_grimy("Rust", (0.3, 0.12, 0.05), 0.7, 0.4, 0.8, 6.0),
        steel=mat_basic("Steel", (0.6, 0.62, 0.64), 0.18, 1.0),
        red_paint=mat_grimy("RedPaint", (0.45, 0.03, 0.02), 0.45, 0.2, 0.5),
        yellow_paint=mat_grimy("YellowPaint", (0.75, 0.5, 0.02), 0.5, 0.1, 0.5),
        white_paint=mat_grimy("WhitePaint", (0.6, 0.62, 0.6), 0.55, 0.05, 0.45),
        teal_paint=mat_grimy("TealPaint", (0.08, 0.22, 0.24), 0.45, 0.5, 0.4),
        desk=mat_grimy("Desk", (0.14, 0.14, 0.15), 0.5, 0.3, 0.3),
        deadpanel=mat_basic("DeadPanel", (0.2, 0.22, 0.23), 0.3, 0.0),
        blood=mat_basic("Blood", (0.03, 0.0015, 0.0015), 0.07, 0.0),
        blood_dry=mat_basic("BloodDry", (0.03, 0.003, 0.002), 0.45, 0.0),
        paper=mat_basic("Paper", (0.7, 0.68, 0.6), 0.8),
        cardboard=mat_grimy("Cardboard", (0.35, 0.25, 0.14), 0.85, 0.0, 0.4),
        rubber=mat_basic("Rubber", (0.02, 0.02, 0.02), 0.7, 0.0),
        plate=mat_grimy("Plate", (0.55, 0.57, 0.58), 0.35, 0.85, 0.25),
        blank_screen=mat_screen("BlankScreen", (0.05, 0.25, 0.3), 0.6, 80),
        red_beacon=mat_emit("RedBeacon", (1.0, 0.04, 0.02), 40.0),
        red_txt=mat_emit("RedText", (1.0, 0.08, 0.05), 6.0),
        cyan_txt=mat_emit("CyanText", (0.3, 0.95, 1.0), 4.0),
        green_txt=mat_emit("GreenText", (0.3, 1.0, 0.45), 4.0),
        amber_txt=mat_emit("AmberText", (1.0, 0.55, 0.1), 5.0),
        screen_cyan=mat_screen("ScreenCyan", (0.1, 0.85, 1.0), 2.5),
        screen_green=mat_screen("ScreenGreen", (0.2, 1.0, 0.35), 2.0, 60),
        screen_red=mat_screen("ScreenRed", (1.0, 0.1, 0.06), 2.5, 30),
        screen_amber=mat_screen("ScreenAmber", (1.0, 0.55, 0.1), 2.2, 50),
        txt_white=mat_basic("PaintWhiteTxt", (0.85, 0.85, 0.82), 0.6),
        txt_black=mat_basic("PaintBlackTxt", (0.02, 0.02, 0.02), 0.6),
        txt_yellow=mat_basic("PaintYellowTxt", (0.9, 0.6, 0.02), 0.5),
        glass=mat_glass(),
        frosted=mat_glass((0.85, 0.9, 0.95), 0.35),
        led_red=mat_emit("LedRed", (1, 0.05, 0.02), 25),
        led_green=mat_emit("LedGreen", (0.1, 1, 0.2), 15),
        led_amber=mat_emit("LedAmber", (1, 0.5, 0.05), 18),
        led_blue=mat_emit("LedBlue", (0.1, 0.4, 1.0), 18),
        strip_red=mat_emit("RedStrip", (1, 0.05, 0.03), 4),
        barrel=mat_grimy("Barrel", (0.75, 0.48, 0.03), 0.45, 0.4, 0.5),
        barrel_blue=mat_grimy("BarrelBlue", (0.05, 0.15, 0.45), 0.45, 0.4, 0.5),
        crate=mat_grimy("Crate", (0.22, 0.24, 0.2), 0.7, 0.1, 0.5),
        fabric=mat_grimy("Fabric", (0.35, 0.45, 0.42), 0.9, 0.0, 0.5, 8.0, False),
        sheet=mat_grimy("Sheet", (0.62, 0.64, 0.6), 0.85, 0.0, 0.35, 6.0, False),
        hazmat=mat_grimy("Hazmat", (0.8, 0.55, 0.05), 0.6, 0.0, 0.4, 6.0, False),
        cork=mat_grimy("Cork", (0.35, 0.22, 0.12), 0.9, 0.0, 0.3, 30.0, False),
        wood=mat_grimy("Wood", (0.22, 0.13, 0.07), 0.6, 0.0, 0.4, 12.0),
    )


# ── geometry ─────────────────────────────────────────────────────────────
def box(name, loc, size, mat, bevel=0.0, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel; mod.segments = 2
    if rot:
        o.rotation_euler = rot
    o.data.materials.append(mat)
    return o


def cyl(name, loc, r, h, mat, rot=(0, 0, 0), verts=32, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    if smooth:
        bpy.ops.object.shade_smooth()
    return o


def sphere(name, loc, r, mat, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=24, ring_count=12)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return o


def torus(name, loc, R, r, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot,
                                     major_segments=32, minor_segments=10)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return o


def text(name, body, loc, facing_or_rot, size, mat, extrude=0.003, align="CENTER", font=None):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.size = size
    cu.extrude = extrude
    cu.align_x = align
    cu.align_y = "CENTER"
    if font:
        cu.font = font
    o = bpy.data.objects.new(name, cu)
    o.location = loc
    o.rotation_euler = FACING_ROT[facing_or_rot] if isinstance(facing_or_rot, str) else facing_or_rot
    o.data.materials.append(mat)
    col.objects.link(o)
    return o


def curve_tube(name, pts, r, mat):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 3
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    o = bpy.data.objects.new(name, cu)
    o.data.materials.append(mat)
    col.objects.link(o)
    return o


def area_light(name, loc, size, energy, color=(0.85, 0.93, 1.0), rot=(0, 0, 0)):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = "RECTANGLE"; ld.size = size[0]; ld.size_y = size[1]
    ld.energy = energy; ld.color = color
    o = bpy.data.objects.new(name, ld)
    o.location = loc
    o.rotation_euler = rot
    col.objects.link(o)
    return o


def point_light(name, loc, energy, color, radius=0.05):
    ld = bpy.data.lights.new(name, "POINT")
    ld.energy = energy; ld.color = color; ld.shadow_soft_size = radius
    o = bpy.data.objects.new(name, ld)
    o.location = loc
    col.objects.link(o)
    return o


def spot_light(name, loc, target, energy, color, angle=40, blend=0.4, radius=0.05):
    ld = bpy.data.lights.new(name, "SPOT")
    ld.energy = energy; ld.color = color; ld.spot_size = math.radians(angle)
    ld.spot_blend = blend; ld.shadow_soft_size = radius
    o = bpy.data.objects.new(name, ld)
    o.location = loc
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    col.objects.link(o)
    return o


def hotspot(hid, loc, only=None):
    HOTSPOTS[hid] = tuple(loc)
    if only:
        ONLY[hid] = list(only)


def anchor(aid, center, facing, w, h, up=(0, 0, 1), backing=None, offset=0.006, only=None):
    """Register a runtime drawing surface. `facing` is the direction the surface faces.
    `only` limits which nodes may show it (default: every node with a clear line of sight)."""
    n = Vector(FACING_VEC[facing])
    c = Vector(center) + n * offset
    ANCHORS[aid] = {"position": to_three(c), "normal": to_three(n), "up": to_three(up), "size": [w, h]}
    if only:
        ONLY[aid] = list(only)
    if backing is not None:
        rot = FACING_ROT[facing]
        p = box(f"Anchor_{aid}", tuple(Vector(center) - n * 0.002), (w, 0.004, h) if facing in ("-y", "+y") else
                ((0.004, w, h) if facing in ("-x", "+x") else (w, h, 0.004)), backing)
        del rot
        return p


# ── composite props ──────────────────────────────────────────────────────
def _wall_line(name, a, b, h, gaps, mat, t, z0=0.0, lintel=None):
    """Straight axis-aligned wall a→b, leaving gaps [(from,to)] along it; optional lintel above gaps."""
    (x1, y1), (x2, y2) = a, b
    horiz = abs(y2 - y1) < 1e-6
    L_ = abs(x2 - x1) if horiz else abs(y2 - y1)
    cuts = sorted(gaps or [])
    segs, cur = [], 0.0
    for g0, g1 in cuts:
        if g0 > cur: segs.append((cur, g0))
        cur = max(cur, g1)
    if cur < L_: segs.append((cur, L_))
    def place(nm, u0, u1, za, zb, m=mat, tt=t):
        um = (u0 + u1) / 2; ul = u1 - u0
        if ul <= 0.001 or zb - za <= 0.001: return
        if horiz: box(nm, (min(x1, x2) + um, y1, (za + zb) / 2), (ul, tt, zb - za), m)
        else: box(nm, (x1, min(y1, y2) + um, (za + zb) / 2), (tt, ul, zb - za), m)
    for i, (u0, u1) in enumerate(segs):
        place(f"{name}_{i}", u0, u1, z0, z0 + h)
    if lintel:
        for i, (g0, g1) in enumerate(cuts):
            place(f"{name}_lintel{i}", g0, g1, lintel, z0 + h)
            for k, u in enumerate((g0, g1)):
                place(f"{name}_post{i}{k}", u - 0.06, u + 0.06, 0, lintel, M["darkmetal"], t + 0.04)
            place(f"{name}_haz{i}", g0, g1, lintel - 0.02, lintel + 0.14, M["haz_small"], t + 0.03)


def shell(rx, ry, rz, wall=None, floor=None, skirt=True, beams=True, gaps=None, center=(0.0, 0.0), skip=(), name="", lintel=2.35):
    """Room box centred on `center`. gaps={"N"/"S"/"E"/"W": [(from,to)]} in metres measured from the west/south end
    of that wall. `skip` leaves walls out (when a neighbouring room's wall is shared)."""
    wall = wall or M["wall"]; floor = floor or M["floor"]
    cx, cy = center
    gaps = gaps or {}
    n = name
    box(f"{n}Floor", (cx, cy, -0.05), (2 * rx + 0.4, 2 * ry + 0.4, 0.1), floor)
    box(f"{n}Ceiling", (cx, cy, rz + 0.05), (2 * rx + 0.4, 2 * ry + 0.4, 0.1), M["ceil"])
    W = {
        "N": ((cx - rx - 0.1, cy + ry + 0.05), (cx + rx + 0.1, cy + ry + 0.05)),
        "S": ((cx - rx - 0.1, cy - ry - 0.05), (cx + rx + 0.1, cy - ry - 0.05)),
        "E": ((cx + rx + 0.05, cy - ry - 0.1), (cx + rx + 0.05, cy + ry + 0.1)),
        "W": ((cx - rx - 0.05, cy - ry - 0.1), (cx - rx - 0.05, cy + ry + 0.1)),
    }
    for k, (a_, b_) in W.items():
        if k in skip: continue
        g = [(g0 + 0.1, g1 + 0.1) for g0, g1 in gaps.get(k, [])]  # wall lines start 0.1 m before the room edge
        _wall_line(f"{n}Wall_{k}", a_, b_, rz, g, wall, 0.1, lintel=lintel if g else None)
    if skirt:
        S_ = {
            "N": ((cx - rx, cy + ry - 0.02), (cx + rx, cy + ry - 0.02)), "S": ((cx - rx, cy - ry + 0.02), (cx + rx, cy - ry + 0.02)),
            "E": ((cx + rx - 0.02, cy - ry), (cx + rx - 0.02, cy + ry)), "W": ((cx - rx + 0.02, cy - ry), (cx - rx + 0.02, cy + ry)),
        }
        for k, (a_, b_) in S_.items():
            if k in skip: continue
            _wall_line(f"{n}Skirt_{k}", a_, b_, 0.12, gaps.get(k, []), M["darkmetal"], 0.04)
    if beams:
        nb = max(2, int(rx * 2 / 2.3))
        for i in range(nb + 1):
            x = cx - rx + 0.3 + i * (2 * rx - 0.6) / nb
            box(f"{n}Beam_{i}", (x, cy, rz - 0.08), (0.18, 2 * ry, 0.16), M["darkmetal"])


def annex(name, center, rx, ry, rz, shared, wall=None, floor=None, gaps=None, beams=True):
    """A side room built against a main-room wall. `shared` is this room's side that touches the main room
    (that wall is left out; cut the doorway into the main room's wall)."""
    shell(rx, ry, rz, wall=wall, floor=floor, beams=beams, gaps=gaps, center=center, skip=(shared,), name=name + "_")


def partition(name, a, b, h, gaps=(), mat=None, t=0.14, lintel=2.35):
    """Axis-aligned interior wall from a=(x,y) to b=(x,y) with doorway gaps [(from,to) metres along the wall]."""
    mat = mat or M["wall"]
    (x1, y1), (x2, y2) = a, b
    horiz = abs(y2 - y1) < 1e-6
    L_ = abs(x2 - x1) if horiz else abs(y2 - y1)
    cuts = sorted(gaps)
    segs, cur = [], 0.0
    for g0, g1 in cuts:
        if g0 > cur: segs.append((cur, g0))
        cur = max(cur, g1)
    if cur < L_: segs.append((cur, L_))
    def place(nm, u0, u1, z0, z1):
        um = (u0 + u1) / 2; ul = u1 - u0
        if horiz:
            box(nm, (min(x1, x2) + um, y1, (z0 + z1) / 2), (ul, t, z1 - z0), mat)
        else:
            box(nm, (x1, min(y1, y2) + um, (z0 + z1) / 2), (t, ul, z1 - z0), mat)
    for i, (u0, u1) in enumerate(segs):
        place(f"{name}_{i}", u0, u1, 0, h)
    for i, (g0, g1) in enumerate(cuts):
        place(f"{name}_lintel{i}", g0, g1, lintel, h)
        # door frame posts + hazard stripe on the lintel
        for k, u in enumerate((g0, g1)):
            place(f"{name}_post{i}{k}", u - 0.05, u + 0.05, 0, lintel)
        if horiz:
            box(f"{name}_haz{i}", (min(x1, x2) + (g0 + g1) / 2, y1, lintel + 0.08), (g1 - g0, t + 0.02, 0.14), M["haz_small"])
        else:
            box(f"{name}_haz{i}", (x1, min(y1, y2) + (g0 + g1) / 2, lintel + 0.08), (t + 0.02, g1 - g0, 0.14), M["haz_small"])


def light_panel(name, x, y, z, power, w=1.3, d=0.5, color=(0.8, 0.9, 1.0)):
    if power <= 0:
        box(name, (x, y, z), (w, d, 0.03), M["deadpanel"])
        return
    box(name, (x, y, z), (w, d, 0.03), mat_emit(name, color, 5.0 * power))
    area_light(f"L_{name}", (x, y, z - 0.05), (w, d), 40 * power, color)


def emergency_beacon(name, loc, facing, energy=220):
    n = Vector(FACING_VEC[facing])
    base = Vector(loc)
    rot = {"+x": (0, PI / 2, 0), "-x": (0, PI / 2, 0), "+y": (PI / 2, 0, 0), "-y": (PI / 2, 0, 0), "+z": (0, 0, 0)}[facing]
    cyl(f"{name}_base", tuple(base), 0.11, 0.06, M["darkmetal"], rot=rot)
    cyl(f"{name}_lamp", tuple(base + n * 0.08), 0.08, 0.12, M["red_beacon"], rot=rot)
    point_light(f"{name}_light", tuple(base + n * 0.35), energy, (1.0, 0.05, 0.02), 0.08)


def monitor(name, loc, facing, w=0.6, h=0.38, screen=None, anchor_id=None, stand=True, tilt=0.0):
    """Wall/desk monitor. If anchor_id, the screen is a runtime anchor with a dim blank screen."""
    n = Vector(FACING_VEC[facing])
    c = Vector(loc)
    depth = 0.05
    if facing in ("-y", "+y"):
        box(f"{name}_body", tuple(c - n * 0.01), (w + 0.05, depth, h + 0.05), M["darkmetal"], 0.006)
        box(f"{name}_scr", tuple(c + n * 0.017), (w, 0.004, h), screen or M["blank_screen"])
    else:
        box(f"{name}_body", tuple(c - n * 0.01), (depth, w + 0.05, h + 0.05), M["darkmetal"], 0.006)
        box(f"{name}_scr", tuple(c + n * 0.017), (0.004, w, h), screen or M["blank_screen"])
    if stand:
        box(f"{name}_stand", (c.x - n.x * 0.05, c.y - n.y * 0.05, c.z - h / 2 - 0.12), (0.05, 0.05, 0.22), M["darkmetal"])
    if anchor_id:
        anchor(anchor_id, tuple(c + n * 0.02), facing, w * 0.96, h * 0.94)
        point_light(f"{name}_glow", tuple(c + n * 0.25), 2.5, (0.3, 0.8, 1.0), 0.2)


def desk(name, loc, w, d, h=0.76, rotz=0.0, mat=None):
    x, y = loc[0], loc[1]
    t = box(f"{name}_top", (x, y, h), (w, d, 0.05), mat or M["desk"], 0.008)
    t.rotation_euler = (0, 0, rotz)
    c, s = math.cos(rotz), math.sin(rotz)
    for dx in (-w / 2 + 0.05, w / 2 - 0.05):
        for dy in (-d / 2 + 0.05, d / 2 - 0.05):
            box(f"{name}_leg", (x + dx * c - dy * s, y + dx * s + dy * c, h / 2), (0.045, 0.045, h), M["darkmetal"])
    return t


def chair(name, loc, rotz=0.0, fallen=False):
    x, y = loc[0], loc[1]
    if fallen:
        box(f"{name}_seat", (x, y, 0.25), (0.45, 0.45, 0.06), M["darkmetal"], 0.02, rot=(PI / 2, 0, rotz))
        box(f"{name}_back", (x + 0.2 * math.cos(rotz), y + 0.2 * math.sin(rotz), 0.03), (0.45, 0.5, 0.05), M["darkmetal"], 0.02, rot=(0, 0, rotz))
        return
    box(f"{name}_seat", (x, y, 0.47), (0.45, 0.45, 0.06), M["darkmetal"], 0.02, rot=(0, 0, rotz))
    cyl(f"{name}_post", (x, y, 0.24), 0.03, 0.44, M["steel"])
    box(f"{name}_back", (x - 0.22 * math.cos(rotz), y - 0.22 * math.sin(rotz), 0.8), (0.05, 0.45, 0.5), M["darkmetal"], 0.02, rot=(0, 0, rotz))


def barrel(name, loc, mat=None, tipped=False):
    x, y = loc[0], loc[1]
    if tipped:
        cyl(name, (x, y, 0.29), 0.29, 0.9, mat or M["barrel"], rot=(PI / 2, 0, random.uniform(0, PI)))
        return
    cyl(name, (x, y, 0.45), 0.29, 0.9, mat or M["barrel"])
    cyl(f"{name}_rim", (x, y, 0.88), 0.3, 0.03, M["darkmetal"])
    cyl(f"{name}_band", (x, y, 0.5), 0.295, 0.12, M["haz_small"])


def crate(name, loc, s=0.8, rotz=0.0, label=True):
    x, y = loc[0], loc[1]
    z = loc[2] if len(loc) > 2 else s / 2
    box(name, (x, y, z), (s, s, s * 0.85), M["crate"], 0.02, rot=(0, 0, rotz))


def blood_pool(name, x, y, sx, sy, rz=0.0, z=0.003, mat=None):
    rnd = random.Random(hash(name) & 0xffff)
    first = None
    for k in range(4):
        ox, oy = rnd.uniform(-0.35, 0.35) * sx, rnd.uniform(-0.35, 0.35) * sy
        f = 1.0 if k == 0 else rnd.uniform(0.3, 0.6)
        b = box(f"{name}_{k}", (x + ox, y + oy, z + k * 0.0002), (sx * f, sy * f * rnd.uniform(0.6, 1.2), 0.002), mat or M["blood"], rot=(0, 0, rz + rnd.uniform(-0.6, 0.6)))
        mod = b.modifiers.new("smooth", "SUBSURF"); mod.levels = 3
        first = first or b
    return first


def blood_smear(name, loc, facing, w, h):
    n = FACING_VEC[facing]
    size = (w, 0.002, h) if facing in ("-y", "+y") else (0.002, w, h)
    b = box(name, loc, size, M["blood_dry"])
    mod = b.modifiers.new("smooth", "SUBSURF"); mod.levels = 2
    del n


def papers(n, rx, ry, avoid=(), seed=3, clear=1.3, center=(0.0, 0.0)):
    rnd = random.Random(seed)
    for i in range(n):
        px, py = center[0] + rnd.uniform(-rx + 0.4, rx - 0.4), center[1] + rnd.uniform(-ry + 0.4, ry - 0.4)
        if any((px - a[0]) ** 2 + (py - a[1]) ** 2 < clear ** 2 for a in avoid):
            continue
        p = box(f"Paper_{seed}_{i}", (px, py, 0.004), (0.21, 0.29, 0.002), M["paper"])
        p.rotation_euler = (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), rnd.uniform(0, 6.28))


def pipe_run(name, pts, r, mat=None, joints=True):
    mat = mat or M["metal"]
    for i in range(len(pts) - 1):
        a, b = Vector(pts[i]), Vector(pts[i + 1])
        d = b - a
        L = d.length
        mid = (a + b) / 2
        o = cyl(f"{name}_{i}", tuple(mid), r, L, mat, verts=20)
        o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        if joints:
            cyl(f"{name}_j{i}", tuple(b), r * 1.25, r * 1.4, M["darkmetal"], verts=20).rotation_euler = d.to_track_quat("Z", "Y").to_euler()


def cables(name, start, end, sag=0.4, n=4, seed=1):
    rnd = random.Random(seed)
    s, e = Vector(start), Vector(end)
    for i in range(n):
        off = Vector((rnd.uniform(-0.06, 0.06), rnd.uniform(-0.06, 0.06), rnd.uniform(-0.04, 0.04)))
        mid = (s + e) / 2 + Vector((0, 0, -sag - rnd.uniform(0, 0.25))) + off
        curve_tube(f"{name}_{i}", [s + off * 0.3, mid, e + off * 0.3], rnd.uniform(0.008, 0.016), M["rubber"])


def floor_strips(rx, ry, mat=None):
    mat = mat or M["strip_red"]
    for x in (-rx * 0.6, 0, rx * 0.6):
        box(f"StripN_{x}", (x, ry - 0.06, 0.13), (rx * 0.5, 0.02, 0.02), mat)
        box(f"StripS_{x}", (x, -ry + 0.06, 0.13), (rx * 0.5, 0.02, 0.02), mat)


def sealed_door(name, x, y, facing, label="SEALED", w=1.9, h=2.3):
    """Double blast door on a wall; facing is the room-facing direction."""
    n = Vector(FACING_VEC[facing])
    c = Vector((x, y, h / 2))
    along = Vector((0, 1, 0)) if facing in ("-x", "+x") else Vector((1, 0, 0))

    def sz(a, t, z):
        return (t, a, z) if facing in ("-x", "+x") else (a, t, z)
    box(f"{name}_frame", tuple(c - n * 0.02), sz(w, 0.08, h), M["darkmetal"], 0.01)
    for s in (-1, 1):
        box(f"{name}_leaf{s}", tuple(c + n * 0.03 + along * s * (w / 4 - 0.02) + Vector((0, 0, -0.04))), sz(w / 2 - 0.08, 0.06, h - 0.18), M["metal"], 0.01)
        box(f"{name}_win{s}", tuple(c + n * 0.065 + along * s * (w / 4 - 0.02) + Vector((0, 0, 0.5))), sz(0.32, 0.012, 0.28), M["glass"])
    box(f"{name}_stripe", tuple(c + n * 0.065 + Vector((0, 0, -0.1))), sz(w - 0.2, 0.01, 0.26), M["haz_small"])
    text(f"{name}_label", label, tuple(c + n * 0.07 + Vector((0, 0, h / 2 + 0.18))), facing, 0.22, M["red_txt"])


def hazmat_suit(name, loc, facing):
    """A dead worker still in a torn hazmat suit, slumped against the wall (was a blocky silhouette)."""
    x, y = loc[0], loc[1]
    n = FACING_VEC[facing]
    zombie(name, (x - n[0] * 0.15, y - n[1] * 0.15), face=(x + n[0] * 3, y + n[1] * 3), pose="slumped", clothes="hazmat")


def bookshelf(name, loc, w, facing, h=2.1, seed=1):
    """Open shelving unit against a wall with binders, boxes and the odd skull."""
    rnd = random.Random(seed)
    x, y = loc
    n = Vector(FACING_VEC[facing])
    along = Vector((0, 1, 0)) if facing in ("-x", "+x") else Vector((1, 0, 0))
    c = Vector((x, y, 0))
    def sz(a, d, z): return (d, a, z) if facing in ("-x", "+x") else (a, d, z)
    box(f"{name}_back", tuple(c - n * 0.18 + Vector((0, 0, h / 2))), sz(w, 0.03, h), M["darkmetal"])
    for s_ in (-1, 1):
        box(f"{name}_side{s_}", tuple(c + along * s_ * w / 2 + Vector((0, 0, h / 2))), sz(0.04, 0.4, h), M["metal"])
    for k in range(5):
        z = 0.08 + k * (h - 0.1) / 4
        box(f"{name}_board{k}", tuple(c + Vector((0, 0, z))), sz(w, 0.4, 0.03), M["metal"])
        if k == 4: break
        u = -w / 2 + 0.08
        while u < w / 2 - 0.12:
            kind = rnd.random()
            if kind < 0.6:
                bw = rnd.uniform(0.05, 0.09)
                box(f"{name}_bind{k}_{u:.2f}", tuple(c + along * (u + bw / 2) + n * rnd.uniform(-0.05, 0.03) + Vector((0, 0, z + 0.17))),
                    sz(bw, 0.28, 0.32), rnd.choice([M["red_paint"], M["teal_paint"], M["white_paint"], M["darkmetal"], M["cardboard"]]))
                u += bw + 0.01
            elif kind < 0.85:
                bw = rnd.uniform(0.25, 0.4)
                box(f"{name}_box{k}_{u:.2f}", tuple(c + along * (u + bw / 2) + Vector((0, 0, z + 0.14))), sz(bw, 0.32, 0.26), M["cardboard"], 0.01)
                u += bw + 0.02
            else:
                u += rnd.uniform(0.1, 0.3)


# ── lifecycle ────────────────────────────────────────────────────────────
def begin(room, size):
    global ROOM, SIZE, col, scene
    ROOM = room
    SIZE = size
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    col = scene.collection
    HOTSPOTS.clear(); ANCHORS.clear(); ONLY.clear(); M.clear()
    standard_materials()
    return scene


def _world(haze, haze_color, ambient):
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (*ambient, 1)
    vol = world.node_tree.nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Density"].default_value = haze
    vol.inputs["Color"].default_value = (*haze_color, 1)
    world.node_tree.links.new(vol.outputs[0], world.node_tree.nodes["World Output"].inputs["Volume"])


def _render_settings(exposure, samples):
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
    scene.cycles.samples = 48 if PREVIEW else samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.volume_bounces = 1
    scene.render.resolution_x = 2048 if PREVIEW else 4096
    scene.render.resolution_y = 1024 if PREVIEW else 2048
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = exposure


def _spots(nodes, rx, ry, want=10, min_d=1.5, max_d=3.8):
    """Floor points with clear sight lines from every node (for avatars)."""
    dg = bpy.context.evaluated_depsgraph_get()
    cands = []
    step = 0.35
    x = -rx + 0.5
    while x <= rx - 0.5:
        y = -ry + 0.5
        while y <= ry - 0.5:
            p = Vector((x, y, 0))
            ok = True
            for npos in nodes.values():
                d = (Vector((npos[0], npos[1], 0)) - p).length
                if d < min_d or d > max_d:
                    ok = False; break
                for zz in (0.25, 0.9, 1.7):
                    tgt = Vector((x, y, zz))
                    o = Vector(npos)
                    dirv = tgt - o
                    hit, loc, *_ = scene.ray_cast(dg, o, dirv.normalized(), distance=dirv.length - 0.05)
                    if hit:
                        ok = False; break
                if not ok:
                    break
            if ok:
                # body clearance: rays around the spot at hip height must not hit anything close
                for a in range(8):
                    ang = a * PI / 4
                    o = Vector((x, y, 0.9))
                    hit, loc, *_ = scene.ray_cast(dg, o, Vector((math.cos(ang), math.sin(ang), 0)), distance=0.45)
                    if hit:
                        ok = False; break
                # nothing overhead below 2 m
                hit, loc, *_ = scene.ray_cast(dg, Vector((x, y, 0.05)), Vector((0, 0, 1)), distance=2.0)
                if hit:
                    ok = False
            if ok:
                cands.append(p)
            y += step
        x += step
    # keep spots out of the sight line to anything players must inspect
    c0 = Vector(list(nodes.values())[0])
    # targets: (point, half-width in metres)
    targets = [(Vector(h), 0.25) for h in HOTSPOTS.values()] +               [(Vector((a["position"][0], -a["position"][2], a["position"][1])), a["size"][0] / 2) for a in ANCHORS.values()]
    def _bear(v): return math.atan2(v.y - c0.y, v.x - c0.x)
    def _flat(v): return max(0.01, math.hypot(v.x - c0.x, v.y - c0.y))
    def _blocks(p):
        dp = _flat(p)
        top = math.atan2(1.95 - c0.z, dp)  # elevation of the avatar's head as seen from the camera
        for t, hw in targets:
            dt = _flat(t)
            if dp >= dt: continue
            if math.atan2(t.z - c0.z, dt) > top + 0.06: continue  # target is above their head
            d = abs(_bear(p) - _bear(t))
            if d > PI: d = 2 * PI - d
            if d < math.atan2(0.38, dp) + math.atan2(hw, dt) + 0.05: return True
        return False
    clear = [p for p in cands if not _blocks(p)]
    print(f"[spots] {len(clear)}/{len(cands)} clear of sight lines")
    if len(clear) >= 4: cands = clear
    # farthest-point sampling for a spread
    picked = []
    if cands:
        c0 = Vector(list(nodes.values())[0])
        cands.sort(key=lambda p: abs((p - Vector((c0.x, c0.y, 0))).length - 2.0))
        picked.append(cands[0])
        while len(picked) < want and len(picked) < len(cands):
            best = max(cands, key=lambda p: min((p - q).length for q in picked))
            if min((best - q).length for q in picked) < 0.65:
                break
            picked.append(best)
    print(f"[spots] {len(cands)} candidates, picked {len(picked)}")
    return [to_three((p.x, p.y, 0)) for p in picked]


def _visibility(nodes):
    """Per node: which hotspots/anchors have a clear line of sight, and which other nodes you can walk to."""
    dg = bpy.context.evaluated_depsgraph_get()
    def clear(a, b, slack=0.22):
        a, b = Vector(a), Vector(b)
        d = b - a
        if d.length < 0.05:
            return True
        hit, loc, *_ = scene.ray_cast(dg, a, d.normalized(), distance=max(0.0, d.length - slack))
        return not hit
    out = {}
    for nid, pos in nodes.items():
        P = Vector(pos)
        hs = [h for h, hp in HOTSPOTS.items() if (Vector(hp) - P).length < 7.5 and clear(P, hp) and (h not in ONLY or nid in ONLY[h])]
        an = []
        for aid, a in ANCHORS.items():
            if aid in ONLY and nid not in ONLY[aid]:
                continue
            c = Vector((a["position"][0], -a["position"][2], a["position"][1]))
            n = Vector((a["normal"][0], -a["normal"][2], a["normal"][1]))
            if n.dot(P - c) <= 0.02 or (c - P).length > 8.5:
                continue
            if clear(P, c, 0.08):
                an.append(aid)
        links = []
        for mid, q in nodes.items():
            if mid == nid:
                continue
            Q = Vector(q)
            ok = all(clear((P.x, P.y, z), (Q.x, Q.y, z), 0.3) for z in (0.5, 1.2, 1.7))
            if ok and (Q - P).length < 10:
                links.append(mid)
        out[nid] = {"hotspots": hs, "anchors": an, "links": links}
    # guarantee every node can be reached: link isolated ones to their nearest neighbour
    for nid, pos in nodes.items():
        if not out[nid]["links"] and len(nodes) > 1:
            near = min((m for m in nodes if m != nid), key=lambda m: (Vector(nodes[m]) - Vector(pos)).length)
            out[nid]["links"].append(near)
            if nid not in out[near]["links"]:
                out[near]["links"].append(nid)
    seen = set(h for v in out.values() for h in v["hotspots"])
    for h in HOTSPOTS:
        if h not in seen:
            print(f"[vis] WARNING hotspot {h} is not visible from any node")
    for nid, v in out.items():
        print(f"[vis] {nid}: {len(v['hotspots'])} hotspots, {len(v['anchors'])} anchors, links {v['links']}")
    return out


def finish(nodes, haze=0.022, haze_color=(0.8, 0.85, 0.9), ambient=(0.002, 0.0025, 0.003),
           exposure=0.0, samples=384, start_yaw=None):
    _world(haze, haze_color, ambient)
    _render_settings(exposure, samples)
    labels = {k: (v[3] if len(v) > 3 else k.replace("_", " ").title()) for k, v in nodes.items()}
    nodes = {k: tuple(v[:3]) for k, v in nodes.items()}
    vis = _visibility(nodes)

    cam_data = bpy.data.cameras.new("Pano")
    cam_data.type = "PANO"
    try:
        cam_data.panorama_type = "EQUIRECTANGULAR"
    except Exception:
        cam_data.cycles.panorama_type = "EQUIRECTANGULAR"
    cam = bpy.data.objects.new("PanoCam", cam_data)
    col.objects.link(cam)
    cam.rotation_euler = (PI / 2, 0, -PI / 2)   # faces +X
    scene.camera = cam

    layout_path = os.path.join(HERE, "..", "src", "rooms", f"{ROOM}.layout.json")
    layout = {
        "room": ROOM,
        "start": list(nodes.keys())[0],
        "nodes": {k: {"position": to_three(v), "image": f"/rooms/{ROOM}/{k}.jpg", "label": labels[k], "see": {"hotspots": vis[k]["hotspots"], "anchors": vis[k]["anchors"]}, "links": vis[k]["links"]} for k, v in nodes.items()},
        "hotspots": {k: {"position": to_three(v)} for k, v in HOTSPOTS.items()},
        "anchors": ANCHORS,
    }
    if start_yaw is not None:
        layout["startYaw"] = start_yaw
    with open(layout_path, "w") as f:
        json.dump(layout, f, indent=1)
    print("[layout] wrote", layout_path)

    if "--layout-only" in ARGS:
        return
    only = [a.split("=", 1)[1] for a in ARGS if a.startswith("--node=")]
    for name, pos in nodes.items():
        if only and name not in only:
            continue
        cam.location = pos
        scene.render.filepath = os.path.join(OUT, f"{ROOM}_{name}{'_preview' if PREVIEW else ''}.png")
        bpy.ops.render.render(write_still=True)
        print("[render] done", name)


# ── zombies (CC0 Blender Studio "Human Base Meshes", rigged + posed here) ─────────────────
BODY_FILE = os.environ.get("ZCTF_BODY_FILE", r"C:/Users/Debayan/Documents/BlenderExtras/Models/human-base-meshes-bundle-v1.4.1/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend")
_ZT = {}

# joints for the realistic bodies (A-pose, facing -Y, feet at z=0, centred on x=0); x is the +side (left of the body = +x)
_BONES = [
    ("hips", (0, 0.01, 0.93), (0, 0.0, 1.10), None),
    ("spine", (0, 0.0, 1.10), (0, 0.0, 1.30), "hips"),
    ("chest", (0, 0.0, 1.30), (0, 0.01, 1.43), "spine"),
    ("neck", (0, 0.01, 1.43), (0, -0.01, 1.53), "chest"),
    ("head", (0, -0.01, 1.53), (0, -0.01, 1.70), "neck"),
]
for s, sx in (("L", 1), ("R", -1)):
    _BONES += [
        (f"shoulder.{s}", (sx * 0.03, 0.0, 1.40), (sx * 0.16, 0.02, 1.41), "chest"),
        (f"upper_arm.{s}", (sx * 0.17, 0.02, 1.40), (sx * 0.29, 0.03, 1.13), f"shoulder.{s}"),
        (f"forearm.{s}", (sx * 0.29, 0.03, 1.13), (sx * 0.39, -0.02, 0.88), f"upper_arm.{s}"),
        (f"hand.{s}", (sx * 0.39, -0.02, 0.88), (sx * 0.43, -0.04, 0.76), f"forearm.{s}"),
        (f"thigh.{s}", (sx * 0.09, 0.01, 0.92), (sx * 0.10, -0.01, 0.50), "hips"),
        (f"shin.{s}", (sx * 0.10, -0.01, 0.50), (sx * 0.11, 0.03, 0.09), f"thigh.{s}"),
        (f"foot.{s}", (sx * 0.11, 0.03, 0.09), (sx * 0.12, -0.11, 0.02), f"shin.{s}"),
    ]


def _gore_mask(N, L, tc, strength=1.0):
    """0..1 mask: blood around the mouth/chin running down the chest front, and on the hands (object space)."""
    sep = N.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["Object"], sep.inputs[0])
    # chin/chest band: z 1.05..1.58, front (y < 0.02), streaky in z
    zr = N.new("ShaderNodeMapRange"); zr.inputs["From Min"].default_value = 1.0; zr.inputs["From Max"].default_value = 1.56
    zr.inputs["To Min"].default_value = 0.0; zr.inputs["To Max"].default_value = 1.0
    L.new(sep.outputs["Z"], zr.inputs["Value"])
    yr = N.new("ShaderNodeMapRange"); yr.inputs["From Min"].default_value = 0.03; yr.inputs["From Max"].default_value = -0.08
    L.new(sep.outputs["Y"], yr.inputs["Value"])
    xr = N.new("ShaderNodeMath"); xr.operation = "ABSOLUTE"; L.new(sep.outputs["X"], xr.inputs[0])
    xm = N.new("ShaderNodeMapRange"); xm.inputs["From Min"].default_value = 0.16; xm.inputs["From Max"].default_value = 0.04
    L.new(xr.outputs[0], xm.inputs["Value"])
    mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (14, 14, 1.2)
    L.new(tc.outputs["Object"], mp.inputs["Vector"])
    st = N.new("ShaderNodeTexNoise"); st.inputs["Scale"].default_value = 2.5; st.inputs["Detail"].default_value = 6
    L.new(mp.outputs["Vector"], st.inputs["Vector"])
    m1 = N.new("ShaderNodeMath"); m1.operation = "MULTIPLY"; L.new(zr.outputs["Result"], m1.inputs[0]); L.new(yr.outputs["Result"], m1.inputs[1])
    m2 = N.new("ShaderNodeMath"); m2.operation = "MULTIPLY"; L.new(m1.outputs[0], m2.inputs[0]); L.new(xm.outputs["Result"], m2.inputs[1])
    m3 = N.new("ShaderNodeMath"); m3.operation = "MULTIPLY"; L.new(m2.outputs[0], m3.inputs[0]); L.new(st.outputs["Fac"], m3.inputs[1])
    gt = N.new("ShaderNodeMath"); gt.operation = "GREATER_THAN"; gt.inputs[1].default_value = 0.22 / strength
    L.new(m3.outputs[0], gt.inputs[0])
    # hands: |x| > 0.36 and z < 0.95 in rest pose
    hx = N.new("ShaderNodeMath"); hx.operation = "GREATER_THAN"; hx.inputs[1].default_value = 0.35; L.new(xr.outputs[0], hx.inputs[0])
    hz = N.new("ShaderNodeMath"); hz.operation = "LESS_THAN"; hz.inputs[1].default_value = 0.95; L.new(sep.outputs["Z"], hz.inputs[0])
    hm = N.new("ShaderNodeMath"); hm.operation = "MULTIPLY"; L.new(hx.outputs[0], hm.inputs[0]); L.new(hz.outputs[0], hm.inputs[1])
    hn = N.new("ShaderNodeMath"); hn.operation = "MULTIPLY"; L.new(hm.outputs[0], hn.inputs[0]); L.new(st.outputs["Fac"], hn.inputs[1])
    hg = N.new("ShaderNodeMath"); hg.operation = "GREATER_THAN"; hg.inputs[1].default_value = 0.42; L.new(hn.outputs[0], hg.inputs[0])
    mx = N.new("ShaderNodeMath"); mx.operation = "MAXIMUM"; L.new(gt.outputs[0], mx.inputs[0]); L.new(hg.outputs[0], mx.inputs[1])
    return mx.outputs[0]


def _mat_zskin(name, tone=(0.33, 0.36, 0.27), rot=0.5):
    """Mottled grey-green dead skin, dark veins, bruising and blood."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord")
    n1 = N.new("ShaderNodeTexNoise"); n1.inputs["Scale"].default_value = 7.0; n1.inputs["Detail"].default_value = 10.0
    L.new(tc.outputs["Object"], n1.inputs["Vector"])
    r1 = N.new("ShaderNodeValToRGB")
    r1.color_ramp.elements[0].position = 0.35; r1.color_ramp.elements[0].color = (tone[0] * 0.45, tone[1] * 0.4, tone[2] * 0.42, 1)
    r1.color_ramp.elements[1].position = 0.68; r1.color_ramp.elements[1].color = (*tone, 1)
    e = r1.color_ramp.elements.new(0.5); e.color = (0.32, 0.17, 0.2, 1)  # bruise purple
    L.new(n1.outputs["Fac"], r1.inputs["Fac"])
    # veins: thin voronoi edges
    vor = N.new("ShaderNodeTexVoronoi"); vor.feature = "DISTANCE_TO_EDGE"; vor.inputs["Scale"].default_value = 26.0
    L.new(tc.outputs["Object"], vor.inputs["Vector"])
    vr = N.new("ShaderNodeMapRange"); vr.inputs["From Min"].default_value = 0.0; vr.inputs["From Max"].default_value = 0.035
    vr.inputs["To Min"].default_value = 0.75; vr.inputs["To Max"].default_value = 0.0
    L.new(vor.outputs["Distance"], vr.inputs["Value"])
    veins = N.new("ShaderNodeMix"); veins.data_type = "RGBA"
    veins.inputs["B"].default_value = (0.05, 0.06, 0.08, 1)
    L.new(vr.outputs["Result"], veins.inputs["Factor"])
    L.new(r1.outputs["Color"], veins.inputs["A"])
    # blood blotches (more around hands/mouth height comes from the pose, so just noise here)
    n2 = N.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 3.2; n2.inputs["Detail"].default_value = 6.0
    L.new(tc.outputs["Object"], n2.inputs["Vector"])
    r2 = N.new("ShaderNodeValToRGB")
    r2.color_ramp.elements[0].position = 1.0 - rot * 0.42; r2.color_ramp.elements[0].color = (0, 0, 0, 1)
    r2.color_ramp.elements[1].position = 1.0 - rot * 0.38; r2.color_ramp.elements[1].color = (1, 1, 1, 1)
    L.new(n2.outputs["Fac"], r2.inputs["Fac"])
    blood = N.new("ShaderNodeMix"); blood.data_type = "RGBA"
    blood.inputs["B"].default_value = (0.09, 0.005, 0.004, 1)
    L.new(r2.outputs["Color"], blood.inputs["Factor"])
    L.new(veins.outputs["Result"], blood.inputs["A"])
    gore = _gore_mask(N, L, tc)
    g2 = N.new("ShaderNodeMix"); g2.data_type = "RGBA"; g2.inputs["B"].default_value = (0.06, 0.003, 0.003, 1)
    L.new(gore, g2.inputs["Factor"]); L.new(blood.outputs["Result"], g2.inputs["A"])
    L.new(g2.outputs["Result"], b.inputs["Base Color"])
    rr = N.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value = 0.55; rr.inputs["To Max"].default_value = 0.12
    L.new(r2.outputs["Color"], rr.inputs["Value"])
    L.new(rr.outputs["Result"], b.inputs["Roughness"])
    try:
        b.inputs["Subsurface Weight"].default_value = 0.08
        b.inputs["Subsurface Radius"].default_value = (0.4, 0.15, 0.1)
    except Exception:
        pass
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.35; bump.inputs["Distance"].default_value = 0.02
    n3 = N.new("ShaderNodeTexNoise"); n3.inputs["Scale"].default_value = 60.0; n3.inputs["Detail"].default_value = 8.0
    L.new(tc.outputs["Object"], n3.inputs["Vector"])
    hsum = N.new("ShaderNodeMath"); hsum.operation = "ADD"
    L.new(n3.outputs["Fac"], hsum.inputs[0]); L.new(vr.outputs["Result"], hsum.inputs[1])
    L.new(hsum.outputs[0], bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def _mat_rag(name, color, holes=0.5):
    """Filthy torn cloth: dirt + blood, with ragged holes (alpha) so skin shows through."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N["Principled BSDF"]
    out = N["Material Output"]
    tc = N.new("ShaderNodeTexCoord")
    n1 = N.new("ShaderNodeTexNoise"); n1.inputs["Scale"].default_value = 5.0; n1.inputs["Detail"].default_value = 12.0
    L.new(tc.outputs["Object"], n1.inputs["Vector"])
    r1 = N.new("ShaderNodeValToRGB")
    r1.color_ramp.elements[0].position = 0.3; r1.color_ramp.elements[0].color = (0.06, 0.04, 0.025, 1)
    r1.color_ramp.elements[1].position = 0.65; r1.color_ramp.elements[1].color = (*color, 1)
    e = r1.color_ramp.elements.new(0.42); e.color = (0.12, 0.008, 0.006, 1)
    L.new(n1.outputs["Fac"], r1.inputs["Fac"])
    gore = _gore_mask(N, L, tc, 1.4)
    g2 = N.new("ShaderNodeMix"); g2.data_type = "RGBA"; g2.inputs["B"].default_value = (0.07, 0.004, 0.003, 1)
    L.new(gore, g2.inputs["Factor"]); L.new(r1.outputs["Color"], g2.inputs["A"])
    L.new(g2.outputs["Result"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.85
    weave = N.new("ShaderNodeTexWave"); weave.inputs["Scale"].default_value = 180; weave.bands_direction = "DIAGONAL"
    L.new(tc.outputs["Object"], weave.inputs["Vector"])
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.12
    L.new(weave.outputs["Fac"], bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    # ragged holes
    hn = N.new("ShaderNodeTexNoise"); hn.inputs["Scale"].default_value = 4.5; hn.inputs["Detail"].default_value = 14.0; hn.inputs["Roughness"].default_value = 0.7
    L.new(tc.outputs["Object"], hn.inputs["Vector"])
    hr = N.new("ShaderNodeValToRGB"); hr.color_ramp.interpolation = "CONSTANT"
    hr.color_ramp.elements[0].position = 0.0; hr.color_ramp.elements[0].color = (0, 0, 0, 1)
    hr.color_ramp.elements[1].position = 0.38 + holes * 0.12; hr.color_ramp.elements[1].color = (1, 1, 1, 1)
    L.new(hn.outputs["Fac"], hr.inputs["Fac"])
    tr = N.new("ShaderNodeBsdfTransparent")
    mix = N.new("ShaderNodeMixShader")
    sep = N.new("ShaderNodeSeparateColor")
    L.new(hr.outputs["Color"], sep.inputs[0])
    L.new(sep.outputs[0], mix.inputs["Fac"])
    L.new(tr.outputs[0], mix.inputs[1])
    L.new(b.outputs[0], mix.inputs[2])
    L.new(mix.outputs[0], out.inputs["Surface"])
    return m


def _zombie_template(gender):
    """Load + rig a body once per file run; zombies share its mesh data."""
    key = gender
    if key in _ZT:
        return _ZT[key]
    src = f"GEO-body_{gender}_realistic"
    if not os.path.exists(BODY_FILE):
        print("[zombie] body file missing:", BODY_FILE)
        _ZT[key] = None
        return None
    with bpy.data.libraries.load(BODY_FILE, link=False) as (df, dt):
        dt.objects = [src]
    body = dt.objects[0]
    if body is None:
        _ZT[key] = None
        return None
    col.objects.link(body)
    for mo in list(body.modifiers):
        body.modifiers.remove(mo)
    for c in list(body.children):
        bpy.data.objects.remove(c, do_unlink=True)
    # centre on origin, feet on the floor
    me = body.data
    xs = [v.co.x for v in me.vertices]
    body.location = (0, 0, 0)
    off = (min(xs) + max(xs)) / 2
    for v in me.vertices:
        v.co.x -= off
    body.name = f"ZT_body_{gender}"
    for p in me.polygons:
        p.use_smooth = True
    # armature
    ad = bpy.data.armatures.new(f"ZT_rig_{gender}")
    rig = bpy.data.objects.new(f"ZT_rig_{gender}", ad)
    col.objects.link(rig)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    sc = 0.975 if gender == "female" else 1.0
    for nm, h, t, par in _BONES:
        eb = ad.edit_bones.new(nm)
        eb.head = (h[0] * sc, h[1], h[2] * sc); eb.tail = (t[0] * sc, t[1], t[2] * sc)
        if par:
            eb.parent = ad.edit_bones[par]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True); rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    try:
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    except Exception as ex:
        print("[zombie] auto weights failed, using envelopes", ex)
        bpy.ops.object.parent_set(type="ARMATURE_ENVELOPE")
    # rag clothes: torso + thighs shell, pushed out a little; keeps the same vertex groups so it deforms with the rig
    cloth = body.copy(); cloth.data = body.data.copy(); cloth.name = f"ZT_cloth_{gender}"
    col.objects.link(cloth)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(cloth.data)
    def _keep(c):
        if c.z > 1.47 or c.z < 0.1: return False          # no head, no feet
        if abs(c.x) > 0.31 and c.z < 1.3: return False     # bare forearms + hands
        return True
    kill = [f for f in bm.faces if not _keep(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    nz = random.Random(7)
    for v in bm.verts:
        c = v.co
        wob = 0.5 + 0.5 * math.sin(c.z * 38 + c.x * 11) * math.sin(c.x * 23 + c.y * 17)
        v.co += v.normal * (0.016 + 0.012 * wob)
    bm.to_mesh(cloth.data); bm.free()
    cloth.parent = rig
    sol = cloth.modifiers.new("solid", "SOLIDIFY"); sol.thickness = 0.005
    # matted hair: the scalp, pushed out, with a dark stringy material
    hair = body.copy(); hair.data = body.data.copy(); hair.name = f"ZT_hair_{gender}"
    col.objects.link(hair)
    bm = bmesh.new(); bm.from_mesh(hair.data)
    def _scalp(c):
        return c.z > 1.6 or (c.z > 1.5 and c.y > 0.0) or (c.z > 1.57 and c.y > -0.06)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not _scalp(f.calc_center_median())], context="FACES")
    for v in bm.verts:
        v.co += v.normal * (0.008 + 0.006 * nz.random())
    bm.to_mesh(hair.data); bm.free()
    hair.parent = rig
    hm = bpy.data.materials.new("ZHair"); hm.use_nodes = True
    hb = hm.node_tree.nodes["Principled BSDF"]; hb.inputs["Base Color"].default_value = (0.012, 0.01, 0.008, 1); hb.inputs["Roughness"].default_value = 0.5
    hw = hm.node_tree.nodes.new("ShaderNodeTexWave"); hw.inputs["Scale"].default_value = 90; hw.bands_direction = "Z"; hw.inputs["Distortion"].default_value = 6
    hbump = hm.node_tree.nodes.new("ShaderNodeBump"); hbump.inputs["Strength"].default_value = 0.6
    hm.node_tree.links.new(hw.outputs["Fac"], hbump.inputs["Height"]); hm.node_tree.links.new(hbump.outputs["Normal"], hb.inputs["Normal"])
    hair.data.materials.clear(); hair.data.materials.append(hm)
    for o in (body, rig, cloth, hair):
        o.hide_render = True; o.hide_set(True)
    _ZT[key] = (body, rig, cloth, hair)
    return _ZT[key]


# Poses as bone DIRECTIONS in the body's own frame (front = -Y, up = +Z, the body's left = +X).
_ZPOSES = {
    "shamble": {"spine": (0, -0.25, 1), "chest": (0.05, -0.3, 1), "neck": (0.15, -0.5, 1), "head": (0.4, -0.45, 1),
                "upper_arm.L": (0.25, -0.85, -0.45), "forearm.L": (0.1, -1, -0.25), "hand.L": (0.05, -1, -0.7),
                "upper_arm.R": (-0.35, -0.45, -0.85), "forearm.R": (-0.1, -0.9, -0.55), "hand.R": (0, -0.6, -1),
                "thigh.L": (0.05, -0.25, -1), "shin.L": (0.05, 0.15, -1), "thigh.R": (-0.06, 0.12, -1), "shin.R": (0, 0.22, -1)},
    "reaching": {"spine": (0, -0.2, 1), "chest": (0, -0.15, 1), "neck": (0, -0.35, 1), "head": (0.1, -0.25, 1),
                 "upper_arm.L": (0.22, -1, 0.05), "forearm.L": (0.06, -1, 0.12), "hand.L": (0.05, -1, -0.2),
                 "upper_arm.R": (-0.2, -1, 0.0), "forearm.R": (-0.05, -1, 0.1), "hand.R": (0, -1, -0.25),
                 "thigh.L": (0.05, -0.3, -1), "shin.L": (0.03, 0.1, -1), "thigh.R": (-0.05, 0.15, -1), "shin.R": (0, 0.25, -1)},
    "lurch": {"spine": (0.15, -0.45, 1), "chest": (0.1, -0.3, 1), "neck": (-0.25, -0.4, 1), "head": (-0.5, -0.35, 1),
              "upper_arm.L": (0.1, -1, -0.12), "forearm.L": (0.0, -1, -0.05), "hand.L": (0, -1, -0.4),
              "upper_arm.R": (-0.3, 0.15, -1), "forearm.R": (-0.2, -0.15, -1),
              "thigh.L": (0.05, -0.55, -1), "shin.L": (0, 0.1, -1), "thigh.R": (-0.05, 0.38, -1), "shin.R": (0, 0.55, -1)},
    "slumped": {"spine": (0, 0.3, 1), "chest": (0.1, 0.12, 1), "neck": (0.3, -0.35, 1), "head": (0.55, -0.7, 0.55),
                "upper_arm.L": (0.45, 0.0, -1), "forearm.L": (0.35, -0.7, -0.45), "upper_arm.R": (-0.3, -0.2, -1), "forearm.R": (-0.15, -0.9, -0.2),
                "thigh.L": (0.25, -1, 0.4), "shin.L": (0.08, -0.25, -1), "thigh.R": (-0.18, -1, 0.05), "shin.R": (-0.1, -1, -0.15)},
    "feeding": {"spine": (0, -0.8, 0.6), "chest": (0, -0.9, 0.35), "neck": (0, -0.9, 0.1), "head": (0.15, -0.6, -0.8),
                "upper_arm.L": (0.25, -0.55, -0.8), "forearm.L": (0.1, -0.35, -1), "upper_arm.R": (-0.25, -0.6, -0.8), "forearm.R": (-0.1, -0.4, -1),
                "thigh.L": (0.15, -0.45, -1), "shin.L": (0.02, 1, -0.12), "thigh.R": (-0.15, -0.4, -1), "shin.R": (-0.02, 1, -0.12)},
    "dead": {"neck": (0.3, 0, 1), "head": (0.75, -0.2, 0.6),
             "upper_arm.L": (1, -0.1, 0.25), "forearm.L": (0.8, -0.5, 0.6), "upper_arm.R": (-0.6, -0.1, -0.8), "forearm.R": (-0.3, -0.35, -1),
             "thigh.L": (0.28, 0, -1), "shin.L": (0.3, -0.2, -1), "thigh.R": (-0.12, 0, -1), "shin.R": (-0.1, 0.0, -1)},
}
# how far the hips drop for poses that sit or kneel
_ZDROP = {"slumped": 0.76, "feeding": 0.47}


def _pose(rig, P, rnd):
    """Aim each listed bone along its target direction (root to leaf), with a little random variation."""
    from mathutils import Matrix
    order = [b[0] for b in _BONES]
    for nm in order:
        if nm not in P:
            continue
        pb = rig.pose.bones[nm]
        d = Vector(P[nm]) + Vector((rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12), rnd.uniform(-0.08, 0.08)))
        d.normalize()
        bpy.context.view_layer.update()
        M_ = pb.matrix.copy()
        y = M_.col[1].to_3d().normalized()
        q = y.rotation_difference(d)
        head = M_.to_translation()
        R = q.to_matrix().to_4x4() @ Matrix(M_.to_3x3()).to_4x4()
        pb.matrix = Matrix.Translation(head) @ R
    bpy.context.view_layer.update()


_CLOTHES = {"labcoat": (0.62, 0.62, 0.58), "scrubs": (0.12, 0.26, 0.3), "hazmat": (0.7, 0.48, 0.05), "guard": (0.08, 0.09, 0.1), "tech": (0.25, 0.22, 0.17)}


def zombie(name, loc, face=None, rotz=None, pose="shamble", gender="male", clothes="labcoat", tone=None, scale=1.0, lie=False):
    """A posed zombie figure facing the point `face` (x, y). `lie` lays it on its back (use with pose='dead')."""
    if rotz is None:
        fx, fy = face if face else (0.0, 0.0)
        rotz = math.atan2(fy - loc[1], fx - loc[0]) + PI / 2  # the body's front is -Y
    t = _zombie_template(gender)
    if t is None:
        # fallback silhouette if the CC0 body file isn't available
        box(f"{name}_sil", (loc[0], loc[1], 0.85), (0.4, 0.25, 1.7), M["darkmetal"], 0.1)
        return None
    body, rig, cloth, hair = t
    rnd = random.Random(hash(name) & 0xffff)
    r2 = rig.copy(); r2.data = rig.data  # pose lives on the object, rig data can be shared
    r2.name = f"{name}_rig"; col.objects.link(r2)
    b2 = body.copy(); b2.name = f"{name}_body"; col.objects.link(b2)
    c2 = cloth.copy(); c2.name = f"{name}_cloth"; col.objects.link(c2)
    h2 = hair.copy(); h2.name = f"{name}_hair"; col.objects.link(h2)
    for o in (b2, c2, h2):
        o.parent = r2
        o.hide_render = False; o.hide_set(False)
        for mo in o.modifiers:
            if mo.type == "ARMATURE":
                mo.object = r2
    r2.hide_render = False
    tone = tone or rnd.choice([(0.19, 0.22, 0.15), (0.24, 0.22, 0.18), (0.18, 0.21, 0.2), (0.26, 0.21, 0.19)])
    skin = _mat_zskin(f"{name}_skin", tone, rot=rnd.uniform(0.35, 0.7))
    rag = _mat_rag(f"{name}_rag", _CLOTHES.get(clothes, _CLOTHES["labcoat"]), holes=rnd.uniform(0.3, 0.8))
    for o, mt in ((b2, skin), (c2, rag)):
        if not o.data.materials:
            o.data.materials.append(None)  # one slot on the shared mesh; the material itself is per object
        o.material_slots[0].link = "OBJECT"
        o.material_slots[0].material = mt
    sub = b2.modifiers.new("sub", "SUBSURF"); sub.levels = 0; sub.render_levels = 1
    # pose
    r2.rotation_euler = (0, 0, 0); r2.location = (0, 0, 0)
    _pose(r2, _ZPOSES.get(pose, _ZPOSES["shamble"]), rnd)
    r2.scale = (scale, scale, scale)
    if lie:
        r2.rotation_euler = (PI / 2, 0, rotz)
        r2.location = (loc[0], loc[1], 0.13 * scale)
    else:
        r2.rotation_euler = (0, 0, rotz)
        drop = _ZDROP.get(pose, 0.0)
        r2.location = (loc[0], loc[1], (loc[2] if len(loc) > 2 else 0.0) - drop * scale)
    return r2


def skull(name, loc, rot=(0, 0, 0), s=1.0):
    """A real skull mesh from the same CC0 bundle (props: shelves, floors, specimen jars)."""
    key = "skull"
    if key not in _ZT:
        _ZT[key] = None
        if os.path.exists(BODY_FILE):
            with bpy.data.libraries.load(BODY_FILE, link=False) as (df, dt):
                dt.objects = ["Skull - Planar"]
            o = dt.objects[0]
            if o:
                col.objects.link(o)
                for mo in list(o.modifiers):
                    if mo.type != "SUBSURF":
                        o.modifiers.remove(mo)
                o.hide_render = True; o.hide_set(True)
                o.data.materials.clear(); o.data.materials.append(mat_grimy("Bone", (0.55, 0.5, 0.4), 0.6, 0.0, 0.5, 9.0, False))
                _ZT[key] = o
    t = _ZT[key]
    if not t:
        return sphere(name, loc, 0.1 * s, M["paper"])
    o = t.copy(); o.name = name; col.objects.link(o)
    o.hide_render = False; o.hide_set(False)
    o.location = loc; o.rotation_euler = rot; o.scale = (s, s, s)
    return o
