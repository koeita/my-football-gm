# UI デザイン仕様書 (DESIGN.md)

このドキュメントは、本プロジェクト（欧州サッカークラブGMシミュレーション）における **UI設計・CSS実装・マークアップの共通仕様書** です。
新規画面・モーダル・リスト項目を追加または修正する際は、独自のカラーコードや枠線カードを新設せず、本書に定義された CSS 変数と共通クラスを再利用してください。

---

## 1. デザインコンセプト
- **プロスポーツ管理端末風**：欧州クラブGM向けの戦術・編成・財務・商業データを高密度かつ整然と扱う実務端末のような見た目を目指します。
- **脱・AIテンプレート感**：すべての要素を角丸カードで囲う過剰な装飾を排し、**「見出し・数値・単語」** のみで直感的に判読できる画面を構成します。
- **情報の視線誘導**：左側に項目名、右側に数値・状態・操作（トグル等）を揃えるフラットな階層を基本とします。装飾的な色付き左ボーダーは使わず、余白・背景トーン差・文字コントラストで階層を示します。

---

## 2. カラーパレット & タイポグラフィ

### 2.1 CSS変数（`style.css` `:root` 定義）

| 用途 | CSS変数名 | 値（HEX / RGBA） | 主な使用箇所 |
| :--- | :--- | :--- | :--- |
| 最背面背景 | `--bg-main` | `#121417` | 画面全体背景・固定ヘッダー |
| パネル背景 | `--bg-panel` | `#1a1e23` | パネル・モーダル内下地（#1a1d20 も使用） |
| カード / 行背景 | `--bg-card` | `#1e2228` | 要注目サマリー・一部入力要素 |
| サーフェス | `--bg-surface` | `#22272e` | 二次サーフェス・ボタン hover 下地 |
| 行ホバー | `--bg-row-hover` | `#262c33` | `.btn-secondary:hover` 等 |
| 自クラブ強調 | `--bg-row-player` | `rgba(46, 204, 113, 0.10)` | 順位表・選択行の薄い緑ハイライト |
| 境界線 | `--border-color` | `rgba(255, 255, 255, 0.09)` | モーダル・入力欄・テーブル境界（パネル外枠は `--border-subtle: rgba(255, 255, 255, 0.06)`、行区切り線は `0.06`〜`0.08`） |
| フォーカス枠 | `--border-focus` | `rgba(46, 204, 113, 0.45)` | 強調数値プレート・入力フォーカス |
| 標準文字 | `--text-main` | `#f0f3f6` | 見出し・本文・数値 |
| 補助文字 | `--text-muted` | `#8b949e` | 項目ラベル・日時・補足数値 |
| 主要アクセント | `--accent-green` | `#2ecc71` | アクティブタブ・ON状態・好調数値 |
| 緑（濃） | `--accent-green-dark` | `#27ae60` | `.btn-primary:hover` |
| 金（装飾・属性） | `--accent-gold` | `#f59e0b` | 放出/レンタル中・GK・トロフィー・強気操作 |
| 金（濃） | `--accent-gold-dark` | `#d97706` | ゴールド系ホバー |
| 警告・注意（黄） | `--warn-yellow` | `#fbbf24` | 資金/予算の逼迫・スポンサー未契約・締切間近・軽傷 |
| シアン | `--accent-cyan` | `#00d2d3` | 特別指標・サブ適性補助 |
| 危険・赤 | `--danger-red` | `#e74c3c` | 赤字・解任/放出・FW・警告数バッジ |
| 赤（濃） | `--danger-red-dark` | `#c0392b` | 危険ボタンホバー |
| 角丸（小 / 操作 / 中） | `--radius-sm` / `--radius-control` / `--radius-md` | `6px` / `8px` / `10px` | 小型タグ / ボタン・入力欄・日カード / 強調プレート |
| 角丸（パネル / モーダル） | `--radius-panel` / `--radius-modal` | `14px` / `18px` | 主要パネル・セクション外枠 / モーダルダイアログ外枠 |
| コントロール面 | `--ctrl-bg` / `--ctrl-bg-hover` / `--ctrl-bg-inset` | `#262c33` / `#313842` / `#161a1e` | `.btn-secondary` 面 / ホバー面 / `.ui-select`・`.ui-seg-group` 凹面 |
| コントロール境界 | `--ctrl-border` / `--ctrl-border-subtle` / `--ctrl-border-hover` | `rgba(255,255,255,0.14)` / `0.08` / `0.24` | `.ui-select`・`.btn-outline` 枠 / `.btn-secondary` 極薄枠 / ホバー枠 |
| コントロール高さ | `--ctrl-h-xs` / `sm` / `md` / `lg` | `26px` / `30px` / `36px` / `44px` | ボタンとセレクトの高さ統一基準 |

