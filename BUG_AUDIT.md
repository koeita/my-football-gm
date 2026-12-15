# BUG AUDIT LOG

ゲーム全体の徹底バグ監査ログ。領域ごとに全関数チェック表と発見したバグ一覧を追記管理する。

---

## 修正バッチ実行計画

### トリアージ集計サマリー
* **精査記録の総項目数:** **117件**（致命的 24 / 中 61 / 軽微 32）※動的検証レポート3件および2周目深掘り分を含む全チェックリスト実数
* **`[要確認]`（誤検知・意図された仕様・影響極小のため自動修正から除外）:** **14件**（中 4 / 軽微 10 / 致命的 0）
* **同一原因・重複グルーピングによる圧縮:** **-13件**（致命的 -1 / 中 -10 / 軽微 -2）
* **重複統合後の実質修正対象:** **90件**（致命的 **23件** / 中 **47件** / 軽微 **20件**）→ **全15バッチ**（依存関係順：データ・セーブ基盤 → 進行停止・例外 → 数値・ロジック → 操作・イベント競合 → UI表示）

---

### `[要確認]` 誤検知・仕様確認候補（自動修正対象外：14件）
* `[要確認・誤検知]` **#091** `storage.js:1214` — `managerDelegationEnabled = true` 強制上書き（`main.js:9`・`test_balance_and_tactics.py:73` で常時ONが仕様としてテスト固定済み）。
* `[要確認・誤検知]` **#109** `main.js:905-908` — `showToast` の `info`/`success` 抑止（`test_secretary_inbox_news_wishes.py:132-136` で意図的仕様としてテスト固定済み）。
* `[要確認・誤検知]` **#050 / #097** `main.js:10163`, `storage.js:962` — `'レアルマドリード W'` 表記（`data.js:1524` の正規定義名と一致）。
* `[要確認・仕様確認]` **#018** `main.js:3263` — `startSkipRun` の `!toSeasonEnd` による開幕前必須設定バイパス（高速消化・テスト用途の意図的除外か要確認）。
* `[要確認・仕様確認]` **#028** `main.js:2814-2816, 2833` — `detectSkipStopReason` の `pendingBoardCrisis` 無条件停止（設定OFFでも必須停止とする仕様か、L2833のデッドコード削除のみでよいか要確認）。
* `[要確認・仕様確認]` **#046** `main.js:9610, 9640` — 分割払い購入時に相手CPUへ全額即時加算（CPU側の分割受取管理を省略した簡略化仕様か要確認）。
* `[要確認・デザイン判断]` **#074** `main.js:4432, 46315` — ユース覚醒・引退相談モーダルの `event_medical.webp` 流用（専用画像を作るか非表示にするか判断要）。
* `[要確認・仕様確認]` **#075** `main.js:11927-11929, 11831` — `demotePlayerToYouth` 空スタブとエラー文言の旧仕様残存（文言のみ修正するかスタブごと撤去するか要確認）。
* `[要確認・仕様確認]` **#086** `main.js:12348, 39546-39549` — 施設改修費・スタジアム建設費の月次台帳別枠計上（現状は「その他収支」に自動集計され資金計算自体は整合）。
* `[要確認・影響ほぼゼロ]` **#031** `main.js:515-525` — `generateSeasonCalendar` 単独呼び出し時の未同期（実運用では直後の `injectCupMatchesIntoCalendar` で必ず再同期される）。
* `[要確認・影響ほぼゼロ]` **#072** `models.js:4223` — `computeStatGrowth` で `isPlayerClub === true` 時に `getPlayerClub()` を直接参照（現状の全経路で実害なし）。
* `[要確認・影響ほぼゼロ]` **#098** `storage.js:495-523, 782-788` — `youthScoutReports` の未圧縮保存（最大12名のみで破損なし）。
* `[要確認・影響ほぼゼロ]` **#114** `main.js:22565-22573` — `openPlayerProfileModal` の `[data-switch-profile-tab]` スコープ（現状は毎回再生成領域内のみのため実害なし）。

---

### 第1弾：【致命的】グループ（Batch 1〜6：実質 23件）

#### Batch 1：セーブ＆ロード基盤・スロット隔離（3件｜`storage.js`）【完了】
- [x] **F-01** (`#087`) `storage.js:1244-1249` — 旧セーブ互換補完の `leagueOne = initLeagueOne(false)` / `leagueTwo = initLeagueTwo(false)` の `undefined` 上書き破壊を修正。
- [x] **F-02** (`#088`) `storage.js:1151` — `loadGameFromStorage` 時に既存 `gameState` の非保存フィールド（`monthlyGrowthLog`, `pendingManagerRenewalDecision`, `negotiationSession`, `_plannedCupSlots` 等）を初期化し、別スロット汚染を根絶。
- [x] **F-03** (`#089`) `storage.js:803-814` — `saveGameToStorage` の `isLargeSave` 経路で、IDB書き込み完了前に `localStorage.removeItem` する離脱時セーブ消失リスクを解消。

#### Batch 2：下部リーグ初期化・スケジュール統一・移籍検索基盤（3件 + 連鎖解消2件｜`match-engine.js`, `competitions.js`, `models.js`, `main.js`）【完了】
- [x] **F-04** (`#115` + 連鎖 `#116`, `#117`) `match-engine.js:3687-3752`, `competitions.js:858-905` — 非アクティブ下部リーグクラブの軽量初期化時に `supporters`/`boardConfidence` を設定し、`ensureClubStartersForMatch` が不完全な仮想選手11名で `club.players` を埋めて `ensurePlayableClubStructure` をスキップさせる問題およびスタメンGK2名不整合を根本修正。
- [x] **F-05** (`#005`) `main.js:13450-13455`, `competitions.js:902-904` — D2〜D4在籍での次シーズン移行時に `gameState.schedule` と `competitions[compKey].schedule` が別ランダム日程に分裂する問題を解消。
- [x] **F-06** (`#034`) `models.js:2858-2913` — `findTransferTargetWithSeller` に3部（`leagueOne.clubs`）・4部（`leagueTwo.clubs`）の検索を追加。

#### Batch 3：試合・カップ進行順と無限ループ・二重登録防止（4件｜`match-engine.js`, `competitions.js`）【完了】
- [x] **F-07** (`#001`) `match-engine.js:1757-1766, 3091-3100` — 最終節スキップ消化時に `advanceOtherDivisionsOnMatchday()` より先に `processSeasonEnd(true)` が走る実行順バグを修正。
- [x] **F-08** (`#002`) `match-engine.js:1757, 1769, 6436-6438` — ライブ観戦モーダル起動時のオートセーブが `currentDay.played = true` より前に走る日程・節数ズレを修正。
- [x] **F-09** (`#003`) `competitions.js:1870-1895, 1912, 1923-1948` — `isEuroCompType` の旧名称タイポ（`'euroTrophy'`, `'euroShield'`）修正および `backgroundEuroSlots.push` を `if (playerGapOk)` 内側へ移動して欧州戦二重登録を防止。
- [x] **F-10** (`#004`) `competitions.js:1039-1041, 1077-1079` — `advanceOtherDivisionsOnMatchday` の追いつき `while` ループ2箇所へ無限ループガードを追加。

#### Batch 4：スキップ・デッドライン進行停止＆移籍売却ロジック（4件｜`main.js`）【完了】
- [x] **F-11** (`#006`) `main.js:2913-2919` — `advanceOneSkipDay` で自クラブ不出場カップ戦日の他クラブ試合を消化せずにスキップするブラケット永久停止バグを修正。
- [x] **F-12** (`#007`) `main.js:1148-1176, 1758-1762` — デッドラインデー24:00閉幕時に `advanceDeadlineHour()` が `return false` して同クリックで翌日（9/1・2/1）へ突き抜けるバグを修正。
- [x] **F-13** (`#035`) `main.js:8620, 8775, 13234-13440` — 交渉決裂フラグ `target.negotiationFailed` を移籍ウィンドウ閉幕時・新シーズン開始時にリセットし、永久交渉不可バグを解消。
- [x] **F-14** (`#036`) `main.js:3707-3758` — `acceptPendingMegaOffer` に `validatePlayerDeparture` 検証・売却先移籍処理・`seasonHistory` 記録・退団演出・SNS反応を統合し、選手消滅と11名/GK0割れを防止。

#### Batch 5：財務・PSR・スポンサー・理事会信頼度（4件｜`main.js`, `models.js`）【完了】
- [x] **F-15** (`#076`) `main.js:31091-31109, 31215, 31224` — `processSeasonEndFinanceAndPSR` で来季ECT出場権獲得クラブ（`ectQualifiedIds`）を今季欧州参加者 `uclIds` へ混ぜるバグを修正し、今季不参加クラブへの放映権 £10M・PSR収入 £28M 誤支給を解消。
- [x] **F-16** (`#077`) `models.js:6351-6363`, `main.js:31158-31160` — スポンサー契約に締結時ディビジョンを記録し、D2〜D4在籍中に新規契約したスポンサーへの降格ペナルティ誤適用を解消。
- [x] **F-17** (`#078`) `models.js:6241, 6295-6306` — スポンサー成果ボーナスのD2 PO圏を8位以内へ更新し、`d2_promote`/`d3_promote`/`d4_promote` が昇格PO制覇による昇格も正しく達成判定するよう修正。
- [x] **F-18** (`#079`) `models.js:6690` — `updateBoardConfidenceAfterMatch` の `(club.boardConfidence || 75)` を `?? 75` へ修正し、信頼度0からの75爆回復を解消。

#### Batch 6：ユース成長上限・代表招集・演出二重発火・モーダルDOMリーク（5件｜`models.js`, `national-teams.js`, `cinematic.js`, `main.js`, `match-engine.js`）【完了】
- [x] **F-19** (`#055` + `#056`) `models.js:6891-6898`, `main.js:4326-4331` — ユーススカウト発掘・ユース覚醒で `potential` を変更した際、`potentialCap` を必ず再計算・引き上げ同期する共通処理を追加。
- [x] **F-20** (`#057`) `national-teams.js:180` — `resolveClubDivisionKey` の `cid.startsWith('c')` フォールバックを `/^c\d+$/` 等へ厳密化し、`chelsea`/`crystal_palace` 等のD2誤判定を解消。
- [x] **F-21** (`#058`) `main.js:31656-31660, 31739-31743` — 冬大会（ACN/AFN）開幕・閉幕時の `optimizeClubStarters` ループに `if (club.isPlayer) continue;` を追加し、プレイヤー手動スタメンの無断上書きを防止。
- [x] **F-22** (`#107`) `cinematic.js:519-538`, `main.js:8496, 9560, 9901, 30854, 39625`, `match-engine.js:6409` — `CinematicOverlay.enqueue` 非再生時の `onComplete()` 実行規約を統一し、演出OFF時の返答モーダル・入団会見・試合開始の二重発火を根絶。
- [x] **F-23** (`#099`) `main.js:46926-47096` — `openSinglePlayerNumberModal` の閉鎖時に `overlay.remove()`（または単一DOM再利用）と `setBodyModalLock` を実装し、DOM/リスナーリークを解消。

---

### 第2弾：【中】グループ（Batch 7〜13：実質 47件）

#### Batch 7：セーブ＆ロード周辺・互換マイグレーション（6件｜`storage.js`）【完了】
- [x] **M-01** (`#090`) `storage.js:541-650` — `monthlyGrowthLog`, `pendingManagerRenewalDecision`, `pendingCoachRenewalDecision`, `trackedLineupProposals`, `gmLineupProposalMatchCount`, `selectedCupRounds`, `selectedEuroScheduleRound`, `_plannedCupSlots` 等を保存対象へ追加。
- [x] **M-02** (`#092`) `storage.js:1222-1235` — 旧カップラベル正規化から `leagueTrophy`（EFT）を除外し、EFT R32（「2回戦」）の誤変換を防止。
- [x] **M-03** (`#093`) `storage.js:1766-1783` — `updateCareerRecordsFromCurrentState` を D1〜D4 全ディビジョン対応へ修正。
- [x] **M-04** (`#094`) `storage.js:2310-2326` — 「全データ消去」時に `gameState.hasStartedOnce = false`・`autoSaveDirty = false`・タイトル画面復帰を実行し、離脱時自動再保存による復活を防止。
- [x] **M-05** (`#095`) `storage.js:1638-1650` — スロット切替ロード時に `stopAdvancingCalendar()`・`clearDeferredDaySlideModals()`・`gmModalQueue` クリア・`Stadium3DViewer.unmount()` を実行。
- [x] **M-06** (`#096`) `storage.js:1074, 1132-1134` — `migrateLegacyClubsData` の参照先を `transferMarket`・`buyerClubName`・`sellerClubName` へ修正。

#### Batch 8：日程・カップ戦・試合進行ロジック（8件｜`calendar-rules.js`, `competitions.js`, `match-engine.js`, `main.js`）【完了】
- [x] **M-07** (`#008` + `#019`) `match-engine.js:1745-1749, 2828-2841`, `main.js:15241, 2248-2250` — 「クイック結果」および試合当日の「次の試合まで進む」でも開幕前必須設定チェックと負傷先発ブロックを統一適用。
- [x] **M-08** (`#009`) `calendar-rules.js:349-350, 537-538`, `competitions.js:2039-2040, 2045-2046` — 92クラブ制国内カップの `R32`/`R16` カレンダーラベルを `'4回戦'`/`'5回戦'` へ統一。
- [x] **M-09** (`#010`) `calendar-rules.js:883, 893, 965` — 早期カップ・EFTの裏日程フォールバック探索に `!euroDaySet.has(o)` を追加。
- [x] **M-10** (`#011`) `competitions.js:2573-2593` — `checkScheduleCongestion` で自クラブの試合日のみカウントするよう `hasPlayerCupMatchOnDay` 等でフィルタ。
- [x] **M-11** (`#015`) `match-engine.js:1757-1786` — `playCurrentMatchday` の日報ログ・ニュース・`renderAll()` を観戦モーダル完了コールバック側へ寄せて観戦中ネタバレを解消。
- [x] **M-12** (`#016`) `main.js:13110-13117, 13154-13156, 13452, 13461` — `startNextSeason` でカレンダー再生成・`currentDayIndex = 0` リセット後に `initialDay` と `ensureMonthlyLedger` を初期化。
- [x] **M-13** (`#017`) `main.js:2192-2209` — `advanceCalendarDay` のシーズン終了判定を `eventTriggered` の `else if` から分離し、最終カップ日イベント重複時の未発火を解消。
- [x] **M-14** (`#020`) `match-engine.js:158-166` — `applyOfficialAppearancesAndTraining` のポジション特訓完了時に `mainPositions`/`subPositions`/`positionTrainingCount` を同期。

#### Batch 9：移籍ウィンドウ・オファー・獲得＆売却整合性（7件｜`main.js`）【完了】
- [x] **M-15** (`#037` + `#038` + `#039`) `main.js:10630-10787, 11065-11118, 11464-11504` — `updateIncomingOffersExpiry`・`acceptIncomingOffer`・`submitCounterOffer` へ移籍市場閉幕失効チェックと `offer.status` ガードを統一導入。
- [x] **M-16** (`#040` + `#048`) `main.js:9647-9702, 11004-11030` — 完全移籍・レンタル加入/放出時に `transferListed = false`・`isLoanListed = false`・`clubId` を漏れなく同期。
- [x] **M-17** (`#041`) `main.js:9639-9676` — 欧州リスト経由（`isEuroVirtual`）獲得時に欧州コンペ出場クラブの `players` 配列からも対象選手を除外して二重所属を防止。
- [x] **M-18** (`#042`) `main.js:10898-10918` — `completeIncomingSaleToBuyer` で国内CPUクラブ売却時に `target.clubId = buyer.id` 設定と `ensureClubSquadNumbers(buyer)` を追加。
- [x] **M-19** (`#043` + `#044`) `main.js:6802-6814, 7165-7171` — `isPreContractEligible` と `triggerPreContractDepartures` からレンタル加入中・レンタル放出中・引退済み・`preContract` 締結済みを除外。
- [x] **M-20** (`#045`) `main.js:9436-9446` — `completeOutgoingTransferSigning` に `dealType === 'buy' && !offer.personalTermsAgreed` の直接呼び出しブロックを追加。
- [x] **M-21** (`#047`) `main.js:11745-11790` — `counterDemandIncomingOffer` 実行後に `gameState.incomingTransferOffer` を整理し、成功時のニュース・退団演出・SNS反応を追加。

#### Batch 10：ユース育成・スカウト・代表招集・引退相談（8件｜`models.js`, `main.js`）【完了】
- [x] **M-22** (`#059`) `models.js:6928` — `dispatchYouthScout` の費用減算後に `syncTransferBudgetWithFunds(playerClub)` を呼び出し。
- [x] **M-23** (`#060` + `#062` + `#065`) `models.js:7081-7090`, `main.js:11871-11912, 12404-12480` — ユース昇格3経路（スカウト直昇格・U-21昇格・候補昇格）で `clubId`・永久欠番除外・`pickAvailableSquadNumber`・給与予算チェック・16歳未満ガード・`transferFee` 再計算・補償金予算同期を統一。
- [x] **M-24** (`#061`) `models.js:7003-7027` — `advanceYouthScoutingDaily` の `showSecretaryModal` に `!isFastForwardingSeason` ガードを追加。
- [x] **M-25** (`#063`) `main.js:11972-12010` — `transferYouthToSuitorClub` に `clubId`・`MAX_SQUAD_SIZE` 上限チェック・`ensureClubSquadNumbers`・補償金の予算還元/台帳計上を追加。
- [x] **M-26** (`#064`) `main.js:12156-12169` — `queueYouthGraduationDecisions` の未解決卒業ユースが次シーズン開始・リロード時に残留しないよう `startNextSeason` 等で確実精算。
- [x] **M-27** (`#066`) `main.js:31333-31349` — `processInternationalBreakEvent` の帰還対象を `!p.intlDutyCode || p.intlDutyCode === 'INTL'` に限定し、国際大会招集選手の誤帰還を防止。
- [x] **M-28** (`#067`) `main.js:31507-31531` — `processWchYoungBreakoutEvent` の能力加算を `seasonGrowthDelta`/`potentialCap`/`getPlayerFiveAttributes` 再計算と整合。
- [x] **M-29** (`#068`) `main.js:46268-46296` — `evaluateMidseasonRetirementConsultations` でスキップ中も適切に進行・解決できるよう制御を見直し。

