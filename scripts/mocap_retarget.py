#!/usr/bin/env python3
"""
Blender 5.3 headless mocap retargeting engine for soccer_player.glb (19-bone athletic chibi rig).

Supports:
  - FBX (Mixamo / Rokoko / Unity Humanoid / Blender), BVH (CMU / WHAM / 4D-Humans), GLB/GLTF
  - Automatic coordinate & facing normalization (Y-up/Z-up, +Y/-Y/+Z front -> Blender -Y front, +Z up, +X left)
  - Automatic rest-pose T-pose <-> 34-deg A-pose limb alignment (zero shoulder droop or twist bugs)
  - Exact hierarchical world-rotation retargeting with quaternion continuity (no gimbal flips)
  - Automatic height-ratio scaling & In-Place mode ("xy", "y", "none") + soft ground-clamp
  - Automatic L/R mirroring (e.g. kick_r.fbx -> kick_r + kick_l)
  - Optional start/end trim, speed scaling, and cyclic loop-seam smoothing
"""

import json
import math
import os
import re
import bpy
from mathutils import Vector, Matrix, Quaternion

# Canonical topological order matching scripts/generate_player_glb.py
TARGET_BONE_ORDER = [
    "Hips", "Spine", "Chest", "Neck", "Head",
    "Shoulder_L", "UpperArm_L", "ForeArm_L", "Hand_L",
    "Shoulder_R", "UpperArm_R", "ForeArm_R", "Hand_R",
    "Thigh_L", "Shin_L", "Foot_L",
    "Thigh_R", "Shin_R", "Foot_R",
]

# Limb bones that benefit from rest-direction alignment (T-pose <-> A-pose)
ALIGN_REST_BONES = {
    "UpperArm_L", "ForeArm_L", "Hand_L",
    "UpperArm_R", "ForeArm_R", "Hand_R",
    "Thigh_L", "Shin_L",
    "Thigh_R", "Shin_R",
}

# Normalized bone name aliases -> target bone name (priority order per target bone)
BONE_ALIASES = {
    "Hips": [
        "hips", "pelvis", "root", "hip", "mixamorighips", "bip01pelvis", "bip001pelvis",
    ],
    "Spine": [
        "spine", "spine1", "abdomen", "lowerback", "waist", "torso", "bip01spine",
    ],
    "Chest": [
        "spine3", "spine2", "chest", "upperchest", "spine1", "thorax", "upperback", "bip01spine2", "bip01spine1",
    ],
    "Neck": [
        "neck", "neck1", "cervical", "bip01neck",
    ],
    "Head": [
        "head", "skull", "bip01head",
    ],
    "Shoulder_L": [
        "leftshoulder", "shoulderl", "lshoulder", "claviclel", "lclavicle", "leftcollar", "lcollar",
    ],
    "UpperArm_L": [
        "leftarm", "upperarml", "lupperarm", "leftupperarm", "arml", "larm", "lhumerus", "leftshoulderarm",
    ],
    "ForeArm_L": [
        "leftforearm", "forearml", "lforearm", "lowerarml", "llowerarm", "leftlowerarm", "lradius",
    ],
    "Hand_L": [
        "lefthand", "handl", "lhand", "lwrist", "leftwrist",
    ],
    "Shoulder_R": [
        "rightshoulder", "shoulderr", "rshoulder", "clavicler", "rclavicle", "rightcollar", "rcollar",
    ],
    "UpperArm_R": [
        "rightarm", "upperarmr", "rupperarm", "rightupperarm", "armr", "rarm", "rhumerus", "rightshoulderarm",
    ],
    "ForeArm_R": [
        "rightforearm", "forearmr", "rforearm", "lowerarmr", "rlowerarm", "rightlowerarm", "rradius",
    ],
    "Hand_R": [
        "righthand", "handr", "rhand", "rwrist", "rightwrist",
    ],
    "Thigh_L": [
        "leftupleg", "thighl", "lthigh", "leftthigh", "leftupperleg", "uplegl", "lupleg", "lfemur", "lhipjoint",
    ],
    "Shin_L": [
        "leftleg", "shinl", "lshin", "calfl", "lcalf", "leftlowerleg", "lowerlegl", "llowerleg", "ltibia", "leftshin", "leftcalf",
    ],
    "Foot_L": [
        "leftfoot", "footl", "lfoot", "lankle", "leftankle",
    ],
    "Thigh_R": [
        "rightupleg", "thighr", "rthigh", "rightthigh", "rightupperleg", "uplegr", "rupleg", "rfemur", "rhipjoint",
    ],
    "Shin_R": [
        "rightleg", "shinr", "rshin", "calfr", "rcalf", "rightlowerleg", "lowerlegr", "rlowerleg", "rtibia", "rightshin", "rightcalf",
    ],
    "Foot_R": [
        "rightfoot", "footr", "rfoot", "rankle", "rightankle",
    ],
}

