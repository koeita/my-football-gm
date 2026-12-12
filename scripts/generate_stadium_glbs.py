"""
Blender 5.x CLI script to procedurally generate 8 night-mode architectural
stadium diorama .glb models aligned with the game's dark UI palette,
dynamic club colors (Mat_Trim / Mat_LED / Mat_Seats / Mat_Secondary),
and each stadium preset's illustrated architecture.

Run:
  blender --background --python scripts/generate_stadium_glbs.py
"""

import math
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector
import numpy as np

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT_DIR / "assets" / "models" / "stadiums"
OUT_DIR.mkdir(parents=True, exist_ok=True)


# ==========================================================================
# Superellipse Math Helper
# ==========================================================================
def superellipse_pt(ang: float, rx: float, ry: float, power: float = 2.2):
    ca = math.cos(ang)
    sa = math.sin(ang)
    exp = 2.0 / power
    x = math.copysign(abs(ca) ** exp, ca) * rx
    y = math.copysign(abs(sa) ** exp, sa) * ry
    return x, y


# ==========================================================================
# Procedural PBR Textures (Dark-UI Unified Palette)
# ==========================================================================
def make_image_from_rgba(name: str, rgba: np.ndarray):
    h, w, _ = rgba.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    flipped = np.flipud(rgba).astype(np.float32)
    img.pixels.foreach_set(flipped.ravel())
    img.pack()
    return img


