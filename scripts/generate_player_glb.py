#!/usr/bin/env python3
"""
Blender 5.3 headless script:
Generates a sleek 5.4-head athletic soccer player GLB with:
  - Smooth unified multi-material low-poly skinned body (~2,600 tris)
  - Separate skinned GK gloves mesh (toggled in Three.js for GK)
  - Cylindrical jersey UVs matching stadium-3d.js createKitPatternTexture3d()
  - 19-bone humanoid Armature (Hips, Spine, Chest, Neck, Head, L/R Arms, L/R Legs)
  - Clean analytical smooth skinning weights (zero leg/torso bleed)
  - 22 full-body soccer animation clips exported as glTF Actions:
      idle, walk, jog, run, sprint, dribble, jockey,
      kick_r, kick_l, pass_r, pass_l, double_touch, scissors,
      trap, header, volley, slide_tackle,
      gk_ready, gk_dive_l, gk_dive_r,
      throw_hold, throw, celebrate, defeat

Usage:
  blender --background --python scripts/generate_player_glb.py
"""

import json
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import mocap_retarget

ROOT_DIR = os.path.dirname(SCRIPT_DIR)
MOCAP_DIR = os.path.join(ROOT_DIR, "assets", "mocap")
OUT_DIR = os.path.join(ROOT_DIR, "assets", "models", "player")
OUT_GLB = os.path.join(OUT_DIR, "soccer_player.glb")
OUT_META = os.path.join(OUT_DIR, "mocap_meta.json")
PREVIEW_PNG = os.path.join(ROOT_DIR, "_tmp_player_preview.png")

# ==============================================================================
# 1. PROPORTIONS (Blender Z-up, Front = -Y, Left = +X, Right = -X)
#    Matches Three.js Y-up (Front = +Z, Left = +X, Right = -X) after glTF export
#    ~4.1-head stylized athletic chibi proportion (total height ~ 0.484)
#    Head matches stadium-3d.js shapeHeadGeo() at scale 0.89 for zero-gap hair/face fit
# ==============================================================================
HIP_X = 0.040
SHOULDER_X = 0.070
SHOULDER_Z = 0.330
ARM_DROP_DEG = 48.0  # Relaxed athletic A-pose (minimizes shoulder fold & armpit pinch in idle/run)
ARM_DROP_RAD = math.radians(ARM_DROP_DEG)
UPPER_ARM_LEN = 0.066
FORE_ARM_LEN = 0.060
HAND_LEN = 0.032