MIRROR_MAT = Matrix((
    (-1.0, 0.0, 0.0),
    ( 0.0, 1.0, 0.0),
    ( 0.0, 0.0, 1.0),
))


def _norm_bone_name(raw_name):
    s = raw_name.lower()
    # Strip common rig namespaces like mixamorig:, mixamorig1:, Armature|, etc.
    if ":" in s:
        s = s.split(":")[-1]
    if "|" in s:
        s = s.split("|")[-1]
    s = re.sub(r"^mixamorig\d*", "", s)
    s = re.sub(r"[^a-z0-9]", "", s)
    return s


def map_source_bones(src_arm):
    """Returns dict { target_bone_name: source_bone_name }."""
    norm_to_raw = {}
    for b in src_arm.data.bones:
        k = _norm_bone_name(b.name)
        if k not in norm_to_raw:
            norm_to_raw[k] = b.name

    mapping = {}
    used_src = set()

    # Exact target name match first (if source already uses our naming)
    for tb in TARGET_BONE_ORDER:
        if tb in src_arm.data.bones:
            mapping[tb] = tb
            used_src.add(tb)

    # Alias lookup in priority order
    for tb in TARGET_BONE_ORDER:
        if tb in mapping:
            continue
        for alias in BONE_ALIASES.get(tb, []):
            raw = norm_to_raw.get(alias)
            if raw and raw not in used_src:
                mapping[tb] = raw
                used_src.add(raw)
                break

    # If Spine1 was taken by Spine and Spine2 doesn't exist, allow Chest to share Spine1 only if needed
    if "Chest" not in mapping and "Spine" in mapping:
        for alias in ("spine1", "spine"):
            raw = norm_to_raw.get(alias)
            if raw and raw != mapping["Spine"]:
                mapping["Chest"] = raw
                break

    return mapping


def _import_mocap_armature(filepath):
    ext = os.path.splitext(filepath)[1].lower()
    before_objs = set(bpy.data.objects)
    before_acts = set(bpy.data.actions)

    if ext == ".fbx":
        bpy.ops.import_scene.fbx(
            filepath=filepath,
            use_anim=True,
            ignore_leaf_bones=False,
            automatic_bone_orientation=False,
        )
    elif ext == ".bvh":
        bpy.ops.import_anim.bvh(
            filepath=filepath,
            use_fps_scale=False,
            update_scene_fps=False,
            update_scene_duration=False,
        )
    elif ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=filepath)
    else:
        raise ValueError(f"Unsupported mocap format: {ext}")

    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    new_acts = [a for a in bpy.data.actions if a not in before_acts]

    arms = [o for o in new_objs if o.type == "ARMATURE"]
    if not arms:
        raise RuntimeError(f"No Armature found in mocap file: {filepath}")
    src_arm = arms[0]

    # Choose best action (prefer action attached to src_arm, else longest new action)
    src_act = None
    if src_arm.animation_data and src_arm.animation_data.action:
        src_act = src_arm.animation_data.action
    elif new_acts:
        src_act = max(new_acts, key=lambda a: (a.frame_range[1] - a.frame_range[0]))
        if not src_arm.animation_data:
            src_arm.animation_data_create()
        src_arm.animation_data.action = src_act

    if not src_act:
        raise RuntimeError(f"No Animation Action found in mocap file: {filepath}")

    return src_arm, src_act, new_objs, new_acts


