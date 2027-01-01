#!/usr/bin/env python3
"""
iOS (Capacitor) 配布用の Web バンドルを www/ に生成・検証するスクリプト。

- 開発用ファイル (tests/, scripts/, promo/, *.md, vitest.config.js 等) を除外
- index.html が参照する全ローカル JS / CSS / 画像が揃っているか検証
- assets/ 内の README.md 等の非ランタイムファイルを除外
- 外部 URL 依存や容量内訳をレポート
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "www"

ROOT_STATIC_FILES = [
    "index.html",
    "style.css",
    "manifest.json",
    "apple-touch-icon.png",
    "favicon.ico",
    "icon-192.png",
    "icon-512.png",
    "icon.svg",
]

EXCLUDED_ASSET_EXTS = {".md"}
EXCLUDED_ASSET_DIRS = {"ios", "mocap"}  # App Store提出用アイコンやリターゲット元モキャップ素材 (バンドル本体には不要)

REF_PATTERN = re.compile(r"""(?:src|href)=["']([^"']+)["']""", re.IGNORECASE)


def strip_query_and_hash(ref: str) -> str:
    return ref.split("?", 1)[0].split("#", 1)[0]


def collect_index_local_refs(index_html: str) -> tuple[list[str], list[str]]:
    local_refs: list[str] = []
    external_refs: list[str] = []
    for raw_ref in REF_PATTERN.findall(index_html):
        ref = raw_ref.strip()
        if not ref or ref.startswith(("data:", "blob:", "javascript:", "mailto:", "#")):
            continue
        parsed = urlparse(ref)
        if parsed.scheme in ("http", "https"):
            external_refs.append(ref)
            continue
        clean = strip_query_and_hash(ref)
        if clean.startswith("./"):
            clean = clean[2:]
        if clean and clean not in local_refs:
            local_refs.append(clean)
    return local_refs, external_refs


def copy_file(src: Path, dst: Path) -> int:
    dst.parent.mkdir(parents=True, exist_ok=True)
    # 同一サイズかつ同一更新時刻なら再コピーを省略（OneDrive同期負荷・ロック回避）
    if dst.exists():
        try:
            s_stat = src.stat()
            d_stat = dst.stat()
            if s_stat.st_size == d_stat.st_size and abs(s_stat.st_mtime - d_stat.st_mtime) < 1.0:
                return d_stat.st_size
        except OSError:
            pass
    shutil.copy2(src, dst)
    return dst.stat().st_size


def prune_stale_files(out_dir: Path, keep_rel: set[str]) -> int:
    removed = 0
    if not out_dir.exists():
        return 0
    for p in sorted(out_dir.rglob("*"), reverse=True):
        if p.is_file():
            rel = p.relative_to(out_dir).as_posix()
            if rel not in keep_rel:
                try:
                    p.unlink()
                    removed += 1
                except OSError as exc:
                    print(f"WARN: 不要ファイルの削除をスキップしました ({rel}): {exc}", file=sys.stderr)
        elif p.is_dir():
            try:
                if not any(p.iterdir()):
                    p.rmdir()
            except OSError:
                pass
    return removed


def build_bundle(out_dir: Path, strict_offline: bool = False) -> int:
    index_path = ROOT / "index.html"
    if not index_path.exists():
        print("ERROR: index.html が見つかりません。", file=sys.stderr)
        return 1

    index_html = index_path.read_text(encoding="utf-8")
    local_refs, external_refs = collect_index_local_refs(index_html)

    # OneDrive等の同期ロックで rmtree が失敗しないよう差分同期で出力ディレクトリを更新
    out_dir.mkdir(parents=True, exist_ok=True)

    copied_files = 0
    total_bytes = 0
    copied_rel: set[str] = set()

    # 1. ルート必須静的ファイル
    for rel in ROOT_STATIC_FILES:
        src = ROOT / rel
        if not src.exists():
            print(f"WARN: 必須候補ファイルが見つかりません: {rel}", file=sys.stderr)
            continue
        total_bytes += copy_file(src, out_dir / rel)
        copied_files += 1
        copied_rel.add(rel.replace("\\", "/"))

    # 2. index.html が参照するローカル JS / CSS / その他ファイル
    missing_refs: list[str] = []
    for rel in local_refs:
        src = ROOT / rel
        if not src.exists():
            missing_refs.append(rel)
            continue
        norm = rel.replace("\\", "/")
        if norm in copied_rel:
            continue
        if src.is_file():
            total_bytes += copy_file(src, out_dir / rel)
            copied_files += 1
            copied_rel.add(norm)

    # 3. assets/ 配下のランタイムファイル
    assets_root = ROOT / "assets"
    if assets_root.exists():
        for src in sorted(assets_root.rglob("*")):
            if not src.is_file():
                continue
            rel_inside = src.relative_to(assets_root)
            if rel_inside.parts and rel_inside.parts[0] in EXCLUDED_ASSET_DIRS:
                continue
            if src.suffix.lower() in EXCLUDED_ASSET_EXTS:
                continue
            rel = src.relative_to(ROOT)
            norm = rel.as_posix()
            if norm in copied_rel:
                continue
            total_bytes += copy_file(src, out_dir / rel)
            copied_files += 1
            copied_rel.add(norm)

    # 3.5. バンドル対象外の古いファイルを整理
    pruned = prune_stale_files(out_dir, copied_rel)
    if pruned > 0:
        print(f"不要ファイル {pruned} 件を削除しました。")

    # 4. 検証
    if missing_refs:
        print("ERROR: index.html が参照している以下のファイルが見つかりません:", file=sys.stderr)
        for m in missing_refs:
            print(f"  - {m}", file=sys.stderr)
        return 1

    # 拡張子別集計
    by_ext: dict[str, list[int]] = {}
    for p in out_dir.rglob("*"):
        if not p.is_file():
            continue
        ext = p.suffix.lower() or "(no ext)"
        entry = by_ext.setdefault(ext, [0, 0])
        entry[0] += 1
        entry[1] += p.stat().st_size

    print(f"OK: {out_dir} に {copied_files} ファイルを出力しました ({total_bytes / (1024 * 1024):.2f} MB)")
    print("内訳:")
    for ext, (cnt, sz) in sorted(by_ext.items(), key=lambda kv: -kv[1][1]):
        print(f"  {ext:8s}: {cnt:3d} files, {sz / (1024 * 1024):6.2f} MB")

    # 重いファイル警告
    large_files = sorted(
        [(p.relative_to(out_dir).as_posix(), p.stat().st_size) for p in out_dir.rglob("*") if p.is_file() and p.stat().st_size >= 1024 * 1024],
        key=lambda x: -x[1],
    )
    if large_files:
        print("大容量ファイル (1MB以上):")
        for rel, sz in large_files:
            print(f"  - {rel} ({sz / (1024 * 1024):.2f} MB)")

    if external_refs:
        print("外部URL参照 (オフライン時はフォールバック):")
        for ext_url in external_refs:
            print(f"  - {ext_url}")
        if strict_offline:
            print("ERROR: --strict-offline 指定時に外部URL参照が残っています。", file=sys.stderr)
            return 1

    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Build www/ bundle for iOS (Capacitor)")
    parser.add_argument("--out", default=str(DEFAULT_OUT), help="Output directory (default: www)")
    parser.add_argument("--strict-offline", action="store_true", help="Fail if any external URL remains in index.html")
    args = parser.parse_args()
    return build_bundle(Path(args.out).resolve(), strict_offline=args.strict_offline)


if __name__ == "__main__":
    raise SystemExit(main())