#### Batch 11：財務・PSR・スポンサー・3D＆試合演出データ整合（6件｜`main.js`, `stadium-3d.js`, `match-engine.js`）【完了】
- [x] **M-30** (`#080`) `main.js:31215, 2320` — D2以下クラブが国内カップ優勝で欧州大会出場中の場合も欧州放映権・年間収支予測へ正しく計上。
- [x] **M-31** (`#081`) `main.js:31235-31242` — PSR履歴の `expenses` へ `clubOperatingCost` を含めて `revenue - expenses === netProfit` を整合。
- [x] **M-32** (`#083` + `#084`) `main.js:30795-30797, 31081-31088` — スポンサー契約一時金加算後およびシーズン末分割払い精算後に `syncTransferBudgetWithFunds` を呼び出し。
- [x] **M-33** (`#082`) `stadium-3d.js:1690-1708` — `unmount()` で `mountSeq++` を実行し、GLB読み込み中のモーダル閉鎖後の裏マウントを防止。
- [x] **M-34** (`#012`) `match-engine.js:6494` — ライブ試合ヘッダーの観客動員に `matchData.commercialBreakdown.totalAttendance` を優先使用し、欧州アウェイでの `NaN人` とサマリー矛盾を解消。
- [x] **M-35** (`#013`) `match-engine.js:6404` — `playBigMatchKickoffCinematicIfNeeded` のスタジアムID参照を `homeClub.commercial.stadiumId` へ修正。

#### Batch 12：UI・モーダル競合・イベント多重発火防止（8件｜`main.js`, `match-engine.js`, `cinematic.js`）【完了】
- [x] **M-36** (`#014`) `match-engine.js:5902` — `transitionToMatchSummary` 冒頭に `if (matchLiveState.status === 'SUMMARY') return;` の再入ガードを追加。
- [x] **M-37** (`#100`) `main.js:13993-13995` — `updateNavigationTabBadges` の `getCompDisciplineCategory` → `resolveDisciplineCategory` と対象大会キー解決を修正。
- [x] **M-38** (`#101`) `main.js:117-156`, `cinematic.js:447`, `match-engine.js:6094, 6116, 6377, 6442` — `modal-open` / `modal-locked` の二重ロック方式を `setBodyModalLock` へ統一し、残存モーダル判定も整合。
- [x] **M-39** (`#102`) `main.js:4587-4600, 36892-36945, 44817-44824` — `#comm-detail-sheet-overlay` をブロッキング判定および `setBodyModalLock` 管理へ組み込み。
- [x] **M-40** (`#103`) `main.js:4705-4713` — `flushNextGmModalOrUnlock` で `pendingModalCallbacks` を `while` ループ消化し、空振りコールバックによる後続滞留を解消。
- [x] **M-41** (`#110`) `main.js:4613-4635, 46761-46787` — 動的生成される背番号管理モーダルも `MutationObserver` 監視または閉鎖時 `flushNextGmModalOrUnlock()` 連携へ対応。
- [x] **M-42** (`#111`) `main.js:45738-45746` — `openPressConferenceModal` のファン増減を `adjustClubSupporters` 経由へ統一し、`boardConfidence <= 10` 時の `pendingBoardCrisis` 判定を追加。
- [x] **M-43** (`#112`) `main.js:18950-18978` — `renderFinanceBudgetPanel` スライダーの `onWinPointerMove` で `!sliderEl.isConnected` 時に自動クリーンアップ。

#### Batch 13：サウンドエンジン修正（4件｜`audio.js`）【完了】
- [x] **M-44** (`#104`) `audio.js:931-1094` — `playGoalCheerRoarLayers` の全レイヤー終了後に `comp` / `panner` / フィルタノードを `disconnect()` してリーク解消。
- [x] **M-45** (`#105`) `audio.js:1268-1279` — `handleBackgroundPause` で `state.activeSeTimers` と `state.duckTimerId` をクリア。
- [x] **M-46** (`#106`) `audio.js:1421-1434` — `playCameraShutter` の音量二重掛けと SE 0% 時の下限発音を修正。
- [x] **M-47** (`#108`) `audio.js:835-881` — `acquireSeAudio` / `scheduleSeMaxDurationFade` で再利用 `<audio>` の前回フェードタイマーをキャンセル。

---

### 第3弾：【軽微】グループ（Batch 14〜15：実質 20件）

#### Batch 14：試合・大会・移籍・成長の軽微ロジック改善（13件｜`match-engine.js`, `competitions.js`, `models.js`, `national-teams.js`, `main.js`）【完了】
- [x] **L-01** (`#021`) `match-engine.js:646-853` — WCT完了後の `comp.completed = true` / `comp.currentRound` 更新。
- [x] **L-02** (`#022`) `match-engine.js:823` — WCT試合データの `fanGainText` を `totalPreFanGain` へ統一。
- [x] **L-03** (`#023` + `#026`) `competitions.js:979-1005`, `match-engine.js:1704-1718`, `main.js:13234-13244` — 他ディビジョン進行での `recentForm` 更新および新シーズン開幕時リセットを追加。
- [x] **L-04** (`#024`) `match-engine.js:4764, 4812` — `startMatchLiveTimer` の前半終了判定を `min >= 45` へ変更。
- [x] **L-05** (`#029`) `match-engine.js:2572, 2576` — `processMatchScorersAndRatings` で `careerStats` 未初期化時の自動初期化を追加。
- [x] **L-06** (`#030`) `match-engine.js:2631-2667` — リーグ戦のカード抽選対象へ途中出場選手を含め、交代アウト済み選手を除外。
- [x] **L-07** (`#032`) `competitions.js:480` — `selectPkKickerPool` で全員引退時のダミー配列フォールバックを追加。
- [x] **L-08** (`#033`) `competitions.js:2981-2984` — `rehydrateCompetitionsClubRefs` に `preseasonCup.participants` のリハイドレートを追加。
- [x] **L-09** (`#053`) `main.js:9778` — `completeOutgoingTransferSigning` の `playerClub.players.push` 前に重複IDガードを追加。
- [x] **L-10** (`#054`) `main.js:10010` — `canClubRealisticallyBidForPlayer` の下位リーグ判定を D2/D3/D4 全対応へ拡張。
- [x] **L-11** (`#069` + `#070`) `national-teams.js:132-141, 323-329` — `getPlayerPositionGroup` の `primaryPosition`/`pos` 参照追加および `selectAllNationalSquads` の `options` 転送追加。
- [x] **L-12** (`#071`) `models.js:4814` — `calculateRetirementPersuasionChance` の存在しない `club.rank` 参照を実順位取得へ修正。
- [x] **L-13** (`#073`) `models.js:6872` — `createYouthScoutProspect` で年齢決定後に `avatarData` を生成するよう順序調整。

#### Batch 15：UI表示・文言・ダイアログ辞書の軽微修正（7件｜`main.js`, `secretary-dialogue.js`, `dialogue-loader.js`, `assets/dialogue/secretary.json`）【完了】
- [x] **L-14** (`#025`) `main.js:15250` — 同日開催カード見出しの `他9試合` ハードコードを `otherMatches.length` 動的表記へ修正。
- [x] **L-15** (`#027`) `main.js:13468` — 新シーズン開幕ログの日付 `'8/1 (土)'` ハードコードを `calendar[0]` 参照へ修正。
- [x] **L-16** (`#049`) `main.js:3782` — `rejectPendingMegaOffer` の `formatGlobalFansDelta` 第1引数を `playerClub` オブジェクトへ修正。
- [x] **L-17** (`#051`) `main.js:10219` — `generateIncomingOfferForPlayer` の `currentDay.formattedDate` を `currentDay.displayDate` へ修正。
- [x] **L-18** (`#052`) `main.js:8286-8295` — `renderNegotiationModal` レンタルスライダーの `input` 時に `refreshNegCashflowWarning()` を呼び出し。
- [x] **L-19** (`#085`) `main.js:39540-39543` — `confirmCommercialSetupTask` の資金不足時に `showToast(..., 'warning')` を表示。
- [x] **L-20** (`#113`) `secretary-dialogue.js:72`, `dialogue-loader.js:13` — `secretary_contract_renewal` キーおよび未使用 `board.json` 参照の整合性を整理。

---

## 監査領域：日程・試合進行
（対象：`calendar-rules.js` / `competitions.js` / `match-engine.js` / `main.js` の日程生成・日次進行・スキップ・試合進行・シーズン移行・イベント登録）

