#!/usr/bin/env python3
"""
1コマンドで 3D 選手モデル (soccer_player.glb) を再生成＆www/へ同期するラッパー。
  1. PC上の Blender 実行ファイルを自動検出（環境変数 BLENDER_BIN でも上書き可能）
  2. scripts/generate_player_glb.py をヘッドレス実行（assets/mocap/ を自動リターゲット）
  3. scripts/build_ios_web.py で www/ へ反映

Usage:
  npm run build:player
  python scripts/build_player_glb.py --skip-www
"""

import argparse
import glob
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def find_blender_executable() -> str | None:
    env_bin = os.environ.get("BLENDER_BIN")
    if env_bin and os.path.isfile(env_bin):
        return env_bin

    in_path = shutil.which("blender")
    if in_path:
        return in_path

    candidates: list[str] = []
    if sys.platform == "win32":
        candidates.extend(sorted(glob.glob(r"C:\Program Files\Blender Foundation\Blender *\blender.exe"), reverse=True))
        candidates.extend(sorted(glob.glob(r"C:\Program Files (x86)\Steam\steamapps\common\Blender\blender.exe")))
    elif sys.platform == "darwin":
        candidates.append("/Applications/Blender.app/Contents/MacOS/Blender")
    else:
        candidates.extend(["/usr/bin/blender", "/snap/bin/blender"])

    for c in candidates:
        if os.path.isfile(c):
            return c
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Rebuild soccer_player.glb with mocap overrides")
    parser.add_argument("--skip-www", action="store_true", help="Skip syncing to www/")
    args = parser.parse_args()

    blender_bin = find_blender_executable()
    if not blender_bin:
        print("ERROR: Blender 実行ファイルが見つかりません。環境変数 BLENDER_BIN にパスを指定してください。", file=sys.stderr)
        return 1

    gen_script = ROOT / "scripts" / "generate_player_glb.py"
    print(f"Using Blender: {blender_bin}")
    res = subprocess.run([blender_bin, "--background", "--python", str(gen_script)], cwd=str(ROOT))
    if res.returncode != 0:
        return res.returncode

    if not args.skip_www:
        build_web = ROOT / "scripts" / "build_ios_web.py"
        res2 = subprocess.run([sys.executable, str(build_web)], cwd=str(ROOT))
        if res2.returncode != 0:
            return res2.returncode

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