※ フラットUI・モーダル領域では `#1a1d20`（モーダル本体・サブナビ背景）、`#161a1e`（`.ui-stat-plate`・`.summary-hero-box`）、`#24282c`（サマリー帯・コントロール面）を使用します。

### 2.2 セマンティックカラー（ポジション・OVR・評価）

| 対象 | クラス名 | カラー |
| :--- | :--- | :--- |
| GK | `.pos-inline.pos-GK` / `.pos-badge.pos-GK` | `var(--accent-gold)` (`#f39c12`) |
| DF (`CB, LB, RB, LWB, RWB, SB`) | `.pos-inline.pos-{POS}` | `#38bdf8` |
| MF (`DM, CM, LM, RM, SM, AM`) | `.pos-inline.pos-{POS}` | `var(--accent-green)` (`#2ecc71`) |
| FW (`LW, RW, WG, CF, ST`) | `.pos-inline.pos-{POS}` | `var(--danger-red)` (`#e74c3c`) |
| サブ適性 | `.pos-inline.is-subpos` | 該当色に `opacity: 0.8` |
| OVR / 評価ティア | `.ovr-tier-elite` / `.tier-text-elite` | `#7dd3fc` (90+, font-weight: 900) |
| | `.ovr-tier-high` / `.tier-text-high` | `#34d399` (80〜89, font-weight: 800) |
| | `.ovr-tier-good` / `.tier-text-good` | `#a3e635` (70〜79, font-weight: 800) |
| | `.ovr-tier-mid` / `.tier-text-mid` | `#fbbf24` (60〜69, font-weight: 700) |
| | `.ovr-tier-low` / `.tier-text-low` | `#f87171` (59以下, font-weight: 700) |
| 総資金 | `getFundsStatusClass` | 通常 `var(--text-main)` / 逼迫（£3.0M未満） `var(--warn-yellow)` / 赤字 `var(--danger-red)` |
| 移籍予算 | `getTransferBudgetStatusClass` | 余裕 `var(--accent-green)` / 逼迫（£3.0M未満） `var(--warn-yellow)` / £0以下 `var(--danger-red)` |
| 給与残枠 | `getWageRemainingStatusClass` | 余裕 `var(--accent-green)` / 逼迫（+£15k/週未満） `var(--warn-yellow)` / 超過 `var(--danger-red)` |
| 戦術浸透度 | `getTacticalFamiliarityStatusClass` | 80%以上 `var(--accent-green)` / 60〜79% `var(--warn-yellow)` / 59%以下・監督不在・信頼度40%未満 `var(--danger-red)` |
| チーム連携 | `getTeamChemistryStatusClass` | 80%以上 `var(--accent-green)` / 60〜79% `var(--warn-yellow)` / 59%以下 `var(--danger-red)` |
| 監督信頼度 | `getTrustTierClass` | 80%以上 `var(--accent-green)` / 40〜79% `var(--warn-yellow)` / 39%以下 `var(--danger-red)` |
| 理事会評価 | `getBoardConfidenceStatusClass` | 70%以上 `var(--accent-green)` / 40〜69% `var(--warn-yellow)` / 39%以下 `var(--danger-red)` |
| PSR（3年累積） | `getPsrStatusInfo` | 健全 `var(--accent-green)` / 許容赤字上限の70%以上に接近 `var(--warn-yellow)` / 違反 `var(--danger-red)` |