### 全関数チェック表
| ファイル:関数名 | 判定 | 内容・確認根拠 |
|---|---|---|
| `calendar-rules.js:makeLocalDate` | OK | `new Date(year, month - 1, day, 0, 0, 0, 0)` でローカル0時固定。負数や月跨ぎも JS `Date` が自動正規化。 |
| `calendar-rules.js:diffDays` | OK | `Date.UTC` 変換後に `Math.round((utcB - utcA) / 86400000)` を計算しており、DSTの1時間ズレを完全に回避。 |
| `calendar-rules.js:firstWeekdayOnOrAfter` | OK | `(targetDow - curDow + 7) % 7` で 0〜6 の正のオフセットを算出し、当日一致時は当日を返す。 |
| `calendar-rules.js:lastWeekdayOnOrBefore` | OK | `(curDow - targetDow + 7) % 7` で 0〜6 の戻り幅を算出し、当日一致時は当日を返す。 |
| `calendar-rules.js:nthWeekdayOfMonth` | OK | 第1指定曜日から `(n - 1) * 7` 日加算する実装で整合。 |
| `calendar-rules.js:dayOffsetFromJuly1` | OK | `seasonYear/7/1` 基準の `diffDays` ラッパー。境界値0（7/1）〜364/365（6/30）を正確に算出。 |
| `calendar-rules.js:getSeasonTotalDays` | OK | 翌年 7/1 との差分で通常年365日・閏年366日を正確に算出。 |
| `calendar-rules.js:getInternationalTournamentsForCalendarYear` | OK | WCH / EUN / SAN / NCN / ACN / AFN の周期・開催日数・`blocksClubMatches` 定義が仕様と一致。 |
| `calendar-rules.js:getSeasonTournaments` | OK | `seasonYear` と `seasonYear + 1` の2暦年を結合し、期間外除外および `[0, totalDays - 1]` へのクランプが正確。 |
| `calendar-rules.js:getIntlWindows` | OK | 9/10/11/3月の4窓（金曜〜火曜、土曜必含）を基準日から正しく算出。 |
| `calendar-rules.js:getLeagueSeasonBounds` | OK | D1(38節)とD2〜D4(46節)、直前/次夏国際大会の有無に応じた開幕・閉幕土曜の算出が整合。 |
| `calendar-rules.js:isRestGapOk` | OK | `Set` と配列の両方に対応し、`null`/未定義時は `true`。`Math.abs(dayIndex - other) < minDiff` で中2日（差3日）を正確に検証。 |
| `calendar-rules.js:getWeekIndex` | OK | 7/1の曜日を月曜基準 `(dow + 6) % 7` に変換して週番号を算出しており年度非依存で整合。 |
| `calendar-rules.js:planSeasonSlots` | BUG | ① L349-350, L537-538: 92クラブ制国内カップ `R32`/`R16` ラベルが `1回戦`/`2回戦` のままで `R1`/`R2` と重複（正しくは `4回戦`/`5回戦`）。② L883, L893, L965: 早期カップ・EFTの裏日程フォールバックで `!euroDaySet.has(o)` 欠落。③ L903, L971 (WARN): 極端過密時の最終フォールバックで R32 以降に配置され得る。 |
| `competitions.js:prepareClubLineupForQuickMatch` | OK | `!club || club.isPlayer` を除外し、`players.length >= 11` 時のみ `optimizeClubStarters` を実行。 |
| `competitions.js:isForeignEuroClub` | OK | `country !== 'ENG'` または2文字国コード+数字ID正規表現で他国クラブを判定。 |
| `competitions.js:getCalibratedForeignClubPower` | OK | 5大リーグ他国とその他欧州で段階補正し、下限クランプ（66/62）あり。 |
| `competitions.js:getKnockoutRules` | OK | L-CUP / N-CUP / EFT / 欧州3大会 / 昇格PO の2レグ・延長・PK規則が仕様どおり分岐。 |
| `competitions.js:isTwoLegRound` | OK | `getKnockoutRules` の `isTwoLeg` を boolean 化して返却。 |
| `competitions.js:getClubMatchPowerForSim` | OK | 怪我・代表離脱・レンタル中を除外したスタメン11名平均OVRを優先し、選手配列なし時は `basePower` のディビジョン別補正へフォールバック。 |
| `competitions.js:genPoissonGoals` | OK | Knuth法ポアソン乱数、`maxGoals` 上限ガード付きで無限ループしない。 |
| `competitions.js:simExtraTimeGoals` | OK | 延長30分相当（約0.34倍）の期待値に上下限クランプがあり安全。 |
| `competitions.js:selectPkKickerPool` | WARN | L480: `club.players` は存在するが全員 `isRetired` の場合に空配列となり、呼び出し元 `simulatePenaltyShootout` で `% 0` → `NaN` 参照の恐れ。 |
| `competitions.js:getClubGkPkRating` | OK | GK不在時は `getClubMatchPowerForSim` へ安全にフォールバック。 |
| `competitions.js:simulatePenaltyShootout` | OK | 5本先取早期決着・サドンデス・25巡連続同点時の安全決着まで網羅。 |
| `competitions.js:simQuickMatch` | OK | ラインアップ最適化・ホーム補正・期待値クランプ・ポアソン得点生成が整合。 |
| `competitions.js:simKnockoutMatch` | OK | 1stレグ90分終了、2ndレグ合計同点時の延長・PK、中立地判定（`FINAL`）が整合。 |
| `competitions.js:initSeasonCompetitions` | OK | D2〜D4・WCT・国内カップ・欧州3大会・カレンダー注入を正しい依存順で初期化し `try/catch` で保護。 |
| `competitions.js:initPreseasonCup` | OK | 招待候補から3クラブを選出し3試合＋裏カードを生成。`playerClub` 不在時は安全に早期リターン。 |
| `competitions.js:initLowerDivisionLeague` | OK | 新規生成・次季リセットの両方で成績初期化と `generateSeasonSchedule` 実行を実施（ただし `startNextSeason` 側との二重生成不整合あり）。 |
| `competitions.js:initChampionshipLeague` / `initLeagueOne` / `initLeagueTwo` | OK | `initLowerDivisionLeague` への定義渡しラッパー。 |
| `competitions.js:advanceLowerDivisionWeek` | BUG | L979-1005: 勝敗・勝点・資金・サポーター・選手スタッツは更新するが、`h.recentForm` / `a.recentForm` が更新されない。 |
| `competitions.js:advanceChampionshipWeek` / `advanceLeagueOneWeek` / `advanceLeagueTwoWeek` | OK | `advanceLowerDivisionWeek` の薄いラッパー。 |
| `competitions.js:advanceOtherDivisionsOnMatchday` | BUG | L1039, L1077: 通常進行時の追いつき `while` ループ2箇所に無限ループガード（`guard`）が欠落。 |
| `competitions.js:createKnockoutPairMatch` | OK | 1発勝負・2レグ両対応の初期構造（`leg1` / `leg2` ホーム入替含む）が整合。 |
| `competitions.js:generateKnockoutRound` | OK | 偶数ペア生成、`preserveOrder` による固定山対応、奇数時は余りを安全に無視。 |
| `competitions.js:isFixedBracketCompetition` | OK | `ECT` / `EPC` / `ECS` または `isFixedBracket` フラグで判定。 |
| `competitions.js:initLeagueTrophyCup` | OK | D3上位16シード＋D4全24＋D3下位8の48クラブ制構造が仕様どおり。 |
| `competitions.js:initDomesticCups` | OK | L-CUP / N-CUP（92クラブ3段階シード制）と EFT の初期化が整合。 |
| `competitions.js:selectEuropeanCompetitionEntries` | OK | 前季順位・国内/欧州タイトル覇者枠・重複排除（`usedIds`）により各36クラブを選出。 |
| `competitions.js:initEuropeanCups36` | OK | ECT / EPC / ECS の36クラブ・スイス方式生成。 |
| `competitions.js:injectCupMatchesIntoCalendar` | BUG | ① L1912: `isEuroCompType` に存在しない旧名称 `'euroTrophy'`, `'euroShield'` が残存（正しくは `'europaCup'`, `'conferenceCup'`）。② L1870-1895, L1923-1948: `backgroundEuroSlots.push` が `if (playerGapOk)` の外側にあるため、`playerGapOk === false` 時に欧州戦が二重登録される。③ L1881: 早期カップの `playerGapOk` でも欧州決勝Tキー除外漏れ。④ L2039-2040, L2045-2046: フォールバック定義の `R32`/`R16` ラベルが `1回戦`/`2回戦` のまま。 |
| `competitions.js:advanceEuroLeaguePhase` | OK | 3大会の該当MDを消化し、プレイヤー試合のみ返却。MD8完了時に `finalizeEuroLeaguePhaseToKnockout` を実行。 |
| `competitions.js:resolveCanonicalClubForKnockout` | OK | `getClubById` で選手配列付き正本クラブへ解決。 |
| `competitions.js:finalizeEuroLeaguePhaseToKnockout` | OK | `phase !== 'LEAGUE'` ガードで二重実行防止、1-8位直通・9-24位シードPO生成が整合。 |
| `competitions.js:finalizeEuroPlayoffToR16` | OK | 全PO試合完了時のみ1回だけ実行し、左右対称固定ツリーR16を生成。 |
| `competitions.js:resolveCompKeyFromObj` | OK | 6大会の `shortCode` からキーを正しく逆引き。 |
| `competitions.js:simulateCupAiPairLeg` | OK | 2レグ（1st/2nd・2ndホーム入替・PKスコア反転）・1発勝負ともに整合。 |
| `competitions.js:advanceEuroPlayoffRound` | OK | `legNumber` に応じて未消化レグのみプレイヤー試合として返却し、AI試合消化後にR16確定を試行。 |
| `competitions.js:advanceCupBracketIfRoundComplete` | OK | 全試合 `played` 時に次ラウンド生成。EFT(R1→R32)、国内杯(R1→R2 D2合流、R3→R32 D1合流)、FINAL勝者確定まで整合。 |
| `competitions.js:processCupMatchDay` | OK | 兄弟欧州大会の同時進行、プレイヤー試合検出、プレイヤー不在時のラウンド自動進行が整合。 |
| `competitions.js:finalizeCupMatch` | OK | 1st/2ndレグ・1発勝負の結果反映、`advanceCupBracketIfRoundComplete`、FINAL優勝賞金付与が整合。 |
| `competitions.js:checkScheduleCongestion` | BUG | L2582: `d.isCupMatchDay` がプレイヤー不参加・敗退済みのカップ戦/欧州戦日でもカウントされ、過密日程ペナルティが誤発動する。 |
| `competitions.js:dehydrateCompetitionsForSave` | OK | 外国クラブ選手を `_foreignClubPlayers` に集約し、`pots` 除外・下部リーグ正本保持で軽量化。 |
| `competitions.js:rehydrateCompetitionsClubRefs` | WARN | L2981-2984: `preseasonCup.matches` はリハイドレートしているが、`preseasonCup.participants` のリハイドレートが欠落。 |
| `competitions.js:sortDivStandingsList` | OK | 勝点→得失点差→総得点→IDの決定論的ソート。 |
| `competitions.js:runDivisionPromotionPlayoff` | OK | D2(6チーム制エリミネーター+リシードSF+決勝)・D3/D4(4チーム制SF+決勝)とも仕様どおり。 |
| `competitions.js:evaluatePromotionAndRelegation` | OK | 順位表を入れ替えずに昇降格とPO結果を算出し `lastPromotionRelegation` に保存。 |
| `competitions.js:processPromotionAndRelegation` | OK | 保存済み昇降格IDを優先適用し、D1〜D4全クラブ入替・フルロスター化・新日程生成まで整合。 |
| `match-engine.js:buildQuickMatchShotStats` | OK | `スコア <= 枠内 <= 総シュート` の不変条件を `Math.max` / `Math.min` で厳密に保証。 |
| `match-engine.js:ensureCompetitionStatsBucket` | OK | `competitionStats[compKey]` を安全に遅延初期化。 |
| `match-engine.js:resolveCompetitionShortLabel` | OK | 11大会の略称マップとフォールバックが整合。 |
| `match-engine.js:resolveMatchCompetitionMeta` | OK | `compKey` 優先、タイトル文字列フォールバックも全大会網羅。 |
| `match-engine.js:isTournamentFinalTitle` / `isTournamentFinalMatch` | OK | 準々決勝・準決勝・決勝T・プレーオフを除外し、真の決勝戦のみ `true` を返す。 |
| `match-engine.js:applyOfficialAppearancesAndTraining` | BUG | L158-166: 試合実戦でのポジション特訓完了時、`p.majorPositions` / `p.secondaryPositions` のみ更新し、`p.mainPositions` / `p.subPositions` / `p.positionTrainingCount` を更新していない。 |
| `match-engine.js:selectWeightedMatchScorer` | OK | GK除外・ポジション/戦術/能力/途中出場重み付け、`totalWeight <= 0` ガードあり。 |
| `match-engine.js:selectWeightedMatchAssister` | OK | 得点者本人とGKを除外し、候補0件時は `null` を返却。 |
| `match-engine.js:generateScorersForQuickMatch` | OK | 延長得点の91〜120分配置・途中出場選手プール切替・公式戦時のみ通算加算が整合。 |
| `match-engine.js:recordCompetitionPlayerMatchStats` | OK | 評価点 `null` を除外して `totalRating` 加算、CS・MOM・カード・得点/アシストを大会別台帳へ記録。 |
| `match-engine.js:simulateAndRecordQuickMatchPlayerStats` | OK | 出場停止前スナップショット→自動交代→出場/得点/評価/CS/カード/規律/士気/大会別記録の順序が整合。 |
| `match-engine.js:applyPostMatchPlayerFatigue` | OK | 戦術・コーチ・監督・プレシーズン半減・延長1.28倍・特性補正・控え微回復・負傷判定が整合。 |
| `match-engine.js:playCurrentCupMatchday` | BUG | ① L646-853 (WCT): 第3戦完了後も `comp.completed = true` / `comp.currentRound` が未更新。② L823 (WCT): `fanGainText` が `totalPreFanGain` ではなく `fanGain` のまま。③ L979-988, L1237-1246 (WARN): `currentDay.matchResult` 代入が `generateCupMatchNews` 存在チェックの内側。 |
| `match-engine.js:applyCupMatchFinancialsAndSupporters` | OK | 欧州/国内カップの収支・興行計算・ジャイアントキリング補正・信頼度更新が整合。 |
| `match-engine.js:sortLeagueClubsList` / `snapshotLeaguePrevRanks` | OK | 空配列・未消化時の `prevRank = null` 処理含め安全。 |
| `match-engine.js:advanceFirstDivisionBackgroundWeek` | BUG | L1704-1718: `h.recentForm` / `a.recentForm` が一切更新されない。 |
| `match-engine.js:playCurrentMatchday` | BUG | ① L1757→L3099→L1760（致命的）: 最終節スキップ消化時、`advanceOtherDivisionsOnMatchday` より先に `processSeasonEnd(true)` が走り他ディビジョン未消化で昇降格確定。② L1745-1749: `quickSummary=true` で開幕前必須設定をバイパス可能。③ L1757-1786: 観戦モーダル終了前にログ・ニュース・`renderAll()` が走りネタバレする。 |
| `match-engine.js:getTeamStarterStats` | OK | `starters.length || 1` で0除算防止、適性・負傷・調子・戦術・特性・フォーメーション・監督信頼補正が整合。 |
| `match-engine.js:simulateMatch` | OK | ポゼッション(22〜78)・期待値クランプ・ポアソン得点・シュート/枠内/xG/パス数・退場補正すべて境界保証あり。 |
| `match-engine.js:calculateAndAssignMatchRatings` | OK | 15分未満無得点交代の評価 `null` 扱い・評価クランプ・MOM選出とフォーム更新が整合。 |
| `match-engine.js:executeAutoSubstitutions` | OK | 最大5枠・GK除外・負傷/レンタル/代表離脱除外・`usedBenchIds` で重複投入防止。 |
| `match-engine.js:applyPostMatchDiscipline` | OK | `preseason` 除外・出場停止消化→累積警告・退場による次節停止付与が整合。 |
| `match-engine.js:processMatchScorersAndRatings` | BUG | ① L2572, L2576: `careerStats` 未初期化の選手で通算得点・アシスト加算がスキップされる。② L2631-2667: カード抽選対象が `starters` 固定で交代出場選手は対象外、交代アウト済み選手が退場し得る。 |
| `match-engine.js:advanceInjuryRecovery` | OK | `injuryDays` あり時は週数同期、なし時は1週減算し0未満にならない。 |
| `match-engine.js:playQuickMatchResult` | OK | `isSimulating` / `isTodayMatchDayPending` ガード後に作戦確認モーダルを閉じて `playCurrentMatchday(false, true)` を呼ぶ。 |
| `match-engine.js:playNextMatchweek` | BUG | L3099（致命的）: `playCurrentMatchday` との実行順不整合で `skipAnimation=true` 最終節時に他ディビジョン未消化のまま `processSeasonEnd(true)` が発火。L2857, L2869 (WARN): `weekMatches` やクラブ参照のnullガード不足。 |
| `match-engine.js:clearMatchLiveTimers` | OK | 5種類のタイマー・キーリスナー・演出DOM状態を漏れなくクリーンアップ。 |
| `match-engine.js:buildLiveMatchTimeline` | OK | `getFreeMinute` が境界分（45 / 90 / 105）を除外して配置している。 |
| `match-engine.js:finishMatchGoalPresentation` | OK | タイマー・リスナー・演出DOMを解除し、進行中ステータス時のみ `startMatchLiveTimer()` を再開。 |
| `match-engine.js:startMatchLiveTimer` | BUG | L4764, L4812: ゴール発生時 `return;` と前半終了判定 `min === 45` の厳密一致（90/105/120は `>=`）による脆弱性。 |
| `match-engine.js:updateMatchLiveScoreboardBanner` | OK | 2レグ合計・延長・PK表示を DOM 不在ガード付きで更新。 |
| `match-engine.js:startExtraTimeFirstHalf` / `startExtraTimeSecondHalf` | OK | 分数・ステータス・モメンタムバー・時計表示を正しく初期化してタイマー開始。 |
| `match-engine.js:advanceLivePenaltyKick` / `startPenaltyShootoutStage` | OK | `pkHistory` 空時のフォールバック、進行カーソル管理、終了時 `FULLTIME` 遷移が整合。 |
| `match-engine.js:resumeSecondHalfMatch` | OK | `ET_BREAK_START` / `ET_HALFTIME` / `HALFTIME` の3状態のみ受け付け連打二重再開を防止。 |
| `match-engine.js:transitionToMatchSummary` | BUG | L5902: `if (matchLiveState.status === 'SUMMARY') return;` の再入ガードがなく、連打で試合終了・優勝演出とSFXが二重再生される。 |
| `match-engine.js:bindSummarySubnavEvents` | OK | `summaryBody.innerHTML` 再生成後の要素に対して1回ずつバインドしており二重登録なし。 |
| `match-engine.js:closeMatchEventModal` | OK | タイマー停止・`isSimulating = false`・`onComplete` をクリアしてから実行するため再入安全。 |
| `match-engine.js:closeMatchPrecheckModal` | OK | モーダル非表示・ロック解除・シーン復帰が整合。 |
| `match-engine.js:openMatchPrecheckModal` | OK | 負傷先発ブロック・`.onclick` 上書きによる二重登録防止・自動入替後の再描画が整合。 |
| `match-engine.js:playBigMatchKickoffCinematicIfNeeded` | BUG | L6404: 存在しない旧プロパティ `gameState.commercial.stadiumId` を参照しており、プレイヤーのカスタムスタジアムが常に無視される。 |
| `match-engine.js:openMatchEventModal` | BUG | ① L6436-6438（致命的）: `currentDay.played = true` より前に `saveGameToStorage(false)` が走り、観戦中リロードで日程と節数が1節ズレる。② L6494: ヘッダー観客動員が `commercialBreakdown.totalAttendance` を使わず旧仮式のためサマリーと矛盾し、欧州アウェイ等で `NaN人` になる。 |
| `main.js:generateSeasonSchedule` | OK | Fisher-Yatesシャッフル＋標準ベルガーテーブルで全クラブ均等対戦・H/A交互（最大2連続）を保証。 |
| `main.js:generateSeasonCalendar` | BUG | L516-524: `planSeasonSlots` に `playerHasEuro` を渡しておらず、`_plannedEarlyCupSlots` / `_plannedEftSlots` も未保存のため単独呼び出し時にズレる。 |
| `main.js:getCurrentCalendarDay` | OK | `calendar` 空チェック＋`Math.min(currentDayIndex, length - 1)` クランプで範囲外参照なし。 |
| `main.js:getCalendarDayPlayerMatch` | OK | リーグ・WCT・欧州LP・欧州PO・国内/欧州決勝Tの5系統すべてで2レグH/A入替・ラウンド名・相手正本解決が整合。 |
| `main.js:isTodayMatchDayPending` | OK | `isSeasonOver`・`day.played` ガード後に `getCalendarDayPlayerMatch(day)` で未消化判定しており安全。 |
| `main.js:hasRemainingCupMatches` | OK | `idx >= curIdx && d && d.isCupMatchDay && !d.played` で当日以降の未消化カップ日を正しく検出。 |
| `main.js:hasPlayerCupMatchOnDay` | OK | 他会場の先行消化を起こさずに、全大会の2レグ含むプレイヤー未消化試合のみ判定。 |
| `main.js:ensureDeadlineDayStateForDay` | OK | `!dayObj.isTransferDeadline` を弾き、未起動時のみ10:00〜23:00の初期状態を作成。 |
| `main.js:isDeadlineDayHourlyActive` | OK | 当日が締切日・`deadlineDayState.active`・ゲームオーバー/シーズン終了でない全条件を検証。 |
| `main.js:advanceDeadlineHour` | BUG | L1148-1176: 24:00閉幕時に閉幕モーダルを出した直後に `return false;` を返すため、`advanceCalendarDay` が同クリックで即翌日へ突き抜ける。 |
| `main.js:advanceCalendarDay` | BUG | ① L1758-1762: 上記デッドライン24:00閉幕時の翌日突き抜け。② L2192-2209: シーズン終了判定が `else if` にあるため、最終カップ日（不出場）に別イベントが重なるとシーズン終了が発火しない。 |
| `main.js:startAdvancingToNextMatch` | BUG | L2248-2250: 当日が未消化試合日のときに `openMatchPrecheckModal()` ではなく直接 `playCurrentMatchday()` を呼び、作戦確認と負傷先発ブロックを素通りする。 |
| `main.js:stopAdvancingCalendar` | OK | `clearInterval`＋`isAdvancingCalendar = false`＋`renderAll()` で安全に停止。 |
| `main.js:getSkipStopSettings` | OK | `appSettings.skipStop` 欠損時も全4項目デフォルト `true` で安全にフォールバック。 |
| `main.js:getPlayerLeagueRank` | OK | 勝点→得失点差→総得点→IDの決定論的ソートで自クラブ順位を算出。 |
| `main.js:captureSkipSnapshot` | OK | 開始日・資金・順位・既存負傷ID・既存受信オファーID・危機フラグをスナップショット化。 |
| `main.js:detectSkipStopReason` | BUG | L2814-2816, L2833: L2814 で `pendingBoardCrisis` を無条件に即リターンしているため、L2833 の `s.board` 設定がデッドコード化。 |
| `main.js:collectSkipDayMatchRecord` | OK | リーグ・カップ（2レグ・PK含む）ともにスコア・勝敗・PK表記を正確に抽出。 |
| `main.js:advanceOneSkipDay` | BUG | L2913-2919: スキップ開始当日が「自クラブ不出場・敗退済みのカップ戦日」の場合、他クラブ消化を一切行わず `curDay.played = true` だけ立てるためカップ戦が永久進行停止する。 |
| `main.js:setSkipActionButtonsDisabled` / `showSkipProgressPanel` / `updateSkipProgressPanel` / `hideSkipProgressPanel` | OK | DOM不在ガード・0除算防止・割合クランプ（0〜100）がすべて適切。 |
| `main.js:buildSkipReport` / `formatSkipSignedMoney` / `openSkipReportModal` / `closeSkipReportModal` | OK | HTMLエスケープ・`_boundPlayerClick` によるイベント二重登録防止・モーダルロック解除が整合。 |
| `main.js:finishSkipRun` | OK | `clearTimeout`・フラグ復帰・締切日到着時初期化・レポート表示が整合。 |
| `main.js:stepSkipRun` | OK | `steps >= 500`・`stalledTicks >= 5` の無限ループ防止、`try/catch` による異常時クリーンアップ完備。 |
| `main.js:startSkipRun` | BUG | L3263: `if (!toSeasonEnd && blockIfMandatoryDutiesPending())` により、「シーズン終了までスキップ」で開幕前の必須業務をバイパスできる。 |
| `main.js:runFastForwardLoop` | OK | `safetyGuard < 500`＋`finally` で `isFastForwardingSeason = false` を確実に復帰。 |
| `main.js:skipToSeasonEnd` / `skipToTargetDate` | OK | 配列空チェック・`NaN` ガード・`clamp` による範囲保証あり。 |
| `main.js:checkPostMatchEvents` | OK | 監督信頼危機→前半終了節メガオファー→確率イベントの優先順が整合。 |
| `main.js:processSeasonEnd` | OK | 他ディビジョン全節消化→最終順位/カップ覇者保存→賞金・残週給与・PSR精算→年間アワード→加齢/引退/契約満了→昇降格評価→オフシーズン案内の順序が単体として整合。 |
| `main.js:startNextSeason` | BUG | ① L13450-13455（致命的）: D2〜D4在籍時、`gameState.schedule` 生成直後に `initSeasonCompetitions()` が同ディビジョンの `schedule` を別ランダムで上書きし両者が別物になる。② L13110-13117, L13155: カレンダー再生成・`currentDayIndex = 0` より前に `initialDay` と `ensureMonthlyLedger` を初期化し前季最終月になる。③ L13234-13244: `club.recentForm` がリセットされない。④ L13468: 開幕ログ日付が `'8/1 (土)'` ハードコード。 |
| `main.js:handlePlayerMatchCompleted` | OK | 保留相談終了・試験戦術カウントダウン・月次収支計上・カップ結果保存・決勝/通常セリフ分岐・プロミス/マイルストーン判定が整合。 |
| `main.js` イベント登録（L15235-15251, L25083-25175） | BUG | ① L15241 (`panelQuickBtn`): 本部パネルの「クイック結果」が `openMatchPrecheckModal` を通さず直接 `playQuickMatchResult()` を呼ぶため負傷先発ブロックが効かない。② L15250: 同日開催カード見出しが `他9試合` ハードコード（D2〜D4は他11試合）。③ L25083-25175 は `initGame()` 内で1回のみ登録で二重登録なし。 |