Z_SOLE = 0.000
Z_ANKLE = 0.036
Z_KNEE = 0.128
Z_HIP = 0.214
Z_HIPS_ROOT = 0.224
Z_SPINE = 0.264
Z_CHEST = 0.310
Z_NECK_BASE = 0.348
Z_HEAD_BASE = 0.356
Z_HEAD_CENTER = 0.442
Z_HEAD_TOP = 0.528
HEAD_DECOR_SCALE = 1.32  # ~2.9-head stylized chibi proportion (shared 1:1 with stadium-3d.js headDecorGroup)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_materials():
    specs = [
        ("Mat_Jersey",         (0.18, 0.72, 0.42, 1.0), 0.78, 0.00),
        ("Mat_Collar",         (0.95, 0.96, 0.98, 1.0), 0.78, 0.00),
        ("Mat_Sleeve",         (0.18, 0.72, 0.42, 1.0), 0.78, 0.00),
        ("Mat_SleeveCuff",     (0.95, 0.96, 0.98, 1.0), 0.78, 0.00),
        ("Mat_Shorts",         (0.94, 0.95, 0.97, 1.0), 0.80, 0.00),
        ("Mat_Skin",           (0.84, 0.60, 0.42, 1.0), 0.64, 0.02),
        ("Mat_ForeArm",        (0.84, 0.60, 0.42, 1.0), 0.64, 0.02),
        ("Mat_InnerShorts",    (0.84, 0.60, 0.42, 1.0), 0.64, 0.02),
        ("Mat_Socks",          (0.18, 0.72, 0.42, 1.0), 0.84, 0.00),
        ("Mat_SockTrim",       (0.94, 0.95, 0.97, 1.0), 0.82, 0.00),
        ("Mat_Boot",           (0.10, 0.11, 0.14, 1.0), 0.30, 0.16),
        ("Mat_BootSole",       (0.20, 0.24, 0.30, 1.0), 0.44, 0.14),
        ("Mat_LongSleeve",     (0.18, 0.72, 0.42, 1.0), 0.78, 0.00),
        ("Mat_LongSleeveCuff", (0.95, 0.96, 0.98, 1.0), 0.78, 0.00),
        ("Mat_Glove",          (0.96, 0.97, 0.99, 1.0), 0.60, 0.02),
    ]
    mats = {}
    for name, rgba, rough, metal in specs:
        m = bpy.data.materials.new(name=name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = rgba
            bsdf.inputs["Roughness"].default_value = rough
            bsdf.inputs["Metallic"].default_value = metal
        mats[name] = m
    return mats


# ==============================================================================
# 2. GEOMETRY HELPERS (Seamless Quad Cages + Catmull-Clark Subsurf + Smooth Normals)
# ==============================================================================
def smoothstep(edge0, edge1, x):
    if edge1 == edge0:
        return 1.0 if x >= edge1 else 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def add_lofted_tube(bm, rings, mat_idx_fn, uv_fn=None, cap_bottom=False, cap_top=False, mat_cap_bot=0, mat_cap_top=0):
    """
    rings: list of list of Vector (all rings must have same length N)
    mat_idx_fn(ring_i): material index for quad strip between ring_i and ring_i+1
    uv_fn(ring_i, seg_j, N, pt): returns (u, v)
    """
    uv_layer = bm.loops.layers.uv.verify()
    vert_rings = []
    for pts in rings:
        vring = [bm.verts.new(p) for p in pts]
        vert_rings.append(vring)
    n_seg = len(rings[0])
    n_rings = len(rings)

    for ri in range(n_rings - 1):
        r0 = vert_rings[ri]
        r1 = vert_rings[ri + 1]
        m_idx = mat_idx_fn(ri)
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            v00, v01 = r0[j], r0[jn]
            v11, v10 = r1[jn], r1[j]
            try:
                f = bm.faces.new((v00, v01, v11, v10))
                f.material_index = m_idx
                f.smooth = True
                if uv_fn:
                    p00, p01 = rings[ri][j], rings[ri][jn]
                    p11, p10 = rings[ri + 1][jn], rings[ri + 1][j]
                    uvs = [
                        uv_fn(ri, j, n_seg, p00),
                        uv_fn(ri, j + 1, n_seg, p01),
                        uv_fn(ri + 1, j + 1, n_seg, p11),
                        uv_fn(ri + 1, j, n_seg, p10),
                    ]
                    for loop, uv in zip(f.loops, uvs):
                        loop[uv_layer].uv = uv
            except ValueError:
                pass

    if cap_bottom:
        c_pt = sum(rings[0], Vector((0, 0, 0))) / n_seg
        vc = bm.verts.new(c_pt)
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                f = bm.faces.new((vert_rings[0][jn], vert_rings[0][j], vc))
                f.material_index = mat_cap_bot
                f.smooth = True
            except ValueError:
                pass

    if cap_top:
        c_pt = sum(rings[-1], Vector((0, 0, 0))) / n_seg
        vc = bm.verts.new(c_pt)
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                f = bm.faces.new((vert_rings[-1][j], vert_rings[-1][jn], vc))
                f.material_index = mat_cap_top
                f.smooth = True
            except ValueError:
                pass


def make_ellipse_ring(
    cx, cy, cz, rx, ry, n=16,
    front_bulge=0.0, back_bulge=0.0, flat_chest=0.0, v_dip=0.0,
):
    """
    Creates ring in XY plane at height cz.
    Angle theta=0 at -Y (front), +pi/2 at +X (left), pi at +Y (back), -pi/2 at -X (right).
    CCW from top (+Z) so outward normals point radially outward!
    """
    pts = []
    for j in range(n):
        th = (j / n) * math.tau
        sx = math.sin(th)
        sy = -math.cos(th)
        x = cx + sx * rx
        y = cy + sy * ry
        z = cz
        if sy < 0:
            y -= front_bulge * ((-sy) ** 1.6)
            if flat_chest > 0:
                y += flat_chest * (abs(sx) ** 2) * (-sy)
            if v_dip > 0:
                z -= v_dip * ((-sy) ** 2.4)
        else:
            y += back_bulge * (sy ** 1.6)
        pts.append(Vector((x, y, z)))
    return pts


def make_limb_ring(center, axis_u, axis_v, ru, rv, n=14, finger_ridge=0.0, palm_flat=0.0):
    """Ring around a limb axis with orthonormal basis (axis_u=fwd, axis_v=up/dorsal)."""
    pts = []
    for j in range(n):
        th = (j / n) * math.tau
        cu = math.cos(th)
        sv = math.sin(th)
        r_v = rv
        if finger_ridge > 0.0:
            r_v *= 1.0 + finger_ridge * math.cos(4.0 * th)
        if palm_flat > 0.0 and sv < 0.0:
            r_v *= 1.0 - palm_flat * (-sv)
        p = center + axis_u * (cu * ru) + axis_v * (sv * r_v)
        pts.append(p)
    return pts


def add_boot_stud(bm, cx, cy, z_bot, z_top, r_bot, r_top, mat_index, n_seg=6):
    """Adds a low-poly tapered football boot stud with flat ground contact at z_bot."""
    rings = [
        make_ellipse_ring(cx, cy, z_bot, r_bot, r_bot, n=n_seg),
        make_ellipse_ring(cx, cy, z_top, r_top, r_top, n=n_seg),
    ]
    add_lofted_tube(
        bm,
        rings,
        mat_idx_fn=lambda ri: mat_index,
        uv_fn=lambda ri, j, n, pt: (j / n, ri * 0.2),
        cap_bottom=True,
        cap_top=True,
        mat_cap_bot=mat_index,
        mat_cap_top=mat_index,
    )


def _subdivide_bmesh_object(bm, name, mat_list, levels=1):
    """
    Converts a clean all-quad bmesh cage into a temporary Mesh object, applies
    Catmull-Clark Subdivision Surface modifier cleanly, and returns a new bmesh
    with smooth interpolated topology & preserved material indices.
    """
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    tmp_mesh = bpy.data.meshes.new(name + "_tmp")
    bm.to_mesh(tmp_mesh)
    bm.free()
    for m in mat_list:
        tmp_mesh.materials.append(m)
    tmp_obj = bpy.data.objects.new(name + "_tmp_obj", tmp_mesh)
    bpy.context.collection.objects.link(tmp_obj)
    if levels > 0:
        mod = tmp_obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod.subdivision_type = "CATMULL_CLARK"
        mod.levels = levels
        mod.render_levels = levels
        mod.uv_smooth = "PRESERVE_BOUNDARIES"
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = tmp_obj.evaluated_get(deps)
    eval_mesh = bpy.data.meshes.new_from_object(eval_obj)
    out_bm = bmesh.new()
    out_bm.from_mesh(eval_mesh)
    for f in out_bm.faces:
        f.smooth = True
    bmesh.ops.recalc_face_normals(out_bm, faces=out_bm.faces)
    bpy.data.objects.remove(tmp_obj, do_unlink=True)
    bpy.data.meshes.remove(tmp_mesh, do_unlink=True)
    bpy.data.meshes.remove(eval_mesh, do_unlink=True)
    return out_bm


def _build_seamless_jersey_bm(mat_idx, mat_list, arm_hand_tips, long_sleeve=False):
    """
    Builds a single continuous all-quad soccer jersey shell with Catmull-Clark Subsurf(level=1):
      - When long_sleeve=False: returns full jersey (Mat_Jersey, Mat_Collar, Mat_Sleeve, Mat_SleeveCuff).
      - When long_sleeve=True : builds the EXACT SAME torso cage + ONE continuous seamless long sleeve
        (Mat_LongSleeve -> Mat_LongSleeveCuff) from shoulder armhole to wrist, subdivides together so
        the shoulder boundary matches Mat_Jersey vertex-for-vertex, then returns ONLY the long-sleeve faces!
    """
    bm = bmesh.new()
    n_t = 12

    # Clean outward drape at untucked hem (Z=0.224..0.252) so shorts waistband never clips through back hem!
    torso_rings_spec = [
        (0.236, 0.057, 0.043,  0.000, 0.000, 0.002, 0.0000, "Mat_Jersey"),  # 0: Inner hem fold lining
        (0.224, 0.063, 0.047,  0.000, 0.002, 0.004, 0.0000, "Mat_Jersey"),  # 1: Untucked jersey hem bottom edge
        (0.229, 0.065, 0.048,  0.000, 0.002, 0.004, 0.0000, "Mat_Jersey"),  # 2: Hem drape lip
        (0.252, 0.061, 0.045, -0.001, 0.002, 0.003, 0.0000, "Mat_Jersey"),  # 3: Lower torso / hip cover
        (0.276, 0.058, 0.043, -0.001, 0.003, 0.003, 0.0000, "Mat_Jersey"),  # 4: Athletic waist
        (0.295, 0.062, 0.045, -0.002, 0.005, 0.003, 0.0000, "Mat_Jersey"),  # 5: Lower ribs
        (0.307, 0.065, 0.045, -0.002, 0.006, 0.003, 0.0000, "Mat_Jersey"),  # 6: Armhole bottom (armpit line)
        (0.324, 0.066, 0.044, -0.002, 0.005, 0.003, 0.0000, "Mat_Jersey"),  # 7: Armhole center (chest/shoulder)
        (0.341, 0.047, 0.036,  0.000, 0.002, 0.002, 0.0000, "Mat_Jersey"),  # 8: Armhole top (sloped trapezius line)
        (0.353, 0.036, 0.033, -0.001, 0.000, 0.000, 0.0055, "Mat_Collar"),  # 9: Slim collar base seam
        (0.360, 0.033, 0.030, -0.001, 0.000, 0.000, 0.0065, "Mat_Collar"),  # 10: Slim ribbed collar outer crest
        (0.360, 0.029, 0.026, -0.001, 0.000, 0.000, 0.0065, "Mat_Collar"),  # 11: Collar inner top rim
        (0.349, 0.026, 0.024, -0.001, 0.000, 0.000, 0.0030, "Mat_Collar"),  # 12: Collar inner recess down to neck
    ]

    v_rings = []
    for (z, rx, ry, cy, fb, bb, vd, _) in torso_rings_spec:
        pts = make_ellipse_ring(0.0, cy, z, rx, ry, n=n_t, front_bulge=fb, back_bulge=bb, v_dip=vd)
        v_rings.append([bm.verts.new(p) for p in pts])

    # Smooth natural downward trapezius-to-deltoid slope (eliminates coat-hanger shoulder shelf!)
    for j_sh, dz in ((3, 0.008), (9, 0.008), (2, 0.004), (4, 0.004), (8, 0.004), (10, 0.004)):
        p = getattr(v_rings[8][j_sh], "co")
        p.z -= dz

    skip_quads = {
        (6, 2), (6, 3), (7, 2), (7, 3),
        (6, 8), (6, 9), (7, 8), (7, 9),
    }

    for ri in range(len(v_rings) - 1):
        r0 = v_rings[ri]
        r1 = v_rings[ri + 1]
        m_i = mat_idx[torso_rings_spec[ri][7]]
        for j in range(n_t):
            if (ri, j) in skip_quads:
                continue
            jn = (j + 1) % n_t
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = m_i
            f.smooth = True

    sq2 = math.sqrt(0.5)
    oct_dirs = [
        ( sq2, -sq2),  # 0: front-bottom
        ( 0.0, -1.0),  # 1: bottom (armpit)
        (-sq2, -sq2),  # 2: back-bottom
        (-1.0,  0.0),  # 3: back
        (-sq2,  sq2),  # 4: back-top
        ( 0.0,  1.0),  # 5: top (shoulder crest)
        ( sq2,  sq2),  # 6: front-top
        ( 1.0,  0.0),  # 7: front
    ]

    if long_sleeve:
        sleeve_specs = [
            (0.006, 0.0242, 0.0210, -0.0022, "Mat_LongSleeve"),      # Smooth rounded deltoid cap
            (0.019, 0.0244, 0.0222, -0.0012, "Mat_LongSleeve"),      # Upper deltoid curve
            (0.035, 0.0240, 0.0226, -0.0005, "Mat_LongSleeve"),      # Mid bicep
            (0.051, 0.0236, 0.0224,  0.0000, "Mat_LongSleeve"),      # Lower bicep
            (0.061, 0.0228, 0.0218,  0.0000, "Mat_LongSleeve"),      # Above elbow (bend ring 1)
            (0.069, 0.0222, 0.0212,  0.0000, "Mat_LongSleeve"),      # Elbow center (bend ring 2)
            (0.079, 0.0216, 0.0206,  0.0000, "Mat_LongSleeve"),      # Below elbow (bend ring 3)
            (0.094, 0.0202, 0.0190,  0.0000, "Mat_LongSleeve"),      # Mid forearm taper
            (0.110, 0.0178, 0.0164,  0.0000, "Mat_LongSleeve"),      # Lower forearm
            (0.116, 0.0162, 0.0148,  0.0000, "Mat_LongSleeveCuff"),  # Ribbed wrist cuff seam
            (0.122, 0.0160, 0.0146,  0.0000, "Mat_LongSleeveCuff"),  # Wrist cuff outer rim
            (0.122, 0.0138, 0.0122,  0.0000, "Mat_LongSleeveCuff"),  # Wrist cuff thickness edge
            (0.112, 0.0132, 0.0116,  0.0000, "Mat_LongSleeve"),      # Inner wrist cuff return
        ]
    else:
        sleeve_specs = [
            (0.006, 0.0242, 0.0210, -0.0022, "Mat_Sleeve"),          # Smooth rounded deltoid cap
            (0.019, 0.0244, 0.0222, -0.0012, "Mat_Sleeve"),          # Upper deltoid curve
            (0.034, 0.0244, 0.0230, -0.0005, "Mat_Sleeve"),          # Mid sleeve
            (0.047, 0.0246, 0.0234,  0.0000, "Mat_Sleeve"),          # Lower sleeve
            (0.053, 0.0248, 0.0236,  0.0000, "Mat_Sleeve"),          # Cuff seam
            (0.058, 0.0252, 0.0240,  0.0000, "Mat_SleeveCuff"),      # Slim sleeve cuff trim
            (0.058, 0.0224, 0.0214,  0.0000, "Mat_SleeveCuff"),      # Cuff thickness edge
            (0.045, 0.0206, 0.0198,  0.0000, "Mat_Sleeve"),          # Hollow inner sleeve return
        ]

    for side in (1, -1):
        sh_pos, arm_dir, fwd_v, up_v = arm_hand_tips[side]
        if side > 0:
            hole_loop = [
                v_rings[6][2], v_rings[6][3], v_rings[6][4], v_rings[7][4],
                v_rings[8][4], v_rings[8][3], v_rings[8][2], v_rings[7][2],
            ]
        else:
            hole_loop = [
                v_rings[6][10], v_rings[6][9], v_rings[6][8], v_rings[7][8],
                v_rings[8][8], v_rings[8][9], v_rings[8][10], v_rings[7][10],
            ]

        prev_loop = hole_loop
        for (d, rf, ru, u_off, mat_name) in sleeve_specs:
            c = sh_pos + arm_dir * d + up_v * u_off
            cur_loop = [
                bm.verts.new(c + fwd_v * (cf * rf) + up_v * (cu * ru))
                for (cf, cu) in oct_dirs
            ]
            m_i = mat_idx[mat_name]
            for k in range(8):
                kn = (k + 1) % 8
                if side > 0:
                    verts = (prev_loop[k], prev_loop[kn], cur_loop[kn], cur_loop[k])
                else:
                    verts = (prev_loop[kn], prev_loop[k], cur_loop[k], cur_loop[kn])
                f = bm.faces.new(verts)
                f.material_index = m_i
                f.smooth = True
            prev_loop = cur_loop

    sub_bm = _subdivide_bmesh_object(bm, "Seamless_LongJersey" if long_sleeve else "Seamless_Jersey", mat_list, levels=1)

    if long_sleeve:
        m_ls = mat_idx["Mat_LongSleeve"]
        m_lsc = mat_idx["Mat_LongSleeveCuff"]
        del_faces = [f for f in sub_bm.faces if f.material_index not in (m_ls, m_lsc)]
        bmesh.ops.delete(sub_bm, geom=del_faces, context="FACES")
        loose_verts = [v for v in sub_bm.verts if not v.link_faces]
        if loose_verts:
            bmesh.ops.delete(sub_bm, geom=loose_verts, context="VERTS")
        uv_layer = sub_bm.loops.layers.uv.verify()
        for f in sub_bm.faces:
            f.material_index = 0 if f.material_index == m_ls else 1
            side_s = 1 if f.calc_center_median().x >= 0 else -1
            sh_pos, arm_dir, fwd_v, up_v = arm_hand_tips[side_s]
            us, vs = [], []
            for lp in f.loops:
                pos = getattr(lp.vert, "co")
                rel = pos - sh_pos
                along = rel.dot(arm_dir)
                perp = rel - arm_dir * along
                ang = math.atan2(perp.dot(up_v), perp.dot(fwd_v))
                us.append((ang / math.tau) % 1.0)
                vs.append(max(0.0, min(1.0, along / 0.128)))
            if max(us) - min(us) > 0.5:
                us = [u + 1.0 if u < 0.5 else u for u in us]
            for lp, u, v in zip(f.loops, us, vs):
                lp[uv_layer].uv = (u, v)
        return sub_bm

    uv_layer = sub_bm.loops.layers.uv.verify()
    z_uv_min, z_uv_max = 0.224, 0.357
    m_sleeve_set = {mat_idx["Mat_Sleeve"], mat_idx["Mat_SleeveCuff"]}
    for f in sub_bm.faces:
        if f.material_index in m_sleeve_set:
            side_s = 1 if f.calc_center_median().x >= 0 else -1
            sh_pos, arm_dir, fwd_v, up_v = arm_hand_tips[side_s]
            us, vs = [], []
            for lp in f.loops:
                pos = getattr(lp.vert, "co")
                rel = pos - sh_pos
                along = rel.dot(arm_dir)
                perp = rel - arm_dir * along
                ang = math.atan2(perp.dot(up_v), perp.dot(fwd_v))
                us.append((ang / math.tau) % 1.0)
                vs.append(max(0.0, min(1.0, along / 0.062)))
            if max(us) - min(us) > 0.5:
                us = [u + 1.0 if u < 0.5 else u for u in us]
            for lp, u, v in zip(f.loops, us, vs):
                lp[uv_layer].uv = (u, v)
        else:
            us, vs = [], []
            for lp in f.loops:
                pos = getattr(lp.vert, "co")
                th = math.atan2(pos.x, -pos.y)
                u = (th / math.tau) % 1.0
                v = max(0.0, min(1.0, (pos.z - z_uv_min) / (z_uv_max - z_uv_min)))
                us.append(u)
                vs.append(v)
            if max(us) - min(us) > 0.5:
                us = [u + 1.0 if u < 0.5 else u for u in us]
            for lp, u, v in zip(f.loops, us, vs):
                lp[uv_layer].uv = (u, v)

    return sub_bm


def _build_seamless_shorts_bm(mat_idx, mat_list):
    """
    Builds a single continuous 100%-manifold Y-split all-quad soccer shorts shell:
      - 16-vert pelvis rings splitting cleanly via a 3-vert front-to-back crotch bridge
        into TWO full 12-vert circular leg tubes (360-degree uniform wrap around both thighs!)
      - Longer relaxed athletic legs reaching just above the knee (Z=0.142) + hem thickness return
      - Zero thigh poke-through in any pose & clean tailored outer drape
    Applied with Catmull-Clark Subsurf (level=1).
    """
    bm = bmesh.new()
    n_s = 16
    m_shorts = mat_idx["Mat_Shorts"]

    # Upper pelvis rings (16 verts: j=0 front center, j=4 left, j=8 back center, j=12 right)
    pelvis_specs = [
        (0.250, 0.050, 0.036, 0.000, 0.000, 0.001),  # 0: Waistband tucked deeply inside slim jersey
        (0.232, 0.056, 0.040, 0.000, 0.001, 0.002),  # 1: Upper hip tucked cleanly inside jersey hem
        (0.214, 0.067, 0.046, 0.001, 0.002, 0.005),  # 2: Full hips / glutes below jersey hem
        (0.197, 0.073, 0.048, 0.001, 0.001, 0.005),  # 3: Crotch fork perimeter
    ]
    p_rings = []
    for (z, rx, ry, cy, fb, bb) in pelvis_specs:
        pts = make_ellipse_ring(0.0, cy, z, rx, ry, n=n_s, front_bulge=fb, back_bulge=bb)
        p_rings.append([bm.verts.new(p) for p in pts])

    for ri in range(len(p_rings) - 1):
        r0 = p_rings[ri]
        r1 = p_rings[ri + 1]
        for j in range(n_s):
            jn = (j + 1) % n_s
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = m_shorts
            f.smooth = True

    # 3-vertex front-to-back crotch bridge at x=0:
    # Splits 16-vert pelvis ring into Left 12-gon & Right 12-gon with full front-inner & back-inner vertices!
    v_cf = bm.verts.new(Vector((0.0, -0.025, 0.188)))  # Front crotch
    v_cm = bm.verts.new(Vector((0.0,  0.000, 0.184)))  # Center crotch saddle
    v_cb = bm.verts.new(Vector((0.0,  0.026, 0.188)))  # Back crotch

    # 12 evenly spaced angles (every 30 deg) matching loop order:
    # k=0: front-inner (-30 deg), k=1: front (0 deg), k=2..6: front-out -> out -> back-out,
    # k=7: back (180 deg), k=8: back-inner (210 deg), k=9: inner-back (240 deg),
    # k=10: inner (270 deg), k=11: inner-front (300 deg)
    leg_angles_deg = [-30.0, 0.0, 30.0, 60.0, 90.0, 120.0, 150.0, 180.0, 210.0, 240.0, 270.0, 300.0]
    leg_unit_pts = [
        (math.sin(math.radians(a)), -math.cos(math.radians(a)))
        for a in leg_angles_deg
    ]

    # Full circular shorts legs around each thigh (thigh at Z=0.144..0.180 has rx=0.0285..0.032, ry=0.0305..0.034)
    # Using rx=0.0395, ry=0.0425 gives ~8-11mm uniform 360-deg clearance all around the thigh!
    # (z, cx_val, cy, rx, ry)
    leg_tube_specs = [
        (0.180, HIP_X * 1.00,  0.000, 0.0395, 0.0430),  # Upper leg directly under crotch
        (0.161, HIP_X * 1.00, -0.001, 0.0395, 0.0425),  # Mid shorts leg
        (0.142, HIP_X * 1.01, -0.001, 0.0402, 0.0428),  # Longer shorts hem bottom edge (just above knee)
        (0.142, HIP_X * 1.01, -0.001, 0.0365, 0.0390),  # Hem thickness lip
        (0.158, HIP_X * 1.00, -0.001, 0.0342, 0.0368),  # Hollow inner hem lining
    ]

    for side in (1, -1):
        p3 = p_rings[-1]
        if side > 0:
            # p3[0] front-center -> p3[1..7] around Left outer -> p3[8] back-center -> crotch bridge back-to-front
            prev_loop = [p3[0], p3[1], p3[2], p3[3], p3[4], p3[5], p3[6], p3[7], p3[8], v_cb, v_cm, v_cf]
        else:
            prev_loop = [p3[0], p3[15], p3[14], p3[13], p3[12], p3[11], p3[10], p3[9], p3[8], v_cb, v_cm, v_cf]

        for (z, cx_abs, cy, rx, ry) in leg_tube_specs:
            cx = side * cx_abs
            cur_loop = []
            for (sx_u, sy_u) in leg_unit_pts:
                x = cx + side * sx_u * rx
                # Keep tiny centerline gap so L and R inner walls never self-intersect
                if side > 0:
                    x = max(0.0020, x)
                else:
                    x = min(-0.0020, x)
                y = cy + sy_u * ry
                cur_loop.append(bm.verts.new(Vector((x, y, z))))
            for k in range(12):
                kn = (k + 1) % 12
                if side > 0:
                    verts = (prev_loop[k], prev_loop[kn], cur_loop[kn], cur_loop[k])
                else:
                    verts = (prev_loop[kn], prev_loop[k], cur_loop[k], cur_loop[kn])
                f = bm.faces.new(verts)
                f.material_index = m_shorts
                f.smooth = True
            prev_loop = cur_loop

    sub_bm = _subdivide_bmesh_object(bm, "Seamless_Shorts", mat_list, levels=1)

    uv_layer = sub_bm.loops.layers.uv.verify()
    for f in sub_bm.faces:
        cx_f = f.calc_center_median().x
        ref_x = HIP_X if cx_f >= 0 else -HIP_X
        use_leg = f.calc_center_median().z < 0.194
        us, vs = [], []
        for lp in f.loops:
            pos = getattr(lp.vert, "co")
            dx = (pos.x - ref_x) if use_leg else pos.x
            u = (math.atan2(dx, -pos.y) / math.tau) % 1.0
            v = max(0.0, min(1.0, (pos.z - 0.142) / (0.250 - 0.142)))
            us.append(u)
            vs.append(v)
        if max(us) - min(us) > 0.5:
            us = [u + 1.0 if u < 0.5 else u for u in us]
        for lp, u, v in zip(f.loops, us, vs):
            lp[uv_layer].uv = (u, v)

    return sub_bm


def _merge_bmesh_tagged(dst_bm, src_bm, tag_id, tag_layer):
    """Copies geometry, smooth flags, material indices & UVs from src_bm into dst_bm, tagging every vertex."""
    dst_uv = dst_bm.loops.layers.uv.verify()
    src_uv = src_bm.loops.layers.uv.active
    vmap = {}
    for sv in src_bm.verts:
        nv = dst_bm.verts.new(getattr(sv, "co"))
        nv[tag_layer] = tag_id
        vmap[sv.index] = nv
    src_bm.verts.ensure_lookup_table()
    for sf in src_bm.faces:
        try:
            nf = dst_bm.faces.new([vmap[v.index] for v in sf.verts])
            nf.material_index = sf.material_index
            nf.smooth = sf.smooth
            if src_uv is not None:
                for dl, sl in zip(nf.loops, sf.loops):
                    dl[dst_uv].uv = sl[src_uv].uv
        except ValueError:
            pass


# Part tags for 100% leak-free analytical skinning & AO
PART_JERSEY = 1
PART_SHORTS = 2
PART_HEAD_NECK = 3
PART_ARM_L = 4
PART_ARM_R = 5
PART_LEG_L = 6
PART_LEG_R = 7
PART_BOOT_L = 8
PART_BOOT_R = 9
PART_SLEEVE_L = 10
PART_SLEEVE_R = 11


def build_player_meshes(mats):
    separate_mat_names = {"Mat_Glove", "Mat_LongSleeve", "Mat_LongSleeveCuff"}
    body_mats = [m for m in mats.values() if m.name not in separate_mat_names]
    mat_idx = {m.name: i for i, m in enumerate(body_mats)}

    arm_hand_tips = {}
    for side in (1, -1):
        sh_pos = Vector((side * SHOULDER_X, 0.001, SHOULDER_Z))
        arm_dir = Vector((side * math.cos(ARM_DROP_RAD), -0.04, -math.sin(ARM_DROP_RAD))).normalized()
        fwd_raw = Vector((0.0, -1.0, 0.0))
        fwd_v = (fwd_raw - arm_dir * fwd_raw.dot(arm_dir)).normalized()
        up_raw = fwd_v.cross(arm_dir) if side > 0 else arm_dir.cross(fwd_v)
        up_v = up_raw.normalized()
        if up_v.z < 0:
            up_v = -up_v
        arm_hand_tips[side] = (sh_pos, arm_dir, fwd_v, up_v)

    bm = bmesh.new()
    tag_layer = bm.verts.layers.int.new("part_tag")

    # 1. SEAMLESS SUBDIVIDED JERSEY (Torso + Shoulders + Longer Sleeves + Slim Collar + Longer Hem)
    bm_jersey = _build_seamless_jersey_bm(mat_idx, body_mats, arm_hand_tips, long_sleeve=False)
    sleeve_mat_ids = {mat_idx["Mat_Sleeve"], mat_idx["Mat_SleeveCuff"]}
    dst_uv_j = bm.loops.layers.uv.verify()
    src_uv_j = bm_jersey.loops.layers.uv.active
    vmap_j = {}
    bm_jersey.verts.ensure_lookup_table()
    for sv in bm_jersey.verts:
        pos = getattr(sv, "co")
        nv = bm.verts.new(pos)
        has_sl = any(f.material_index in sleeve_mat_ids for f in sv.link_faces)
        has_tr = any(f.material_index not in sleeve_mat_ids for f in sv.link_faces)
        if has_sl and not has_tr:
            nv[tag_layer] = PART_SLEEVE_L if pos.x >= 0 else PART_SLEEVE_R
        else:
            nv[tag_layer] = PART_JERSEY
        vmap_j[sv.index] = nv
    for sf in bm_jersey.faces:
        try:
            nf = bm.faces.new([vmap_j[v.index] for v in sf.verts])
            nf.material_index = sf.material_index
            nf.smooth = sf.smooth
            if src_uv_j is not None:
                for dl, sl in zip(nf.loops, sf.loops):
                    dl[dst_uv_j].uv = sl[src_uv_j].uv
        except ValueError:
            pass
    bm_jersey.free()

    # 2. SEAMLESS Y-SPLIT SUBDIVIDED SHORTS (Pelvis + Crotch + Longer Legs)
    bm_shorts = _build_seamless_shorts_bm(mat_idx, body_mats)
    _merge_bmesh_tagged(bm, bm_shorts, PART_SHORTS, tag_layer)
    bm_shorts.free()

    # 3. NECK + SCULPTED HEAD (Cheeks, Jawline, Small 3D Nose, Ears + Low-Distortion Front Face UV)
    bm_hn = bmesh.new()
    neck_profile = [
        (0.332, 0.028, 0.026,  0.000),  # Embedded cleanly inside collar
        (0.347, 0.024, 0.023, -0.001),  # Collar base
        (0.358, 0.023, 0.023, -0.001),  # Short chibi neck
        (0.382, 0.026, 0.025, -0.001),  # Embedded smoothly into ~2.9-head jaw
    ]
    neck_rings = [make_ellipse_ring(0.0, cy, z, rx, ry, n=16) for (z, rx, ry, cy) in neck_profile]
    add_lofted_tube(
        bm_hn,
        neck_rings,
        mat_idx_fn=lambda ri: mat_idx["Mat_Skin"],
        uv_fn=lambda ri, j, n, pt: (j / n, ri / 3.0),
        cap_bottom=True,
        cap_top=True,
        mat_cap_bot=mat_idx["Mat_Skin"],
        mat_cap_top=mat_idx["Mat_Skin"],
    )

    res_head = bmesh.ops.create_uvsphere(bm_hn, u_segments=24, v_segments=16, radius=0.062)
    head_vert_set = set(res_head["verts"])
    head_orig_dir = {}
    for v in res_head["verts"]:
        p = getattr(v, "co")
        vx = p.x
        vy = p.z
        vz = -p.y  # Three.js forward (+Z)
        r0 = max(1e-4, math.sqrt(vx * vx + vy * vy + vz * vz))
        nx, ny, nz = vx / r0, vy / r0, vz / r0
        head_orig_dir[v] = (nx, ny, nz)

        # Natural chibi head sculpt (shared 1:1 with stadium-3d.js shapeHeadGeo):
        # Soft cheeks, tapered chin/jawline, gentle eye-plane flattening, subtle 3D nose
        chin_taper = (1.0 - 0.19 * (-ny) * (-ny)) if ny < 0 else (1.0 - 0.025 * ny)
        side_taper = 0.955 * chin_taper
        depth_taper = (1.03 if nz < 0 else 0.985) * chin_taper

        front_mask = max(0.0, nz)
        cheek_y = math.exp(-(((ny + 0.24) / 0.34) ** 2))
        cheek_x = math.exp(-(((abs(nx) - 0.56) / 0.32) ** 2))
        cheek_bulge = 0.0030 * front_mask * cheek_y * cheek_x

        chin_tip = (
            0.0022
            * (front_mask ** 1.5)
            * math.exp(-(((ny + 0.78) / 0.22) ** 2))
            * math.exp(-((nx / 0.36) ** 2))
        )
        eye_flat = (
            0.0014
            * (front_mask ** 2.0)
            * math.exp(-(((ny - 0.08) / 0.22) ** 2))
            * math.exp(-((nx / 0.55) ** 2))
        )
        nose_prot = (
            0.0046
            * (front_mask ** 3.0)
            * math.exp(-(((ny + 0.14) / 0.13) ** 2))
            * math.exp(-((nx / 0.125) ** 2))
        )

        sx_sign = 1.0 if nx >= 0 else -1.0
        vx_s = (vx * side_taper + sx_sign * cheek_bulge * 0.65) * HEAD_DECOR_SCALE
        vy_s = (vy * (1.06 if ny < 0 else 1.04) - chin_tip * 0.35) * HEAD_DECOR_SCALE
        vz_s = (vz * depth_taper + cheek_bulge * 0.55 + chin_tip * 0.85 - eye_flat + nose_prot) * HEAD_DECOR_SCALE

        p.x = vx_s
        p.y = -vz_s
        p.z = Z_HEAD_CENTER + vy_s

    # Assign dedicated low-distortion planar-style front UV region for head faces
    uv_hn = bm_hn.loops.layers.uv.verify()
    for f in bm_hn.faces:
        if all(v in head_vert_set for v in f.verts):
            f.material_index = mat_idx["Mat_Skin"]
            f.smooth = True
            for lp in f.loops:
                nx, ny, nz = head_orig_dir.get(lp.vert, (0.0, 0.0, 1.0))
                if nz >= 0.0:
                    u = 0.5 + nx * 0.36
                    v_uv = 0.5 + ny * 0.38
                else:
                    u = 0.08 if nx < 0 else 0.92
                    v_uv = 0.5 + ny * 0.35
                lp[uv_hn].uv = (max(0.01, min(0.99, u)), max(0.01, min(0.99, v_uv)))

    for side in (1, -1):
        res_ear = bmesh.ops.create_icosphere(bm_hn, subdivisions=1, radius=0.0112 * HEAD_DECOR_SCALE)
        ear_set = set(res_ear["verts"])
        for v in res_ear["verts"]:
            p = getattr(v, "co")
            # Slight backward flare for natural chibi ear placement
            ex = p.x * 0.52 + side * (0.0568 * HEAD_DECOR_SCALE)
            ey = p.y * 0.76 + 0.003 * HEAD_DECOR_SCALE
            ez = p.z * 1.16 + (Z_HEAD_CENTER - 0.004 * HEAD_DECOR_SCALE)
            p.x, p.y, p.z = ex, ey, ez
        for f in bm_hn.faces:
            if all(v in ear_set for v in f.verts):
                f.material_index = mat_idx["Mat_Skin"]
                f.smooth = True

    bmesh.ops.recalc_face_normals(bm_hn, faces=bm_hn.faces)
    _merge_bmesh_tagged(bm, bm_hn, PART_HEAD_NECK, tag_layer)
    bm_hn.free()

    # 4. LEGS (Thigh inside shorts -> Smooth multi-ring knee -> Socks + Shin guard -> Ankle) & SLEEK BOOTS
    for side in (1, -1):
        lx = side * HIP_X
        leg_tag = PART_LEG_L if side > 0 else PART_LEG_R
        boot_tag = PART_BOOT_L if side > 0 else PART_BOOT_R

        bm_leg = bmesh.new()
        leg_profile = [
            (0.158, 0.0260, 0.0275, lx * 1.00,  0.000, 0.0000, 0.0000, "Mat_InnerShorts"),  # 0: Tapered top inside shorts hem (zero poke-through!)
            (0.146, 0.0288, 0.0306, lx * 1.00, -0.001, 0.0012, 0.0000, "Mat_InnerShorts"),  # 1: Upper thigh at shorts hem
            (0.133, 0.0272, 0.0290, lx * 1.00, -0.002, 0.0014, 0.0000, "Mat_Skin"),         # 2: Compression spats hem / upper patella
            (0.127, 0.0258, 0.0276, lx * 1.00, -0.002, 0.0012, 0.0000, "Mat_Skin"),         # 3: Knee joint center
            (0.119, 0.0255, 0.0272, lx * 1.00, -0.001, 0.0005, 0.0000, "Mat_SockTrim"),  # 5: Below knee / sock step (ring 4)
            (0.116, 0.0274, 0.0286, lx * 1.00,  0.000, 0.0000, 0.0000, "Mat_SockTrim"),  # 6: Slim ribbed sock cuff top
            (0.107, 0.0272, 0.0284, lx * 1.00,  0.000, 0.0008, 0.0000, "Mat_Socks"),     # 7: Sock cuff bottom
            (0.092, 0.0275, 0.0302, lx * 1.00,  0.003, 0.0032, 0.0038, "Mat_Socks"),     # 8: Athletic calf + shin guard
            (0.070, 0.0232, 0.0256, lx * 1.00,  0.001, 0.0024, 0.0014, "Mat_Socks"),     # 9: Lower shin
            (0.047, 0.0196, 0.0214, lx * 1.00,  0.000, 0.0000, 0.0000, "Mat_SockTrim"),  # 10: Slim ankle tape
            (0.040, 0.0190, 0.0208, lx * 1.00,  0.000, 0.0000, 0.0000, "Mat_Boot"),      # 11: Ankle into boot collar
            (0.026, 0.0195, 0.0215, lx * 1.00,  0.000, 0.0000, 0.0000, "Mat_Boot"),      # 12: Inside boot heel
        ]
        leg_rings = [
            make_ellipse_ring(x_o, y_o, z, rx, ry, n=16, front_bulge=fb, back_bulge=bb)
            for (z, rx, ry, x_o, y_o, fb, bb, _) in leg_profile
        ]
        add_lofted_tube(
            bm_leg,
            leg_rings,
            mat_idx_fn=lambda ri, lp=leg_profile: mat_idx[lp[ri][7]],
            uv_fn=lambda ri, j, n, pt: (j / n, max(0.0, min(1.0, (pt.z - 0.026) / 0.154))),
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=mat_idx["Mat_InnerShorts"],
            mat_cap_top=mat_idx["Mat_Boot"],
        )
        bmesh.ops.recalc_face_normals(bm_leg, faces=bm_leg.faces)
        _merge_bmesh_tagged(bm, bm_leg, leg_tag, tag_layer)
        bm_leg.free()

        bm_boot = bmesh.new()
        boot_sections = [
            ( 0.026, 0.0148,  0.0000, 0.0082, 0.0325, 0.0000, 0.0000),
            ( 0.016, 0.0198,  0.0000, 0.0070, 0.0380, 0.0000, 0.0020),
            ( 0.003, 0.0210,  0.0000, 0.0070, 0.0358, 0.0010, 0.0038),
            (-0.012, 0.0216, -0.0005, 0.0070, 0.0328, 0.0024, 0.0000),
            (-0.028, 0.0222, -0.0012, 0.0070, 0.0266, 0.0020, 0.0000),
            (-0.045, 0.0224, -0.0018, 0.0074, 0.0218, 0.0008, 0.0000),
            (-0.060, 0.0176, -0.0022, 0.0082, 0.0168, 0.0000, 0.0000),
            (-0.069, 0.0092, -0.0020, 0.0096, 0.0135, 0.0000, 0.0000),
        ]
        boot_rings = []
        n_boot = 16
        for (by, hw, xb, zb, zt, ridge, cdip) in boot_sections:
            zc = (zb + zt) * 0.5
            hz = (zt - zb) * 0.5
            ring = []
            for j in range(n_boot):
                th = (j / n_boot) * math.tau
                cx = math.cos(th)
                sz = math.sin(th)
                z_val = zb if sz < -0.55 else (zc + sz * hz)
                if ridge > 0.0 and sz > 0.55:
                    z_val += ridge * ((sz - 0.55) / 0.45) ** 1.5
                if cdip > 0.0 and sz > 0.15:
                    z_val -= cdip * (abs(cx) ** 1.8) * sz
                ring.append(Vector((lx + side * xb + cx * hw, by, z_val)))
            boot_rings.append(ring)
        add_lofted_tube(
            bm_boot,
            boot_rings,
            mat_idx_fn=lambda ri: mat_idx["Mat_Boot"],
            uv_fn=lambda ri, j, n, pt: (j / n, ri / max(1, len(boot_sections) - 1)),
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=mat_idx["Mat_Boot"],
            mat_cap_top=mat_idx["Mat_Boot"],
        )

        # Fitted low-profile outsole plate (flush with heel back)
        sole_sections = [
            ( 0.025, 0.0146,  0.0000, 0.0048, 0.0086),
            ( 0.015, 0.0200,  0.0000, 0.0042, 0.0080),
            (-0.006, 0.0190, -0.0004, 0.0046, 0.0080),
            (-0.032, 0.0226, -0.0014, 0.0042, 0.0080),
            (-0.052, 0.0214, -0.0020, 0.0045, 0.0084),
            (-0.064, 0.0154, -0.0022, 0.0056, 0.0092),
            (-0.069, 0.0084, -0.0020, 0.0072, 0.0102),
        ]
        sole_rings = []
        n_sole = 12
        for (sy_p, hw, xb, zb, zt) in sole_sections:
            zc = (zb + zt) * 0.5
            hz = (zt - zb) * 0.5
            ring = []
            for j in range(n_sole):
                th = (j / n_sole) * math.tau
                cx = math.cos(th)
                sz = math.sin(th)
                z_val = zb if sz < -0.45 else (zt if sz > 0.45 else (zc + sz * hz))
                ring.append(Vector((lx + side * xb + cx * hw, sy_p, z_val)))
            sole_rings.append(ring)
        add_lofted_tube(
            bm_boot,
            sole_rings,
            mat_idx_fn=lambda ri: mat_idx["Mat_BootSole"],
            uv_fn=lambda ri, j, n, pt: (j / n, ri / max(1, len(sole_sections) - 1)),
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=mat_idx["Mat_BootSole"],
            mat_cap_top=mat_idx["Mat_BootSole"],
        )

        stud_coords = [
            (lx - side * 0.011, -0.051),
            (lx + side * 0.010, -0.048),
            (lx - side * 0.013, -0.032),
            (lx + side * 0.012, -0.030),
            (lx - side * 0.009,  0.013),
            (lx + side * 0.009,  0.013),
        ]
        for (sx_s, sy_s) in stud_coords:
            add_boot_stud(bm_boot, sx_s, sy_s, Z_SOLE, 0.0050, 0.0020, 0.0034, mat_idx["Mat_BootSole"], n_seg=6)

        bmesh.ops.recalc_face_normals(bm_boot, faces=bm_boot.faces)
        _merge_bmesh_tagged(bm, bm_boot, boot_tag, tag_layer)
        bm_boot.free()

    # 5. SKIN ARMS & SCULPTED ATHLETIC HANDS (Multi-ring smooth elbow + Natural rounded hand & curved thumb)
    for side in (1, -1):
        sh_pos, arm_dir, fwd_v, up_v = arm_hand_tips[side]
        arm_tag = PART_ARM_L if side > 0 else PART_ARM_R
        bm_arm = bmesh.new()

        skin_arm_profile = [
            (0.041, 0.0152, 0.0152,  0.0000,  0.0000, 0.000, 0.00),  # Tapered top inside sleeve (zero poke-through!)
            (0.052, 0.0174, 0.0174,  0.0000,  0.0000, 0.000, 0.00),  # Bicep emerging cleanly from cuff
            (0.058, 0.0178, 0.0178,  0.0000,  0.0000, 0.000, 0.00),  # Above elbow (bend ring 1)
            (0.066, 0.0174, 0.0174,  0.0000,  0.0000, 0.000, 0.00),  # Elbow center (bend ring 2)
            (0.074, 0.0175, 0.0171,  0.0000,  0.0000, 0.000, 0.00),  # Below elbow (bend ring 3)
            (0.091, 0.0172, 0.0160,  0.0000,  0.0000, 0.000, 0.00),  # Muscular upper forearm
            (0.109, 0.0150, 0.0136,  0.0000,  0.0000, 0.000, 0.00),  # Lower forearm taper
            (0.122, 0.0130, 0.0110,  0.0000,  0.0000, 0.000, 0.00),  # Solid athletic wrist
            (0.131, 0.0152, 0.0115,  0.0008, -0.0004, 0.000, 0.08),  # Palm base / thenar heel
            (0.141, 0.0166, 0.0115,  0.0002, -0.0014, 0.025, 0.12),  # Solid knuckles / broad palm
            (0.150, 0.0154, 0.0105, -0.0006, -0.0038, 0.042, 0.14),  # Relaxed curved proximal fingers
            (0.157, 0.0130, 0.0090, -0.0012, -0.0070, 0.040, 0.10),  # Rounded curled mid-fingers
            (0.161, 0.0084, 0.0064, -0.0016, -0.0090, 0.020, 0.05),  # Soft rounded finger tips
        ]
        arm_rings = [
            make_limb_ring(
                sh_pos + arm_dir * d + fwd_v * ofw + up_v * oup,
                fwd_v, up_v, r1, r2, n=16, finger_ridge=fr, palm_flat=pf,
            )
            for (d, r1, r2, ofw, oup, fr, pf) in skin_arm_profile
        ]
        # Strips ri=0..6 span d=0.034..0.125 (sleeve opening to wrist -> Mat_ForeArm for short/inner/long switching)
        # Strips ri=7..11 span d=0.125..0.164 (wrist -> hand -> fingertips -> always Mat_Skin)
        add_lofted_tube(
            bm_arm,
            arm_rings,
            mat_idx_fn=lambda ri: mat_idx["Mat_ForeArm"] if ri < 7 else mat_idx["Mat_Skin"],
            uv_fn=lambda ri, j, n, pt: (j / n, ri / max(1, len(skin_arm_profile) - 1)),
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=mat_idx["Mat_ForeArm"],
            mat_cap_top=mat_idx["Mat_Skin"],
        )

        # Natural Curved Thumb rooted smoothly inside thenar pad
        t_p0 = sh_pos + arm_dir * 0.129 + fwd_v * 0.0065 - up_v * 0.0020
        t_d1 = (arm_dir * 0.62 + fwd_v * 0.66 - up_v * 0.42).normalized()
        t_p1 = t_p0 + t_d1 * 0.0095
        t_d2 = (arm_dir * 0.78 + fwd_v * 0.36 - up_v * 0.50).normalized()
        t_p2 = t_p1 + t_d2 * 0.0085
        t_p3 = t_p2 + (arm_dir * 0.74 + fwd_v * 0.15 - up_v * 0.65).normalized() * 0.0065

        t_pts = [
            (t_p0, t_d1, 0.0076, 0.0068),
            (t_p1, t_d1, 0.0062, 0.0056),
            (t_p2, t_d2, 0.0052, 0.0048),
            (t_p3, t_d2, 0.0036, 0.0034),
        ]
        thumb_rings = []
        for (tp, td, tr1, tr2) in t_pts:
            tu = td.cross(up_v).normalized()
            tv = td.cross(tu).normalized()
            thumb_rings.append(make_limb_ring(tp, tu, tv, tr1, tr2, n=10))
        add_lofted_tube(
            bm_arm,
            thumb_rings,
            mat_idx_fn=lambda ri: mat_idx["Mat_Skin"],
            uv_fn=lambda ri, j, n, pt: (j / n, ri / 3.0),
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=mat_idx["Mat_Skin"],
            mat_cap_top=mat_idx["Mat_Skin"],
        )

        bmesh.ops.recalc_face_normals(bm_arm, faces=bm_arm.faces)
        _merge_bmesh_tagged(bm, bm_arm, arm_tag, tag_layer)
        bm_arm.free()

    bm.verts.ensure_lookup_table()
    body_part_tags = [v[tag_layer] for v in bm.verts]
    bm.verts.layers.int.remove(tag_layer)

    body_mesh = bpy.data.meshes.new("Player_Body_Mesh")
    bm.to_mesh(body_mesh)
    bm.free()
    for m in body_mats:
        body_mesh.materials.append(m)
    body_obj = bpy.data.objects.new("Player_Body", body_mesh)
    bpy.context.collection.objects.link(body_obj)

    # B. SEPARATE SKINNED GK GLOVES MESH
    bm_g = bmesh.new()
    for side in (1, -1):
        sh_pos, arm_dir, fwd_v, up_v = arm_hand_tips[side]
        glove_profile = [
            (0.111, 0.0170, 0.0160,  0.0000,  0.0000, 0.000, 0.00),
            (0.115, 0.0200, 0.0190,  0.0000,  0.0000, 0.000, 0.00),
            (0.124, 0.0202, 0.0192,  0.0000,  0.0000, 0.000, 0.00),
            (0.127, 0.0185, 0.0168,  0.0005, -0.0004, 0.000, 0.05),
            (0.137, 0.0214, 0.0155,  0.0004, -0.0012, 0.000, 0.10),
            (0.149, 0.0228, 0.0148,  0.0000, -0.0030, 0.028, 0.14),
            (0.160, 0.0202, 0.0126, -0.0008, -0.0066, 0.036, 0.10),
            (0.168, 0.0150, 0.0096, -0.0014, -0.0102, 0.022, 0.05),
        ]
        g_rings = [
            make_limb_ring(
                sh_pos + arm_dir * d + fwd_v * ofw + up_v * oup,
                fwd_v, up_v, r1, r2, n=16, finger_ridge=fr, palm_flat=pf,
            )
            for (d, r1, r2, ofw, oup, fr, pf) in glove_profile
        ]
        add_lofted_tube(
            bm_g,
            g_rings,
            mat_idx_fn=lambda ri: 0,
            uv_fn=lambda ri, j, n, pt: (j / n, ri / max(1, len(glove_profile) - 1)),
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=0,
            mat_cap_top=0,
        )

        gt_p0 = sh_pos + arm_dir * 0.131 + fwd_v * 0.0090 - up_v * 0.0020
        gt_d1 = (arm_dir * 0.62 + fwd_v * 0.66 - up_v * 0.42).normalized()
        gt_p1 = gt_p0 + gt_d1 * 0.0110
        gt_d2 = (arm_dir * 0.78 + fwd_v * 0.36 - up_v * 0.50).normalized()
        gt_p2 = gt_p1 + gt_d2 * 0.0100
        gt_p3 = gt_p2 + (arm_dir * 0.74 + fwd_v * 0.15 - up_v * 0.65).normalized() * 0.0075
        gt_pts = [
            (gt_p0, gt_d1, 0.0095, 0.0086),
            (gt_p1, gt_d1, 0.0084, 0.0076),
            (gt_p2, gt_d2, 0.0072, 0.0066),
            (gt_p3, gt_d2, 0.0052, 0.0048),
        ]
        gt_rings = []
        for (tp, td, tr1, tr2) in gt_pts:
            tu = td.cross(up_v).normalized()
            tv = td.cross(tu).normalized()
            gt_rings.append(make_limb_ring(tp, tu, tv, tr1, tr2, n=10))
        add_lofted_tube(
            bm_g,
            gt_rings,
            mat_idx_fn=lambda ri: 0,
            uv_fn=lambda ri, j, n, pt: (j / n, ri / 3.0),
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=0,
            mat_cap_top=0,
        )

    bmesh.ops.recalc_face_normals(bm_g, faces=bm_g.faces)
    glove_mesh = bpy.data.meshes.new("Player_Gloves_Mesh")
    bm_g.to_mesh(glove_mesh)
    bm_g.free()
    glove_mesh.materials.append(mats["Mat_Glove"])
    glove_obj = bpy.data.objects.new("Player_Gloves", glove_mesh)
    bpy.context.collection.objects.link(glove_obj)

    # C. SEPARATE SKINNED FULL-LENGTH SEAMLESS LONG SLEEVES MESH (replaces Mat_Sleeve/Mat_SleeveCuff when long!)
    #    Built from the EXACT same subdivided torso+armhole cage -> 100% seamless shoulder-to-wrist long sleeve!
    ls_all_mats = body_mats + [mats["Mat_LongSleeve"], mats["Mat_LongSleeveCuff"]]
    ls_mat_idx = {m.name: i for i, m in enumerate(ls_all_mats)}
    bm_ls = _build_seamless_jersey_bm(ls_mat_idx, ls_all_mats, arm_hand_tips, long_sleeve=True)
    ls_mesh = bpy.data.meshes.new("Player_LongSleeve_Mesh")
    bm_ls.to_mesh(ls_mesh)
    bm_ls.free()
    ls_mesh.materials.append(mats["Mat_LongSleeve"])
    ls_mesh.materials.append(mats["Mat_LongSleeveCuff"])
    long_sleeve_obj = bpy.data.objects.new("Player_LongSleeve", ls_mesh)
    bpy.context.collection.objects.link(long_sleeve_obj)

    return body_obj, glove_obj, long_sleeve_obj, arm_hand_tips, body_part_tags


def bake_vertex_ao(body_obj, glove_obj, long_sleeve_obj, arm_hand_tips, body_part_tags):
    """
    Bakes clean, subtle analytical Ambient Occlusion into linear FLOAT_COLOR 'Color'
    (exported as glTF COLOR_0) per part tag.
    """
    def gauss(val, center, width):
        d = (val - center) / max(1e-5, width)
        return math.exp(-d * d)

    bm_mesh = body_obj.data
    vert_ao = [1.0] * len(bm_mesh.vertices)
    for v in bm_mesh.vertices:
        p = getattr(v, "co")
        x, y, z = p.x, p.y, p.z
        ax = abs(x)
        r_xy = math.hypot(x, y)
        tag = body_part_tags[v.index]
        ao = 1.0

        ao *= 0.95 + 0.05 * smoothstep(0.02, 0.36, z)

        if tag in (PART_JERSEY, PART_SLEEVE_L, PART_SLEEVE_R):
            side = 1 if x >= 0 else -1
            sh_pos, arm_dir, fwd_v, up_v = arm_hand_tips[side]
            rel = p - sh_pos
            along = rel.dot(arm_dir)
            perp_vec = rel - arm_dir * along
            under_arm = smoothstep(-0.002, -0.024, perp_vec.dot(up_v))
            ao *= 1.0 - 0.20 * gauss(along, 0.008, 0.024) * under_arm * smoothstep(0.048, 0.072, ax)
            if z > 0.348:
                in_col = smoothstep(0.036, 0.026, r_xy)
                ao *= 1.0 - 0.24 * in_col
            if along > 0.044 and perp_vec.length < 0.023:
                ao *= 0.78
            if z < 0.238 and r_xy < 0.063:
                ao *= 0.80
        elif tag == PART_SHORTS:
            ao *= 1.0 - 0.24 * smoothstep(0.210, 0.234, z)
            ao *= 1.0 - 0.22 * gauss(z, 0.186, 0.018) * smoothstep(0.028, 0.005, ax)
            side = 1 if x >= 0 else -1
            r_leg = math.hypot(x - side * HIP_X, y)
            if z < 0.164 and r_leg < 0.037:
                ao *= 0.82
        elif tag == PART_HEAD_NECK:
            # Brighter face/head AO so skin tone never gets muddy in shadow
            ao *= 1.0 - 0.16 * smoothstep(0.364, 0.344, z)
            under_chin = gauss(z, 0.376, 0.014) * smoothstep(0.048, 0.012, -y)
            ao *= 1.0 - 0.06 * under_chin
            ear_prox = gauss(z, Z_HEAD_CENTER - 0.004, 0.015) * gauss(y, 0.004, 0.014) * smoothstep(0.058, 0.072, ax)
            ao *= 1.0 - 0.06 * ear_prox
            ao = max(0.84, ao)
        elif tag in (PART_ARM_L, PART_ARM_R):
            side = 1 if tag == PART_ARM_L else -1
            sh_pos, arm_dir, fwd_v, up_v = arm_hand_tips[side]
            rel = p - sh_pos
            along = rel.dot(arm_dir)
            perp_vec = rel - arm_dir * along
            ao *= 1.0 - 0.26 * smoothstep(0.064, 0.048, along)
            inner_el = smoothstep(0.002, 0.016, perp_vec.dot(fwd_v))
            ao *= 1.0 - 0.07 * gauss(along, 0.068, 0.014) * inner_el
            palm_s = smoothstep(-0.001, -0.011, perp_vec.dot(up_v))
            ao *= 1.0 - 0.14 * smoothstep(0.130, 0.152, along) * palm_s
        elif tag in (PART_LEG_L, PART_LEG_R):
            ao *= 1.0 - 0.26 * smoothstep(0.136, 0.156, z)
            ao *= 1.0 - 0.10 * gauss(z, Z_KNEE, 0.012) * smoothstep(0.004, 0.022, y)
            ao *= 1.0 - 0.08 * gauss(z, 0.118, 0.004)
            ao *= 1.0 - 0.14 * gauss(z, 0.040, 0.007)
        elif tag in (PART_BOOT_L, PART_BOOT_R):
            if z < 0.011:
                ao *= 1.0 - 0.22 * smoothstep(0.010, 0.002, z)

        vert_ao[v.index] = max(0.66, min(1.0, ao))

    c_attr = bm_mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    bm_mesh.color_attributes.active_color = c_attr
    bm_mesh.color_attributes.default_color_name = "Color"
    for poly in bm_mesh.polygons:
        for li in poly.loop_indices:
            ao = vert_ao[bm_mesh.loops[li].vertex_index]
            c_attr.data[li].color = (ao, ao, ao, 1.0)

    gm_mesh = glove_obj.data
    g_ao = [1.0] * len(gm_mesh.vertices)
    for v in gm_mesh.vertices:
        p = getattr(v, "co")
        side = 1 if p.x >= 0 else -1
        sh_pos, arm_dir, fwd_v, up_v = arm_hand_tips[side]
        rel = p - sh_pos
        along = rel.dot(arm_dir)
        perp_vec = rel - arm_dir * along
        ao = 1.0
        ao *= 1.0 - 0.16 * gauss(along, 0.130, 0.004)
        ao *= 1.0 - 0.12 * gauss(along, 0.116, 0.004)
        palm_s = smoothstep(-0.002, -0.013, perp_vec.dot(up_v))
        ao *= 1.0 - 0.14 * smoothstep(0.134, 0.156, along) * palm_s
        g_ao[v.index] = max(0.70, min(1.0, ao))

    gc_attr = gm_mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    gm_mesh.color_attributes.active_color = gc_attr
    gm_mesh.color_attributes.default_color_name = "Color"
    for poly in gm_mesh.polygons:
        for li in poly.loop_indices:
            ao = g_ao[gm_mesh.loops[li].vertex_index]
            gc_attr.data[li].color = (ao, ao, ao, 1.0)

    # Long Sleeves AO
    lm_mesh = long_sleeve_obj.data
    l_ao = [1.0] * len(lm_mesh.vertices)
    for v in lm_mesh.vertices:
        p = getattr(v, "co")
        side = 1 if p.x >= 0 else -1
        sh_pos, arm_dir, fwd_v, up_v = arm_hand_tips[side]
        rel = p - sh_pos
        along = rel.dot(arm_dir)
        perp_vec = rel - arm_dir * along
        ao = 0.95 + 0.05 * smoothstep(0.02, 0.36, p.z)
        under_arm = smoothstep(-0.002, -0.024, perp_vec.dot(up_v))
        ao *= 1.0 - 0.20 * gauss(along, 0.008, 0.024) * under_arm * smoothstep(0.048, 0.072, abs(p.x))
        inner_el = smoothstep(0.002, 0.018, perp_vec.dot(fwd_v))
        ao *= 1.0 - 0.08 * gauss(along, 0.070, 0.015) * inner_el
        # Subtle wrist cuff edge shading
        if along > 0.117 and perp_vec.length < 0.0148:
            ao *= 0.80
        l_ao[v.index] = max(0.72, min(1.0, ao))

    lc_attr = lm_mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    lm_mesh.color_attributes.active_color = lc_attr
    lm_mesh.color_attributes.default_color_name = "Color"
    for poly in lm_mesh.polygons:
        for li in poly.loop_indices:
            ao = l_ao[lm_mesh.loops[li].vertex_index]
            lc_attr.data[li].color = (ao, ao, ao, 1.0)


# ==============================================================================
# 3. HUMANOID ARMATURE (19 Bones, Clean Canonical Local Axes)
# ==============================================================================
def build_armature(arm_hand_tips):
    arm_data = bpy.data.armatures.new("Player_Armature")
    arm_obj = bpy.data.objects.new("Player_Rig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, roll=0.0):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.roll = roll
        if parent is not None:
            b.parent = eb[parent]
        return b

    add_bone("Hips",  (0, 0, Z_HIPS_ROOT), (0, 0, Z_SPINE), None, 0.0)
    add_bone("Spine", (0, 0, Z_SPINE),     (0, 0, Z_CHEST), "Hips", 0.0)
    add_bone("Chest", (0, 0, Z_CHEST),     (0, 0, Z_NECK_BASE), "Spine", 0.0)
    add_bone("Neck",  (0, 0, Z_NECK_BASE), (0, 0, Z_HEAD_BASE), "Chest", 0.0)
    add_bone("Head",  (0, 0, Z_HEAD_BASE), (0, 0, Z_HEAD_TOP),  "Neck", 0.0)

    for side, suf in ((1, "L"), (-1, "R")):
        lx = side * HIP_X
        add_bone(f"Thigh_{suf}", (lx, 0.0, Z_HIP),   (lx, 0.0, Z_KNEE),  "Hips", 0.0)
        add_bone(f"Shin_{suf}",  (lx, 0.0, Z_KNEE),  (lx, 0.0, Z_ANKLE), f"Thigh_{suf}", 0.0)
        add_bone(f"Foot_{suf}",  (lx, 0.0, Z_ANKLE), (lx, -0.062, 0.010), f"Shin_{suf}", 0.0)

    for side, suf in ((1, "L"), (-1, "R")):
        sh_pos, arm_dir, _, _ = arm_hand_tips[side]
        clav_head = Vector((side * 0.018, 0.0, SHOULDER_Z - 0.004))
        elbow_pos = sh_pos + arm_dir * UPPER_ARM_LEN
        wrist_pos = sh_pos + arm_dir * (UPPER_ARM_LEN + FORE_ARM_LEN)
        hand_tip  = sh_pos + arm_dir * (UPPER_ARM_LEN + FORE_ARM_LEN + HAND_LEN)
        add_bone(f"Shoulder_{suf}", clav_head, sh_pos,    "Chest", 0.0)
        add_bone(f"UpperArm_{suf}", sh_pos,    elbow_pos, f"Shoulder_{suf}", 0.0)
        add_bone(f"ForeArm_{suf}",  elbow_pos, wrist_pos, f"UpperArm_{suf}", 0.0)
        add_bone(f"Hand_{suf}",     wrist_pos, hand_tip,  f"ForeArm_{suf}", 0.0)

    for b in eb:
        if b.name.startswith(("Thigh_", "Shin_")):
            b.align_roll(Vector((0, -1, 0)))
        elif b.name.startswith("Foot_"):
            b.align_roll(Vector((0, 0, 1)))
        elif b.name in ("Hips", "Spine", "Chest", "Neck", "Head"):
            b.align_roll(Vector((0, -1, 0)))

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


# ==============================================================================
# 4. PART-TAGGED ANALYTICAL SMOOTH SKINNING WEIGHTS (Zero Cross-Part / Shoulder / Hip Artifacts)
# ==============================================================================
def assign_smooth_weights(body_obj, glove_obj, long_sleeve_obj, arm_obj, arm_hand_tips, body_part_tags):
    bone_names = [b.name for b in arm_obj.data.bones]

    for name in bone_names:
        body_obj.vertex_groups.new(name=name)

    for v in body_obj.data.vertices:
        p = getattr(v, "co")
        x, y, z = p.x, p.y, p.z
        ax = abs(x)
        suf = "L" if x >= 0 else "R"
        tag = body_part_tags[v.index]
        weights = {}

        if tag in (PART_JERSEY, PART_SLEEVE_L, PART_SLEEVE_R):
            t_hs = smoothstep(0.232, Z_SPINE + 0.018, z)
            t_sc = smoothstep(Z_SPINE + 0.004, Z_CHEST + 0.020, z)
            w_hips = 1.0 - t_hs
            w_spine = t_hs * (1.0 - t_sc)
            w_chest = t_sc

            w_neck = 0.0
            if z > 0.354 and ax < 0.042:
                w_neck = 0.35 * smoothstep(0.354, 0.364, z)
                w_chest = max(0.0, w_chest - w_neck)

            sh_pos, arm_dir, _, _ = arm_hand_tips[1 if x >= 0 else -1]
            rel_sh = p - sh_pos
            along = rel_sh.dot(arm_dir)
            perp = (rel_sh - arm_dir * along).length

            if tag in (PART_SLEEVE_L, PART_SLEEVE_R):
                # Sleeve vertices: NO z-cutoff! Smooth shoulder -> 100% UpperArm/ForeArm by along=0.024
                if along >= 0.024:
                    t_fa = smoothstep(UPPER_ARM_LEN - 0.020, UPPER_ARM_LEN + 0.020, along)
                    weights[f"UpperArm_{suf}"] = 1.0 - t_fa
                    weights[f"ForeArm_{suf}"] = t_fa
                else:
                    t_ua = smoothstep(-0.014, 0.024, along)
                    t_cl = (1.0 - t_ua) * 0.45 * smoothstep(-0.026, 0.004, along)
                    w_body_rem = max(0.0, 1.0 - t_ua - t_cl)
                    weights["Chest"] = w_body_rem
                    weights[f"Shoulder_{suf}"] = t_cl
                    weights[f"UpperArm_{suf}"] = t_ua
            else:
                in_sh = smoothstep(0.042, 0.060, ax) * smoothstep(0.290, 0.306, z) * smoothstep(0.046, 0.030, perp)
                if in_sh > 1e-4 and along > -0.026:
                    t_ua = smoothstep(-0.014, 0.024, along)
                    t_cl = (1.0 - t_ua) * 0.45 * smoothstep(-0.026, 0.004, along)
                    w_ua = in_sh * t_ua
                    w_cl = in_sh * t_cl
                    w_body_rem = max(0.0, 1.0 - w_ua - w_cl)
                    weights["Hips"] = w_hips * w_body_rem
                    weights["Spine"] = w_spine * w_body_rem
                    weights["Chest"] = w_chest * w_body_rem
                    weights["Neck"] = w_neck * w_body_rem
                    weights[f"Shoulder_{suf}"] = w_cl
                    weights[f"UpperArm_{suf}"] = w_ua
                else:
                    weights["Hips"] = w_hips
                    weights["Spine"] = w_spine
                    weights["Chest"] = w_chest
                    weights["Neck"] = w_neck

        elif tag == PART_SHORTS:
            # Synchronize lower shorts legs (Z<=0.172) 100% with Thigh_L/R across ALL 360 deg (incl. inner thigh)
            # so raising a leg high (kick, volley, double_touch, scissors) NEVER causes thigh poke-through!
            t_sp = 0.18 * smoothstep(0.236, 0.252, z)
            if z <= 0.168:
                # Below Z=0.168: 100% Thigh/Shin blend matching PART_LEG_L/R identically!
                t_k = smoothstep(Z_KNEE + 0.022, Z_KNEE - 0.022, z)
                weights[f"Thigh_{suf}"] = 1.0 - t_k
                weights[f"Shin_{suf}"] = t_k
            else:
                # Smooth hip socket -> leg transition (Z=0.216..0.168)
                t_leg = smoothstep(0.216, 0.168, z)
                # Centerline bridge stays anchored near Hips ONLY at the very top crotch saddle (Z>0.182)
                crotch_hold = smoothstep(0.170, 0.192, z) * smoothstep(0.022, 0.002, ax)
                w_thigh = t_leg * (1.0 - 0.72 * crotch_hold)
                w_hips = max(0.0, 1.0 - w_thigh - t_sp)
                weights["Spine"] = t_sp
                weights["Hips"] = w_hips
                weights[f"Thigh_{suf}"] = w_thigh

        elif tag == PART_HEAD_NECK:
            if z < Z_HEAD_BASE + 0.008:
                t_cn = smoothstep(Z_NECK_BASE - 0.012, Z_NECK_BASE + 0.008, z)
                t_nh = smoothstep(Z_NECK_BASE - 0.002, Z_HEAD_BASE + 0.006, z)
                weights["Chest"] = (1.0 - t_cn) * 0.55
                weights["Neck"] = (t_cn * 0.75 + 0.25) * (1.0 - t_nh)
                weights["Head"] = t_nh
            else:
                weights["Head"] = 1.0

        elif tag in (PART_ARM_L, PART_ARM_R):
            side = 1 if tag == PART_ARM_L else -1
            asuf = "L" if side > 0 else "R"
            sh_pos, arm_dir, _, _ = arm_hand_tips[side]
            along = (p - sh_pos).dot(arm_dir)
            if along < UPPER_ARM_LEN + 0.020:
                t = smoothstep(UPPER_ARM_LEN - 0.020, UPPER_ARM_LEN + 0.020, along)
                weights[f"UpperArm_{asuf}"] = 1.0 - t
                weights[f"ForeArm_{asuf}"] = t
            elif along < UPPER_ARM_LEN + FORE_ARM_LEN + 0.010:
                t = smoothstep(UPPER_ARM_LEN + FORE_ARM_LEN - 0.010, UPPER_ARM_LEN + FORE_ARM_LEN + 0.010, along)
                weights[f"ForeArm_{asuf}"] = 1.0 - t
                weights[f"Hand_{asuf}"] = t
            else:
                weights[f"Hand_{asuf}"] = 1.0

        elif tag in (PART_LEG_L, PART_LEG_R):
            lsuf = "L" if tag == PART_LEG_L else "R"
            if z >= Z_KNEE - 0.022:
                t_k = smoothstep(Z_KNEE + 0.022, Z_KNEE - 0.022, z)
                weights[f"Thigh_{lsuf}"] = 1.0 - t_k
                weights[f"Shin_{lsuf}"] = t_k
            elif z >= Z_ANKLE - 0.010:
                t_a = smoothstep(Z_ANKLE + 0.012, Z_ANKLE - 0.010, z)
                weights[f"Shin_{lsuf}"] = 1.0 - t_a
                weights[f"Foot_{lsuf}"] = t_a
            else:
                weights[f"Foot_{lsuf}"] = 1.0

        elif tag in (PART_BOOT_L, PART_BOOT_R):
            bsuf = "L" if tag == PART_BOOT_L else "R"
            if z > Z_ANKLE - 0.002:
                t_a = smoothstep(Z_ANKLE + 0.006, Z_ANKLE - 0.002, z)
                weights[f"Shin_{bsuf}"] = (1.0 - t_a) * 0.35
                weights[f"Foot_{bsuf}"] = 1.0 - (1.0 - t_a) * 0.35
            else:
                weights[f"Foot_{bsuf}"] = 1.0

        clean_w = sorted(((k, w) for k, w in weights.items() if w > 1e-4), key=lambda kv: kv[1], reverse=True)[:4]
        tot = sum(w for _, w in clean_w)
        if tot <= 1e-6:
            clean_w = [("Hips", 1.0)]
            tot = 1.0
        for bname, w in clean_w:
            body_obj.vertex_groups[bname].add([v.index], w / tot, "REPLACE")

    for name in ("ForeArm_L", "Hand_L", "ForeArm_R", "Hand_R"):
        glove_obj.vertex_groups.new(name=name)
    for v in glove_obj.data.vertices:
        p = getattr(v, "co")
        side = 1 if p.x >= 0 else -1
        gsuf = "L" if side > 0 else "R"
        sh_pos, arm_dir, _, _ = arm_hand_tips[side]
        along = (p - sh_pos).dot(arm_dir)
        t_h = smoothstep(UPPER_ARM_LEN + FORE_ARM_LEN - 0.012, UPPER_ARM_LEN + FORE_ARM_LEN + 0.006, along)
        if t_h < 0.999:
            glove_obj.vertex_groups[f"ForeArm_{gsuf}"].add([v.index], 1.0 - t_h, "REPLACE")
        if t_h > 0.001:
            glove_obj.vertex_groups[f"Hand_{gsuf}"].add([v.index], t_h, "REPLACE")

    # Bind Full-Length Long Sleeves:
    # For shoulder-seam & upper-sleeve vertices that match body_obj rest coordinates (<0.2mm),
    # copy the EXACT vertex weights from body_obj so the shoulder seam has 0.00000m gap in EVERY pose!
    for name in bone_names:
        long_sleeve_obj.vertex_groups.new(name=name)
    body_vg_names = [g.name for g in body_obj.vertex_groups]
    body_jersey_verts = [
        (v, getattr(v, "co"))
        for v in body_obj.data.vertices
        if body_part_tags[v.index] in (PART_JERSEY, PART_SLEEVE_L, PART_SLEEVE_R)
    ]
    for v in long_sleeve_obj.data.vertices:
        p = getattr(v, "co")
        side = 1 if p.x >= 0 else -1
        lsuf = "L" if side > 0 else "R"
        sh_pos, arm_dir, _, _ = arm_hand_tips[side]
        along = (p - sh_pos).dot(arm_dir)

        copied = False
        if along < 0.030:
            best_v = None
            best_d = 0.0004
            for bv, bp in body_jersey_verts:
                d = (p - bp).length
                if d < best_d:
                    best_d = d
                    best_v = bv
            if best_v is not None and len(best_v.groups) > 0:
                for g in best_v.groups:
                    if g.weight > 1e-4:
                        long_sleeve_obj.vertex_groups[body_vg_names[g.group]].add([v.index], g.weight, "REPLACE")
                copied = True

        if not copied:
            lw = {}
            if along < 0.024:
                t_ua = smoothstep(-0.014, 0.024, along)
                t_cl = (1.0 - t_ua) * 0.45 * smoothstep(-0.026, 0.004, along)
                w_body_rem = max(0.0, 1.0 - t_ua - t_cl)
                lw["Chest"] = w_body_rem
                lw[f"Shoulder_{lsuf}"] = t_cl
                lw[f"UpperArm_{lsuf}"] = t_ua
            elif along < UPPER_ARM_LEN + 0.020:
                t = smoothstep(UPPER_ARM_LEN - 0.020, UPPER_ARM_LEN + 0.020, along)
                lw[f"UpperArm_{lsuf}"] = 1.0 - t
                lw[f"ForeArm_{lsuf}"] = t
            elif along < UPPER_ARM_LEN + FORE_ARM_LEN + 0.010:
                t = smoothstep(UPPER_ARM_LEN + FORE_ARM_LEN - 0.010, UPPER_ARM_LEN + FORE_ARM_LEN + 0.010, along)
                lw[f"ForeArm_{lsuf}"] = 1.0 - t
                lw[f"Hand_{lsuf}"] = t
            else:
                lw[f"Hand_{lsuf}"] = 1.0
            clean_lw = sorted(((k, w) for k, w in lw.items() if w > 1e-4), key=lambda kv: kv[1], reverse=True)[:4]
            tot_l = sum(w for _, w in clean_lw) or 1.0
            for bname, w in clean_lw:
                long_sleeve_obj.vertex_groups[bname].add([v.index], w / tot_l, "REPLACE")

    for obj in (body_obj, glove_obj, long_sleeve_obj):
        obj.parent = arm_obj
        mod = obj.modifiers.new(name="Armature", type="ARMATURE")
        mod.object = arm_obj


# ==============================================================================
# 5. PROCEDURAL FULL-BODY SOCCER ANIMATIONS (Baked to glTF Actions)
#    All poses computed in intuitive world-relative bone Euler rotations!
# ==============================================================================
FPS = 24


def compute_bone_world_to_local_euler(pb, target_world_euler):
    """
    Converts an intuitive world-space rotation Euler (pitch around +X, roll around -Y, yaw around +Z)
    into the pose bone's local rotation_euler relative to its rest bone matrix.
    Convention for our keyframes:
      rx > 0: pitch forward (head nods down, torso leans forward, thigh kicks FORWARD toward -Y!)
      ry > 0: lean/roll right (around forward axis -Y)
      rz > 0: twist CCW from top (+Z) (turn toward left +X)
    """
    # Build world rotation matrix for this bone's delta
    rot_world = Euler((target_world_euler[0], target_world_euler[1], target_world_euler[2]), "XYZ").to_matrix()
    rest_mat = pb.bone.matrix_local.to_3x3()
    # Local delta matrix: M_local = R_rest^T * R_world * R_rest
    local_mat = rest_mat.transposed() @ rot_world @ rest_mat
    return local_mat.to_euler("XYZ")


def set_pose_frame(arm_obj, frame, pose_dict, hips_loc=(0.0, 0.0, 0.0), prev_quats=None, ground_clamp=True, snap_to_ground=False):
    """
    pose_dict: { bone_name: (pitch_X, roll_Y, yaw_Z) in radians (world-intuitive!) }
      Unified QUATERNION rotation_mode across both procedural and mocap clips so glTF
      exporter evaluates every NLA track cleanly without mode mismatch.
    """
    hips_pb = None
    hips_rest = None
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        if pb.name == "Hips":
            hips_pb = pb
            hips_rest = pb.bone.matrix_local.to_3x3()
            pb.location = hips_rest.transposed() @ Vector(hips_loc)
        rot_tuple = pose_dict.get(pb.name, (0.0, 0.0, 0.0))
        rx, ry, rz = rot_tuple
        if pb.name.startswith(("Thigh_", "Shin_", "Foot_")):
            rx = -rx
        if pb.name.startswith(("UpperArm_", "ForeArm_", "Hand_")):
            rx = -rx
            ry = -ry
        elif pb.name in ("Hips", "Spine", "Chest", "Neck", "Head"):
            ry = -ry
        q = compute_bone_world_to_local_euler(pb, (rx, ry, rz)).to_quaternion().normalized()
        if prev_quats is not None:
            if pb.name in prev_quats and q.dot(prev_quats[pb.name]) < 0.0:
                q = -q
            prev_quats[pb.name] = q.copy()
        pb.rotation_quaternion = q

    # Keep planted foot cleanly on the grass (zero underground sinking, optional ground lock for footwork)
    if (ground_clamp or snap_to_ground) and hips_pb is not None:
        bpy.context.view_layer.update()
        min_foot_z = 999.0
        for fn in ("Foot_L", "Foot_R"):
            pbf = arm_obj.pose.bones.get(fn)
            if pbf:
                min_foot_z = min(min_foot_z, pbf.head.z - 0.032, pbf.tail.z - 0.008)
        if min_foot_z < 900.0:
            adj_z = 0.0
            if snap_to_ground:
                # Snap lowest foot solidly to turf (allowing small intentional air hop if hips_loc[2] > 0.015)
                target_z = max(0.0, hips_loc[2] - 0.010) if hips_loc[2] > 0.012 else 0.0
                adj_z = target_z - min_foot_z
            elif min_foot_z < 0.0:
                adj_z = -min_foot_z
            if abs(adj_z) > 1e-5:
                adj_world = Vector((hips_loc[0], hips_loc[1], hips_loc[2] + adj_z))
                hips_pb.location = hips_rest.transposed() @ adj_world

    if hips_pb is not None:
        hips_pb.keyframe_insert(data_path="location", frame=frame)
    for pb in arm_obj.pose.bones:
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)


def eval_key_poses(key_poses, t):
    """
    Smooth C1 cubic-Hermite interpolation across a list of (time_0_to_1, pose_dict, hips_loc_tuple).
    Guarantees zero discontinuous snaps and organic snappy timing between football skill phases.
    """
    if t <= key_poses[0][0]:
        return dict(key_poses[0][1]), key_poses[0][2]
    if t >= key_poses[-1][0]:
        return dict(key_poses[-1][1]), key_poses[-1][2]

    idx = 0
    for i in range(len(key_poses) - 1):
        if key_poses[i][0] <= t <= key_poses[i + 1][0]:
            idx = i
            break

    t0, p0, h0 = key_poses[idx]
    t1, p1, h1 = key_poses[idx + 1]
    u = max(0.0, min(1.0, (t - t0) / max(1e-5, t1 - t0)))
    # Smoothstep ease-in-out per segment (C1 velocity=0 at key extremes -> crisp anticipation & snap)
    s = u * u * (3.0 - 2.0 * u)

    all_bones = set(p0.keys()) | set(p1.keys())
    out_pose = {}
    for bn in all_bones:
        a = p0.get(bn, (0.0, 0.0, 0.0))
        b = p1.get(bn, (0.0, 0.0, 0.0))
        out_pose[bn] = (
            a[0] + (b[0] - a[0]) * s,
            a[1] + (b[1] - a[1]) * s,
            a[2] + (b[2] - a[2]) * s,
        )
    out_hips = (
        h0[0] + (h1[0] - h0[0]) * s,
        h0[1] + (h1[1] - h0[1]) * s,
        h0[2] + (h1[2] - h0[2]) * s,
    )
    return out_pose, out_hips


def build_action(arm_obj, name, n_frames, pose_fn, cyclic=True, ground_clamp=True, snap_to_ground=False):
    act = bpy.data.actions.new(name=name)
    if not arm_obj.animation_data:
        arm_obj.animation_data_create()
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True
    arm_obj.animation_data.action = act

    prev_quats = {}
    for f in range(n_frames + 1):
        t = f / n_frames  # 0.0 .. 1.0
        pose_dict, hips_loc = pose_fn(t)
        set_pose_frame(
            arm_obj, f, pose_dict, hips_loc,
            prev_quats=prev_quats,
            ground_clamp=ground_clamp,
            snap_to_ground=snap_to_ground,
        )

    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False
    # Push to NLA track so glTF exporter reliably exports every clip
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, act)
    strip.action_frame_start = 0
    strip.action_frame_end = n_frames
    arm_obj.animation_data.action = None
    return act