def _compute_source_coord_basis(src_arm, bone_map):
    """
    Computes orthogonal rotation R_coord (3x3) that maps the source armature's
    rest-pose orientation into our target canonical space (+X=Left, -Y=Front, +Z=Up).
    """
    mw = src_arm.matrix_world

    def head_w(tb):
        sb = src_arm.data.bones.get(bone_map[tb])
        return mw @ sb.head_local

    def tail_w(tb):
        sb = src_arm.data.bones.get(bone_map[tb])
        return mw @ sb.tail_local

    # Up vector: Hips -> Chest (or Head)
    if "Hips" in bone_map and ("Head" in bone_map or "Chest" in bone_map):
        top_key = "Head" if "Head" in bone_map else "Chest"
        up_v = (head_w(top_key) - head_w("Hips")).normalized()
    else:
        up_v = Vector((0.0, 0.0, 1.0))

    # Left vector (+X in target): Right -> Left hip/shoulder
    if "Thigh_L" in bone_map and "Thigh_R" in bone_map:
        left_raw = head_w("Thigh_L") - head_w("Thigh_R")
    elif "UpperArm_L" in bone_map and "UpperArm_R" in bone_map:
        left_raw = head_w("UpperArm_L") - head_w("UpperArm_R")
    else:
        left_raw = Vector((1.0, 0.0, 0.0))

    # Gram-Schmidt orthonormalization: X = Left, Z = Up, Y = Back = Up x Left (since Left x Up = Front = -Y)
    left_v = (left_raw - up_v * left_raw.dot(up_v))
    if left_v.length < 1e-5:
        left_v = Vector((1.0, 0.0, 0.0))
    else:
        left_v.normalize()
    back_v = up_v.cross(left_v).normalized()
    # Re-orthogonalize up
    up_v = left_v.cross(back_v).normalized()

    # Check if forward (-back_v) aligns with foot toe direction (prefer real toe child head over dummy FBX tail)
    if "Foot_L" in bone_map:
        sb_fl = src_arm.data.bones[bone_map["Foot_L"]]
        if sb_fl.children:
            foot_dir = (mw @ sb_fl.children[0].head_local) - head_w("Foot_L")
        else:
            foot_dir = tail_w("Foot_L") - head_w("Foot_L")
        foot_horiz = foot_dir - up_v * foot_dir.dot(up_v)
        if foot_horiz.length > 1e-4 and foot_horiz.dot(-back_v) < -0.25:
            # Inverted facing: flip left & back (keep up)
            left_v = -left_v
            back_v = -back_v

    # Columns are source axes expressed in Blender world; transpose maps world -> target canonical
    basis_src = Matrix((
        (left_v.x, back_v.x, up_v.x),
        (left_v.y, back_v.y, up_v.y),
        (left_v.z, back_v.z, up_v.z),
    ))
    return basis_src.transposed()


def _compute_hips_height_scale(src_arm, tgt_arm, bone_map, r_coord):
    mw = src_arm.matrix_world
    if "Hips" not in bone_map:
        return 1.0, Vector((0.0, 0.0, 0.0))

    hips_rest_w = r_coord @ (mw @ src_arm.data.bones[bone_map["Hips"]].head_local)
    min_z = hips_rest_w.z
    for key in ("Foot_L", "Foot_R", "Shin_L", "Shin_R"):
        if key in bone_map:
            sb = src_arm.data.bones[bone_map[key]]
            pts = [sb.head_local] + [c.head_local for c in sb.children]
            if not sb.children:
                pts.append(sb.tail_local)
            for pt in pts:
                pz = (r_coord @ (mw @ pt)).z
                if pz < min_z:
                    min_z = pz
    src_hips_h = max(0.05, hips_rest_w.z - min_z)
    tgt_hips_h = tgt_arm.data.bones["Hips"].head_local.z
    return tgt_hips_h / src_hips_h, hips_rest_w