### 発見したバグ一覧（チェックリスト）
- [ ] 【致命的】 `match-engine.js:1757-1766`, `match-engine.js:3091-3100` — スキップ進行で最終節を消化すると、`playNextMatchweek(true)` 内の `processSeasonEnd(true)` が `advanceOtherDivisionsOnMatchday()` より先に走り、他ディビジョン未消化のまま昇降格・プレーオフが確定する。
- [ ] 【致命的】 `match-engine.js:1757, 1769`, `match-engine.js:6436-6438` — ライブ観戦モーダル起動時のオートセーブが `currentDay.played = true` より前に実行されるため、観戦中にリロードすると `currentWeek` だけ+1された状態で同日再試合となり日程と節数が1節ズレる。
- [ ] 【致命的】 `competitions.js:1870-1895`, `competitions.js:1912`, `competitions.js:1923-1948` — `isEuroCompType` の旧名称タイポ（`'euroTrophy'`, `'euroShield'`）および `backgroundEuroSlots.push` の配置順ミスにより、EPC/ECS決勝T日の判定誤動作と `playerGapOk === false` 時の欧州戦二重登録が発生する。
- [ ] 【致命的】 `competitions.js:1039-1041`, `competitions.js:1077-1079` — `advanceOtherDivisionsOnMatchday` の通常進行時追いつき `while` ループ2箇所に無限ループガードが欠落しており、異常データ時にブラウザがフリーズする。
- [ ] 【致命的】 `main.js:13450-13455`, `competitions.js:902-904` — D2〜D4在籍で次シーズンへ進むと、`startNextSeason` の `gameState.schedule` 生成直後に `initSeasonCompetitions()` → `initLowerDivisionLeague()` がプレイヤー所属ディビジョンの `schedule` を別ランダムで上書きし、両スケジュールが別物になる。
- [ ] 【致命的】 `main.js:2913-2919` — `advanceOneSkipDay` でスキップ開始当日が「自クラブ不出場・敗退済みのカップ戦日」だった場合、他クラブの試合を消化せず `curDay.played = true` だけ立てるため、カップ戦ブラケットが永久に進行停止する。
- [ ] 【致命的】 `main.js:1148-1176`, `main.js:1758-1762` — デッドラインデー24:00閉幕時に `advanceDeadlineHour()` が閉幕モーダルを出した直後に `return false` を返すため、`advanceCalendarDay()` が同クリックで即翌日（9/1・2/1）へ突き抜け月初処理と衝突する。
- [ ] 【中】 `match-engine.js:1745-1749` — `playCurrentMatchday` の `!quickSummary` 条件により、「クイック結果」から開幕前の必須設定（スポンサー・興行）をバイパスできる。
- [ ] 【中】 `calendar-rules.js:349-350, 537-538`, `competitions.js:2039-2040, 2045-2046` — 92クラブ制国内カップのカレンダー表記で `R32`/`R16` が旧32クラブ制の `'1回戦'`/`'2回戦'` のまま残り、`R1`/`R2` と重複している（正しくは `4回戦`/`5回戦`）。
- [ ] 【中】 `calendar-rules.js:883, 893, 965` — 早期カップ・EFTの裏日程フォールバック探索が `!euroDaySet.has(o)` をチェックしておらず、欧州戦日と同一日に衝突し得る。
- [ ] 【中】 `competitions.js:2573-2593` — `checkScheduleCongestion` がプレイヤー不参加・敗退済みの `d.isCupMatchDay` もカウントするため、実際には試合がないのに過密日程ペナルティが誤発動する。
- [ ] 【中】 `match-engine.js:6494` — ライブ試合ヘッダーの観客動員が `matchData.commercialBreakdown.totalAttendance` を使わず旧仮式 `homeClub.supporters * 0.95 + randInt(...)` で再計算しているためサマリーと矛盾し、欧州アウェイ等で `観客 NaN人` になる。
- [ ] 【中】 `match-engine.js:6404` — `playBigMatchKickoffCinematicIfNeeded` が存在しない旧プロパティ `gameState.commercial.stadiumId` を参照しており（正本は `homeClub.commercial.stadiumId`）、カスタムスタジアムが反映されない。
- [ ] 【中】 `match-engine.js:5902` — `transitionToMatchSummary` に `status === 'SUMMARY'` の再入ガードがなく、連打で試合終了・優勝演出とSFXが二重再生される。
- [ ] 【中】 `match-engine.js:1757-1786` — `playCurrentMatchday` がライブ観戦モーダル終了を待たずに `addDailyLog` / `generateMatchweekNews` / `renderAll()` を同期実行するため、観戦中に背景へ試合結果がネタバレ表示される。
- [ ] 【中】 `main.js:13110-13117, 13154-13156, 13452, 13461` — `startNextSeason` がカレンダー再生成・`currentDayIndex = 0` リセット前に `initialDay` 取得と `ensureMonthlyLedger(true, initialDay)` を実行するため、新シーズンのカレンダー表示月と月次台帳が前季最終月（5〜6月）で初期化される。
- [ ] 【中】 `main.js:2192-2209` — `advanceCalendarDay` のシーズン終了判定が `if (isNextDayMatch || eventTriggered)` の `else if` にあるため、リーグ全節消化後の最終カップ日（自クラブ不出場）に別イベントが重なるとシーズン終了が発火しない。
- [ ] 【中】 `main.js:3263` — `startSkipRun` が `!toSeasonEnd` で必須業務チェックを除外しているため、「シーズン終了までスキップ」で開幕前の必須設定をバイパスできる。
- [ ] 【中】 `main.js:15241, 2248-2250`, `match-engine.js:2828-2841` — 本部パネルの「クイック結果」および試合当日の「次の試合まで進む」が `openMatchPrecheckModal()` を経由しないため、負傷先発ブロック（`blockKickoffByInjury`）を素通りできる。
- [ ] 【中】 `match-engine.js:158-166` — `applyOfficialAppearancesAndTraining` で試合実戦によりポジション特訓が完了した際、`mainPositions` / `subPositions` / `positionTrainingCount` が同期されない。
- [ ] 【軽微】 `match-engine.js:646-853` — WCT（プレシーズン杯）完了後に `comp.completed = true` および `comp.currentRound` が更新されない。
- [ ] 【軽微】 `match-engine.js:823` — WCT試合データの `fanGainText` が実際の加算値（`totalPreFanGain`）ではなく基本値 `fanGain` のままになっている。
- [ ] 【軽微】 `competitions.js:979-1005`, `match-engine.js:1704-1718` — 他ディビジョン進行（D1バックグラウンド・D2〜D4）で `club.recentForm` が更新されない。
- [ ] 【軽微】 `match-engine.js:4764, 4812` — `startMatchLiveTimer` の前半終了条件が `min === 45` の厳密一致になっており、45分ゴール発生時に進行不能になり得る脆弱性がある（`>= 45` 推奨）。
- [ ] 【軽微】 `main.js:15250` — 同日開催カードの見出しが `他9試合` とハードコードされており、D2〜D4（1節12試合・他11試合）で件数がズレる。
- [ ] 【軽微】 `main.js:13234-13244` — `startNextSeason` で全クラブの `recentForm` がリセットされず、前シーズンの直近5戦が持ち越される。
- [ ] 【軽微】 `main.js:13468` — 新シーズン開幕ログの日付が `'8/1 (土)'` とハードコードされている（実際は7/1で曜日も年度変動）。
- [ ] 【軽微】 `main.js:2814-2816, 2833` — `detectSkipStopReason` で L2814 が `pendingBoardCrisis` を無条件リターンしているため、L2833 の `s.board` 自動停止設定がデッドコード化している。
- [ ] 【軽微】 `match-engine.js:2572, 2576` — `processMatchScorersAndRatings` で `careerStats` 未初期化の選手が得点・アシストすると通算成績が加算されない。
- [ ] 【軽微】 `match-engine.js:2631-2667` — リーグ戦のカード抽選対象が `starters` 固定のため、途中出場選手はカードを受けず交代アウト済み選手が終盤に退場し得る。
- [ ] 【軽微】 `main.js:515-525` — `generateSeasonCalendar` 単独呼び出し時に `playerHasEuro` や早期カップ/EFTスロットが同期されない。
- [ ] 【軽微】 `competitions.js:480` — `selectPkKickerPool` で `club.players` 全員が `isRetired` の場合、空配列が返り `simulatePenaltyShootout` で `% 0` による `NaN` 参照が起き得る。
- [ ] 【軽微】 `competitions.js:2981-2984` — `rehydrateCompetitionsClubRefs` で `preseasonCup.participants` のリハイドレートが抜けている。

---

## 監査領域：移籍市場・交渉・契約更新・レンタル・フリーエージェント
（対象：`models.js` の市場価値・移籍金・市場生成・検索・予算検証系、`main.js` のメガオファー・契約更新・リスティング・レンタル・ボスマン・送受信オファー・カウンター交渉・放出・ショートリスト・市場描画・イベント登録）

### 全関数チェック表
| ファイル:関数名 | 判定 | 内容・確認根拠 |
|---|---|---|
| `models.js:calculatePlayerWage` | OK | OVR帯別カーブ＋年齢係数で算出し、`clamp(rounded, 1, 260)` で境界保証。 |
| `models.js:calculatePlayerSalary` | OK | `calculatePlayerWage * 52` の単純ラッパーで整合。 |
| `models.js:calculateMarketValueFromOvrAndAge` | OK | `NaN` 防御・`MARKET_VALUE_MODEL` 有無両対応・年齢/契約/ポジション/成績/通算出場補正と `clamp(fee, 200, 220000)` が整合。 |
| `models.js:isWchMarketBoostActive` | OK | `mult <= 1` 除外・`expiresSeason >= curSeason` 判定が安全。 |
| `models.js:calculatePlayerMarketValue` | OK | 動的OVR優先・序盤1〜14試合の過去実績ブレンド・負傷倍率・WCHブースト反映と下限/上限クランプが整合。 |
| `models.js:calculateTransferFee` | OK | フリー/契約残0年は `0` 返却、有償対象は `Math.max(marketVal, ...)` で市場価値以上を保証。 |
| `models.js:generateTransferMarket` | OK | 契約満了プール優先編入・名前重複排除・フリー選手のOVR上限キャップ・`generateEuropeanTransferList` 連携が整合。 |
| `models.js:generateEuropeanTransferList` | OK | 既存欧州選手の継続性維持（高齢引退・契約更新）・ポジション構成に応じた不足枠補充・OVRキャップが整合。 |
| `models.js:applyInitialEuropeanDomesticStats` / `advanceEuropeanTransferListMatchweek` | OK | `processedIds` で重複進行防止・`maxSeasonApps` 上限クランプあり。 |
| `models.js:getEuropeanCompetitionClubsWithPlayers` | OK | 3大会の他国クラブを `Map` で重複排除し、選手配列ありのみ返却。 |
| `models.js:findTransferTargetWithSeller` | BUG | L2858-2913（致命的）: 1部(`gameState.clubs`)と2部(`championship.clubs`)しか検索しておらず、3部(`leagueOne.clubs`)・4部(`leagueTwo.clubs`)が完全に欠落。D3・D4所属選手の移籍・レンタル・事前合意交渉が一切開始・締結できない。 |
| `models.js:getSafeTransferBudget` / `getTransferRetentionInfo` / `getTransferRetentionRate` | OK | 昇降格後ディビジョン・残週給与・最低保証収入・健全度別還元率の算出が整合。 |
| `models.js:checkTransferBudgetAvailability` / `checkWageBudgetAvailability` / `applyPlayerSaleBudgetProceeds` | OK | 移籍予算・総資金・給与残枠の厳格検証と売却益還元率計算が整合。 |
| `models.js:getInjuryMarketValueMultiplier` | OK | 負傷日数・既往歴・負傷傾向による減額倍率が境界含め安全。 |
| `main.js:syncPendingMegaOfferToIncomingOffers` | OK | 対象不在時のキャンセル処理・金額補完・`incomingOffers` との重複防止同期が整合。 |
| `main.js:triggerMegaOfferEvent` | OK | ウィンドウ開放チェック・12名超ガード・レンタル中/流出確定除外・D2閾値・破格額算出が整合。 |
| `main.js:openMegaOfferModal` | OK | 対象不在時のクリーンアップ・モーダル3択（承諾/拒否/保留）が整合。 |
| `main.js:acceptPendingMegaOffer` | BUG | L3707-3758（致命的）: ① `validatePlayerDeparture` を呼ばずに売却できるため実働11名未満・GK0名に陥る恐れ。② `playerClub.players` から除外するだけで売却先クラブ／`euroTransferList` への移動・`seasonHistory` 記録・退団演出・SNS反応が欠落し選手が消滅する。 |
| `main.js:rejectPendingMegaOffer` | BUG | L3782: `formatGlobalFansDelta(playerClub.supporters || 18000, 250)` と第1引数に `playerClub` オブジェクトではなく数値を渡している。 |
| `main.js:calculatePlayerDemandSalary` / `calculatePlayerDemandYears` | OK | 既存キャッシュ優先・活躍度/プライド/忠誠補正・下限800/年数1〜4年クランプが整合。 |
| `main.js:openContractNegotiationModal` | OK | レンタル加入中ブロック・失敗回数/決裂状態反映・交渉セッション初期化が整合。 |
| `main.js:isPreContractEligible` | BUG | L6802-6814: レンタル加入中・レンタル放出中・引退済み・既に `preContract` 締結済みの選手を除外していない。 |
| `main.js:updateRosterRowListingState` | OK | 対象行DOMのみ部分更新し、放出・レンタル両ボタンの表示とステータススロットを同期。 |
| `main.js:toggleLoanListing` / `toggleTransferListing` | OK | レンタル契約中ブロック・相互排他（片方ONで他方OFF）・`dirtyViews` 設定・自動セーブ予約が整合。 |
| `main.js:triggerLoanListingOffers` | OK | ウィンドウ開放・レンタルリスト対象・同一バイヤー重複排除・禁断ライバル除外・給与100%相手負担のオファー生成が整合。 |
| `main.js:triggerPreContractDepartures` | BUG | L7165-7171: 候補フィルタにレンタル加入中（`loanStatus.isLoan`）・レンタル放出中（`loanStatus.isLoanOut`）の除外がなく、他クラブから借りている選手がボスマン流出する恐れがある。 |
| `main.js:getTransferWindowRemainingDays` / `getTransferOfferResponseTiming` / `formatOfferWaitLabel` / `formatOfferDeadlineLabel` / `isTransferWindowCurrentlyOpen` | OK | デッドライン時間制・通常日次制の両方で残り日数・回答タイミング算出が整合。 |
| `main.js:openTransferNegotiationModal` | OK | PSR補強禁止チェック・ウィンドウ外ガード・格不足/決裂済チェック・ライバル割増1.25倍・初期セッション生成が整合。 |
| `main.js:computeNegotiationCashflowWarning` / `refreshNegCashflowWarning` | OK | 契約更新・個人交渉・完全移籍・レンタル・事前合意の全モードで予算超過と運転資金警告を算出。 |
| `main.js:buildUnifiedPlayerModalHeaderData` | OK | 欠損フィールドへの安全なフォールバック・フリー選手時の色/背番号/契約表示が整合。 |
| `main.js:renderNegotiationModal` | BUG | L8286-8295: レンタル負担率スライダーの `input` イベントで `refreshNegCashflowWarning()` が呼ばれておらず、給与予算・キャッシュフロー警告がリアルタイム更新されない。 |
| `main.js:getTransferUpfrontAmount` | OK | 負数/NaN防御・分割年数1以上クランプで安全。 |
| `main.js:validateCpuSellerDeparture` | OK | CPU売却元の最小実働人数(16名)・最小GK数(2名)を検証。 |
| `main.js:applySellOnRightsOnSale` | OK | `sellOnRights` から該当条項を1回だけ精算・削除し、前所属クラブへ分配。 |
| `main.js:submitNegotiationOffer` | BUG | L8620, L8775（致命的）: 個人交渉・フリー/事前合意決裂時に `target.negotiationFailed = true` を設定するが、ウィンドウ閉幕時・新シーズン開始時のいずれでもリセットされず永久に再交渉不能になる。 |
| `main.js:updateOutgoingOffersExpiry` | OK | 時間制/日次制両対応・ウィンドウ閉幕失効・CPU最低人数再検証・逆提示上限クランプ（`ceilingFee`）が整合。 |
| `main.js:buildOutgoingOfferSummaryRowsHtml` / `resolveOutgoingOfferSecretarySpeechPages` / `showOutgoingOffersSecretarySummaryModal` | OK | HTMLエスケープ・複数回答時のサマリー表示とオファータブ遷移が整合。 |
| `main.js:acceptCpuCounterOffer` / `submitOutgoingCounterOffer` | OK | ウィンドウ開放チェック・頭金予算検証・履歴追記・ステータス遷移が整合。 |
| `main.js:openPersonalTermsNegotiationModal` / `withdrawPersonalTermsNegotiation` | OK | `status === 'agreed'` 検証・ウィンドウ開放チェック・対象選手不在時キャンセル・撤回時クローズが整合。 |
| `main.js:completeOutgoingTransferSigning` | BUG | ① L9647-9702: 完全移籍・レンタル加入時に `target.transferListed = false; target.isLoanListed = false;` がクリアされず、放出リスト掲載CPU選手を獲得すると加入直後から自クラブの放出リストに載ったままになる。またレンタル加入時に `target.clubId = playerClub.id` が設定されない。② L9639-9676: 欧州リスト経由（`isEuroVirtual`）獲得時、欧州コンペ参加クラブの `players` から除外されず二重所属になり得る。③ L9436-9446: `dealType === 'buy'` で `personalTermsAgreed === false` の直接呼び出しガードがない。④ L9610, L9640: 分割払い購入時に相手CPUクラブへ全額即時加算。⑤ L9778 (軽微): `playerClub.players.push(target)` 前の重複IDガードなし。 |
| `main.js:cancelOutgoingOffer` | OK | 状態ガード・`status = 'cancelled'` 設定・バッジ更新が整合。 |
| `main.js:getClubRealisticMaxTransferFee` / `getForeignClubRealisticMaxTransferFee` / `pickForeignBuyerClubForOffer` | OK | ディビジョン/クラブ格に応じた上限額算出・既存バイヤー除外が整合。 |
| `main.js:canClubRealisticallyBidForPlayer` | WARN | L10010: `isClubSecondDivision(club)` のみ判定しており、D3・D4クラブがD1用の `rep >= 72` 分岐へフォールバックする。 |
| `main.js:generateIncomingOfferForPlayer` | BUG | ① L10163-10165: フォールバックに実在クラブ名 `'レアルマドリード W'` が残存（規約違反）。② L10219: 存在しないプロパティ `currentDay.formattedDate` を参照（常に `undefined`）。 |
| `main.js:triggerPriorityTransferListedOffers` / `triggerIncomingTransferOffer` | OK | ウィンドウ開放チェック・レンタル中除外・放出リスト優先選定が整合。 |
| `main.js:updateIncomingOffersExpiry` | BUG | L10630-10787: `personal_terms` および `negotiating` 状態の受信オファーに `!isWindowOpenNow`（移籍市場閉幕）の失効チェックがなく、市場閉幕後に売却・レンタル放出が成立してしまう。 |
| `main.js:validatePlayerDeparture` | OK | レンタル加入中ブロック・実働11名未満/GK0名ブロックが整合。 |
| `main.js:cancelOtherIncomingOffersForPlayer` | OK | 同一選手の他アクティブオファーおよびモーダル保持オファーを一括キャンセル。 |
| `main.js:completeIncomingSaleToBuyer` | BUG | L10898-10918: 国内CPUクラブへ売却時、`target.clubId = buyer.id` が設定されず、さらに `ensureClubSquadNumbers(buyer)` を呼ばないため売却先クラブで背番号重複が発生し得る。 |
| `main.js:evaluateIncomingPersonalTermsAgreement` | OK | 格差・下位リーグ降格拒否・スタメン士気・放出リスト補正と確率クランプ(0.20〜0.97)が整合。 |
| `main.js:finalizeIncomingOfferTransfer` | BUG | L11004-11030: レンタル放出確定時に `target.transferListed = false` がクリアされない（`isLoanListed = false` のみ）。 |
| `main.js:acceptIncomingOffer` | BUG | L11065-11118: 移籍ウィンドウ期間外（`!isTransferWindowCurrentlyOpen()`）のチェックがなく、市場閉幕後でも未失効オファーを承諾できてしまう。 |
| `main.js:rejectIncomingOffer` | OK | `negotiating`/`personal_terms` 撤回対応、メガオファー連動時のサポーター・要求週給更新が整合。 |
| `main.js:openCounterOfferModal` / `openOutgoingCounterOfferModal` / `updateOutgoingCounterModalCalculation` / `updateCounterOfferModalCalculation` / `closeCounterOfferModal` / `counterIncomingOffer` | OK | 受信・送信両モードのUI切替・予算警告・クローズ時状態リセットが整合。 |
| `main.js:submitCounterOffer` | BUG | L11464-11504: 受信上乗せ送信時に移籍ウィンドウ期間外チェックおよび `offer.status`（`pending`/`cpu_revised`）ガードがなく、期間外送信や多重送信で `round` が不正加算され得る。 |
| `main.js:openIncomingOfferModal` / `renderIncomingOfferBody` / `acceptIncomingOfferModal` / `rejectIncomingOfferModal` / `closeIncomingOfferModal` | OK | 対象不在ガード・退団検証・売却/拒否処理・クローズ時クリーンアップが整合。 |
| `main.js:counterDemandIncomingOffer` | BUG | L11745-11790: 成否後に `gameState.incomingTransferOffer` をクリアしておらず、また成功時にニュース・退団演出・SNS反応が呼ばれない。 |
| `main.js:closeNegotiationModal` / `extendPlayerContract` / `signMarketPlayer` | OK | モーダル閉鎖・セッションクリア・プロフィール再同期が整合。 |
| `main.js:releaseRosterPlayer` | OK | レンタル中ブロック・実働11名/GK最低1名ガード・確認ダイアログ・フリー市場編入・演出が整合。 |
| `main.js:toggleShortlist` / `isInShortlist` / `switchMarketSubtab` / `updateMarketBadges` / `renderShortlist` / `switchOffersTab` / `buildOfferHistoryLineHtml` / `renderIncomingOffers` / `resolveEuroClubMarketBucket` / `getMarketSortableAttrValue` / `updateMarketSortHeaderIndicators` / `renderMarket` | OK | フィルタ・ソート・サブタブ切替・バッジ件数・重複排除（`seenIds`）が整合。 |
| `main.js:handleOfferActions`（L25756-25879） | OK | `initGame()` 内で1回のみ登録、各アクションで `e.preventDefault()` / `e.stopPropagation()` によりグローバル委譲との二重発火を防止。 |
| `main.js:simulateCpuTransferNewsDaily` | OK | CPU最低人数・GK保護・禁断ライバル除外・ニュース生成が整合。 |
| `main.js:recordWindowTransferRecap` / `buildTransferWindowSummary` / `triggerDeadlineWindowClosedSummary` | OK | 加入・退団履歴の20件上限管理、収支集計、閉幕サマリー生成が整合。 |

