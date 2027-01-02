# スタジアム歓声音源 差し替え・生成ガイド

`audio.js` は多層クロスフェード、ホーム／アウェイ非対称リアクション、スタジアム規模・動員率連動、空間リバーブ（`ConvolverNode`）に対応済みです。  
以下のファイルを `assets/audio/` に配置するだけで、**コードを変更せずに自動検出・自動有効化**されます（未配置のスロットは既存音源へ安全にフォールバックします）。

---

## 1. 音源ファイル仕様一覧（配置先: `assets/audio/`）

### 優先度：高（まずここから入れると劇的にリアルになります）

| ファイル名 | 役割 | 推奨尺 | 形式 / ループ | 備考 |
| --- | --- | --- | --- | --- |
| `sfx_goal_cheer_1.mp3` | ホームゴール大爆発（パターン1） | 5.0〜6.5秒 | MP3 / 単発 | ネットイン直後の爆発〜歓声の余韻 |
| `sfx_goal_cheer_2.mp3` | ホームゴール大爆発（パターン2） | 5.0〜6.5秒 | MP3 / 単発 | 少し違う質感の爆発音（連続被り防止） |
| `sfx_goal_cheer_3.mp3` | ホームゴール大爆発（パターン3） | 5.0〜6.5秒 | MP3 / 単発 | より熱狂的・厚めの歓声 |
| `sfx_goal_away.mp3` | アウェイゴール時の反応 | 4.0〜5.0秒 | MP3 / 単発 | 遠いアウェイ席の控えめな歓声 |
| `sfx_crowd_groan_1.mp3` | 惜しいシュート・セーブのため息1 | 2.0〜3.0秒 | MP3 / 単発 | 数万人の「アァァ…」という落胆 |
| `sfx_crowd_groan_2.mp3` | 惜しいシュート・セーブのため息2 | 2.0〜3.0秒 | MP3 / 単発 | 少し短め／鋭めの「オォーッ…」 |
| `amb_stadium_excite.m4a` | チャンス時の期待のうねり層 | 12〜20秒 | AAC (.m4a) / ループ | PA侵入・シュート前にクロスフェード |

### 優先度：中（欧州中継の臨場感をさらに底上げ）

| ファイル名 | 役割 | 推奨尺 | 形式 / ループ | 備考 |
| --- | --- | --- | --- | --- |
| `amb_stadium.m4a` | 通常時の遠景ざわめき（既存差し替え） | 15〜30秒 | AAC (.m4a) / ループ | 低中域中心・個人会話が目立たない音 |
| `amb_stadium_chant.m4a` | 遠いチャント・手拍子・太鼓層 | 15〜30秒 | AAC (.m4a) / ループ | ホーム優勢・リード中・ゴール後に浮上 |
| `sfx_crowd_boo_1.mp3` | ブーイング | 2.0〜3.0秒 | MP3 / 単発 | ファウル・判定へのスタジアム全体のブーイング |
| `sfx_applause_1.mp3` | 厚い拍手 | 3.0〜4.5秒 | MP3 / 単発 | ビッグセーブ・好ブロック・交代時 |

### 技術仕様の目安
- **チャンネル**：ステレオ（2ch）
- **サンプルレート**：44.1kHz または 48kHz
- **ビットレート**：`.m4a`（AAC）は 96〜128kbps、`.mp3` は 128〜192kbps
- **先頭無音**：単発SE（特に `sfx_goal_cheer_*.mp3`）は先頭の無音を 20ms 以内にトリムすると映像とズレません

---

## 2. 音声生成AI用プロンプト集（ElevenLabs Sound Effects / Stable Audio 等）

生成時に **「実況の声」「音楽」「マイクすぐ横の1人の叫び声」** が混ざるのを防ぐため、`TV broadcast microphone perspective, distant crowd, no commentary, no announcer, no music` を必ず含めるのがコツです。

### `sfx_goal_cheer_1.mp3`（ホームゴール大爆発・王道）
```text
50,000 European football stadium crowd erupting instantly into a massive thunderous goal roar, cheering and shouting in unison, wide stereo TV broadcast pitch-side ambience perspective, natural stadium roof reverberation, sustained roar fading gently at the end, no commentary, no announcer, no whistle, no music
```

### `sfx_goal_cheer_2.mp3`（ホームゴール大爆発・迫力と低音寄り）
```text
Huge packed football stadium crowd exploding in celebration after a dramatic goal, deep bassy collective roar of 45,000 fans with ecstatic cheering and clapping, authentic live sports television broadcast mix, distant wide crowd without individual close voices, no commentator, no music
```

### `sfx_goal_cheer_3.mp3`（ホームゴール大爆発・熱狂＆拍手混じり）
```text
Massive Premier League style stadium crowd roaring loudly after a goal, intense sudden cheer rising into wild applause and triumphant stadium ambience, stereo broadcast microphone distance, reverberant arena acoustics, no speech, no announcer, no music
```

### `sfx_goal_away.mp3`（アウェイゴール・遠いアウェイ席の小歓声）
```text
Football stadium crowd reaction to an away team goal, small distant pocket of 3,000 away fans cheering from one side while the rest of the large stadium falls into a stunned quiet murmur and muted groans, realistic TV broadcast acoustics, no commentary, no music
```