### 2.3 タイポグラフィ
- **基本フォント**: `--font-sans: 'Barlow Condensed', 'M PLUS Rounded 1c', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;`
- **等幅 / 数値フォント**: `--font-mono: 'Barlow Condensed', 'Roboto Mono', Menlo, Consolas, monospace;`（`.mono` クラス併用）
- **ディスプレイ数字**: `--font-display: 'Barlow Condensed', 'Roboto Mono', sans-serif;`
- **数値の等幅整列**: 金額・年齢・順位・OVR を横並びやテーブルで揃える場合は `font-variant-numeric: tabular-nums;` を適用します。

---

## 3. レイアウト & 階層ルール

1. **多重枠線（ネストされたカード構造）の禁止**
   - リスト項目（選手・監督・スタッフ・クラブ・施設・グッズ・受信箱）を個別に `border` ＋角丸で囲わないでください。
   - 基本は背景透明（`background: transparent`）に `border-bottom: 1px solid rgba(255, 255, 255, 0.08)`（または `0.07`）のみを敷いたフラットリストとします（`.commercial-flat-row`, `.squad-num-row`, `.facility-card`, `.youth-report-card` 等）。
   - 例外として、画面最上部の最重要サマリーやヒーローブロック（`.ui-stat-plate`, `.summary-hero-box`, `.scout-matchup-card` 等）に限り `#161a1e` ＋ `1px solid rgba(255, 255, 255, 0.12)` を許容します。

2. **ステータス・タグの枠線禁止と例外原則**
   - ポジション、得意戦術、特性、状態ラベル（`放出リスト`、`レンタル中`、`Lv.MAX` 等）を四角い枠線や塗りつぶしピルで囲わないでください。
   - ラベルは `#8b949e`、値やランクのみ色付き太字のインラインテキストとして表示します（`.tactic-tag`, `.roster-status-inline`, `.facility-lv-badge`）。
   - **バッジは例外状態のみ**：`未消化`・`契約中`・`現役続行` など通常／予定通りの状態にはバッジや重複ラベルを付けず、要注意・例外状態（`NEXT`、`放出リスト`、`流出確定`、`昇給要求`、`締切間近` 等）だけを目立たせます。

3. **色付き左ボーダーの原則廃止と「左見出し・右詳細」**
   - カードやリスト行への色付き左ボーダー（`border-left`）は原則使用しません。**例外は「優先事項（GMデスク）の赤・黄・灰ライン」「順位表の大会出場圏・昇降格ライン」および「会話・ブリーフィングモーダル（`#gm-modal-overlay`）の選択肢左端3pxアクセントバー（通常：緑、強硬・危険系：赤）」のみ**とします。
   - 選択中・稼働中・ハイライト状態は左ラインではなく、薄い背景ハイライト（`rgba(46, 204, 113, 0.08)` 等）・テキスト強調・トグル／チェック表示で示します。
   - 詳細情報や設定項目は `.ui-kv-list` / `.ui-kv-row` による 2カラム（左に控えめな `#8b949e` 見出し、右に内容・数値）で整列させます。

4. **行全体クリック可能化と単層モーダル原則**
   - 一覧行・設定項目行で詳細表示や画面遷移を行う場合、右端の小さな「開く」「詳細」ボタンだけに限定せず、**行全体をタップ／クリック可能**にし、遷移を示す控えめな `>`（シェブロン）を配置します。
   - **ネストモーダル（モーダルの上に別モーダルを重ねる構成）の禁止**：確認操作はモーダル内のインライン確認バーで完結させ、別画面へ遷移する場合は前のモーダルを閉じるか単層スタックで切り替えます。

