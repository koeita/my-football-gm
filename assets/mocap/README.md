# モーションキャプチャ導入ガイド (`assets/mocap/`)

このフォルダに Mixamo 等からダウンロードした `.fbx` / `.bvh` / `.glb` ファイルを置いて、次の1コマンドを実行するだけで、**4.1頭身GLB選手 (`assets/models/player/soccer_player.glb`)** へ自動リターゲット＆ベイクされます。

```bash
npm run build:player
```

* まだファイルが無いクリップは現行のプロシージャル版が自動で維持されるため、**1本ずつ差し替えながら** `player-viewer.html` で確認できます。
* このフォルダ内の元ファイルは `www/`（iOS配布バンドル）には自動除外されるため、アプリ容量は増えません。

---

## Mixamo からのダウンロード設定（推奨）

1. Mixamo で任意のモーションを開く（キャラクターはデフォルトの **Y Bot** のままでOK）
2. 移動系（`walk` / `jog` / `run` / `sprint` / `dribble`）は **In Place** にチェック（忘れてもリターゲット側で自動補正します）
3. **Download** ボタンを押し、以下で保存：
   * **Format**: `FBX Binary (.fbx)`
   * **Skin**: `Without Skin`（軽量＆最速）
   * **Frames per Second**: `30`
   * **Keyframe Reduction**: `none`

---

## まずはこれだけ入れると激変する優先セット（8本 → 自動ミラー込み11クリップ）

| 保存ファイル名 | 差し替わるクリップ | Mixamo 検索キーワード例 | 備考 |
| :--- | :--- | :--- | :--- |
| `idle.fbx` | `idle` | `Soccer Idle` / `Idle` | 呼吸と重心の自然な揺らぎ |
| `jog.fbx` | `jog` | `Jog Forward` / `Slow Run` | 中盤の移動の大半が自然になる |
| `sprint.fbx` | `sprint` | `Fast Run` / `Sprint` | 縦抜け・カウンターの迫力UP |
| `dribble.fbx` | `dribble` | `Soccer Jog` / `Run` | 前傾で小刻みな運び |
| `kick_r.fbx` | `kick_r` + **`kick_l`** | `Soccer Penalty Kick` / `Soccer Trip` / `Kicking` | 1本で左右自動ミラー生成 |
| `pass_r.fbx` | `pass_r` + **`pass_l`** | `Soccer Pass` | 1本で左右自動ミラー生成 |
| `slide_tackle.fbx` | `slide_tackle` | `Soccer Tackle` | 低く鋭いスライディング |
| `gk_dive_r.fbx` | `gk_dive_r` + **`gk_dive_l`** | `Goalkeeper Diving Save` | 1本で左右自動ミラー生成 |

### 追加の推奨セット（全24クリップ網羅用）

* `walk.fbx` (`Walking`) / `run.fbx` (`Running`) / `jockey.fbx` (`Strafe` / `Soccer Idle`)
* `trap.fbx` (`Soccer Catch` / `Receiving`) / `header.fbx` (`Soccer Header`) / `volley.fbx` (`Bicycle Kick` / `Soccer Kick`)
* `gk_ready.fbx` (`Goalkeeper Idle`) / `throw_hold.fbx` (`Throw In`) / `throw.fbx` (`Soccer Throw In`)
* `celebrate.fbx` (`Victory` / `Cheering`) / `defeat.fbx` (`Defeat` / `Sad Idle`)
* `double_touch.fbx` / `scissors.fbx`（動画→3Dポーズ推定AIの `.bvh` でもそのまま対応）

---

## 微調整オプション (`manifest.json`)

各クリップは `assets/mocap/manifest.json` で以下を細かく調整できます：
* `start_frame` / `end_frame`：前後の不要な助走や余韻をトリミング
* `speed_scale`：再生速度倍率（例：`1.2` で20%キレを上げる）
* `yaw_offset_deg`：正面角度が斜めの素材を回転補正（例：`-15` / `90`）
* `in_place`：`"xy"`（完全その場） / `"y"`（横移動だけ残す） / `"xy_linear"`（直進ドリフトだけ消す）
* `ground_clamp`：`true` で足裏めり込み防止、`false` でダイブ・スライディングの低い接地を許可
