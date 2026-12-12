# 3D Stadium GLB Models (`assets/models/stadiums/`)

このディレクトリに以下のファイル名で `.glb` ファイルを配置するだけで、興行画面の 3D ビューアー（`stadium-3d.js`）が `THREE.GLTFLoader` で自動的に読み込み、サイズ・位置・影・PBR環境反射を自動正規化して表示します。

未配置のスタジアムIDは自動的に内蔵のプロシージャル3Dモデルへフォールバックされるため、1種類ずつ段階的に差し替えることも可能です。

## 対応ファイル名一覧（全8種）

| スタジアムID | 配置ファイル名 | 元イラスト（Image-to-3D 入力用） |
|---|---|---|
| `community_park` | `community_park.glb` | `assets/images/stadiums/community_park.webp` |
| `borough_ground` | `borough_ground.glb` | `assets/images/stadiums/borough_ground.webp` |
| `county_arena` | `county_arena.glb` | `assets/images/stadiums/county_arena.webp` |
| `heritage_ground` | `heritage_ground.glb` | `assets/images/stadiums/heritage_ground.webp` |
| `compact_fortress` | `compact_fortress.glb` | `assets/images/stadiums/compact_fortress.webp` |
| `modern_bowl` | `modern_bowl.glb` | `assets/images/stadiums/modern_bowl.webp` |
| `sky_arch_dome` | `sky_arch_dome.glb` | `assets/images/stadiums/sky_arch_dome.webp` |
| `grand_cathedral` | `grand_cathedral.glb` | `assets/images/stadiums/grand_cathedral.webp` |

## 推奨出力設定（Web / モバイル最適化）
- **フォーマット:** `.glb`（Binary glTF 2.0・テクスチャ埋め込み・非Draco標準形式）
- **ポリゴン数:** 15,000 〜 40,000 triangles 目安
- **テクスチャ:** 1024×1024 または 2048×2048（PBR Metallic-Roughness）
- **容量目安:** 1モデルあたり 1.5MB 〜 4MB 以下
- **向き・サイズ:** ローダー側で `Box3` による中央揃え・底面接地・スケール正規化を自動実行するため、出力そのまま配置して問題ありません。

> **注意:** ブラウザのセキュリティ仕様（CORS）により、`index.html` の `file://` 直開きでは `.glb` の読み込みがブロックされます。ローカル確認時は `python -m http.server` 等のローカルHTTPサーバー、または Cloudflare Pages 経由でアクセスしてください。