### 発見したバグ一覧（チェックリスト）
- [ ] 【致命的】 `models.js:2858-2913` — `findTransferTargetWithSeller` が1部(`gameState.clubs`)と2部(`championship.clubs`)しか検索しておらず、3部(`leagueOne.clubs`)・4部(`leagueTwo.clubs`)が欠落しているため、D3・D4所属選手の獲得・レンタル・事前合意交渉が一切開始・締結できない。
- [ ] 【致命的】 `main.js:8620, 8775`, `main.js:13234-13440` — 交渉決裂時に設定される `target.negotiationFailed = true`（UI表記「今ウィンドウ交渉決裂済」）が移籍ウィンドウ閉幕時にも新シーズン開幕時にもリセットされないため、一度決裂した選手とは永久に再交渉不能になる。
- [ ] 【致命的】 `main.js:3707-3758` — `acceptPendingMegaOffer` が `validatePlayerDeparture` を呼ばずに選手を売却できるため実働11名未満・GK0名に陥る恐れがあり、さらに売却先クラブ／`euroTransferList` への移籍処理・`seasonHistory` 記録・退団演出・SNS反応が欠落して選手がゲーム世界から消滅する。
- [ ] 【中】 `main.js:10630-10787` — `updateIncomingOffersExpiry` の `personal_terms` および `negotiating` 状態に `!isWindowOpenNow`（移籍市場閉幕）の失効チェックがなく、移籍期間終了後（9月・2月以降）に交渉が成立して売却・レンタル放出が実行されてしまう。
- [ ] 【中】 `main.js:11065-11118` — `acceptIncomingOffer` に移籍ウィンドウ期間外（`!isTransferWindowCurrentlyOpen()`）のチェックがなく、市場閉幕後でも未失効オファーを承諾して個人交渉へ進められる。
- [ ] 【中】 `main.js:11464-11504` — `submitCounterOffer` の受信上乗せ送信時に移籍ウィンドウ期間外チェックおよび `offer.status`（`pending`/`cpu_revised`）ガードがなく、期間外送信や連打による `round` 二重加算が起き得る。
- [ ] 【中】 `main.js:9647-9702` — `completeOutgoingTransferSigning` で完全移籍・レンタル加入時に `target.transferListed = false; target.isLoanListed = false;` がクリアされず、放出リスト掲載中のCPU選手を獲得すると加入直後から自クラブの放出リストに載ったままになる。またレンタル加入時に `target.clubId = playerClub.id` が設定されない。
- [ ] 【中】 `main.js:9639-9676` — `completeOutgoingTransferSigning` で欧州リスト経由（`isEuroVirtual: true`）の選手を獲得した際、欧州コンペ出場クラブ（`competitions.*.participants`）の `players` 配列から削除されず二重所属になり得る。
- [ ] 【中】 `main.js:10898-10918` — `completeIncomingSaleToBuyer` で国内CPUクラブへ売却した際、`target.clubId = buyer.id` が設定されず、また `ensureClubSquadNumbers(buyer)` を呼ばないため売却先クラブで背番号重複が発生し得る。
- [ ] 【中】 `main.js:7165-7171` — `triggerPreContractDepartures` の候補フィルタにレンタル加入中（`loanStatus.isLoan`）・レンタル放出中（`loanStatus.isLoanOut`）の除外がなく、他クラブからレンタル加入中の選手が海外クラブへボスマン流出する恐れがある。
- [ ] 【中】 `main.js:6802-6814` — `isPreContractEligible` がレンタル加入中・レンタル放出中・引退済み・既に `preContract` 締結済みの選手を除外していない。
- [ ] 【中】 `main.js:9436-9446` — `completeOutgoingTransferSigning` に `dealType === 'buy'` かつ `!offer.personalTermsAgreed` の直接呼び出しをブロックするガードがない。
- [ ] 【中】 `main.js:9610, 9640` — 分割払い購入時、自クラブは頭金 `upfrontFee` のみ支払う一方、相手CPUクラブには全額 `offer.offeredFee` を即時加算している。
- [ ] 【中】 `main.js:11745-11790` — `counterDemandIncomingOffer` で成否後に `gameState.incomingTransferOffer` をクリアしておらず、成功時にニュース・退団演出・SNS反応も呼ばれない。
- [ ] 【中】 `main.js:11004-11030` — `finalizeIncomingOfferTransfer` のレンタル放出確定時に `target.transferListed = false` がクリアされない。
- [ ] 【軽微】 `main.js:3782` — `rejectPendingMegaOffer` で `formatGlobalFansDelta(playerClub.supporters || 18000, 250)` と第1引数に `playerClub` オブジェクトではなく数値を渡している。
- [ ] 【軽微】 `main.js:10163-10165` — `generateIncomingOfferForPlayer` のフォールバッククラブ名に実在名 `'レアルマドリード W'` が残存している（規約違反）。
- [ ] 【軽微】 `main.js:10219` — `generateIncomingOfferForPlayer` が存在しないプロパティ `currentDay.formattedDate` を参照しており常に `undefined` になる。
- [ ] 【軽微】 `main.js:8286-8295` — `renderNegotiationModal` のレンタル負担率スライダー操作時に `refreshNegCashflowWarning()` が呼ばれず、給与予算・キャッシュフロー警告がリアルタイム更新されない。
- [ ] 【軽微】 `main.js:9778` — `completeOutgoingTransferSigning` の `playerClub.players.push(target)` 直前に同一ID重複所属ガードがない。
- [ ] 【軽微】 `main.js:10010` — `canClubRealisticallyBidForPlayer` が `isClubSecondDivision` のみ分岐しており、D3・D4クラブがD1用の `rep >= 72` 判定へフォールバックする。

---

## 監査領域：選手成長・加齢・引退・ユース育成・代表招集
（対象：`national-teams.js` 全10関数、`models.js` の成長・潜在能力・引退・ユース生成/スカウト系、`main.js` のユース覚醒/昇格/卒業/スカウトUI・代表ウィーク/国際大会・引退相談/レジェンド引退式/スタッフ加齢・イベント登録）

### 全関数チェック表
| ファイル:関数名 | 判定 | 内容・確認根拠 |
|---|---|---|
| `national-teams.js:getCountryNameJa` | OK | 全52か国の日本語名マップと未登録国名のフォールバックが整合。 |
| `national-teams.js:getPlayerPositionGroup` | BUG | L132-141: `player.position` と `player.mainPositions[0]` のみ参照し、`player.primaryPosition` / `player.pos` を見ていない。 |
| `national-teams.js:hashStringSeed` / `createSeededRng` | OK | FNV-1a＋Mulberry32の決定的PRNG、`|| 1` でシード0回避済み。 |
| `national-teams.js:resolveClubDivisionKey` | BUG | L180（致命的）: `cid.startsWith('c') && cid !== 'c1'` により、`getDivisionFn`・`club.division` 未設定時に `'c'` 始まりのD1クラブ（`chelsea` / `crystal_palace` 等）がD2扱いになる。 |
| `national-teams.js:getNationalSelectionCriteria` | OK | 代表実力値とD1〜D4ディビジョン別の最低OVR基準・スコア補正が仕様どおり。 |
| `national-teams.js:selectNationalSquad` | OK | 引退・負傷・レンタル放出中を除外、`seenIds` 重複排除、ポジション枠(GK3/DF8/MF7/FW5)＋最大23名補充が整合。 |
| `national-teams.js:selectAllNationalSquads` | BUG | L323-329: 第4引数 `options` を受け取らず `selectNationalSquad` へ転送していないため `getDivisionFn` 等を渡せない。 |
| `national-teams.js:getTournamentParticipants` | OK | 地域フィルタ・戦力降順ソート・`maxTeams` 上限切り出しが整合。 |
| `national-teams.js:drawTournamentPodium` | OK | シード固定の重み付き非復元抽選、空配列時フォールバック・`Math.min(4, remaining.length)` ガードあり。 |
| `models.js:createYouthPlayer` / `createYouthSquad` | OK | ディビジョン別初期能力カーブ・年齢ペナルティ・ポジション適性・特性・`ensurePlayerPotential` 呼び出しが整合。 |
| `models.js:initPromotedYouthCareerFields` | OK | 昇格シーズン/年/年齢・`isYouth = false`・履歴/通算成績リセットが整合。 |
| `models.js:shouldExcludeIntlDutyForLineup` | OK | 非試合日の代表ウィーク／夏大会期間中は編成表示から代表選手を除外しない設計が整合。 |
| `models.js:computeStatGrowth` | WARN | L4223: `isPlayerClub === true` 時に引数 `clubContext` ではなく `getPlayerClub()` を直接参照している。その他カーブ・施設・コーチ・調子・高OVRソフトキャップは整合。 |
| `models.js:ensurePlayerPotential` | OK | 選手IDの決定的ハッシュによる `potentialCap` 算出、既存 `potentialCap` が `curOvr` 未満時の引き上げ、ランク同期が整合。 |
| `models.js:getPositionGrowthWeights` | OK | GK/DF/FW/MF の成長配分ウェイトが整合。 |
| `models.js:applyGrowthProgressDelta` | OK | 小数ゲージ蓄積→±1到達時のみ整数反映、`clamp(15, 99)`、`attributes` 再計算、`seasonGrowthDelta` 記録が整合。 |
| `models.js:getPotentialHeadroomFactor` | OK | 潜在上限までの余地に応じた5段階減衰倍率（1.25〜0.14）が整合。 |
| `models.js:recordMonthlyPlayerGrowthEvent` | OK | 自クラブ選手の月間OVR変動をID単位でマージ記録、`beforeOvr` 保持・`afterOvr` 上書きが整合。 |
| `models.js:applyPostMatchRealTimeGrowth` | OK | `rating` の `isFinite` ガード・成長上限年齢・潜在余地/年齢/評価点/G+A補正・下部CPUスケール抑制が整合。 |
| `models.js:applyMonthlyRealTimeGrowthForClub` | OK | 長期負傷(21日/3週以上)除外・年間成長の12分割・レンタル組上乗せ・ユース頭打ちキャップが整合。 |
| `models.js:shouldPlayerRetire` | OK | `persuaded` で除外、`accepted` で確定、33歳以上確率＋成長型補正が整合。 |
| `models.js:calculateRetirementConsultationScore` | OK | 33歳以上・レンタル中除外・既ステータス除外・年齢/市場価値/出場機会の確率＆優先度算出が整合。 |
| `models.js:calculateRetirementPersuasionChance` | BUG | L4814: クラブオブジェクトに存在しない `club.rank` プロパティを参照しており、目標順位達成時の +6% 引き留めボーナスが一度も発動しない。 |
| `models.js:getYouthScoutMaxSlots` / `getYouthScoutMissionCost` | OK | スカウトLv連動枠数(1〜4枠)・派遣期間(3/6/9ヶ月)コスト丸めが整合。 |
| `models.js:createYouthScoutProspect` | BUG | ① L6891-6898（致命的）: `createYouthPlayer` 内で `potentialCap` が確定した後に `prospect.potential` を上書きしているが、`potentialCap` を再計算していないため POT S 等に昇格しても旧ランク上限で頭打ちになる。② L6872 (軽微): `avatarData` 生成後に `age` を再ランダム化。 |
| `models.js:dispatchYouthScout` | BUG | L6928: `playerClub.funds -= totalCost` の後に `syncTransferBudgetWithFunds(playerClub)` を呼んでおらず移籍予算と同期ズレが生じる。 |
| `models.js:recallYouthScout` / `dismissYouthScoutReport` | OK | 配列・ID存在ガードと除去処理が整合。 |
| `models.js:advanceYouthScoutingDaily` | BUG | L7003-7027: `showSecretaryModal(...)` 呼び出しに `!isFastForwardingSeason` ガードがなく、高速スキップ中に定期報告モーダルが大量にキューへ積まれる恐れ。 |
| `models.js:signYouthScoutReportToAcademy` | OK | ユース上限チェック・レポート除去・`youthSquad` 追加が整合。 |
| `models.js:promoteYouthScoutReportDirectly` | BUG | L7081-7090: ① `playerClub.retiredNumbers`（永久欠番）を `usedNums` に含めておらず永久欠番を割り当て得る。② `checkWageBudgetAvailability`（給与予算チェック）欠落。③ `prospect.clubId = playerClub.id` 未設定。 |
| `main.js:pickYouthAwakeningTrait` | OK | 既存3特性上限チェック・`PLAYER_TRAIT_DEFINITIONS` 照合・重複除外が整合。 |
| `main.js:triggerYouthAwakeningEvent` | BUG | ① L4326-4331（致命的）: 覚醒で `youth.potential` が1段階アップしても `youth.potentialCap` を更新していない（`potentialRating` のみ更新）。② L4432 (軽微): ヒーロー画像に無関係な `event_medical.webp` を使用。 |
| `main.js:releaseYouthPlayer` | OK | 確認ダイアログ・配列除去・ログ・自動セーブ予約が整合。 |
| `main.js:promoteYouthPlayer` | BUG | L11871-11912: ① `youth.clubId = playerClub.id` 未設定。② `youth.transferFee` 未再計算。③ 空き背番号探索（`num = 18..99`）が `pickAvailableSquadNumber` を使わず満杯時に99重複の恐れ。 |
| `main.js:demotePlayerToYouth` | WARN | L11927-11929: 中身が空のスタブ（`return;`）のまま残存し、`promoteYouthPlayer` L11831 のエラー文言に「U-21へ派遣してください」と旧仕様が残っている。 |
| `main.js:getYouthTopTeamReadyThreshold` | OK | 実働選手平均OVR-4・下限46クランプが安全。 |
| `main.js:releaseYouthToFreeMarket` | OK | ユース配列除去・フリー属性設定・重複チェック付きで `transferMarket` へ追加。 |
| `main.js:transferYouthToSuitorClub` | BUG | L11972-12010: ① `suitorClub.players.push(youth)` 時に `youth.clubId = suitorClub.id`・`MAX_SQUAD_SIZE` 上限チェック・`ensureClubSquadNumbers(suitorClub)` がすべて欠落。② 育成補償金が `funds` 直接加算のみで `applyPlayerSaleBudgetProceeds` や月次財務台帳に未計上。 |
| `main.js:pickYouthOfferSuitorClub` / `showYouthPromotionOrOfferModal` / `checkMonthlyYouthPromotionEvents` | OK | ディビジョン適正抽選・クールダウン75日・昇格失敗時の卒業フォールバックが整合。 |
| `main.js:queueYouthGraduationDecisions` | BUG | L12156-12169: 22歳卒業ユースを `youthSquad` に残置したまま非同期モーダルで処理するため、決定前にリロードまたは次シーズン開始すると22歳超のユースが残留し続ける。 |
| `main.js:promoteYouthCandidate` / `dismissYouthCandidate` | BUG | L12404-12480: `promoteYouthCandidate` で `prospect.clubId` 未設定・16歳未満チェック欠落。`dismissYouthCandidate` で補償金 `+300` 後の `syncTransferBudgetWithFunds` と月次台帳計上が欠落。 |
| `main.js:formatSeasonOvrGrowthBadgeHtml` / `renderYouthSquad` / `renderYouthScoutingPanel` | OK | 16歳未満昇格不可表示・満員ボタン無効化・`NaN` ガードが整合。 |
| `main.js:ageAndRenewCoachingStaffAtSeasonEnd` | OK | `agedStaffIds` で二重加齢防止・高齢勇退(監督72/CPU70)・CPU後任補充が整合。 |
| `main.js:callUpSquadsForIntlBreak` / `callUpSquadsForTournament` / `activateContinuingSummerTournaments` | OK | 52か国選出・`onIntlDuty` / `intlDutyCode` 設定・7/1継続夏大会同期が整合。 |
| `main.js:processInternationalBreakEvent` | BUG | L31333-31349: 代表ウィーク終了時に `if (p && p.onIntlDuty)` で無条件帰還させており、国際大会（`intlDutyCode !== 'INTL'`）招集中の選手を誤帰還させ得る。 |
| `main.js:notifyIntlBreakPlayerInjuries` | OK | 高速スキップ時はモーダル抑止・診断/離脱期間の安全フォーマットが整合。 |
| `main.js:processWchYoungBreakoutEvent` | BUG | L31507-31531: 永続能力加算時に `seasonGrowthDelta` / `potentialCap` を更新せず、`p.attributes` を手動部分加算しているため `getPlayerFiveAttributes` 再計算と不整合が起きる。 |
| `main.js:processInternationalTournamentEvents` | BUG | L31656-31660, L31739-31743（致命的）: 冬大会（ACN/AFN）の開幕・閉幕時に `for (const club of getAllManagedLeagueClubs()) optimizeClubStarters(club, 'league')` を `!club.isPlayer` チェックなしで実行しており、プレイヤーの手動スタメンが1月に無断上書きされる。 |
| `main.js:isClubRetirementLegend` / `buildRetiredLegendsList` / `retireClubSquadNumber` / `triggerLegendRetirementCeremony` | OK | 殿堂基準判定・上位2名選出・永久欠番1〜99範囲/重複チェック・セレモニー演出が整合。 |
| `main.js:buildPlayerRetirementOrListingLabelHtml` / `openRetirementConsultationModal` / `resolveRetirementConsultationDecision` | WARN | L46315 (軽微): 相談モーダルのヒーロー画像に無関係な `event_medical.webp` を使用。その他説得/受入/売却/保留の分岐と状態遷移は整合。 |
| `main.js:evaluateMidseasonRetirementConsultations` | BUG | L46268-46296: 高速スキップ中（`isFastForwardingSeason`）はモーダルを開かずに `retirementStatus = 'considering'` を設定して抜けるため、未解決のままシーズン末を迎えると確認なしで引退抽選対象になる。 |