def mirror_pose(pose_dict, hips_loc):
    """Mirrors a pose left <-> right (e.g. kick_r -> kick_l, gk_dive_r -> gk_dive_l)."""
    out = {}
    for k, (rx, ry, rz) in pose_dict.items():
        if k.endswith("_L"):
            nk = k[:-2] + "_R"
            out[nk] = (rx, -ry, -rz)
        elif k.endswith("_R"):
            nk = k[:-2] + "_L"
            out[nk] = (rx, -ry, -rz)
        else:
            out[k] = (rx, -ry, -rz)
    return out, (-hips_loc[0], hips_loc[1], hips_loc[2])


def build_all_animations(arm_obj):
    # Arm neutral drop from 34deg A-pose down toward sides
    # With arm ry negated above: for L (+X) arm, ry > 0 raises UP, ry < 0 lowers DOWN toward hip
    #                            for R (-X) arm, ry < 0 raises UP, ry > 0 lowers DOWN toward hip
    ARM_DOWN_L = -0.82
    ARM_DOWN_R =  0.82

    # 1. IDLE (breathing, athletic ready stance)
    def anim_idle(t):
        ph = t * math.tau
        br = math.sin(ph)
        return {
            "Hips":       (0.03, 0.0, 0.0),
            "Spine":      (0.03 + br * 0.02, 0.0, 0.0),
            "Chest":      (0.02 + br * 0.02, 0.0, 0.0),
            "Head":       (-0.04, 0.0, math.sin(ph * 0.5) * 0.04),
            "Thigh_L":    (0.06, -0.03, 0.0),
            "Shin_L":     (-0.10, 0.0, 0.0),
            "Foot_L":     (0.04, 0.0, 0.0),
            "Thigh_R":    (0.05, 0.03, 0.0),
            "Shin_R":     (-0.09, 0.0, 0.0),
            "Foot_R":     (0.04, 0.0, 0.0),
            "UpperArm_L": (0.06, ARM_DOWN_L + 0.06 + br * 0.03, 0.0),
            "ForeArm_L":  (0.28, 0.0, 0.0),
            "UpperArm_R": (0.06, ARM_DOWN_R - 0.06 - br * 0.03, 0.0),
            "ForeArm_R":  (0.28, 0.0, 0.0),
        }, (0.0, 0.0, -0.002 + br * 0.002)

    # Generic parametric locomotion generator (walk / jog / run / sprint / dribble)
    def make_locomotion(leg_amp, knee_lift, lean_fwd, arm_amp, elbow_bend, bounce, hip_twist, drop_z, arm_out=0.0):
        def fn(t):
            ph = t * math.tau
            sL = math.sin(ph)
            sR = -sL
            # Knee bends strongly during swing recovery (when cos(ph) > 0 for L)
            kL = max(0.0, math.sin(ph - 0.7)) * knee_lift + 0.14
            kR = max(0.0, math.sin(ph + math.pi - 0.7)) * knee_lift + 0.14
            # Ankle plantarflexion on push-off
            aL = -max(0.0, -sL) * 0.35 + max(0.0, sL) * 0.18
            aR = -max(0.0, -sR) * 0.35 + max(0.0, sR) * 0.18
            b_z = abs(math.sin(ph)) * bounce - drop_z
            return {
                "Hips":       (lean_fwd * 0.35, -sL * 0.04, sL * hip_twist),
                "Spine":      (lean_fwd * 0.45, 0.0, -sL * hip_twist * 0.6),
                "Chest":      (lean_fwd * 0.45, sL * 0.03, -sL * hip_twist * 1.1),
                "Neck":       (-lean_fwd * 0.35, 0.0, 0.0),
                "Head":       (-lean_fwd * 0.40, 0.0, sL * hip_twist * 0.5),
                "Thigh_L":    (sL * leg_amp + 0.12, -0.03, 0.0),
                "Shin_L":     (-kL, 0.0, 0.0),
                "Foot_L":     (aL, 0.0, 0.0),
                "Thigh_R":    (sR * leg_amp + 0.12, 0.03, 0.0),
                "Shin_R":     (-kR, 0.0, 0.0),
                "Foot_R":     (aR, 0.0, 0.0),
                "UpperArm_L": (sR * arm_amp + 0.10, ARM_DOWN_L + arm_out, 0.0),
                "ForeArm_L":  (elbow_bend + max(0.0, sR) * 0.35, 0.0, 0.0),
                "UpperArm_R": (sL * arm_amp + 0.10, ARM_DOWN_R - arm_out, 0.0),
                "ForeArm_R":  (elbow_bend + max(0.0, sL) * 0.35, 0.0, 0.0),
            }, (0.0, 0.0, b_z)
        return fn

    anim_walk    = make_locomotion(0.38, 0.42, 0.06, 0.32, 0.32, 0.008, 0.06, 0.005, 0.02)
    anim_jog     = make_locomotion(0.62, 0.82, 0.14, 0.58, 0.85, 0.018, 0.10, 0.010, 0.08)
    anim_run     = make_locomotion(0.84, 1.15, 0.22, 0.82, 1.12, 0.026, 0.14, 0.012, 0.12)
    anim_sprint  = make_locomotion(1.06, 1.42, 0.32, 1.05, 1.28, 0.032, 0.18, 0.014, 0.16)
    anim_dribble = make_locomotion(0.72, 1.02, 0.24, 0.65, 0.96, 0.016, 0.14, 0.022, 0.28)

    # 7. JOCKEY (low defensive stance, active quick footwork)
    def anim_jockey(t):
        ph = t * math.tau
        sw = math.sin(ph)
        return {
            "Hips":       (0.20, sw * 0.06, sw * 0.10),
            "Spine":      (0.18, 0.0, -sw * 0.08),
            "Chest":      (0.14, 0.0, -sw * 0.08),
            "Head":       (-0.26, 0.0, 0.0),
            "Thigh_L":    (0.42 + sw * 0.24, -0.14, 0.0),
            "Shin_L":     (-0.76 - max(0.0, sw) * 0.22, 0.0, 0.0),
            "Foot_L":     (0.25, 0.0, 0.0),
            "Thigh_R":    (0.42 - sw * 0.24, 0.14, 0.0),
            "Shin_R":     (-0.76 - max(0.0, -sw) * 0.22, 0.0, 0.0),
            "Foot_R":     (0.25, 0.0, 0.0),
            "UpperArm_L": (0.30, ARM_DOWN_L + 0.52, 0.0),
            "ForeArm_L":  (0.72, 0.0, 0.0),
            "UpperArm_R": (0.30, ARM_DOWN_R - 0.52, 0.0),
            "ForeArm_R":  (0.72, 0.0, 0.0),
        }, (sw * 0.012, 0.0, -0.036 + abs(sw) * 0.008)

    # 8. KICK_R (powerful right-footed instep strike: windup -> plant -> strike -> follow-through)
    def anim_kick_r(t):
        if t < 0.30:
            w = smoothstep(0.0, 0.30, t)
            r_leg = -1.05 * w
            r_knee = -1.25 * w - 0.15
            l_leg = 0.45 * w
            l_knee = -0.52 * w - 0.15
            yaw_h = -0.34 * w
            yaw_c = 0.28 * w
            pitch_c = 0.18 * w
            roll_c = -0.18 * w
            hop = -0.018 * w
        elif t < 0.52:
            s = smoothstep(0.30, 0.52, t)
            r_leg = -1.05 + 2.25 * s  # swings powerfully forward to +1.20 rad!
            r_knee = -1.40 * (1.0 - s) - 0.12
            l_leg = 0.45 - 0.55 * s
            l_knee = -0.67 + 0.40 * s
            yaw_h = -0.34 + 0.72 * s
            yaw_c = 0.28 - 0.62 * s
            pitch_c = 0.18 - 0.26 * s
            roll_c = -0.18 - 0.10 * s
            hop = -0.018 + 0.044 * math.sin(s * math.pi)
        else:
            r = smoothstep(0.52, 1.0, t)
            r_leg = 1.20 * (1.0 - r)
            r_knee = -0.12 - 0.35 * math.sin(r * math.pi)
            l_leg = -0.10 * (1.0 - r)
            l_knee = -0.27 * (1.0 - r) - 0.12
            yaw_h = 0.38 * (1.0 - r)
            yaw_c = -0.34 * (1.0 - r)
            pitch_c = -0.08 * (1.0 - r)
            roll_c = -0.28 * (1.0 - r)
            hop = 0.0
        return {
            "Hips":       (0.08, roll_c * 0.5, yaw_h),
            "Spine":      (pitch_c * 0.5, roll_c * 0.5, yaw_c * 0.5),
            "Chest":      (pitch_c * 0.5, roll_c * 0.6, yaw_c * 0.7),
            "Head":       (-pitch_c * 0.4, 0.0, -yaw_c * 0.4),
            "Thigh_R":    (r_leg, 0.05, 0.0),
            "Shin_R":     (r_knee, 0.0, 0.0),
            "Foot_R":     (-0.45 if 0.28 <= t <= 0.60 else 0.0, 0.0, 0.0),
            "Thigh_L":    (l_leg, -0.08, 0.0),
            "Shin_L":     (l_knee, 0.0, 0.0),
            "Foot_L":     (0.10, 0.0, 0.0),
            "UpperArm_L": (0.45 - r_leg * 0.35, ARM_DOWN_L + 0.62, 0.0),
            "ForeArm_L":  (0.62, 0.0, 0.0),
            "UpperArm_R": (-0.25 + r_leg * 0.25, ARM_DOWN_R - 0.38, 0.0),
            "ForeArm_R":  (0.75, 0.0, 0.0),
        }, (0.0, -0.015 * math.sin(t * math.pi), hop)

    # 9. PASS_R (crisp inside-of-foot pass, hip opens outward)
    def anim_pass_r(t):
        w = math.sin(t * math.pi)
        if t < 0.35:
            p = smoothstep(0.0, 0.35, t)
            r_leg = -0.58 * p
            r_knee = -0.68 * p - 0.14
            yaw_r = -0.45 * p  # open hip for inside-foot contact
        elif t < 0.62:
            s = smoothstep(0.35, 0.62, t)
            r_leg = -0.58 + 1.38 * s
            r_knee = -0.82 + 0.62 * s
            yaw_r = -0.45
        else:
            r = smoothstep(0.62, 1.0, t)
            r_leg = 0.80 * (1.0 - r)
            r_knee = -0.20 * (1.0 - r) - 0.12
            yaw_r = -0.45 * (1.0 - r)
        return {
            "Hips":       (0.10 * w, -0.10 * w, 0.18 * w),
            "Spine":      (0.12 * w, 0.0, -0.14 * w),
            "Chest":      (0.08 * w, 0.0, -0.16 * w),
            "Head":       (-0.10 * w, 0.0, 0.0),
            "Thigh_R":    (r_leg, 0.16 * w, yaw_r),
            "Shin_R":     (r_knee, 0.0, 0.0),
            "Foot_R":     (0.15 * w, 0.0, -0.35 * w),
            "Thigh_L":    (0.28 * w, -0.06 * w, 0.0),
            "Shin_L":     (-0.44 * w - 0.12, 0.0, 0.0),
            "Foot_L":     (0.14 * w, 0.0, 0.0),
            "UpperArm_L": (0.28 * w, ARM_DOWN_L + 0.45 * w, 0.0),
            "ForeArm_L":  (0.55, 0.0, 0.0),
            "UpperArm_R": (-0.22 * w, ARM_DOWN_R - 0.35 * w, 0.0),
            "ForeArm_R":  (0.65, 0.0, 0.0),
        }, (0.0, 0.0, -0.012 * w)

    # 10. DOUBLE_TOUCH (authentic Iniesta "La Croqueta" — key-pose spline with dynamic arm counter-swing,
    #     shoulder-drop feint, grounded plant foot & zero discontinuous snaps:
    #     0.00->0.16: Low anticipation dip & subtle right-shoulder fake
    #     0.16->0.38: Crisp Touch 1 — Right inside foot drags ball across to LEFT (+X)
    #     0.38->0.56: Rapid weight shift left onto right foot, left knee cocks behind ball
    #     0.56->0.76: Crisp Touch 2 — Left inside foot pushes ball cleanly FORWARD (-Y)
    #     0.76->1.00: Explosive sprint burst exit)
    dt_keys = [
        (0.00, {
            "Hips":       (0.14,  0.04,  0.06),
            "Spine":      (0.12,  0.02, -0.05),
            "Chest":      (0.10,  0.02, -0.06),
            "Neck":       (-0.08, 0.00,  0.00),
            "Head":       (-0.14, -0.02, 0.00),
            "Thigh_L":    (0.32, -0.08,  0.00),
            "Shin_L":     (-0.50, 0.00,  0.00),
            "Foot_L":     (0.16,  0.00,  0.00),
            "Thigh_R":    (0.10,  0.10, -0.10),
            "Shin_R":     (-0.42, 0.00,  0.00),
            "Foot_R":     (0.08,  0.00, -0.12),
            "UpperArm_L": (-0.18, ARM_DOWN_L + 0.24,  0.00),
            "ForeArm_L":  (0.76,  0.00,  0.00),
            "UpperArm_R": (0.34,  ARM_DOWN_R - 0.26,  0.00),
            "ForeArm_R":  (0.84,  0.00,  0.00),
        }, (0.000, 0.000, 0.000)),
        (0.16, {
            # Anticipation dip + quick right shoulder drop to sell right fake
            "Hips":       (0.22,  0.14, -0.10),
            "Spine":      (0.18,  0.12,  0.12),
            "Chest":      (0.14,  0.14,  0.18),
            "Neck":       (-0.10, -0.08, -0.06),
            "Head":       (-0.18, -0.10, -0.08),
            "Thigh_L":    (0.42, -0.14,  0.04),
            "Shin_L":     (-0.76, 0.00,  0.00),
            "Foot_L":     (0.28,  0.00,  0.00),
            "Thigh_R":    (0.26,  0.18, -0.34),
            "Shin_R":     (-0.62, 0.00,  0.00),
            "Foot_R":     (0.14,  0.00, -0.34),
            "UpperArm_L": (-0.28, ARM_DOWN_L + 0.44,  0.00),
            "ForeArm_L":  (0.82,  0.00,  0.00),
            "UpperArm_R": (0.48,  ARM_DOWN_R - 0.30,  0.00),
            "ForeArm_R":  (0.96,  0.00,  0.00),
        }, (-0.012, -0.003, 0.000)),
        (0.38, {
            # Touch 1: Right foot sweeps cleanly INWARD (+X) across the ball with strong upper-body counter-twist
            "Hips":       (0.20, -0.16,  0.24),
            "Spine":      (0.16, -0.12, -0.18),
            "Chest":      (0.14, -0.14, -0.26),
            "Neck":       (-0.10, 0.08,  0.10),
            "Head":       (-0.16, 0.12,  0.12),
            "Thigh_L":    (0.28, -0.16,  0.06),
            "Shin_L":     (-0.54, 0.00,  0.00),
            "Foot_L":     (0.22,  0.00,  0.00),
            "Thigh_R":    (0.56, -0.46, -0.38),
            "Shin_R":     (-0.34, 0.00,  0.00),
            "Foot_R":     (0.18,  0.00, -0.36),
            "UpperArm_L": (-0.42, ARM_DOWN_L + 0.52,  0.00),
            "ForeArm_L":  (0.88,  0.00,  0.00),
            "UpperArm_R": (0.64,  ARM_DOWN_R - 0.42,  0.00),
            "ForeArm_R":  (1.06,  0.00,  0.00),
        }, (0.024, -0.008, 0.000)),
        (0.56, {
            # Weight shifts decisively LEFT onto planted right foot; left inside cocks behind ball
            "Hips":       (0.22, -0.20, -0.14),
            "Spine":      (0.18, -0.10,  0.14),
            "Chest":      (0.16, -0.08,  0.20),
            "Neck":       (-0.10, 0.10, -0.06),
            "Head":       (-0.18, 0.12, -0.08),
            "Thigh_R":    (0.32,  0.10, -0.06),
            "Shin_R":     (-0.58, 0.00,  0.00),
            "Foot_R":     (0.24,  0.00,  0.00),
            "Thigh_L":    (0.26, -0.10,  0.34),
            "Shin_L":     (-0.68, 0.00,  0.00),
            "Foot_L":     (0.14,  0.00,  0.32),
            "UpperArm_L": (0.44,  ARM_DOWN_L + 0.36,  0.00),
            "ForeArm_L":  (0.96,  0.00,  0.00),
            "UpperArm_R": (-0.36, ARM_DOWN_R - 0.50,  0.00),
            "ForeArm_R":  (0.84,  0.00,  0.00),
        }, (0.056, -0.012, 0.000)),
        (0.75, {
            # Touch 2: Left inside foot crisply pushes ball FORWARD into space & body leans to sprint
            "Hips":       (0.22,  0.10, -0.24),
            "Spine":      (0.22,  0.08,  0.18),
            "Chest":      (0.18,  0.08,  0.26),
            "Neck":       (-0.12, -0.06, -0.08),
            "Head":       (-0.20, -0.08, -0.10),
            "Thigh_R":    (-0.16, 0.06,  0.00),
            "Shin_R":     (-0.40, 0.00,  0.00),
            "Foot_R":     (-0.14, 0.00,  0.00),
            "Thigh_L":    (0.76,  0.16,  0.24),
            "Shin_L":     (-0.24, 0.00,  0.00),
            "Foot_L":     (0.14,  0.00,  0.24),
            "UpperArm_L": (-0.48, ARM_DOWN_L + 0.40,  0.00),
            "ForeArm_L":  (0.98,  0.00,  0.00),
            "UpperArm_R": (0.68,  ARM_DOWN_R - 0.34,  0.00),
            "ForeArm_R":  (1.12,  0.00,  0.00),
        }, (0.048, -0.018, 0.016)),
        (0.90, {
            # Explosive acceleration exit stride (right knee drives high forward)
            "Hips":       (0.18, -0.04,  0.16),
            "Spine":      (0.20,  0.00, -0.12),
            "Chest":      (0.16,  0.02, -0.18),
            "Neck":       (-0.12, 0.00,  0.04),
            "Head":       (-0.18, 0.00,  0.04),
            "Thigh_R":    (0.76,  0.03,  0.00),
            "Shin_R":     (-0.66, 0.00,  0.00),
            "Foot_R":     (0.14,  0.00,  0.00),
            "Thigh_L":    (-0.42, -0.04, 0.00),
            "Shin_L":     (-0.34, 0.00,  0.00),
            "Foot_L":     (-0.24, 0.00,  0.00),
            "UpperArm_L": (0.62,  ARM_DOWN_L + 0.28,  0.00),
            "ForeArm_L":  (1.08,  0.00,  0.00),
            "UpperArm_R": (-0.46, ARM_DOWN_R - 0.26,  0.00),
            "ForeArm_R":  (0.90,  0.00,  0.00),
        }, (0.018, -0.022, 0.018)),
        (1.00, {
            "Hips":       (0.14,  0.00,  0.04),
            "Spine":      (0.14,  0.00, -0.04),
            "Chest":      (0.12,  0.00, -0.04),
            "Neck":       (-0.08, 0.00,  0.00),
            "Head":       (-0.14, 0.00,  0.00),
            "Thigh_R":    (0.32,  0.04,  0.00),
            "Shin_R":     (-0.48, 0.00,  0.00),
            "Foot_R":     (0.14,  0.00,  0.00),
            "Thigh_L":    (-0.12, -0.04, 0.00),
            "Shin_L":     (-0.46, 0.00,  0.00),
            "Foot_L":     (-0.08, 0.00,  0.00),
            "UpperArm_L": (0.34,  ARM_DOWN_L + 0.22,  0.00),
            "ForeArm_L":  (0.86,  0.00,  0.00),
            "UpperArm_R": (-0.20, ARM_DOWN_R - 0.22,  0.00),
            "ForeArm_R":  (0.76,  0.00,  0.00),
        }, (0.000, -0.024, 0.000)),
    ]

    def anim_double_touch(t):
        return eval_key_poses(dt_keys, t)

    # 11. SCISSORS (authentic double step-over feint R -> L -> explosive right-outside burst:
    #     0.00->0.15: Right foot sweeps inside-over ball, head & shoulders drop hard RIGHT
    #     0.15->0.32: Right foot plants wide outside right, deep coil selling the right fake
    #     0.32->0.50: Rapid whip left — Left foot sweeps inside-over ball, shoulders drop LEFT
    #     0.50->0.66: Left foot plants wide outside left, coiled to explode right
    #     0.66->0.84: Right foot pushes ball outside-forward with full sprint arm drive
    #     0.84->1.00: Smooth sprint exit stride)
    sc_keys = [
        (0.00, {
            "Hips":       (0.16,  0.00,  0.00),
            "Spine":      (0.14,  0.00,  0.00),
            "Chest":      (0.12,  0.00,  0.00),
            "Neck":       (-0.08, 0.00,  0.00),
            "Head":       (-0.14, 0.00,  0.00),
            "Thigh_L":    (0.32, -0.10,  0.00),
            "Shin_L":     (-0.56, 0.00,  0.00),
            "Foot_L":     (0.18,  0.00,  0.00),
            "Thigh_R":    (0.28,  0.10,  0.00),
            "Shin_R":     (-0.54, 0.00,  0.00),
            "Foot_R":     (0.18,  0.00,  0.00),
            "UpperArm_L": (0.14,  ARM_DOWN_L + 0.30,  0.00),
            "ForeArm_L":  (0.82,  0.00,  0.00),
            "UpperArm_R": (0.14,  ARM_DOWN_R - 0.30,  0.00),
            "ForeArm_R":  (0.82,  0.00,  0.00),
        }, (0.000, 0.000, 0.000)),
        (0.16, {
            # Step-over 1 lift: Right boot arcs cleanly OVER the ball (high knee lift) while right shoulder drops!
            "Hips":       (0.18,  0.18, -0.20),
            "Spine":      (0.18,  0.16,  0.22),
            "Chest":      (0.16,  0.18,  0.30),
            "Neck":       (-0.12, -0.10, -0.08),
            "Head":       (-0.16, -0.14, -0.10),
            "Thigh_L":    (0.20, -0.10,  0.00),
            "Shin_L":     (-0.36, 0.00,  0.00),
            "Foot_L":     (0.16,  0.00,  0.00),
            "Thigh_R":    (1.06, -0.16,  0.16),
            "Shin_R":     (-0.82, 0.00,  0.00),
            "Foot_R":     (-0.18, 0.00,  0.00),
            "UpperArm_L": (-0.24, ARM_DOWN_L + 0.62,  0.00),
            "ForeArm_L":  (0.92,  0.00,  0.00),
            "UpperArm_R": (0.58,  ARM_DOWN_R - 0.34,  0.00),
            "ForeArm_R":  (1.06,  0.00,  0.00),
        }, (-0.014, -0.004, 0.000)),
        (0.32, {
            # Step-over 1 outside plant: Right foot plants wide right, heavy right shoulder drop fake!
            "Hips":       (0.24,  0.26, -0.12),
            "Spine":      (0.22,  0.18,  0.14),
            "Chest":      (0.20,  0.22,  0.20),
            "Neck":       (-0.14, -0.12, -0.08),
            "Head":       (-0.22, -0.16, -0.08),
            "Thigh_L":    (0.30, -0.16,  0.00),
            "Shin_L":     (-0.62, 0.00,  0.00),
            "Foot_L":     (0.24,  0.00,  0.00),
            "Thigh_R":    (0.36,  0.36,  0.10),
            "Shin_R":     (-0.64, 0.00,  0.00),
            "Foot_R":     (0.24,  0.00,  0.00),
            "UpperArm_L": (0.36,  ARM_DOWN_L + 0.56,  0.00),
            "ForeArm_L":  (0.98,  0.00,  0.00),
            "UpperArm_R": (-0.32, ARM_DOWN_R - 0.44,  0.00),
            "ForeArm_R":  (0.86,  0.00,  0.00),
        }, (-0.036, -0.006, 0.000)),
        (0.50, {
            # Step-over 2 lift: Whip left! Left boot arcs cleanly OVER the ball while left shoulder drops!
            "Hips":       (0.18, -0.20,  0.22),
            "Spine":      (0.18, -0.16, -0.24),
            "Chest":      (0.16, -0.20, -0.32),
            "Neck":       (-0.12, 0.12,  0.10),
            "Head":       (-0.16, 0.16,  0.10),
            "Thigh_R":    (0.20,  0.12,  0.00),
            "Shin_R":     (-0.36, 0.00,  0.00),
            "Foot_R":     (0.16,  0.00,  0.00),
            "Thigh_L":    (1.08,  0.16, -0.18),
            "Shin_L":     (-0.84, 0.00,  0.00),
            "Foot_L":     (-0.18, 0.00,  0.00),
            "UpperArm_L": (0.60,  ARM_DOWN_L + 0.34,  0.00),
            "ForeArm_L":  (1.08,  0.00,  0.00),
            "UpperArm_R": (-0.28, ARM_DOWN_R - 0.64,  0.00),
            "ForeArm_R":  (0.92,  0.00,  0.00),
        }, (0.016, -0.010, 0.000)),
        (0.66, {
            # Step-over 2 outside plant: Left foot plants wide left, coiled spring ready to explode right!
            "Hips":       (0.24, -0.26,  0.16),
            "Spine":      (0.22, -0.18, -0.16),
            "Chest":      (0.20, -0.22, -0.22),
            "Neck":       (-0.14, 0.12,  0.08),
            "Head":       (-0.22, 0.16,  0.08),
            "Thigh_L":    (0.36, -0.36, -0.10),
            "Shin_L":     (-0.66, 0.00,  0.00),
            "Foot_L":     (0.24,  0.00,  0.00),
            "Thigh_R":    (0.18,  0.12,  0.00),
            "Shin_R":     (-0.64, 0.00,  0.00),
            "Foot_R":     (0.14,  0.00,  0.00),
            "UpperArm_L": (-0.36, ARM_DOWN_L + 0.44,  0.00),
            "ForeArm_L":  (0.86,  0.00,  0.00),
            "UpperArm_R": (0.42,  ARM_DOWN_R - 0.56,  0.00),
            "ForeArm_R":  (1.02,  0.00,  0.00),
        }, (0.036, -0.012, 0.000)),
        (0.84, {
            # Explosive outside-right touch & burst forward-right!
            "Hips":       (0.22,  0.14, -0.20),
            "Spine":      (0.22,  0.10,  0.16),
            "Chest":      (0.18,  0.10,  0.22),
            "Neck":       (-0.12, -0.06, -0.06),
            "Head":       (-0.20, -0.08, -0.08),
            "Thigh_R":    (0.76,  0.16, -0.14),
            "Shin_R":     (-0.34, 0.00,  0.00),
            "Foot_R":     (-0.10, 0.00, -0.16),
            "Thigh_L":    (-0.46, -0.06, 0.00),
            "Shin_L":     (-0.38, 0.00,  0.00),
            "Foot_L":     (-0.26, 0.00,  0.00),
            "UpperArm_L": (0.66,  ARM_DOWN_L + 0.34,  0.00),
            "ForeArm_L":  (1.10,  0.00,  0.00),
            "UpperArm_R": (-0.48, ARM_DOWN_R - 0.36,  0.00),
            "ForeArm_R":  (0.92,  0.00,  0.00),
        }, (-0.024, -0.020, 0.018)),
        (1.00, {
            "Hips":       (0.16,  0.00,  0.04),
            "Spine":      (0.14,  0.00, -0.04),
            "Chest":      (0.12,  0.00, -0.04),
            "Neck":       (-0.08, 0.00,  0.00),
            "Head":       (-0.14, 0.00,  0.00),
            "Thigh_R":    (0.28,  0.04,  0.00),
            "Shin_R":     (-0.48, 0.00,  0.00),
            "Foot_R":     (0.14,  0.00,  0.00),
            "Thigh_L":    (-0.12, -0.04, 0.00),
            "Shin_L":     (-0.44, 0.00,  0.00),
            "Foot_L":     (-0.08, 0.00,  0.00),
            "UpperArm_L": (0.28,  ARM_DOWN_L + 0.24,  0.00),
            "ForeArm_L":  (0.84,  0.00,  0.00),
            "UpperArm_R": (-0.18, ARM_DOWN_R - 0.24,  0.00),
            "ForeArm_R":  (0.76,  0.00,  0.00),
        }, (0.000, -0.024, 0.000)),
    ]

    def anim_scissors(t):
        return eval_key_poses(sc_keys, t)

    # 12. TRAP (cushioned first-touch control)
    def anim_trap(t):
        arc = math.sin(t * math.pi)
        return {
            "Hips":       (0.14 * arc, -0.08 * arc, 0.16 * arc),
            "Spine":      (0.14 * arc, 0.0, -0.14 * arc),
            "Chest":      (0.10 * arc, 0.0, -0.16 * arc),
            "Head":       (0.16 * arc, 0.0, 0.0),
            "Thigh_R":    (0.62 * arc, 0.14 * arc, -0.38 * arc),
            "Shin_R":     (-0.75 * arc - 0.14, 0.0, 0.0),
            "Foot_R":     (0.28 * arc, 0.0, -0.25 * arc),
            "Thigh_L":    (0.24 * arc, -0.06 * arc, 0.0),
            "Shin_L":     (-0.46 * arc - 0.14, 0.0, 0.0),
            "Foot_L":     (0.18 * arc, 0.0, 0.0),
            "UpperArm_L": (0.22 * arc, ARM_DOWN_L + 0.55 * arc, 0.0),
            "ForeArm_L":  (0.68, 0.0, 0.0),
            "UpperArm_R": (0.12 * arc, ARM_DOWN_R - 0.45 * arc, 0.0),
            "ForeArm_R":  (0.68, 0.0, 0.0),
        }, (0.0, 0.0, -0.024 * arc)

    # 13. HEADER (explosive jump + arch back + snap head forward)
    def anim_header(t):
        jump = math.sin(t * math.pi)
        snap = -0.52 * (1.0 - t / 0.42) if t < 0.42 else (0.62 * math.sin(((t - 0.42) / 0.58) * math.pi))
        return {
            "Hips":       (snap * 0.25, 0.0, 0.0),
            "Spine":      (snap * 0.45, 0.0, 0.0),
            "Chest":      (snap * 0.55, 0.0, 0.0),
            "Head":       (snap * 0.65, 0.0, 0.0),
            "Thigh_L":    (0.32 * jump, -0.08 * jump, 0.0),
            "Shin_L":     (-0.88 * jump - 0.12, 0.0, 0.0),
            "Foot_L":     (-0.35 * jump, 0.0, 0.0),
            "Thigh_R":    (0.24 * jump, 0.08 * jump, 0.0),
            "Shin_R":     (-0.82 * jump - 0.12, 0.0, 0.0),
            "Foot_R":     (-0.35 * jump, 0.0, 0.0),
            "UpperArm_L": (-0.25 * jump, ARM_DOWN_L + 0.92 * jump, 0.0),
            "ForeArm_L":  (0.75 * jump + 0.30, 0.0, 0.0),
            "UpperArm_R": (-0.25 * jump, ARM_DOWN_R - 0.92 * jump, 0.0),
            "ForeArm_R":  (0.75 * jump + 0.30, 0.0, 0.0),
        }, (0.0, 0.0, 0.12 * jump)

    # 14. VOLLEY (lean sideways + high sweeping right-foot volley)
    def anim_volley(t):
        arc = math.sin(t * math.pi)
        strike = smoothstep(0.26, 0.56, t) * (1.0 - smoothstep(0.60, 1.0, t))
        return {
            "Hips":       (-0.18 * arc, -0.42 * arc, 0.42 * strike),
            "Spine":      (-0.14 * arc, -0.24 * arc, -0.35 * strike),
            "Chest":      (-0.12 * arc, -0.22 * arc, -0.45 * strike),
            "Head":       (0.18 * arc, 0.25 * arc, 0.0),
            "Thigh_R":    (-0.75 * (1.0 - strike) * arc + 1.45 * strike, 0.42 * arc, 0.0),
            "Shin_R":     (-1.10 * (1.0 - strike) * arc - 0.12, 0.0, 0.0),
            "Foot_R":     (-0.55 * strike, 0.0, 0.0),
            "Thigh_L":    (0.32 * arc, -0.15 * arc, 0.0),
            "Shin_L":     (-0.55 * arc - 0.12, 0.0, 0.0),
            "Foot_L":     (-0.20 * arc, 0.0, 0.0),
            "UpperArm_L": (0.35 * arc, ARM_DOWN_L + 1.05 * arc, 0.0),
            "ForeArm_L":  (0.65, 0.0, 0.0),
            "UpperArm_R": (-0.30 * arc, ARM_DOWN_R - 0.85 * arc, 0.0),
            "ForeArm_R":  (0.75, 0.0, 0.0),
        }, (0.0, 0.0, 0.065 * arc)

    # 15. SLIDE_TACKLE (low ground slide, right leg fully extended forward, left tucked)
    def anim_slide_tackle(t):
        s = smoothstep(0.0, 0.22, t) * (1.0 - smoothstep(0.75, 1.0, t))
        return {
            "Hips":       (-0.98 * s, 0.42 * s, -0.22 * s),
            "Spine":      (0.28 * s, 0.0, 0.18 * s),
            "Chest":      (0.24 * s, 0.0, 0.18 * s),
            "Head":       (0.45 * s, -0.18 * s, 0.0),
            "Thigh_R":    (1.22 * s, 0.12 * s, 0.0),
            "Shin_R":     (-0.10 * s, 0.0, 0.0),
            "Foot_R":     (-0.25 * s, 0.0, 0.0),
            "Thigh_L":    (0.52 * s, -0.42 * s, 0.0),
            "Shin_L":     (-1.55 * s, 0.0, 0.0),
            "Foot_L":     (-0.20 * s, 0.0, 0.0),
            "UpperArm_L": (-0.42 * s, ARM_DOWN_L + 0.55 * s, 0.0),
            "ForeArm_L":  (0.52 * s + 0.25, 0.0, 0.0),
            "UpperArm_R": (0.45 * s, ARM_DOWN_R - 0.65 * s, 0.0),
            "ForeArm_R":  (0.65 * s + 0.25, 0.0, 0.0),
        }, (0.0, -0.025 * s, -0.155 * s)

    # 16. GK_READY (low wide goalkeeper stance, gloved hands forward)
    def anim_gk_ready(t):
        br = math.sin(t * math.tau)
        return {
            "Hips":       (0.20, 0.0, 0.0),
            "Spine":      (0.18, 0.0, 0.0),
            "Chest":      (0.16 + br * 0.02, 0.0, 0.0),
            "Head":       (-0.34, 0.0, 0.0),
            "Thigh_L":    (0.48, -0.22, 0.0),
            "Shin_L":     (-0.84, 0.0, 0.0),
            "Foot_L":     (0.32, 0.0, 0.0),
            "Thigh_R":    (0.48, 0.22, 0.0),
            "Shin_R":     (-0.84, 0.0, 0.0),
            "Foot_R":     (0.32, 0.0, 0.0),
            "UpperArm_L": (0.72 + br * 0.04, ARM_DOWN_L + 0.42, 0.0),
            "ForeArm_L":  (0.92, 0.0, 0.0),
            "UpperArm_R": (0.72 + br * 0.04, ARM_DOWN_R - 0.42, 0.0),
            "ForeArm_R":  (0.92, 0.0, 0.0),
        }, (0.0, 0.0, -0.046 + br * 0.004)

    # 17. GK_DIVE_R (full horizontal stretch dive toward right -X, mirrored for _L)
    def anim_gk_dive_r(t):
        if t < 0.22:
            p = smoothstep(0.0, 0.22, t)
            roll = 0.72 * p
            hx = -0.04 * p
            hz = -0.03 * p + 0.06 * p
            arm_up = 1.45 * p
        elif t < 0.72:
            p = smoothstep(0.22, 0.72, t)
            roll = 0.72 + 0.76 * math.sin(min(1.0, p * 1.4) * math.pi * 0.5)
            hx = -0.04 - 0.14 * p
            hz = 0.04 + 0.08 * math.sin(p * math.pi) - 0.14 * p
            arm_up = 1.65
        else:
            p = smoothstep(0.72, 1.0, t)
            roll = 1.48 * (1.0 - p * 0.35)
            hx = -0.18 * (1.0 - p * 0.2)
            hz = -0.12
            arm_up = 1.65 * (1.0 - p * 0.4)
        return {
            "Hips":       (0.08, roll, 0.0),
            "Spine":      (-0.10, 0.08, 0.0),
            "Chest":      (-0.12, 0.08, 0.0),
            "Head":       (0.0, -0.22, 0.0),
            "Thigh_R":    (0.18, 0.12, 0.0),
            "Shin_R":     (-0.24, 0.0, 0.0),
            "Thigh_L":    (-0.10, -0.18, 0.0),
            "Shin_L":     (-0.38, 0.0, 0.0),
            "UpperArm_L": (0.24, ARM_DOWN_L + arm_up + 0.85, 0.0),
            "ForeArm_L":  (0.18, 0.0, 0.0),
            "UpperArm_R": (0.24, ARM_DOWN_R - arm_up - 0.85, 0.0),
            "ForeArm_R":  (0.18, 0.0, 0.0),
        }, (hx, 0.0, hz)

    # 18. THROW_HOLD (standing tall holding ball cleanly overhead with both hands)
    def anim_throw_hold(t):
        br = math.sin(t * math.tau)
        return {
            "Hips":       (-0.04, 0.0, 0.0),
            "Spine":      (-0.08, 0.0, 0.0),
            "Chest":      (-0.10 + br * 0.02, 0.0, 0.0),
            "Head":       (0.12, 0.0, 0.0),
            "Thigh_L":    (0.12, -0.06, 0.0),
            "Shin_L":     (-0.18, 0.0, 0.0),
            "Thigh_R":    (-0.10, 0.06, 0.0),
            "Shin_R":     (-0.12, 0.0, 0.0),
            # Raise both arms up & slightly inward to frame the ball cleanly above larger head
            "UpperArm_L": (0.26, 1.92, 0.18),
            "ForeArm_L":  (0.58, 0.0, 0.0),
            "UpperArm_R": (0.26, -1.92, -0.18),
            "ForeArm_R":  (0.58, 0.0, 0.0),
        }, (0.0, 0.0, 0.0)

    # 19. THROW (overhead snap release forward)
    def anim_throw(t):
        s = smoothstep(0.0, 0.55, t)
        r = smoothstep(0.55, 1.0, t)
        arm_fwd = 0.35 + 1.45 * s - 0.65 * r
        arm_lat = 1.55 * (1.0 - s * 0.72)
        return {
            "Hips":       (-0.04 + 0.14 * s, 0.0, 0.0),
            "Spine":      (-0.10 + 0.28 * s, 0.0, 0.0),
            "Chest":      (-0.14 + 0.38 * s, 0.0, 0.0),
            "Head":       (-0.08 * s, 0.0, 0.0),
            "Thigh_L":    (0.24, -0.06, 0.0),
            "Shin_L":     (-0.28, 0.0, 0.0),
            "Thigh_R":    (-0.22, 0.06, 0.0),
            "Shin_R":     (-0.22, 0.0, 0.0),
            "UpperArm_L": (arm_fwd, arm_lat, 0.15),
            "ForeArm_L":  (0.78 * (1.0 - s * 0.75), 0.0, 0.0),
            "UpperArm_R": (arm_fwd, -arm_lat, -0.15),
            "ForeArm_R":  (0.78 * (1.0 - s * 0.75), 0.0, 0.0),
        }, (0.0, -0.014 * s, 0.0)

    # 20. CELEBRATE (energetic bent-elbow fist pumps & joyful hop — no stiff straight-rod arms)
    def anim_celebrate(t):
        ph = t * math.tau
        hop = abs(math.sin(ph)) * 0.042
        p = math.sin(ph)
        return {
            "Hips":       (-0.04, 0.0, p * 0.12),
            "Spine":      (-0.06, 0.0, -p * 0.08),
            "Chest":      (-0.08, 0.0, -p * 0.08),
            "Head":       (-0.10, 0.0, 0.0),
            "Thigh_L":    (0.18 + max(0.0, p) * 0.26, -0.08, 0.0),
            "Shin_L":     (-0.42 * abs(p) - 0.16, 0.0, 0.0),
            "Thigh_R":    (0.18 + max(0.0, -p) * 0.26, 0.08, 0.0),
            "Shin_R":     (-0.42 * abs(p) - 0.16, 0.0, 0.0),
            "UpperArm_L": (0.52 + p * 0.24, 0.96 + p * 0.22, 0.0),
            "ForeArm_L":  (1.08 + p * 0.18, 0.0, 0.0),
            "UpperArm_R": (0.52 - p * 0.24, -0.96 - p * 0.22, 0.0),
            "ForeArm_R":  (1.08 - p * 0.18, 0.0, 0.0),
        }, (0.0, 0.0, hop)

    # 21. DEFEAT (slumped shoulders, hands on knees / head down)
    def anim_defeat(t):
        br = math.sin(t * math.tau)
        return {
            "Hips":       (0.10, 0.0, 0.0),
            "Spine":      (0.18 + br * 0.02, 0.0, 0.0),
            "Chest":      (0.18 + br * 0.02, 0.0, 0.0),
            "Head":       (0.32, 0.0, 0.0),
            "Thigh_L":    (0.12, -0.05, 0.0),
            "Shin_L":     (-0.18, 0.0, 0.0),
            "Thigh_R":    (0.10, 0.05, 0.0),
            "Shin_R":     (-0.16, 0.0, 0.0),
            "UpperArm_L": (0.20, ARM_DOWN_L + 0.05, 0.0),
            "ForeArm_L":  (0.22, 0.0, 0.0),
            "UpperArm_R": (0.20, ARM_DOWN_R - 0.05, 0.0),
            "ForeArm_R":  (0.22, 0.0, 0.0),
        }, (0.0, 0.0, -0.010)

    clips = [
        ("idle",         24, anim_idle),
        ("walk",         20, anim_walk),
        ("jog",          16, anim_jog),
        ("run",          14, anim_run),
        ("sprint",       12, anim_sprint),
        ("dribble",      14, anim_dribble),
        ("jockey",       16, anim_jockey),
        ("kick_r",       14, anim_kick_r),
        ("kick_l",       14, lambda t: mirror_pose(*anim_kick_r(t))),
        ("pass_r",       12, anim_pass_r),
        ("pass_l",       12, lambda t: mirror_pose(*anim_pass_r(t))),
        ("double_touch", 18, anim_double_touch),
        ("scissors",     20, anim_scissors),
        ("trap",         12, anim_trap),
        ("header",       14, anim_header),
        ("volley",       14, anim_volley),
        ("slide_tackle", 16, anim_slide_tackle),
        ("gk_ready",     20, anim_gk_ready),
        ("gk_dive_r",    16, anim_gk_dive_r),
        ("gk_dive_l",    16, lambda t: mirror_pose(*anim_gk_dive_r(t))),
        ("throw_hold",   18, anim_throw_hold),
        ("throw",        12, anim_throw),
        ("celebrate",    18, anim_celebrate),
        ("defeat",       24, anim_defeat),
    ]

    bpy.context.scene.render.fps = FPS

    # 1. Apply any real mocap overrides dropped into assets/mocap/ first
    mocap_clips = mocap_retarget.load_and_apply_mocap_overrides(arm_obj, MOCAP_DIR, target_fps=FPS)

    # 2. Fill remaining clips with procedural fallback animations
    grounded_skills = {"double_touch", "scissors", "throw_hold"}
    for name, nf, fn in clips:
        if name in mocap_clips:
            continue
        build_action(
            arm_obj, name, nf, fn,
            ground_clamp=True,
            snap_to_ground=(name in grounded_skills),
        )

    # Reset pose to clean rest pose before exporting
    for pb in arm_obj.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.rotation_euler = (0, 0, 0)
        pb.scale = (1, 1, 1)

    return sorted(mocap_clips)


