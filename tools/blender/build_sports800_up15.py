"""
Procedural 1965 Toyota Sports 800 (UP15) generator for Blender 5.2 LTS (Python 3.13).

Coordinate convention in Blender:
  +X = right side of car (RHD driver side)
  +Y = front (nose)
  -Y = rear (tail)
  +Z = up (ground plane at Z = 0.0)

Export with glTF `export_yup=True` maps Blender -> Three.js game coordinates:
  +X -> +X (right)
  +Y -> -Z (front)
  +Z -> +Y (up)

Usage (GUI):
  Open Scripting workspace in Blender 5.2 -> paste/open this script -> Run Script.
  The generated car is placed in collection `Export_Car` and preview studio in `Preview_Only`.

Usage (CLI):
  blender --background --python tools/blender/build_sports800_up15.py
  Exports `public/assets/models/sports800_up15.glb` (or next to the script if run standalone).
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree


# ==============================================================================
# 1. FACTORY DIMENSIONS — 1965 Toyota Sports 800 (UP15) (meters)
# ==============================================================================
CAR_LENGTH = 3.580
HALF_L = CAR_LENGTH * 0.5            # 1.790 m
CAR_WIDTH = 1.465
HALF_W = CAR_WIDTH * 0.5             # 0.7325 m
CAR_HEIGHT = 1.175
WHEELBASE = 2.000
HALF_WB = WHEELBASE * 0.5            # 1.000 m (matches src/data/cars/japan.ts)
USE_GAME_TRACK = True
TRACK_FRONT = 1.240 if USE_GAME_TRACK else 1.204
TRACK_REAR = 1.240 if USE_GAME_TRACK else 1.160
WHEEL_RADIUS = 0.275
WHEEL_WIDTH = 0.145
GROUND_CLEARANCE = 0.175
ARCH_RADIUS = WHEEL_RADIUS + 0.048   # 0.323 m clearance around tire
ARCH_CENTER_Z = WHEEL_RADIUS

# Key shared greenhouse anchors (all glass, pillars, roof, and interior derive from these)
BELT_Z_BASE = 0.715
ROOF_Z_PEAK = CAR_HEIGHT             # 1.175 m
ROOF_Z_EDGE = 1.132
CAB_BASE_HALF_W = 0.620
CAB_TOP_HALF_W = 0.495
WS_BASE_Y = 0.520                    # windshield base centerline Y
WS_TOP_Y = 0.145                     # windshield top header Y (raked ~38 deg)
ROOF_REAR_Y = -0.580                 # targa roll-bar arch Y
REAR_GLASS_END_Y = -1.190            # rear fastback glass base Y

EXPORT_REL_PATH = os.path.join("public", "assets", "models", "sports800_up15.glb")
SAVE_BLEND_PREVIEW = False


# ==============================================================================
# 2. BLENDER 5.2 SAFE HELPERS
# ==============================================================================
def reset_scene():
    # Не вызываем read_factory_settings: в Scripting-окне он сбрасывает контекст/UI и ломает poll() операторов.
    scene = bpy.context.scene
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col, do_unlink=True)
    for datablocks in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.worlds,
    ):
        for db in list(datablocks):
            if db.users == 0:
                datablocks.remove(db)
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    return scene


def get_or_create_collection(name, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        if parent is None:
            bpy.context.scene.collection.children.link(col)
        else:
            parent.children.link(col)
    return col


def link_exclusively(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def set_smooth_polygons(obj, smooth=True):
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh) or len(mesh.polygons) == 0:
        return
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
    mesh.update()


def set_bsdf_input(bsdf, names, value):
    if isinstance(names, str):
        names = (names,)
    for n in names:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return


def make_material(
    name,
    base_color=(0.8, 0.8, 0.8, 1.0),
    metallic=0.0,
    roughness=0.5,
    coat_weight=0.0,
    coat_roughness=0.06,
    transmission=0.0,
    ior=1.45,
    alpha=1.0,
    emission_color=None,
    emission_strength=0.0,
):
    mat = bpy.data.materials.new(name)
    if getattr(mat, "use_nodes", True) is False:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = None
    for node in nt.nodes:
        if node.type == 'BSDF_PRINCIPLED':
            bsdf = node
            break
    if bsdf is None:
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')

    set_bsdf_input(bsdf, 'Base Color', base_color)
    set_bsdf_input(bsdf, 'Metallic', metallic)
    set_bsdf_input(bsdf, 'Roughness', roughness)
    set_bsdf_input(bsdf, ('Coat Weight', 'Clearcoat'), coat_weight)
    set_bsdf_input(bsdf, ('Coat Roughness', 'Clearcoat Roughness'), coat_roughness)
    set_bsdf_input(bsdf, ('Transmission Weight', 'Transmission'), transmission)
    set_bsdf_input(bsdf, 'IOR', ior)
    set_bsdf_input(bsdf, 'Alpha', alpha)
    if emission_color is not None and emission_strength > 0.0:
        set_bsdf_input(bsdf, ('Emission Color', 'Emission'), emission_color)
        set_bsdf_input(bsdf, 'Emission Strength', emission_strength)
    return mat


def create_mesh_obj(name, bm, col, mat=None, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate(verbose=False)
    obj = bpy.data.objects.new(name, mesh)
    link_exclusively(obj, col)
    if mat is not None:
        obj.data.materials.append(mat)
    set_smooth_polygons(obj, smooth)
    return obj


def build_evaluated_bvh(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    mesh = eval_obj.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.transform(obj.matrix_world)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    eval_obj.to_mesh_clear()
    return bvh


def apply_all_modifiers(obj):
    # Запекание модификаторов через depsgraph работает из любой области Blender (вкл. Scripting Text Editor) без poll().
    if not obj.modifiers:
        return obj
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    new_mesh = bpy.data.meshes.new_from_object(
        eval_obj,
        preserve_all_data_layers=True,
        depsgraph=depsgraph,
    )
    old_mesh = obj.data
    new_mesh.name = old_mesh.name
    obj.modifiers.clear()
    obj.data = new_mesh
    new_mesh.validate(verbose=False)
    if old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)
    set_smooth_polygons(obj, True)
    return obj


def clear_selection():
    for obj in list(bpy.context.view_layer.objects):
        obj.select_set(False)


def build_tube_mesh(name, points, radius, sides, col, mat, closed_ends=True):
    """Pure-bmesh circular tube along a 3D polyline (zero bpy.ops dependency)."""
    bm = bmesh.new()
    rings = []
    n = len(points)
    pts = [Vector(p) for p in points]
    prev_up = Vector((0.0, 0.0, 1.0))
    for i, p in enumerate(pts):
        if i == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[i + 1] - pts[i - 1]).normalized()
        if tangent.length < 1e-6:
            tangent = Vector((0.0, 1.0, 0.0))
        if abs(tangent.dot(prev_up)) > 0.96:
            ref = Vector((1.0, 0.0, 0.0))
        else:
            ref = prev_up
        side_v = tangent.cross(ref).normalized()
        up_v = side_v.cross(tangent).normalized()
        prev_up = up_v
        ring = []
        for j in range(sides):
            a = (j / sides) * math.tau
            offset = (side_v * math.cos(a) + up_v * math.sin(a)) * radius
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(sides):
            nj = (j + 1) % sides
            bm.faces.new((r0[j], r0[nj], r1[nj], r1[j]))

    if closed_ends and n >= 2:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    return create_mesh_obj(name, bm, col, mat, smooth=True)


def sample_cubic_spline(ctrl_pts, samples_per_seg=8):
    """Smooth Catmull-Rom interpolation across control points."""
    pts = [Vector(p) for p in ctrl_pts]
    n = len(pts)
    if n < 2:
        return pts
    out = []
    for i in range(n - 1):
        p0 = pts[max(0, i - 1)]
        p1 = pts[i]
        p2 = pts[i + 1]
        p3 = pts[min(n - 1, i + 2)]
        steps = samples_per_seg if i < n - 2 else samples_per_seg + 1
        for k in range(steps):
            t = k / samples_per_seg
            t2 = t * t
            t3 = t2 * t
            pos = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(pos)
    return out


# ==============================================================================
# 3. TOYOTA SPORTS 800 (UP15) PROFILE FUNCTIONS
# ==============================================================================
def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x - edge0) / max(1e-6, edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def up15_top_z(y):
    """Centerline hood / rear deck height (excluding cabin)."""
    if y >= HALF_L:
        return 0.405
    if y >= 1.44:
        # Sleek teardrop UP15 nose slope down toward oval intake
        t = smoothstep(1.44, HALF_L, y)
        return 0.648 - 0.243 * (t ** 1.55)
    if y >= WS_BASE_Y:
        # Long gently arched UP15 hood
        t = (y - WS_BASE_Y) / (1.44 - WS_BASE_Y)
        return 0.720 - 0.072 * (t ** 1.15) + 0.018 * math.sin(t * math.pi)
    if y >= -0.60:
        # Cabin bay region (under glass, kept below beltline so floor doesn't poke)
        return BELT_Z_BASE - 0.015
    if y >= -1.52:
        # Tapered fastback rear deck
        t = (-0.60 - y) / (1.52 - 0.60)
        return 0.695 - 0.165 * (t ** 1.30)
    # Soft rounded tail wrap
    t = smoothstep(-1.52, -HALF_L, y)
    return 0.530 - 0.130 * (t ** 1.65)


def up15_belt_z(y):
    """Outer fender crest / shoulder height along car length."""
    if y >= 1.50:
        t = smoothstep(1.50, HALF_L, y)
        return 0.635 - 0.210 * (t ** 1.55)
    if y >= HALF_WB - 0.15:
        # Pronounced smooth front fender swell toward round headlight pods
        d = (y - HALF_WB) / 0.46
        return 0.672 + 0.052 * math.exp(-d * d * 1.35)
    if y >= -0.55:
        # Smooth waist along door
        t = (y + 0.55) / (0.85 + 0.55)
        return 0.700 + 0.014 * math.sin(t * math.pi)
    if y >= -1.50:
        # Gentle rear haunch swell over rear wheel arch
        d = (y + HALF_WB) / 0.48
        base = 0.680 - 0.105 * smoothstep(-0.55, -1.50, y)
        return base + 0.046 * math.exp(-d * d * 1.45)
    t = smoothstep(-1.50, -HALF_L, y)
    return 0.575 - 0.155 * (t ** 1.65)


def up15_sill_z(y):
    """Lower body edge (rocker sill and upward bumper sweep)."""
    z = GROUND_CLEARANCE
    if y > 1.32:
        z += 0.115 * (smoothstep(1.32, HALF_L, y) ** 1.6)
    elif y < -1.32:
        z += 0.135 * (smoothstep(-1.32, -HALF_L, y) ** 1.6)
    return z


def up15_half_width(y):
    """Plan-view outer half width (tapered teardrop nose & tail, subtle fender swells)."""
    # Plan taper
    if y >= 1.15:
        t = smoothstep(1.15, HALF_L, y)
        w = HALF_W * (1.0 - 0.25 * (t ** 1.85))
    elif y <= -1.05:
        t = smoothstep(-1.05, -HALF_L, y)
        w = HALF_W * (1.0 - 0.29 * (t ** 1.75))
    else:
        w = HALF_W * (0.985 + 0.015 * math.cos(y * 1.3))
    # Subtle flare over front & rear wheel arches
    f_front = 0.022 * math.exp(-((y - HALF_WB) / 0.36) ** 2)
    f_rear = 0.026 * math.exp(-((y + HALF_WB) / 0.38) ** 2)
    return w + f_front + f_rear


# ==============================================================================
# 4. MAIN SCULPTED BODY SHELL (PURE QUADS + MIRROR + EXACT WHEEL ARCH BOOLEAN)
# ==============================================================================
def build_body_shell(export_col, paint_mat):
    bm = bmesh.new()

    # Longitudinal stations from rear (-HALF_L) to front (+HALF_L)
    # Extra stations around cockpit bay keep rear deck & cowl crisp under Subsurf
    y_stations = [
        -HALF_L, -1.73, -1.62, -1.48, -1.34, -1.20, -1.08, -1.00,
        -0.90, -0.78, -0.66, -0.60, -0.56, -0.36, -0.16, 0.06, 0.28,
        0.46, 0.50, 0.54, 0.68, 0.80, 0.92, 1.00, 1.10, 1.24, 1.38,
        1.52, 1.64, 1.73, HALF_L,
    ]
    # 10 vertices per half-section (X >= 0): floor center -> rocker -> side bulge -> shoulder -> deck -> centerline
    rings = []
    for y in y_stations:
        hw = up15_half_width(y)
        z_sill = up15_sill_z(y)
        z_belt = up15_belt_z(y)
        z_top = up15_top_z(y)
        mid_z = 0.5 * (z_sill + z_belt)
        h_span = max(0.08, z_belt - z_sill)

        # Gentle curved front/rear plan wrap (avoids pinched beak and smile crease)
        tip_curve = 0.0
        if y > 1.32:
            tip_curve = -0.075 * (smoothstep(1.32, HALF_L, y) ** 1.6)
        elif y < -1.32:
            tip_curve = 0.070 * (smoothstep(-1.32, -HALF_L, y) ** 1.6)

        pts = [
            (0.000, y, z_sill + 0.012),
            (hw * 0.66, y + tip_curve * 0.22, z_sill),
            (hw * 0.88, y + tip_curve * 0.48, z_sill + h_span * 0.14),
            (hw * 1.01, y + tip_curve * 0.72, z_sill + h_span * 0.42),
            (hw * 1.00, y + tip_curve * 0.74, mid_z + h_span * 0.18),
            (hw * 0.91, y + tip_curve * 0.60, z_belt - h_span * 0.06),
            (hw * 0.74, y + tip_curve * 0.38, z_belt),
            (hw * 0.48, y + tip_curve * 0.16, 0.5 * (z_belt + z_top) + 0.010),
            (hw * 0.22, y + tip_curve * 0.05, z_top + 0.006),
            (0.000, y, z_top),
        ]
        # Recess center cockpit floor cleanly inside the glass bay
        if -0.57 <= y <= 0.47:
            pts[8] = (hw * 0.22, y, 0.36)
            pts[9] = (0.000, y, 0.35)
            pts[7] = (hw * 0.52, y, 0.40)

        rings.append([bm.verts.new(Vector(p)) for p in pts])

    nu = len(rings[0])
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(nu - 1):
            bm.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))

    # Rounded quad-inset endcaps prevent the Subsurf horizontal pinch crease across nose/tail
    def cap_ring_smooth(ring, direction, reverse=False):
        center_z = 0.5 * (ring[0].co.z + ring[-1].co.z)
        base_y = ring[0].co.y
        step_rings = [ring]
        for scale, push_y in ((0.62, 0.022), (0.28, 0.032)):
            new_r = []
            for idx, v in enumerate(ring):
                if idx == 0 or idx == len(ring) - 1:
                    nx = 0.0
                else:
                    nx = v.co.x * scale
                nz = center_z + (v.co.z - center_z) * scale
                ny = base_y + (v.co.y - base_y) * scale + direction * push_y
                new_r.append(bm.verts.new(Vector((nx, ny, nz))))
            step_rings.append(new_r)

        for k in range(len(step_rings) - 1):
            ra, rb = step_rings[k], step_rings[k + 1]
            for j in range(len(ra) - 1):
                if reverse:
                    bm.faces.new((ra[j + 1], ra[j], rb[j], rb[j + 1]))
                else:
                    bm.faces.new((ra[j], ra[j + 1], rb[j + 1], rb[j]))

        last = step_rings[-1]
        center_v = bm.verts.new(Vector((0.0, base_y + direction * 0.036, center_z)))
        for j in range(len(last) - 1):
            if reverse:
                bm.faces.new((center_v, last[j + 1], last[j]))
            else:
                bm.faces.new((center_v, last[j], last[j + 1]))

    cap_ring_smooth(rings[0], direction=-1.0, reverse=True)
    cap_ring_smooth(rings[-1], direction=1.0, reverse=False)

    body = create_mesh_obj("Car_Body", bm, export_col, paint_mat, smooth=True)

    # Mirror modifier for exact bilateral symmetry
    mir = body.modifiers.new("Mirror", 'MIRROR')
    mir.use_axis[0] = True
    mir.use_clip = True
    mir.merge_threshold = 0.001

    # Smooth subdivision BEFORE boolean cutouts for clean rounded fenders
    sub = body.modifiers.new("Subsurf", 'SUBSURF')
    sub.levels = 2
    sub.render_levels = 2

    apply_all_modifiers(body)

    # Boolean EXACT cylindrical wheel arch cutouts (all 4 arches)
    cutters = []
    for side in (-1.0, 1.0):
        for y_axle, track in ((HALF_WB, TRACK_FRONT), (-HALF_WB, TRACK_REAR)):
            cbm = bmesh.new()
            bmesh.ops.create_cone(
                cbm,
                cap_ends=True,
                cap_tris=False,
                segments=36,
                radius1=ARCH_RADIUS,
                radius2=ARCH_RADIUS,
                depth=0.46,
                matrix=Matrix.Translation((side * (track * 0.5 + 0.06), y_axle, ARCH_CENTER_Z))
                @ Matrix.Rotation(math.pi * 0.5, 4, 'Y'),
            )
            cutter = create_mesh_obj(f"_tmp_arch_{side}_{y_axle}", cbm, export_col, None, smooth=True)
            cutters.append(cutter)

            bmod = body.modifiers.new(f"CutArch_{side}_{y_axle}", 'BOOLEAN')
            bmod.operation = 'DIFFERENCE'
            bmod.solver = 'EXACT'
            bmod.object = cutter

    # Recess the signature oval front radiator intake under nose
    ibm = bmesh.new()
    bmesh.ops.create_uvsphere(
        ibm,
        u_segments=24,
        v_segments=12,
        radius=1.0,
        matrix=Matrix.Translation((0.0, HALF_L + 0.02, 0.39))
        @ Matrix.Diagonal((0.30, 0.16, 0.095, 1.0)),
    )
    intake_cutter = create_mesh_obj("_tmp_intake", ibm, export_col, None, smooth=True)
    cutters.append(intake_cutter)
    imod = body.modifiers.new("CutIntake", 'BOOLEAN')
    imod.operation = 'DIFFERENCE'
    imod.solver = 'EXACT'
    imod.object = intake_cutter

    apply_all_modifiers(body)

    for ct in cutters:
        ct_mesh = ct.data
        bpy.data.objects.remove(ct, do_unlink=True)
        if ct_mesh and ct_mesh.users == 0:
            bpy.data.meshes.remove(ct_mesh)

    # Small bevel / clean normals
    set_smooth_polygons(body, True)
    return body


# ==============================================================================
# 5. WHEEL ARCH LINERS & SUBTLE LIP TRIMS (MATCHES BOOLEAN CUT EXACTLY)
# ==============================================================================
def build_wheel_arches(export_col, dark_mat, paint_mat):
    objs = []
    for side in (-1.0, 1.0):
        for y_axle, track, tag in ((HALF_WB, TRACK_FRONT, "F"), (-HALF_WB, TRACK_REAR, "R")):
            # Dark inner wheel well liner
            bm = bmesh.new()
            segs = 28
            half_depth = 0.175
            x_outer = side * (up15_half_width(y_axle) - 0.025)
            x_inner = x_outer - side * half_depth * 2.0
            r = ARCH_RADIUS - 0.004
            ring_out = []
            ring_in = []
            for i in range(segs + 1):
                a = math.pi * (i / segs)  # 0 (front) .. pi (rear)
                yy = y_axle + math.cos(a) * r
                zz = ARCH_CENTER_Z + math.sin(a) * r
                ring_out.append(bm.verts.new(Vector((x_outer, yy, zz))))
                ring_in.append(bm.verts.new(Vector((x_inner, yy, zz))))
            for i in range(segs):
                bm.faces.new((ring_out[i], ring_out[i + 1], ring_in[i + 1], ring_in[i]))
            liner = create_mesh_obj(f"Car_ArchLiner_{'R' if side > 0 else 'L'}{tag}", bm, export_col, dark_mat)
            objs.append(liner)

            # Subtle rolled paint lip hugging the cut edge (NO floating thick torus!)
            tbm = bmesh.new()
            r_in = ARCH_RADIUS - 0.002
            r_out = ARCH_RADIUS + 0.018
            x_f = side * (up15_half_width(y_axle) - 0.008)
            x_b = x_f - side * 0.024
            r0, r1, r2 = [], [], []
            for i in range(segs + 1):
                a = math.pi * (i / segs)
                ca, sa = math.cos(a), math.sin(a)
                r0.append(tbm.verts.new(Vector((x_b, y_axle + ca * r_in, ARCH_CENTER_Z + sa * r_in))))
                r1.append(tbm.verts.new(Vector((x_f, y_axle + ca * r_in, ARCH_CENTER_Z + sa * r_in))))
                r2.append(tbm.verts.new(Vector((x_f - side * 0.012, y_axle + ca * r_out, ARCH_CENTER_Z + sa * r_out))))
            for i in range(segs):
                tbm.faces.new((r0[i], r0[i + 1], r1[i + 1], r1[i]))
                tbm.faces.new((r1[i], r1[i + 1], r2[i + 1], r2[i]))
            lip = create_mesh_obj(f"Car_ArchLip_{'R' if side > 0 else 'L'}{tag}", tbm, export_col, paint_mat)
            objs.append(lip)
    return objs


# ==============================================================================
# 6. WATERTIGHT GREENHOUSE (WINDSHIELD, SIDE GLASS, FASTBACK, TARGA ROOF, PILLARS)
# ==============================================================================
def greenhouse_ring(t_z):
    """Interpolated closed half-ring (X >= 0) from rear centerline -> side -> front centerline."""
    hw = CAB_BASE_HALF_W + (CAB_TOP_HALF_W - CAB_BASE_HALF_W) * t_z
    z = BELT_Z_BASE + (ROOF_Z_EDGE - BELT_Z_BASE) * t_z
    y_front = WS_BASE_Y + (WS_TOP_Y - WS_BASE_Y) * t_z
    y_rear = REAR_GLASS_END_Y + (ROOF_REAR_Y - REAR_GLASS_END_Y) * t_z
    bulge_x = math.sin(t_z * math.pi) * 0.025
    hw += bulge_x

    # Smooth curved front windshield & panoramic rear glass
    pts = [
        (0.0, y_rear - 0.04 * (1.0 - t_z), z),
        (hw * 0.52, y_rear - 0.02, z),
        (hw * 0.88, y_rear + 0.14, z),
        (hw * 0.99, y_rear + 0.34, z),
        (hw, 0.5 * (y_front + y_rear), z),
        (hw * 0.98, y_front - 0.18, z),
        (hw * 0.82, y_front - 0.05, z),
        (hw * 0.45, y_front + 0.02, z),
        (0.0, y_front + 0.04, z),
    ]
    return pts


def build_greenhouse(export_col, paint_mat, alu_mat, chrome_mat, glass_mat):
    # Glass shell (pure loft between base beltline & roof edge, mirrored)
    bm = bmesh.new()
    z_steps = 6
    rings = []
    for k in range(z_steps + 1):
        tz = k / z_steps
        rings.append([bm.verts.new(Vector(p)) for p in greenhouse_ring(tz)])
    for k in range(z_steps):
        r0, r1 = rings[k], rings[k + 1]
        for j in range(len(r0) - 1):
            bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
    glass = create_mesh_obj("Car_Glass", bm, export_col, glass_mat, smooth=True)
    mir = glass.modifiers.new("Mirror", 'MIRROR')
    mir.use_axis[0] = True
    mir.use_clip = True
    sol = glass.modifiers.new("Solidify", 'SOLIDIFY')
    sol.thickness = 0.008
    apply_all_modifiers(glass)

    # Brushed-aluminum removable UP15 targa roof panel seated directly on top ring
    rbm = bmesh.new()
    top_pts = greenhouse_ring(1.0)
    # Build 2D crown spanning from top rear arch to windshield header
    nx, ny = 8, 8
    y_min = top_pts[0][1]
    y_max = top_pts[-1][1]
    grid = []
    for iy in range(ny + 1):
        vy = iy / ny
        yy = y_min + (y_max - y_min) * vy
        # Taper roof slightly narrower toward windshield & rear
        row_hw = CAB_TOP_HALF_W * (0.94 + 0.06 * math.sin(vy * math.pi))
        row = []
        for ix in range(nx + 1):
            vx = ix / nx
            xx = row_hw * vx
            dome = (1.0 - vx * vx * 0.85) * (1.0 - (vy * 2.0 - 1.0) ** 2 * 0.45) * (ROOF_Z_PEAK - ROOF_Z_EDGE)
            row.append(rbm.verts.new(Vector((xx, yy, ROOF_Z_EDGE + dome - 0.004))))
        grid.append(row)
    for iy in range(ny):
        for ix in range(nx):
            rbm.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
    roof = create_mesh_obj("Car_Roof_Targa", rbm, export_col, alu_mat, smooth=True)
    rmir = roof.modifiers.new("Mirror", 'MIRROR')
    rmir.use_axis[0] = True
    rmir.use_clip = True
    rsol = roof.modifiers.new("Solidify", 'SOLIDIFY')
    rsol.thickness = 0.016
    rsol.offset = -1.0
    rbev = roof.modifiers.new("Bevel", 'BEVEL')
    rbev.width = 0.006
    rbev.segments = 2
    apply_all_modifiers(roof)

    # Exact A-pillars, B-rollbar hoop, and chrome window trim derived from greenhouse_ring()
    def make_tube_along(name, points, radius, mat):
        return build_tube_mesh(name, points, radius, 12, export_col, mat, closed_ends=True)

    for side in (-1.0, 1.0):
        tag = "R" if side > 0 else "L"
        a_pts = []
        b_pts = []
        for k in range(z_steps + 1):
            ring = greenhouse_ring(k / z_steps)
            pa = ring[6]
            a_pts.append((side * pa[0], pa[1], pa[2]))
            pb = ring[2]
            b_pts.append((side * pb[0], pb[1], pb[2]))
        make_tube_along(f"Car_PillarA_{tag}", a_pts, 0.019, paint_mat)
        make_tube_along(f"Car_PillarRear_{tag}", b_pts, 0.022, paint_mat)

        # Chrome drip rail along roof edge
        top_r = greenhouse_ring(1.0)
        rail_pts = [(side * top_r[j][0], top_r[j][1], top_r[j][2] + 0.002) for j in range(2, 7)]
        make_tube_along(f"Car_DripRail_{tag}", rail_pts, 0.007, chrome_mat)

    # Rear roll-over arch (classic UP15 aluminum targa hoop)
    top_arch = []
    for i in range(11):
        u = (i / 10.0) * 2.0 - 1.0
        xx = u * CAB_TOP_HALF_W * 0.96
        zz = ROOF_Z_EDGE + (1.0 - u * u) * (ROOF_Z_PEAK - ROOF_Z_EDGE) - 0.004
        top_arch.append((xx, ROOF_REAR_Y, zz))
    make_tube_along("Car_TargaHoop", top_arch, 0.018, alu_mat)

    # Lower windshield & side chrome beltline trim
    base_ring = greenhouse_ring(0.0)
    full_trim = [(-p[0], p[1], p[2] + 0.004) for p in reversed(base_ring[1:])] + base_ring
    make_tube_along("Car_WindowBeltTrim", full_trim, 0.008, chrome_mat)

    return glass, roof


# ==============================================================================
# 7. SIGNATURE UP15 HEADLIGHT SCOOPS, TAILLIGHTS, GRILLE & CHROME BUMPERS
# ==============================================================================
def build_lights_and_bumpers(export_col, paint_mat, chrome_mat, dark_mat, hl_mat, tl_mat, turn_mat, lens_mat, plate_mat):
    def add_round_lamp(name, x, y, z, radius, is_front, emission_mat):
        direction = 1.0 if is_front else -1.0
        # Recessed paint-matched aerodynamic pod seated deep inside fender
        pbm = bmesh.new()
        bmesh.ops.create_cone(
            pbm,
            cap_ends=True,
            cap_tris=False,
            segments=28,
            radius1=radius * 1.18,
            radius2=radius * 1.28,
            depth=0.22,
            matrix=Matrix.Translation((x, y - direction * 0.10, z))
            @ Matrix.Rotation(math.pi * 0.5, 4, 'X'),
        )
        create_mesh_obj(name + "_Pod", pbm, export_col, paint_mat)

        # Chrome bezel ring
        bbm = bmesh.new()
        segs = 28
        r_maj = radius * 1.04
        r_min = 0.014
        ring_verts = []
        for i in range(segs):
            a = (i / segs) * math.tau
            cy = math.cos(a)
            cz = math.sin(a)
            sub = []
            for j in range(10):
                b = (j / 10) * math.tau
                rr = r_maj + math.cos(b) * r_min
                sub.append(bbm.verts.new(Vector((x + cy * rr, y + math.sin(b) * r_min, z + cz * rr))))
            ring_verts.append(sub)
        for i in range(segs):
            ni = (i + 1) % segs
            for j in range(10):
                nj = (j + 1) % 10
                bbm.faces.new((ring_verts[i][j], ring_verts[ni][j], ring_verts[ni][nj], ring_verts[i][nj]))
        create_mesh_obj(name + "_Bezel", bbm, export_col, chrome_mat)

        # Emissive reflector disc
        dbm = bmesh.new()
        bmesh.ops.create_cone(
            dbm,
            cap_ends=True,
            cap_tris=False,
            segments=24,
            radius1=radius * 0.96,
            radius2=radius * 0.72,
            depth=0.032,
            matrix=Matrix.Translation((x, y - direction * 0.018, z))
            @ Matrix.Rotation(math.pi * 0.5 * direction, 4, 'X'),
        )
        create_mesh_obj(name, dbm, export_col, emission_mat)

        # Subtle glass dome lens
        lbm = bmesh.new()
        bmesh.ops.create_uvsphere(
            lbm,
            u_segments=20,
            v_segments=10,
            radius=radius * 0.96,
            matrix=Matrix.Translation((x, y, z))
            @ Matrix.Diagonal((1.0, 0.24, 1.0, 1.0)),
        )
        create_mesh_obj(name + "_Lens", lbm, export_col, lens_mat)

    # Classic UP15 twin round headlights
    for side, tag in ((-1.0, "L"), (1.0, "R")):
        add_round_lamp(f"Car_Lights_Front_{tag}", side * 0.455, 1.695, 0.535, 0.095, True, hl_mat)
        # Small amber turn signals mounted BELOW bumper/headlight (zero overlap!)
        tbm = bmesh.new()
        bmesh.ops.create_uvsphere(
            tbm,
            u_segments=14,
            v_segments=8,
            radius=0.032,
            matrix=Matrix.Translation((side * 0.460, 1.715, 0.315))
            @ Matrix.Diagonal((1.25, 0.55, 0.85, 1.0)),
        )
        create_mesh_obj(f"Car_TurnSignals_{tag}", tbm, export_col, turn_mat)
        # Classic round taillights seated flush on tapering tail
        add_round_lamp(f"Car_Lights_Rear_{tag}", side * 0.410, -1.705, 0.485, 0.072, False, tl_mat)

    # Recessed intake chrome crossbar + center Toyota oval badge
    gbm = bmesh.new()
    bmesh.ops.create_cube(
        gbm,
        size=1.0,
        matrix=Matrix.Translation((0.0, 1.745, 0.390))
        @ Matrix.Diagonal((0.46, 0.018, 0.016, 1.0)),
    )
    create_mesh_obj("Car_Grille_Bar", gbm, export_col, chrome_mat)

    # Curved wrap-around chrome bumpers (front & rear) — pure bmesh spline tube
    def add_bumper(name, y_tip, y_wrap, z_h, direction):
        ctrl_pts = [
            (-0.680, y_wrap, z_h),
            (-0.560, y_tip - direction * 0.03, z_h),
            (0.000, y_tip + direction * 0.02, z_h),
            (0.560, y_tip - direction * 0.03, z_h),
            (0.680, y_wrap, z_h),
        ]
        smooth_pts = sample_cubic_spline(ctrl_pts, samples_per_seg=8)
        build_tube_mesh(name, smooth_pts, 0.034, 16, export_col, chrome_mat, closed_ends=True)

        # Compact bevelled overriders
        for sx in (-0.34, 0.34):
            obm = bmesh.new()
            bmesh.ops.create_cube(
                obm,
                size=1.0,
                matrix=Matrix.Translation((sx, y_tip + direction * 0.025, z_h + 0.015))
                @ Matrix.Diagonal((0.048, 0.080, 0.125, 1.0)),
            )
            ov = create_mesh_obj(f"{name}_Guard_{'R' if sx > 0 else 'L'}", obm, export_col, chrome_mat)
            bev = ov.modifiers.new("Bevel", 'BEVEL')
            bev.width = 0.010
            bev.segments = 2
            apply_all_modifiers(ov)

    add_bumper("Car_Bumper_Front", HALF_L + 0.040, 1.48, 0.320, 1.0)
    add_bumper("Car_Bumper_Rear", -HALF_L - 0.035, -1.46, 0.325, -1.0)

    # Front & rear license plates mounted with clean clearance (zero overlap with bumper tube)
    for name, yy, zz, hh in (
        ("Plate_Front", HALF_L + 0.056, 0.210, 0.130),
        ("Plate_Rear", -HALF_L - 0.020, 0.435, 0.155),
    ):
        pbm = bmesh.new()
        bmesh.ops.create_cube(
            pbm,
            size=1.0,
            matrix=Matrix.Translation((0.0, yy, zz))
            @ Matrix.Diagonal((0.310, 0.014, hh, 1.0)),
        )
        create_mesh_obj(name, pbm, export_col, plate_mat, smooth=False)


# ==============================================================================
# 8. RAYCAST-SNAPPED EXTERIOR DETAILS (MIRRORS, HANDLES, FUEL CAP, WIPERS, EXHAUST)
# ==============================================================================
def build_snapped_details(export_col, body_obj, chrome_mat, dark_mat):
    bvh = build_evaluated_bvh(body_obj)

    def snap_top(x, y):
        hit, normal, _, _ = bvh.ray_cast(Vector((x, y, 2.0)), Vector((0.0, 0.0, -1.0)))
        if hit is not None:
            return hit, normal
        return Vector((x, y, up15_belt_z(y))), Vector((0.0, 0.0, 1.0))

    def snap_side(side, y, z):
        hit, normal, _, _ = bvh.ray_cast(Vector((side * 2.0, y, z)), Vector((-side, 0.0, 0.0)))
        if hit is not None:
            return hit, normal
        return Vector((side * up15_half_width(y), y, z)), Vector((side, 0.0, 0.0))

    # Compact low-mounted JDM bullet fender mirrors snapped precisely onto fenders
    for side, tag in ((-1.0, "L"), (1.0, "R")):
        pos, _ = snap_top(side * 0.560, 0.880)
        sbm = bmesh.new()
        bmesh.ops.create_cone(
            sbm,
            cap_ends=True,
            cap_tris=False,
            segments=12,
            radius1=0.011,
            radius2=0.008,
            depth=0.085,
            matrix=Matrix.Translation((pos.x, pos.y, pos.z + 0.038)),
        )
        create_mesh_obj(f"Car_MirrorStalk_{tag}", sbm, export_col, chrome_mat)

        hbm = bmesh.new()
        bmesh.ops.create_uvsphere(
            hbm,
            u_segments=16,
            v_segments=12,
            radius=0.044,
            matrix=Matrix.Translation((pos.x, pos.y, pos.z + 0.088))
            @ Matrix.Diagonal((0.92, 1.38, 0.84, 1.0)),
        )
        create_mesh_obj(f"Car_Mirror_{tag}", hbm, export_col, chrome_mat)

        # Door handles snapped onto exact side panel
        hp, _ = snap_side(side, -0.22, 0.625)
        dbm = bmesh.new()
        bmesh.ops.create_cube(
            dbm,
            size=1.0,
            matrix=Matrix.Translation((hp.x + side * 0.010, hp.y, hp.z))
            @ Matrix.Diagonal((0.022, 0.115, 0.020, 1.0)),
        )
        h_obj = create_mesh_obj(f"Car_DoorHandle_{tag}", dbm, export_col, chrome_mat)
        bev = h_obj.modifiers.new("Bevel", 'BEVEL')
        bev.width = 0.004
        bev.segments = 2
        apply_all_modifiers(h_obj)

        # Windshield wipers lying flat on base of glass
        wbm = bmesh.new()
        bmesh.ops.create_cube(
            wbm,
            size=1.0,
            matrix=Matrix.Translation((side * 0.18 - 0.08, WS_BASE_Y + 0.02, BELT_Z_BASE + 0.022))
            @ Matrix.Rotation(0.08, 4, 'Y')
            @ Matrix.Diagonal((0.28, 0.012, 0.010, 1.0)),
        )
        create_mesh_obj(f"Car_Wiper_{tag}", wbm, export_col, dark_mat)

    # Fuel filler cap on right rear deck
    fp, _ = snap_side(1.0, -0.96, 0.615)
    fbm = bmesh.new()
    bmesh.ops.create_cone(
        fbm,
        cap_ends=True,
        cap_tris=False,
        segments=20,
        radius1=0.036,
        radius2=0.036,
        depth=0.016,
        matrix=Matrix.Translation((fp.x + 0.004, fp.y, fp.z))
        @ Matrix.Rotation(math.pi * 0.5, 4, 'Y'),
    )
    create_mesh_obj("Car_FuelCap", fbm, export_col, chrome_mat)

    # Single classic chrome exhaust tailpipe exiting under right rear bumper
    ebm = bmesh.new()
    bmesh.ops.create_cone(
        ebm,
        cap_ends=True,
        cap_tris=False,
        segments=16,
        radius1=0.026,
        radius2=0.024,
        depth=0.38,
        matrix=Matrix.Translation((0.34, -HALF_L + 0.08, 0.215))
        @ Matrix.Rotation(math.pi * 0.5, 4, 'X'),
    )
    create_mesh_obj("Car_Exhaust", ebm, export_col, chrome_mat)


# ==============================================================================
# 9. RHD INTERIOR (STRICTLY CLAMPED INSIDE GREENHOUSE — ZERO POKING)
# ==============================================================================
def build_interior(export_col, interior_mat, wood_mat, chrome_mat):
    # Compact dash strictly behind windshield base (WS_BASE_Y = 0.520)
    dbm = bmesh.new()
    bmesh.ops.create_cube(
        dbm,
        size=1.0,
        matrix=Matrix.Translation((0.0, 0.30, 0.655))
        @ Matrix.Diagonal((1.06, 0.24, 0.16, 1.0)),
    )
    dash = create_mesh_obj("Car_Interior_Dash", dbm, export_col, interior_mat)
    bev = dash.modifiers.new("Bevel", 'BEVEL')
    bev.width = 0.025
    bev.segments = 3
    apply_all_modifiers(dash)

    # Center tunnel + shifter
    tbm = bmesh.new()
    bmesh.ops.create_cube(
        tbm,
        size=1.0,
        matrix=Matrix.Translation((0.0, -0.04, 0.43))
        @ Matrix.Diagonal((0.18, 0.88, 0.18, 1.0)),
    )
    create_mesh_obj("Car_Interior_Tunnel", tbm, export_col, interior_mat)

    sbm = bmesh.new()
    bmesh.ops.create_cone(
        sbm,
        cap_ends=True,
        segments=10,
        radius1=0.008,
        radius2=0.006,
        depth=0.22,
        matrix=Matrix.Translation((0.0, 0.14, 0.60)) @ Matrix.Rotation(0.18, 4, 'X'),
    )
    create_mesh_obj("Car_Shifter", sbm, export_col, chrome_mat)

    # Two contoured low-back bucket seats
    for side in (-1.0, 1.0):
        sx = side * 0.285
        for part_name, mat_tx, scale in (
            (f"Car_SeatBase_{'R' if side > 0 else 'L'}", Matrix.Translation((sx, -0.08, 0.42)), (0.38, 0.40, 0.10)),
            (
                f"Car_SeatBack_{'R' if side > 0 else 'L'}",
                Matrix.Translation((sx, -0.26, 0.65)) @ Matrix.Rotation(-0.24, 4, 'X'),
                (0.36, 0.10, 0.42),
            ),
        ):
            gbm = bmesh.new()
            bmesh.ops.create_cube(gbm, size=1.0, matrix=mat_tx @ Matrix.Diagonal((*scale, 1.0)))
            seat = create_mesh_obj(part_name, gbm, export_col, interior_mat)
            sbev = seat.modifiers.new("Bevel", 'BEVEL')
            sbev.width = 0.025
            sbev.segments = 2
            apply_all_modifiers(seat)

    # Classic 3-spoke wood-rim steering wheel (Right side — JDM)
    sw_parent = bpy.data.objects.new("Car_SteeringWheel", None)
    sw_parent.location = Vector((0.285, 0.14, 0.725))
    sw_parent.rotation_euler = (math.radians(-68), 0.0, 0.0)
    link_exclusively(sw_parent, export_col)

    rbm = bmesh.new()
    segs = 28
    r_maj = 0.145
    r_min = 0.013
    ring = []
    for i in range(segs):
        a = (i / segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        sub = []
        for j in range(10):
            b = (j / 10) * math.tau
            rr = r_maj + math.cos(b) * r_min
            sub.append(rbm.verts.new(Vector((ca * rr, sa * rr, math.sin(b) * r_min))))
        ring.append(sub)
    for i in range(segs):
        ni = (i + 1) % segs
        for j in range(10):
            nj = (j + 1) % 10
            rbm.faces.new((ring[i][j], ring[ni][j], ring[ni][nj], ring[i][nj]))
    rim = create_mesh_obj("Car_SteeringRim", rbm, export_col, wood_mat)
    rim.parent = sw_parent


# ==============================================================================
# 10. WHEELS: SCULPTED RADIAL TIRES + CLASSIC 8-SLOT UP15 STEELIES + CALIPERS
# ==============================================================================
def build_single_wheel(name, x, y, is_right, export_col, rubber_mat, rim_mat, chrome_mat, dark_mat, caliper_mat):
    root = bpy.data.objects.new(name, None)
    root.location = Vector((x, y, WHEEL_RADIUS))
    link_exclusively(root, export_col)

    out_sign = 1.0 if is_right else -1.0
    hw = WHEEL_WIDTH * 0.5
    r_out = WHEEL_RADIUS
    r_in = r_out * 0.61

    # Revolved tire profile
    profile = [
        (r_in, -hw * 0.84),
        (r_in + (r_out - r_in) * 0.28, -hw * 0.96),
        (r_in + (r_out - r_in) * 0.68, -hw),
        (r_out * 0.955, -hw * 0.90),
        (r_out * 0.994, -hw * 0.68),
        (r_out, 0.0),
        (r_out * 0.994, hw * 0.68),
        (r_out * 0.955, hw * 0.90),
        (r_in + (r_out - r_in) * 0.68, hw),
        (r_in + (r_out - r_in) * 0.28, hw * 0.96),
        (r_in, hw * 0.84),
    ]
    tbm = bmesh.new()
    segs = 44
    rings = []
    for i in range(segs):
        a = (i / segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        rings.append([tbm.verts.new(Vector((px, ca * pr, sa * pr))) for pr, px in profile])
    for i in range(segs):
        ni = (i + 1) % segs
        for j in range(len(profile) - 1):
            tbm.faces.new((rings[i][j], rings[ni][j], rings[ni][j + 1], rings[i][j + 1]))
    tire = create_mesh_obj(name + "_Tire", tbm, export_col, rubber_mat)
    tire.parent = root

    # Painted steel rim dish + outer lip
    rbm = bmesh.new()
    bmesh.ops.create_cone(
        rbm,
        cap_ends=True,
        cap_tris=False,
        segments=36,
        radius1=r_in * 1.01,
        radius2=r_in * 0.98,
        depth=WHEEL_WIDTH * 0.72,
        matrix=Matrix.Rotation(math.pi * 0.5, 4, 'Y'),
    )
    rim = create_mesh_obj(name + "_Rim", rbm, export_col, rim_mat)
    rim.parent = root

    # 8 radial ventilation slots (real recessed feel)
    for i in range(8):
        a = (i / 8) * math.tau
        sbm = bmesh.new()
        bmesh.ops.create_cube(
            sbm,
            size=1.0,
            matrix=Matrix.Rotation(a, 4, 'X')
            @ Matrix.Translation((out_sign * WHEEL_WIDTH * 0.365, r_in * 0.68, 0.0))
            @ Matrix.Diagonal((0.012, 0.032, 0.044, 1.0)),
        )
        slot = create_mesh_obj(f"{name}_Slot_{i}", sbm, export_col, dark_mat, smooth=False)
        slot.parent = root

    # Classic chrome dish hubcap
    hbm = bmesh.new()
    bmesh.ops.create_uvsphere(
        hbm,
        u_segments=24,
        v_segments=12,
        radius=r_in * 0.48,
        matrix=Matrix.Translation((out_sign * WHEEL_WIDTH * 0.36, 0.0, 0.0))
        @ Matrix.Diagonal((0.36, 1.0, 1.0, 1.0)),
    )
    hub = create_mesh_obj(name + "_Hubcap", hbm, export_col, chrome_mat)
    hub.parent = root

    # Non-rotating brake caliper tucked behind rim
    cbm = bmesh.new()
    bmesh.ops.create_cube(
        cbm,
        size=1.0,
        matrix=Matrix.Translation((x - out_sign * 0.025, y - r_out * 0.30, WHEEL_RADIUS + 0.02))
        @ Matrix.Diagonal((0.045, 0.075, 0.11, 1.0)),
    )
    create_mesh_obj(name.replace("Wheel_", "Caliper_"), cbm, export_col, caliper_mat)

    return root


# ==============================================================================
# 11. STUDIO PREVIEW LIGHTING (KEPT SEPARATE FROM EXPORT COLLECTION)
# ==============================================================================
def build_preview_studio(preview_col):
    # Subtle matte studio floor at Z = 0.0
    fbm = bmesh.new()
    bmesh.ops.create_grid(fbm, x_segments=1, y_segments=1, size=8.0)
    floor_mat = make_material("Preview_Floor", base_color=(0.14, 0.16, 0.19, 1.0), roughness=0.72)
    create_mesh_obj("Preview_Floor", fbm, preview_col, floor_mat, smooth=False)

    # Key + Rim + Fill lights
    lights = [
        ("KeyLight", (3.5, 4.2, 3.8), 650.0, 2.5, (1.0, 0.96, 0.90)),
        ("RimLight", (-3.8, -3.5, 3.2), 450.0, 2.2, (0.85, 0.92, 1.0)),
        ("FillLight", (-3.5, 2.8, 2.2), 240.0, 3.5, (0.92, 0.96, 1.0)),
    ]
    for name, loc, energy, size, color in lights:
        ld = bpy.data.lights.new(name, type='AREA')
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.location = Vector(loc)
        direction = Vector((0.0, 0.0, 0.55)) - lo.location
        lo.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        link_exclusively(lo, preview_col)

    # 3/4 hero camera
    cam_data = bpy.data.cameras.new("Preview_Camera")
    cam_data.lens = 50.0
    cam = bpy.data.objects.new("Preview_Camera", cam_data)
    cam.location = Vector((3.4, 3.9, 1.55))
    cam_dir = Vector((0.0, 0.05, 0.52)) - cam.location
    cam.rotation_euler = cam_dir.to_track_quat('-Z', 'Y').to_euler()
    link_exclusively(cam, preview_col)
    bpy.context.scene.camera = cam

    # Subtle dark neutral world background
    world = bpy.data.worlds.new("Preview_World")
    if getattr(world, "use_nodes", True) is False:
        world.use_nodes = True
    bpy.context.scene.world = world
    for node in world.node_tree.nodes:
        if node.type == 'BACKGROUND':
            node.inputs['Color'].default_value = (0.08, 0.10, 0.13, 1.0)
            node.inputs['Strength'].default_value = 0.6


# ==============================================================================
# 12. BUILD & EXPORT GLB
# ==============================================================================
def export_car_glb(export_col):
    # Resolve output path cleanly whether invoked from project root or Blender GUI
    script_dir = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.getcwd()
    proj_root = os.path.abspath(os.path.join(script_dir, "..", ".."))
    target_dir = os.path.join(proj_root, "public", "assets", "models")
    if os.path.isdir(os.path.join(proj_root, "public")):
        os.makedirs(target_dir, exist_ok=True)
        out_path = os.path.join(target_dir, "sports800_up15.glb")
    else:
        out_path = os.path.join(os.path.expanduser("~"), "sports800_up15.glb")

    clear_selection()
    for obj in export_col.objects:
        obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
    )
    print(f"[UP15] Exported GLB -> {out_path}")
    return out_path


def main():
    reset_scene()
    export_col = get_or_create_collection("Export_Car")
    preview_col = get_or_create_collection("Preview_Only")

    # Classic 1965 Toyota Sports 800 rich vermilion lacquer (NOT washed-out pink)
    paint_mat = make_material("Mat_Paint", base_color=(0.56, 0.045, 0.032, 1.0), metallic=0.14, roughness=0.22, coat_weight=1.0, coat_roughness=0.05)
    alu_mat = make_material("Mat_TargaAlu", base_color=(0.76, 0.78, 0.80, 1.0), metallic=0.88, roughness=0.28)
    chrome_mat = make_material("Mat_Chrome", base_color=(0.94, 0.96, 0.98, 1.0), metallic=1.0, roughness=0.06)
    dark_mat = make_material("Mat_DarkTrim", base_color=(0.04, 0.045, 0.052, 1.0), metallic=0.10, roughness=0.76)
    rubber_mat = make_material("Mat_TireRubber", base_color=(0.035, 0.038, 0.042, 1.0), metallic=0.02, roughness=0.88)
    rim_mat = make_material("Mat_RimSteel", base_color=(0.74, 0.72, 0.67, 1.0), metallic=0.82, roughness=0.24)
    caliper_mat = make_material("Mat_Caliper", base_color=(0.52, 0.05, 0.04, 1.0), metallic=0.25, roughness=0.35)
    interior_mat = make_material("Mat_Interior", base_color=(0.055, 0.048, 0.044, 1.0), metallic=0.0, roughness=0.84)
    wood_mat = make_material("Mat_Wood", base_color=(0.24, 0.11, 0.04, 1.0), metallic=0.05, roughness=0.34, coat_weight=0.5)
    glass_mat = make_material("Mat_Glass", base_color=(0.08, 0.13, 0.18, 1.0), metallic=0.05, roughness=0.04, transmission=0.65, ior=1.52, alpha=0.45)
    lens_mat = make_material("Mat_LampLens", base_color=(0.95, 0.97, 1.0, 1.0), metallic=0.0, roughness=0.05, transmission=0.80, ior=1.50, alpha=0.32)
    hl_mat = make_material("Mat_Headlight", base_color=(1.0, 0.95, 0.82, 1.0), roughness=0.10, emission_color=(1.0, 0.90, 0.68, 1.0), emission_strength=2.5)
    tl_mat = make_material("Mat_Taillight", base_color=(0.72, 0.04, 0.03, 1.0), roughness=0.18, emission_color=(1.0, 0.12, 0.08, 1.0), emission_strength=1.5)
    turn_mat = make_material("Mat_TurnSignal", base_color=(0.92, 0.42, 0.05, 1.0), roughness=0.22)
    plate_mat = make_material("Mat_Plate", base_color=(0.90, 0.88, 0.80, 1.0), roughness=0.48)

    body_obj = build_body_shell(export_col, paint_mat)
    build_wheel_arches(export_col, dark_mat, paint_mat)
    build_greenhouse(export_col, paint_mat, alu_mat, chrome_mat, glass_mat)
    build_lights_and_bumpers(export_col, paint_mat, chrome_mat, dark_mat, hl_mat, tl_mat, turn_mat, lens_mat, plate_mat)
    build_snapped_details(export_col, body_obj, chrome_mat, dark_mat)
    build_interior(export_col, interior_mat, wood_mat, chrome_mat)

    build_single_wheel("Wheel_FL", -TRACK_FRONT * 0.5, HALF_WB, False, export_col, rubber_mat, rim_mat, chrome_mat, dark_mat, caliper_mat)
    build_single_wheel("Wheel_FR", TRACK_FRONT * 0.5, HALF_WB, True, export_col, rubber_mat, rim_mat, chrome_mat, dark_mat, caliper_mat)
    build_single_wheel("Wheel_RL", -TRACK_REAR * 0.5, -HALF_WB, False, export_col, rubber_mat, rim_mat, chrome_mat, dark_mat, caliper_mat)
    build_single_wheel("Wheel_RR", TRACK_REAR * 0.5, -HALF_WB, True, export_col, rubber_mat, rim_mat, chrome_mat, dark_mat, caliper_mat)

    build_preview_studio(preview_col)

    if SAVE_BLEND_PREVIEW:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.expanduser("~"), "sports800_up15.blend"))

    export_car_glb(export_col)
    print("[UP15] Generation complete.")


if __name__ == "__main__":
    main()