### 発見したバグ一覧（チェックリスト）
- [ ] 【致命的】 `models.js:6891-6898` — `createYouthScoutProspect` で `createYouthPlayer` 実行後に `prospect.potential` を上書きしているが、既に確定済みの `prospect.potentialCap` を再計算していないため、スカウトで POT S/A を発掘しても旧ランクの上限で成長が頭打ちになる。
- [ ] 【致命的】 `main.js:4326-4331` — `triggerYouthAwakeningEvent` でユース覚醒により `youth.potential` が1段階アップした際、`youth.potentialRating` のみ更新して `youth.potentialCap` を更新していないため、成長上限が覚醒前のまま固定される。
- [ ] 【致命的】 `national-teams.js:180` — `resolveClubDivisionKey` のフォールバック判定 `cid.startsWith('c') && cid !== 'c1'` により、`getDivisionFn`・`club.division` 未設定時に `'c'` 始まりのD1クラブ（`chelsea` / `crystal_palace` 等）が誤ってD2扱いになる。
- [ ] 【致命的】 `main.js:31656-31660, 31739-31743` — `processInternationalTournamentEvents` で冬大会（ACN/AFN）の開幕・閉幕時に `!club.isPlayer` チェックなしで `optimizeClubStarters(club, 'league')` を全クラブへ実行しており、プレイヤーが組んだスタメンが無断で自動上書きされる。
- [ ] 【中】 `models.js:6928` — `dispatchYouthScout` で `playerClub.funds -= totalCost` の後に `syncTransferBudgetWithFunds(playerClub)` を呼んでおらず、総資金と移籍予算残高がズレる。
- [ ] 【中】 `models.js:7081-7090` — `promoteYouthScoutReportDirectly` で `playerClub.retiredNumbers`（永久欠番）を除外しておらず永久欠番が割り当てられ得るほか、給与予算チェック（`checkWageBudgetAvailability`）と `prospect.clubId = playerClub.id` 設定が欠落している。
- [ ] 【中】 `models.js:7003-7027` — `advanceYouthScoutingDaily` の `showSecretaryModal` 呼び出しに `!isFastForwardingSeason` ガードがなく、高速スキップ中に定期報告モーダルが大量キュー登録される恐れがある。
- [ ] 【中】 `main.js:11871-11912` — `promoteYouthPlayer` で `youth.clubId = playerClub.id` と `youth.transferFee` 再計算が欠落しており、空き背番号探索も `pickAvailableSquadNumber` を使わず満杯時に99番が重複し得る。
- [ ] 【中】 `main.js:11972-12010` — `transferYouthToSuitorClub` で移籍先クラブへの追加時に `youth.clubId` 設定・`MAX_SQUAD_SIZE` 上限チェック・`ensureClubSquadNumbers(suitorClub)` が欠落し、育成補償金も月次財務台帳・予算還元計算に計上されない。
- [ ] 【中】 `main.js:12156-12169` — `queueYouthGraduationDecisions` が22歳卒業ユースを `youthSquad` に残置したまま非同期モーダルで処理するため、決定前にリロードまたは次シーズン開始すると22歳超のユースが残留し続ける。
- [ ] 【中】 `main.js:12404-12480` — `promoteYouthCandidate` で `prospect.clubId` 未設定および16歳未満昇格ガードが欠落し、`dismissYouthCandidate` でも補償金加算後の `syncTransferBudgetWithFunds` と月次台帳計上が欠落している。
- [ ] 【中】 `main.js:31333-31349` — `processInternationalBreakEvent` の代表ウィーク終了処理が `if (p && p.onIntlDuty)` で全代表選手を一括帰還させており、`intlDutyCode !== 'INTL'` の国際大会招集選手まで誤帰還させ得る。
- [ ] 【中】 `main.js:31507-31531` — `processWchYoungBreakoutEvent` の永続能力加算が `seasonGrowthDelta` / `potentialCap` を更新せず、`p.attributes` も手動部分加算のため `getPlayerFiveAttributes` 再計算と不整合が起きる。
- [ ] 【中】 `main.js:46268-46296` — `evaluateMidseasonRetirementConsultations` が高速スキップ中にモーダルを開かず `retirementStatus = 'considering'` のみ設定するため、未解決のままシーズン末を迎えると確認なしで引退抽選対象になる。
- [ ] 【軽微】 `national-teams.js:132-141` — `getPlayerPositionGroup` が `player.primaryPosition` / `player.pos` を参照していない。
- [ ] 【軽微】 `national-teams.js:323-329` — `selectAllNationalSquads` が第4引数 `options` を受け取らず `selectNationalSquad` へ転送していない。
- [ ] 【軽微】 `models.js:4814` — `calculateRetirementPersuasionChance` がクラブオブジェクトに存在しない `club.rank` を参照しており、目標順位達成時の +6% 引き留めボーナスが一度も発動しない。
- [ ] 【軽微】 `models.js:4223` — `computeStatGrowth` で `isPlayerClub === true` 時に引数 `clubContext` ではなく `getPlayerClub()` を直接参照している。
- [ ] 【軽微】 `models.js:6872` — `createYouthScoutProspect` で `avatarData` 生成後に `prospect.age = randInt(14, 17)` で年齢を上書きしている。
- [ ] 【軽微】 `main.js:4432, 46315` — ユース覚醒報告・引退進退相談モーダルのヒーロー画像に無関係な `assets/images/ui/event_medical.webp` が使われている。
- [ ] 【軽微】 `main.js:11927-11929, 11831` — `demotePlayerToYouth` が空スタブ（`return;`）のまま残存し、`promoteYouthPlayer` のエラー文言にも「U-21へ派遣してください」と旧仕様が残っている。

---

## 監査領域：財務・PSR・スポンサー・興行（スタジアム / チケット / グッズ）
（対象：`models.js` の人件費・予算・興行・スポンサー・PSR・理事会信頼度系、`main.js` のキャッシュフロー予測・施設改修・財務ダッシュボード・スポンサー窓/選定・シーズン末財務＆PSR・興行計画・理事会危機、`stadium-3d.js` の3Dレンダリング・マウント/アンマウント管理）

### 全関数チェック表
| ファイル:関数名 | 判定 | 内容・確認根拠 |
|---|---|---|
| `models.js:getClubTotalPayroll` / `getClubWeeklyPayroll` | OK | 引退・レンタル放出中を除外した選手年俸＋監督＋コーチ週給×52を合算し、0下限クランプで安全。 |
| `models.js:getSafeTransferBudget` / `allocateSeasonBudgets` / `ensureClubBudgetFields` / `syncTransferBudgetWithFunds` / `getClubBudgetSummary` / `reallocateClubBudget` | OK | 昇降格後ディビジョン・残週給与・最低保証収入・`£52k = £1k/週` ステップ配分・資金下限同期・`NaN` ガードが整合。 |
| `models.js:checkTransferBudgetAvailability` / `checkWageBudgetAvailability` / `applyPlayerSaleBudgetProceeds` | OK | 頭金・総資金・週給残枠の厳格チェックと健全度別売却益還元率計算が整合。 |
| `models.js:getDefaultStadiumIdForClub` / `ensureClubCommercialState` / `getEffectivePlanningStadiumId` / `getInitialFacilitiesForClub` / `getClubStadiumInfo` | OK | 旧セーブデータ欠損時の安全補完・下書きスタジアム切替・レベル1〜10クランプ・席種比率正規化が整合。 |
| `models.js:calculateProjectedMatchdayCommercial` | OK | 座席別需要弾力性・割高ボイコット上限・空席時物販減衰・背番号ボーナス・維持費ディビジョン調整すべて境界保証あり。 |
| `models.js:resolveClubSponsorBonusProfile` / `isSponsorBonusConditionMet` | BUG | ① L6241, L6295-6296（致命的）: D2昇格POが3〜8位（6チーム制）へ拡張されたのに、スポンサーボーナス条件が `d2_top6`（`d2Idx < 6`）のまま残存。② L6297-6306（致命的）: `d2_promote` / `d3_promote` / `d4_promote` が自動昇格順位（`d2Idx < 2`, `d3Idx < 2`, `d4Idx < 3`）のみ判定しており、昇格プレーオフ制覇で昇格したクラブに昇格ボーナスが一切支払われない。 |
| `models.js:createSponsorContractFromTemplate` / `getAllClubSponsorContracts` / `getClubSponsorMatchIncomeMultiplier` | OK | 単独4枠＋パートナー2枠の統合取得、ホーム興行倍率の上限+25%クランプが整合。 |
| `models.js:getClubTotalBaseSponsorIncome` | BUG | L6351-6363（致命的）: `if (isD2Club && sp.relegationPenaltyPct)` が、D2〜D4在籍中にもともと下位リーグ相場で新規契約したスポンサーに対しても一律で15%〜35%の「降格ペナルティ」を減額適用してしまっている（D1契約からの降格時のみ適用すべき）。 |
| `models.js:evaluateClubPSR` | OK | 直近3季累積赤字と上限 `-105000` 比較による勝点剥奪(6/10pt)算出が整合。 |
| `models.js:updateBoardConfidenceAfterMatch` | BUG | L6690（致命的）: `(club.boardConfidence || 75) + delta` となっているため、信頼度が `0` まで落ちた直後の試合で `0 || 75` が `75` に化け、突如信頼度が75へ爆回復する（`?? 75` にすべき）。 |
| `models.js:calculateClubSquadNumberMerchBonus` | OK | OVR76以上の主力と主要背番号（GK:#1、FP:#7/#9/#10/#11等）に応じた最大+12%ボーナスが安全にクランプされている。 |
| `main.js:blockIfPreseasonCommercialOrSponsorRequired` / `blockIfMandatoryDutiesPending` / `getUnconfirmedClubSetupItems` | OK | 開幕前デッドライン以降の未契約スポンサー・未確定興行計画の進行ブロックとモーダル誘導が整合。 |
| `main.js:calculateClubCashflowProjection` | BUG | L2320: `if (!isD2 && ...)` としており、D2クラブがN-CUP/L-CUP優勝で欧州大会（EPC/ECS）に出場している場合でも年間収支予測の欧州放映権が £0 扱いになる。 |
| `main.js:getFundsStatusClass` / `getFacilityUpgradeCost` / `buildFinanceCashflowChartSvg` / `getFacilityIllustrationTier` / `getFacilityIllustrationSvg` / `renderFinanceBudgetPanel` / `renderFacilitiesAndYouth` | OK | 0除算防止・スライダー上下限クランプ・サブタブ切替・PSRパネル連動表示が整合。 |
| `main.js:upgradeFacility` | BUG | L12348: 施設改修費 `cost` の引き落とし時に `ensureMonthlyLedger()` へ記録しておらず、月次収支の「その他支出」へ自動分類されるだけで明細とズレる。 |
| `main.js:resolveSponsorDeadlineDayIndex` / `initSponsorContractWindow` / `getSponsorContractWindowInfo` / `processSponsorWindowExpiryDaily` / `getAvailableSponsorOffers` / `closeSponsorSelectionModal` | OK | 締切日解決・期限超過時の自動クローズ・決定論的シードによる毎季候補ローテーションが整合。 |
| `main.js:openSponsorSelectionModal` | BUG | L30795-30797: スポンサー契約一時金（`totalSigningBonus`）を `st.club.funds` へ即時加算した後、`syncTransferBudgetWithFunds` も月次財務台帳への記録も行っていない。 |
| `main.js:renderBoardPsrSponsorPanel` / `collectEuroCompetitionTvParticipantSets` | OK | 契約中スポンサー・PSR3年履歴バー・欧州3大会参加者Set集約が整合。 |
| `main.js:processSeasonEndFinanceAndPSR` | BUG | ① L31091-31109, L31215, L31224（致命的）: **来季**のECT出場権獲得クラブ（`ectQualifiedIds`）を `collectEuroCompetitionTvParticipantSets` に混ぜて `uclIds` を作成しているため、今季は欧州不参加だったのに来季ECT出場権を得たクラブへ今季分の欧州放映権 £10M と PSR 欧州収入 £28M が誤支給される。② L31158-31160（致命的）: 下位リーグ在籍時に新規契約したスポンサーにも `isLowerClub && sp.relegationPenaltyPct` で毎年一律15〜35%の降格ペナルティが誤適用される。③ L31215: D2クラブがカップ優勝で欧州大会出場中でも `isLowerClub ? 0` で欧州放映権が £0 になる。④ L31235-31242: PSRの `expenses` に `annualPayroll` のみ記録し `clubOperatingCost` を除外しているため `revenue - expenses !== netProfit` となり、またホーム興行実績・移籍支出・施設/スタジアム投資がPSRに反映されない。⑤ L31081-31088: 分割払い精算後に `syncTransferBudgetWithFunds(playerClub)` が未呼出。 |
| `main.js:openBoardCrisisModal` / `handleBoardRelegationRestart` | OK | 降格圏候補クラブ提示・移籍先クラブへの `isPlayer` 切替・負債/オファーリセット・残りリーグ節再配置が整合。 |
| `main.js:ensureMonthlyLedger` / `sendMonthlyBoardReport` | OK | 月初リセット・収支項目集計・月次成長ログのクリアが整合。 |
| `main.js:isCommercialPlanLocked` / `previewCommercialStadium` / `stepCommercialStadiumPreview` / `selectOrBuildCommercialStadium` / `getResolvedActiveTicketZone` / `getCommercialTicketReactionMessage` / `buildCommercialTicketEditorInnerHtml` / `buildCommercialSeatZoneBarHtml` / `buildCommercialMerchProfitInnerHtml` / `syncCommercialLiveProjectionDom` / `adjustTicketTierPrice` / `applyTicketPricePreset` / `toggleMerchandiseItem` / `adjustMerchandisePrice` / `applyMerchandisePreset` | OK | ロック時操作無効化・デバウンス(60ms)・上下限クランプ・部分DOM同期・自動セーブ予約が整合。 |
| `main.js:confirmCommercialSetupTask` | BUG | ① L39540-39543: 建設資金不足時にトースト／アラートを出さず無言リターンする。② L39546-39549: スタジアム建設費 `buildCostK` が月次財務台帳に明示記録されない。 |
| `main.js:getStadiumFitInfo` / `buildCommercialStadiumHeroInnerHtml` / `updateCommercialStadiumPreviewDom` / `getClubActiveSponsorNamesFor3d` / `syncCommercialStadium3dMount` / `syncCommercialTicket3dMount` / `openCommercialSetupModal` / `closeCommercialSetupModal` / `syncActiveStadium3dIfNeeded` / `renderCommercialSummaryCard` / `renderCommercialManagementPanel` | OK | 3Dマウント/アンマウント連携・スポンサー名重複排除・モーダルロック管理が整合。 |
| `stadium-3d.js` 全41関数（`mount` / `unmount` / `loadGlbTemplate` / `disposeGroup` / `buildSeatZoneOverlays` / `buildNightAtmosphereEffects` / `buildScrollingLedRibbons` / `bindPointerControls` 等） | BUG | L1690-1708 (`unmount`): `unmount()` 内で `mountSeq++` を行っていないため、GLBの `fetch` 中にモーダルを閉じた場合、対象要素がDOM上に残っている（`hidden` クラス付与のみ）と非同期完了後に裏でマウントされ `requestAnimationFrame` ループが回り続ける恐れがある。その他のWebGLリソース解放・ポインターイベント重複防止・キャッシュ管理は整合。 |