4. **有効 / 無効・ON / OFF の明暗差**
   - **有効 / ON / 選択中**: テキスト `#f0f3f6`、アクセント `#2ecc71`、背景ハイライトは `rgba(46, 204, 113, 0.06)`〜`0.10` まで。
   - **無効 / OFF / 停止中**: 操作しない項目や販売停止項目は `opacity: 0.4`〜`0.48` に落とし、操作ボタンには `:disabled`（`cursor: not-allowed`）を設定して状態を瞬時に見分けられるようにします。

5. **固定ヘッダー + 内部スクロール構造**
   - モーダルや縦長ビューで上部サマリー・タブを固定したい場合、外側コンテナに `overflow: hidden; display: flex; flex-direction: column;` を設定し、固定上部に `flex-shrink: 0`、下部の本体コンテンツのみに `flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;` を指定します（`position: sticky` 任せにしない）。

6. **外枠の開放感と入れ子角丸の調和**
   - 内側のリストはフラット（枠線・角丸なし）を維持しつつ、それを包む親コンテナ（`.panel`・主要セクション）は `border-radius: var(--radius-panel)`（`14px`）と控えめな境界（`var(--border-subtle)`）＋背景トーン差で区切り、硬い箱詰め感を避けます。
   - モーダル（`.modal-card`）は `border-radius: var(--radius-modal)`（`18px`）とし、オーバーレイ背景は `rgba(10, 12, 16, 0.68)`〜`0.72` に抑えて背面の気配を残します。原則として `外側の角丸 >= 内側の角丸 + padding` を保ちます。

7. **モバイル（`<= 768px`）のオーバーレイ3分類ルール（ボトムシート / 中央モーダル / 全画面）**
   新規オーバーレイを追加する際は、操作の性質に応じて必ず次の3分類のいずれかに割り当ててください（タイトル画面のインラインサブパネル `#main-menu-subpanel` およびタイトル背景透過型の `#intro-modal-overlay`・`#save-slots-modal` はタイトル専用演出として対象外）。

   | 表示形式 | 役割・基準 | スワイプ閉じ | 主な該当モーダル |
   | :--- | :--- | :--- | :--- |
   | **ボトムシート**（下端 `20px 20px 0 0`） | 一覧や通常画面の文脈を保ったままサッと覗く・選ぶ補助シート | あり（`MOBILE_BOTTOM_SHEET_MODAL_IDS`） | 選手プロフィール、クラブ詳細、過去試合サマリー、対戦プレビュー、日付スキップ、期間レポート、移籍／契約交渉、買取・逆提示オファー、GM起用提案、監督・コーチ・秘書選任、スポンサー・興行設定、背番号変更、一括契約更新、GM求人市場、情報ポップアップ、ストア |
   | **中央モーダル**（中央フロート `18px` ＋背面ブラー） | 進行を一時停止して操作する・誤スワイプを防ぎたい確認／決断／ポーズ | なし | **メニュー（`#settings-modal-overlay`、ホーム・試合中共通／試合中はポーズメニュー化・固定高さ）**、初期スタッフ選任（`#initial-staff-setup-modal`）、確認ダイアログ（`#app-dialog-modal` / `#skip-confirm-modal`）、解任・再就職（`#board-crisis-modal`）、GM移籍オファー（`#gm-job-offer-modal`）、トロフィー単体詳細（`#trophy-detail-modal`）、会話・報告モーダル（`#gm-modal-overlay`） |
   | **全画面**（`fixed inset: 0` 密着 / 角丸なし / 上部 `safe-area-inset-top` 確保） | 背面の文脈が不要な別モード・重い編集作業・集中閲覧 | 編集・閲覧5画面のみ**右スライドイン＋左端/ヘッダー右スワイプ閉じ**（`MOBILE_PUSH_FULLSCREEN_MODAL_IDS`、未保存変更時は確認表示）。進行フロー3画面は誤閉じ防止のためなし | 右スワイプ対応：全クラブ編集・クラブ意匠編集・選手編集・トロフィールーム・クラブ殿堂実績（`#global-club-editor-modal` / `#club-identity-modal` / `#player-editor-modal` / `#trophy-room-modal` / `#records-modal-overlay`）／スワイプなし：試合観戦＆サマリー（`#match-event-modal`）、作戦最終確認（`#match-precheck-modal`）、シーズン総括ハブ（`#season-summary-hub-modal`）、記者会見・シネマティック系 |

