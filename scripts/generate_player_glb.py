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
HIP_X = 0.041
SHOULDER_X = 0.078
SHOULDER_Z = 0.342
ARM_DROP_DEG = 34.0  # A-pose arm angle downward from horizontal (clean shoulder weights)
ARM_DROP_RAD = math.radians(ARM_DROP_DEG)
UPPER_ARM_LEN = 0.068
FORE_ARM_LEN = 0.062
HAND_LEN = 0.032

Z_SOLE = 0.000
Z_ANKLE = 0.036
Z_KNEE = 0.128
Z_HIP = 0.214
Z_HIPS_ROOT = 0.224
Z_SPINE = 0.264
Z_CHEST = 0.312
Z_NECK_BASE = 0.354
Z_HEAD_BASE = 0.368
Z_HEAD_CENTER = 0.426
Z_HEAD_TOP = 0.484
HEAD_DECOR_SCALE = 0.89  # exact scale factor shared with stadium-3d.js headDecorGroup


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_materials():
    specs = [
        ("Mat_Jersey",   (0.18, 0.72, 0.42, 1.0), 0.72, 0.0),
        ("Mat_Collar",   (0.95, 0.96, 0.98, 1.0), 0.74, 0.0),
        ("Mat_Sleeve",   (0.18, 0.72, 0.42, 1.0), 0.72, 0.0),
        ("Mat_Shorts",   (0.94, 0.95, 0.97, 1.0), 0.76, 0.0),
        ("Mat_Skin",     (0.84, 0.60, 0.42, 1.0), 0.64, 0.0),
        ("Mat_Socks",    (0.18, 0.72, 0.42, 1.0), 0.78, 0.0),
        ("Mat_SockTrim", (0.94, 0.95, 0.97, 1.0), 0.76, 0.0),
        ("Mat_Boot",     (0.10, 0.11, 0.14, 1.0), 0.40, 0.12),
        ("Mat_Glove",    (0.96, 0.97, 0.99, 1.0), 0.68, 0.0),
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
# 2. GEOMETRY HELPERS (Lofted Anatomical Rings -> Clean Quads -> Smooth Normals)
# ==============================================================================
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


def make_ellipse_ring(cx, cy, cz, rx, ry, n=16, front_bulge=0.0, back_bulge=0.0, flat_chest=0.0):
    """
    Creates ring in XY plane at height cz.
    Angle theta=0 at -Y (front), +pi/2 at +X (left), pi at +Y (back), -pi/2 at -X (right).
    CCW from top (+Z) so outward normals point radially outward!
    """
    pts = []
    for j in range(n):
        th = (j / n) * math.tau
        # th=0 -> (0, -1), th=pi/2 -> (+1, 0), th=pi -> (0, +1), th=3pi/2 -> (-1, 0)
        sx = math.sin(th)
        sy = -math.cos(th)
        x = cx + sx * rx
        y = cy + sy * ry
        # Subtle anatomical chest/back shaping
        if sy < 0:
            y -= front_bulge * ((-sy) ** 1.6)
            if flat_chest > 0:
                y += flat_chest * (abs(sx) ** 2) * (-sy)
        else:
            y += back_bulge * (sy ** 1.6)
        pts.append(Vector((x, y, cz)))
    return pts


def make_limb_ring(center, axis_u, axis_v, ru, rv, n=12, y_stretch=0.0):
    """Ring around a limb axis with orthonormal basis (axis_u, axis_v)."""
    pts = []
    for j in range(n):
        th = (j / n) * math.tau
        cu = math.cos(th)
        sv = math.sin(th)
        p = center + axis_u * (cu * ru) + axis_v * (sv * rv)
        pts.append(p)
    return pts


def build_player_meshes(mats):
    mat_list = list(mats.values())
    mat_idx = {name: i for i, name in enumerate(mats.keys())}

    # ==========================================================================
    # A. MAIN BODY MESH (Torso + Pelvis + Neck + Head + Arms + Legs + Boots)
    # ==========================================================================
    bm = bmesh.new()

    # 1. TORSO + PELVIS + NECK (4.1-head athletic stylized torso: broad chest, solid hips)
    #    Each tuple: (z, rx, ry, y_off, front_bulge, back_bulge, strip_mat)
    torso_profile = [
        (0.196, 0.051, 0.042,  0.002, 0.000, 0.004, "Mat_Shorts"),  # Crotch base
        (0.214, 0.066, 0.049,  0.003, 0.002, 0.007, "Mat_Shorts"),  # Glutes / hips
        (0.236, 0.066, 0.047,  0.001, 0.002, 0.005, "Mat_Shorts"),  # Upper shorts
        (0.250, 0.061, 0.044,  0.000, 0.001, 0.002, "Mat_Jersey"),  # Waistband / jersey hem
        (0.268, 0.059, 0.043, -0.001, 0.002, 0.002, "Mat_Jersey"),  # Athletic waist
        (0.292, 0.067, 0.047, -0.002, 0.006, 0.003, "Mat_Jersey"),  # Lower ribs
        (0.318, 0.076, 0.050, -0.003, 0.008, 0.004, "Mat_Jersey"),  # Broad chest / pecs
        (0.340, 0.079, 0.047, -0.001, 0.004, 0.003, "Mat_Jersey"),  # Upper chest / shoulders
        (0.352, 0.052, 0.036,  0.000, 0.000, 0.000, "Mat_Collar"),  # Collar base
        (0.360, 0.028, 0.026,  0.000, 0.000, 0.000, "Mat_Skin"),    # Collar top / neck start
        (0.378, 0.023, 0.023, -0.001, 0.000, 0.000, "Mat_Skin"),    # Neck top (into head)
    ]
    n_torso = 20
    torso_rings = [
        make_ellipse_ring(0.0, cy, z, rx, ry, n=n_torso, front_bulge=fb, back_bulge=bb)
        for (z, rx, ry, cy, fb, bb, _) in torso_profile
    ]

    # Jersey cylindrical UV: matches createKitPatternTexture3d() where
    # u=0 (and u=1) is FRONT center (-Y), u=0.5 is BACK center (+Y), v=0 bottom..1 top
    def torso_uv(ri, j, n_seg, pt):
        u = j / n_seg
        z_min, z_max = 0.250, 0.352
        v = max(0.0, min(1.0, (pt.z - z_min) / (z_max - z_min)))
        return (u, v)

    add_lofted_tube(
        bm,
        torso_rings,
        mat_idx_fn=lambda ri: mat_idx[torso_profile[ri][6]],
        uv_fn=torso_uv,
        cap_bottom=True,
        cap_top=True,
        mat_cap_bot=mat_idx["Mat_Shorts"],
        mat_cap_top=mat_idx["Mat_Skin"],
    )

    # 2. HEAD (exact match to stadium-3d.js shapeHeadGeo(Sphere(0.062)) * HEAD_DECOR_SCALE
    #    so all 15 hair styles, face decals, and headbands sit with zero floating/clipping!)
    res_head = bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=0.062)
    head_vert_set = set(res_head["verts"])
    for v in res_head["verts"]:
        # Convert Three.js Y-up (vx, vy, vz_front) -> Blender Z-up (x=vx, y=-vz_front, z=vy)
        vx = v.co.x
        vy = v.co.z
        vz = -v.co.y  # Three.js +Z front == Blender -Y front
        ny = max(-1.0, min(1.0, vy / 0.065))
        chin_taper = (1.0 - 0.16 * (-ny) * (-ny)) if ny < 0 else (1.0 - 0.03 * ny)
        side_taper = 0.94 * chin_taper
        depth_taper = (1.03 if vz < 0 else 0.99) * chin_taper
        vx *= side_taper * HEAD_DECOR_SCALE
        vy *= (1.09 if ny < 0 else 1.05) * HEAD_DECOR_SCALE
        vz *= depth_taper * HEAD_DECOR_SCALE
        v.co.x = vx
        v.co.y = -vz
        v.co.z = Z_HEAD_CENTER + vy
    for f in bm.faces:
        if all(v in head_vert_set for v in f.verts):
            f.material_index = mat_idx["Mat_Skin"]
            f.smooth = True

    # Sculpted ears on left (+X) & right (-X) aligned to deformed head width
    for side in (1, -1):
        res_ear = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.0105)
        ear_set = set(res_ear["verts"])
        for v in res_ear["verts"]:
            v.co.x = v.co.x * 0.50 + side * (0.055 * HEAD_DECOR_SCALE)
            v.co.y = v.co.y * 0.78 + 0.002
            v.co.z = v.co.z * 1.15 + (Z_HEAD_CENTER - 0.002)
        for f in bm.faces:
            if all(v in ear_set for v in f.verts):
                f.material_index = mat_idx["Mat_Skin"]
                f.smooth = True

    # 3. LEGS (Left = +1, Right = -1) — Beefy athletic shorts -> quads -> calf/socks -> pronounced boot
    for side in (1, -1):
        lx = side * HIP_X
        # (z, rx, ry, x_off, y_off, mat_name)
        leg_profile = [
            (0.222, 0.043, 0.045, lx * 0.88,  0.001, "Mat_Shorts"),    # Hip blend inside shorts
            (0.198, 0.041, 0.043, lx * 0.96,  0.000, "Mat_Shorts"),    # Mid shorts leg
            (0.168, 0.040, 0.041, lx * 1.00,  0.000, "Mat_Shorts"),    # Shorts hem (loose)
            (0.164, 0.031, 0.033, lx * 1.00, -0.001, "Mat_Skin"),      # Inner thigh step under shorts
            (0.146, 0.029, 0.031, lx * 1.00, -0.002, "Mat_Skin"),      # Lower quad
            (0.128, 0.026, 0.028, lx * 1.00, -0.002, "Mat_Skin"),      # Knee joint
            (0.118, 0.027, 0.028, lx * 1.00,  0.000, "Mat_SockTrim"),  # Sock top trim band
            (0.108, 0.027, 0.028, lx * 1.00,  0.001, "Mat_Socks"),     # Below sock trim
            (0.090, 0.028, 0.030, lx * 1.00,  0.004, "Mat_Socks"),     # Athletic calf muscle bulge
            (0.062, 0.022, 0.024, lx * 1.00,  0.002, "Mat_Socks"),     # Tapered lower shin
            (0.038, 0.019, 0.021, lx * 1.00,  0.000, "Mat_Boot"),      # Ankle / boot collar
            (0.024, 0.020, 0.022, lx * 1.00,  0.000, "Mat_Boot"),      # Boot heel cup
        ]
        leg_rings = [
            make_ellipse_ring(x_o, y_o, z, rx, ry, n=14)
            for (z, rx, ry, x_o, y_o, _) in leg_profile
        ]
        add_lofted_tube(
            bm,
            leg_rings,
            mat_idx_fn=lambda ri, lp=leg_profile: mat_idx[lp[ri][5]],
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=mat_idx["Mat_Boot"],
            mat_cap_top=mat_idx["Mat_Shorts"],
        )

        # Pronounced Stylized Soccer Boot (heel at +Y, toe pointing forward toward -Y, sole at Z=0.000)
        boot_sections = [
            # (y, half_w, z_bot, z_top)
            ( 0.025, 0.017, 0.003, 0.032),  # Heel back
            ( 0.007, 0.021, 0.000, 0.038),  # Ankle collar
            (-0.014, 0.022, 0.000, 0.030),  # Instep / laces
            (-0.038, 0.023, 0.000, 0.023),  # Forefoot
            (-0.058, 0.019, 0.002, 0.017),  # Toe box
            (-0.068, 0.010, 0.004, 0.012),  # Toe tip
        ]
        boot_rings = []
        n_boot = 12
        for (by, hw, zb, zt) in boot_sections:
            zc = (zb + zt) * 0.5
            hz = (zt - zb) * 0.5
            ring = []
            for j in range(n_boot):
                # Ring in XZ plane; outward normal needs CCW around -Y (from front to back)
                th = (j / n_boot) * math.tau
                cx = math.cos(th)
                sz = math.sin(th)
                # Flatten sole cleanly at bottom
                z_val = zb if sz < -0.55 else (zc + sz * hz)
                x_val = lx + cx * hw
                ring.append(Vector((x_val, by, z_val)))
            boot_rings.append(ring)
        add_lofted_tube(
            bm,
            boot_rings,
            mat_idx_fn=lambda ri: mat_idx["Mat_Boot"],
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=mat_idx["Mat_Boot"],
            mat_cap_top=mat_idx["Mat_Boot"],
        )

    # 4. ARMS (Left = +1, Right = -1) — Beefier shoulders, forearms & clear hands in 34-deg A-pose
    arm_hand_tips = {}
    for side in (1, -1):
        sh_pos = Vector((side * SHOULDER_X, 0.001, SHOULDER_Z))
        arm_dir = Vector((side * math.cos(ARM_DROP_RAD), -0.04, -math.sin(ARM_DROP_RAD))).normalized()
        # Orthonormal cross-section axes perpendicular to arm_dir
        up_ref = Vector((0, 0, 1))
        axis_fwd = arm_dir.cross(up_ref).normalized()  # roughly forward/back
        if side < 0:
            axis_fwd = -axis_fwd
        axis_up = axis_fwd.cross(arm_dir).normalized()
        if side < 0:
            # Keep winding consistent so normals point outward for both arms
            axis_u, axis_v = axis_up, axis_fwd
        else:
            axis_u, axis_v = axis_fwd, axis_up

        # (dist_along_arm, r_fwd, r_up, mat_name)
        arm_profile = [
            (-0.014, 0.031, 0.032, "Mat_Sleeve"),  # Embedded deltoid inside torso
            ( 0.008, 0.029, 0.030, "Mat_Sleeve"),  # Broad shoulder cap
            ( 0.040, 0.025, 0.026, "Mat_Sleeve"),  # Short sleeve hem
            ( 0.043, 0.020, 0.021, "Mat_Skin"),    # Bicep emerging from sleeve
            ( 0.068, 0.019, 0.019, "Mat_Skin"),    # Elbow
            ( 0.098, 0.018, 0.018, "Mat_Skin"),    # Muscular forearm
            ( 0.130, 0.014, 0.013, "Mat_Skin"),    # Wrist
            ( 0.146, 0.018, 0.013, "Mat_Skin"),    # Stylized readable palm/fist
            ( 0.162, 0.013, 0.009, "Mat_Skin"),    # Fingers tip
        ]
        arm_rings = [
            make_limb_ring(sh_pos + arm_dir * d, axis_u, axis_v, r1, r2, n=12)
            for (d, r1, r2, _) in arm_profile
        ]
        add_lofted_tube(
            bm,
            arm_rings,
            mat_idx_fn=lambda ri, ap=arm_profile: mat_idx[ap[ri][3]],
            cap_bottom=True,
            cap_top=True,
            mat_cap_bot=mat_idx["Mat_Sleeve"],
            mat_cap_top=mat_idx["Mat_Skin"],
        )
        arm_hand_tips[side] = (sh_pos, arm_dir, axis_u, axis_v)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body_mesh = bpy.data.meshes.new("Player_Body_Mesh")
    bm.to_mesh(body_mesh)
    bm.free()
    for m in mat_list:
        body_mesh.materials.append(m)
    body_obj = bpy.data.objects.new("Player_Body", body_mesh)
    bpy.context.collection.objects.link(body_obj)

    # ==========================================================================
    # B. SEPARATE SKINNED GK GLOVES MESH (visible only for GK in Three.js)
    # ==========================================================================
    bm_g = bmesh.new()
    for side in (1, -1):
        sh_pos, arm_dir, axis_u, axis_v = arm_hand_tips[side]
        glove_profile = [
            (0.118, 0.019, 0.018),  # Wrist cuff
            (0.134, 0.022, 0.017),  # Base of palm
            (0.154, 0.025, 0.017),  # Padded GK palm (clear in match view)
            (0.172, 0.019, 0.013),  # Glove fingertips
        ]
        g_rings = [
            make_limb_ring(sh_pos + arm_dir * d, axis_u, axis_v, r1, r2, n=12)
            for (d, r1, r2) in glove_profile
        ]
        add_lofted_tube(
            bm_g,
            g_rings,
            mat_idx_fn=lambda ri: 0,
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

    return body_obj, glove_obj, arm_hand_tips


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

    # Spine chain (roll=0 -> local X = +X world, local Y = +Z world, local Z = -Y world = front)
    add_bone("Hips",  (0, 0, Z_HIPS_ROOT), (0, 0, Z_SPINE), None, 0.0)
    add_bone("Spine", (0, 0, Z_SPINE),     (0, 0, Z_CHEST), "Hips", 0.0)
    add_bone("Chest", (0, 0, Z_CHEST),     (0, 0, Z_NECK_BASE), "Spine", 0.0)
    add_bone("Neck",  (0, 0, Z_NECK_BASE), (0, 0, Z_HEAD_BASE), "Chest", 0.0)
    add_bone("Head",  (0, 0, Z_HEAD_BASE), (0, 0, Z_HEAD_TOP),  "Neck", 0.0)

    # Legs (roll=0 -> local X = +X world; rotating +X swings leg forward toward -Y! Let's verify in pose!)
    for side, suf in ((1, "L"), (-1, "R")):
        lx = side * HIP_X
        add_bone(f"Thigh_{suf}", (lx, 0.0, Z_HIP),   (lx, 0.0, Z_KNEE),  "Hips", 0.0)
        add_bone(f"Shin_{suf}",  (lx, 0.0, Z_KNEE),  (lx, 0.0, Z_ANKLE), f"Thigh_{suf}", 0.0)
        add_bone(f"Foot_{suf}",  (lx, 0.0, Z_ANKLE), (lx, -0.062, 0.010), f"Shin_{suf}", 0.0)

    # Arms (A-pose aligned)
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

    # Standardize bone rolls so local X is consistently pitch/bend axis
    for b in eb:
        if b.name.startswith(("Thigh_", "Shin_")):
            b.align_roll(Vector((0, -1, 0)))  # +Z local = forward (-Y world), +X local = -X world
        elif b.name.startswith("Foot_"):
            b.align_roll(Vector((0, 0, 1)))
        elif b.name in ("Hips", "Spine", "Chest", "Neck", "Head"):
            b.align_roll(Vector((0, -1, 0)))  # +Z local = forward (-Y world), +X local = +X world

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


# ==============================================================================
# 4. CLEAN ANALYTICAL SMOOTH SKINNING WEIGHTS (Zero Cross-Limb Bleeding)
# ==============================================================================
def smoothstep(edge0, edge1, x):
    if edge1 == edge0:
        return 1.0 if x >= edge1 else 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def assign_smooth_weights(body_obj, glove_obj, arm_obj, arm_hand_tips):
    bone_names = [b.name for b in arm_obj.data.bones]

    # Bind Body
    for name in bone_names:
        body_obj.vertex_groups.new(name=name)

    for v in body_obj.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        ax = abs(x)
        suf = "L" if x >= 0 else "R"
        weights = {}

        # Check if vertex belongs to Left or Right Arm region
        sh_pos, arm_dir, _, _ = arm_hand_tips[1 if x >= 0 else -1]
        rel_sh = v.co - sh_pos
        along = rel_sh.dot(arm_dir)
        perp = (rel_sh - arm_dir * along).length
        is_arm = (along > -0.010 and perp < 0.044 and ax > 0.064 and z > 0.16)

        if is_arm:
            if along < 0.014:
                t = smoothstep(-0.008, 0.014, along)
                weights["Chest"] = (1.0 - t) * 0.45
                weights[f"Shoulder_{suf}"] = (1.0 - t) * 0.35
                weights[f"UpperArm_{suf}"] = t * 0.85 + 0.15
            elif along < UPPER_ARM_LEN + 0.016:
                t = smoothstep(UPPER_ARM_LEN - 0.016, UPPER_ARM_LEN + 0.016, along)
                weights[f"UpperArm_{suf}"] = 1.0 - t
                weights[f"ForeArm_{suf}"] = t
            elif along < UPPER_ARM_LEN + FORE_ARM_LEN + 0.012:
                t = smoothstep(UPPER_ARM_LEN + FORE_ARM_LEN - 0.012, UPPER_ARM_LEN + FORE_ARM_LEN + 0.012, along)
                weights[f"ForeArm_{suf}"] = 1.0 - t
                weights[f"Hand_{suf}"] = t
            else:
                weights[f"Hand_{suf}"] = 1.0
        elif z >= Z_NECK_BASE - 0.006:
            # Neck -> Head smooth transition
            if z < Z_HEAD_BASE + 0.006:
                t_nh = smoothstep(Z_NECK_BASE - 0.004, Z_HEAD_BASE + 0.004, z)
                t_cn = smoothstep(Z_NECK_BASE - 0.010, Z_NECK_BASE + 0.010, z)
                weights["Chest"] = (1.0 - t_cn) * 0.55
                weights["Neck"] = t_cn * (1.0 - t_nh) + 0.25 * (1.0 - t_nh)
                weights["Head"] = t_nh
            else:
                weights["Head"] = 1.0
        elif z >= Z_HIP + 0.010:
            # Torso: Hips -> Spine -> Chest
            t_hs = smoothstep(Z_HIPS_ROOT, Z_SPINE + 0.016, z)
            t_sc = smoothstep(Z_SPINE + 0.006, Z_CHEST + 0.022, z)
            w_hips = 1.0 - t_hs
            w_spine = t_hs * (1.0 - t_sc)
            w_chest = t_sc
            weights["Hips"] = w_hips
            weights["Spine"] = w_spine
            weights["Chest"] = w_chest
        else:
            # Lower body: Pelvis/Hips blending smoothly into Thigh -> Shin -> Foot
            if z >= Z_HIP - 0.020:
                # Hip socket blend (zero bleed across centerline)
                t_leg = smoothstep(Z_HIP + 0.010, Z_HIP - 0.022, z)
                side_sep = smoothstep(0.004, 0.024, ax)
                w_thigh = t_leg * (0.35 + 0.65 * side_sep)
                weights["Hips"] = max(0.02, 1.0 - w_thigh)
                weights[f"Thigh_{suf}"] = w_thigh
            elif z >= Z_KNEE - 0.018:
                t_k = smoothstep(Z_KNEE + 0.018, Z_KNEE - 0.018, z)
                weights[f"Thigh_{suf}"] = 1.0 - t_k
                weights[f"Shin_{suf}"] = t_k
            elif z >= Z_ANKLE - 0.010:
                t_a = smoothstep(Z_ANKLE + 0.012, Z_ANKLE - 0.010, z)
                weights[f"Shin_{suf}"] = 1.0 - t_a
                weights[f"Foot_{suf}"] = t_a
            else:
                weights[f"Foot_{suf}"] = 1.0

        # Normalize & keep top 4
        tot = sum(w for w in weights.values() if w > 1e-4)
        if tot <= 1e-6:
            weights = {"Hips": 1.0}
            tot = 1.0
        for bname, w in weights.items():
            if w > 1e-4:
                body_obj.vertex_groups[bname].add([v.index], w / tot, "REPLACE")

    # Bind Gloves directly to Hand_L / Hand_R
    for name in ("Hand_L", "Hand_R"):
        glove_obj.vertex_groups.new(name=name)
    for v in glove_obj.data.vertices:
        bname = "Hand_L" if v.co.x >= 0 else "Hand_R"
        glove_obj.vertex_groups[bname].add([v.index], 1.0, "REPLACE")

    # Parent & Armature Modifier
    for obj in (body_obj, glove_obj):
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
def export_glb(arm_obj, body_obj, glove_obj):
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    body_obj.select_set(True)
    glove_obj.select_set(True)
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
    )
    size_kb = os.path.getsize(OUT_GLB) / 1024.0
    tri_body = sum(len(p.vertices) - 2 for p in body_obj.data.polygons)
    tri_glove = sum(len(p.vertices) - 2 for p in glove_obj.data.polygons)
    print(f"EXPORTED: {OUT_GLB} ({size_kb:.1f} KB) | Body tris={tri_body}, Gloves tris={tri_glove}, Bones={len(arm_obj.data.bones)}, Actions={len(bpy.data.actions)}")


def main():
    clear_scene()
    mats = create_materials()
    body_obj, glove_obj, arm_hand_tips = build_player_meshes(mats)
    arm_obj = build_armature(arm_hand_tips)
    assign_smooth_weights(body_obj, glove_obj, arm_obj, arm_hand_tips)
    mocap_clips = build_all_animations(arm_obj)
    export_glb(arm_obj, body_obj, glove_obj)
    os.makedirs(OUT_DIR, exist_ok=True)
    total_actions = len(bpy.data.actions)
    with open(OUT_META, "w", encoding="utf-8") as f:
        json.dump({"mocapClips": mocap_clips, "totalClips": total_actions}, f, indent=2, ensure_ascii=False)
    print(f"MOCAP SUMMARY: {len(mocap_clips)}/{total_actions} clips from mocap ({mocap_clips})")


if __name__ == "__main__":
    main()