### 発見したバグ一覧（チェックリスト）
- [ ] 【致命的】 `main.js:31091-31109, 31215, 31224` — `processSeasonEndFinanceAndPSR` が来季ECT出場権獲得クラブ（`ectQualifiedIds`）を今季欧州参加者 `uclIds` へ合算しているため、今季は欧州不参加だったクラブにも今季分の欧州放映権 £10M と PSR欧州収入 £28M が誤支給される。
- [ ] 【致命的】 `models.js:6351-6363`, `main.js:31158-31160` — `getClubTotalBaseSponsorIncome` および `processSeasonEndFinanceAndPSR` の降格ペナルティ判定が `isLowerClub && sp.relegationPenaltyPct` となっており、D2〜D4在籍中にもともと下位リーグ相場で新規契約したスポンサーまで初年度から一律15〜35%減額されてしまう。
- [ ] 【致命的】 `models.js:6241, 6295-6306` — `resolveClubSponsorBonusProfile` / `isSponsorBonusConditionMet` で、D2昇格PO圏が旧6チーム制の `d2_top6`（6位以内）のまま残存し、さらに `d2_promote` / `d3_promote` / `d4_promote` が自動昇格順位のみ判定しているため、昇格プレーオフ制覇で昇格したクラブに昇格ボーナスが支払われない。
- [ ] 【致命的】 `models.js:6690` — `updateBoardConfidenceAfterMatch` が `(club.boardConfidence || 75) + delta` となっているため、理事会信頼度が `0` まで低下した直後の試合で `0 || 75` により信頼度が突如 `75` へ爆回復する。
- [ ] 【中】 `main.js:31215`, `main.js:2320` — D2以下のクラブが国内カップ優勝により欧州大会（EPC/ECS）に出場していても、`isLowerClub ? 0` 条件により欧州放映権分配および年間収支予測が £0 になる。
- [ ] 【中】 `main.js:31235-31242` — `processSeasonEndFinanceAndPSR` のPSR履歴で `expenses` に `annualPayroll` のみ記録し `clubOperatingCost` を除外しているため `revenue - expenses !== netProfit` の矛盾が生じ、さらに実際のホーム興行収入・移籍支出・施設/スタジアム投資がPSR計算に反映されない。
- [ ] 【中】 `stadium-3d.js:1690-1708` — `unmount()` で `mountSeq++` を行っていないため、GLB読み込み中に興行モーダルを閉じると非同期完了後に非表示モーダルへ裏マウントされ得る。
- [ ] 【中】 `main.js:30795-30797` — `openSponsorSelectionModal` の契約確定時にスポンサー契約一時金（`totalSigningBonus`）を加算した後、`syncTransferBudgetWithFunds` および月次財務台帳への記録が抜けている。
- [ ] 【中】 `main.js:31081-31088` — `processSeasonEndFinanceAndPSR` の分割払い精算後に `syncTransferBudgetWithFunds(playerClub)` が呼ばれていない。
- [ ] 【軽微】 `main.js:39540-39543` — `confirmCommercialSetupTask` で新スタジアム建設資金不足時にトースト／アラートを出さず無言リターンする。
- [ ] 【軽微】 `main.js:12348, 39546-39549` — `upgradeFacility` の施設改修費および `confirmCommercialSetupTask` のスタジアム建設費が月次財務台帳に明示項目として記録されない。

---

## 監査領域：セーブ＆ロード永続化・旧データマイグレーション
（対象：`storage.js` 全42関数・イベント登録箇所）

### 全関数チェック表
| ファイル:関数名 | 判定 | 内容・確認根拠 |
|---|---|---|
| `storage.js:normalizeSaveSlotId` / `getSlotStorageKey` / `getActiveSaveSlot` / `setActiveSaveSlot` | OK | スロット番号1〜3の正規化、Slot 1 の後方互換キー維持、`localStorage` 例外ガードが整合。 |
| `storage.js:openSaveIdb` / `readSaveFromIndexedDB` / `deleteSaveFromIndexedDB` | OK | `indexedDB` 不在ガード・トランザクション完了/エラー時の `db.close()`・キャッシュ同期が整合。 |
| `storage.js:writeSaveToIndexedDB` | OK | `structuredClone` / `JSON.parse` による独立クローン生成・キャッシュ更新・トランザクション完了待ちが整合。 |
| `storage.js:purgeInactiveSlotsFromLocalStorage` | OK | 非アクティブスロットの `localStorage` 残骸を、IDBへ退避完了を確認した上で削除しており安全。 |
| `storage.js:hydrateSaveFromIndexedDBAsync` | OK | `__idbHydratePromise` による多重起動抑止・全3スロット並列読込・UI自動再描画が整合。 |
| `storage.js:loadSettingsFromStorage` / `saveSettingsToStorage` | OK | 型チェック付き復元・`SoundEngine.syncFromSettings()` 連動・例外ガードが整合。 |
| `storage.js:scheduleAutoSave` / `flushPendingAutoSave` / `requestPersistentStorageOnce` | OK | デバウンスタイマー管理・`pagehide` / `beforeunload` / `freeze` / `visibilitychange` の多重登録防止（`__autoSaveUnloadBound`）が整合。 |
| `storage.js:arraysEqualShallow` / `isPlainEmptyTriStat` / `isDefaultContractClauses` | OK | 厳密なキー数・全値一致チェックにより誤省略を防止。 |
| `storage.js:compactPlayerForSave` / `hydrateCompactedPlayer` | OK | 重複エイリアス・デフォルト値・`_av` 配列パックの双方向ロスレス変換が整合。 |
| `storage.js:hydrateCompactedPlayersInState` | WARN | L495-523: `clubs` / 下部3リーグ / `transferMarket` / `euroTransferList` / `youthCandidates` / `preContractPlayers` を復元しているが、`youthScoutReports` は圧縮・復元対象外のまま（現状は未圧縮保存のため破損はしないが容量増の要因）。 |
| `storage.js:saveGameToStorage` | BUG | ① L803-814（致命的）: `isLargeSave`（欧州リスト600名超のため実質毎回true）時、非同期の `writeSaveToIndexedDB` 完了を待たず即座に `localStorage.removeItem(slotKey)` を実行している。`beforeunload` / `pagehide` 経由で IDB 書き込みが中断されると、localStorage も消えて最新セーブが消失するリスク。② L541-650（中）: `monthlyGrowthLog`、`pendingManagerRenewalDecision`、`pendingCoachRenewalDecision`、`trackedLineupProposals`、`gmLineupProposalMatchCount`、`selectedCupRounds`、`selectedEuroScheduleRound`、`_plannedCupSlots` 等の重要ステートが保存対象から漏れておりリロードで消失する。 |
| `storage.js:getSavedGameSummary` / `getAllSaveSlotSummaries` / `deleteSaveSlot` | OK | localStorage と IDB キャッシュの `savedAt` 比較による新しい方の採用・D1〜D4全ディビジョンの自クラブ解決・削除時UI更新が整合。 |
| `storage.js:migrateLegacyClubsData` | BUG | ① L1074（中）: 存在しない `gameState.freeAgents` を参照しており（正本は `gameState.transferMarket`）、フリー市場選手のマイグレーションと `ensurePlayerInjuryProneness` が一度も実行されない。② L1132-1134（中）: `incomingOffers` / `outgoingOffers` の旧名変換で存在しない `fromClubName` / `toClubName` / `clubName` を参照（正しくは `buyerClubName` / `sellerClubName`）。③ L962（軽微）: `LEGACY_CLUB_NAME_MIGRATIONS` に実在クラブ名 `'レアルマドリード W'` 等が残存（規約違反）。 |
| `storage.js:loadGameFromStorage` | BUG | ① L1244-1249（致命的）: 旧セーブの3部・4部補完で `gameState.competitions.leagueOne = initLeagueOne(false)` / `leagueTwo = initLeagueTwo(false)` としているが、両関数は戻り値 `undefined`（副作用のみ）のため、初期化直後に `undefined` で上書き破壊される。② L1151（致命的）: `Object.assign(gameState, state)` のみで既存 `gameState` をリセットしないため、別スロット切り替えロード時に保存対象外フィールド（`monthlyGrowthLog`, `pendingManagerRenewalDecision`, `negotiationSession`, `_plannedCupSlots` 等）が前スロットから汚染・混入する。③ L1214（中）: L553で保存した `managerDelegationEnabled` をロード時に `gameState.managerDelegationEnabled = true;` で無条件上書きしている。④ L1222-1235（中）: 旧カップ戦ラベル正規化が `d.cupCompType !== 'leagueTrophy'` を除外しておらず、EFTの `R32`（「2回戦」）を `'1回戦'` へ誤変換する。 |
| `storage.js:updateContinueButtonUI` / `closeSaveSlotsModal` / `renderSaveSlotsList` / `openSaveSlotsModal` | BUG | L1638-1650 (`renderSaveSlotsList` ロードボタン): プレイ中に別スロットをロードする際、`stopAdvancingCalendar()`・`clearDeferredDaySlideModals()`・`gmModalQueue` クリア・`Stadium3DViewer.unmount()` を実行しておらず、前スロットのタイマーやモーダルキューが新スロットへ持ち越される。 |
| `storage.js:showMainMenuScreen` / `hideMainMenuScreen` | OK | タイマー停止・全モーダル非表示・ロック解除・シーン切替・IDB再水和が整合。 |
| `storage.js:extractHallOfFameSnapshot` | OK | 空オブジェクト防御・通算出場/得点/アシスト/単年最多得点の抽出が整合。 |
| `storage.js:updateCareerRecordsFromCurrentState` | BUG | L1766-1783（中）: `isPlayerInSecondDivision()` のみで分岐しているため、D3・D4在籍時に `isD2 === false` となり D1 順位表 `getSortedStandings()` を検索して `rank = 0` となる（D3/D4 の順位・優勝記録や得点王集計が壊れる）。 |
| `storage.js:openRecordsModal` / `closeRecordsModal` | OK | D1〜D4全ディビジョン対応・`_hasOverlayListener` による二重登録防止・空記録フォールバックが整合。 |
| `storage.js:syncSkipStopCheckboxes` / `openSettingsModal` / `closeSettingsModal` | OK | 設定値同期・`_hasOverlayListener` による二重登録防止・モバイルサマリーエスケープが整合。 |
| `storage.js:initMainMenuAndModals` | BUG | L2310-2326 (`btn-reset-all-data`): プレイ中に全データ消去を実行しても `gameState.hasStartedOnce` を `false` にせずタイトル画面へ戻さないため、直後のオートセーブや離脱時 `flushPendingAutoSave()` で消去したはずのデータが即座に再保存・復活する。その他のボタン登録は1回のみで二重登録なし。 |
| `storage.js:initReloadPrevention` | OK | モーダル内・テーブル横スクロール・モバイル App Shell のスクロールを阻害せず、プルリロード・F5/Ctrl+R・ダブルタップズームを適切に抑止。 |

### 発見したバグ一覧（チェックリスト）
- [ ] 【致命的】 `storage.js:1244-1249` — `loadGameFromStorage` の旧セーブ互換補完で `gameState.competitions.leagueOne = initLeagueOne(false)` / `leagueTwo = initLeagueTwo(false)` と代入しているが、両関数は戻り値 `undefined` のため初期化直後に `undefined` で上書き破壊される。
- [ ] 【致命的】 `storage.js:1151` — `loadGameFromStorage` が `Object.assign(gameState, state)` のみで既存 `gameState` を初期化しないため、別スロット切り替えロード時に保存対象外フィールド（`monthlyGrowthLog`, `pendingManagerRenewalDecision`, `negotiationSession`, `_plannedCupSlots` 等）が前スロットから汚染・混入する。
- [ ] 【致命的】 `storage.js:803-814` — `saveGameToStorage` の `isLargeSave` 経路（欧州135クラブ常時600名超のため実質毎回該当）で、非同期の `writeSaveToIndexedDB` 完了を待たずに即座に `localStorage.removeItem(slotKey)` を実行しているため、`beforeunload` / `pagehide` 時に IDB 書き込みが中断されると最新セーブが消失するリスクがある。
- [ ] 【中】 `storage.js:541-650` — `saveGameToStorage` の保存対象から `monthlyGrowthLog`、`pendingManagerRenewalDecision`、`pendingCoachRenewalDecision`、`trackedLineupProposals`、`gmLineupProposalMatchCount`、`selectedCupRounds`、`selectedEuroScheduleRound`、`_plannedCupSlots` 等が漏れており、リロードで月次成長ログやスタッフ契約更新ブロック等が消失する。
- [ ] 【中】 `storage.js:1214` — `loadGameFromStorage` が `gameState.managerDelegationEnabled = true;` と無条件上書きしており、L553で保存した監督委任ON/OFF設定がロード時に必ずONへリセットされる。
- [ ] 【中】 `storage.js:1222-1235` — `loadGameFromStorage` の旧カップ戦ラベル正規化が `d.cupCompType !== 'leagueTrophy'` を除外していないため、EFTの `R32`（「2回戦」）を `'1回戦'` へ誤変換する。
- [ ] 【中】 `storage.js:1766-1783` — `updateCareerRecordsFromCurrentState` が `isPlayerInSecondDivision()` のみで下位リーグ判定しているため、D3・D4在籍時に D1 順位表 `getSortedStandings()` を検索して `rank = 0` になり記録更新が壊れる。
- [ ] 【中】 `storage.js:2310-2326` — 設定モーダルの「全データ消去（`btn-reset-all-data`）」が `gameState.hasStartedOnce = false` やタイトル画面復帰を行わないため、プレイ中に実行しても直後のオートセーブや `beforeunload` でデータが復活する。
- [ ] 【中】 `storage.js:1638-1650` — `renderSaveSlotsList` から別スロットをロードする際、`stopAdvancingCalendar()`・`clearDeferredDaySlideModals()`・`gmModalQueue` クリア・`Stadium3DViewer.unmount()` を実行しておらず、前スロットのタイマーやモーダルが持ち越される。
- [ ] 【中】 `storage.js:1074, 1132-1134` — `migrateLegacyClubsData` が存在しない `gameState.freeAgents`（正本は `transferMarket`）およびオファーの `fromClubName` / `toClubName` / `clubName`（正しくは `buyerClubName` / `sellerClubName`）を参照しており移行処理が空振りしている。
- [ ] 【軽微】 `storage.js:962` — `LEGACY_CLUB_NAME_MIGRATIONS` に実在クラブ名（`'レアルマドリード W'` 等）が残存している。
- [ ] 【軽微】 `storage.js:495-523, 782-788` — `youthScoutReports` が `compactPlayerForSave` / `hydrateCompactedPlayersInState` の対象外となっており、未圧縮のまま保存される。

---

## 監査領域：UI描画・モーダル競合・イベント多重登録・サウンド / 演出
（対象：`audio.js` 全49関数、`cinematic.js` 全21関数、`dialogue-loader.js` 全14関数、`secretary-dialogue.js` 全6関数、`main.js` のモーダル管理・キュー・ロック・タブ切替・モバイルジェスチャー・バッジ/UI描画・イベント登録）