def _compute_rest_alignments(src_arm, tgt_arm, bone_map, r_coord):
    """
    For limbs whose rest pose differs (e.g. Mixamo/Rokoko T-pose vs our 34-deg A-pose),
    compute shortest-arc alignment rotation Q_align that rotates target rest direction
    onto source rest direction in canonical space.
    Uses anatomical joint-to-child-joint vectors so rigs with arbitrary/inverted FBX bone
    tails (such as Rokoko Studio exports) align accurately.
    """
    mw = src_arm.matrix_world
    mw_rot = mw.to_3x3()
    anatomical_child = {
        "UpperArm_L": "ForeArm_L",
        "ForeArm_L":  "Hand_L",
        "UpperArm_R": "ForeArm_R",
        "ForeArm_R":  "Hand_R",
        "Thigh_L":    "Shin_L",
        "Shin_L":     "Foot_L",
        "Thigh_R":    "Shin_R",
        "Shin_R":     "Foot_R",
    }
    anatomical_parent = {
        "Hand_L": "ForeArm_L",
        "Hand_R": "ForeArm_R",
    }
    alignments = {}
    for tb in TARGET_BONE_ORDER:
        if tb not in ALIGN_REST_BONES or tb not in bone_map:
            alignments[tb] = Matrix.Identity(3)
            continue
        sb = src_arm.data.bones[bone_map[tb]]
        tb_bone = tgt_arm.data.bones[tb]
        child_tb = anatomical_child.get(tb)
        if child_tb and child_tb in bone_map:
            cb = src_arm.data.bones[bone_map[child_tb]]
            src_dir = r_coord @ ((mw @ cb.head_local) - (mw @ sb.head_local))
        elif tb in anatomical_parent and sb.children:
            avg_ch = Vector((0.0, 0.0, 0.0))
            for ch in sb.children:
                avg_ch += (mw @ ch.head_local)
            avg_ch /= len(sb.children)
            src_dir = r_coord @ (avg_ch - (mw @ sb.head_local))
        elif tb in anatomical_parent and anatomical_parent[tb] in bone_map:
            pb = src_arm.data.bones[bone_map[anatomical_parent[tb]]]
            src_dir = r_coord @ ((mw @ sb.head_local) - (mw @ pb.head_local))
        else:
            src_dir = (r_coord @ (mw_rot @ (sb.tail_local - sb.head_local)))
        tgt_dir = (tb_bone.tail_local - tb_bone.head_local)
        if src_dir.length < 1e-5 or tgt_dir.length < 1e-5:
            alignments[tb] = Matrix.Identity(3)
            continue
        q = tgt_dir.normalized().rotation_difference(src_dir.normalized())
        alignments[tb] = q.to_matrix()
    return alignments


def _mirror_target_frame_rotations(frame_world_rots, frame_hips_delta):
    """Mirrors world-space bone rotations & hips delta across X=0 (Left <-> Right)."""
    mir_rots = {}
    for tb, r_mat in frame_world_rots.items():
        if tb.endswith("_L"):
            mtb = tb[:-2] + "_R"
        elif tb.endswith("_R"):
            mtb = tb[:-2] + "_L"
        else:
            mtb = tb
        mir_rots[mtb] = MIRROR_MAT @ r_mat @ MIRROR_MAT
    mir_hips = Vector((-frame_hips_delta.x, frame_hips_delta.y, frame_hips_delta.z))
    return mir_rots, mir_hips