---

## 4. 共通UIコンポーネント辞書

### 4.1 タブ・セグメント 2系統規約（ナビゲーション vs モード・値選択）
アプリ内のタブ・切替UIは以下の **2系統のみ** に統一し、緑ティントのピル型や個別枠線ボタン型を混在させないこと。

1. **系統1：下線フラットタブ**（ボトムナビ配下5画面のサブタブ・モーダル上部のセクション切替）
   - 対象：`.roster-subnav-bar`（大会・編成・移籍・経営の4サブナビ）、`.office-comm-tabs`、`.profile-subnav-bar`（選手プロフィール・クラブ詳細）、`.summary-subnav-bar`、`.season-hub-tabs`、`.commercial-subnav`、`.gm-prop-mode-tabs`、`.sponsor-slot-tabs`、`.glossary-cat-tabs`、`#negotiation-modal .btn-dealtype` 等。
   - 仕様：透明背景・角丸 `0`・土台の全幅横線なし・非選択 `--text-muted`・選択中のみ `--accent-green` 太字＋`border-bottom: 2px solid var(--accent-green)`。
2. **系統2：凹トレイ・セグメント（`.ui-seg-group` / `.ui-seg-btn`）**（フォーム値の選択・表示モード切替・第3階層切替）
   - 対象：交渉の延長年数／契約年数／買取OP／逆提示プリセット／約束序列／契約解除金／支払方法／次回移籍分配、設定モーダルの全セグメント、財務内タブ、編成列プリセット、受信/送信オファー、カレンダー/リスト、個人/チーム、合計/90、特徴AND/OR、トロフィールーム範囲切替、ユーススカウト派遣（派遣地域 `.ys-region-strip`・ターゲットポジション `.ys-role-grid`・派遣期間 `.ys-duration-seg`）。
   - 仕様：`--ctrl-bg-inset`（`#161a1e`）＋ `--ctrl-border-subtle`＋ `--ctrl-radius`（`8px`）の1枚の凹トレイ内に並べ、選択中のみ `--ctrl-bg-hover`（`#313842`、枠線なし）＋ `--accent-green` 太字で浮かせる。

```html
<div class="roster-subnav-bar" id="example-subnav-bar" role="tablist" aria-label="メニュー">
  <button type="button" class="roster-subtab-btn active" data-subtab="first" role="tab" aria-selected="true">一覧</button>
  <button type="button" class="roster-subtab-btn" data-subtab="second" role="tab" aria-selected="false">
    通知<span class="nav-badge-pill has-items">(2)</span>
  </button>
</div>
```

### 4.2 フラットリスト行（左見出し・右詳細 / 右端トグル）
一覧項目は `.commercial-flat-list` ＞ `.commercial-flat-row`（または同様のフラット行クラス）を使用します。ON/OFF 切替がある項目は右端に `.commercial-switch-btn` を縦一列に揃えて配置します。

```html
<div class="commercial-flat-list">
  <div class="commercial-flat-row commercial-merch-row is-merch-on is-selected">
    <div class="commercial-merch-left">
      <div class="commercial-merch-title-line">
        <div class="commercial-row-name">スタジアムグルメ</div>
      </div>
      <div class="commercial-merch-control-line">
        <div class="commercial-stepper is-compact">
          <button type="button" class="commercial-step-btn" aria-label="値下げ">-</button>
          <span class="commercial-step-price mono">£14</span>
          <button type="button" class="commercial-step-btn" aria-label="値上げ">+</button>
        </div>
        <div class="commercial-merch-profit">
          <span class="commercial-merch-profit-label">1試合予想利益</span>
          <span class="commercial-metric-num commercial-merch-net mono accent-green">+£65K</span>
        </div>
      </div>
    </div>
    <div class="commercial-merch-right">
      <button type="button" class="commercial-switch-btn is-on" role="switch" aria-checked="true">
        <span class="commercial-switch-track"><span class="commercial-switch-thumb"></span></span>
        <span class="commercial-switch-text">販売中</span>
      </button>
    </div>
  </div>
</div>
```