### 全関数チェック表
| ファイル:関数名 | 判定 | 内容・確認根拠 |
|---|---|---|
| `dialogue-loader.js` 全14関数（`isPlainObject` / `registerPack` / `hasPack` / `getEntry` / `resetDecks` / `loadRole` / `preload` / `formatTemplate` / `resolveToneVariants` / `shuffleArray` / `drawIndex` / `normalizeFallbackPages` / `pickPages` / `pickText`） | OK | `Object.create(null)` によるプロトタイプ汚染防止、`loadingPromises` の多重fetch抑止、直前重複回避シャッフルデッキ、テンプレート変数の `null`/`NaN` 安全置換、`file://` 直開き時のフォールバック運用すべて整合。 |
| `secretary-dialogue.js` 全6関数（`getTone` / `pickByTone` / `tryPickJsonPages` / `tryPickJsonText` / `getEventDialogue` / `getOfficeBriefingAdvice`） | OK | 3秘書口調（`polite`/`active`/`calm`）のフォールバック、`DialogueStore` 未読込時の内蔵セリフフォールバック、優先度順ブリーフィング分岐すべて整合。 |
| `audio.js:clampNum` / `volumePercentToGain` / `isHttpEnvironment` / `isFastForwardSuppressed` / `needsContextResume` / `ensurePlaybackAudioSession` / `ensureCurrentSceneLoopRunning` / `ensureAudioContext` / `ensureMixerNodes` / `smoothSetGainParam` | OK | 聴感カーブ変換・iOS Safari `audioSession.type='playback'` 対応・Master/BGM(+Duck)/SE共通ミキサー・状態復帰フックが整合。 |
| `audio.js:decodeBufferIfPossible` / `fetchAndDecodeTrack` / `preloadSeBuffers` / `preloadSeFallbackElements` / `syncFromSettings` / `getChannelScale` / `computeEffectiveGain` / `computeEffectiveVolume` / `stopAllActiveBufferNodes` / `applyTrackVolumes` / `createAudioElement` / `safePlayElement` / `playSoftFallbackTone` / `applyBgmDuck` / `clearLoopFadeTimer` / `stopFadingEntry` / `fadeOutWebAudioLoopNode` / `startWebAudioLoopNode` / `startHtmlLoopFallback` / `ensureHtmlLoopFadeTimer` / `startTrackCrossfade` / `setScene` / `acquireSeAudio` / `scheduleSeMaxDurationFade` / `scheduleDuckWithDelay` / `getOrCreatePinkNoiseBuffer` / `playBufferSfx` / `playHtmlFallbackSfx` / `playSfx` / `unlock` / `isCancelControl` / `shouldSkipAutoUiSfx` / `bindGlobalUiSoundDelegation` / `init` / `getDebugState` | OK | `loopTransitionSeq` による非同期クロスフェード競合防止、SEプール上限3、クールダウン制御、`_hasAudioUiDelegation` による二重登録防止が整合。 |
| `audio.js:playGoalCheerRoarLayers` | BUG | L931-1094（中）: ゴール歓声ごとに新規生成する `DynamicsCompressorNode`（`comp`）・`StereoPannerNode`（`panner`）・`BiquadFilterNode` が全レイヤー終了後も `disconnect()` されず、Web Audioグラフ上にリークし続ける。 |
| `audio.js:handleBackgroundPause` / `handleForegroundResume` | BUG | L1268-1279（中）: バックグラウンド遷移時に `state.activeSeTimers`（遅延SE・フェードアウト・ダッキング用タイマー）および `state.duckTimerId` をクリアしていないため、バックグラウンド移行直後に遅延タイマーが発火する。 |
| `audio.js:playCameraShutter` | BUG | L1421-1434（中）: `state.seChannelGainNode` は既に `seGainTarget * masterGainTarget` を適用しているのに `vol = clampNum(0.16 * getChannelScale('se'), 0.02, 0.22)` で音量を二重掛けしており、逆に `seChannelGainNode` 未生成で `ctx.destination` へ直結された場合は下限 `0.02` により SE 音量0%でも鳴ってしまう。 |
| `cinematic.js:cleanupCinematicStadium3d` / `escapeHtml` / `hasAnyOpenModal` / `clearTimers` / `detachListeners` / `prefersReducedMotion` / `canPlay` / `renderEmblem` / `resolveTrophyImagePath` / `resolveAwardImagePath` / `buildTrophySvg` / `buildMediaHtml` / `buildConfettiHtml` / `resolveCinematicBgImageUrl` / `buildOverlayHtml` / `finishCurrent` / `skip` / `clear` / `enqueue` / `isActive` | OK | 画像アセットパス実在確認済み、HTMLエスケープ、タイマー/リスナー解除、3D背景アンマウント、シネマティック終了後の `flushNextGmModalOrUnlock` 連携が整合。 |
| `cinematic.js:_playNext` | BUG | L447（中）: `prevBodyLocked` 判定で `document.body.classList.contains('modal-open')` のみ参照しているため、`match-engine.js` の試合モーダル（`modal-locked` クラス使用）上からシネマティックを起動すると `prevBodyLocked = false` と誤判定する。 |
| `main.js:setBodyModalLock` | BUG | L117-156（中）: ① `match-engine.js` が `setBodyModalLock` を使わず `modal-locked` を直接操作しているためスクロール位置保存・復元が試合モーダル開閉時に機能せず二重ロック方式になっている。② L134 の残存モーダル判定が `.modal-overlay:not(.hidden), #gm-modal-overlay:not(.hidden)` のみのため、`#comm-detail-sheet-overlay` や `#cinematic-overlay` が開いていてもロックを解除してしまう。 |
| `main.js:isAnyBlockingOverlayOpen` / `isBlockingModalVisibleForPress` | BUG | L4587-4600, L44817-44824（中）: `.modal-overlay:not(.hidden)` のみを検査しているため、`#comm-detail-sheet-overlay`（`class="comm-sheet-overlay"`）が開いている最中にGMモーダルや記者会見モーダルが割り込んで重なる。 |
| `main.js:enqueueSerializedModalCallback` / `initGlobalModalQueueObserver` / `hasPendingDaySlideModals` / `clearDeferredDaySlideModals` / `scheduleDeferredDaySlideModalFlush` / `closeGmModal` | OK | `MutationObserver` の二重登録防止（`_globalModalQueueObserverBound`）、スライド演出遅延タイマーのクリーンアップ、`clearQueue` 時の全キュー破棄が整合。 |
| `main.js:flushNextGmModalOrUnlock` | BUG | L4705-4713（中）: `pendingModalCallbacks` から1件取り出して実行した後、そのコールバックが条件不成立でモーダルを開かなかった場合でも残りの `pendingModalCallbacks` を消化せず抜けてしまい、後続コールバックが滞留する。 |
| `main.js:showGmModal` / `showSecretaryModal` / `resolveModalSpeakerBustHtml` / `getModalSpeakerPillClass` / `buildModalSpeakerPillHtml` | OK | `isModalResolved` によるアクション二重実行防止、`activeActionReplyBuffer` による返答モーダルの先頭差し込み、`dataset.consultProfileBound` による二重登録防止が整合。 |
| `main.js:resetTabScrollPositions` / `_getTabScrollEl` / `switchTab` / `switchRosterSubtab` / `markAllViewsDirty` / `renderActiveTabView` / `renderAll` / `animateNumberText` | OK | Dirty Flag によるアクティブタブ限定描画、モバイル App Shell / デスクトップ両対応のスクロール復元、カウントアップアニメーションのキャンセル処理が整合。 |
| `main.js:updateNavigationTabBadges` | BUG | L13993-13995（中）: 存在しない関数名 `getCompDisciplineCategory`（正しくは `resolveDisciplineCategory`）と存在しないプロパティ `currentDay.matchComp` を参照しているため、カップ戦・欧州戦の出場停止選手が編成タブの赤バッジ「要変更」に一切反映されない。 |
| `main.js:closePlayerProfileModal` / `openClubDetailModal` / `closeClubDetailModal` / `bindAwardProfileClicks` / `renderClubRecordsView` / `renderSecretaryBriefing` / `openSquadNumberManagerModal` | OK | `innerHTML` 再生成後の要素へのバインドまたは `_awardClickBound` / `_recordsHandlersBound` ガードによりイベント二重登録なし。 |
| `main.js:openCommDetailSheet` / `closeCommDetailSheet` | BUG | L36892-36945（中）: 開閉時に `setBodyModalLock(true/false)` を呼んでおらず、シート展開中でも背面ページのスクロールや他モーダル割り込みが発生する。 |
| `main.js:openSinglePlayerNumberModal` | BUG | L46926-47096（致命的）: 呼び出しごとに新規 `overlay` 要素を `document.body.appendChild(overlay)` で追加するが、閉鎖時に `overlay.classList.add('hidden')` するだけで `overlay.remove()` しないため、開くたびに DOM とイベントリスナーが `document.body` へリーク蓄積し続ける。また `setBodyModalLock` も未呼出。 |
| `main.js:initMobileBottomSheetGestures` / `closeBottomSheetModalOverlay` / `clearBottomSheetInlineState` / `initMobileSubtabSwipeGestures` | OK | `_mobileBottomSheetGesturesBound` / `_mobileSubtabSwipeGesturesBound` による二重登録防止、横スクロールコンテナ除外、ドラッグ中断時のインラインスタイル復帰が整合。 |

### 発見したバグ一覧（チェックリスト）
- [ ] 【致命的】 `main.js:46926-47096` — `openSinglePlayerNumberModal` が呼び出しごとに新規 `overlay` を `document.body.appendChild(overlay)` で追加する一方、閉鎖時に `hidden` クラスを付与するだけで `overlay.remove()` しないため、開閉を繰り返すたびに DOM 要素とイベントリスナーがリーク蓄積し続ける（`setBodyModalLock` も未呼出）。
- [ ] 【中】 `main.js:13993-13995` — `updateNavigationTabBadges` が存在しない関数名 `getCompDisciplineCategory`（正本は `resolveDisciplineCategory`）と存在しないプロパティ `currentDay.matchComp` を参照しているため、カップ戦・欧州戦の出場停止選手が編成タブの「要変更」赤バッジに反映されない。
- [ ] 【中】 `main.js:117-156`, `cinematic.js:447`, `match-engine.js:6094-6095, 6116-6117, 6377-6378, 6442-6443` — `setBodyModalLock`（`modal-open`）と `match-engine.js`（`modal-locked`）で背景ロック方式が二重化しており、試合モーダル開閉時のスクロール復元が働かず、`cinematic.js` の `prevBodyLocked` 判定や `setBodyModalLock(false)` の残存モーダル判定とも不整合を起こす。
- [ ] 【中】 `main.js:4587-4600, 36892-36945, 44817-44824` — `#comm-detail-sheet-overlay`（`class="comm-sheet-overlay"`）が `isAnyBlockingOverlayOpen` / `isBlockingModalVisibleForPress` の対象外かつ `setBodyModalLock` 未呼出のため、メッセージ/ニュース詳細シート閲覧中にGMモーダルや記者会見モーダルが重なって表示される。
- [ ] 【中】 `main.js:4705-4713` — `flushNextGmModalOrUnlock` が `pendingModalCallbacks` から1件取り出して実行した後、そのコールバックがモーダルを開かなかった場合に残りのキューを消化せず抜けてしまい、後続コールバックが滞留する。
- [ ] 【中】 `audio.js:931-1094` — `playGoalCheerRoarLayers` で毎回生成する `DynamicsCompressorNode`・`StereoPannerNode`・`BiquadFilterNode` が再生終了後も `disconnect()` されず、ゴールごとにWeb Audioノードがリークする。
- [ ] 【中】 `audio.js:1268-1279` — `handleBackgroundPause` が `state.activeSeTimers`（遅延SE・フェードアウト・ダッキングタイマー）および `state.duckTimerId` をクリアしていないため、バックグラウンド移行後に遅延SEやダッキングが誤発火する。
- [ ] 【中】 `audio.js:1421-1434` — `playCameraShutter` が既に音量が掛かっている `state.seChannelGainNode` に対して `getChannelScale('se')` を二重掛けしており、逆に `ctx.destination` フォールバック時は下限 `0.02` により SE 音量0%でも鳴ってしまう。

---

## 監査領域：UI描画・モーダル競合・イベント多重登録・サウンド / 演出（2周目・境界＆異常系深掘り）
（対象：1周目「OK」関数のモジュール間境界・戻り値規約・異常系およびイベント/リソース競合の再精査）

### 全関数チェック表（2周目追加精査分）
| ファイル:関数名 | 判定 | 内容・確認根拠 |
|---|---|---|
| `cinematic.js:enqueue` ⇔ `main.js` / `match-engine.js` 呼び出し元6箇所 | BUG | `cinematic.js:519-538` は `canPlay() === false`（演出OFF／`major`限定時の`normal`演出／高速スキップ）時に内部で `onComplete()` を実行した上で `false` を返す。しかし `main.js:8496, 9560, 9901, 30854, 39625`・`match-engine.js:6409` が `if (!played) onComplete();` を実行するため、設定で演出OFF等にした際にコールバック（返答モーダル・入団会見・試合開始）が二重発火する。 |
| `audio.js:acquireSeAudio` / `scheduleSeMaxDurationFade` / `playHtmlFallbackSfx` | BUG | L835-881: プールから再利用された `<audio>` 要素に対し、前回再生の `scheduleSeMaxDurationFade`（`setTimeout`/`setInterval`）がキャンセルされない。長尺SEの短時間連続再生時、前回タイマーが新再生中のSE音量を0にして強制 `pause()` する。 |
| `main.js:showToast` | BUG | L905-908: `if (type !== 'error' && type !== 'warn' && type !== 'warning') return;` により、コードベース内17箇所（`success` 8件・`info` 9件：予算確定・スロットロード・永久欠番登録・放出リスト登録・引退慰留成功等）のトースト通知がすべて無音で握り潰されている。 |
| `main.js:initGlobalModalQueueObserver` | BUG | L4613-4635: `DOMContentLoaded` 時に存在する静的な `.modal-overlay` のみに `MutationObserver` を登録しているため、後から動的生成される `#squad-number-manager-modal` / `#single-player-number-modal` が監視対象から漏れ、閉鎖時に待機中モーダルがフラッシュされない。 |
| `main.js:openPressConferenceModal` | BUG | L45738-45746: ① ファン数増減が `adjustClubSupporters` を通さず `playerClub.supporters = Math.max(1000, ...)` で直接更新されるため、クラブ上限・ディビジョン下限を逸脱し得る。② 理事会評価が10以下へ落ちても `pendingBoardCrisis` を立てない。 |
| `main.js:renderFinanceBudgetPanel`（スライダードラッグ制御） | BUG | L18950-18978: ドラッグ中に `renderAll()` 等で `sliderEl` が再生成・DOM切断された場合、`window` に登録した `pointermove`（`ev.preventDefault()` 含む）が `pointerup` まで残留し、切断済み要素を参照し続ける。 |
| `secretary-dialogue.js:getEventDialogue` / `dialogue-loader.js` | BUG | `secretary-dialogue.js:72` が参照する JSON キー `'secretary_contract_renewal'` が `assets/dialogue/secretary.json` に欠落（内蔵フォールバックのみ動作）。また `dialogue-loader.js:13` の `ROLE_URLS.board` に対応する `board.json` が未存在。 |
| `main.js:openPlayerProfileModal`（タブ切替バインド） | WARN | L22565-22573: 静的外枠 `#player-profile-modal-card` をスコープにして `[data-switch-profile-tab]` へガードなしで `addEventListener` しており、静的領域へ同属性要素を置いた場合に開くたび多重登録される構造。 |

### 発見したバグ一覧（チェックリスト・2周目新規分のみ）
- [ ] 【致命的】 `cinematic.js:519-538`, `main.js:8496-8516, 9560-9583, 9901-9924, 30854-30890, 39625-39648`, `match-engine.js:6409-6426` — `CinematicOverlay.enqueue(cfg, onComplete)` が非再生時（演出OFF・`major`限定時の`normal`演出等）に内部で `onComplete()` を実行しつつ `false` を返すため、呼び出し元6箇所の `if (!played) onComplete();` と重なり、返答モーダル・入団会見・試合開始処理が二重発火する。
- [ ] 【中】 `audio.js:835-881` — HTMLAudio フォールバック SE 再生で `acquireSeAudio` が再利用した `<audio>` 要素の前回 `scheduleSeMaxDurationFade` タイマーがキャンセルされず、連続再生時に新しく鳴り始めた SE を前回タイマーが途中切断する。
- [ ] 【中】 `main.js:905-908` — `showToast` が `error` / `warn` / `warning` 以外を早期リターンで握り潰しているため、ゲーム内17箇所の `success` / `info` トースト（予算配分確定・スロットロード・永久欠番登録・放出リスト登録等）が一切表示されない。
- [ ] 【中】 `main.js:4613-4635, 46761-46787, 46926-47096` — `initGlobalModalQueueObserver` が起動時に存在する静的 `.modal-overlay` のみを監視しているため、動的生成される背番号管理モーダル閉鎖時に待機中のGMモーダル・記者会見が自動フラッシュされない。
- [ ] 【中】 `main.js:45738-45746` — `openPressConferenceModal` の結果反映で `adjustClubSupporters` を使わず `playerClub.supporters` を直接書き換えているためクラブ上限・下限を逸脱し得るほか、`boardConfidence <= 10` 到達時に `pendingBoardCrisis` が立たない。
- [ ] 【中】 `main.js:18950-18978` — `renderFinanceBudgetPanel` の予算スライダーでドラッグ中にDOMが再生成された場合、`window` へ登録した `pointermove` リスナーと `ev.preventDefault()` が破棄済み要素を参照したまま残留する。
- [ ] 【軽微】 `secretary-dialogue.js:72`, `dialogue-loader.js:13` — `secretary-dialogue.js` が参照する `secretary_contract_renewal` キーが `assets/dialogue/secretary.json` に欠落しており、`dialogue-loader.js` の `ROLE_URLS.board` に対応する `board.json` も存在しない。
- [ ] 【軽微】 `main.js:22565-22573` — `openPlayerProfileModal` が静的外枠 `#player-profile-modal-card` 全体をスコープとして `[data-switch-profile-tab]` へガードなしに `addEventListener` しており、静的領域へ同属性が追加されると多重登録になる潜在リスクがある。

---

## 動的自動検証レポート（`scripts/bug_hunter.mjs` ストレステスト＆異常系検証）
（実施内容：D1 `london_fc` 3シーズン自動進行 / D3 `l1_01` 3シーズン自動進行（昇格含む） / 欠損旧セーブ読込＆スロット隔離 / 資金0・給与枠0・信頼度0異常系 / 対象0件時の全描画・集計テスト）

### 実行サマリー
* **長期自動進行（D1 3シーズン：159.46s / D3→D2 3シーズン：164.44s）:** 未捕捉例外（Throw） **0件**、全シーズン正常完走（D1: 38試合×3季、D3/D2: 46試合×3季）、`NaN`/`Infinity` 混入 **0件**、選手ID複数クラブ同時所属 **0件**、孤立オファー **0件**。
* **対象0件時の描画・集計テスト（19関数）:** 未捕捉例外 **0件**、`NaN` 発生 **0件**。
* **新規発見バグ:** **3件**（致命的 1件 / 中 2件）
* **既存監査バグの動的再現確認:** **9件**

### 新規発見バグ（動的ストレステストで初検出・チェックリスト）
- [ ] 【致命的】 `match-engine.js:3687-3752`, `competitions.js:858-905` — 軽量初期化された非アクティブ下部ディビジョンCPUクラブ（D1在籍時のD3/D4、D3在籍時のD2等）がカップ戦を消化する際、`ensureClubStartersForMatch` が `wage`・`salary`・`contractYears`・`fatigue`・`totalRating` 欠損の仮想選手11名（`${clubId}_p1..11`）を `club.players` へ直接生成する。その結果 `players.length >= 11` となり、後続の `ensurePlayableClubStructure` がスキップされ続け、当該クラブ・選手の数値フィールド（`supporters`, `boardConfidence`, `wage`, `salary`, `contractYears`）が `undefined` のまま永続化する（D1 3季で延べ1,584選手チェック、D3 3季で延べ1,980選手チェックで検出）。
- [ ] 【中】 `match-engine.js:3687-3752`, `models.js` (`ensureValidSquadAndStarters` / `autoSelectStarters`) — 上記11名仮想ロスター生成後のCPUクラブ（`l1_19`, `l2_01`, `l2_16`, `l2_18`, `l2_21`, `l2_23`）でシーズン進行中にスタメンGKが2名同時選出される不整合が発生（D1 3季で4回、D3 3季で3回検出）。
- [ ] 【中】 `competitions.js:864-884` — `initLowerDivisionLeague` の軽量初期化クラブ（`shouldFullRoster === false`）に `supporters` と `boardConfidence` の初期値が設定されず `undefined` のまま残る（D1 3季で延べ192/144件、D3 3季で延べ225/192件検出）。

### 既存監査バグの動的再現確認（`scripts/bug_hunter.mjs` にて実挙動で再確認）
* `LOWER_DIV_SCHEDULE_SPLIT`（致命的・14回検出）：D3→D2昇格後の `D3_3Seasons/S2/start` 以降で `gameState.schedule` と `competitions.championship.schedule` が別スケジュールへ分裂することを確認（`main.js:13450-13455`, `competitions.js:902-904`）。
* `LEGACY_L1_UNDEFINED` / `LEGACY_L2_UNDEFINED`（致命的）：欠損旧セーブのロード後、`competitions.leagueOne` / `leagueTwo` が `undefined` に上書き破壊されることを確認（`storage.js:1244-1249`）。
* `SLOT_CONTAMINATION`（致命的・2項目）：別スロットロード後も前スロットの `monthlyGrowthLog` / `pendingManagerRenewalDecision` が残留・汚染することを確認（`storage.js:1151`）。
* `D3_TRANSFER_NOT_FOUND`（致命的）：`findTransferTargetWithSeller` が D3 所属選手を検出できないことを確認（`models.js:2858-2913`）。
* `BOARD_CONF_ZERO_JUMP`（致命的）：`boardConfidence = 0` の敗戦後に `73` へ急回復することを確認（`models.js:6690`）。
* `LEGACY_DELEGATION_OVERWRITE`（中）：保存済み `managerDelegationEnabled = false` がロード時に `true` へ上書きされることを確認（`storage.js:1214`）。
* `PK_POOL_EMPTY`（中）：全員引退クラブで `selectPkKickerPool` が空配列を返すことを確認（`competitions.js:480`）。