def _bake_world_frames_to_action(
    tgt_arm, clip_name, world_frames, tgt_rest_mats,
    ground_clamp=True, ground_snap=False, cyclic_blend=False,
):
    """
    Applies target canonical world rotations hierarchically (Hips -> children) to tgt_arm,
    enforcing quaternion continuity and optional ground-clamp & cyclic loop smoothing,
    then pushes onto an NLA track for glTF export.
    """
    act = bpy.data.actions.new(name=clip_name)
    if not tgt_arm.animation_data:
        tgt_arm.animation_data_create()
    # Mute existing NLA tracks while baking
    for tr in tgt_arm.animation_data.nla_tracks:
        tr.mute = True
    tgt_arm.animation_data.action = act

    n_frames = len(world_frames)
    # Optional cyclic blend: gently pull last 2 frames toward frame 0 for seamless loops
    if cyclic_blend and n_frames >= 6:
        r0, h0 = world_frames[0]
        world_frames = list(world_frames)
        # Ensure exact end == start on final frame, soft blend on penultimate frame
        for offset, alpha in ((2, 0.35), (1, 0.72)):
            idx = n_frames - 1 - offset
            if idx > 0:
                ri, hi = world_frames[idx]
                blended_r = {}
                for tb in TARGET_BONE_ORDER:
                    q_i = ri[tb].to_quaternion()
                    q_0 = r0[tb].to_quaternion()
                    blended_r[tb] = q_i.slerp(q_0, alpha).to_matrix()
                world_frames[idx] = (blended_r, hi.lerp(h0, alpha))
        world_frames[-1] = ({tb: r0[tb].copy() for tb in TARGET_BONE_ORDER}, h0.copy())

    prev_quats = {}
    hips_rest_mat = tgt_rest_mats["Hips"]

    for f_idx, (target_world_rots, hips_delta_world) in enumerate(world_frames):
        actual_pose_rots = {}
        for tb in TARGET_BONE_ORDER:
            pb = tgt_arm.pose.bones[tb]
            pb.rotation_mode = "QUATERNION"
            r_rest = tgt_rest_mats[tb]
            parent_b = pb.parent
            if parent_b is None:
                r_expected = r_rest
            else:
                p_name = parent_b.name
                r_expected = actual_pose_rots[p_name] @ tgt_rest_mats[p_name].transposed() @ r_rest

            r_target = target_world_rots.get(tb)
            if r_target is not None:
                r_basis = r_expected.transposed() @ r_target
                q = r_basis.to_quaternion().normalized()
            else:
                q = Quaternion((1.0, 0.0, 0.0, 0.0))
                r_basis = Matrix.Identity(3)

            if tb in prev_quats and q.dot(prev_quats[tb]) < 0.0:
                q = -q
            prev_quats[tb] = q.copy()

            pb.rotation_quaternion = q
            actual_pose_rots[tb] = r_expected @ q.to_matrix()

        # Hips translation in local rest space
        pb_hips = tgt_arm.pose.bones["Hips"]
        pb_hips.location = hips_rest_mat.transposed() @ hips_delta_world

        bpy.context.view_layer.update()

        # Chibi head-clearance pass: gently deflect UpperArm outward only if ForeArm/Hand enters the enlarged ~2.9-head ellipsoid
        pb_head = tgt_arm.pose.bones.get("Head")
        if pb_head is not None:
            head_local_c = Vector((0.0, 0.086, 0.0))
            rx, ry, rz = 0.095, 0.102, 0.096  # Head ellipsoid (scale 1.32) + hand radius margin
            for side_sign, ua_name, fa_name, ha_name in (
                ( 1.0, "UpperArm_L", "ForeArm_L", "Hand_L"),
                (-1.0, "UpperArm_R", "ForeArm_R", "Hand_R"),
            ):
                pb_ua = tgt_arm.pose.bones.get(ua_name)
                pb_fa = tgt_arm.pose.bones.get(fa_name)
                pb_ha = tgt_arm.pose.bones.get(ha_name)
                if not (pb_ua and pb_fa and pb_ha):
                    continue
                for _it in range(10):
                    head_mat = pb_head.matrix
                    head_inv = head_mat.inverted()
                    head_c_w = head_mat @ head_local_c
                    head_left_w = (head_mat.to_3x3() @ Vector((1.0, 0.0, 0.0))).normalized()
                    pts = (pb_fa.tail, (pb_ha.head + pb_ha.tail) * 0.5, pb_ha.tail)
                    worst_ed = 99.0
                    worst_pt = None
                    for pt in pts:
                        loc = (head_inv @ pt) - head_local_c
                        ed = math.sqrt((loc.x / rx) ** 2 + (loc.y / ry) ** 2 + (loc.z / rz) ** 2)
                        if ed < worst_ed:
                            worst_ed = ed
                            worst_pt = pt
                    if worst_ed >= 1.02 or worst_pt is None:
                        break
                    sh_pos = pb_ua.head
                    arm_v = worst_pt - sh_pos
                    if arm_v.length < 1e-4:
                        break
                    arm_u = arm_v.normalized()
                    away = worst_pt - head_c_w
                    # Add gentle outward lateral bias so arms swing cleanly outside the head
                    away_dir = (away + head_left_w * (side_sign * 0.045)).normalized()
                    axis_w = arm_u.cross(away_dir)
                    if axis_w.length < 1e-4:
                        axis_w = arm_u.cross(head_left_w * side_sign)
                    if axis_w.length < 1e-4:
                        break
                    axis_w.normalize()
                    step_rad = min(0.22, max(0.05, (1.03 - worst_ed) * 0.65))
                    r_delta_w = Matrix.Rotation(step_rad, 3, axis_w)
                    ua_world_rot = pb_ua.matrix.to_3x3().normalized()
                    r_new_w = r_delta_w @ ua_world_rot
                    parent_b = pb_ua.parent
                    r_rest = tgt_rest_mats[ua_name]
                    if parent_b is None:
                        r_expected = r_rest
                    else:
                        p_rot = parent_b.matrix.to_3x3().normalized()
                        r_expected = p_rot @ tgt_rest_mats[parent_b.name].transposed() @ r_rest
                    q_new = (r_expected.transposed() @ r_new_w).to_quaternion().normalized()
                    if ua_name in prev_quats and q_new.dot(prev_quats[ua_name]) < 0.0:
                        q_new = -q_new
                    pb_ua.rotation_quaternion = q_new
                    prev_quats[ua_name] = q_new.copy()
                    bpy.context.view_layer.update()

        if ground_clamp or ground_snap:
            min_foot_z = 999.0
            for fn in ("Foot_L", "Foot_R"):
                pbf = tgt_arm.pose.bones.get(fn)
                if pbf:
                    min_foot_z = min(min_foot_z, pbf.head.z - 0.032, pbf.tail.z - 0.008)
            if min_foot_z < 900.0 and (ground_snap or min_foot_z < 0.0):
                corr_z = -min_foot_z
                adj_delta = hips_delta_world + Vector((0.0, 0.0, corr_z))
                pb_hips.location = hips_rest_mat.transposed() @ adj_delta

        # Insert keyframes for all 19 bones
        pb_hips.keyframe_insert(data_path="location", frame=f_idx)
        for tb in TARGET_BONE_ORDER:
            tgt_arm.pose.bones[tb].keyframe_insert(data_path="rotation_quaternion", frame=f_idx)

    # Restore NLA tracks & push baked action
    for tr in tgt_arm.animation_data.nla_tracks:
        tr.mute = False
    track = tgt_arm.animation_data.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, 0, act)
    strip.action_frame_start = 0
    strip.action_frame_end = max(1, n_frames - 1)
    tgt_arm.animation_data.action = None

    # Reset pose
    for pb in tgt_arm.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
    return act