### 4.3 2カラムキーバリュー & 数値プレート
詳細画面やプロフィールの指標表示には `.ui-plate-grid` / `.ui-stat-plate` および `.ui-kv-list` / `.ui-kv-row` を再利用します。

```html
<div class="ui-plate-grid cols-2">
  <div class="ui-stat-plate is-highlight">
    <span class="ui-plate-label">予想来場</span>
    <span class="ui-plate-val">20,000人</span>
  </div>
  <div class="ui-stat-plate">
    <span class="ui-plate-label">週給総額</span>
    <span class="ui-plate-val">£860k/週</span>
  </div>
</div>

<div class="ui-kv-list">
  <div class="ui-kv-row">
    <div class="ui-kv-label">戦術方針</div>
    <div class="ui-kv-content">ハイプレス · ポゼッション</div>
  </div>
</div>
```

### 4.4 標準モーダル（右上閉じるボタン固定）
新規モーダルには `.modal-overlay` ＞ `.modal-card`（軽量ポップアップなら `.info-popup-card`）を使用し、ヘッダー右上に共通の `.btn-modal-close` を置きます。

```html
<div id="example-modal" class="modal-overlay hidden" role="dialog" aria-modal="true" aria-labelledby="example-modal-title">
  <div class="modal-card info-popup-card">
    <div class="info-popup-header">
      <div class="info-popup-title-wrap">
        <span class="info-popup-tag mono" id="example-modal-tag">カテゴリ</span>
        <h2 class="info-popup-title" id="example-modal-title">タイトル</h2>
      </div>
      <button type="button" class="btn-modal-close mono" id="btn-close-example-modal" aria-label="閉じる" title="閉じる (Esc)">✕</button>
    </div>
    <div class="info-popup-body">
      <!-- 内部スクロール領域 -->
    </div>
  </div>
</div>
```

### 4.5 ステータス・ボタン・セレクト・アイコン標準クラス
- **ボタン**: `.btn` ＋ `.btn-primary`（主要実行・緑）/ `.btn-accent`（強気・特訓・当日進行・金）/ `.btn-danger-solid`（破壊的確定・赤ソリッド）/ `.btn-secondary`（標準補助）/ `.btn-outline`（明確な枠線が必要な解除・トグルのみ）/ `.btn-ghost`（枠なし補助・キャンセル・戻る）/ `.btn-danger`・`.btn-danger-outline`（解雇・放出・拒否）＋ サイズ `.btn-xs` / `.btn-sm` / `.btn-lg`
  - **質感・押し心地の統一規約（`style.css` 末尾 Unified Tactile Game Buttons）**: 主CTA系（緑・金・赤ソリッド）はストライプ等の模様を入れず、**控えめな縦グラデーション＋上端1px光沢＋下端2pxの立体ベベル（`inset box-shadow`）＋タップ時1px沈み込み**を適用する。補助ボタン（`.btn-secondary` / `.btn-outline` / `.btn-danger` 等）は微細な縦グラデーション＋上端ハイライト＋下端1.5pxベベルのマット金属／ガラス調に抑えて階層を分離する（`prefers-reduced-motion: reduce` 時は押下変位を無効化）。新規ボタンを追加する際は独自色クラスを増やさず共通クラスを付与すること。
  - **会話・ブリーフィングモーダル（`#gm-modal-overlay` `.modal-actions`）の4段階規約**: ①単体アクションまたは通知の単独遷移＝`.btn-primary`（中央揃え＋主CTA質感＋右端シェブロン）、②複数択の通常判断または並列遷移＝`.btn-secondary`（ダークプレート＋左端3px緑バー＋右端シェブロン＋押下沈み込み）、③強硬・ペナルティ・退任／放出系の判断＝`.btn-danger`（暗赤プレート＋左端3px赤バー＋右端シェブロン＋押下沈み込み）、④他ボタンと併設する保留・閉じる・キャンセル（`あとで判断`・`保留して閉じる`・`承知した`・`閉じる`・`キャンセル` 等）＝`.btn-ghost`（囲いなし・左バーなし・シェブロンなしの中央揃えテキスト、`min-height: 40px`）。複数判断で `.btn-primary` を縦に並べないこと。