### `sfx_crowd_groan_1.mp3`（惜しいシュート・ポスト直撃の大ため息）
```text
40,000 football stadium fans letting out a sudden collective disappointed groan and gasp of 'ooh-aah' after a missed shot, unified distant crowd voice with natural stadium echo, TV broadcast ambience, no close individual voices, no commentator, no music
```

### `sfx_crowd_groan_2.mp3`（GKセーブ時の鋭いどよめき）
```text
Large soccer stadium crowd gasping in unison with a tense collective 'oooh' reaction after a close chance is saved by the goalkeeper, wide stereo distant crowd ambience, realistic arena reverb, no commentary, no music
```

### `amb_stadium_excite.m4a`（チャンス・シュート前の期待のうねり・ループ用）
```text
Continuous tense rising buzz and excited murmur of 45,000 European football fans during a dangerous attacking play, steady heightened anticipation and energetic crowd rumble, seamless background atmosphere, wide stereo TV broadcast perspective, no whistle, no goal roar, no commentary, no music
```

### `amb_stadium_chant.m4a`（遠いチャント・手拍子・太鼓・ループ用）
```text
Distant rhythmic European football stadium crowd chanting and steady clapping with subtle muffled bass drum beat from across the stands, warm atmospheric stadium background layer, no clear intelligible lyrics, wide stereo broadcast perspective, no commentator, no music instruments
```

### `amb_stadium.m4a`（通常時のベース環境音・差し替え用）
```text
Steady ambient crowd murmur of 40,000 spectators in an open-air European football stadium during normal midfield play, warm distant hum of fans talking and subtle arena atmosphere, smooth even volume for seamless looping, no sudden cheers, no whistles, no close voices, no commentary, no music
```

### `sfx_crowd_boo_1.mp3`（ブーイング）
```text
40,000 football stadium fans booing loudly in unison at a referee decision, deep unified distant stadium crowd jeering with natural arena reverberation, wide stereo TV broadcast ambience, no commentary, no music
```

### `sfx_applause_1.mp3`（ビッグセーブ・交代時の厚い拍手）
```text
Large football stadium crowd giving warm sustained applause and appreciative cheering after a great save or substitution, 35,000 fans clapping from distant stands with natural stadium acoustics, stereo broadcast perspective, no commentary, no music
```

---

## 3. フリー実録音素材で探す場合のキーワード

Freesound（CC0 / CC-BY）、Pixabay、Mixkit 等で探す場合は以下のキーワードが有効です。

- 通常ベース：`football stadium crowd ambience`, `soccer match atmosphere distant`
- ゴール爆発：`football stadium goal roar`, `soccer crowd cheer goal`
- ため息：`stadium crowd ooh groan`, `soccer crowd disappointed miss`
- チャント：`football stadium chant distant`, `ultras drum crowd ambience`
- ブーイング：`stadium crowd boo`

選定時は **「近くで特定の1〜2人が喋っている声が入っていないか」「実況アナウンサーや場内放送が入っていないか」** をヘッドホンで確認すると自然な仕上がりになります。

---

## 4. FFmpeg での仕上げ・変換コマンド例

### 単発SE（MP3・先頭無音カット＋音量正規化）
```powershell
ffmpeg -i raw_goal_1.wav -af "silenceremove=start_periods=1:start_threshold=-40dB,loudnorm=I=-15:TP=-1.5:LRA=11" -c:a libmp3lame -b:a 160k assets/audio/sfx_goal_cheer_1.mp3
```

### 環境音ループ（AAC `.m4a`・末尾1.5秒を先頭へクロスフェードしてシームレス化）
```powershell
# 例: 18秒の素材から16.5秒の完全シームレスループを作成する場合
ffmpeg -i raw_excite.wav -filter_complex "[0:a]atrim=0:16.5,asetpts=PTS-STARTPTS[main];[0:a]atrim=16.5:18.0,asetpts=PTS-STARTPTS[tail];[tail][main]acrossfade=d=1.5:c1=tri:c2=tri,loudnorm=I=-18:TP=-1.5:LRA=9" -c:a aac -b:a 112k assets/audio/amb_stadium_excite.m4a
```

### `www/` バンドルへの反映
新しい音源を `assets/audio/` に配置した後、以下を実行すると `www/assets/audio/` へ自動同期されます。
```powershell
npm run build:ios-web
```

---

## 5. 読み込み確認方法（ブラウザ DevTools）

試合観戦を開始した後、ブラウザの開発者ツール（Console）で以下を実行すると、自動検出された拡張レイヤーとバリエーション数を確認できます。

```js
SoundEngine.getDebugState()
```

確認項目：
- `loadedOptionalLayers`: `["amb_stadium_excite", "amb_stadium_chant"]` のように配置したレイヤーが表示されること
- `loadedOptionalVariants`: `{ sfx_goal_cheer: 3, sfx_goal_away: 1, sfx_crowd_groan: 2, ... }` のように検出本数が表示されること
- `stadiumAcoustics`: 試合中スタジアムの `capacity`, `attendanceRatio`, `reverbDecaySec`, `reverbWet` が反映されていること