def retarget_mocap_file(tgt_arm, filepath, clip_name, cfg=None, target_fps=24):
    """
    Imports a single mocap file (.fbx/.bvh/.glb), retargets it onto tgt_arm,
    and returns list of generated clip names (1, or 2 if cfg.mirror_to is set).
    """
    cfg = cfg or {}
    in_place = cfg.get("in_place", "xy")  # "xy", "y", or "none"
    ground_clamp = cfg.get("ground_clamp", True)
    ground_snap = cfg.get("ground_snap", False)
    cyclic_blend = cfg.get("loop", False)
    speed_scale = float(cfg.get("speed_scale", 1.0))
    source_fps = float(cfg.get("source_fps", 30.0))
    yaw_offset_deg = float(cfg.get("yaw_offset_deg", 0.0))
    hips_z_offset = float(cfg.get("hips_z_offset", 0.0))
    lateral_scale = float(cfg.get("lateral_scale", 1.0))
    mirror_to = cfg.get("mirror_to", None)

    src_arm, src_act, new_objs, new_acts = _import_mocap_armature(filepath)
    created_clips = []

    try:
        bone_map = map_source_bones(src_arm)
        if "Hips" not in bone_map or len(bone_map) < 8:
            raise RuntimeError(
                f"Insufficient bone mapping for {os.path.basename(filepath)}: "
                f"mapped {len(bone_map)}/19 ({list(bone_map.keys())})"
            )

        r_coord = _compute_source_coord_basis(src_arm, bone_map)
        r_yaw = Matrix.Rotation(math.radians(yaw_offset_deg), 3, "Z") if abs(yaw_offset_deg) > 1e-4 else None

        pos_scale, src_hips_rest_c = _compute_hips_height_scale(src_arm, tgt_arm, bone_map, r_coord)
        rest_aligns = _compute_rest_alignments(src_arm, tgt_arm, bone_map, r_coord)

        # Precompute rest rotation matrices (3x3) for source & target
        src_mw_rot = src_arm.matrix_world.to_3x3().normalized()
        src_rest_inv = {}
        for tb, sb_name in bone_map.items():
            sb = src_arm.data.bones[sb_name]
            r_sr = src_mw_rot @ sb.matrix_local.to_3x3()
            src_rest_inv[tb] = r_sr.transposed()

        tgt_rest_mats = {
            tb: tgt_arm.data.bones[tb].matrix_local.to_3x3().copy()
            for tb in TARGET_BONE_ORDER
        }

        # Frame range & resampling to target_fps
        f_start_raw, f_end_raw = src_act.frame_range
        f_start = float(cfg.get("start_frame", f_start_raw))
        f_end = float(cfg.get("end_frame", f_end_raw))
        span_src = max(1.0, f_end - f_start)
        dur_sec = (span_src / max(1.0, source_fps)) / max(0.1, speed_scale)
        n_out = max(4, int(round(dur_sec * target_fps)))
        max_frames = int(cfg.get("max_frames", 72))
        if n_out > max_frames:
            n_out = max_frames

        # Sample source poses
        raw_frames = []
        raw_hips = []
        src_mw = src_arm.matrix_world

        for i in range(n_out + 1):
            frac = i / n_out
            f_src = f_start + frac * span_src
            f_int = int(math.floor(f_src))
            f_sub = f_src - f_int
            bpy.context.scene.frame_set(f_int, subframe=f_sub)
            bpy.context.view_layer.update()

            frame_rots = {}
            for tb in TARGET_BONE_ORDER:
                sb_name = bone_map.get(tb)
                if not sb_name:
                    # Unmapped bone (e.g. missing Shoulder): inherit identity delta later
                    frame_rots[tb] = None
                    continue
                pb_src = src_arm.pose.bones[sb_name]
                r_src_pose = src_mw_rot @ pb_src.matrix.to_3x3()
                delta_src_world = r_coord @ (r_src_pose @ src_rest_inv[tb]) @ r_coord.transposed()
                rot_w = delta_src_world @ rest_aligns[tb] @ tgt_rest_mats[tb]
                if r_yaw is not None:
                    rot_w = r_yaw @ rot_w
                frame_rots[tb] = rot_w

            pb_hips_src = src_arm.pose.bones[bone_map["Hips"]]
            hips_w = r_coord @ (src_mw @ pb_hips_src.matrix.translation)
            hips_delta = (hips_w - src_hips_rest_c) * pos_scale
            if r_yaw is not None:
                hips_delta = r_yaw @ hips_delta
            raw_frames.append(frame_rots)
            raw_hips.append(hips_delta)

        # In-Place processing
        n_tot = len(raw_hips)
        h_first = raw_hips[0]
        h_last = raw_hips[-1]
        world_frames = []
        for i in range(n_tot):
            frac = i / max(1, n_tot - 1)
            hd = raw_hips[i].copy()
            if in_place == "xy":
                # Remove horizontal X/Y translation completely, keep vertical Z bounce/drop
                hd.x = 0.0
                hd.y = 0.0
            elif in_place == "xy_linear":
                # Remove linear X/Y drift only, preserving subtle horizontal sway
                drift = h_first.lerp(h_last, frac)
                hd.x -= drift.x
                hd.y -= drift.y
            elif in_place == "y":
                # Keep lateral X movement (feints/dives) relative to start, cancel forward Y travel
                hd.x = (hd.x - h_first.x) * lateral_scale
                hd.y = 0.0
            else:
                hd.x = (hd.x - h_first.x) * lateral_scale
                hd.y -= h_first.y
            hd.z += hips_z_offset
            world_frames.append((raw_frames[i], hd))

        # Fill any unmapped bones (like missing Clavicle/Neck) with clean rest pose propagation
        # (handled automatically as None -> identity basis in _bake_world_frames_to_action)
        _bake_world_frames_to_action(
            tgt_arm, clip_name, world_frames, tgt_rest_mats,
            ground_clamp=ground_clamp, ground_snap=ground_snap, cyclic_blend=cyclic_blend,
        )
        created_clips.append(clip_name)

        if mirror_to:
            mir_frames = []
            for rots, hd in world_frames:
                # Only mirror mapped bones; keep None as None
                mapped_only = {k: v for k, v in rots.items() if v is not None}
                m_rots_mapped, m_hd = _mirror_target_frame_rotations(mapped_only, hd)
                m_rots_full = {tb: m_rots_mapped.get(tb, None) for tb in TARGET_BONE_ORDER}
                mir_frames.append((m_rots_full, m_hd))
            _bake_world_frames_to_action(
                tgt_arm, mirror_to, mir_frames, tgt_rest_mats,
                ground_clamp=ground_clamp, ground_snap=ground_snap, cyclic_blend=cyclic_blend,
            )
            created_clips.append(mirror_to)

        print(
            f"[MOCAP OK] {os.path.basename(filepath)} -> {created_clips} "
            f"(bones={len(bone_map)}/19, scale={pos_scale:.3f}, frames={n_out}, in_place={in_place})"
        )
        return created_clips

    finally:
        # Clean up imported source objects & actions so only our clean target rig gets exported
        for obj in new_objs:
            if obj and obj.name in bpy.data.objects:
                bpy.data.objects.remove(obj, do_unlink=True)
        for act in new_acts:
            if act and act.name in bpy.data.actions:
                bpy.data.actions.remove(act, do_unlink=True)