- **アイコンボタン / セグメント / チップ**: `.btn-icon`（正方形＋タップ領域拡張）、`.ui-seg-group` ＞ `.ui-seg-btn`（2〜4択のインライン切替）、`.ui-chip`（フィルタ・プリセット）
- **セレクト / アクションメニュー**: 露出 `<select>` には必ず `.ui-select` ＋ `data-ui-picker="1"` を付与して汎用カスタムピッカー（`UiSelectPicker`: トリガーは補助ボタンと揃えた浮きサーフェス質感＋上下シェブロン＋押下沈み込み、PC＝アンカー型ポップオーバー／モバイル＝上端グラブハンドル＆背面微ブラー付き単層ボトムシート・下スワイプ閉じ・stickyグループ見出し・選択中項目の中央自動スクロール対応、元 `<select>` を値と `change` イベントの正本として双方向同期、動的描画後は `enhanceUiSelectPickers(container)` を呼ぶ）へ統一し、OS標準矢印やインライン `style` を残さない。2〜4択の少項目選択は隠し `<select>` ＋ `.ui-seg-group` ＞ `.ui-seg-btn`（`data-seg-for`）へ集約する。補助操作・一括操作の集約には共通アクションメニュー（`UiActionMenu`: PC＝アンカー型ポップオーバー／モバイル＝単層ボトムシート・下スワイプ閉じ対応、`z-index: 45000`）を使用し、選手一覧ヘッダーの「一括管理」（一括契約更新 / 背番号管理 / 売却・レンタルリスト管理 `#listing-manager-modal-overlay` / レンタル契約管理 `#loan-manager-modal-overlay`）、獲得ターゲットヘッダーの「一括管理」、選手プロフィール下部の「管理 / その他」メニューへ適用する。なお、全画面モーダル・全ボトムシート・カスタムピッカーのモバイル出現アニメーションは下からのスライド＆フェードイン（`bottomSheetSlideUp`）および下方向フェードアウト（`bottomSheetSlideDown`）に統一し、モーダル本体・ヘッダー・サブナビ・本文・フッターの地色は原則 `--sheet-bg: #161a1f` に揃える（試合演出・秘書演出・初期クラブ選択等の専用面は除く）。`#club-identity-modal` は自チーム編集時はボトムシート、全クラブ編集時（`.is-global-fullscreen`）のみ全画面として表示する。
- **ポジション表示**: `<span class="pos-inline pos-CM">CM</span>`、サブ適性 `<span class="pos-inline pos-DM is-subpos">DM</span>`
- **OVR / 評価**: `<span class="ovr-cell-badge ovr-tier-high">82</span>`、インラインテキスト `<span class="tier-text-high">82</span>`
- **共通インラインSVGアイコン**: OS依存のUnicode絵文字や文字記号の代わりに `getUiIconSvg(name, opts)`（`.ui-ico` クラス、`currentColor` 継承）を使用する。アイコン単体要素には必ず `title` / `aria-label` を付与し、SVG本体には `aria-hidden="true"` を指定する。

---

## 5. モバイル最適化ルール（375px 幅基準）

1. **横はみ出しと折り返し防止**
   - 金額・給与（`£86k/週` 等）・背番号・件数・バッジが途中で改行されないよう、`white-space: nowrap; flex-shrink: 0;`（または `.wage-nowrap`）を必ず指定します。
   - 可変幅の名前に隣接する要素では、名前側の親に `min-width: 0; overflow: hidden; text-overflow: ellipsis;` を指定して右側の数値・トグルが押し潰されないようにします。