def gen_pitch_image():
    w, h = 1024, 712
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0

    xs = np.arange(w)
    ys = np.arange(h)
    stripe_idx = (xs * 18) // w
    even = (stripe_idx % 2 == 0)[None, :]
    # Rich emerald turf matching #2ecc71 accent under night floodlights
    arr[..., 0] = np.where(even, 0.14, 0.11)
    arr[..., 1] = np.where(even, 0.50, 0.42)
    arr[..., 2] = np.where(even, 0.21, 0.17)

    y_band = ((ys * 12) // h) % 2 == 0
    arr[y_band, :, :3] *= 1.025

    rng = np.random.default_rng(42)
    noise = rng.uniform(-0.014, 0.014, size=(h, w, 1)).astype(np.float32)
    arr[..., :3] = np.clip(arr[..., :3] + noise, 0.0, 1.0)

    pad_x, pad_y = 54, 44
    fw, fh = w - pad_x * 2, h - pad_y * 2
    mid_y = h // 2
    yy, xx = np.ogrid[:h, :w]

    line_col = np.array([0.95, 0.98, 0.96], dtype=np.float32)

    def hline(y0, x0, x1, t=5):
        arr[max(0, int(y0 - t // 2)):min(h, int(y0 + (t + 1) // 2)),
            max(0, int(x0)):min(w, int(x1)), :3] = line_col

    def vline(x0, y0, y1, t=5):
        arr[max(0, int(y0)):min(h, int(y1)),
            max(0, int(x0 - t // 2)):min(w, int(x0 + (t + 1) // 2)), :3] = line_col

    def rect(x0, y0, rw, rh, t=5):
        hline(y0, x0, x0 + rw, t)
        hline(y0 + rh, x0, x0 + rw, t)
        vline(x0, y0, y0 + rh, t)
        vline(x0 + rw, y0, y0 + rh, t)

    def circle(cx, cy, r, t=5, mask_fn=None):
        dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        m = np.abs(dist - r) <= (t * 0.52)
        if mask_fn is not None:
            m = m & mask_fn()
        arr[m, :3] = line_col

    def dot(cx, cy, r=6):
        arr[(xx - cx) ** 2 + (yy - cy) ** 2 <= r ** 2, :3] = line_col

    rect(pad_x, pad_y, fw, fh, 5)
    vline(w // 2, pad_y, pad_y + fh, 5)
    circle(w // 2, mid_y, 82, 5)
    dot(w // 2, mid_y, 6)

    pen_w, pen_h = 144, 330
    goal_w, goal_h = 52, 154
    rect(pad_x, mid_y - pen_h // 2, pen_w, pen_h, 5)
    rect(pad_x, mid_y - goal_h // 2, goal_w, goal_h, 5)
    rect(pad_x + fw - pen_w, mid_y - pen_h // 2, pen_w, pen_h, 5)
    rect(pad_x + fw - goal_w, mid_y - goal_h // 2, goal_w, goal_h, 5)

    dot(pad_x + 104, mid_y, 5)
    dot(pad_x + fw - 104, mid_y, 5)
    circle(pad_x + 104, mid_y, 68, 5, lambda: xx > pad_x + pen_w)
    circle(pad_x + fw - 104, mid_y, 68, 5, lambda: xx < pad_x + fw - pen_w)

    cr = 18
    circle(pad_x, pad_y, cr, 4, lambda: (xx >= pad_x) & (yy >= pad_y))
    circle(pad_x + fw, pad_y, cr, 4, lambda: (xx <= pad_x + fw) & (yy >= pad_y))
    circle(pad_x + fw, pad_y + fh, cr, 4, lambda: (xx <= pad_x + fw) & (yy <= pad_y + fh))
    circle(pad_x, pad_y + fh, cr, 4, lambda: (xx >= pad_x) & (yy <= pad_y + fh))

    return make_image_from_rgba("tex_pitch", arr)


def gen_brick_image():
    """Deep historic English red brick with subtle stone arched window lintels."""
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.22, 0.19, 0.17]

    rows, cols = 24, 12
    bh, bw = h // rows, w // cols
    palette = [
        (0.48, 0.20, 0.15),
        (0.42, 0.17, 0.13),
        (0.54, 0.23, 0.17),
        (0.39, 0.16, 0.12),
        (0.45, 0.19, 0.14),
    ]
    for r in range(rows):
        off = (bw // 2) if (r % 2 == 1) else 0
        y0, y1 = r * bh + 2, (r + 1) * bh - 2
        for c in range(-1, cols + 1):
            x0 = max(0, c * bw + off + 2)
            x1 = min(w, (c + 1) * bw + off - 2)
            if x1 > x0:
                arr[y0:y1, x0:x1, :3] = palette[(r * 7 + c * 3) % len(palette)]

    # Classic warm-lit arched heritage windows along middle band
    for cx in (85, 256, 427):
        arr[170:320, cx - 32:cx + 32, :3] = [0.85, 0.65, 0.34]
        arr[164:174, cx - 38:cx + 38, :3] = [0.62, 0.59, 0.54]  # stone lintel
        arr[318:328, cx - 38:cx + 38, :3] = [0.62, 0.59, 0.54]  # stone sill
        arr[170:320, cx - 2:cx + 2, :3] = [0.22, 0.19, 0.17]
        arr[240:246, cx - 32:cx + 32, :3] = [0.22, 0.19, 0.17]

    return make_image_from_rgba("tex_brick", arr)


def gen_facade_glass_image():
    """Dark sleek architectural curtain wall with warm amber interior concourse lighting."""
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0

    # Deep slate-navy glass
    arr[..., :3] = [0.10, 0.14, 0.19]

    # Warm amber interior concourse bands (#f39c12 tone)
    for y0, y1, intensity in [(48, 148, 0.88), (210, 315, 0.82), (372, 462, 0.72)]:
        for y in range(y0, y1):
            t = 1.0 - abs((y - (y0 + y1) / 2) / ((y1 - y0) / 2))
            g = (0.38 + 0.62 * t) * intensity
            arr[y, :, 0] = 0.10 * (1 - g) + 0.92 * g
            arr[y, :, 1] = 0.14 * (1 - g) + 0.62 * g
            arr[y, :, 2] = 0.19 * (1 - g) + 0.22 * g

    # Dark gunmetal window mullions
    for x in range(0, w, 32):
        arr[:, max(0, x - 2):min(w, x + 2), :3] = [0.26, 0.31, 0.38]
    for y in (0, 170, 340, 508):
        arr[max(0, y - 7):min(h, y + 7), :, :3] = [0.30, 0.36, 0.43]

    return make_image_from_rgba("tex_facade_glass", arr)


def gen_concrete_image():
    """Dark architectural concrete panels matching dark UI."""
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.24, 0.29, 0.35]

    rng = np.random.default_rng(7)
    arr[..., :3] += rng.uniform(-0.015, 0.015, size=(h, w, 1)).astype(np.float32)

    for x in range(0, w, 64):
        arr[:, max(0, x - 1):min(w, x + 2), :3] *= 0.62
        arr[:, x + 4:min(w, x + 60), :3] *= (1.04 if (x // 64) % 2 == 0 else 0.95)
    for y in range(0, h, 128):
        arr[max(0, y - 1):min(h, y + 2), :, :3] *= 0.62

    arr[..., :3] = np.clip(arr[..., :3], 0.0, 1.0)
    return make_image_from_rgba("tex_concrete", arr)


def gen_roof_metal_image():
    """Sleek dark-slate metallic roof panels with structural ribs (not whitewashed)."""
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.44, 0.50, 0.57]

    for x in range(0, w, 24):
        arr[:, x:x + 2, :3] = [0.26, 0.31, 0.37]
        arr[:, x + 2:x + 11, :3] *= 1.08
        arr[:, x + 12:x + 22, :3] *= 0.92
    for y in range(0, h, 128):
        arr[max(0, y - 2):min(h, y + 2), :, :3] = [0.28, 0.33, 0.39]

    arr[..., :3] = np.clip(arr[..., :3], 0.0, 1.0)
    return make_image_from_rgba("tex_roof", arr)


def gen_seats_neutral_image():
    """
    Neutral luminance seating rows + crisp staircases designed to be dynamically
    tinted by the player's club primaryColor in stadium-3d.js.
    """
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.16, 0.18, 0.21]

    rng = np.random.default_rng(101)
    for y in range(0, h, 20):
        # Seat row (neutral bright-enough base so primaryColor tint reads richly)
        arr[y + 3:y + 13, :, :3] = [0.62, 0.64, 0.68]
        # Riser shadow
        arr[y + 14:y + 19, :, :3] = [0.12, 0.13, 0.15]
        # Subtle spectator/seat variation
        for x in range(4, w - 4, 12):
            r = rng.random()
            if r < 0.32:
                arr[y + 4:y + 11, x:x + 5, :3] = [0.88, 0.90, 0.93]
            elif r < 0.55:
                arr[y + 4:y + 11, x:x + 5, :3] = [0.42, 0.44, 0.48]

    # Concrete staircases with subtle warm safety stripes
    for ax in (64, 192, 320, 448):
        arr[:, ax - 8:ax + 8, :3] = [0.34, 0.36, 0.40]
        arr[:, ax - 9:ax - 7, :3] = [0.78, 0.72, 0.52]
        arr[:, ax + 7:ax + 9, :3] = [0.78, 0.72, 0.52]

    return make_image_from_rgba("tex_seats", arr)


def gen_diorama_plaza_image(park_mode=False):
    """Dark-UI unified concourse base: dark slate tiles + perimeter road, or lush park ground."""
    w, h = 1024, 1024
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0

    if park_mode:
        # Community park: natural deep night-park grass & gravel paths
        arr[..., :3] = [0.12, 0.22, 0.14]
        rng = np.random.default_rng(21)
        arr[..., :3] += rng.uniform(-0.015, 0.015, size=(h, w, 1)).astype(np.float32)
        # Main entrance gravel/asphalt access lane
        arr[720:960, 380:644, :3] = [0.18, 0.20, 0.23]
        arr[44:980, 44:92, :3] = [0.16, 0.18, 0.21]
        arr[..., :3] = np.clip(arr[..., :3], 0.0, 1.0)
        return make_image_from_rgba("tex_plaza_park", arr)

    # Dark slate stone concourse matching #13181d UI
    arr[..., :3] = [0.16, 0.20, 0.24]
    step = 32
    for y in range(0, h, step):
        for x in range(0, w, step):
            mult = 1.05 if ((x // step + y // step) % 2 == 0) else 0.94
            arr[y + 1:y + step - 1, x + 1:x + step - 1, :3] *= mult

    # Outer dark asphalt road loop
    road_outer = 44
    road_inner = 128
    asphalt = [0.09, 0.11, 0.14]
    arr[road_outer:road_inner, road_outer:w - road_outer, :3] = asphalt
    arr[h - road_inner:h - road_outer, road_outer:w - road_outer, :3] = asphalt
    arr[road_outer:h - road_outer, road_outer:road_inner, :3] = asphalt
    arr[road_outer:h - road_outer, w - road_inner:w - road_outer, :3] = asphalt

    # Subtle lane markings
    mid_r = (road_outer + road_inner) // 2
    lane = [0.42, 0.46, 0.52]
    for pos in range(road_inner + 16, w - road_inner - 16, 44):
        arr[mid_r - 2:mid_r + 2, pos:pos + 22, :3] = lane
        arr[h - mid_r - 2:h - mid_r + 2, pos:pos + 22, :3] = lane
        arr[pos:pos + 22, mid_r - 2:mid_r + 2, :3] = lane
        arr[pos:pos + 22, w - mid_r - 2:w - mid_r + 2, :3] = lane

    # Deep green corner garden beds
    lawn = [0.11, 0.22, 0.14]
    for (x0, x1, y0, y1) in [
        (144, 286, 144, 246),
        (w - 286, w - 144, 144, 246),
        (144, 286, h - 246, h - 144),
        (w - 286, w - 144, h - 246, h - 144),
    ]:
        arr[y0:y1, x0:x1, :3] = lawn

    return make_image_from_rgba("tex_plaza", arr)


def gen_scoreboard_image():
    w, h = 256, 96
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.05, 0.08, 0.12]
    arr[:4, :, :3] = [0.18, 0.80, 0.44]
    arr[-4:, :, :3] = [0.18, 0.80, 0.44]
    arr[:, :4, :3] = [0.18, 0.80, 0.44]
    arr[:, -4:, :3] = [0.18, 0.80, 0.44]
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
                 image=None, emission_image=None, uv_scale=(1.0, 1.0)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 0.99 and hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    if coat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    if emission_color is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = emission_color
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    def attach_tex(img_data, target_input, tint=None):
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = img_data
        if uv_scale != (1.0, 1.0):
            tc = nt.nodes.new("ShaderNodeTexCoord")
            mp = nt.nodes.new("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
            nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
            nt.links.new(mp.outputs["Vector"], tex_node.inputs["Vector"])
        if tint is not None and tint != (1.0, 1.0, 1.0, 1.0):
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 0.85
            mix.inputs["B"].default_value = tint
            nt.links.new(tex_node.outputs["Color"], mix.inputs["A"])
            nt.links.new(mix.outputs["Result"], target_input)
        else:
            nt.links.new(tex_node.outputs["Color"], target_input)

    if image is not None:
        attach_tex(image, bsdf.inputs["Base Color"], tint=base_color)
    if emission_image is not None and emission_strength > 0.0:
        attach_tex(emission_image, bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength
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
            ang = math.atan2(co.y, co.x) / math.tau + 0.5
            v = co.z / max(depth, 0.01) + 0.5
            loop[uv_layer].uv = (ang, v)
    return create_obj_from_bmesh(name, bm, mat, loc, rot, smooth=smooth)


def add_tube_between(name, p1, p2, r1, r2=None, segs=8, mat=None):
    if r2 is None:
        r2 = r1
    v1, v2 = Vector(p1), Vector(p2)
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
    for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv_layer].uv = uv
    return create_obj_from_bmesh(name, bm, mat, loc, rot)


def add_gable_pediment(name, width, depth, ridge_h, loc, rot_z, mat):
    """Triangular heritage pediment roof cap (for heritage_ground)."""
    bm = bmesh.new()
    hw, hd = width / 2.0, depth / 2.0
    v_fl = bm.verts.new((-hw, -hd, 0))
    v_fr = bm.verts.new((hw, -hd, 0))
    v_ft = bm.verts.new((0, -hd, ridge_h))
    v_bl = bm.verts.new((-hw, hd, 0))
    v_br = bm.verts.new((hw, hd, 0))
    v_bt = bm.verts.new((0, hd, ridge_h))
    bm.faces.new((v_fl, v_fr, v_ft))
    bm.faces.new((v_br, v_bl, v_bt))
    bm.faces.new((v_fl, v_ft, v_bt, v_bl))
    bm.faces.new((v_fr, v_br, v_bt, v_ft))
    bm.faces.new((v_fl, v_bl, v_br, v_fr))
    return create_obj_from_bmesh(name, bm, mat, location=loc, rotation=(0, 0, rot_z))


def add_tree_cluster(name_prefix, cx, cy, mats, rng):
    scale = float(rng.uniform(0.85, 1.30))
    add_cylinder(f"{name_prefix}_Trunk", 0.13 * scale, 0.08 * scale, 0.85 * scale, segs=6,
                 loc=(cx, cy, 0.44 * scale), mat=mats["trunk"])
    bm = bmesh.new()
    offsets = [(0, 0, 0.24), (0.36, 0.16, -0.05), (-0.32, -0.20, -0.08)]
    radii = [0.74, 0.52, 0.48]
    for (ox, oy, oz), rad in zip(offsets, radii):
        ret = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rad * scale)
        bmesh.ops.translate(bm, verts=ret["verts"], vec=(ox * scale, oy * scale, oz * scale))
    create_obj_from_bmesh(f"{name_prefix}_Canopy", bm, mats["foliage"], location=(cx, cy, 1.22 * scale), smooth=True)


# ==========================================================================
# Common Diorama Base, Pitch & Landscape
# ==========================================================================
def build_common_diorama_base(mats, cfg):
    plaza_w = 46.0 if cfg["style"] == "bowl" else 42.0
    plaza_d = 38.0 if cfg["style"] == "bowl" else 34.0

    # Unified dark architectural plinth with subtle club-color rim
    add_box("Plinth", plaza_w + 1.4, plaza_d + 1.4, 1.35, loc=(0, 0, -0.72), mat=mats["plinth"], bevel=0.14)
    add_box("Plinth_Rim", plaza_w + 1.54, plaza_d + 1.54, 0.14, loc=(0, 0, -0.10), mat=mats["plinth_edge"])
    add_plane_uv("Plaza_Surface", plaza_w, plaza_d, loc=(0, 0, 0.02), mat=mats["plaza"])

    # Pitch apron & crisp emerald turf
    pitch_w, pitch_d = 16.0, 11.0
    add_box("Pitch_Apron", 19.6, 14.2, 0.14, loc=(0, 0, 0.06), mat=mats["apron"])
    add_plane_uv("Pitch_Turf", pitch_w, pitch_d, loc=(0, 0, 0.15), mat=mats["pitch"])

    # Goals + translucent nets
    for side in (-1, 1):
        gx = side * (pitch_w / 2 - 0.72)
        add_tube_between(f"Goal_Bar_{side}", (gx, -1.12, 0.98), (gx, 1.12, 0.98), 0.055, segs=8, mat=mats["white"])
        for gy in (-1.1, 1.1):
            add_tube_between(f"Goal_Post_{side}_{gy}", (gx, gy, 0.15), (gx, gy, 0.98), 0.055, segs=8, mat=mats["white"])
        add_box(f"Goal_Net_{side}", 0.62, 2.18, 0.83, loc=(gx + side * 0.32, 0, 0.56), mat=mats["net"])

    # Dugouts & corner flags (secondary club color on flags)
    for bx in (-2.5, 2.5):
        add_box(f"Dugout_{bx}", 2.2, 0.58, 0.48, loc=(bx, -(pitch_d / 2 + 0.55), 0.36), mat=mats["glass"], bevel=0.04)

    for sx in (-1, 1):
        for sy in (-1, 1):
            fx = sx * (pitch_w / 2 - 0.78)
            fy = sy * (pitch_d / 2 - 0.65)
            add_cylinder(f"FlagPole_{sx}_{sy}", 0.025, 0.025, 0.58, segs=6, loc=(fx, fy, 0.43), mat=mats["white"])
            add_box(f"Flag_{sx}_{sy}", 0.18, 0.03, 0.12, loc=(fx + sx * 0.08, fy, 0.65), mat=mats["secondary"])

    # 4-side club-color LED pitch boards
    add_box("LED_South", 14.8, 0.14, 0.28, loc=(0, -(pitch_d / 2 + 0.92), 0.27), mat=mats["led"])
    add_box("LED_North", 14.8, 0.14, 0.28, loc=(0, (pitch_d / 2 + 0.92), 0.27), mat=mats["led"])
    add_box("LED_West", 0.14, 9.6, 0.28, loc=(-(pitch_w / 2 + 0.68), 0, 0.27), mat=mats["led"])
    add_box("LED_East", 0.14, 9.6, 0.28, loc=((pitch_w / 2 + 0.68), 0, 0.27), mat=mats["led"])

    # Corner landscaped tree clusters
    rng = np.random.default_rng(abs(hash(cfg["id"])) % (2**31))
    corner_zones = [
        (-(plaza_w * 0.36), -(plaza_d * 0.34)),
        ((plaza_w * 0.36), -(plaza_d * 0.34)),
        (-(plaza_w * 0.36), (plaza_d * 0.34)),
        ((plaza_w * 0.36), (plaza_d * 0.34)),
    ]
    trees_per_corner = max(2, cfg.get("trees", 12) // 4)
    idx = 0
    for zx, zy in corner_zones:
        for _ in range(trees_per_corner):
            ox = float(rng.uniform(-2.6, 2.6))
            oy = float(rng.uniform(-2.0, 2.0))
            add_tree_cluster(f"Tree_{idx}", zx + ox, zy + oy, mats, rng)
            idx += 1

    # Perimeter warm amber street lamps
    lamp_n = cfg.get("street_lamps", 10)
    rx = plaza_w * 0.42
    ry = plaza_d * 0.41
    for i in range(lamp_n):
        ang = (i / lamp_n) * math.tau + 0.18
        lx, ly = superellipse_pt(ang, rx, ry, 5.0)
        add_cylinder(f"LampPost_{i}", 0.065, 0.045, 2.1, segs=6, loc=(lx, ly, 1.07), mat=mats["dark_steel"])
        add_cylinder(f"LampBulb_{i}", 0.14, 0.14, 0.18, segs=8, loc=(lx, ly, 2.16), mat=mats["warm_glow"])


# ==========================================================================
# Oval / Bowl Stadium Builder (modern_bowl / sky_arch_dome / grand_cathedral)
# ==========================================================================
def build_bowl_stadium(mats, cfg):
    segs = 72
    power = cfg.get("bowl_power", 2.2)
    tiers = cfg["tiers"]
    height = cfg["stand_height"]
    depth = cfg["stand_depth"]

    inner_rx, inner_ry = 9.5, 6.9
    outer_rx, outer_ry = inner_rx + depth, inner_ry + depth

    # 1. Stepped seating bowl (explicitly separated tiers for 2-tier and 3-tier clarity)
    steps_per_tier = 4
    total_steps = tiers * steps_per_tier
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for s in range(total_steps):
        tier_idx = s // steps_per_tier
        t0 = s / total_steps
        t1 = (s + 1) / total_steps
        # Slight horizontal setback between tiers so 3-tier mega bowl reads unmistakably
        setback = tier_idx * 0.25
        r0x = inner_rx + (outer_rx - inner_rx) * t0 + setback * 0.35
        r0y = inner_ry + (outer_ry - inner_ry) * t0 + setback * 0.35
        r1x = inner_rx + (outer_rx - inner_rx) * t1 + setback * 0.35
        r1y = inner_ry + (outer_ry - inner_ry) * t1 + setback * 0.35
        z0 = 0.36 + (height - 0.55) * t0
        z1 = 0.36 + (height - 0.55) * t1

        ring_in_bot, ring_in_top, ring_out_top = [], [], []
        for i in range(segs):
            ang = (i / segs) * math.tau
            x0, y0 = superellipse_pt(ang, r0x, r0y, power)
            x1, y1 = superellipse_pt(ang, r1x, r1y, power)
            ring_in_bot.append(bm.verts.new((x0, y0, max(0.15, z0 - 0.24))))
            ring_in_top.append(bm.verts.new((x0, y0, z1)))
            ring_out_top.append(bm.verts.new((x1, y1, z1)))

        for i in range(segs):
            j = (i + 1) % segs
            u0, u1 = (i / segs) * 16.0, ((i + 1) / segs) * 16.0
            f1 = bm.faces.new((ring_in_bot[i], ring_in_bot[j], ring_in_top[j], ring_in_top[i]))
            f2 = bm.faces.new((ring_in_top[i], ring_in_top[j], ring_out_top[j], ring_out_top[i]))
            for f in (f1, f2):
                for loop, uv in zip(f.loops, [(u0, t0), (u1, t0), (u1, t1), (u0, t1)]):
                    loop[uv_layer].uv = uv
    create_obj_from_bmesh("Bowl_Seating", bm, mats["seats"], smooth=False)

    # Clear tier balcony ribbons + VIP glass gallery band inside the bowl
    for t in range(1, tiers):
        frac = t / tiers
        rx = inner_rx + (outer_rx - inner_rx) * frac
        ry = inner_ry + (outer_ry - inner_ry) * frac
        zt = 0.36 + (height - 0.55) * frac
        bm_v = bmesh.new()
        pts = []
        band_h = 0.34 if cfg.get("vip_band") else 0.18
        for i in range(segs):
            ang = (i / segs) * math.tau
            x, y = superellipse_pt(ang, rx - 0.08, ry - 0.08, power)
            pts.append((bm_v.verts.new((x, y, zt - band_h)), bm_v.verts.new((x, y, zt + band_h))))
        for i in range(segs):
            j = (i + 1) % segs
            bm_v.faces.new((pts[i][0], pts[j][0], pts[j][1], pts[i][1]))
        band_mat = mats["facade_glass"] if cfg.get("vip_band") else mats["trim"]
        create_obj_from_bmesh(f"Bowl_Tier_Band_{t}", bm_v, band_mat, smooth=True)

    # 2. Warm-lit glazed curtain wall facade (wide concourse for modern_bowl)
    facade_extra = 1.05 if cfg.get("wide_concourse") else 0.58
    bm_wall = bmesh.new()
    uv_w = bm_wall.loops.layers.uv.new("UVMap")
    v_bot_out, v_top_out, v_top_in, v_bot_in = [], [], [], []
    for i in range(segs):
        ang = (i / segs) * math.tau
        xo, yo = superellipse_pt(ang, outer_rx + facade_extra, outer_ry + facade_extra, power)
        xot, yot = superellipse_pt(ang, outer_rx + facade_extra + 0.22, outer_ry + facade_extra + 0.22, power)
        xi, yi = superellipse_pt(ang, outer_rx, outer_ry, power)
        v_bot_out.append(bm_wall.verts.new((xo, yo, 0.02)))
        v_top_out.append(bm_wall.verts.new((xot, yot, height)))
        v_top_in.append(bm_wall.verts.new((xi, yi, height)))
        v_bot_in.append(bm_wall.verts.new((xi, yi, 0.02)))
    for i in range(segs):
        j = (i + 1) % segs
        u0, u1 = (i / segs) * 14.0, ((i + 1) / segs) * 14.0
        for quad in (
            (v_bot_out[i], v_bot_out[j], v_top_out[j], v_top_out[i]),
            (v_top_out[i], v_top_out[j], v_top_in[j], v_top_in[i]),
            (v_top_in[i], v_top_in[j], v_bot_in[j], v_bot_in[i]),
        ):
            f = bm_wall.faces.new(quad)
            for loop, uv in zip(f.loops, [(u0, 0), (u1, 0), (u1, 1), (u0, 1)]):
                loop[uv_w].uv = uv
    create_obj_from_bmesh("Bowl_Facade", bm_wall, mats["facade_glass"], smooth=True)

    # 3. Sleek metallic exoskeleton fins + horizontal concourse rings & club-color ribbon
    fin_n = 36
    for i in range(fin_n):
        ang = (i / fin_n) * math.tau
        xb, yb = superellipse_pt(ang, outer_rx + facade_extra + 0.12, outer_ry + facade_extra + 0.12, power)
        xt, yt = superellipse_pt(ang, outer_rx + facade_extra + 0.45, outer_ry + facade_extra + 0.45, power)
        add_tube_between(f"ExoFin_{i}", (xb, yb, 0.05), (xt, yt, height + 0.20), 0.13, 0.10, segs=6, mat=mats["steel"])

    ring_fracs = (0.34, 0.68, 0.98) if tiers >= 3 else (0.48, 0.98)
    for k, z_frac in enumerate(ring_fracs):
        z_r = height * z_frac
        r_pad = facade_extra + 0.16 + 0.26 * z_frac
        bm_r = bmesh.new()
        r_pts = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            x1, y1 = superellipse_pt(ang, outer_rx + r_pad + 0.18, outer_ry + r_pad + 0.18, power)
            x2, y2 = superellipse_pt(ang, outer_rx + r_pad - 0.12, outer_ry + r_pad - 0.12, power)
            r_pts.append((
                bm_r.verts.new((x1, y1, z_r - 0.11)),
                bm_r.verts.new((x1, y1, z_r + 0.11)),
                bm_r.verts.new((x2, y2, z_r + 0.11)),
                bm_r.verts.new((x2, y2, z_r - 0.11)),
            ))
        for i in range(segs):
            j = (i + 1) % segs
            bm_r.faces.new((r_pts[i][0], r_pts[j][0], r_pts[j][1], r_pts[i][1]))
            bm_r.faces.new((r_pts[i][1], r_pts[j][1], r_pts[j][2], r_pts[i][2]))
        ring_mat = mats["trim"] if k == len(ring_fracs) - 1 else mats["dark_steel"]
        create_obj_from_bmesh(f"Facade_Deck_{k}", bm_r, ring_mat, smooth=True)

    # 4. Metallic slate ring roof + inner translucent visor + radial steel trusses + LED ring
    roof_in_rx = inner_rx - (0.85 if cfg.get("mega_roof") else 0.35)
    roof_in_ry = inner_ry - (0.65 if cfg.get("mega_roof") else 0.30)
    roof_mid_rx = inner_rx + 1.25
    roof_mid_ry = inner_ry + 1.05
    roof_out_rx = outer_rx + facade_extra + 0.95
    roof_out_ry = outer_ry + facade_extra + 0.95

    z_in = height + 0.72
    z_out = height + 0.16
    thick = 0.26 if cfg.get("mega_roof") else 0.18

    bm_rf = bmesh.new()
    uv_rf = bm_rf.loops.layers.uv.new("UVMap")
    ri_b, ri_t, ro_t, ro_b = [], [], [], []
    for i in range(segs):
        ang = (i / segs) * math.tau
        xm, ym = superellipse_pt(ang, roof_mid_rx, roof_mid_ry, power)
        xo, yo = superellipse_pt(ang, roof_out_rx, roof_out_ry, power)
        zm = z_in - (z_in - z_out) * 0.22
        ri_b.append(bm_rf.verts.new((xm, ym, zm - thick)))
        ri_t.append(bm_rf.verts.new((xm, ym, zm)))
        ro_t.append(bm_rf.verts.new((xo, yo, z_out)))
        ro_b.append(bm_rf.verts.new((xo, yo, z_out - thick)))
    for i in range(segs):
        j = (i + 1) % segs
        u0, u1 = (i / segs) * 18.0, ((i + 1) / segs) * 18.0
        for quad in (
            (ri_t[i], ri_t[j], ro_t[j], ro_t[i]),
            (ro_b[i], ro_b[j], ri_b[j], ri_b[i]),
            (ro_t[i], ro_t[j], ro_b[j], ro_b[i]),
        ):
            f = bm_rf.faces.new(quad)
            for loop, uv in zip(f.loops, [(u0, 0), (u1, 0), (u1, 1), (u0, 1)]):
                loop[uv_rf].uv = uv
    create_obj_from_bmesh("Bowl_Roof_Outer", bm_rf, mats["roof"], smooth=True)

    # Inner translucent skylight visor
    bm_vis = bmesh.new()
    vi_t, vm_t = [], []
    for i in range(segs):
        ang = (i / segs) * math.tau
        xi, yi = superellipse_pt(ang, roof_in_rx, roof_in_ry, power)
        xm, ym = superellipse_pt(ang, roof_mid_rx, roof_mid_ry, power)
        zm = z_in - (z_in - z_out) * 0.22
        vi_t.append(bm_vis.verts.new((xi, yi, z_in)))
        vm_t.append(bm_vis.verts.new((xm, ym, zm)))
    for i in range(segs):
        j = (i + 1) % segs
        bm_vis.faces.new((vi_t[i], vi_t[j], vm_t[j], vm_t[i]))
    create_obj_from_bmesh("Bowl_Roof_Skylight", bm_vis, mats["glass_visor"], smooth=True)

    # Radial steel truss ribs
    truss_n = 32
    for i in range(truss_n):
        ang = (i / truss_n) * math.tau
        xi, yi = superellipse_pt(ang, roof_in_rx, roof_in_ry, power)
        xo, yo = superellipse_pt(ang, roof_out_rx, roof_out_ry, power)
        add_tube_between(f"RoofTruss_{i}", (xi, yi, z_in + 0.14), (xo, yo, z_out + 0.16), 0.10, segs=6, mat=mats["steel"])

    # Inner warm floodlight LED ring under roof lip
    bm_led = bmesh.new()
    l_pts = []
    for i in range(segs):
        ang = (i / segs) * math.tau
        x1, y1 = superellipse_pt(ang, roof_in_rx + 0.12, roof_in_ry + 0.12, power)
        x2, y2 = superellipse_pt(ang, roof_in_rx + 0.36, roof_in_ry + 0.36, power)
        l_pts.append((
            bm_led.verts.new((x1, y1, z_in - 0.18)),
            bm_led.verts.new((x1, y1, z_in - 0.02)),
            bm_led.verts.new((x2, y2, z_in - 0.02)),
            bm_led.verts.new((x2, y2, z_in - 0.18)),
        ))
    for i in range(segs):
        j = (i + 1) % segs
        bm_led.faces.new((l_pts[i][0], l_pts[j][0], l_pts[j][1], l_pts[i][1]))
        bm_led.faces.new((l_pts[i][3], l_pts[j][3], l_pts[j][0], l_pts[i][0]))
    create_obj_from_bmesh("Roof_LED_Ring", bm_led, mats["lamp"], smooth=True)

    # 5. Signature Steel Lattice Arch (sky_arch_dome)
    if cfg.get("arch"):
        arch_segs = 38
        span_x = outer_rx + 2.4
        arch_h = height + 10.6
        base_z = 0.25
        tilt_y = 3.0
        pts_top, pts_bl, pts_br = [], [], []
        for i in range(arch_segs + 1):
            t = i / arch_segs
            ang = math.pi * t
            x = -math.cos(ang) * span_x
            z_main = base_z + math.sin(ang) * arch_h
            y_off = math.sin(ang) * tilt_y
            spread = 0.56 * (0.45 + 0.55 * math.sin(ang))
            pts_top.append((x, y_off, z_main + 0.72 * math.sin(ang) + 0.25))
            pts_bl.append((x, y_off - spread, z_main - 0.35 * math.sin(ang)))
            pts_br.append((x, y_off + spread, z_main - 0.35 * math.sin(ang)))

        for i in range(arch_segs):
            add_tube_between(f"Arch_Top_{i}", pts_top[i], pts_top[i + 1], 0.22, segs=8, mat=mats["steel"])
            add_tube_between(f"Arch_BL_{i}", pts_bl[i], pts_bl[i + 1], 0.17, segs=8, mat=mats["steel"])
            add_tube_between(f"Arch_BR_{i}", pts_br[i], pts_br[i + 1], 0.17, segs=8, mat=mats["steel"])
            add_tube_between(f"Arch_DiagL_{i}", pts_bl[i], pts_top[i + 1], 0.085, segs=5, mat=mats["steel"])
            add_tube_between(f"Arch_DiagR_{i}", pts_br[i], pts_top[i + 1], 0.085, segs=5, mat=mats["steel"])
            add_tube_between(f"Arch_Cross_{i}", pts_bl[i], pts_br[i], 0.075, segs=5, mat=mats["steel"])
            if i % 2 == 0 and 4 <= i <= arch_segs - 4:
                cx = pts_bl[i][0]
                frac = max(-0.92, min(0.92, cx / roof_in_rx))
                cy = (max(0.04, 1.0 - abs(frac) ** power) ** (1.0 / power)) * roof_in_ry
                add_tube_between(f"Arch_CableN_{i}", pts_br[i], (cx * 0.94, cy, z_in), 0.038, segs=5, mat=mats["steel"])
                add_tube_between(f"Arch_CableS_{i}", pts_bl[i], (cx * 0.94, -cy, z_in), 0.038, segs=5, mat=mats["steel"])

    # 6. Signature Mega Masts & Tension Cables (grand_cathedral)
    if cfg.get("masts"):
        mast_h = height + 7.4
        for idx, ang_deg in enumerate((38, 142, 218, 322)):
            ang = math.radians(ang_deg)
            mx, my = superellipse_pt(ang, outer_rx + 1.9, outer_ry + 1.9, power)
            add_cylinder(f"MegaMast_{idx}", 0.44, 0.14, mast_h, segs=12, loc=(mx, my, mast_h / 2), mat=mats["steel"])
            add_cylinder(f"MegaMastCap_{idx}", 0.24, 0.24, 0.38, segs=10, loc=(mx, my, mast_h + 0.12), mat=mats["lamp"])
            top_pt = (mx, my, mast_h - 0.35)
            for delta in (-0.42, -0.22, -0.05, 0.14, 0.34):
                a2 = ang + delta
                tx, ty = superellipse_pt(a2, roof_in_rx, roof_in_ry, power)
                add_tube_between(f"MastCable_{idx}_{delta}", top_pt, (tx, ty, z_in), 0.042, segs=5, mat=mats["steel"])

    build_scoreboard("Scoreboard_W", (-(inner_rx + 0.55), 0, height - 0.25), -math.pi / 2, mats)
    build_scoreboard("Scoreboard_E", ((inner_rx + 0.55), 0, height - 0.25), math.pi / 2, mats)


# ==========================================================================
# Rectilinear / Classic Stadium Builder (community_park .. compact_fortress)
# ==========================================================================
def build_rect_stand(name, length, depth, height, tiers, loc_xy, rot_z, mats, cfg,
                     has_roof=True, has_vip=False, gable_pediment=False):
    parent = bpy.data.objects.new(name, None)
    parent.location = (loc_xy[0], loc_xy[1], 0.0)
    parent.rotation_euler = (0.0, 0.0, rot_z)
    bpy.context.collection.objects.link(parent)

    def attach(obj):
        if obj is not None:
            obj.parent = parent
        return obj

    # Exterior back wall
    attach(add_box(f"{name}_Wall", length, 0.52, height, loc=(0, depth / 2, height / 2), mat=mats["wall"], bevel=0.04))

    # Structural exterior pilasters / steel ribs
    rib_count = max(4, int(length / 2.4))
    for r in range(rib_count + 1):
        rx = -length / 2 + (r / rib_count) * length
        attach(add_box(f"{name}_Rib_{r}", 0.24, 0.72, height + 0.14, loc=(rx, depth / 2 + 0.08, height / 2), mat=mats["dark_steel"]))

    # Side walls
    for sx in (-length / 2, length / 2):
        attach(add_box(f"{name}_Side_{sx}", 0.34, depth, height * 0.88, loc=(sx, 0, height * 0.44), mat=mats["wall"]))

    # Stepped seating tiers
    steps = max(4, tiers * 3)
    step_d = (depth - 0.58) / steps
    step_h = (height - 0.52) / steps
    for s in range(steps):
        z = 0.36 + s * step_h
        y = -depth / 2 + 0.36 + s * step_d
        attach(add_box(f"{name}_Step_{s}", length - 0.50, step_d + 0.10, step_h + 0.14, loc=(0, y, z), mat=mats["seats"]))

    # Tier fascia ribbon (club color)
    if tiers >= 2:
        for t in range(1, tiers):
            ty = -depth / 2 + (depth * t) / tiers
            tz = (height * t) / tiers
            attach(add_box(f"{name}_Fascia_{t}", length - 0.24, 0.24, 0.24, loc=(0, ty, tz), mat=mats["trim"]))

    # VIP glass skybox on main stand
    if has_vip and tiers >= 2:
        attach(add_box(f"{name}_VIP", length * 0.74, 0.82, 0.82, loc=(0, depth / 2 - 0.58, height - 0.86), mat=mats["facade_glass"]))

    # Roof & truss rafters
    if has_roof:
        roof_d = depth * 1.12
        trim_h = 0.28 if cfg.get("bold_roof_trim") else 0.18
        attach(add_box(f"{name}_Roof", length + 0.55, roof_d, 0.20, loc=(0, -0.18, height + 0.32), rot=(-0.07, 0, 0), mat=mats["roof"], bevel=0.03))
        attach(add_box(f"{name}_Trim", length + 0.58, 0.26, trim_h, loc=(0, -roof_d / 2 - 0.18, height + 0.18), mat=mats["trim"]))

        truss_n = max(4, int(length / 2.5))
        for tr in range(truss_n + 1):
            tx = -length / 2 + (tr / truss_n) * length
            attach(add_box(f"{name}_Truss_{tr}", 0.14, roof_d + 0.18, 0.24, loc=(tx, -0.18, height + 0.48), rot=(-0.07, 0, 0), mat=mats["steel"]))

        if gable_pediment:
            # Classic English heritage triangular pediment gable over center of stand
            attach(add_gable_pediment(f"{name}_Pediment", length * 0.36, roof_d * 0.92, 1.25, (0, -0.15, height + 0.42), 0.0, mats["roof"]))

        if cfg.get("roof_led"):
            attach(add_box(f"{name}_RoofLED", length * 0.88, 0.18, 0.14, loc=(0, -roof_d / 2 + 0.28, height + 0.06), mat=mats["lamp"]))


def build_floodlight_tower(name, x, y, height, classic=False, mats=None):
    add_cylinder(f"{name}_Mast", 0.30 if classic else 0.20, 0.12, height, segs=8, loc=(x, y, height / 2), mat=mats["steel"])
    if classic:
        for z_frac in (0.35, 0.65, 0.88):
            add_box(f"{name}_Ring_{z_frac}", 0.72, 0.72, 0.12, loc=(x, y, height * z_frac), mat=mats["dark_steel"])
    head_pos = Vector((x, y, height))
    aim = (Vector((0, 0, 0.2)) - head_pos).normalized()
    rot_z = math.atan2(aim.y, aim.x) - math.pi / 2
    hw = 2.4 if classic else 1.7
    hh = 1.2 if classic else 0.75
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


def build_rectilinear_stadium(mats, cfg):
    pitch_w, pitch_d = 16.0, 11.0
    h = cfg["stand_height"]
    d = cfg["stand_depth"]
    tiers = cfg["tiers"]
    # Tighter pitch proximity for compact_fortress
    gap = 0.85 if cfg.get("tight_fortress") else 1.15
    off_y = pitch_d / 2 + gap + d / 2
    off_x = pitch_w / 2 + gap + d / 2
    sides = cfg["sides"]
    roof_mode = cfg["roof"]

    if sides.get("main"):
        build_rect_stand("Stand_Main", 16.6, d, h, tiers, (0, -off_y), math.pi, mats, cfg,
                         has_roof=(roof_mode in ("small_main", "all_four")),
                         has_vip=True,
                         gable_pediment=bool(cfg.get("heritage_gable")))
    if sides.get("back"):
        build_rect_stand("Stand_Back", 16.6, d, h, tiers, (0, off_y), 0.0, mats, cfg,
                         has_roof=(roof_mode == "all_four"),
                         has_vip=False,
                         gable_pediment=bool(cfg.get("heritage_gable")))
    else:
        # Community park: low grassy bank + perimeter fence + modest timber/brick clubhouse
        add_box("Grass_Bank", 15.8, 2.5, 0.72, loc=(0, pitch_d / 2 + 2.2, 0.36), mat=mats["foliage"], bevel=0.18)
        add_box("Fence_West", 0.14, 11.2, 0.72, loc=(-(pitch_w / 2 + 1.4), 0, 0.38), mat=mats["dark_steel"])
        add_box("Fence_East", 0.14, 11.2, 0.72, loc=((pitch_w / 2 + 1.4), 0, 0.38), mat=mats["dark_steel"])
        add_box("Clubhouse", 5.2, 2.8, 2.05, loc=(-11.5, -(pitch_d / 2 + 2.6), 1.02), mat=mats["wall"], bevel=0.05)
        add_box("Clubhouse_Roof", 5.6, 3.2, 0.22, loc=(-11.5, -(pitch_d / 2 + 2.6), 2.14), mat=mats["roof"])
        add_box("Clubhouse_Trim", 5.64, 0.18, 0.14, loc=(-11.5, -(pitch_d / 2 + 1.0), 2.04), mat=mats["trim"])

    if sides.get("left"):
        build_rect_stand("Stand_West", 11.6, d * 0.92, h * 0.95, tiers, (-off_x, 0), math.pi / 2, mats, cfg,
                         has_roof=(roof_mode == "all_four"))
    if sides.get("right"):
        build_rect_stand("Stand_East", 11.6, d * 0.92, h * 0.95, tiers, (off_x, 0), -math.pi / 2, mats, cfg,
                         has_roof=(roof_mode == "all_four"))

    # Corners (open for borough/county, brick pillars for heritage, enclosed fortress for compact_fortress)
    corners = cfg.get("corners", "none")
    if corners in ("pillars", "closed"):
        cs = d * (0.98 if corners == "closed" else 0.76)
        ch = h * (0.99 if corners == "closed" else 0.92)
        for sx in (-1, 1):
            for sy in (-1, 1):
                cx = sx * (off_x - 0.22)
                cy = sy * (off_y - 0.22)
                add_box(f"Corner_{sx}_{sy}", cs, cs, ch, loc=(cx, cy, ch / 2), mat=mats["wall"], bevel=0.06)
                if corners == "closed":
                    add_box(f"CornerCap_{sx}_{sy}", cs + 0.50, cs + 0.50, 0.22, loc=(cx, cy, ch + 0.26), mat=mats["roof"])
                    add_box(f"CornerTrim_{sx}_{sy}", cs + 0.56, cs + 0.56, 0.24, loc=(cx, cy, ch + 0.10), mat=mats["trim"])

    fl = cfg.get("floodlights", "poles")
    if fl in ("poles", "towers", "classic_towers"):
        th = 11.6 if fl == "classic_towers" else (9.2 if fl == "towers" else 6.8)
        tx_off, ty_off = pitch_w / 2 + 2.2, pitch_d / 2 + 2.2
        for sx in (-1, 1):
            for sy in (-1, 1):
                build_floodlight_tower(f"Tower_{sx}_{sy}", sx * tx_off, sy * ty_off, th, classic=(fl == "classic_towers"), mats=mats)

    sb = cfg.get("scoreboard", 0)
    if sb == 1:
        build_scoreboard("Scoreboard_N", (0, pitch_d / 2 + d + 0.65, h + 1.35), 0.0, mats)
    elif sb >= 2:
        build_scoreboard("Scoreboard_W", (-(pitch_w / 2 + d + 0.45), 0, h + 1.25), -math.pi / 2, mats)
        build_scoreboard("Scoreboard_E", ((pitch_w / 2 + d + 0.45), 0, h + 1.25), math.pi / 2, mats)


# ==========================================================================
# All 8 Stadium Presets (Aligned to Illustrated Architecture)
# ==========================================================================
STADIUM_SPECS = [
    {
        "id": "community_park",
        "style": "rect",
        "park_base": True,
        "tiers": 1,
        "stand_height": 1.9,
        "stand_depth": 2.4,
        "sides": {"main": True, "back": False, "left": False, "right": False},
        "corners": "none",
        "roof": "small_main",
        "wall_style": "concrete",
        "wall_color": (0.34, 0.39, 0.45, 1.0),
        "roof_color": (0.46, 0.52, 0.58, 1.0),
        "floodlights": "poles",
        "scoreboard": 0,
        "trees": 16,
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
        "roof": "all_four",
        "wall_style": "concrete",
        "wall_color": (0.32, 0.38, 0.44, 1.0),
        "roof_color": (0.48, 0.54, 0.62, 1.0),
        "floodlights": "towers",
        "scoreboard": 1,
        "trees": 10,
        "street_lamps": 8,
    },
    {
        "id": "county_arena",
        "style": "rect",
        "tiers": 1,
        "stand_height": 3.1,
        "stand_depth": 3.6,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "corners": "none",
        "roof": "all_four",
        "wall_style": "concrete",
        "wall_color": (0.30, 0.37, 0.45, 1.0),
        "roof_color": (0.54, 0.61, 0.68, 1.0),
        "floodlights": "towers",
        "scoreboard": 1,
        "trees": 10,
        "street_lamps": 10,
    },
    {
        "id": "heritage_ground",
        "style": "rect",
        "tiers": 2,
        "stand_height": 4.2,
        "stand_depth": 4.2,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "corners": "pillars",
        "roof": "all_four",
        "heritage_gable": True,
        "wall_style": "brick",
        "wall_color": (0.94, 0.78, 0.72, 1.0),
        "roof_color": (0.46, 0.52, 0.59, 1.0),
        "floodlights": "classic_towers",
        "scoreboard": 1,
        "trees": 8,
        "street_lamps": 10,
    },
    {
        "id": "compact_fortress",
        "style": "rect",
        "tiers": 2,
        "stand_height": 5.0,
        "stand_depth": 4.0,
        "tight_fortress": True,
        "bold_roof_trim": True,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "corners": "closed",
        "roof": "all_four",
        "wall_style": "concrete",
        "wall_color": (0.24, 0.30, 0.37, 1.0),
        "roof_color": (0.42, 0.49, 0.57, 1.0),
        "floodlights": "roof_led",
        "roof_led": True,
        "scoreboard": 2,
        "trees": 8,
        "street_lamps": 12,
    },
    {
        "id": "modern_bowl",
        "style": "bowl",
        "bowl_power": 2.15,
        "wide_concourse": True,
        "tiers": 2,
        "stand_height": 4.9,
        "stand_depth": 4.7,
        "roof_color": (0.56, 0.63, 0.70, 1.0),
        "trees": 12,
        "street_lamps": 12,
    },
    {
        "id": "sky_arch_dome",
        "style": "bowl",
        "bowl_power": 2.35,
        "vip_band": True,
        "tiers": 2,
        "stand_height": 5.3,
        "stand_depth": 5.0,
        "roof_color": (0.60, 0.67, 0.75, 1.0),
        "arch": True,
        "trees": 12,
        "street_lamps": 14,
    },
    {
        "id": "grand_cathedral",
        "style": "bowl",
        "bowl_power": 2.65,
        "vip_band": True,
        "tiers": 3,
        "stand_height": 6.8,
        "stand_depth": 6.0,
        "roof_color": (0.62, 0.69, 0.76, 1.0),
        "masts": True,
        "mega_roof": True,
        "trees": 14,
        "street_lamps": 16,
    },
]


def build_and_export(spec):
    clear_scene()
    sid = spec["id"]
    default_primary = (0.18, 0.80, 0.44, 1.0)    # #2ecc71 fallback (overridden dynamically by club primaryColor)
    default_secondary = (0.95, 0.61, 0.07, 1.0)  # #f39c12 fallback (overridden dynamically by club secondaryColor)

    img_pitch = gen_pitch_image()
    img_brick = gen_brick_image() if spec.get("wall_style") == "brick" else None
    img_concrete = gen_concrete_image()
    img_facade_glass = gen_facade_glass_image()
    img_roof = gen_roof_metal_image()
    img_seats = gen_seats_neutral_image()
    img_plaza = gen_diorama_plaza_image(park_mode=bool(spec.get("park_base")))
    img_sb = gen_scoreboard_image()

    mats = {
        "plinth": make_pbr_mat("Mat_Plinth", (0.07, 0.09, 0.12, 1.0), metallic=0.18, roughness=0.74),
        "plinth_edge": make_pbr_mat("Mat_PlinthEdge", default_primary, metallic=0.45, roughness=0.40, emission_color=default_primary, emission_strength=0.28),
        "plaza": make_pbr_mat("Mat_Plaza", (1.0, 1.0, 1.0, 1.0), metallic=0.05, roughness=0.86, image=img_plaza),
        "apron": make_pbr_mat("Mat_Apron", (0.11, 0.15, 0.19, 1.0), metallic=0.05, roughness=0.88),
        "pitch": make_pbr_mat("Mat_Pitch", (1.0, 1.0, 1.0, 1.0), metallic=0.02, roughness=0.88, image=img_pitch),
        "white": make_pbr_mat("Mat_White", (0.92, 0.95, 0.97, 1.0), metallic=0.25, roughness=0.35),
        "net": make_pbr_mat("Mat_Net", (0.86, 0.90, 0.94, 1.0), metallic=0.0, roughness=0.90, alpha=0.30),
        "wall": make_pbr_mat(
            "Mat_Wall",
            spec.get("wall_color", (0.30, 0.36, 0.42, 1.0)),
            metallic=0.05 if spec.get("wall_style") == "brick" else 0.16,
            roughness=0.86 if spec.get("wall_style") == "brick" else 0.68,
            image=img_brick if spec.get("wall_style") == "brick" else img_concrete,
            uv_scale=(3.0, 1.5),
        ),
        "facade_glass": make_pbr_mat(
            "Mat_FacadeGlass",
            (1.0, 1.0, 1.0, 1.0),
            metallic=0.25,
            roughness=0.16,
            coat=0.82,
            image=img_facade_glass,
            emission_image=img_facade_glass,
            emission_strength=0.72,
        ),
        "roof": make_pbr_mat(
            "Mat_Roof",
            spec.get("roof_color", (0.50, 0.56, 0.64, 1.0)),
            metallic=0.48,
            roughness=0.40,
            coat=0.20,
            image=img_roof,
            uv_scale=(3.0, 2.0),
        ),
        "glass_visor": make_pbr_mat(
            "Mat_GlassVisor",
            (0.46, 0.58, 0.70, 1.0),
            metallic=0.18,
            roughness=0.16,
            alpha=0.52,
            coat=0.72,
        ),
        "seats": make_pbr_mat("Mat_Seats", (1.0, 1.0, 1.0, 1.0), metallic=0.05, roughness=0.82, image=img_seats),
        "glass": make_pbr_mat("Mat_Glass", (0.32, 0.48, 0.64, 1.0), metallic=0.20, roughness=0.16, alpha=0.76, coat=0.80),
        "steel": make_pbr_mat("Mat_Steel", (0.54, 0.60, 0.68, 1.0), metallic=0.78, roughness=0.30),
        "dark_steel": make_pbr_mat("Mat_DarkSteel", (0.18, 0.22, 0.28, 1.0), metallic=0.68, roughness=0.42),
        "trim": make_pbr_mat("Mat_Trim", default_primary, metallic=0.38, roughness=0.34, emission_color=default_primary, emission_strength=0.45),
        "secondary": make_pbr_mat("Mat_Secondary", default_secondary, metallic=0.32, roughness=0.36, emission_color=default_secondary, emission_strength=0.32),
        "led": make_pbr_mat("Mat_LED", default_primary, metallic=0.10, roughness=0.35, emission_color=default_primary, emission_strength=1.05),
        "warm_glow": make_pbr_mat("Mat_WarmGlow", (1.0, 0.80, 0.42, 1.0), metallic=0.10, roughness=0.25, emission_color=(0.95, 0.61, 0.07, 1.0), emission_strength=2.1),
        "lamp": make_pbr_mat("Mat_Lamp", (1.0, 0.94, 0.78, 1.0), metallic=0.10, roughness=0.20, emission_color=(1.0, 0.86, 0.54, 1.0), emission_strength=2.6),
        "scoreboard": make_pbr_mat("Mat_Scoreboard", (1.0, 1.0, 1.0, 1.0), metallic=0.10, roughness=0.30, emission_color=(0.8, 0.9, 1.0, 1.0), emission_strength=0.25, image=img_sb),
        "trunk": make_pbr_mat("Mat_Trunk", (0.28, 0.20, 0.14, 1.0), metallic=0.0, roughness=0.92),
        "foliage": make_pbr_mat("Mat_Foliage", (0.11, 0.30, 0.16, 1.0), metallic=0.0, roughness=0.86),
    }

    build_common_diorama_base(mats, spec)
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
