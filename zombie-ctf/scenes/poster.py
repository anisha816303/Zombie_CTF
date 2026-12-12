"""Key art for the reusable A3 poster (no date, place or price, so it never goes out of date).

    blender -b -P scenes/poster.py -- [--scale=0.2] [--samples=200]

Scale 1.0 = A3 + 3 mm bleed at 300 dpi (3579 x 5031); the printed art uses 1.3333 (400 dpi). Writes scenes/out/poster_art.png.
The QR code is NOT drawn here: the panel is a blank light, and marketing/poster/make_poster.py puts the
code on it as vector squares. The wall is the picture plane, 1 page mm = 2 cm, so page positions are exact.
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
import station as S
from station import box, cyl, text, M, PI

opt = {a.split("=", 1)[0][2:]: a.split("=", 1)[1] for a in sys.argv if a.startswith("--") and "=" in a}
SCALE = float(opt.get("scale", "0.2"))
SAMPLES = int(opt.get("samples", "96"))
FONT = os.environ.get("POSTER_FONT", "")

U = 0.02                      # metres per page mm
FLOOR_MM = 392.0              # page y of the wall/floor line
def px(mm): return (mm - 148.5) * U
def pz(mm): return (FLOOR_MM - mm) * U

QR_CX, QR_CY, QR_W = 148.5, 318.0, 124.0   # panel (mm), shared with make_poster.py

CAMZ = 1.55                   # eye height; the wall is 12 m away
S.begin("poster", (4.2, 6, 8.5))
rnd = random.Random(7)


def nodes_of(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree
    return m, nt.nodes, nt.links


def ramp(N, stops):
    r = N.new("ShaderNodeValToRGB")
    e = r.color_ramp.elements
    e[0].position, e[0].color = stops[0][0], (*stops[0][1], 1)
    e[1].position, e[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, c in stops[1:-1]:
        q = e.new(p); q.color = (*c, 1)
    return r


# ── the chamber: dark steel wall, ribs, pipes, wet floor ─────────────────
WALL = S.mat_grimy("VaultWall", (0.10, 0.125, 0.13), 0.42, 0.75, 0.75, 1.6)
RIB = S.mat_grimy("Rib", (0.05, 0.058, 0.062), 0.36, 0.9, 0.5, 3.0)
for i in range(-3, 4):
    for k in range(5):
        box(f"Plate_{i}_{k}", (i * 1.32, 0.1, 0.85 + k * 1.72), (1.29, 0.12, 1.69), WALL, 0.02)
        for sx in (-1, 1):
            for sz in (-1, 1):
                S.sphere(f"Bolt_{i}_{k}_{sx}_{sz}", (i * 1.32 + sx * 0.55, 0.035, 0.85 + k * 1.72 + sz * 0.75), 0.026, M["metal"], (1, .5, 1))
box("WallBack", (0, 0.3, 4), (12, 0.1, 10), M["darkmetal"])
for sx in (-1, 1):
    for j, (x, r) in enumerate([(2.98, 0.13), (2.68, 0.07), (2.52, 0.045)]):
        S.pipe_run(f"Riser_{sx}_{j}", [(sx * x, -0.28, -0.2), (sx * x, -0.28, 9)], r, RIB if j != 1 else M["rust"])
    for z in (0.9, 2.9, 5.2, 7.2):
        box(f"Clamp_{sx}_{z}", (sx * 2.76, -0.3, z), (0.75, 0.36, 0.09), RIB, 0.015)
FL = S.mat_floor(0.9, (0.035, 0.04, 0.042), 0.95)
box("Floor", (0, -6, -0.05), (16, 12.2, 0.1), FL)

# ── the panel the QR code sits on: a light box in a bolted steel frame ───
qx, qz, qw = px(QR_CX), pz(QR_CY), QR_W * U
PAN, N, L = nodes_of("QRLight")
em = N.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (0.60, 1.0, 0.86, 1); em.inputs["Strength"].default_value = 2.6
L.new(em.outputs[0], N["Material Output"].inputs["Surface"])
box("QRPanel", (qx, 0.0, qz), (qw, 0.04, qw), PAN)
t = 0.15
for sx in (-1, 1):
    box(f"FrV{sx}", (qx + sx * (qw / 2 + t / 2), -0.03, qz), (t, 0.2, qw + 2 * t), RIB, 0.025)
    box(f"FrH{sx}", (qx, -0.03, qz + sx * (qw / 2 + t / 2)), (qw + 2 * t, 0.2, t), RIB, 0.025)
    for sz in (-1, 1):
        box(f"Corner{sx}{sz}", (qx + sx * (qw / 2 + t / 2), -0.15, qz + sz * (qw / 2 + t / 2)), (t * 1.5, 0.06, t * 1.5), M["metal"], 0.02)
        cyl(f"CBolt{sx}{sz}", (qx + sx * (qw / 2 + t / 2), -0.19, qz + sz * (qw / 2 + t / 2)), 0.045, 0.04, M["steel"], rot=(PI / 2, 0, 0), verts=6)
a = S.area_light("PanelThrow", (qx, -0.25, qz), (qw, qw), 30, (0.30, 1.0, 0.78), rot=(PI / 2, 0, PI))

# ── title: steel letters with a lit face ────────────────────────────────
font = bpy.data.fonts.load(FONT) if FONT else None
FACE = S.mat_emit("TitleFace", (0.66, 1.0, 0.88), 2.8)


def letters(body, cx_mm, base_mm, width_mm, cap_only=False, spacing=1.0, y=-0.34, depth=0.07):
    cu = bpy.data.curves.new(body, "FONT"); cu.body = body
    if font: cu.font = font
    cu.align_x = "CENTER"; cu.size = 1; cu.space_character = spacing
    ob = bpy.data.objects.new(body, cu); S.col.objects.link(ob)
    bpy.context.view_layer.update()
    s = width_mm * U * (12 + y) / 12 / ob.dimensions.x
    cu.size = s
    cu.extrude = depth / 2; cu.bevel_depth = 0.006; cu.bevel_resolution = 2
    cu.materials.append(RIB)
    # correct for perspective so it lands on the page mm asked for
    f = (12 + y) / 12
    ob.location = (px(cx_mm) * f, y, CAMZ + (pz(base_mm) - CAMZ) * f)
    ob.rotation_euler = (PI / 2, 0, 0)
    fc = cu.copy(); fc.extrude = 0; fc.bevel_depth = 0; fc.materials.clear(); fc.materials.append(FACE)
    fo = bpy.data.objects.new(body + "_face", fc); S.col.objects.link(fo)
    fo.location = Vector(ob.location) + Vector((0, -depth / 2 - 0.008, 0)); fo.rotation_euler = ob.rotation_euler


letters("CHRYSALIS", 148.5, 243, 244, spacing=1.04)
letters("PROJECT", 148.5, 182.0, 62, spacing=1.55, depth=0.04)

# ── the chrysalis ───────────────────────────────────────────────────────
CX, CY = 0.0, -0.95
K = (12 + CY) / 12            # it hangs in front of the wall: shrink so it lands on the page mm asked for
Z0, H = CAMZ + (pz(168) - CAMZ) * K, 153 * U * K   # bottom tip, height


def prof(t):                   # t 0 bottom .. 1 top
    k = [(0, .02), (.05, .12), (.15, .30), (.30, .46), (.48, .60), (.62, .67), (.74, .665), (.84, .55), (.91, .34), (.96, .15), (1, .05)]
    for (a, ra), (b, rb) in zip(k, k[1:]):
        if t <= b:
            u = (t - a) / (b - a); u = u * u * (3 - 2 * u) * .5 + u * .5
            return ra + (rb - ra) * u
    return .05


def seg(t):                    # abdomen rings on the lower half
    if t > .52: return 1.0
    return 1 + 0.045 * math.sin(t / .52 * 7 * 2 * PI) * min(1, (0.56 - t) / .12)


NU, NV = 256, 320
verts, faces, uv = [], [], []
for j in range(NV + 1):
    t_ = j / NV
    for i in range(NU):
        th = 2 * PI * i / NU
        fold = 1 + 0.018 * math.sin(th * 5 + t_ * 9) + 0.010 * math.sin(th * 13 - t_ * 21) + 0.008 * math.sin(th * 3 + t_ * 40)
        r = prof(t_) * seg(t_) * fold
        verts.append((CX + r * math.cos(th) * 1.02, CY + r * math.sin(th) * 0.9, Z0 + H * t_))
for j in range(NV):
    for i in range(NU):
        a_, b_ = j * NU + i, j * NU + (i + 1) % NU
        faces.append((a_, b_, b_ + NU, a_ + NU))
me = bpy.data.meshes.new("Chrysalis"); me.from_pydata(verts, [], faces)
for p in me.polygons: p.use_smooth = True
shell = bpy.data.objects.new("Chrysalis", me); S.col.objects.link(shell)

m, N, L = nodes_of("Cocoon")
tc = N.new("ShaderNodeTexCoord")
mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 1, 0.55); L.new(tc.outputs["Object"], mp.inputs[0])
warp = N.new("ShaderNodeTexNoise"); warp.inputs["Scale"].default_value = 3; warp.inputs["Detail"].default_value = 5; L.new(mp.outputs[0], warp.inputs["Vector"])
ad = N.new("ShaderNodeVectorMath"); ad.operation = "MULTIPLY_ADD"; ad.inputs[1].default_value = (.15, .15, .15)
L.new(warp.outputs["Color"], ad.inputs[0]); L.new(mp.outputs[0], ad.inputs[2])
def vein(scale, w):
    v = N.new("ShaderNodeTexVoronoi"); v.feature = "DISTANCE_TO_EDGE"; v.inputs["Scale"].default_value = scale
    L.new(ad.outputs[0], v.inputs["Vector"])
    r = N.new("ShaderNodeMapRange"); r.interpolation_type = "SMOOTHSTEP"
    r.inputs["From Max"].default_value = w; r.inputs["To Min"].default_value = 1; r.inputs["To Max"].default_value = 0
    L.new(v.outputs["Distance"], r.inputs["Value"]); return r.outputs[0]
v1, v2 = vein(2.7, 0.028), vein(12, 0.05)
v2b = N.new("ShaderNodeMath"); v2b.operation = "MULTIPLY"; v2b.inputs[1].default_value = .22; L.new(v2, v2b.inputs[0])
vs = N.new("ShaderNodeMath"); vs.operation = "MAXIMUM"; L.new(v1, vs.inputs[0]); L.new(v2b.outputs[0], vs.inputs[1])
base = ramp(N, [(.3, (.62, .07, .012)), (.55, (.90, .22, .04)), (.8, (1, .46, .13))]); L.new(warp.outputs["Fac"], base.inputs[0])
cm = N.new("ShaderNodeMix"); cm.data_type = "RGBA"; cm.inputs["B"].default_value = (.12, .006, .004, 1)
L.new(vs.outputs[0], cm.inputs["Factor"]); L.new(base.outputs[0], cm.inputs["A"])
tr = N.new("ShaderNodeBsdfTranslucent"); L.new(cm.outputs["Result"], tr.inputs["Color"])
tp = N.new("ShaderNodeBsdfTransparent"); L.new(cm.outputs["Result"], tp.inputs["Color"])
mx = N.new("ShaderNodeMixShader"); mx.inputs[0].default_value = .62; L.new(tr.outputs[0], mx.inputs[1]); L.new(tp.outputs[0], mx.inputs[2])
gl = N.new("ShaderNodeBsdfGlossy"); gl.inputs["Roughness"].default_value = .34; gl.inputs["Color"].default_value = (.9, .95, 1, 1)
fr = N.new("ShaderNodeLayerWeight"); fr.inputs["Blend"].default_value = .10
bn = N.new("ShaderNodeTexNoise"); bn.inputs["Scale"].default_value = 40; bn.inputs["Detail"].default_value = 8; L.new(mp.outputs[0], bn.inputs["Vector"])
hs = N.new("ShaderNodeMath"); hs.operation = "MULTIPLY_ADD"; hs.inputs[1].default_value = .25; L.new(bn.outputs["Fac"], hs.inputs[0]); L.new(vs.outputs[0], hs.inputs[2])
bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .55; bp.inputs["Distance"].default_value = .03; L.new(hs.outputs[0], bp.inputs["Height"])
L.new(bp.outputs[0], gl.inputs["Normal"])
mg = N.new("ShaderNodeMixShader"); L.new(fr.outputs["Fresnel"], mg.inputs[0]); L.new(mx.outputs[0], mg.inputs[1]); L.new(gl.outputs[0], mg.inputs[2])
L.new(mg.outputs[0], N["Material Output"].inputs["Surface"])
me.materials.append(m)

# the person inside: hands flat on the membrane, head bowed
S._ZPOSES["inside"] = {
    "spine": (0, -.05, 1), "chest": (0, -.12, 1), "neck": (0, -.3, 1), "head": (.18, -.35, 1),
    "upper_arm.L": (.62, -.50, -.75), "forearm.L": (.22, -.55, 1), "hand.L": (.10, .05, 1),
    "upper_arm.R": (-.60, -.50, -.95), "forearm.R": (-.25, -.6, .85), "hand.R": (-.12, .05, 1),
    "thigh.L": (.0, -.28, -1), "shin.L": (-.08, .30, -1), "thigh.R": (-.03, -.05, -1), "shin.R": (.06, .14, -1), }
SK, N, L = nodes_of("Inside"); b = N["Principled BSDF"]; b.inputs["Base Color"].default_value = (.06, .012, .006, 1); b.inputs["Roughness"].default_value = .5


_WEAR = {}


def wear(gender):
    """Jacket, trousers, shoes and hair as shells of the kit body (they keep its weights, so they pose with it)."""
    import bmesh
    if gender in _WEAR: return _WEAR[gender]
    body = S._zombie_template(gender)[0]
    fem = gender == "female"
    def part(nm, keep, push, wrinkle=0.0, shape=None, inset=0.0):
        o = body.copy(); o.data = body.data.copy(); o.name = f"WT_{nm}_{gender}"; S.col.objects.link(o)
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context="FACES")
        for _ in range(3): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.normal_update()
        for v in bm.verts:
            c = v.co
            w = math.sin(c.z * 46 + c.x * 17 + 3 * math.sin(c.y * 21)) * math.sin(c.x * 31 + c.z * 13)
            v.co = c + v.normal * (push + wrinkle * w)
            if shape: shape(v)
        bm.to_mesh(o.data); bm.free()
        o.modifiers.new("solid", "SOLIDIFY").thickness = .012
        o.hide_render = True; o.hide_set(True)
        return o
    def flare(v):                       # jacket hem and collar stand off the body
        if v.co.z < 1.0 and abs(v.co.x) < .25: v.co.x *= 1.07; v.co.y *= 1.10
    def bob(v):                         # longer hair falls to the shoulders
        if v.co.z < 1.60 and v.co.y > -.04: v.co.y += .03; v.co.z -= (1.60 - v.co.z) * .9
    hz = 1.0 if not fem else .975
    _WEAR[gender] = dict(
        jacket=part("jacket", lambda c: .86 * hz < c.z < 1.50 * hz and not (abs(c.x) > .40 and c.z < .93 * hz) or (abs(c.x) > .30 and .90 * hz < c.z < 1.2), .030, .007, flare),
        trousers=part("trousers", lambda c: .07 < c.z < .98 * hz and abs(c.x) < .28, .020, .006),
        shoes=part("shoes", lambda c: c.z < .12, .026),
        hair=part("hair", lambda c: c.z > 1.60 * hz or (c.z > (1.48 if fem else 1.54) * hz and c.y > .01), .040 if fem else .026, .010, bob if fem else None))
    return _WEAR[gender]


def person(name, loc, rotz, pose, gender, mats, scale=1.0, clothes=None):
    """The kit's rigged body; `clothes` = (jacket, trousers, shoes, hair) materials, or None for a bare figure."""
    r = S.zombie(name, loc, rotz=rotz, pose=pose, gender=gender, scale=scale)
    for o in list(r.children):
        if "_body" in o.name:
            o.material_slots[0].material = mats[0]
            o.modifiers["sub"].render_levels = 2
        else: o.hide_render = True
    if clothes:
        for (k, src), mt in zip(wear(gender).items(), clothes):
            if mt is None: continue
            o = src.copy(); o.data = src.data.copy(); o.name = f"{name}_{k}"; S.col.objects.link(o)
            o.parent = r; o.hide_render = False; o.hide_set(False)
            for mo in o.modifiers:
                if mo.type == "ARMATURE": mo.object = r
            o.data.materials.clear(); o.data.materials.append(mt)
            sb = o.modifiers.new("sub", "SUBSURF"); sb.render_levels = 1
    return r


