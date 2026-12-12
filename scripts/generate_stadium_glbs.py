"""
Blender 5.x CLI script to generate 8 night-mode architectural stadium
diorama .glb models closely matching the illustrated architecture of
assets/images/stadiums/*.webp, with dark-UI unified materials and
dynamic club colors (Mat_Trim / Mat_LED / Mat_Seats / Mat_Secondary / Mat_PlinthEdge).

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
# Math Helper
# ==========================================================================
def superellipse_pt(ang: float, rx: float, ry: float, power: float = 2.1):
    ca = math.cos(ang)
    sa = math.sin(ang)
    exp = 2.0 / power
    x = math.copysign(abs(ca) ** exp, ca) * rx
    y = math.copysign(abs(sa) ** exp, sa) * ry
    return x, y


# ==========================================================================
# Procedural PBR Textures (Unified Night-Mode Dark-UI Palette)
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
    arr[..., 0] = np.where(even, 0.16, 0.125)
    arr[..., 1] = np.where(even, 0.52, 0.44)
    arr[..., 2] = np.where(even, 0.19, 0.155)

    y_band = ((ys * 12) // h) % 2 == 0
    arr[y_band, :, :3] *= 1.025

    rng = np.random.default_rng(42)
    arr[..., :3] = np.clip(arr[..., :3] + rng.uniform(-0.012, 0.012, size=(h, w, 1)).astype(np.float32), 0.0, 1.0)

    pad_x, pad_y = 54, 44
    fw, fh = w - pad_x * 2, h - pad_y * 2
    mid_y = h // 2
    yy, xx = np.ogrid[:h, :w]

    # ゴール前・センターサークルのわずかな芝摩耗（試合感のあるリアリティ）
    wear_col = np.array([0.24, 0.36, 0.16], dtype=np.float32)
    for wx, wy, rx_w, ry_w, strength in [
        (pad_x + 28, mid_y, 38.0, 58.0, 0.34),
        (pad_x + fw - 28, mid_y, 38.0, 58.0, 0.34),
        (w // 2, mid_y, 56.0, 56.0, 0.16),
    ]:
        d2 = ((xx - wx) / rx_w) ** 2 + ((yy - wy) / ry_w) ** 2
        w_mask = np.clip(1.0 - d2, 0.0, 1.0) ** 1.8 * strength
        arr[..., :3] = arr[..., :3] * (1.0 - w_mask[..., None]) + wear_col * w_mask[..., None]

    line_col = np.array([0.95, 0.98, 0.95], dtype=np.float32)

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


def gen_brick_image(with_windows=True):
    """Historic English red brick wall with warm-lit arched heritage windows."""
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.20, 0.16, 0.14]

    rows, cols = 24, 12
    bh, bw = h // rows, w // cols
    palette = [
        (0.49, 0.21, 0.15),
        (0.43, 0.18, 0.13),
        (0.54, 0.24, 0.17),
        (0.39, 0.16, 0.12),
        (0.46, 0.20, 0.14),
    ]
    for r in range(rows):
        off = (bw // 2) if (r % 2 == 1) else 0
        y0, y1 = r * bh + 2, (r + 1) * bh - 2
        for c in range(-1, cols + 1):
            x0 = max(0, c * bw + off + 2)
            x1 = min(w, (c + 1) * bw + off - 2)
            if x1 > x0:
                arr[y0:y1, x0:x1, :3] = palette[(r * 7 + c * 3) % len(palette)]

    if with_windows:
        for cx in (85, 256, 427):
            for (wy0, wy1) in [(90, 210), (295, 420)]:
                arr[wy0:wy1, cx - 30:cx + 30, :3] = [0.88, 0.66, 0.32]
                arr[wy0 - 7:wy0 + 2, cx - 36:cx + 36, :3] = [0.58, 0.55, 0.50]
                arr[wy1 - 2:wy1 + 7, cx - 36:cx + 36, :3] = [0.58, 0.55, 0.50]
                arr[wy0:wy1, cx - 2:cx + 2, :3] = [0.18, 0.15, 0.13]
                mid = (wy0 + wy1) // 2
                arr[mid - 2:mid + 2, cx - 30:cx + 30, :3] = [0.18, 0.15, 0.13]

    return make_image_from_rgba("tex_brick", arr)


def gen_facade_glass_image():
    """Dark sleek curtain wall with warm interior concourse, ceiling lights, pillars & silhouettes."""
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.07, 0.10, 0.14]

    rng = np.random.default_rng(55)
    # 3層のコンコース室内光（天井ダウンライト＋床の反射＋奥の空間グラデーション）
    floors = [(42, 152, 0.94), (202, 316, 0.88), (366, 468, 0.80)]
    for f_idx, (y0, y1, intensity) in enumerate(floors):
        fh = float(y1 - y0)
        for y in range(y0, y1):
            rel = (y - y0) / fh  # 0=床, 1=天井
            # 天井付近が明るく、床側にも暖色バウンス
            t = 0.55 + 0.45 * math.sin(rel * math.pi)
            if rel > 0.82:
                t += 0.22 * ((rel - 0.82) / 0.18)
            g = min(1.0, t * intensity)
            arr[y, :, 0] = 0.08 * (1 - g) + 0.96 * g
            arr[y, :, 1] = 0.11 * (1 - g) + 0.67 * g
            arr[y, :, 2] = 0.15 * (1 - g) + 0.26 * g

        # 天井ダウンライトの点光源
        for lx in range(16, w, 32):
            arr[y1 - 12:y1 - 4, max(0, lx - 6):min(w, lx + 6), :3] = np.clip(
                arr[y1 - 12:y1 - 4, max(0, lx - 6):min(w, lx + 6), :3] + np.array([0.22, 0.20, 0.14], dtype=np.float32),
                0.0, 1.0
            )

        # 内部構造柱の影（ガラス越しに見える奥行き）
        for px in range(48, w, 96):
            arr[y0:y1, max(0, px - 5):min(w, px + 5), :3] *= 0.46

        # 階を繋ぐエスカレーター／斜め階段シルエット
        for sx in (110 + f_idx * 44, 340 - f_idx * 32):
            for step_y in range(y0 + 10, y1 - 8):
                frac = (step_y - y0) / fh
                cx = int(sx + frac * 54) % w
                arr[step_y, max(0, cx - 4):min(w, cx + 4), :3] *= 0.55

        # コンコースを歩く観客の微細なシルエット
        for _ in range(18):
            px = int(rng.integers(8, w - 8))
            ph = int(rng.integers(14, 24))
            arr[y0 + 2:y0 + ph, max(0, px - 2):min(w, px + 3), :3] *= 0.42
            arr[y0 + ph:y0 + ph + 4, max(0, px - 1):min(w, px + 2), :3] *= 0.42

    # ガラスカーテンウォールの外装マリオン（縦・横フレーム）
    for x in range(0, w, 32):
        arr[:, max(0, x - 2):min(w, x + 2), :3] = [0.22, 0.27, 0.34]
    for y in (0, 170, 340, 508):
        arr[max(0, y - 9):min(h, y + 9), :, :3] = [0.26, 0.31, 0.39]
        arr[max(0, y - 2):min(h, y + 2), :, :3] = [0.36, 0.42, 0.50]

    return make_image_from_rgba("tex_facade_glass", arr)


def gen_concrete_image():
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.21, 0.25, 0.30]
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
    """Architectural dark-slate / silver-slate ribbed roof membrane with fine panel seams & brushed sheen."""
    w, h = 512, 512
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.44, 0.49, 0.56]

    rng = np.random.default_rng(77)
    # 金属ヘアライン微細ノイズ（縦方向ブラッシュ）
    brush = rng.uniform(-0.018, 0.018, size=(1, w, 1)).astype(np.float32)
    arr[..., :3] += brush

    for idx, x in enumerate(range(0, w, 24)):
        # パネルごとの微細なトーン差
        panel_tint = 1.03 if (idx % 3 == 0) else (0.96 if (idx % 3 == 1) else 1.0)
        arr[:, x:min(w, x + 24), :3] *= panel_tint
        # 立ちハゼ（リブ）の陰影
        arr[:, x:min(w, x + 2), :3] = [0.20, 0.24, 0.30]
        arr[:, min(w, x + 2):min(w, x + 4), :3] *= 1.14
        arr[:, min(w, x + 12):min(w, x + 22), :3] *= 0.93

    # 横方向のジョイント目地＆リベットドット
    for y in range(0, h, 96):
        arr[max(0, y - 2):min(h, y + 2), :, :3] = [0.22, 0.26, 0.32]
        arr[min(h - 1, y + 2):min(h, y + 4), :, :3] *= 1.10
        for rx in range(12, w, 24):
            arr[max(0, y - 6):max(0, y - 4), max(0, rx - 1):min(w, rx + 1), :3] = [0.28, 0.32, 0.38]

    arr[..., :3] = np.clip(arr[..., :3], 0.0, 1.0)
    return make_image_from_rgba("tex_roof", arr)


def gen_seats_neutral_image():
    """High-res architectural seating rows with individual seat backs, yellow-edged staircases, handrails & vomitories."""
    w, h = 1024, 1024
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0
    arr[..., :3] = [0.10, 0.12, 0.15]

    rng = np.random.default_rng(101)
    # 32列の精密な個別座席（背もたれ上端ハイライト＋座面＋通路段差シャドウ）
    row_h = 32
    seat_w = 16
    for y in range(0, h, row_h):
        # コンクリート段差ベース
        arr[y:y + 5, :, :3] = [0.07, 0.09, 0.11]
        arr[y + 25:y + row_h, :, :3] = [0.16, 0.18, 0.21]
        for x in range(2, w - 2, seat_w):
            r = rng.random()
            if r < 0.18:
                col_back = [0.76, 0.78, 0.82]
                col_seat = [0.60, 0.63, 0.67]
            elif r < 0.36:
                col_back = [0.34, 0.37, 0.42]
                col_seat = [0.24, 0.27, 0.31]
            else:
                col_back = [0.54, 0.57, 0.62]
                col_seat = [0.40, 0.43, 0.48]
            # 背もたれ上端のリムライト
            arr[y + 5:y + 8, x + 2:x + seat_w - 2, :3] = [min(1.0, c * 1.18) for c in col_back]
            # 背もたれ本体
            arr[y + 8:y + 18, x + 2:x + seat_w - 2, :3] = col_back
            # 座面
            arr[y + 18:y + 24, x + 3:x + seat_w - 3, :3] = col_seat

    # 4本のラジアル階段通路（コンクリートステップ＋黄色ノーズライン＋中央手すり）
    for ax in (128, 384, 640, 896):
        arr[:, ax - 16:ax + 16, :3] = [0.46, 0.49, 0.54]
        for sy in range(0, h, 16):
            arr[sy:sy + 3, ax - 16:ax + 16, :3] = [0.24, 0.27, 0.31]
            # 視認性の高い安全イエローの階段エッジライン
            arr[sy + 3:sy + 5, ax - 14:ax + 14, :3] = [0.88, 0.72, 0.22]
        # 階段両脇の暗い段差溝と中央の金属手すり
        arr[:, ax - 17:ax - 15, :3] = [0.12, 0.14, 0.17]
        arr[:, ax + 15:ax + 17, :3] = [0.12, 0.14, 0.17]
        arr[:, ax - 1:ax + 2, :3] = [0.76, 0.80, 0.86]

        # 中段コンコース出入口（ヴォミトリー）
        vy0, vy1 = 448, 560
        arr[vy0:vy1, ax - 24:ax + 24, :3] = [0.05, 0.07, 0.09]
        arr[vy0 - 6:vy0, ax - 26:ax + 26, :3] = [0.36, 0.40, 0.46]
        arr[vy0:vy1, ax - 26:ax - 22, :3] = [0.32, 0.36, 0.42]
        arr[vy0:vy1, ax + 22:ax + 26, :3] = [0.32, 0.36, 0.42]

    return make_image_from_rgba("tex_seats", arr)


def gen_diorama_plaza_image(park_mode=False):
    """Dark-UI architectural diorama surface with subtle roads/parking or lush park grass."""
    w, h = 1024, 1024
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 3] = 1.0

    if park_mode:
        arr[..., :3] = [0.13, 0.24, 0.13]
        rng = np.random.default_rng(21)
        arr[..., :3] += rng.uniform(-0.015, 0.015, size=(h, w, 1)).astype(np.float32)
        arr[60:240, 560:950, :3] = [0.17, 0.19, 0.22]
        for sx in range(600, 920, 46):
            arr[80:160, sx:sx + 4, :3] = [0.55, 0.58, 0.62]
        arr[220:320, 120:950, :3] = [0.19, 0.21, 0.24]
        arr[..., :3] = np.clip(arr[..., :3], 0.0, 1.0)
        return make_image_from_rgba("tex_plaza_park", arr)

    arr[..., :3] = [0.18, 0.21, 0.25]
    step = 32
    for y in range(0, h, step):
        for x in range(0, w, step):
            mult = 1.04 if ((x // step + y // step) % 2 == 0) else 0.95
            arr[y + 1:y + step - 1, x + 1:x + step - 1, :3] *= mult

    road_outer = 42
    road_inner = 122
    asphalt = [0.10, 0.12, 0.15]
    arr[road_outer:road_inner, road_outer:w - road_outer, :3] = asphalt
    arr[h - road_inner:h - road_outer, road_outer:w - road_outer, :3] = asphalt
    arr[road_outer:h - road_outer, road_outer:road_inner, :3] = asphalt
    arr[road_outer:h - road_outer, w - road_inner:w - road_outer, :3] = asphalt

    mid_r = (road_outer + road_inner) // 2
    lane = [0.42, 0.46, 0.52]
    for pos in range(road_inner + 16, w - road_inner - 16, 44):
        arr[mid_r - 2:mid_r + 2, pos:pos + 22, :3] = lane
        arr[h - mid_r - 2:h - mid_r + 2, pos:pos + 22, :3] = lane
        arr[pos:pos + 22, mid_r - 2:mid_r + 2, :3] = lane
        arr[pos:pos + 22, w - mid_r - 2:w - mid_r + 2, :3] = lane

    lawn = [0.12, 0.25, 0.14]
    for (x0, x1, y0, y1) in [
        (138, 276, 138, 236),
        (w - 276, w - 138, 138, 236),
        (138, 276, h - 236, h - 138),
        (w - 276, w - 138, h - 236, h - 138),
    ]:
        arr[y0:y1, x0:x1, :3] = lawn
        # 緑地枠の縁石
        arr[y0:y0 + 3, x0:x1, :3] = [0.28, 0.32, 0.37]
        arr[y1 - 3:y1, x0:x1, :3] = [0.28, 0.32, 0.37]
        arr[y0:y1, x0:x0 + 3, :3] = [0.28, 0.32, 0.37]
        arr[y0:y1, x1 - 3:x1, :3] = [0.28, 0.32, 0.37]

    # メイン・バック・左右アプローチの横断歩道（ゼブラゾーン：車両進行方向に平行な白線を横断方向へ並べる）
    zebra = [0.74, 0.78, 0.84]
    # 上下（東西道路）：X方向に長い白線をY方向（road_outer..road_inner）に並べる
    for zy in range(road_outer + 8, road_inner - 10, 12):
        arr[zy:zy + 6, w // 2 - 34:w // 2 + 34, :3] = zebra
    for zy in range(h - road_inner + 8, h - road_outer - 10, 12):
        arr[zy:zy + 6, w // 2 - 34:w // 2 + 34, :3] = zebra
    # 東西道路の停止線
    arr[road_outer + 6:road_inner - 6, w // 2 - 48:w // 2 - 44, :3] = zebra
    arr[road_outer + 6:road_inner - 6, w // 2 + 44:w // 2 + 48, :3] = zebra
    arr[h - road_inner + 6:h - road_outer - 6, w // 2 - 48:w // 2 - 44, :3] = zebra
    arr[h - road_inner + 6:h - road_outer - 6, w // 2 + 44:w // 2 + 48, :3] = zebra

    # 左右（南北道路）：Y方向に長い白線をX方向（road_outer..road_inner）に並べる
    for zx in range(road_outer + 8, road_inner - 10, 12):
        arr[h // 2 - 34:h // 2 + 34, zx:zx + 6, :3] = zebra
    for zx in range(w - road_inner + 8, w - road_outer - 10, 12):
        arr[h // 2 - 34:h // 2 + 34, zx:zx + 6, :3] = zebra
    # 南北道路の停止線
    arr[h // 2 - 48:h // 2 - 44, road_outer + 6:road_inner - 6, :3] = zebra
    arr[h // 2 + 44:h // 2 + 48, road_outer + 6:road_inner - 6, :3] = zebra
    arr[h // 2 - 48:h // 2 - 44, w - road_inner + 6:w - road_outer - 6, :3] = zebra
    arr[h // 2 + 44:h // 2 + 48, w - road_inner + 6:w - road_outer - 6, :3] = zebra

    # 南北エントランスアプローチの明るい舗装帯
    arr[road_inner:road_inner + 70, w // 2 - 64:w // 2 + 64, :3] *= 1.14
    arr[h - road_inner - 70:h - road_inner, w // 2 - 64:w // 2 + 64, :3] *= 1.14

    # 街灯下の暖色ライトプール（夜の広場の空気感）
    yy, xx = np.ogrid[:h, :w]
    warm_pool = np.array([0.48, 0.36, 0.18], dtype=np.float32)
    for ang_i in range(12):
        ang = (ang_i / 12.0) * math.tau + 0.18
        px, py = superellipse_pt(ang, w * 0.43, h * 0.42, 5.0)
        cx, cy = w * 0.5 + px, h * 0.5 + py
        d2 = ((xx - cx) ** 2 + (yy - cy) ** 2) / (46.0 ** 2)
        m = np.clip(1.0 - d2, 0.0, 1.0) ** 2.0 * 0.32
        arr[..., :3] = np.clip(arr[..., :3] + warm_pool * m[..., None], 0.0, 1.0)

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


def add_beam_between(name, p1, p2, w1, d1, w2=None, d2=None, up_hint=Vector((0, 0, 1)), mat=None):
    """Create a tapered rectangular-section architectural beam between p1 and p2."""
    if w2 is None:
        w2 = w1
    if d2 is None:
        d2 = d1
    v1, v2 = Vector(p1), Vector(p2)
    axis = v2 - v1
    if axis.length < 1e-4:
        return None
    axis_n = axis.normalized()
    side = axis_n.cross(up_hint)
    if side.length < 1e-4:
        side = axis_n.cross(Vector((1, 0, 0)))
    side.normalize()
    depth_dir = side.cross(axis_n).normalized()

    def ring_pts(center, w, d):
        hw, hd = w * 0.5, d * 0.5
        return [
            center - side * hw - depth_dir * hd,
            center + side * hw - depth_dir * hd,
            center + side * hw + depth_dir * hd,
            center - side * hw + depth_dir * hd,
        ]

    bm = bmesh.new()
    r1 = [bm.verts.new(pt) for pt in ring_pts(v1, w1, d1)]
    r2 = [bm.verts.new(pt) for pt in ring_pts(v2, w2, d2)]
    bm.faces.new((r1[3], r1[2], r1[1], r1[0]))
    bm.faces.new((r2[0], r2[1], r2[2], r2[3]))
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((r1[i], r1[j], r2[j], r2[i]))
    return create_obj_from_bmesh(name, bm, mat, smooth=False)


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


def add_gable_roof(name, width, depth, ridge_h, loc, rot_z, mat):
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
    scale = float(rng.uniform(0.82, 1.25))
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
# Common Diorama Base (Layered Soil/Stone Cutaway Plinth + Crisp Pitch)
# ==========================================================================
def build_common_diorama_base(mats, cfg):
    plaza_w = 46.0 if cfg["style"] == "bowl" else 42.0
    plaza_d = 38.0 if cfg["style"] == "bowl" else 34.0

    add_box("Plinth", plaza_w + 1.2, plaza_d + 1.2, 1.25, loc=(0, 0, -0.78), mat=mats["plinth_soil"], bevel=0.08)
    add_box("Plinth_Slab", plaza_w + 1.35, plaza_d + 1.35, 0.26, loc=(0, 0, -0.09), mat=mats["plinth"], bevel=0.04)
    add_box("Plinth_Rim", plaza_w + 1.44, plaza_d + 1.44, 0.09, loc=(0, 0, -0.02), mat=mats["plinth_edge"])
    add_plane_uv("Plaza_Surface", plaza_w, plaza_d, loc=(0, 0, 0.05), mat=mats["plaza"])

    pitch_w, pitch_d = 16.0, 11.0
    add_box("Pitch_Apron", 19.6, 14.2, 0.12, loc=(0, 0, 0.08), mat=mats["apron"])
    add_plane_uv("Pitch_Turf", pitch_w, pitch_d, loc=(0, 0, 0.16), mat=mats["pitch"])

    for side in (-1, 1):
        gx = side * (pitch_w / 2 - 0.72)
        add_tube_between(f"Goal_Bar_{side}", (gx, -1.12, 0.98), (gx, 1.12, 0.98), 0.055, segs=8, mat=mats["white"])
        for gy in (-1.1, 1.1):
            add_tube_between(f"Goal_Post_{side}_{gy}", (gx, gy, 0.16), (gx, gy, 0.98), 0.055, segs=8, mat=mats["white"])
        add_box(f"Goal_Net_{side}", 0.62, 2.18, 0.82, loc=(gx + side * 0.32, 0, 0.57), mat=mats["net"])

    for bx in (-2.5, 2.5):
        add_box(f"Dugout_{bx}", 2.2, 0.58, 0.48, loc=(bx, -(pitch_d / 2 + 0.55), 0.38), mat=mats["glass"], bevel=0.04)

    for sx in (-1, 1):
        for sy in (-1, 1):
            fx = sx * (pitch_w / 2 - 0.78)
            fy = sy * (pitch_d / 2 - 0.65)
            add_cylinder(f"FlagPole_{sx}_{sy}", 0.025, 0.025, 0.58, segs=6, loc=(fx, fy, 0.44), mat=mats["white"])
            add_box(f"Flag_{sx}_{sy}", 0.18, 0.03, 0.12, loc=(fx + sx * 0.08, fy, 0.66), mat=mats["secondary"])

    if not cfg.get("park_base"):
        add_box("LED_South", 14.8, 0.14, 0.28, loc=(0, -(pitch_d / 2 + 0.92), 0.28), mat=mats["led"])
        add_box("LED_North", 14.8, 0.14, 0.28, loc=(0, (pitch_d / 2 + 0.92), 0.28), mat=mats["led"])
        add_box("LED_West", 0.14, 9.6, 0.28, loc=(-(pitch_w / 2 + 0.68), 0, 0.28), mat=mats["led"])
        add_box("LED_East", 0.14, 9.6, 0.28, loc=((pitch_w / 2 + 0.68), 0, 0.28), mat=mats["led"])

    rng = np.random.default_rng(abs(hash(cfg["id"])) % (2**31))
    corner_zones = [
        (-(plaza_w * 0.37), -(plaza_d * 0.35)),
        ((plaza_w * 0.37), -(plaza_d * 0.35)),
        (-(plaza_w * 0.37), (plaza_d * 0.35)),
        ((plaza_w * 0.37), (plaza_d * 0.35)),
    ]
    trees_per_corner = max(2, cfg.get("trees", 10) // 4)
    idx = 0
    for zx, zy in corner_zones:
        for _ in range(trees_per_corner):
            ox = float(rng.uniform(-2.5, 2.5))
            oy = float(rng.uniform(-1.9, 1.9))
            add_tree_cluster(f"Tree_{idx}", zx + ox, zy + oy, mats, rng)
            idx += 1

    lamp_n = cfg.get("street_lamps", 10)
    rx = plaza_w * 0.43
    ry = plaza_d * 0.42
    for i in range(lamp_n):
        ang = (i / lamp_n) * math.tau + 0.18
        lx, ly = superellipse_pt(ang, rx, ry, 5.0)
        in_dir = Vector((-lx, -ly, 0.0))
        if in_dir.length > 1e-4:
            in_dir.normalize()
        else:
            in_dir = Vector((0.0, 1.0, 0.0))
        arm_tip = Vector((lx, ly, 2.06)) + in_dir * 0.34
        add_cylinder(f"LampPost_{i}", 0.065, 0.042, 2.05, segs=6, loc=(lx, ly, 1.04), mat=mats["dark_steel"])
        add_tube_between(f"LampArm_{i}", (lx, ly, 1.98), (arm_tip.x, arm_tip.y, arm_tip.z), 0.032, 0.025, segs=5, mat=mats["dark_steel"])
        add_cylinder(f"LampShade_{i}", 0.18, 0.09, 0.08, segs=8, loc=(arm_tip.x, arm_tip.y, arm_tip.z + 0.04), mat=mats["dark_steel"])
        add_cylinder(f"LampBulb_{i}", 0.12, 0.12, 0.12, segs=8, loc=(arm_tip.x, arm_tip.y, arm_tip.z - 0.03), mat=mats["warm_glow"])

    # ------------------------------------------------------------------
    # 外周ジオラマ小物：チームバス・乗用車・エントランス階段・広場のサポーター人影
    # ------------------------------------------------------------------
    add_diorama_vehicles_and_crowd(mats, cfg, plaza_w, plaza_d, rng)


def add_mini_vehicle(bm_body, bm_trim, bm_glass, bm_tire, bm_head, bm_tail, cx, cy, rot_z, length, width, height, is_bus=False):
    """Add a detailed miniature car (sloped windshield, bumpers, 4 wheels, dual lights) or team bus (6 side windows, roof AC, 4 wheels)."""
    ca, sa = math.cos(rot_z), math.sin(rot_z)

    def xform(vx, vy, vz):
        return Vector((vx * ca - vy * sa + cx, vx * sa + vy * ca + cy, vz + 0.05))

    def add_local_box(bm, sx, sy, sz, lx, ly, lz):
        ret = bmesh.ops.create_cube(bm, size=1.0)
        for v in ret["verts"]:
            v.co = xform(v.co.x * sx + lx, v.co.y * sy + ly, v.co.z * sz + lz)

    def add_tapered_cabin(bm, x_back, x_front, y_half, z_bot, z_top, top_inset_f, top_inset_b, top_inset_y):
        pts_b = [
            xform(x_back, -y_half, z_bot),
            xform(x_front, -y_half, z_bot),
            xform(x_front, y_half, z_bot),
            xform(x_back, y_half, z_bot),
        ]
        pts_t = [
            xform(x_back + top_inset_b, -(y_half - top_inset_y), z_top),
            xform(x_front - top_inset_f, -(y_half - top_inset_y), z_top),
            xform(x_front - top_inset_f, (y_half - top_inset_y), z_top),
            xform(x_back + top_inset_b, (y_half - top_inset_y), z_top),
        ]
        vb = [bm.verts.new(p) for p in pts_b]
        vt = [bm.verts.new(p) for p in pts_t]
        bm.faces.new((vb[3], vb[2], vb[1], vb[0]))
        bm.faces.new((vt[0], vt[1], vt[2], vt[3]))
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((vb[i], vb[j], vt[j], vt[i]))

    def add_wheel(wx, wy, rad, w_thick):
        ret = bmesh.ops.create_cone(
            bm_tire, cap_ends=True, cap_tris=False, segments=10,
            radius1=rad, radius2=rad, depth=w_thick
        )
        # Rotate cylinder axis from Z to local Y (axle direction)
        for v in ret["verts"]:
            lx = v.co.x + wx
            ly = v.co.z + wy
            lz = -v.co.y + rad
            v.co = xform(lx, ly, lz)

    if is_bus:
        w_rad = height * 0.21
        # 下部ダークスカート＆バンパー
        add_local_box(bm_trim, length * 1.02, width * 0.98, height * 0.20, 0.0, 0.0, w_rad + height * 0.08)
        # メインクラブカラーボディ（上部少し絞り）
        add_tapered_cabin(
            bm_body,
            -length * 0.50, length * 0.50, width * 0.49,
            w_rad + height * 0.14, height * 0.96,
            length * 0.04, length * 0.02, width * 0.04
        )
        # フロント大型ウィンドウ＆リアウィンドウ
        add_local_box(bm_glass, 0.08, width * 0.84, height * 0.44, length * 0.47, 0.0, height * 0.62)
        add_local_box(bm_glass, 0.06, width * 0.78, height * 0.30, -length * 0.48, 0.0, height * 0.68)
        # 側面6連パノラマウィンドウ
        win_n = 6
        span_x = length * 0.76
        win_w = (span_x / win_n) * 0.76
        for wi in range(win_n):
            wx = -span_x * 0.5 + (wi + 0.5) * (span_x / win_n) - length * 0.02
            add_local_box(bm_glass, win_w, width * 0.99, height * 0.32, wx, 0.0, height * 0.64)
        # ルーフ空調ユニット（2基）
        for ax in (-length * 0.20, length * 0.16):
            add_local_box(bm_trim, length * 0.18, width * 0.54, height * 0.10, ax, 0.0, height * 1.01)
        # 4輪タイヤ（前後アクスル）
        for ax in (-length * 0.30, length * 0.30):
            for sy in (-1, 1):
                add_wheel(ax, sy * (width * 0.47), w_rad, width * 0.16)
        # 左右2灯ヘッドライト＆2灯テールライト
        for sy in (-1, 1):
            add_local_box(bm_head, 0.08, width * 0.18, 0.12, length * 0.50 + 0.01, sy * width * 0.32, w_rad + 0.10)
            add_local_box(bm_tail, 0.08, width * 0.18, 0.12, -(length * 0.50 + 0.01), sy * width * 0.32, w_rad + 0.10)
    else:
        w_rad = height * 0.24
        # 前後バンパー＆シャシー下部
        add_local_box(bm_trim, length * 1.03, width * 0.94, height * 0.16, 0.0, 0.0, w_rad + 0.03)
        # ボンネット・トランクを含むロアボディ
        add_local_box(bm_body, length * 0.98, width * 0.96, height * 0.34, 0.0, 0.0, w_rad + height * 0.22)
        # 前後ガラスが傾斜した台形キャビン
        add_tapered_cabin(
            bm_body,
            -length * 0.36, length * 0.26, width * 0.44,
            w_rad + height * 0.37, w_rad + height * 0.78,
            length * 0.16, length * 0.12, width * 0.08
        )
        # 傾斜フロント＆リア＆サイドガラス（キャビンよりわずかに外に張ったダークガラス層）
        add_tapered_cabin(
            bm_glass,
            -length * 0.34, length * 0.24, width * 0.455,
            w_rad + height * 0.40, w_rad + height * 0.72,
            length * 0.14, length * 0.10, width * 0.06
        )
        # 4輪タイヤ
        for ax in (-length * 0.30, length * 0.30):
            for sy in (-1, 1):
                add_wheel(ax, sy * (width * 0.46), w_rad, width * 0.17)
        # 左右2灯ヘッドライト＆2灯テールライト
        for sy in (-1, 1):
            add_local_box(bm_head, 0.06, width * 0.20, 0.09, length * 0.50 + 0.01, sy * width * 0.30, w_rad + height * 0.22)
            add_local_box(bm_tail, 0.06, width * 0.20, 0.09, -(length * 0.50 + 0.01), sy * width * 0.30, w_rad + height * 0.22)


def add_diorama_vehicles_and_crowd(mats, cfg, plaza_w, plaza_d, rng):
    is_park = bool(cfg.get("park_base"))
    is_bowl = cfg.get("style") == "bowl"

    # 1. メイン・バック側アプローチの広幅階段＆ウェルカムゲート柱（ボウル型・中〜大型スタジアム）
    if not is_park:
        step_y_main = -(plaza_d * 0.355 if is_bowl else plaza_d * 0.365)
        step_y_back = (plaza_d * 0.355 if is_bowl else plaza_d * 0.365)
        stair_w = 5.4 if is_bowl else 4.2
        for sy_label, sy_pos, dir_y in (("Main", step_y_main, -1.0), ("Back", step_y_back, 1.0)):
            for s_idx in range(3):
                sw = stair_w - s_idx * 0.24
                sd = 0.42
                sh = 0.09 * (s_idx + 1)
                add_box(
                    f"ApproachStair_{sy_label}_{s_idx}",
                    sw, sd, sh,
                    loc=(0.0, sy_pos - dir_y * (s_idx * 0.38), 0.05 + sh * 0.5),
                    mat=mats["plinth"],
                )
            for gx in (-stair_w * 0.54, stair_w * 0.54):
                add_box(
                    f"ApproachPylon_{sy_label}_{'L' if gx < 0 else 'R'}",
                    0.26, 0.26, 1.45,
                    loc=(gx, sy_pos + dir_y * 0.25, 0.78),
                    mat=mats["dark_steel"],
                    bevel=0.03,
                )
                add_box(
                    f"ApproachPylonLight_{sy_label}_{'L' if gx < 0 else 'R'}",
                    0.28, 0.28, 0.22,
                    loc=(gx, sy_pos + dir_y * 0.25, 1.42),
                    mat=mats["trim"],
                )

    # 2. チームバス＆外周道路の精密ミニチュア車両（統合bmeshで軽量化）
    bm_bus_body = bmesh.new()
    bm_car_silver = bmesh.new()
    bm_car_navy = bmesh.new()
    bm_veh_trim = bmesh.new()
    bm_veh_glass = bmesh.new()
    bm_veh_tire = bmesh.new()
    bm_veh_head = bmesh.new()
    bm_veh_tail = bmesh.new()

    if is_park:
        # クラブバス1台＋駐車場の精密ミニチュア乗用車4台
        add_mini_vehicle(bm_bus_body, bm_veh_trim, bm_veh_glass, bm_veh_tire, bm_veh_head, bm_veh_tail, -7.8, -11.8, 0.0, 3.2, 0.96, 1.05, is_bus=True)
        for ci, cx in enumerate((6.8, 8.6, 10.4, 12.2)):
            target_bm = bm_car_navy if (ci % 2 == 1) else bm_car_silver
            add_mini_vehicle(target_bm, bm_veh_trim, bm_veh_glass, bm_veh_tire, bm_veh_head, bm_veh_tail, cx, 11.1, -math.pi / 2, 1.75, 0.86, 0.64, is_bus=False)
    else:
        road_y_s = -(plaza_d * 0.42)
        road_y_n = (plaza_d * 0.42)
        road_x_w = -(plaza_w * 0.42)
        road_x_e = (plaza_w * 0.42)

        add_mini_vehicle(bm_bus_body, bm_veh_trim, bm_veh_glass, bm_veh_tire, bm_veh_head, bm_veh_tail, -7.2, road_y_s - 0.35, 0.0, 3.6, 1.02, 1.12, is_bus=True)
        if is_bowl:
            add_mini_vehicle(bm_bus_body, bm_veh_trim, bm_veh_glass, bm_veh_tire, bm_veh_head, bm_veh_tail, 7.6, road_y_s + 0.35, math.pi, 3.4, 1.0, 1.10, is_bus=True)

        car_specs = [
            (road_x_e + 0.30, -4.5, math.pi / 2, False),
            (road_x_e - 0.32, 5.2, -math.pi / 2, True),
            (road_x_w - 0.30, 4.0, -math.pi / 2, False),
            (road_x_w + 0.32, -5.8, math.pi / 2, True),
            (-9.0, road_y_n + 0.30, math.pi, False),
            (6.5, road_y_n - 0.30, 0.0, True),
        ]
        for cx, cy, rot_z, use_navy in car_specs:
            target_bm = bm_car_navy if use_navy else bm_car_silver
            add_mini_vehicle(target_bm, bm_veh_trim, bm_veh_glass, bm_veh_tire, bm_veh_head, bm_veh_tail, cx, cy, rot_z, 1.56, 0.76, 0.58, is_bus=False)

    for obj_name, bm_buf, mat_key in [
        ("Diorama_TeamBus_Body", bm_bus_body, "trim"),
        ("Diorama_Cars_Silver", bm_car_silver, "car_silver"),
        ("Diorama_Cars_Navy", bm_car_navy, "car_navy"),
        ("Diorama_Vehicles_Trim", bm_veh_trim, "dark_steel"),
        ("Diorama_Vehicles_Glass", bm_veh_glass, "glass"),
        ("Diorama_Vehicles_Tires", bm_veh_tire, "tire"),
        ("Diorama_Vehicles_Headlights", bm_veh_head, "lamp"),
        ("Diorama_Vehicles_Taillights", bm_veh_tail, "taillight"),
    ]:
        if len(bm_buf.verts) > 0:
            create_obj_from_bmesh(obj_name, bm_buf, mats[mat_key], smooth=False)
        else:
            bm_buf.free()

    # 3. 外周広場の小さなサポーター人影（3配色グループで自然な賑わい）
    bm_crowd_club = bmesh.new()
    bm_crowd_casual = bmesh.new()
    bm_crowd_dark = bmesh.new()
    visitor_n = 18 if is_park else (48 if is_bowl else 32)

    def add_tiny_person(bm, px, py, sc):
        # 脚＋胴体＋頭部（スリムなポーン造形）
        r_leg = bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=6,
            radius1=0.07 * sc, radius2=0.095 * sc, depth=0.18 * sc
        )
        bmesh.ops.translate(bm, verts=r_leg["verts"], vec=(px, py, 0.05 + 0.09 * sc))
        r_body = bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=6,
            radius1=0.105 * sc, radius2=0.065 * sc, depth=0.22 * sc
        )
        bmesh.ops.translate(bm, verts=r_body["verts"], vec=(px, py, 0.05 + 0.27 * sc))
        r_head = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.07 * sc)
        bmesh.ops.translate(bm, verts=r_head["verts"], vec=(px, py, 0.05 + 0.43 * sc))

    approach_spots = [
        (0.0, -(plaza_d * 0.35), 4.6, 1.5),
        (0.0, (plaza_d * 0.35), 4.2, 1.4),
        (-(plaza_w * 0.36), -2.5, 1.5, 3.2),
        ((plaza_w * 0.36), 2.5, 1.5, 3.2),
    ]
    if is_park:
        approach_spots = [
            (-1.5, -10.8, 5.2, 1.4),
            (6.5, -10.2, 3.0, 1.4),
        ]

    for i in range(visitor_n):
        sx, sy, spread_x, spread_y = approach_spots[i % len(approach_spots)]
        px = sx + float(rng.uniform(-spread_x, spread_x))
        py = sy + float(rng.uniform(-spread_y, spread_y))
        sc = float(rng.uniform(0.88, 1.14))
        mod = i % 3
        target_bm = bm_crowd_club if mod == 0 else (bm_crowd_casual if mod == 1 else bm_crowd_dark)
        add_tiny_person(target_bm, px, py, sc)

    for obj_name, bm_buf, mat_key in [
        ("PlazaVisitors_Club", bm_crowd_club, "trim"),
        ("PlazaVisitors_Casual", bm_crowd_casual, "car_silver"),
        ("PlazaVisitors_Dark", bm_crowd_dark, "car_navy"),
    ]:
        if len(bm_buf.verts) > 0:
            create_obj_from_bmesh(obj_name, bm_buf, mats[mat_key], smooth=False)
        else:
            bm_buf.free()


# ==========================================================================
# Classic Lattice Floodlight Tower (Tiers 1..5)
# ==========================================================================
def build_floodlight_tower(name, x, y, height, style="lattice", mats=None):
    if style == "pole":
        add_cylinder(f"{name}_Pole", 0.14, 0.09, height, segs=8, loc=(x, y, height / 2), mat=mats["steel"])
    else:
        bot_r = 0.56 if style == "tall_lattice" else 0.44
        top_r = 0.22
        corners_bot = [(x + sx * bot_r, y + sy * bot_r, 0.05) for sx in (-1, 1) for sy in (-1, 1)]
        corners_top = [(x + sx * top_r, y + sy * top_r, height) for sx in (-1, 1) for sy in (-1, 1)]
        for i in range(4):
            add_tube_between(f"{name}_Leg_{i}", corners_bot[i], corners_top[i], 0.065, 0.048, segs=6, mat=mats["steel"])
        for zf in (0.25, 0.50, 0.75, 0.94):
            r = bot_r + (top_r - bot_r) * zf
            z = height * zf
            pts = [(x - r, y - r, z), (x + r, y - r, z), (x + r, y + r, z), (x - r, y + r, z)]
            for i in range(4):
                add_tube_between(f"{name}_Tie_{zf}_{i}", pts[i], pts[(i + 1) % 4], 0.036, segs=5, mat=mats["dark_steel"])

    head_pos = Vector((x, y, height))
    aim = (Vector((0, 0, 0.2)) - head_pos).normalized()
    rot_z = math.atan2(aim.y, aim.x) - math.pi / 2
    hw = 2.4 if style == "tall_lattice" else (1.9 if style == "lattice" else 1.25)
    hh = 1.25 if style == "tall_lattice" else (0.95 if style == "lattice" else 0.62)
    add_box(f"{name}_HeadFrame", hw + 0.18, 0.26, hh + 0.18, loc=(x, y, height), rot=(-0.45, 0, rot_z), mat=mats["dark_steel"])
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


# ==========================================================================
# Rectilinear Stands (1. community_park .. 5. compact_fortress)
# ==========================================================================
def build_rect_stand(name, length, depth, height, tiers, loc_xy, rot_z, mats, cfg,
                     has_roof=True, wall_mat=None, gable_entrance=False, exo_frames=False,
                     fortress_arches=False):
    parent = bpy.data.objects.new(name, None)
    parent.location = (loc_xy[0], loc_xy[1], 0.0)
    parent.rotation_euler = (0.0, 0.0, rot_z)
    bpy.context.collection.objects.link(parent)

    def attach(obj):
        if obj is not None:
            obj.parent = parent
        return obj

    wmat = wall_mat if wall_mat is not None else mats["wall"]

    attach(add_box(f"{name}_Wall", length, 0.52, height, loc=(0, depth / 2, height / 2), mat=wmat, bevel=0.04))

    rib_count = max(4, int(length / 2.3))
    for r in range(rib_count + 1):
        rx = -length / 2 + (r / rib_count) * length
        attach(add_box(f"{name}_Rib_{r}", 0.24, 0.72, height + 0.16, loc=(rx, depth / 2 + 0.08, height / 2), mat=mats["dark_steel"]))

    for sx in (-length / 2, length / 2):
        attach(add_box(f"{name}_Side_{sx}", 0.34, depth, height * 0.90, loc=(sx, 0, height * 0.45), mat=wmat))

    steps = max(9, tiers * 6)
    step_d = (depth - 0.55) / steps
    step_h = (height - 0.50) / steps
    for s in range(steps):
        z = 0.36 + s * step_h
        y = -depth / 2 + 0.36 + s * step_d
        attach(add_box(f"{name}_Step_{s}", length - 0.48, step_d + 0.08, step_h + 0.12, loc=(0, y, z), mat=mats["seats"]))
    # 最前列の安全手すりバー
    attach(add_box(f"{name}_FrontRail", length - 0.48, 0.06, 0.22, loc=(0, -depth / 2 + 0.28, 0.46), mat=mats["steel"]))

    if tiers >= 2:
        for t in range(1, tiers):
            ty = -depth / 2 + (depth * t) / tiers
            tz = (height * t) / tiers
            attach(add_box(f"{name}_Fascia_{t}", length - 0.24, 0.24, 0.24, loc=(0, ty, tz), mat=mats["trim"]))

    if gable_entrance:
        gw = min(length * 0.34, 5.6)
        attach(add_box(f"{name}_EntBlock", gw, 1.35, height + 0.55, loc=(0, depth / 2 + 0.55, (height + 0.55) / 2), mat=wmat, bevel=0.04))
        attach(add_gable_roof(f"{name}_EntGable", gw + 0.3, 1.65, 1.15, (0, depth / 2 + 0.55, height + 0.52), 0.0, mats["roof"]))

    if has_roof:
        roof_d = depth * 1.15
        trim_h = 0.30 if cfg.get("bold_roof_trim") else 0.18
        attach(add_box(f"{name}_Roof", length + 0.55, roof_d, 0.20, loc=(0, -0.20, height + 0.32), rot=(-0.06, 0, 0), mat=mats["roof"], bevel=0.03))
        attach(add_box(f"{name}_Trim", length + 0.60, 0.26, trim_h, loc=(0, -roof_d / 2 - 0.20, height + 0.18), mat=mats["trim"]))

        truss_n = max(4, int(length / 2.4))
        for tr in range(truss_n + 1):
            tx = -length / 2 + (tr / truss_n) * length
            attach(add_box(f"{name}_Truss_{tr}", 0.14, roof_d + 0.20, 0.24, loc=(tx, -0.20, height + 0.48), rot=(-0.06, 0, 0), mat=mats["steel"]))

            if exo_frames:
                p_base = (tx, depth / 2 + 0.85, 0.08)
                p_top = (tx, depth / 2 + 0.10, height + 1.35)
                p_front = (tx, -roof_d / 2 - 0.10, height + 0.42)
                attach(add_tube_between(f"{name}_ExoPost_{tr}", p_base, p_top, 0.11, 0.09, segs=6, mat=mats["steel"]))
                attach(add_tube_between(f"{name}_ExoTie_{tr}", p_top, p_front, 0.08, 0.07, segs=6, mat=mats["steel"]))

            if fortress_arches and tr % 2 == 0:
                p_b = (tx, depth / 2 + 0.48, 0.08)
                p_t1 = (tx, depth / 2 + 0.38, height + 1.15)
                p_t2 = (tx, -roof_d / 2 - 0.22, height + 0.95)
                attach(add_tube_between(f"{name}_FortPost_{tr}", p_b, p_t1, 0.13, 0.11, segs=6, mat=mats["dark_steel"]))
                attach(add_tube_between(f"{name}_FortBeam_{tr}", p_t1, p_t2, 0.12, 0.10, segs=6, mat=mats["dark_steel"]))

        if cfg.get("bold_roof_trim"):
            attach(add_box(f"{name}_OuterTrim", length + 0.62, 0.22, 0.24, loc=(0, depth / 2 + 0.24, height + 0.32), mat=mats["trim"]))
            attach(add_box(f"{name}_RoofLED", length * 0.90, 0.18, 0.14, loc=(0, -roof_d / 2 + 0.28, height + 0.06), mat=mats["lamp"]))


def build_rectilinear_stadium(mats, cfg):
    pitch_w, pitch_d = 16.0, 11.0
    h = cfg["stand_height"]
    d = cfg["stand_depth"]
    tiers = cfg["tiers"]
    gap = 0.85 if cfg.get("tight_fortress") else 1.15
    off_y = pitch_d / 2 + gap + d / 2
    off_x = pitch_w / 2 + gap + d / 2
    sides = cfg["sides"]

    exo = bool(cfg.get("exo_frames"))
    fort = bool(cfg.get("fortress_arches"))

    if sides.get("main"):
        main_wall = mats["brick"] if cfg.get("main_brick") else mats["wall"]
        build_rect_stand(
            "Stand_Main", 16.6, d, h, tiers, (0, -off_y), math.pi, mats, cfg,
            has_roof=True, wall_mat=main_wall,
            gable_entrance=bool(cfg.get("main_gable")),
            exo_frames=exo, fortress_arches=fort
        )

    if sides.get("back"):
        build_rect_stand(
            "Stand_Back", 16.6, d, h, tiers, (0, off_y), 0.0, mats, cfg,
            has_roof=True, gable_entrance=bool(cfg.get("back_gable")),
            exo_frames=exo, fortress_arches=fort
        )
    else:
        add_box("Clubhouse", 5.0, 3.0, 2.2, loc=(11.2, -(pitch_d / 2 + 2.4), 1.12), mat=mats["brick"], bevel=0.05)
        add_gable_roof("Clubhouse_Roof", 5.4, 3.4, 0.85, (11.2, -(pitch_d / 2 + 2.4), 2.22), 0.0, mats["roof"])
        add_box("Fence_North", 17.6, 0.14, 0.72, loc=(0, pitch_d / 2 + 1.35, 0.40), mat=mats["dark_steel"])
        add_box("Fence_West", 0.14, 12.2, 0.72, loc=(-(pitch_w / 2 + 1.35), 0, 0.40), mat=mats["dark_steel"])
        add_box("Fence_East", 0.14, 12.2, 0.72, loc=((pitch_w / 2 + 1.35), 0, 0.40), mat=mats["dark_steel"])

    if sides.get("left"):
        build_rect_stand(
            "Stand_West", 11.6, d * 0.92, h * 0.95, tiers, (-off_x, 0), math.pi / 2, mats, cfg,
            has_roof=True, exo_frames=exo, fortress_arches=fort
        )
    if sides.get("right"):
        build_rect_stand(
            "Stand_East", 11.6, d * 0.92, h * 0.95, tiers, (off_x, 0), -math.pi / 2, mats, cfg,
            has_roof=True, exo_frames=exo, fortress_arches=fort
        )

    if cfg.get("corner_brick_walls"):
        for sx in (-1, 1):
            for sy in (-1, 1):
                cx = sx * (off_x + d * 0.15)
                cy = sy * (off_y + d * 0.15)
                add_box(f"CornerWallX_{sx}_{sy}", d * 0.9, 0.35, 1.35, loc=(cx, cy, 0.70), mat=mats["brick"])
                add_box(f"CornerWallY_{sx}_{sy}", 0.35, d * 0.9, 1.35, loc=(cx, cy, 0.70), mat=mats["brick"])

    fl_style = cfg.get("floodlight_style", "lattice")
    th = cfg.get("tower_height", 10.5)
    tx_off = pitch_w / 2 + 2.35
    ty_off = pitch_d / 2 + 2.35
    for sx in (-1, 1):
        for sy in (-1, 1):
            build_floodlight_tower(f"Tower_{sx}_{sy}", sx * tx_off, sy * ty_off, th, style=fl_style, mats=mats)

    sb = cfg.get("scoreboard", 0)
    if sb == 1:
        build_scoreboard("Scoreboard_N", (0, pitch_d / 2 + d + 0.65, h + 1.35), 0.0, mats)
    elif sb >= 2:
        build_scoreboard("Scoreboard_W", (-(pitch_w / 2 + d + 0.45), 0, h + 1.25), -math.pi / 2, mats)
        build_scoreboard("Scoreboard_E", ((pitch_w / 2 + d + 0.45), 0, h + 1.25), math.pi / 2, mats)


# ==========================================================================
# Oval / Bowl Stadium Builder (6. modern_bowl, 7. sky_arch_dome, 8. grand_cathedral)
# ==========================================================================
def build_bowl_stadium(mats, cfg):
    segs = 96
    power = cfg.get("bowl_power", 2.08)
    tiers = cfg["tiers"]
    height = cfg["stand_height"]
    depth = cfg["stand_depth"]

    inner_rx, inner_ry = 9.5, 6.9
    outer_rx, outer_ry = inner_rx + depth, inner_ry + depth

    # Rectangular pitch-hugging inner seating footprint morphing smoothly to oval outer wall
    seat_in_rx, seat_in_ry = 9.05, 6.72
    seat_in_power = 12.0

    def seat_power_at(t: float) -> float:
        return power + (seat_in_power - power) * ((1.0 - max(0.0, min(1.0, t))) ** 1.35)

    # 1. Stepped seating bowl (rectangular near pitch so no gap shows at corners, blending to oval wall)
    steps_per_tier = 7
    total_steps = tiers * steps_per_tier
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for s in range(total_steps):
        tier_idx = s // steps_per_tier
        t0 = s / total_steps
        t1 = (s + 1) / total_steps
        setback = tier_idx * 0.22
        r0x = seat_in_rx + (outer_rx + 0.18 - seat_in_rx) * t0 + setback * 0.25 * (1.0 - t0)
        r0y = seat_in_ry + (outer_ry + 0.18 - seat_in_ry) * t0 + setback * 0.25 * (1.0 - t0)
        r1x = seat_in_rx + (outer_rx + 0.18 - seat_in_rx) * t1 + setback * 0.25 * (1.0 - t1)
        r1y = seat_in_ry + (outer_ry + 0.18 - seat_in_ry) * t1 + setback * 0.25 * (1.0 - t1)
        p0 = seat_power_at(t0)
        p1 = seat_power_at(t1)
        z0 = 0.34 + (height - 0.52) * t0
        z1 = 0.34 + (height - 0.52) * t1

        ring_in_bot, ring_in_top, ring_out_top = [], [], []
        for i in range(segs):
            ang = (i / segs) * math.tau
            x0, y0 = superellipse_pt(ang, r0x, r0y, p0)
            x1, y1 = superellipse_pt(ang, r1x, r1y, p1)
            bot_z = 0.08 if s == 0 else max(0.14, z0 - 0.24)
            ring_in_bot.append(bm.verts.new((x0, y0, bot_z)))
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

    for t in range(1, tiers):
        frac = t / tiers
        rx = seat_in_rx + (outer_rx + 0.18 - seat_in_rx) * frac
        ry = seat_in_ry + (outer_ry + 0.18 - seat_in_ry) * frac
        pt = seat_power_at(frac)
        zt = 0.34 + (height - 0.52) * frac
        bm_v = bmesh.new()
        pts = []
        band_h = 0.32 if cfg.get("vip_band") else 0.16
        for i in range(segs):
            ang = (i / segs) * math.tau
            x, y = superellipse_pt(ang, rx - 0.06, ry - 0.06, pt)
            pts.append((bm_v.verts.new((x, y, zt - band_h)), bm_v.verts.new((x, y, zt + band_h))))
        for i in range(segs):
            j = (i + 1) % segs
            bm_v.faces.new((pts[i][0], pts[j][0], pts[j][1], pts[i][1]))
        create_obj_from_bmesh(f"Bowl_Tier_Band_{t}", bm_v, mats["warm_glow"] if cfg.get("vip_band") else mats["trim"], smooth=True)

    # 2. Warm-lit glazed curtain wall facade
    facade_extra = 0.85 if cfg.get("wide_concourse") else 0.55
    bm_wall = bmesh.new()
    uv_w = bm_wall.loops.layers.uv.new("UVMap")
    v_bot_out, v_top_out, v_top_in, v_bot_in = [], [], [], []
    for i in range(segs):
        ang = (i / segs) * math.tau
        xo, yo = superellipse_pt(ang, outer_rx + facade_extra, outer_ry + facade_extra, power)
        xot, yot = superellipse_pt(ang, outer_rx + facade_extra + 0.18, outer_ry + facade_extra + 0.18, power)
        xi, yi = superellipse_pt(ang, outer_rx, outer_ry, power)
        v_bot_out.append(bm_wall.verts.new((xo, yo, 0.04)))
        v_top_out.append(bm_wall.verts.new((xot, yot, height)))
        v_top_in.append(bm_wall.verts.new((xi, yi, height)))
        v_bot_in.append(bm_wall.verts.new((xi, yi, 0.04)))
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

    fin_n = 40
    for i in range(fin_n):
        ang = (i / fin_n) * math.tau
        xb, yb = superellipse_pt(ang, outer_rx + facade_extra + 0.10, outer_ry + facade_extra + 0.10, power)
        xt, yt = superellipse_pt(ang, outer_rx + facade_extra + 0.36, outer_ry + facade_extra + 0.36, power)
        add_tube_between(f"ExoFin_{i}", (xb, yb, 0.06), (xt, yt, height + 0.18), 0.12, 0.09, segs=6, mat=mats["steel"])

    ring_fracs = (0.34, 0.68, 0.99) if tiers >= 3 else (0.50, 0.99)
    for k, z_frac in enumerate(ring_fracs):
        z_r = height * z_frac
        r_pad = facade_extra + 0.14 + 0.24 * z_frac
        bm_r = bmesh.new()
        r_pts = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            x1, y1 = superellipse_pt(ang, outer_rx + r_pad + 0.22, outer_ry + r_pad + 0.22, power)
            x2, y2 = superellipse_pt(ang, outer_rx + r_pad - 0.10, outer_ry + r_pad - 0.10, power)
            r_pts.append((
                bm_r.verts.new((x1, y1, z_r - 0.12)),
                bm_r.verts.new((x1, y1, z_r + 0.12)),
                bm_r.verts.new((x2, y2, z_r + 0.12)),
                bm_r.verts.new((x2, y2, z_r - 0.12)),
            ))
        for i in range(segs):
            j = (i + 1) % segs
            bm_r.faces.new((r_pts[i][0], r_pts[j][0], r_pts[j][1], r_pts[i][1]))
            bm_r.faces.new((r_pts[i][1], r_pts[j][1], r_pts[j][2], r_pts[i][2]))
        ring_mat = mats["trim"] if k == len(ring_fracs) - 1 else mats["dark_steel"]
        create_obj_from_bmesh(f"Facade_Deck_{k}", bm_r, ring_mat, smooth=True)

    # 3. Smooth curved ring roof + inner glass visor
    if cfg.get("mega_roof"):
        # grand_cathedral: wide open central aperture so 3-tier seating & floodlights shine clearly onto the pitch
        roof_in_rx = inner_rx + 1.65
        roof_in_ry = inner_ry + 1.25
        roof_mid_rx = roof_in_rx + 1.25
        roof_mid_ry = roof_in_ry + 0.95
        roof_out_rx = outer_rx + facade_extra + 0.25
        roof_out_ry = outer_ry + facade_extra + 0.25
    else:
        roof_in_rx = inner_rx - 0.20
        roof_in_ry = inner_ry - 0.15
        roof_mid_rx = inner_rx + 1.25
        roof_mid_ry = inner_ry + 1.05
        roof_out_rx = outer_rx + facade_extra + 0.75
        roof_out_ry = outer_ry + facade_extra + 0.75

    z_in = height + 0.68
    z_out = height + 0.12
    thick = 0.26 if cfg.get("mega_roof") else 0.22

    def dome_roof_radii(ang: float):
        """
        For sky_arch_dome (wembley_side_arch): smoothly flare/open the roof outer & inner
        span toward the arch flank (-X side, cos(ang) < 0) so the roof opens toward the arch.
        """
        if cfg.get("wembley_side_arch"):
            arch_side_factor = max(0.0, -math.cos(ang)) ** 1.35
            flare_out = 1.45 * arch_side_factor
            flare_in = -0.55 * arch_side_factor
            return (
                roof_in_rx + flare_in,
                roof_in_ry + flare_in * 0.85,
                roof_mid_rx + flare_out * 0.55,
                roof_mid_ry + flare_out * 0.45,
                roof_out_rx + flare_out,
                roof_out_ry + flare_out * 0.85,
            )
        return roof_in_rx, roof_in_ry, roof_mid_rx, roof_mid_ry, roof_out_rx, roof_out_ry

    bm_rf = bmesh.new()
    uv_rf = bm_rf.loops.layers.uv.new("UVMap")
    ri_b, ri_t, rm_t, ro_t, ro_b = [], [], [], [], []
    for i in range(segs):
        ang = (i / segs) * math.tau
        _, _, r_mx, r_my, r_ox, r_oy = dome_roof_radii(ang)
        xi, yi = superellipse_pt(ang, r_mx, r_my, power)
        xm, ym = superellipse_pt(ang, (r_mx + r_ox) * 0.5, (r_my + r_oy) * 0.5, power)
        xo, yo = superellipse_pt(ang, r_ox, r_oy, power)
        zi = z_in - (z_in - z_out) * 0.18
        zm = z_in + 0.22
        ri_b.append(bm_rf.verts.new((xi, yi, zi - thick)))
        ri_t.append(bm_rf.verts.new((xi, yi, zi)))
        rm_t.append(bm_rf.verts.new((xm, ym, zm)))
        ro_t.append(bm_rf.verts.new((xo, yo, z_out)))
        ro_b.append(bm_rf.verts.new((xo, yo, z_out - thick)))
    for i in range(segs):
        j = (i + 1) % segs
        u0, u1 = (i / segs) * 18.0, ((i + 1) / segs) * 18.0
        for quad in (
            (ri_t[i], ri_t[j], rm_t[j], rm_t[i]),
            (rm_t[i], rm_t[j], ro_t[j], ro_t[i]),
            (ro_b[i], ro_b[j], ri_b[j], ri_b[i]),
            (ro_t[i], ro_t[j], ro_b[j], ro_b[i]),
        ):
            f = bm_rf.faces.new(quad)
            for loop, uv in zip(f.loops, [(u0, 0), (u1, 0), (u1, 1), (u0, 1)]):
                loop[uv_rf].uv = uv
    create_obj_from_bmesh("Bowl_Roof_Outer", bm_rf, mats["roof"], smooth=True)

    bm_vis = bmesh.new()
    vi_t, vm_t = [], []
    for i in range(segs):
        ang = (i / segs) * math.tau
        r_ix, r_iy, r_mx, r_my, _, _ = dome_roof_radii(ang)
        xi, yi = superellipse_pt(ang, r_ix, r_iy, power)
        xm, ym = superellipse_pt(ang, r_mx, r_my, power)
        zm = z_in - (z_in - z_out) * 0.18
        vi_t.append(bm_vis.verts.new((xi, yi, z_in)))
        vm_t.append(bm_vis.verts.new((xm, ym, zm)))
    for i in range(segs):
        j = (i + 1) % segs
        bm_vis.faces.new((vi_t[i], vi_t[j], vm_t[j], vm_t[i]))
    create_obj_from_bmesh("Bowl_Roof_Skylight", bm_vis, mats["glass_visor"], smooth=True)

    if not cfg.get("smooth_donut_roof"):
        truss_n = 32
        for i in range(truss_n):
            ang = (i / truss_n) * math.tau
            r_ix, r_iy, _, _, r_ox, r_oy = dome_roof_radii(ang)
            xi, yi = superellipse_pt(ang, r_ix, r_iy, power)
            xo, yo = superellipse_pt(ang, r_ox, r_oy, power)
            add_tube_between(f"RoofTruss_{i}", (xi, yi, z_in + 0.12), (xo, yo, z_out + 0.16), 0.09, segs=6, mat=mats["steel"])

    bm_led = bmesh.new()
    l_pts = []
    for i in range(segs):
        ang = (i / segs) * math.tau
        r_ix, r_iy, _, _, _, _ = dome_roof_radii(ang)
        x1, y1 = superellipse_pt(ang, r_ix + 0.12, r_iy + 0.12, power)
        x2, y2 = superellipse_pt(ang, r_ix + 0.36, r_iy + 0.36, power)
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

    # 7. sky_arch_dome: Wembley-style SIDE-EDGE lattice arch along the -X flank, opening roof toward arch
    if cfg.get("wembley_side_arch"):
        arch_segs = 40
        span_y = outer_ry + facade_extra + 1.4
        base_x = -(outer_rx * 0.42)
        peak_x = -(outer_rx + 2.45)
        peak_z = height + 9.4
        base_z = 0.25

        pts_top, pts_bl, pts_br = [], [], []
        for i in range(arch_segs + 1):
            t = i / arch_segs
            ang = math.pi * t
            s = math.sin(ang)
            y = -math.cos(ang) * span_y
            x = base_x + (peak_x - base_x) * (s ** 0.85)
            z = base_z + (peak_z - base_z) * s
            spread = 0.48 * (0.35 + 0.65 * s)
            pts_top.append((x - 0.22 * s, y, z + 0.62 * s + 0.20))
            pts_bl.append((x + spread, y, z - 0.28 * s))
            pts_br.append((x - spread, y, z - 0.28 * s))

        for end_y in (-span_y, span_y):
            add_box(f"ArchAbut_{end_y:.1f}", 1.8, 1.3, 1.4, loc=(base_x, end_y, 0.70), mat=mats["dark_steel"], bevel=0.10)

        for i in range(arch_segs):
            add_tube_between(f"Arch_Top_{i}", pts_top[i], pts_top[i + 1], 0.21, segs=8, mat=mats["steel"])
            add_tube_between(f"Arch_BL_{i}", pts_bl[i], pts_bl[i + 1], 0.15, segs=8, mat=mats["steel"])
            add_tube_between(f"Arch_BR_{i}", pts_br[i], pts_br[i + 1], 0.15, segs=8, mat=mats["steel"])
            add_tube_between(f"Arch_DiagL_{i}", pts_bl[i], pts_top[i + 1], 0.08, segs=5, mat=mats["steel"])
            add_tube_between(f"Arch_DiagR_{i}", pts_br[i], pts_top[i + 1], 0.08, segs=5, mat=mats["steel"])
            add_tube_between(f"Arch_Cross_{i}", pts_bl[i], pts_br[i], 0.07, segs=5, mat=mats["steel"])
            if i % 2 == 0 and 5 <= i <= arch_segs - 5:
                cy = pts_bl[i][1]
                frac = max(-0.92, min(0.92, cy / roof_in_ry))
                # Connect cleanly to the flared inner roof edge on the -X arch side
                ang_approx = math.atan2(cy, -abs(peak_x))
                r_ix_c, r_iy_c, _, _, _, _ = dome_roof_radii(ang_approx)
                cx_in = -(max(0.04, 1.0 - abs(frac) ** power) ** (1.0 / power)) * r_ix_c
                add_tube_between(f"Arch_CableIn_{i}", pts_bl[i], (cx_in, cy * 0.92, z_in), 0.036, segs=5, mat=mats["steel"])

    # 8. grand_cathedral: 4 integrated A-frame twin-buttress corner floodlight pylons
    #    hugging the exterior facade and rising steeply (~65 deg) so the floodlights face the pitch, not the roof
    if cfg.get("corner_pylons"):
        d_bot = 0.145
        d_knee = 0.135
        d_top = 0.082
        knee_z = z_out + 0.36
        top_z = z_in + 3.25
        for idx, ang_deg in enumerate((38, 142, 218, 322)):
            ang = math.radians(ang_deg)
            out_rad = Vector((math.cos(ang), math.sin(ang), 0.0)).normalized()
            in_rad = -out_rad

            bot_pts, knee_pts, top_pts = [], [], []
            for side_idx, sign in enumerate((-1.0, 1.0)):
                a_bot = ang + sign * d_bot
                a_knee = ang + sign * d_knee
                a_top = ang + sign * d_top

                bx, by = superellipse_pt(a_bot, outer_rx + facade_extra + 0.36, outer_ry + facade_extra + 0.36, power)
                kx, ky = superellipse_pt(a_knee, roof_out_rx + 0.16, roof_out_ry + 0.16, power)
                # Steep ~65-deg inward cant above the outer roof edge so the lamp bank faces the pitch
                tx, ty = superellipse_pt(a_top, roof_out_rx - 1.35, roof_out_ry - 1.15, power)

                p_bot = Vector((bx, by, 0.04))
                p_knee = Vector((kx, ky, knee_z))
                p_top = Vector((tx, ty, top_z))
                bot_pts.append(p_bot)
                knee_pts.append(p_knee)
                top_pts.append(p_top)

                # Thick rectangular architectural buttress leg hugging the facade
                add_beam_between(
                    f"ButtressLeg_{idx}_{side_idx}",
                    p_bot, p_knee,
                    0.82, 0.96, 0.76, 0.88,
                    up_hint=out_rad, mat=mats["steel"]
                )
                # Steep canted rectangular upper arm rising above the roof edge
                add_beam_between(
                    f"ButtressArm_{idx}_{side_idx}",
                    p_knee, p_top,
                    0.74, 0.82, 0.54, 0.60,
                    up_hint=out_rad, mat=mats["steel"]
                )
                # Club-color spine accent on the outer face of the leg
                add_beam_between(
                    f"ButtressTrim_{idx}_{side_idx}",
                    p_bot + out_rad * 0.48 + Vector((0, 0, 0.20)),
                    p_knee + out_rad * 0.44,
                    0.22, 0.16, 0.20, 0.16,
                    up_hint=out_rad, mat=mats["trim"]
                )

            # Top architectural header beam connecting the two A-frame arms
            p_top_l, p_top_r = top_pts[0], top_pts[1]
            p_knee_l, p_knee_r = knee_pts[0], knee_pts[1]
            add_beam_between(
                f"ButtressHeader_{idx}",
                p_top_l, p_top_r,
                0.54, 0.60, 0.54, 0.60,
                up_hint=Vector((0, 0, 1)), mat=mats["steel"]
            )

            # Integrated trapezoidal floodlight housing & LED panel built directly between the steep A-frame arms
            # (angled ~22 deg below horizontal, aiming directly into the pitch instead of down at the roof)
            p_low_l = p_top_l.lerp(p_knee_l, 0.38)
            p_low_r = p_top_r.lerp(p_knee_r, 0.38)
            inset_t = 0.05
            f_tl = p_top_l.lerp(p_top_r, inset_t) + Vector((0, 0, -0.18))
            f_tr = p_top_r.lerp(p_top_l, inset_t) + Vector((0, 0, -0.18))
            f_bl = p_low_l.lerp(p_low_r, inset_t)
            f_br = p_low_r.lerp(p_low_l, inset_t)

            # Housing depth extends cleanly outward along the buttress back
            back_off = out_rad * 0.56 + Vector((0, 0, 0.18))
            bm_h = bmesh.new()
            vf = [bm_h.verts.new(p) for p in (f_bl, f_br, f_tr, f_tl)]
            vb = [bm_h.verts.new(p + back_off) for p in (f_bl, f_br, f_tr, f_tl)]
            bm_h.faces.new((vf[0], vf[1], vf[2], vf[3]))
            bm_h.faces.new((vb[3], vb[2], vb[1], vb[0]))
            for i in range(4):
                j = (i + 1) % 4
                bm_h.faces.new((vf[i], vb[i], vb[j], vf[j]))
            create_obj_from_bmesh(f"WingPylonLampFrame_{idx}", bm_h, mats["dark_steel"], smooth=False)

            # Glowing LED floodlight face flush on the pitch-facing side of the housing
            front_off = in_rad * 0.12 + Vector((0, 0, -0.04))
            l_tl = f_tl.lerp(f_tr, 0.06).lerp(f_bl.lerp(f_br, 0.06), 0.08) + front_off
            l_tr = f_tr.lerp(f_tl, 0.06).lerp(f_br.lerp(f_bl, 0.06), 0.08) + front_off
            l_bl = f_bl.lerp(f_br, 0.06).lerp(f_tl.lerp(f_tr, 0.06), 0.08) + front_off
            l_br = f_br.lerp(f_bl, 0.06).lerp(f_tr.lerp(f_tl, 0.06), 0.08) + front_off
            bm_l = bmesh.new()
            vlf = [bm_l.verts.new(p) for p in (l_bl, l_br, l_tr, l_tl)]
            vlb = [bm_l.verts.new(p - front_off * 1.4) for p in (l_bl, l_br, l_tr, l_tl)]
            bm_l.faces.new((vlf[0], vlf[1], vlf[2], vlf[3]))
            bm_l.faces.new((vlb[3], vlb[2], vlb[1], vlb[0]))
            for i in range(4):
                j = (i + 1) % 4
                bm_l.faces.new((vlf[i], vlb[i], vlb[j], vlf[j]))
            create_obj_from_bmesh(f"WingPylonLamp_{idx}", bm_l, mats["lamp"], smooth=False)

    build_scoreboard("Scoreboard_W", (-(inner_rx + 0.55), 0, height - 0.25), -math.pi / 2, mats)
    build_scoreboard("Scoreboard_E", ((inner_rx + 0.55), 0, height - 0.25), math.pi / 2, mats)


# ==========================================================================
# All 8 Stadium Presets (Matched to stadium_reference_sheet.png)
# ==========================================================================
STADIUM_SPECS = [
    {
        "id": "community_park",
        "style": "rect",
        "park_base": True,
        "tiers": 1,
        "stand_height": 2.0,
        "stand_depth": 2.5,
        "sides": {"main": True, "back": False, "left": False, "right": False},
        "main_brick": True,
        "wall_style": "concrete",
        "wall_color": (0.34, 0.39, 0.45, 1.0),
        "roof_color": (0.40, 0.45, 0.51, 1.0),
        "floodlight_style": "pole",
        "tower_height": 7.2,
        "scoreboard": 0,
        "trees": 14,
        "street_lamps": 6,
    },
    {
        "id": "borough_ground",
        "style": "rect",
        "tiers": 1,
        "stand_height": 2.5,
        "stand_depth": 3.0,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "main_brick": True,
        "main_gable": True,
        "corner_brick_walls": True,
        "wall_style": "concrete",
        "wall_color": (0.30, 0.35, 0.41, 1.0),
        "roof_color": (0.42, 0.48, 0.55, 1.0),
        "floodlight_style": "lattice",
        "tower_height": 9.8,
        "scoreboard": 1,
        "trees": 10,
        "street_lamps": 8,
    },
    {
        "id": "county_arena",
        "style": "rect",
        "tiers": 2,
        "stand_height": 3.5,
        "stand_depth": 3.7,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "exo_frames": True,
        "wall_style": "concrete",
        "wall_color": (0.26, 0.32, 0.39, 1.0),
        "roof_color": (0.48, 0.54, 0.62, 1.0),
        "floodlight_style": "lattice",
        "tower_height": 11.0,
        "scoreboard": 1,
        "trees": 10,
        "street_lamps": 10,
    },
    {
        "id": "heritage_ground",
        "style": "rect",
        "tiers": 2,
        "stand_height": 4.1,
        "stand_depth": 4.1,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "main_brick": True,
        "main_gable": True,
        "corner_brick_walls": True,
        "wall_style": "brick",
        "wall_color": (0.94, 0.78, 0.72, 1.0),
        "roof_color": (0.44, 0.50, 0.57, 1.0),
        "floodlight_style": "tall_lattice",
        "tower_height": 12.2,
        "scoreboard": 1,
        "trees": 8,
        "street_lamps": 10,
    },
    {
        "id": "compact_fortress",
        "style": "rect",
        "tiers": 2,
        "stand_height": 4.9,
        "stand_depth": 4.1,
        "tight_fortress": True,
        "bold_roof_trim": True,
        "fortress_arches": True,
        "corner_brick_walls": True,
        "sides": {"main": True, "back": True, "left": True, "right": True},
        "wall_style": "brick",
        "wall_color": (0.90, 0.74, 0.68, 1.0),
        "roof_color": (0.38, 0.44, 0.52, 1.0),
        "floodlight_style": "tall_lattice",
        "tower_height": 12.6,
        "scoreboard": 2,
        "trees": 8,
        "street_lamps": 12,
    },
    {
        "id": "modern_bowl",
        "style": "bowl",
        "bowl_power": 2.05,
        "wide_concourse": True,
        "smooth_donut_roof": True,
        "tiers": 2,
        "stand_height": 4.9,
        "stand_depth": 4.7,
        "roof_color": (0.58, 0.64, 0.71, 1.0),
        "trees": 12,
        "street_lamps": 12,
    },
    {
        "id": "sky_arch_dome",
        "style": "bowl",
        "bowl_power": 2.18,
        "vip_band": True,
        "wembley_side_arch": True,
        "tiers": 2,
        "stand_height": 5.3,
        "stand_depth": 5.0,
        "roof_color": (0.60, 0.66, 0.74, 1.0),
        "trees": 12,
        "street_lamps": 14,
    },
    {
        "id": "grand_cathedral",
        "style": "bowl",
        "bowl_power": 2.35,
        "vip_band": True,
        "corner_pylons": True,
        "mega_roof": True,
        "tiers": 3,
        "stand_height": 6.6,
        "stand_depth": 5.9,
        "roof_color": (0.56, 0.63, 0.71, 1.0),
        "trees": 14,
        "street_lamps": 16,
    },
]


def build_and_export(spec):
    clear_scene()
    sid = spec["id"]
    default_primary = (0.18, 0.80, 0.44, 1.0)
    default_secondary = (0.95, 0.61, 0.07, 1.0)

    img_pitch = gen_pitch_image()
    img_brick = gen_brick_image(with_windows=True)
    img_concrete = gen_concrete_image()
    img_facade_glass = gen_facade_glass_image()
    img_roof = gen_roof_metal_image()
    img_seats = gen_seats_neutral_image()
    img_plaza = gen_diorama_plaza_image(park_mode=bool(spec.get("park_base")))
    img_sb = gen_scoreboard_image()

    mats = {
        "plinth_soil": make_pbr_mat("Mat_PlinthSoil", (0.20, 0.15, 0.12, 1.0), metallic=0.02, roughness=0.92),
        "plinth": make_pbr_mat("Mat_Plinth", (0.12, 0.15, 0.19, 1.0), metallic=0.14, roughness=0.76),
        "plinth_edge": make_pbr_mat("Mat_PlinthEdge", default_primary, metallic=0.45, roughness=0.40, emission_color=default_primary, emission_strength=0.28),
        "plaza": make_pbr_mat("Mat_Plaza", (1.0, 1.0, 1.0, 1.0), metallic=0.05, roughness=0.86, image=img_plaza),
        "apron": make_pbr_mat("Mat_Apron", (0.12, 0.16, 0.20, 1.0), metallic=0.05, roughness=0.88),
        "pitch": make_pbr_mat("Mat_Pitch", (1.0, 1.0, 1.0, 1.0), metallic=0.02, roughness=0.88, image=img_pitch),
        "white": make_pbr_mat("Mat_White", (0.92, 0.95, 0.97, 1.0), metallic=0.25, roughness=0.35),
        "net": make_pbr_mat("Mat_Net", (0.86, 0.90, 0.94, 1.0), metallic=0.0, roughness=0.90, alpha=0.30),
        "brick": make_pbr_mat(
            "Mat_Brick",
            (0.94, 0.78, 0.72, 1.0),
            metallic=0.04,
            roughness=0.86,
            image=img_brick,
            uv_scale=(3.0, 1.5),
        ),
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
            (0.50, 0.64, 0.78, 1.0),
            metallic=0.22,
            roughness=0.11,
            alpha=0.42,
            coat=0.88,
        ),
        "seats": make_pbr_mat("Mat_Seats", (1.0, 1.0, 1.0, 1.0), metallic=0.05, roughness=0.82, image=img_seats),
        "glass": make_pbr_mat("Mat_Glass", (0.32, 0.48, 0.64, 1.0), metallic=0.20, roughness=0.16, alpha=0.76, coat=0.80),
        "steel": make_pbr_mat("Mat_Steel", (0.56, 0.62, 0.69, 1.0), metallic=0.78, roughness=0.28),
        "dark_steel": make_pbr_mat("Mat_DarkSteel", (0.18, 0.22, 0.28, 1.0), metallic=0.68, roughness=0.42),
        "car_silver": make_pbr_mat("Mat_CarSilver", (0.76, 0.80, 0.86, 1.0), metallic=0.55, roughness=0.28, coat=0.65),
        "car_navy": make_pbr_mat("Mat_CarNavy", (0.16, 0.24, 0.38, 1.0), metallic=0.45, roughness=0.30, coat=0.65),
        "tire": make_pbr_mat("Mat_Tire", (0.06, 0.07, 0.09, 1.0), metallic=0.05, roughness=0.88),
        "taillight": make_pbr_mat("Mat_Taillight", (0.95, 0.18, 0.18, 1.0), metallic=0.10, roughness=0.25, emission_color=(0.95, 0.15, 0.15, 1.0), emission_strength=1.8),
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
