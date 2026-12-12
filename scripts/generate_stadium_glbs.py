"""
Blender 5.x CLI script to procedurally generate 8 architectural-grade
stadium diorama .glb models into assets/models/stadiums/{id}.glb.

Run:
  blender --background --python scripts/generate_stadium_glbs.py
"""

import math
import os
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import numpy as np

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT_DIR / "assets" / "models" / "stadiums"
OUT_DIR.mkdir(parents=True, exist_ok=True)


# ==========================================================================
# Procedural Texture Generators (NumPy -> Packed Blender Images)
# ==========================================================================
def make_image_from_rgba(name: str, rgba: np.ndarray):
    """rgba shape: (H, W, 4), float32 in [0, 1], top-to-bottom."""
    h, w, _ = rgba.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    # Blender image pixels are bottom-to-top
    flipped = np.flipud(rgba).astype(np.float32)
    img.pixels.foreach_set(flipped.ravel())
    img.pack()
    return img


def gen_pitch_image():
    w, h = 1024, 712
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0

    # 16 mowing stripes + subtle crosshatch
    xs = np.arange(w)
    ys = np.arange(h)
    stripe_idx = (xs * 16) // w
    even = (stripe_idx % 2 == 0)[None, :]
    arr[..., 0] = np.where(even, 0.145, 0.118)
    arr[..., 1] = np.where(even, 0.495, 0.425)
    arr[..., 2] = np.where(even, 0.225, 0.188)

    # Crosshatch subtle variation
    y_band = ((ys * 10) // h) % 2 == 0
    arr[y_band, :, :3] *= 1.03

    # Subtle deterministic grass grain
    rng = np.random.default_rng(42)
    noise = rng.uniform(-0.018, 0.018, size=(h, w, 1)).astype(np.float32)
    arr[..., :3] = np.clip(arr[..., :3] + noise, 0.0, 1.0)

    # Goal-mouth subtle wear
    pad_x, pad_y = 54, 44
    fw, fh = w - pad_x * 2, h - pad_y * 2
    mid_y = h // 2
    yy, xx = np.ogrid[:h, :w]
    for cx in (pad_x + 22, pad_x + fw - 22):
        dist = np.sqrt((xx - cx) ** 2 + (yy - mid_y) ** 2)
        wear = np.clip(1.0 - dist / 58.0, 0.0, 1.0) * 0.24
        arr[..., 0] = arr[..., 0] * (1 - wear) + 0.48 * wear
        arr[..., 1] = arr[..., 1] * (1 - wear) + 0.43 * wear
        arr[..., 2] = arr[..., 2] * (1 - wear) + 0.24 * wear

    # White chalk lines helper
    line_col = np.array([0.96, 0.98, 0.96], dtype=np.float32)

    def hline(y0, x0, x1, t=5):
        y_a = max(0, int(y0 - t // 2))
        y_b = min(h, int(y0 + (t + 1) // 2))
        arr[y_a:y_b, max(0, int(x0)):min(w, int(x1)), :3] = line_col

    def vline(x0, y0, y1, t=5):
        x_a = max(0, int(x0 - t // 2))
        x_b = min(w, int(x0 + (t + 1) // 2))
        arr[max(0, int(y0)):min(h, int(y1)), x_a:x_b, :3] = line_col

    def rect(x0, y0, rw, rh, t=5):
        hline(y0, x0, x0 + rw, t)
        hline(y0 + rh, x0, x0 + rw, t)
        vline(x0, y0, y0 + rh, t)
        vline(x0 + rw, y0, y0 + rh, t)

    def circle(cx, cy, r, t=5, angle_fn=None):
        dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        mask = np.abs(dist - r) <= (t * 0.52)
        if angle_fn is not None:
            ang = np.arctan2(yy - cy, xx - cx)
            mask = mask & angle_fn(ang)
        arr[mask, :3] = line_col

    def dot(cx, cy, r=6):
        mask = (xx - cx) ** 2 + (yy - cy) ** 2 <= r ** 2
        arr[mask, :3] = line_col

    # Outer pitch border, halfway line, center circle
    rect(pad_x, pad_y, fw, fh, 5)
    vline(w // 2, pad_y, pad_y + fh, 5)
    circle(w // 2, mid_y, 82, 5)
    dot(w // 2, mid_y, 6)

    # Penalty & goal boxes
    pen_w, pen_h = 144, 330
    goal_w, goal_h = 52, 154
    rect(pad_x, mid_y - pen_h // 2, pen_w, pen_h, 5)
    rect(pad_x, mid_y - goal_h // 2, goal_w, goal_h, 5)
    rect(pad_x + fw - pen_w, mid_y - pen_h // 2, pen_w, pen_h, 5)
    rect(pad_x + fw - goal_w, mid_y - goal_h // 2, goal_w, goal_h, 5)

    # Penalty spots & arcs
    dot(pad_x + 104, mid_y, 5)
    dot(pad_x + fw - 104, mid_y, 5)
    circle(pad_x + 104, mid_y, 68, 5, lambda a: (xx > pad_x + pen_w))
    circle(pad_x + fw - 104, mid_y, 68, 5, lambda a: (xx < pad_x + fw - pen_w))

    # Corner arcs
    cr = 18
    circle(pad_x, pad_y, cr, 4, lambda a: (xx >= pad_x) & (yy >= pad_y))
    circle(pad_x + fw, pad_y, cr, 4, lambda a: (xx <= pad_x + fw) & (yy >= pad_y))
    circle(pad_x + fw, pad_y + fh, cr, 4, lambda a: (xx <= pad_x + fw) & (yy <= pad_y + fh))
    circle(pad_x, pad_y + fh, cr, 4, lambda a: (xx >= pad_x) & (yy <= pad_y + fh))

    return make_image_from_rgba("tex_pitch", arr)


def gen_brick_image():
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    # Mortar
    arr[..., :3] = [0.28, 0.24, 0.21]

    rows, cols = 24, 12
    bh, bw = h // rows, w // cols
    palette = [
        (0.55, 0.26, 0.20),
        (0.49, 0.23, 0.18),
        (0.60, 0.30, 0.23),
        (0.45, 0.21, 0.16),
        (0.52, 0.25, 0.19),
    ]
    for r in range(rows):
        off = (bw // 2) if (r % 2 == 1) else 0
        y0, y1 = r * bh + 2, (r + 1) * bh - 2
        for c in range(-1, cols + 1):
            x0 = max(0, c * bw + off + 2)
            x1 = min(w, (c + 1) * bw + off - 2)
            if x1 > x0:
                col = palette[(r * 7 + c * 3) % len(palette)]
                arr[y0:y1, x0:x1, :3] = col
    return make_image_from_rgba("tex_brick", arr)


def gen_concrete_image():
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.27, 0.31, 0.36]

    rng = np.random.default_rng(7)
    arr[..., :3] += rng.uniform(-0.015, 0.015, size=(h, w, 1)).astype(np.float32)

    for x in range(0, w, 64):
        arr[:, max(0, x - 1):min(w, x + 2), :3] *= 0.65
        arr[:, x + 4:min(w, x + 60), :3] *= (1.03 if (x // 64) % 2 == 0 else 0.96)
    for y in range(0, h, 128):
        arr[max(0, y - 1):min(h, y + 2), :, :3] *= 0.65

    arr[..., :3] = np.clip(arr[..., :3], 0.0, 1.0)
    return make_image_from_rgba("tex_concrete", arr)


def gen_roof_image():
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.58, 0.64, 0.70]

    for x in range(0, w, 16):
        arr[:, x:x + 6, :3] *= 1.12
        arr[:, x + 8:x + 14, :3] *= 0.84
    for y in range(0, h, 128):
        arr[max(0, y - 2):min(h, y + 2), :, :3] *= 0.68

    arr[..., :3] = np.clip(arr[..., :3], 0.0, 1.0)
    return make_image_from_rgba("tex_roof", arr)


def gen_seats_image(accent_rgb=(0.18, 0.65, 0.42)):
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.11, 0.14, 0.18]

    rng = np.random.default_rng(101)
    # Seat rows
    for y in range(0, h, 24):
        arr[y + 3:y + 15, :, 0] = accent_rgb[0] * 0.72
        arr[y + 3:y + 15, :, 1] = accent_rgb[1] * 0.72
        arr[y + 3:y + 15, :, 2] = accent_rgb[2] * 0.72
        arr[y + 16:y + 22, :, :3] = [0.08, 0.10, 0.13]
        # Subtle seat-by-seat spectators / dots
        for x in range(4, w - 4, 10):
            r = rng.random()
            if r < 0.58:
                c_pick = [0.85, 0.88, 0.92] if r < 0.25 else ([0.95, 0.76, 0.22] if r < 0.36 else [accent_rgb[0] * 1.15, accent_rgb[1] * 1.15, accent_rgb[2] * 1.15])
                arr[y + 4:y + 12, x:x + 5, :3] = np.clip(c_pick, 0.0, 1.0)

    # Vertical concrete staircases with yellow safety edges
    for ax in (84, 256, 428):
        arr[:, ax - 10:ax + 10, :3] = [0.36, 0.40, 0.45]
        arr[:, ax - 11:ax - 9, :3] = [0.90, 0.72, 0.25]
        arr[:, ax + 9:ax + 11, :3] = [0.90, 0.72, 0.25]

    return make_image_from_rgba("tex_seats", arr)


def gen_plaza_image():
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.12, 0.15, 0.19]
    step = 32
    for y in range(0, h, step):
        for x in range(0, w, step):
            mult = 1.05 if ((x // step + y // step) % 2 == 0) else 0.94
            arr[y + 1:y + step - 1, x + 1:x + step - 1, :3] *= mult
    return make_image_from_rgba("tex_plaza", arr)


def gen_scoreboard_image():
    w, h = 256, 96
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.05, 0.08, 0.12]
    # Border accent
    arr[:4, :, :3] = [0.18, 0.80, 0.44]
    arr[-4:, :, :3] = [0.18, 0.80, 0.44]
    arr[:, :4, :3] = [0.18, 0.80, 0.44]
    arr[:, -4:, :3] = [0.18, 0.80, 0.44]
    # Stylized LED scoreboard bars (HOME / SCORE / AWAY)
    arr[24:46, 24:82, :3] = [0.22, 0.74, 0.97]
    arr[20:50, 98:158, :3] = [0.96, 0.97, 0.98]
    arr[24:46, 174:232, :3] = [0.96, 0.62, 0.08]
    arr[64:76, 48:208, :3] = [0.95, 0.72, 0.14]
    return make_image_from_rgba("tex_scoreboard", arr)


# ==========================================================================
# Material & Mesh Helpers
# ==========================================================================
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, base_color=(0.5, 0.5, 0.5, 1.0), metallic=0.0, roughness=0.6,
                 emission_color=None, emission_strength=0.0, alpha=1.0, coat=0.0,
                 image=None, uv_scale=(1.0, 1.0)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 0.99:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "BLEND"
    if coat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    if emission_color is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = emission_color
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if image is not None:
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = image
        if uv_scale != (1.0, 1.0):
            tc = nt.nodes.new("ShaderNodeTexCoord")
            mp = nt.nodes.new("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
            nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
            nt.links.new(mp.outputs["Vector"], tex_node.inputs["Vector"])
        if base_color != (1.0, 1.0, 1.0, 1.0):
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 0.85
            mix.inputs["B"].default_value = base_color
            nt.links.new(tex_node.outputs["Color"], mix.inputs["A"])
            nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def create_obj_from_bmesh(name, bm, mat, location=(0, 0, 0), rotation=(0, 0, 0), smooth=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    if mat is not None:
        obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def add_box(name, sx, sy, sz, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    # Box projection UVs
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = (co.x / max(sx, 0.01) + 0.5), (co.y / max(sy, 0.01) + 0.5)
            elif ax >= ay:
                u, v = (co.y / max(sy, 0.01) + 0.5), (co.z / max(sz, 0.01) + 0.5)
            else:
                u, v = (co.x / max(sx, 0.01) + 0.5), (co.z / max(sz, 0.01) + 0.5)
            loop[uv_layer].uv = (u, v)
    return create_obj_from_bmesh(name, bm, mat, loc, rot)


def add_cylinder(name, r1, r2, depth, segs=24, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            ang = math.atan2(co.y, co.x) / (2.0 * math.pi) + 0.5
            v = co.z / max(depth, 0.01) + 0.5
            loop[uv_layer].uv = (ang, v)
    return create_obj_from_bmesh(name, bm, mat, loc, rot, smooth=smooth)


def add_tube_between(name, p1, p2, r1, r2=None, segs=8, mat=None):
    if r2 is None:
        r2 = r1
    v1 = Vector(p1)
    v2 = Vector(p2)
    diff = v2 - v1
    length = diff.length
    if length < 1e-4:
        return None
    mid = (v1 + v2) * 0.5
    q = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    return add_cylinder(name, r1, r2, length, segs=segs, loc=mid, rot=q.to_euler(), mat=mat, smooth=True)


def add_plane_uv(name, sx, sy, loc=(0, 0, 0), rot=(0, 0, 0), mat=None):
    bm = bmesh.new()
    v0 = bm.verts.new((-sx / 2, -sy / 2, 0))
    v1 = bm.verts.new((sx / 2, -sy / 2, 0))
    v2 = bm.verts.new((sx / 2, sy / 2, 0))
    v3 = bm.verts.new((-sx / 2, sy / 2, 0))
    f = bm.faces.new((v0, v1, v2, v3))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for loop, uv in zip(f.loops, uvs):
        loop[uv_layer].uv = uv
    return create_obj_from_bmesh(name, bm, mat, loc, rot)


# ==========================================================================
# Architectural Building Blocks
# ==========================================================================
def build_common_pitch_and_base(mats, cfg):
    """Blender uses Z-up; glTF exporter converts to Y-up automatically."""
    is_bowl = cfg["style"] == "bowl"
    plaza_w = 44.0 if is_bowl else 40.0
    plaza_d = 35.0 if is_bowl else 32.0

    # 1. Architectural diorama plinth & plaza
    if is_bowl:
        add_cylinder("Plinth", 24.0, 23.4, 1.0, segs=56, loc=(0, 0, -0.55), mat=mats["plinth"], smooth=True)
        add_cylinder("Plaza", 23.0, 23.0, 0.16, segs=56, loc=(0, 0, -0.02), mat=mats["plaza"], smooth=True)
    else:
        add_box("Plinth", plaza_w + 1.2, plaza_d + 1.2, 1.0, loc=(0, 0, -0.55), mat=mats["plinth"], bevel=0.12)
        add_box("Plaza", plaza_w, plaza_d, 0.16, loc=(0, 0, -0.02), mat=mats["plaza"], bevel=0.04)

    # Entrance approach walkways
    add_box("Walkway_Main", 5.2, 5.4, 0.06, loc=(0, -plaza_d / 2 + 2.7, 0.08), mat=mats["walkway"])
    add_box("Walkway_Back", 5.2, 5.4, 0.06, loc=(0, plaza_d / 2 - 2.7, 0.08), mat=mats["walkway"])

    # Pitch apron & high-res turf plane (16 x 11)
    pitch_w, pitch_d = 16.0, 11.0
    add_box("Pitch_Apron", 19.6, 14.2, 0.14, loc=(0, 0, 0.05), mat=mats["apron"])
    add_plane_uv("Pitch_Turf", pitch_w, pitch_d, loc=(0, 0, 0.14), mat=mats["pitch"])

    # Goals + semi-transparent nets
    for side in (-1, 1):
        gx = side * (pitch_w / 2 - 0.72)
        add_tube_between(f"Goal_Bar_{side}", (gx, -1.12, 0.98), (gx, 1.12, 0.98), 0.055, segs=8, mat=mats["white"])
        for gy in (-1.1, 1.1):
            add_tube_between(f"Goal_Post_{side}_{gy}", (gx, gy, 0.14), (gx, gy, 0.98), 0.055, segs=8, mat=mats["white"])
        add_box(f"Goal_Net_{side}", 0.62, 2.18, 0.84, loc=(gx + side * 0.32, 0, 0.56), mat=mats["net"])

    # Team dugouts & corner flags
    for bx in (-2.5, 2.5):
        add_box(f"Dugout_{bx}", 2.2, 0.58, 0.48, loc=(bx, -(pitch_d / 2 + 0.55), 0.36), mat=mats["glass"], bevel=0.04)

    for sx in (-1, 1):
        for sy in (-1, 1):
            fx = sx * (pitch_w / 2 - 0.78)
            fy = sy * (pitch_d / 2 - 0.65)
            add_cylinder(f"FlagPole_{sx}_{sy}", 0.025, 0.025, 0.58, segs=6, loc=(fx, fy, 0.42), mat=mats["white"])
            add_box(f"Flag_{sx}_{sy}", 0.18, 0.03, 0.12, loc=(fx + sx * 0.08, fy, 0.64), mat=mats["trim"])

    # 4-side glowing LED pitch boards
    add_box("LED_South", 14.8, 0.14, 0.28, loc=(0, -(pitch_d / 2 + 0.92), 0.26), mat=mats["led"])
    add_box("LED_North", 14.8, 0.14, 0.28, loc=(0, (pitch_d / 2 + 0.92), 0.26), mat=mats["led"])
    add_box("LED_West", 0.14, 9.6, 0.28, loc=(-(pitch_w / 2 + 0.68), 0, 0.26), mat=mats["led"])
    add_box("LED_East", 0.14, 9.6, 0.28, loc=((pitch_w / 2 + 0.68), 0, 0.26), mat=mats["led"])

    # Street lamps & trees around concourse
    lamp_n = cfg.get("street_lamps", 10)
    rx = 20.8 if is_bowl else plaza_w / 2 - 2.1
    ry = 18.8 if is_bowl else plaza_d / 2 - 2.1
    for i in range(lamp_n):
        ang = (i / lamp_n) * math.tau + 0.22
        lx, ly = math.cos(ang) * rx, math.sin(ang) * ry
        add_cylinder(f"LampPost_{i}", 0.075, 0.05, 2.25, segs=6, loc=(lx, ly, 1.15), mat=mats["dark_steel"])
        add_cylinder(f"LampBulb_{i}", 0.16, 0.16, 0.22, segs=8, loc=(lx, ly, 2.32), mat=mats["lamp"])

    tree_n = cfg.get("trees", 6)
    for i in range(tree_n):
        ang = (i / tree_n) * math.tau + 0.52
        tx, ty = math.cos(ang) * (rx - 0.9), math.sin(ang) * (ry - 0.9)
        add_cylinder(f"TreeTrunk_{i}", 0.16, 0.11, 0.95, segs=6, loc=(tx, ty, 0.50), mat=mats["trunk"])
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.82)
        bmesh.ops.scale(bm, vec=(1.0, 1.0, 1.18), verts=bm.verts)
        create_obj_from_bmesh(f"TreeCrown_{i}", bm, mats["foliage"], location=(tx, ty, 1.52), smooth=False)


def build_rect_stand(name, length, depth, height, tiers, loc_xy, rot_z, mats, cfg, has_roof=True, has_vip=False):
    """Build a single rectilinear stand with stepped seating, structural ribs, truss roof."""
    parent = bpy.data.objects.new(name, None)
    parent.location = (loc_xy[0], loc_xy[1], 0.0)
    parent.rotation_euler = (0.0, 0.0, rot_z)
    bpy.context.collection.objects.link(parent)

    def attach(obj):
        if obj is not None:
            obj.parent = parent
        return obj

    # Outer back wall (facing +Y in local coords; pitch is toward -Y)
    attach(add_box(f"{name}_Wall", length, 0.52, height, loc=(0, depth / 2, height / 2), mat=mats["wall"], bevel=0.04))

    # Structural exterior ribs / brick pilasters
    rib_count = max(4, int(length / 2.4))
    for r in range(rib_count + 1):
        rx = -length / 2 + (r / rib_count) * length
        attach(add_box(f"{name}_Rib_{r}", 0.26, 0.72, height + 0.16, loc=(rx, depth / 2 + 0.08, height / 2), mat=mats["dark_steel"]))

    # Side gable walls
    for sx in (-length / 2, length / 2):
        attach(add_box(f"{name}_Side_{sx}", 0.34, depth, height * 0.88, loc=(sx, 0, height * 0.44), mat=mats["wall"]))

    # Stepped seating tiers (3 steps per tier)
    steps = max(4, tiers * 3)
    step_d = (depth - 0.6) / steps
    step_h = (height - 0.55) / steps
    for s in range(steps):
        z = 0.38 + s * step_h
        y = -depth / 2 + 0.38 + s * step_d
        attach(add_box(f"{name}_Step_{s}", length - 0.52, step_d + 0.10, step_h + 0.14, loc=(0, y, z), mat=mats["seats"]))

    # Tier fascia LED strips for 2+ tiers
    if tiers >= 2:
        for t in range(1, tiers):
            ty = -depth / 2 + (depth * t) / tiers
            tz = (height * t) / tiers
            attach(add_box(f"{name}_Fascia_{t}", length - 0.25, 0.24, 0.24, loc=(0, ty, tz), mat=mats["trim"]))

    # VIP glass skybox
    if has_vip and tiers >= 2:
        attach(add_box(f"{name}_VIP", length * 0.74, 0.82, 0.78, loc=(0, depth / 2 - 0.58, height - 0.84), mat=mats["glass"]))

    # Roof & truss rafters
    if has_roof:
        roof_d = depth * 1.08
        attach(add_box(f"{name}_Roof", length + 0.5, roof_d, 0.22, loc=(0, -0.15, height + 0.30), rot=(-0.07, 0, 0), mat=mats["roof"], bevel=0.03))
        attach(add_box(f"{name}_Trim", length + 0.54, 0.22, 0.18, loc=(0, -roof_d / 2 - 0.15, height + 0.18), mat=mats["trim"]))

        truss_n = max(4, int(length / 2.6))
        for tr in range(truss_n + 1):
            tx = -length / 2 + (tr / truss_n) * length
            attach(add_box(f"{name}_Truss_{tr}", 0.16, roof_d + 0.16, 0.26, loc=(tx, -0.15, height + 0.46), rot=(-0.07, 0, 0), mat=mats["steel"]))

        if cfg.get("roof_led"):
            attach(add_box(f"{name}_RoofLED", length * 0.88, 0.18, 0.14, loc=(0, -roof_d / 2 + 0.28, height + 0.06), mat=mats["lamp"]))


def build_floodlight_tower(name, x, y, height, classic=False, mats=None):
    """Build tapered steel floodlight mast with angled LED lamp bank."""
    add_cylinder(f"{name}_Mast", 0.30 if classic else 0.22, 0.14, height, segs=8, loc=(x, y, height / 2), mat=mats["steel"])
    # Cross braces for classic towers
    if classic:
        for z_frac in (0.35, 0.65, 0.88):
            add_box(f"{name}_Ring_{z_frac}", 0.72, 0.72, 0.12, loc=(x, y, height * z_frac), mat=mats["dark_steel"])
    # Angled floodlight head pointing toward center pitch
    head_pos = Vector((x, y, height))
    aim = (Vector((0, 0, 0.2)) - head_pos).normalized()
    rot_z = math.atan2(aim.y, aim.x) - math.pi / 2
    hw = 2.4 if classic else 1.75
    hh = 1.2 if classic else 0.78
    add_box(f"{name}_HeadFrame", hw + 0.18, 0.28, hh + 0.18, loc=(x, y, height), rot=(-0.45, 0, rot_z), mat=mats["dark_steel"])
    add_box(f"{name}_HeadLamp", hw, 0.14, hh, loc=(x + aim.x * 0.14, y + aim.y * 0.14, height - 0.05), rot=(-0.45, 0, rot_z), mat=mats["lamp"])


def build_scoreboard(name, loc, rot_z, mats):
    parent = bpy.data.objects.new(name, None)
    parent.location = loc
    parent.rotation_euler = (0, 0, rot_z)
    bpy.context.collection.objects.link(parent)
    frame = add_box(f"{name}_Frame", 4.6, 0.34, 1.68, mat=mats["dark_steel"], bevel=0.04)
    frame.parent = parent
    scr_f = add_plane_uv(f"{name}_ScrF", 4.2, 1.38, loc=(0, -0.18, 0), rot=(math.pi / 2, 0, 0), mat=mats["scoreboard"])
    scr_f.parent = parent
    scr_b = add_plane_uv(f"{name}_ScrB", 4.2, 1.38, loc=(0, 0.18, 0), rot=(math.pi / 2, 0, math.pi), mat=mats["scoreboard"])
    scr_b.parent = parent


def build_bowl_stadium(mats, cfg):
    """Build a continuous elliptical multi-tier European bowl stadium using bmesh sweep."""
    segs = 64
    tiers = cfg["tiers"]
    height = cfg["stand_height"]
    depth = cfg["stand_depth"]

    inner_rx, inner_ry = 9.4, 6.8
    outer_rx, outer_ry = inner_rx + depth, inner_ry + depth

    # 1. Stepped bowl seating mesh (continuous elliptical rings)
    steps = tiers * 4
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for s in range(steps):
        t0 = s / steps
        t1 = (s + 1) / steps
        r0x = inner_rx + (outer_rx - inner_rx) * t0
        r0y = inner_ry + (outer_ry - inner_ry) * t0
        r1x = inner_rx + (outer_rx - inner_rx) * t1
        r1y = inner_ry + (outer_ry - inner_ry) * t1
        z0 = 0.36 + (height - 0.6) * t0
        z1 = 0.36 + (height - 0.6) * t1

        ring_in_bot = []
        ring_in_top = []
        ring_out_top = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            ring_in_bot.append(bm.verts.new((r0x * ca, r0y * sa, max(0.15, z0 - 0.22))))
            ring_in_top.append(bm.verts.new((r0x * ca, r0y * sa, z1)))
            ring_out_top.append(bm.verts.new((r1x * ca, r1y * sa, z1)))

        for i in range(segs):
            j = (i + 1) % segs
            u0, u1 = (i / segs) * 14.0, ((i + 1) / segs) * 14.0
            f1 = bm.faces.new((ring_in_bot[i], ring_in_bot[j], ring_in_top[j], ring_in_top[i]))
            f2 = bm.faces.new((ring_in_top[i], ring_in_top[j], ring_out_top[j], ring_out_top[i]))
            for f in (f1, f2):
                for loop, uv in zip(f.loops, [(u0, t0), (u1, t0), (u1, t1), (u0, t1)]):
                    loop[uv_layer].uv = uv
    create_obj_from_bmesh("Bowl_Seating", bm, mats["seats"], smooth=False)

    # 2. Outer glass / architectural facade shell
    bm_wall = bmesh.new()
    uv_w = bm_wall.loops.layers.uv.new("UVMap")
    v_bot_out, v_top_out, v_top_in, v_bot_in = [], [], [], []
    wall_t = 0.45
    for i in range(segs):
        ang = (i / segs) * math.tau
        ca, sa = math.cos(ang), math.sin(ang)
        v_bot_out.append(bm_wall.verts.new(((outer_rx + wall_t) * ca, (outer_ry + wall_t) * sa, 0.0)))
        v_top_out.append(bm_wall.verts.new(((outer_rx + wall_t * 1.15) * ca, (outer_ry + wall_t * 1.15) * sa, height)))
        v_top_in.append(bm_wall.verts.new((outer_rx * ca, outer_ry * sa, height)))
        v_bot_in.append(bm_wall.verts.new((outer_rx * ca, outer_ry * sa, 0.0)))
    for i in range(segs):
        j = (i + 1) % segs
        u0, u1 = (i / segs) * 12.0, ((i + 1) / segs) * 12.0
        for quad in (
            (v_bot_out[i], v_bot_out[j], v_top_out[j], v_top_out[i]),
            (v_top_out[i], v_top_out[j], v_top_in[j], v_top_in[i]),
            (v_top_in[i], v_top_in[j], v_bot_in[j], v_bot_in[i]),
        ):
            f = bm_wall.faces.new(quad)
            for loop, uv in zip(f.loops, [(u0, 0), (u1, 0), (u1, 1), (u0, 1)]):
                loop[uv_w].uv = uv
    create_obj_from_bmesh("Bowl_Facade", bm_wall, mats["glass"], smooth=True)

    # 3. Exterior vertical steel louvers & horizontal glowing concourse rings
    louver_n = 32
    for i in range(louver_n):
        ang = (i / louver_n) * math.tau
        ca, sa = math.cos(ang), math.sin(ang)
        px = (outer_rx + 0.56) * ca
        py = (outer_ry + 0.56) * sa
        add_box(f"Facade_Fin_{i}", 0.24, 0.58, height + 0.35, loc=(px, py, height / 2 + 0.1), rot=(0, 0, ang), mat=mats["dark_steel"])

    # Horizontal illuminated tier ribbons around the exterior
    for t in range(1, tiers + 1):
        z_ring = (height * t) / (tiers + 0.35)
        bm_r = bmesh.new()
        r_pts = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            r_pts.append((
                bm_r.verts.new(((outer_rx + 0.68) * ca, (outer_ry + 0.68) * sa, z_ring - 0.10)),
                bm_r.verts.new(((outer_rx + 0.68) * ca, (outer_ry + 0.68) * sa, z_ring + 0.10)),
                bm_r.verts.new(((outer_rx + 0.42) * ca, (outer_ry + 0.42) * sa, z_ring + 0.10)),
                bm_r.verts.new(((outer_rx + 0.42) * ca, (outer_ry + 0.42) * sa, z_ring - 0.10)),
            ))
        for i in range(segs):
            j = (i + 1) % segs
            bm_r.faces.new((r_pts[i][0], r_pts[j][0], r_pts[j][1], r_pts[i][1]))
            bm_r.faces.new((r_pts[i][1], r_pts[j][1], r_pts[j][2], r_pts[i][2]))
        create_obj_from_bmesh(f"Facade_Ribbon_{t}", bm_r, mats["trim"], smooth=True)

    # 4. Cantilevered ring roof + radial steel truss ribs + inner LED lighting ring
    roof_in_rx = inner_rx - (0.6 if cfg.get("mega_roof") else 0.15)
    roof_in_ry = inner_ry - (0.5 if cfg.get("mega_roof") else 0.15)
    roof_out_rx = outer_rx + 1.1
    roof_out_ry = outer_ry + 1.1

    bm_rf = bmesh.new()
    uv_rf = bm_rf.loops.layers.uv.new("UVMap")
    ri_b, ri_t, ro_t, ro_b = [], [], [], []
    z_in = height + 0.65
    z_out = height + 0.12
    thick = 0.28 if cfg.get("mega_roof") else 0.20
    for i in range(segs):
        ang = (i / segs) * math.tau
        ca, sa = math.cos(ang), math.sin(ang)
        ri_b.append(bm_rf.verts.new((roof_in_rx * ca, roof_in_ry * sa, z_in - thick)))
        ri_t.append(bm_rf.verts.new((roof_in_rx * ca, roof_in_ry * sa, z_in)))
        ro_t.append(bm_rf.verts.new((roof_out_rx * ca, roof_out_ry * sa, z_out)))
        ro_b.append(bm_rf.verts.new((roof_out_rx * ca, roof_out_ry * sa, z_out - thick)))
    for i in range(segs):
        j = (i + 1) % segs
        u0, u1 = (i / segs) * 16.0, ((i + 1) / segs) * 16.0
        for quad in (
            (ri_t[i], ri_t[j], ro_t[j], ro_t[i]),
            (ro_b[i], ro_b[j], ri_b[j], ri_b[i]),
            (ri_b[i], ri_b[j], ri_t[j], ri_t[i]),
            (ro_t[i], ro_t[j], ro_b[j], ro_b[i]),
        ):
            f = bm_rf.faces.new(quad)
            for loop, uv in zip(f.loops, [(u0, 0), (u1, 0), (u1, 1), (u0, 1)]):
                loop[uv_rf].uv = uv
    create_obj_from_bmesh("Bowl_Roof", bm_rf, mats["roof"], smooth=True)

    # Radial steel truss ribs on top of the ring roof
    for i in range(24):
        ang = (i / 24) * math.tau
        ca, sa = math.cos(ang), math.sin(ang)
        p_in = (roof_in_rx * ca, roof_in_ry * sa, z_in + 0.12)
        p_out = (roof_out_rx * ca, roof_out_ry * sa, z_out + 0.12)
        add_tube_between(f"Roof_Rib_{i}", p_in, p_out, 0.11, segs=6, mat=mats["steel"])

    # Inner LED ring under the canopy lip
    bm_led = bmesh.new()
    l_pts = []
    for i in range(segs):
        ang = (i / segs) * math.tau
        ca, sa = math.cos(ang), math.sin(ang)
        l_pts.append((
            bm_led.verts.new(((roof_in_rx + 0.25) * ca, (roof_in_ry + 0.25) * sa, z_in - thick - 0.14)),
            bm_led.verts.new(((roof_in_rx + 0.25) * ca, (roof_in_ry + 0.25) * sa, z_in - thick + 0.02)),
            bm_led.verts.new(((roof_in_rx + 0.45) * ca, (roof_in_ry + 0.45) * sa, z_in - thick + 0.02)),
            bm_led.verts.new(((roof_in_rx + 0.45) * ca, (roof_in_ry + 0.45) * sa, z_in - thick - 0.14)),
        ))
    for i in range(segs):
        j = (i + 1) % segs
        bm_led.faces.new((l_pts[i][0], l_pts[j][0], l_pts[j][1], l_pts[i][1]))
        bm_led.faces.new((l_pts[i][3], l_pts[j][3], l_pts[j][0], l_pts[i][0]))
    create_obj_from_bmesh("Roof_LED_Ring", bm_led, mats["lamp"], smooth=True)

    # 5. Signature Sky Arch (sky_arch_dome)
    if cfg.get("arch"):
        arch_segs = 36
        span_x = outer_rx + 1.8
        arch_h = height + 10.2
        base_z = height * 0.42
        tilt_y = 2.6
        pts_top, pts_bot = [], []
        for i in range(arch_segs + 1):
            t = i / arch_segs
            ang = math.pi * t
            x = -math.cos(ang) * span_x
            z_main = base_z + math.sin(ang) * arch_h
            y_off = math.sin(ang) * tilt_y
            pts_top.append((x, y_off, z_main + 0.55))
            pts_bot.append((x, y_off * 0.88, z_main - 0.55))

        for i in range(arch_segs):
            add_tube_between(f"Arch_Top_{i}", pts_top[i], pts_top[i + 1], 0.26, segs=8, mat=mats["steel"])
            add_tube_between(f"Arch_Bot_{i}", pts_bot[i], pts_bot[i + 1], 0.22, segs=8, mat=mats["steel"])
            # Diagonal truss bracing
            add_tube_between(f"Arch_Brace_{i}", pts_bot[i], pts_top[i + 1], 0.09, segs=6, mat=mats["steel"])
            # Suspension cables down to the roof ring
            if i % 3 == 0 and 3 <= i <= arch_segs - 3:
                cx = pts_bot[i][0]
                frac = max(-0.92, min(0.92, cx / roof_in_rx))
                cy = math.sqrt(max(0.05, 1.0 - frac * frac)) * roof_in_ry
                add_tube_between(f"Arch_Cable_N_{i}", pts_bot[i], (cx * 0.92, cy, z_in), 0.045, segs=5, mat=mats["steel"])
                add_tube_between(f"Arch_Cable_S_{i}", pts_bot[i], (cx * 0.92, -cy, z_in), 0.045, segs=5, mat=mats["steel"])

    # 6. Signature Mega Masts & Tension Cables (grand_cathedral)
    if cfg.get("masts"):
        mast_h = height + 6.2
        for idx, ang_deg in enumerate((38, 142, 218, 322)):
            ang = math.radians(ang_deg)
            mx = (outer_rx + 1.5) * math.cos(ang)
            my = (outer_ry + 1.5) * math.sin(ang)
            add_cylinder(f"MegaMast_{idx}", 0.42, 0.16, mast_h, segs=10, loc=(mx, my, mast_h / 2), mat=mats["steel"])
            top_pt = (mx, my, mast_h - 0.4)
            for delta in (-0.38, -0.14, 0.14, 0.38):
                a2 = ang + delta
                tx = roof_in_rx * math.cos(a2)
                ty = roof_in_ry * math.sin(a2)
                add_tube_between(f"MastCable_{idx}_{delta}", top_pt, (tx, ty, z_in), 0.048, segs=5, mat=mats["steel"])

    # 7. Dual suspended scoreboards inside the bowl
    build_scoreboard("Scoreboard_W", (-(inner_rx + 0.6), 0, height - 0.3), -math.pi / 2, mats)
    build_scoreboard("Scoreboard_E", ((inner_rx + 0.6), 0, height - 0.3), math.pi / 2, mats)


def build_rectilinear_stadium(mats, cfg):
    pitch_w, pitch_d = 16.0, 11.0
    h = cfg["stand_height"]
    d = cfg["stand_depth"]
    tiers = cfg["tiers"]
    off_y = pitch_d / 2 + 1.15 + d / 2
    off_x = pitch_w / 2 + 1.15 + d / 2

    sides = cfg["sides"]
    roof_mode = cfg["roof"]

    if sides.get("main"):
        build_rect_stand("Stand_Main", 16.6, d, h, tiers, (0, -off_y), math.pi, mats, cfg,
                         has_roof=(roof_mode in ("small_main", "gable_sides", "flat_all", "truss_all", "canopy_trim")),
                         has_vip=True)
    if sides.get("back"):
        build_rect_stand("Stand_Back", 16.6, d, h, tiers, (0, off_y), 0.0, mats, cfg,
                         has_roof=(roof_mode in ("gable_sides", "flat_all", "truss_all", "canopy_trim")),
                         has_vip=False)
    else:
        # Grass bank for community_park + small clubhouse
        add_box("Grass_Bank", 15.8, 2.6, 0.85, loc=(0, pitch_d / 2 + 2.3, 0.42), mat=mats["foliage"], bevel=0.18)
        add_box("Clubhouse", 5.2, 2.8, 2.1, loc=(-11.5, -(pitch_d / 2 + 2.6), 1.05), mat=mats["wall"], bevel=0.05)
        add_box("Clubhouse_Roof", 5.6, 3.2, 0.22, loc=(-11.5, -(pitch_d / 2 + 2.6), 2.18), mat=mats["roof"])

    if sides.get("left"):
        build_rect_stand("Stand_West", 11.6, d * 0.92, h * 0.94, tiers, (-off_x, 0), math.pi / 2, mats, cfg,
                         has_roof=(roof_mode in ("flat_all", "truss_all", "canopy_trim")))
    if sides.get("right"):
        build_rect_stand("Stand_East", 11.6, d * 0.92, h * 0.94, tiers, (off_x, 0), -math.pi / 2, mats, cfg,
                         has_roof=(roof_mode in ("flat_all", "truss_all", "canopy_trim")))

    # Corners (pillars or enclosed fortress corners)
    corners = cfg.get("corners", "none")
    if corners in ("pillars", "closed"):
        cs = d * (0.94 if corners == "closed" else 0.78)
        ch = h * (0.96 if corners == "closed" else 0.90)
        for sx in (-1, 1):
            for sy in (-1, 1):
                cx = sx * (off_x - 0.25)
                cy = sy * (off_y - 0.25)
                add_box(f"Corner_{sx}_{sy}", cs, cs, ch, loc=(cx, cy, ch / 2), mat=mats["wall"], bevel=0.08)
                if corners == "closed":
                    add_box(f"CornerCap_{sx}_{sy}", cs + 0.45, cs + 0.45, 0.24, loc=(cx, cy, ch + 0.22), mat=mats["roof"])
                    add_box(f"CornerTrim_{sx}_{sy}", cs + 0.48, cs + 0.48, 0.12, loc=(cx, cy, ch + 0.08), mat=mats["trim"])

    # Floodlight towers
    fl = cfg.get("floodlights", "poles")
    if fl in ("poles", "towers", "classic_towers"):
        th = 11.5 if fl == "classic_towers" else (9.0 if fl == "towers" else 6.8)
        tx_off, ty_off = pitch_w / 2 + 2.2, pitch_d / 2 + 2.2
        for sx in (-1, 1):
            for sy in (-1, 1):
                build_floodlight_tower(f"Tower_{sx}_{sy}", sx * tx_off, sy * ty_off, th, classic=(fl == "classic_towers"), mats=mats)

    # Scoreboards
    sb = cfg.get("scoreboard", 0)
    if sb == 1:
        build_scoreboard("Scoreboard_N", (0, pitch_d / 2 + d + 0.65, h + 1.35), 0.0, mats)
    elif sb >= 2:
        build_scoreboard("Scoreboard_W", (-(pitch_w / 2 + d + 0.55), 0, h + 1.35), -math.pi / 2, mats)
        build_scoreboard("Scoreboard_E", ((pitch_w / 2 + d + 0.55), 0, h + 1.35), math.pi / 2, mats)


# ==========================================================================
# Stadium Presets (8 Tiers)
# ==========================================================================
STADIUM_SPECS = [
    {
        "id": "community_park",
        "style": "rect",
        "tiers": 1,
        "stand_height": 1.8,
        "stand_depth": 2.4,
        "sides": {"main": True, "back": False, "left": False, "right": False},
        "corners": "none",
        "roof": "small_main",
        "wall_style": "concrete",
        "wall_color": (0.34, 0.39, 0.45, 1.0),
        "roof_color": (0.44, 0.50, 0.56, 1.0),
        "accent_rgb": (0.18, 0.72, 0.44),
        "floodlights": "poles",
        "scoreboard": 0,
        "trees": 12,
        "street_lamps": 6,
    },
    {
        "id": "borough_ground",
        "style": "rect",
        "tiers": 1,
        "stand_height": 2.4,
        "stand_depth": 3.0,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "corners": "none",
        "roof": "gable_sides",
        "wall_style": "concrete",
        "wall_color": (0.29, 0.35, 0.41, 1.0),
        "roof_color": (0.48, 0.54, 0.61, 1.0),
        "accent_rgb": (0.20, 0.66, 0.86),
        "floodlights": "towers",
        "scoreboard": 1,
        "trees": 8,
        "street_lamps": 8,
    },
    {
        "id": "county_arena",
        "style": "rect",
        "tiers": 1,
        "stand_height": 2.9,
        "stand_depth": 3.5,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "corners": "none",
        "roof": "flat_all",
        "wall_style": "concrete",
        "wall_color": (0.27, 0.34, 0.42, 1.0),
        "roof_color": (0.56, 0.63, 0.70, 1.0),
        "accent_rgb": (0.22, 0.75, 0.48),
        "floodlights": "towers",
        "scoreboard": 1,
        "trees": 6,
        "street_lamps": 10,
    },
    {
        "id": "heritage_ground",
        "style": "rect",
        "tiers": 2,
        "stand_height": 4.0,
        "stand_depth": 4.2,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "corners": "pillars",
        "roof": "truss_all",
        "wall_style": "brick",
        "wall_color": (0.86, 0.65, 0.58, 1.0),
        "roof_color": (0.52, 0.58, 0.65, 1.0),
        "accent_rgb": (0.76, 0.22, 0.24),
        "floodlights": "classic_towers",
        "scoreboard": 1,
        "trees": 4,
        "street_lamps": 10,
    },
    {
        "id": "compact_fortress",
        "style": "rect",
        "tiers": 2,
        "stand_height": 4.6,
        "stand_depth": 4.1,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "corners": "closed",
        "roof": "canopy_trim",
        "wall_style": "concrete",
        "wall_color": (0.22, 0.28, 0.35, 1.0),
        "roof_color": (0.42, 0.50, 0.58, 1.0),
        "accent_rgb": (0.18, 0.80, 0.44),
        "floodlights": "roof_led",
        "roof_led": True,
        "scoreboard": 2,
        "trees": 4,
        "street_lamps": 12,
    },
    {
        "id": "modern_bowl",
        "style": "bowl",
        "tiers": 2,
        "stand_height": 4.9,
        "stand_depth": 4.8,
        "wall_style": "glass",
        "wall_color": (0.24, 0.34, 0.46, 1.0),
        "roof_color": (0.74, 0.80, 0.86, 1.0),
        "accent_rgb": (0.22, 0.72, 0.94),
        "trees": 6,
        "street_lamps": 12,
    },
    {
        "id": "sky_arch_dome",
        "style": "bowl",
        "tiers": 2,
        "stand_height": 5.3,
        "stand_depth": 5.1,
        "wall_style": "glass",
        "wall_color": (0.22, 0.33, 0.46, 1.0),
        "roof_color": (0.82, 0.87, 0.92, 1.0),
        "accent_rgb": (0.18, 0.78, 0.50),
        "arch": True,
        "trees": 6,
        "street_lamps": 14,
    },
    {
        "id": "grand_cathedral",
        "style": "bowl",
        "tiers": 3,
        "stand_height": 6.4,
        "stand_depth": 5.9,
        "wall_style": "glass",
        "wall_color": (0.20, 0.30, 0.42, 1.0),
        "roof_color": (0.86, 0.90, 0.94, 1.0),
        "accent_rgb": (0.94, 0.68, 0.14),
        "masts": True,
        "mega_roof": True,
        "trees": 8,
        "street_lamps": 16,
    },
]


def build_and_export(spec):
    clear_scene()
    sid = spec["id"]
    accent = spec["accent_rgb"]
    accent4 = (accent[0], accent[1], accent[2], 1.0)

    img_pitch = gen_pitch_image()
    img_brick = gen_brick_image() if spec.get("wall_style") == "brick" else None
    img_concrete = gen_concrete_image()
    img_roof = gen_roof_image()
    img_seats = gen_seats_image(accent)
    img_plaza = gen_plaza_image()
    img_sb = gen_scoreboard_image()

    mats = {
        "plinth": make_pbr_mat("Mat_Plinth", (0.07, 0.09, 0.12, 1.0), metallic=0.22, roughness=0.72),
        "plaza": make_pbr_mat("Mat_Plaza", (0.85, 0.88, 0.92, 1.0), metallic=0.06, roughness=0.86, image=img_plaza, uv_scale=(4.0, 4.0)),
        "walkway": make_pbr_mat("Mat_Walkway", (0.18, 0.22, 0.27, 1.0), metallic=0.05, roughness=0.85),
        "apron": make_pbr_mat("Mat_Apron", (0.11, 0.16, 0.21, 1.0), metallic=0.05, roughness=0.88),
        "pitch": make_pbr_mat("Mat_Pitch", (1.0, 1.0, 1.0, 1.0), metallic=0.02, roughness=0.92, image=img_pitch),
        "white": make_pbr_mat("Mat_White", (0.95, 0.97, 0.98, 1.0), metallic=0.35, roughness=0.32),
        "net": make_pbr_mat("Mat_Net", (0.90, 0.94, 0.97, 1.0), metallic=0.0, roughness=0.90, alpha=0.32),
        "wall": make_pbr_mat(
            "Mat_Wall",
            spec["wall_color"],
            metallic=0.05 if spec.get("wall_style") == "brick" else 0.16,
            roughness=0.88 if spec.get("wall_style") == "brick" else 0.72,
            image=img_brick if spec.get("wall_style") == "brick" else img_concrete,
            uv_scale=(3.0, 1.5),
        ),
        "roof": make_pbr_mat("Mat_Roof", spec["roof_color"], metallic=0.52, roughness=0.42, image=img_roof, uv_scale=(3.0, 2.0)),
        "seats": make_pbr_mat("Mat_Seats", (1.0, 1.0, 1.0, 1.0), metallic=0.06, roughness=0.78, image=img_seats),
        "glass": make_pbr_mat(
            "Mat_Glass",
            (0.46, 0.74, 0.92, 1.0),
            metallic=0.20,
            roughness=0.14,
            emission_color=(0.12, 0.28, 0.45, 1.0),
            emission_strength=0.45,
            alpha=0.82,
            coat=0.85,
        ),
        "steel": make_pbr_mat("Mat_Steel", (0.74, 0.79, 0.84, 1.0), metallic=0.82, roughness=0.30),
        "dark_steel": make_pbr_mat("Mat_DarkSteel", (0.22, 0.27, 0.32, 1.0), metallic=0.68, roughness=0.42),
        "trim": make_pbr_mat("Mat_Trim", accent4, metallic=0.35, roughness=0.35, emission_color=accent4, emission_strength=0.45),
        "led": make_pbr_mat("Mat_LED", accent4, metallic=0.10, roughness=0.35, emission_color=accent4, emission_strength=1.15),
        "lamp": make_pbr_mat("Mat_Lamp", (1.0, 0.96, 0.85, 1.0), metallic=0.10, roughness=0.20, emission_color=(1.0, 0.86, 0.52, 1.0), emission_strength=2.6),
        "scoreboard": make_pbr_mat("Mat_Scoreboard", (1.0, 1.0, 1.0, 1.0), metallic=0.10, roughness=0.30, emission_color=(0.8, 0.9, 1.0, 1.0), emission_strength=0.25, image=img_sb),
        "trunk": make_pbr_mat("Mat_Trunk", (0.35, 0.25, 0.18, 1.0), metallic=0.0, roughness=0.92),
        "foliage": make_pbr_mat("Mat_Foliage", (0.14, 0.38, 0.22, 1.0), metallic=0.0, roughness=0.86),
    }

    build_common_pitch_and_base(mats, spec)
    if spec["style"] == "bowl":
        build_bowl_stadium(mats, spec)
    else:
        build_rectilinear_stadium(mats, spec)

    out_path = OUT_DIR / f"{sid}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=False,
        export_animations=False,
    )
    size_kb = out_path.stat().st_size / 1024.0
    print(f"EXPORTED: {out_path.name} ({size_kb:.1f} KB)")


def main():
    for spec in STADIUM_SPECS:
        build_and_export(spec)
    print("ALL_8_STADIUM_GLBS_DONE")


if __name__ == "__main__":
    main()