person("Occupant", (CX, CY - .01, Z0 + .50), 0, "inside", "female", (SK,), 1.16, clothes=(None, SK, None, None))
# a burning lining on the far side of the membrane, so the figure reads as a silhouette
CORE, N, L = nodes_of("Core")
tc = N.new("ShaderNodeTexCoord")
mp = N.new("ShaderNodeMapping"); mp.inputs["Location"].default_value = (-CX / .62, 0, -(Z0 + H * .66) / 1.75); mp.inputs["Scale"].default_value = (1 / .62, 0, 1 / 1.75)
L.new(tc.outputs["Object"], mp.inputs[0])
ln = N.new("ShaderNodeVectorMath"); ln.operation = "LENGTH"; L.new(mp.outputs[0], ln.inputs[0])
nz = N.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 3.5; nz.inputs["Detail"].default_value = 7; L.new(tc.outputs["Object"], nz.inputs["Vector"])
ma = N.new("ShaderNodeMath"); ma.operation = "MULTIPLY_ADD"; ma.inputs[1].default_value = .45; ma.inputs[2].default_value = -.22; L.new(nz.outputs["Fac"], ma.inputs[0])
sm = N.new("ShaderNodeMath"); sm.operation = "ADD"; L.new(ln.outputs["Value"], sm.inputs[0]); L.new(ma.outputs[0], sm.inputs[1])
cr = ramp(N, [(0, (1, .62, .20)), (.30, (1, .36, .06)), (.62, (.50, .06, .007)), (1, (.13, .008, .002))]); L.new(sm.outputs[0], cr.inputs[0])
em = N.new("ShaderNodeEmission"); L.new(cr.outputs[0], em.inputs["Color"]); em.inputs["Strength"].default_value = 6.5
L.new(em.outputs[0], N["Material Output"].inputs["Surface"])
cv, cf = [], []
for j in range(121):
    t_ = j / 120
    for i in range(65):
        th = PI * i / 64; rr = prof(t_) * .94
        cv.append((CX + rr * math.cos(th) * 1.02, CY + rr * math.sin(th) * .84, Z0 + H * t_))
