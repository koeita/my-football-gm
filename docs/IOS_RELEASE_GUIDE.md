# iOSアプリ化・App Store リリース手順書

本書は「サッカークラブ経営日誌」を Capacitor で iOS アプリ化し、TestFlight 検証・App Store 公開まで進めるための実務手順です。

---

## 1. Windows環境で完了済みの下準備

- **配布バンドル生成**: `npm run build:ios-web`（[scripts/build_ios_web.py](../scripts/build_ios_web.py)）
  - 開発用ファイル（`tests/`, `scripts/`, `promo/`, `*.md` 等）を除外し、`www/` にランタイム資産のみを出力・参照検証
- **英数字フォントのローカル同梱**: `assets/fonts/fonts.css` および `Barlow Condensed` / `Roboto Mono`（latin WOFF2, 約182KB）
  - オフライン時にもOVR・金額・モノスペース表示を維持
  - 日本語は `Hiragino Maru Gothic ProN` / `Hiragino Sans` へ自然にフォールバック
- **WebGL コンテキストロスト対策**: [stadium-3d.js](../stadium-3d.js) に `webglcontextlost` / `webglcontextrestored` を追加
  - バックグラウンド復帰時の黒画面化を防止し、2Dフォールバック・再生成を実施
- **セーブデータの書き出し・読み込み**: [storage.js](../storage.js) と環境設定モーダル
  - 全3スロット + 殿堂記録 + 設定を JSON 形式でバックアップ・復元可能（iOS では `navigator.share` 共有シートに対応）
- **iOS 向け基本設定**:
  - `capacitor.config.json`（`contentInset: "never"` で既存の `safe-area-inset` と二重余白を防止）
  - `assets/ios/icon-1024.png`（1024x1024, RGB 透過なし）
  - `apple-mobile-web-app-status-bar-style` を `black-translucent` へ変更
  - `style.css` の `calc(100vh - 250px)` に `100dvh` を併記
- **CI ビルド雛形**: [.github/workflows/ios-build.yml](../.github/workflows/ios-build.yml)（手動実行のみ）

---

## 2. 任意で実施する軽量化（おすすめ）

### 2.1 WAV 音声の圧縮（ffmpeg 環境）
現在の `assets/audio/` の WAV ファイルは合計約 2.75 MB です。
- `amb_stadium.wav`（環境音ループ）は MP3 にするとエンコーダ遅延でループの継ぎ目に無音が出るため、変換する場合は **AAC (`.m4a`)** を推奨します。
- `ui_tap.wav` は短い操作音のため `.m4a` または `.mp3` に変換可能です。

```bash
ffmpeg -i assets/audio/amb_stadium.wav -c:a aac -b:a 96k assets/audio/amb_stadium.m4a
ffmpeg -i assets/audio/ui_tap.wav -c:a aac -b:a 96k assets/audio/ui_tap.m4a
```

変換後は [audio.js](../audio.js) の `AUDIO_MANIFEST` 内の `src` を更新してください。

### 2.2 1024px アイコンのベクター再出力（任意）
現在は `icon-512.png` から生成した `assets/ios/icon-1024.png` を配置しています。より高精細にしたい場合は、`icon.svg` から直接 1024x1024 透過なし PNG を書き出してください。

---

## 3. Capacitor 導入手順（ローカルまたは macOS）

1. パッケージを追加する前に、`capacitor.config.json` の `appId`（現在は `com.example.footballgm`）を所有ドメインの逆順IDに変更します。
2. Capacitor を導入します。

```bash
npm install @capacitor/core @capacitor/ios @capacitor/status-bar @capacitor/splash-screen
npm install -D @capacitor/cli
npm run build:ios-web
npx cap add ios
npx cap sync ios
```

3. 触覚フィードバックやローカル保存をさらにネイティブ化したい場合は、以下を追加します。

```bash
npm install @capacitor/haptics @capacitor/filesystem @capacitor/share
npx cap sync ios
```

---

## 4. macOS + Xcode での設定・ビルド

Windows 環境では `.ipa` ビルドと署名ができないため、**Mac 実機** または **クラウドビルド（GitHub Actions macOS ランナー / Codemagic 等）** を使用します。

1. `npx cap open ios` で Xcode を開きます。
2. `Signing & Capabilities` で Apple Developer Program の Team と Bundle Identifier を設定します。
3. `General` -> `Supported Destinations` / `Device Orientation` で **Portrait（縦向き固定）** を指定します。
4. `App/App/Assets.xcassets/AppIcon.appiconset` に `assets/ios/icon-1024.png` を設定します。
5. `Info.plist` に必要に応じて以下を確認・追加します。
   - 日本語アプリ表示名: `CFBundleDisplayName` = `サッカークラブ経営日誌`
   - 出力暗号化の申告: `ITSAppUsesNonExemptEncryption` = `NO`（独自暗号化を使わない場合）
6. 実機または TestFlight にアップロードして確認します。

---

## 5. 実機検証チェックリスト

- 機内モード（完全オフライン）で初回起動し、画面・フォント・3Dスタジアム・音声が動作する
- ノッチ / Dynamic Island / ホームインジケータとヘッダー・下部ナビ・モーダルが重ならない
- バックグラウンドへ回して復帰した際、3Dスタジアムと Web Audio が正常復帰する
- `audio.js` / `dialogue-loader.js` / `stadium-3d.js` の `fetch()` が `capacitor://localhost` で成功する
- サイレントスイッチ（消音モード）ON/OFF 時の挙動が意図通りである
- セーブデータの自動保存・複数スロット切替・JSON書き出し/読み込みが動作する
- 古めの iPhone 世代でも `main.js` の起動時間・スクロール・3D描画のメモリが安定している

---

## 6. App Store 提出前チェックリスト

- Apple Developer Program 登録済み（年会費発生）
- App Store Connect 上でアプリ作成済み（Bundle ID 一致）
- 公開URLの **プライバシーポリシー** と **サポートページ** を用意済み
- App Privacy 申告（オフライン完結・トラッキングなしなら申告は最小限）
- iPhone 用スクリーンショット、概要文、キーワード、年齢レーティング回答を用意済み
- Guideline 4.2 対策として、オフライン完結ゲームであること・必要に応じ Haptics / 共有シート等のネイティブ体験を組み込んでいることを確認
- 表示テキスト・画像・音声・フォントに権利上の問題（実在リーグ/クラブ名やライセンス未確認素材）が混入していないことを最終確認