# ==============================================================================
# 6. EXPORT GLB + RENDER QUICK VERIFICATION PREVIEW
# ==============================================================================
def export_glb(arm_obj, body_obj, glove_obj, long_sleeve_obj):
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    body_obj.select_set(True)
    glove_obj.select_set(True)
    long_sleeve_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_bake_animation=True,
        export_anim_slide_to_zero=True,
        export_optimize_animation_size=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
    )
    size_kb = os.path.getsize(OUT_GLB) / 1024.0
    tri_body = sum(len(p.vertices) - 2 for p in body_obj.data.polygons)
    tri_glove = sum(len(p.vertices) - 2 for p in glove_obj.data.polygons)
    tri_ls = sum(len(p.vertices) - 2 for p in long_sleeve_obj.data.polygons)
    print(f"EXPORTED: {OUT_GLB} ({size_kb:.1f} KB) | Body tris={tri_body}, Gloves tris={tri_glove}, LongSleeve tris={tri_ls}, Bones={len(arm_obj.data.bones)}, Actions={len(bpy.data.actions)}")


def main():
    clear_scene()
    mats = create_materials()
    body_obj, glove_obj, long_sleeve_obj, arm_hand_tips, body_part_tags = build_player_meshes(mats)
    bake_vertex_ao(body_obj, glove_obj, long_sleeve_obj, arm_hand_tips, body_part_tags)
    arm_obj = build_armature(arm_hand_tips)
    assign_smooth_weights(body_obj, glove_obj, long_sleeve_obj, arm_obj, arm_hand_tips, body_part_tags)
    mocap_clips = build_all_animations(arm_obj)
    export_glb(arm_obj, body_obj, glove_obj, long_sleeve_obj)
    os.makedirs(OUT_DIR, exist_ok=True)
    total_actions = len(bpy.data.actions)
    with open(OUT_META, "w", encoding="utf-8") as f:
        json.dump({"mocapClips": mocap_clips, "totalClips": total_actions}, f, indent=2, ensure_ascii=False)
    print(f"MOCAP SUMMARY: {len(mocap_clips)}/{total_actions} clips from mocap ({mocap_clips})")


if __name__ == "__main__":
    main()