for j in range(120):
    for i in range(64): q = j * 65 + i; cf.append((q, q + 1, q + 66, q + 65))
cme = bpy.data.meshes.new("Lining"); cme.from_pydata(cv, [], cf); cme.materials.append(CORE)
for p in cme.polygons: p.use_smooth = True
S.col.objects.link(bpy.data.objects.new("Lining", cme))
S.point_light("CocoonCore", (CX, CY + .22, Z0 + H * .86), 28, (1, .42, .12), .12)
S.point_light("CocoonLow", (CX, CY + .25, Z0 + H * .30), 26, (1, .24, .05), .10)
S.point_light("CocoonThrow", (CX, CY - 1.6, Z0 + H * .5), 26, (1, .28, .08), .8)

# ── the wings: veined membrane stretched from the chrysalis across the wall ─
# outline points per wing (page mm offsets from the root), root at the shoulder of the chrysalis
def catmull(P, n):
    out = []
    Q = [P[0]] + P + [P[-1]]
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = map(Vector, (Q[i - 1], Q[i], Q[i + 1], Q[i + 2]))
        for k in range(n):
            t = k / n
            out.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(Vector(Q[-2]))
    return out

FORE = [(16, 12), (48, 44), (88, 63), (124, 66), (133, 58), (126, 38), (112, 16), (100, -2), (84, -14), (58, -16), (30, -14), (14, -10)]
HIND = [(12, -2), (50, -10), (86, -14), (106, -28), (108, -48), (94, -64), (78, -70), (68, -84), (56, -78), (40, -66), (24, -50), (10, -30)]