def load_and_apply_mocap_overrides(tgt_arm, mocap_dir, target_fps=24):
    """
    Scans mocap_dir (and optional manifest.json) for mocap files (.fbx/.bvh/.glb).
    Returns set of clip names replaced by mocap so procedural generator skips them.
    """
    overridden = set()
    if not mocap_dir or not os.path.isdir(mocap_dir):
        return overridden

    manifest_path = os.path.join(mocap_dir, "manifest.json")
    manifest_clips = {}
    if os.path.isfile(manifest_path):
        try:
            with open(manifest_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and isinstance(data.get("clips"), dict):
                manifest_clips = data["clips"]
        except Exception as exc:
            print(f"[MOCAP WARN] Failed to parse manifest.json: {exc}")

    # 1. Process explicit entries in manifest.json (if their file exists)
    handled_files = set()
    for clip_name, entry in manifest_clips.items():
        if not isinstance(entry, dict):
            continue
        fname = entry.get("file")
        if not fname:
            continue
        fpath = os.path.join(mocap_dir, fname)
        if not os.path.isfile(fpath):
            continue
        handled_files.add(os.path.abspath(fpath).lower())
        try:
            made = retarget_mocap_file(tgt_arm, fpath, clip_name, cfg=entry, target_fps=target_fps)
            overridden.update(made)
        except Exception as exc:
            print(f"[MOCAP ERROR] Failed retargeting {fname} -> {clip_name}: {exc}")

    # 2. Auto-discover drop-in files named `<clip_name>.fbx` / `.bvh` / `.glb`
    known_clips = {
        "idle", "walk", "jog", "run", "sprint", "dribble", "jockey",
        "kick_r", "kick_l", "pass_r", "pass_l", "double_touch", "scissors",
        "trap", "header", "volley", "slide_tackle",
        "gk_ready", "gk_dive_r", "gk_dive_l",
        "throw_hold", "throw", "celebrate", "defeat",
    }
    default_clip_cfgs = {
        "idle":         {"loop": True, "in_place": "xy"},
        "walk":         {"loop": True, "in_place": "xy"},
        "jog":          {"loop": True, "in_place": "xy"},
        "run":          {"loop": True, "in_place": "xy"},
        "sprint":       {"loop": True, "in_place": "xy"},
        "dribble":      {"loop": True, "in_place": "xy"},
        "jockey":       {"loop": True, "in_place": "xy_linear"},
        "kick_r":       {"loop": False, "in_place": "xy", "mirror_to": "kick_l"},
        "pass_r":       {"loop": False, "in_place": "xy", "mirror_to": "pass_l"},
        "double_touch": {"loop": False, "in_place": "y"},
        "scissors":     {"loop": False, "in_place": "y"},
        "trap":         {"loop": False, "in_place": "xy"},
        "header":       {"loop": False, "in_place": "xy"},
        "volley":       {"loop": False, "in_place": "xy"},
        "slide_tackle": {"loop": False, "in_place": "xy", "ground_clamp": False},
        "gk_ready":     {"loop": True,  "in_place": "xy"},
        "gk_dive_r":    {"loop": False, "in_place": "y", "ground_clamp": False, "mirror_to": "gk_dive_l"},
        "gk_dive_l":    {"loop": False, "in_place": "y", "ground_clamp": False},
        "throw_hold":   {"loop": True,  "in_place": "xy"},
        "throw":        {"loop": False, "in_place": "xy"},
        "celebrate":    {"loop": True,  "in_place": "xy"},
        "defeat":       {"loop": True,  "in_place": "xy"},
    }

    for fname in sorted(os.listdir(mocap_dir)):
        fpath = os.path.join(mocap_dir, fname)
        if not os.path.isfile(fpath):
            continue
        if os.path.abspath(fpath).lower() in handled_files:
            continue
        stem, ext = os.path.splitext(fname)
        if ext.lower() not in (".fbx", ".bvh", ".glb", ".gltf"):
            continue
        clip_name = stem.lower()
        if clip_name not in known_clips or clip_name in overridden:
            continue
        cfg = dict(default_clip_cfgs.get(clip_name, {}))
        # Do not auto-mirror if the opposite side file explicitly exists
        if cfg.get("mirror_to"):
            opp = cfg["mirror_to"]
            if any(os.path.isfile(os.path.join(mocap_dir, opp + e)) for e in (".fbx", ".bvh", ".glb", ".gltf")):
                cfg.pop("mirror_to", None)
        try:
            made = retarget_mocap_file(tgt_arm, fpath, clip_name, cfg=cfg, target_fps=target_fps)
            overridden.update(made)
        except Exception as exc:
            print(f"[MOCAP ERROR] Failed auto-retargeting {fname}: {exc}")

    return overridden
