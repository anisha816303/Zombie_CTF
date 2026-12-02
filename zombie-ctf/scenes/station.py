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
HOTSPOTS, ANCHORS = {}, {}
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


def hotspot(hid, loc):
    HOTSPOTS[hid] = tuple(loc)


def anchor(aid, center, facing, w, h, up=(0, 0, 1), backing=None, offset=0.006):
    """Register a runtime drawing surface. `facing` is the direction the surface faces."""
    n = Vector(FACING_VEC[facing])
    c = Vector(center) + n * offset
    ANCHORS[aid] = {"position": to_three(c), "normal": to_three(n), "up": to_three(up), "size": [w, h]}
    if backing is not None:
        rot = FACING_ROT[facing]
        p = box(f"Anchor_{aid}", tuple(Vector(center) - n * 0.002), (w, 0.004, h) if facing in ("-y", "+y") else
                ((0.004, w, h) if facing in ("-x", "+x") else (w, h, 0.004)), backing)
        del rot
        return p


# ── composite props ──────────────────────────────────────────────────────
def shell(rx, ry, rz, wall=None, floor=None, skirt=True, beams=True):
    wall = wall or M["wall"]; floor = floor or M["floor"]
    box("Floor", (0, 0, -0.05), (2 * rx + 0.4, 2 * ry + 0.4, 0.1), floor)
    box("Ceiling", (0, 0, rz + 0.05), (2 * rx + 0.4, 2 * ry + 0.4, 0.1), M["ceil"])
    box("Wall_N", (0, ry + 0.05, rz / 2), (2 * rx + 0.2, 0.1, rz), wall)
    box("Wall_S", (0, -ry - 0.05, rz / 2), (2 * rx + 0.2, 0.1, rz), wall)
    box("Wall_E", (rx + 0.05, 0, rz / 2), (0.1, 2 * ry + 0.2, rz), wall)
    box("Wall_W", (-rx - 0.05, 0, rz / 2), (0.1, 2 * ry + 0.2, rz), wall)
    if skirt:
        box("Skirt_N", (0, ry - 0.02, 0.06), (2 * rx, 0.04, 0.12), M["darkmetal"])
        box("Skirt_S", (0, -ry + 0.02, 0.06), (2 * rx, 0.04, 0.12), M["darkmetal"])
        box("Skirt_E", (rx - 0.02, 0, 0.06), (0.04, 2 * ry, 0.12), M["darkmetal"])
        box("Skirt_W", (-rx + 0.02, 0, 0.06), (0.04, 2 * ry, 0.12), M["darkmetal"])
    if beams:
        n = max(2, int(rx * 2 / 2.3))
        for i in range(n + 1):
            x = -rx + 0.3 + i * (2 * rx - 0.6) / n
            box(f"Beam_{i}", (x, 0, rz - 0.08), (0.18, 2 * ry, 0.16), M["darkmetal"])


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


def papers(n, rx, ry, avoid=(), seed=3, clear=1.3):
    rnd = random.Random(seed)
    for i in range(n):
        px, py = rnd.uniform(-rx + 0.4, rx - 0.4), rnd.uniform(-ry + 0.4, ry - 0.4)
        if any((px - a[0]) ** 2 + (py - a[1]) ** 2 < clear ** 2 for a in avoid):
            continue
        p = box(f"Paper_{i}", (px, py, 0.004), (0.21, 0.29, 0.002), M["paper"])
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
    """A hanging hazmat suit silhouette on a hook."""
    x, y, z = loc
    rot = FACING_ROT[facing]
    box(f"{name}_torso", (x, y, z), (0.45, 0.25, 0.7), M["hazmat"], 0.08)
    sphere(f"{name}_hood", (x, y, z + 0.5), 0.17, M["hazmat"], (1, 0.9, 1.1))
    for s in (-1, 1):
        if facing in ("-y", "+y"):
            box(f"{name}_arm{s}", (x + s * 0.28, y, z - 0.05), (0.12, 0.14, 0.62), M["hazmat"], 0.04)
            box(f"{name}_leg{s}", (x + s * 0.12, y, z - 0.75), (0.17, 0.18, 0.75), M["hazmat"], 0.05)
        else:
            box(f"{name}_arm{s}", (x, y + s * 0.28, z - 0.05), (0.14, 0.12, 0.62), M["hazmat"], 0.04)
            box(f"{name}_leg{s}", (x, y + s * 0.12, z - 0.75), (0.18, 0.17, 0.75), M["hazmat"], 0.05)
    del rot


# ── lifecycle ────────────────────────────────────────────────────────────
def begin(room, size):
    global ROOM, SIZE, col, scene
    ROOM = room
    SIZE = size
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    col = scene.collection
    HOTSPOTS.clear(); ANCHORS.clear(); M.clear()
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


def finish(nodes, haze=0.022, haze_color=(0.8, 0.85, 0.9), ambient=(0.002, 0.0025, 0.003),
           exposure=0.0, samples=384, start_yaw=None):
    _world(haze, haze_color, ambient)
    _render_settings(exposure, samples)
    rx, ry, _ = SIZE
    spots = _spots(nodes, rx, ry)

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
        "nodes": {k: {"position": to_three(v), "image": f"/rooms/{ROOM}/{k}.jpg"} for k, v in nodes.items()},
        "hotspots": {k: {"position": to_three(v)} for k, v in HOTSPOTS.items()},
        "anchors": ANCHORS,
        "spots": spots,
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