def wing_mat(name, eye):
    m, N, L = nodes_of(name)
    m.use_backface_culling = False
    uvn = N.new("ShaderNodeUVMap"); sep = N.new("ShaderNodeSeparateXYZ"); L.new(uvn.outputs[0], sep.inputs[0])
    tc = N.new("ShaderNodeTexCoord")
    nz = N.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 2.2; nz.inputs["Detail"].default_value = 9; nz.inputs["Roughness"].default_value = .62
    L.new(tc.outputs["Object"], nz.inputs["Vector"])
    ad = N.new("ShaderNodeMath"); ad.operation = "MULTIPLY_ADD"; ad.inputs[1].default_value = .42; ad.inputs[2].default_value = -.21
    L.new(nz.outputs["Fac"], ad.inputs[0])
    rr = N.new("ShaderNodeMath"); rr.operation = "ADD"; L.new(sep.outputs["Y"], rr.inputs[0]); L.new(ad.outputs[0], rr.inputs[1])
    col = ramp(N, [(0, (1, .50, .16)), (.25, (.92, .20, .05)), (.52, (.62, .045, .02)), (.74, (.28, .012, .010)), (.82, (.75, .10, .04)), (.88, (.16, .008, .008)), (1, (.05, .004, .004))])
    L.new(rr.outputs[0], col.inputs[0])
    # fine cell veins
    vo = N.new("ShaderNodeTexVoronoi"); vo.feature = "DISTANCE_TO_EDGE"; vo.inputs["Scale"].default_value = 9
    L.new(tc.outputs["Object"], vo.inputs["Vector"])
    vr = N.new("ShaderNodeMapRange"); vr.inputs["From Max"].default_value = .05; vr.inputs["To Min"].default_value = .82; vr.inputs["To Max"].default_value = 0
    L.new(vo.outputs["Distance"], vr.inputs["Value"])
    c2 = N.new("ShaderNodeMix"); c2.data_type = "RGBA"; c2.inputs["B"].default_value = (.03, .002, .002, 1)
    L.new(vr.outputs[0], c2.inputs["Factor"]); L.new(col.outputs[0], c2.inputs["A"])
    # eye spot
    ex = N.new("ShaderNodeVectorMath"); ex.operation = "SUBTRACT"; ex.inputs[1].default_value = (eye[0], 0, eye[1])
    L.new(tc.outputs["Object"], ex.inputs[0])
    fl = N.new("ShaderNodeVectorMath"); fl.operation = "MULTIPLY"; fl.inputs[1].default_value = (1, 0, 1.12); L.new(ex.outputs[0], fl.inputs[0])
    ln = N.new("ShaderNodeVectorMath"); ln.operation = "LENGTH"; L.new(fl.outputs[0], ln.inputs[0])
    dv = N.new("ShaderNodeMath"); dv.operation = "MULTIPLY_ADD"; dv.inputs[1].default_value = 1 / eye[2]; L.new(ln.outputs["Value"], dv.inputs[0])
    wob = N.new("ShaderNodeMath"); wob.operation = "MULTIPLY_ADD"; wob.inputs[1].default_value = .3; wob.inputs[2].default_value = -.15; L.new(nz.outputs["Fac"], wob.inputs[0]); L.new(wob.outputs[0], dv.inputs[2])
    ec = ramp(N, [(0, (.004, .002, .002)), (.40, (.006, .002, .002)), (.46, (1, .55, .2)), (.58, (.95, .30, .07)), (.66, (.03, .003, .003)), (.80, (.05, .004, .004)), (.88, (.7, .10, .04)), (.96, (.2, .01, .01))])
    L.new(dv.outputs[0], ec.inputs[0])
    lt = N.new("ShaderNodeMapRange"); lt.inputs["From Min"].default_value = .92; lt.inputs["From Max"].default_value = 1.0; lt.inputs["To Min"].default_value = .94; lt.inputs["To Max"].default_value = 0
    L.new(dv.outputs[0], lt.inputs["Value"])
    c3 = N.new("ShaderNodeMix"); c3.data_type = "RGBA"; L.new(lt.outputs[0], c3.inputs["Factor"]); L.new(c2.outputs["Result"], c3.inputs["A"]); L.new(ec.outputs[0], c3.inputs["B"])
    tr = N.new("ShaderNodeBsdfTranslucent"); L.new(c3.outputs["Result"], tr.inputs["Color"])
    pb = N["Principled BSDF"]; L.new(c3.outputs["Result"], pb.inputs["Base Color"]); pb.inputs["Roughness"].default_value = .34
    bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .5; bp.inputs["Distance"].default_value = .02
    L.new(vr.outputs[0], bp.inputs["Height"]); L.new(bp.outputs[0], pb.inputs["Normal"])
    mx = N.new("ShaderNodeMixShader"); mx.inputs[0].default_value = .72; L.new(pb.outputs[0], mx.inputs[1]); L.new(tr.outputs[0], mx.inputs[2])
    # torn margin and a few holes
    hn = N.new("ShaderNodeTexNoise"); hn.inputs["Scale"].default_value = 7; hn.inputs["Detail"].default_value = 10; hn.inputs["Roughness"].default_value = .65
    L.new(tc.outputs["Object"], hn.inputs["Vector"])
    pw = N.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = 9; L.new(sep.outputs["Y"], pw.inputs[0])
    sm = N.new("ShaderNodeMath"); sm.operation = "MULTIPLY_ADD"; sm.inputs[1].default_value = .26; L.new(pw.outputs[0], sm.inputs[0]); L.new(hn.outputs["Fac"], sm.inputs[2])
    gt = N.new("ShaderNodeMath"); gt.operation = "GREATER_THAN"; gt.inputs[1].default_value = .70; L.new(sm.outputs[0], gt.inputs[0])
    tp = N.new("ShaderNodeBsdfTransparent")
    fx = N.new("ShaderNodeMixShader"); L.new(gt.outputs[0], fx.inputs[0]); L.new(mx.outputs[0], fx.inputs[1]); L.new(tp.outputs[0], fx.inputs[2])
    L.new(fx.outputs[0], N["Material Output"].inputs["Surface"])
    return m