2. **タップ領域とタッチ操作安定性**
   - 閉じるボタン `.btn-modal-close` は見た目 `28px` でも `::after { inset: -7px; }` により実質 `42px` 以上のタップ領域を確保しています。新規の小型アイコンボタンでも同様の判定拡大または十分な余白を持たせます。
   - 選手一覧テーブルやリスト内ボタンでは、`:hover { transform: translateY(-1px); }` のようなタップ時の位置ズレや不要な行ハイライトを入れないこと（`-webkit-tap-highlight-color: transparent` 適用）。また、iOS Safari / WKWebView でタップ後に仮想 `:hover` が居座る（sticky hover）のを防ぐため、ボタン・選択肢・ピッカーの `:hover` 演出は必ず `@media (hover: hover) and (pointer: fine)` に限定し、タッチ操作の押下フィードバックは `:active` のみで行うこと。
   - `touch-action: manipulation` によりダブルタップズームを抑止し、縦スクロール領域には `touch-action: pan-y; overscroll-behavior: contain;` を指定します。

3. **セーフエリアとビューポート高さ**
   - `--safe-top`（`env(safe-area-inset-top, 0px)`）、`--safe-bottom`（`max(env(safe-area-inset-bottom, 0px), 8px)`）、`--header-total-h`、`--tab-nav-total-h` を使用します。
   - モーダルの高さ上限は `85vh`〜`92vh` または `calc(100dvh - var(--safe-top) - var(--safe-bottom) - 24px)` に収め、画面外へ見切れないようにします。

4. **ドット絵・SVGの鮮明化**
   - Canvas アバター（`.player-avatar` / `.profile-avatar-canvas`）やクラブエンブレムには `image-rendering: pixelated; image-rendering: crisp-edges;` を維持し、不要な黒塗り背景で覆わないこと。

---

## 6. 禁止事項

1. **絵文字（Emoji）および星記号の完全禁止**
   - UIテキスト、ボタン、見出し、ログ、コード内文字列のすべてで絵文字および星記号（U+2605）を使用しないでください。
2. **背景グラデーション・過度な発光シャドウ・ボタン模様の禁止**
   - パネル・カード・背景面は原則として単色のフラット面（`#121417`, `#161a1e`, `#1a1d20`, `#24282c`）で設計し、背景グラデーションやネオン発光風の強い `box-shadow` を追加しないでください。
   - **例外（操作ボタン・カスタムピッカーの質感表現）**：セクション 4.5 の共通ボタン・会話モーダル選択肢・カスタムピッカートリガー（`button.ui-select-trigger`）に限り、控えめな縦グラデーションと内向きベベル（`inset box-shadow`）を許容します。ただし、ストライプ等の模様や強い外向き発光シャドウは禁止します。
3. **メタ表記・冗長な操作説明文の禁止**
   - `[PRE-SEASON TASK]` `[STEP 1/2]` `[就任中]` のようなシステム的角括弧ラベルや、「〜を選択してください」「（次画面で〜します）」といった説明文を書かないでください。
4. **モーダル下部の重複「閉じる」ボタンの禁止**
   - 右上に `.btn-modal-close`（`✕`）を置いたモーダルの下部に、機能重複する「閉じる」フッターボタンを並設しないでください（確定・契約など明確なアクション選択を伴うモーダルのキャンセルボタンは除く）。
5. **独自の色コード・独自の枠付きカードの勝手な新設禁止**
   - 必ずセクション 2 の CSS 変数およびセクション 4 の共通クラスを使用して実装してください。
6. **実在名称の禁止**
   - 実在リーグ・大会名やクラブ名、チームカラーの漢字直訳は使用せず、既定の架空略称（`ENG-D1`, `ECT`, `EPC`, `ECS`）と命名規則（「都市・地域名 ＋ ・ ＋ 英字識別コード」）を遵守してください。