VEIN = S.mat_basic("WingVein", (.035, .006, .005), .3)
SILK, N, L = nodes_of("Silk"); b = N["Principled BSDF"]; b.inputs["Base Color"].default_value = (.5, .30, .22, 1); b.inputs["Roughness"].default_value = .45
ROOT_Z = pz(84)


def tube(name, pts, r0, r1, mat):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 1; cu.bevel_resolution = 2
    sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1); sp.points[i].radius = r0 + (r1 - r0) * i / (len(pts) - 1)
    cu.materials.append(mat)
    ob = bpy.data.objects.new(name, cu); S.col.objects.link(ob); return ob


def wing(name, outline, side, y0, mat, nveins, seed):
    rn = random.Random(seed)
    edge = catmull([Vector((a_, b_)) for a_, b_ in outline], 24)
    root = Vector((9, 2))
    n = len(edge); R = 90
    jag = [1 - .035 * abs(math.sin(i * .37 + seed)) - .03 * rn.random() ** 3 for i in range(n)]
    phase = rn.uniform(0, 6)

    def P(i, t):
        i0 = int(i); f = i - i0; i1 = min(n - 1, i0 + 1)
        e = edge[i0].lerp(edge[i1], f)
        q = root.lerp(e, t)
        # bow the radial lines a little so veins curve like a real wing
        d = e - root; q += Vector((-d.y, d.x)) * .10 * math.sin(t * PI) * (1 - 2 * i / n)
        u = i / n
        y = y0 - .16 * math.sin(t * PI * .9) + .05 * math.sin(u * 38 + phase) * t * t - .22 * (1 - t) ** 2 + .08 * t
        return (side * q.x * U, y, ROOT_Z + q.y * U)
    def inside(p):                  # within the chrysalis body
        t = (p[2] - Z0) / H
        return 0 < t < 1 and abs(p[0] - CX) < prof(t) * .93
    vs, fs, uvs = [], [], []
    for j in range(R + 1):
        t = j / R
        for i in range(n):
            vs.append(P(i, t * (1 - (1 - jag[i]) * t ** 6))); uvs.append((i / n, t))
    for j in range(R):
        for i in range(n - 1):
            
            a_ = j * n + i
            if not inside(vs[a_]): fs.append((a_, a_ + 1, a_ + 1 + n, a_ + n))
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs)
    ul = me.uv_layers.new()
    for lp in me.loops: ul.data[lp.index].uv = uvs[lp.vertex_index]
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat)
    S.col.objects.link(bpy.data.objects.new(name, me))
    # main veins, forking toward the margin
    for k in range(nveins):
        i = (k + .5) / nveins * (n - 1)
        off = lambda p: (p[0], p[1] - .012, p[2])
        tube(f"{name}_v{k}", [off(q) for q in (P(i, t / 60) for t in range(60)) if not inside(q)], .020, .005, VEIN)
        for s2 in (-1, 1):
            if nveins == 9 and k in (0, nveins - 1): continue
            t0 = rn.uniform(.45, .62); spread = (n / nveins) * .34 * s2
            tube(f"{name}_v{k}{s2}", [off(w) for w in (P(max(0, min(n - 1, i + spread * (q / 20) ** .8)), t0 + (.97 - t0) * q / 20) for q in range(21)) if not inside(w)], .009, .003, VEIN)
    tube(f"{name}_rim", [(p[0], p[1] - .01, p[2]) for p in (P(i, jag[i]) for i in range(n // 3))], .026, .010, VEIN)
    # threads anchoring the margin to the wall
    for k in range(34):
        i = rn.uniform(.06, .94) * (n - 1); p = Vector(P(i, .96)); d = Vector((p.x, 0, p.z - ROOT_Z)).normalized()
        q = p + d * rn.uniform(.25, 1.1) + Vector((rn.uniform(-.25, .25), 0, rn.uniform(-.25, .25))); q.y = .03
        tube(f"{name}_s{k}", [p.lerp(q, u / 8) + Vector((0, 0, -.05 * math.sin(u / 8 * PI))) for u in range(9)], .0055, .0035, SILK)


for side in (-1, 1):
    fm = wing_mat(f"Fore{side}", (side * 88 * U, ROOT_Z + 27 * U, .40))
    hm = wing_mat(f"Hind{side}", (side * 74 * U, ROOT_Z - 41 * U, .30))
    wing(f"HindWing{side}", HIND, side, -.36, hm, 9, 5)
    wing(f"ForeWing{side}", FORE, side, -.52, fm, 11, 3)
    for k, (x, z, e) in enumerate([(34, 12, 34), (70, 24, 18), (106, 40, 9), (36, -26, 22), (74, -44, 9)]):
        S.point_light(f"WingBack{side}{k}", (side * x * U, -.10, ROOT_Z + z * U), e, (1, .36, .12), .18)

# silk: the chrysalis hangs from a knot of threads
top = Vector((CX, CY, Z0 + H - .05))
for k in range(90):
    a_ = rnd.uniform(0, 2 * PI); s = rnd.uniform(.3, 2.4)
    p = Vector((CX + .10 * math.cos(a_), CY + .10 * math.sin(a_), Z0 + H * rnd.uniform(.90, .985)))
    q = Vector((CX + s * math.cos(a_), CY + .9 + .25 * math.sin(a_), 8.4 + rnd.uniform(-.6, .4)))
    tube(f"Silk{k}", [p.lerp(q, u / 10) + Vector((0, 0, -.12 * s * math.sin(u / 10 * PI))) for u in range(11)], rnd.uniform(.004, .014), .004, SILK)
for k in range(34):            # wrapped round the body
    t0 = rnd.uniform(.50, .90); a0 = rnd.uniform(0, 6.28); tw = rnd.uniform(1.2, 3.4); dt = rnd.uniform(-.2, .2)
    pts = []
    for u in range(40):
        t_ = min(.97, max(.06, t0 + dt * u / 39)); th = a0 + tw * u / 39; r = prof(t_) * seg(t_) * 1.035
        pts.append((CX + r * math.cos(th) * 1.02, CY + r * math.sin(th) * .9, Z0 + H * t_))
    tube(f"Wrap{k}", pts, .005, .0025, SILK)

# ── the strangers: five people looking up, and one who is not ────────────
def cloth(name, c, rough=.8):
    return S.mat_basic(name, c, rough)
SKIN = S.mat_basic("Skin", (.30, .17, .11), .5)
look = {"spine": (0, .02, 1), "chest": (0, .04, 1), "neck": (0, .06, 1), "head": (0, .42, 1)}
def stand(a, b, lean=0, **k):
    d = dict(look); d.update({"upper_arm.L": (.20, .03, -1), "forearm.L": (a, -.16, -1), "hand.L": (.02, -.1, -1),
         "upper_arm.R": (-.20, .03, -1), "forearm.R": (-b, -.16, -1), "hand.R": (-.02, -.1, -1),
         "thigh.L": (.05 + lean, -.03, -1), "shin.L": (.02, .06, -1), "thigh.R": (-.06 + lean, .02, -1), "shin.R": (-.02, .08, -1)})
    d.update(k); return d
S._ZPOSES["s1"] = stand(.05, .1)
S._ZPOSES["s2"] = stand(.12, .02, .03, head=(.12, .40, 1))
S._ZPOSES["s3"] = stand(.02, .06, **{"upper_arm.R": (-.35, -.25, -1), "forearm.R": (.25, -1, .75), "hand.R": (.3, -.5, 1)})
S._ZPOSES["wrong"] = stand(.02, .2, .02, head=(.62, -.25, 1), neck=(.3, -.25, 1), spine=(.08, -.15, 1), **{"upper_arm.L": (.35, -.1, -1)})
DARK = cloth("Denim", (.035, .045, .07)); BOOT = cloth("Boot", (.02, .02, .02), .45); HAIRM = S.mat_basic("HairDark", (.010, .007, .006), .75)
FOLK = [("A", -1.92, -3.3, "s1", "male", (.10, .10, .09), PI - .12), ("B", -1.50, -2.0, "s2", "female", (.22, .045, .035), PI - .2),
        ("C", -2.30, -1.0, "s3", "female", (.12, .12, .10), PI - .1),
        ("D", 1.90, -3.4, "s2", "female", (.05, .12, .13), PI + .12), ("E", 2.30, -1.0, "s1", "male", (.16, .12, .06), PI + .1),
        ("F", 1.58, -1.9, "wrong", "male", (.13, .14, .14), -.12)]
PALE = S.mat_basic("Pale", (.42, .42, .38), .4)
for nm, x, y, ps, g, c, rz in FOLK:
    person("Folk" + nm, (x, y, .012), rz, ps, g, (PALE if nm == "F" else SKIN,), 1.0 if g == "male" else .97,
           clothes=(cloth("Jacket" + nm, c), DARK, BOOT, HAIRM))

# the one who is not looking up: a faint red shine in the eyes
wr = bpy.data.objects["FolkF_rig"]; zb = S._zombie_template("male")[0]
bpy.context.view_layer.update()
pb = wr.pose.bones["head"]; X = wr.matrix_world @ pb.matrix @ pb.bone.matrix_local.inverted()
from mathutils.bvhtree import BVHTree
bvh = BVHTree.FromPolygons([v.co for v in zb.data.vertices], [p.vertices for p in zb.data.polygons])
EYE = S.mat_emit("EyeShine", (1, .05, .02), 14)
top = max(v.co.z for v in zb.data.vertices)
for sx in (-1, 1):
    hit = bvh.ray_cast(Vector((sx * .033, -1, top - .118)), Vector((0, 1, 0)))[0]
    print("[eye]", hit, top)
    S.sphere(f"Eye{sx}", tuple(X @ (hit + Vector((0, .002, 0)))), .0085, EYE)

# ── light + air ──────────────────────────────────────────────────────────
S.area_light("TopRed", (0, -3.0, 9.2), (5, 2), 90, (.25, .75, .8), rot=(0, 0, 0))
for sx in (-1, 1):
    S.point_light(f"EdgeTeal{sx}", (sx * 4.2, -2.6, 2.4), 42, (.25, .9, .8), .4)
    S.point_light(f"RimRed{sx}", (sx * 1.9, -.7, 3.7), 24, (1, .20, .07), .25)
S.area_light("FrontFill", (0, -10, 5), (6, 4), 18, (.4, .7, .75), rot=(PI / 2.3, 0, 0))

S._world(.018, (.9, .8, .75), (.0015, .002, .0022))
S._render_settings(0.0, SAMPLES)
sc = S.scene
sc.view_settings.look = "AgX - Punchy"
sc.cycles.samples = SAMPLES
sc.cycles.adaptive_threshold = .01
sc.cycles.max_bounces = 8; sc.cycles.transparent_max_bounces = 16; sc.cycles.sample_clamp_indirect = 4
sc.render.resolution_x, sc.render.resolution_y = round(3579 * SCALE), round(5031 * SCALE)
sc.render.image_settings.color_mode = "RGB"; sc.render.image_settings.color_depth = "16"
cam = bpy.data.cameras.new("Cam"); co = bpy.data.objects.new("Cam", cam); S.col.objects.link(co); sc.camera = co
co.location = (0, -12, CAMZ); co.rotation_euler = (PI / 2, 0, 0)
h = 426 * U
cam.sensor_fit = "VERTICAL"; cam.sensor_height = 36; cam.lens = 36 * 12 / h
cam.shift_y = (pz(210) - CAMZ) / h
sc.render.filepath = os.path.join(S.OUT, "poster_art.png" if SCALE >= .9 else "poster_art_preview.png")
bpy.ops.render.render(write_still=True)
print("[poster]", sc.render.filepath)
